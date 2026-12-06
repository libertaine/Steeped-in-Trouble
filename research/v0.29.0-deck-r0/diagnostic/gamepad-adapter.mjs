/* global navigator */
// Research-only Steam Deck / W3C Standard Gamepad adapter prototype for
// Steeped in Trouble v0.29.0 DECK-R0.
//
// Zero changes to production src/ files. This module isolates the candidate
// Steam Deck layout, analog trigger hysteresis, stick dead zones, neutral
// re-arming gate, disconnect safety, and keyboard/gamepad arbitration so
// both automated tests and the isolated playable diagnostic can evaluate them
// against the unmodified v0.28.0 simulation.

export const STANDARD_BUTTONS = Object.freeze([
  'A', 'B', 'X', 'Y',
  'L1 / LB', 'R1 / RB', 'L2 / LT', 'R2 / RT',
  'View', 'Menu',
  'L3', 'R3',
  'D-pad Up', 'D-pad Down', 'D-pad Left', 'D-pad Right',
  'Guide',
]);

export const STANDARD_AXES = Object.freeze([
  'Left X', 'Left Y', 'Right X', 'Right Y',
]);

export const DEFAULT_CONFIG = Object.freeze({
  // Left analog stick steering dead zone (horizontal axis 0) and release band.
  // Hysteresis prevents lane jitter when hovering near the dead-zone edge.
  stickPressThreshold: 0.28,
  stickReleaseThreshold: 0.18,
  // Menu navigation stick repeat timing (ms)
  menuStickThreshold: 0.55,
  menuStickRelease: 0.30,
  // R2 (button 7) Manual Steam: responsive actuation for 124 BPM Kettleby notes
  // and Precision Streaks, with clear dead zone to avoid Steepini heckling.
  steamPressThreshold: 0.22,
  steamReleaseThreshold: 0.12,
  // L2 (button 6) Milk: slightly deeper actuation to prevent accidental milk
  // pours while resting a left index finger on the trigger.
  milkPressThreshold: 0.40,
  milkReleaseThreshold: 0.18,
  // Digital face/shoulder/d-pad button value threshold fallback
  digitalThreshold: 0.5,
  // Multishot (Sugar) candidate binding: 'r1' | 'x' | 'both'
  multishotBinding: 'both',
});

export function isEligibleStandardPad(pad) {
  return Boolean(
    pad
    && pad.connected
    && pad.mapping === 'standard'
    && Array.isArray(pad.buttons) && pad.buttons.length >= 16
    && Array.isArray(pad.axes) && pad.axes.length >= 2,
  );
}

function readButton(pad, index) {
  const b = pad?.buttons?.[index];
  if (!b) return { pressed: false, touched: false, value: 0 };
  const value = typeof b.value === 'number' && Number.isFinite(b.value) ? b.value : (b.pressed ? 1 : 0);
  return { pressed: Boolean(b.pressed), touched: Boolean(b.touched), value };
}

function readAxis(pad, index) {
  const v = pad?.axes?.[index];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function digitalDown(pad, index, threshold) {
  const b = readButton(pad, index);
  return b.pressed || b.value >= threshold;
}

/**
 * Pure stateful gamepad poller and action resolver for Steeped in Trouble.
 * Supports neutral-gate arming (after connect, focus loss, or modal transition),
 * analog trigger hysteresis, simultaneous inputs, and R1 / X multishot comparison.
 */
export function createGamepadAdapter(options = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...options };
  let activePadKey = null; // `${index}:${id}`
  let activePadIndex = null;
  let activePadId = '';
  let activePadMapping = '';
  let armed = false; // requires neutral triggers/buttons/stick after connect or settle()

  const prev = {
    moveLeft: false,
    moveRight: false,
    steam: false,
    milk: false,
    multishot: false,
    multishotR1: false,
    multishotX: false,
    confirm: false,
    back: false,
    pause: false,
    mute: false,
    navUp: false,
    navDown: false,
    navLeft: false,
    navRight: false,
  };

  let stickSteer = 0; // -1, 0, +1 (with hysteresis)
  let stickNavX = 0;
  let stickNavY = 0;

  function resetHeld() {
    for (const k of Object.keys(prev)) prev[k] = false;
    stickSteer = 0;
    stickNavX = 0;
    stickNavY = 0;
  }

  function clearActive() {
    activePadKey = null;
    activePadIndex = null;
    activePadId = '';
    activePadMapping = '';
    armed = false;
    resetHeld();
  }

  function isNeutral(pad) {
    const lx = readAxis(pad, 0);
    const ly = readAxis(pad, 1);
    const l2 = readButton(pad, 6).value;
    const r2 = readButton(pad, 7).value;
    if (Math.abs(lx) > cfg.stickReleaseThreshold || Math.abs(ly) > cfg.menuStickRelease) return false;
    if (l2 > cfg.milkReleaseThreshold || r2 > cfg.steamReleaseThreshold) return false;
    // Check primary gameplay/menu digital buttons (A, B, X, Y, L1, R1, View, Menu, D-pad)
    for (const idx of [0, 1, 2, 3, 4, 5, 8, 9, 12, 13, 14, 15]) {
      if (digitalDown(pad, idx, cfg.digitalThreshold)) return false;
    }
    return true;
  }

  function snapshotRaw(pad) {
    return {
      index: pad.index,
      id: pad.id || '',
      mapping: pad.mapping || '(empty)',
      connected: Boolean(pad.connected),
      eligible: isEligibleStandardPad(pad),
      axes: Array.from(pad.axes || [], (v) => (Number.isFinite(v) ? v : 0)),
      buttons: Array.from(pad.buttons || [], (b) => ({
        pressed: Boolean(b?.pressed),
        touched: Boolean(b?.touched),
        value: typeof b?.value === 'number' && Number.isFinite(b.value) ? b.value : (b?.pressed ? 1 : 0),
      })),
    };
  }

  return {
    get config() { return { ...cfg }; },
    setMultishotBinding(mode) {
      if (mode === 'r1' || mode === 'x' || mode === 'both') cfg.multishotBinding = mode;
    },
    /** Re-arm the neutral gate (e.g. after modal close, pause, or phase transition). */
    settle() {
      armed = false;
      resetHeld();
    },
    get active() {
      return activePadKey !== null;
    },
    get armed() {
      return armed;
    },
    get activeInfo() {
      return activePadKey === null
        ? null
        : { index: activePadIndex, id: activePadId, mapping: activePadMapping, armed };
    },
    /**
     * Poll a list of Gamepad-like objects (defaults to navigator.getGamepads()).
     * Returns resolved actions, edges (pressed/released), analog values,
     * simultaneous input flags, and connection/disconnection transitions.
     */
    poll(padsInput) {
      const rawList = padsInput !== undefined
        ? Array.from(padsInput || [])
        : (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
          ? Array.from(navigator.getGamepads() || [])
          : []);
      const connected = rawList.filter((p) => p && p.connected).map(snapshotRaw);

      let disconnectedActive = false;
      let connectedNew = false;

      // Keep locked onto active pad by index + id if still connected.
      let pad = activePadKey !== null
        ? connected.find((p) => `${p.index}:${p.id}` === activePadKey && p.eligible) ?? null
        : null;

      if (activePadKey !== null && !pad) {
        disconnectedActive = true;
        clearActive();
      }

      if (!pad) {
        const candidate = connected.find((p) => p.eligible) ?? null;
        if (candidate) {
          activePadKey = `${candidate.index}:${candidate.id}`;
          activePadIndex = candidate.index;
          activePadId = candidate.id;
          activePadMapping = candidate.mapping;
          armed = false;
          resetHeld();
          pad = candidate;
          connectedNew = true;
        }
      }

      const empty = {
        connectedPads: connected,
        activePad: null,
        armed: false,
        connectedNew,
        disconnectedActive,
        neutral: true,
        held: { moveLeft: false, moveRight: false, steam: false, milk: false, multishot: false },
        pressed: [],
        released: [],
        analog: { leftX: 0, leftY: 0, l2: 0, r2: 0 },
        simultaneous: [],
        anyActivity: false,
      };

      if (!pad) return empty;

      const lx = readAxis(pad, 0);
      const ly = readAxis(pad, 1);
      const l2 = readButton(pad, 6).value;
      const r2 = readButton(pad, 7).value;
      const neutral = isNeutral(pad);

      if (!armed) {
        if (neutral && !disconnectedActive) armed = true;
        return {
          ...empty,
          activePad: { index: pad.index, id: pad.id, mapping: pad.mapping, armed },
          armed,
          neutral,
          analog: { leftX: lx, leftY: ly, l2, r2 },
        };
      }

      // Left stick horizontal hysteresis for crisp rim steering without chatter.
      if (stickSteer === -1) {
        if (lx > -cfg.stickReleaseThreshold) stickSteer = lx >= cfg.stickPressThreshold ? 1 : 0;
      } else if (stickSteer === 1) {
        if (lx < cfg.stickReleaseThreshold) stickSteer = lx <= -cfg.stickPressThreshold ? -1 : 0;
      } else {
        if (lx <= -cfg.stickPressThreshold) stickSteer = -1;
        else if (lx >= cfg.stickPressThreshold) stickSteer = 1;
      }

      // Stick menu navigation hysteresis.
      if (stickNavX === -1 && lx > -cfg.menuStickRelease) stickNavX = 0;
      else if (stickNavX === 1 && lx < cfg.menuStickRelease) stickNavX = 0;
      else if (stickNavX === 0) {
        if (lx <= -cfg.menuStickThreshold) stickNavX = -1;
        else if (lx >= cfg.menuStickThreshold) stickNavX = 1;
      }
      if (stickNavY === -1 && ly > -cfg.menuStickRelease) stickNavY = 0;
      else if (stickNavY === 1 && ly < cfg.menuStickRelease) stickNavY = 0;
      else if (stickNavY === 0) {
        if (ly <= -cfg.menuStickThreshold) stickNavY = -1;
        else if (ly >= cfg.menuStickThreshold) stickNavY = 1;
      }

      const dpadUp = digitalDown(pad, 12, cfg.digitalThreshold);
      const dpadDown = digitalDown(pad, 13, cfg.digitalThreshold);
      const dpadLeft = digitalDown(pad, 14, cfg.digitalThreshold);
      const dpadRight = digitalDown(pad, 15, cfg.digitalThreshold);

      const moveLeft = stickSteer === -1 || dpadLeft;
      const moveRight = stickSteer === 1 || dpadRight;

      // Analog trigger hysteresis for R2 (Steam) and L2 (Milk).
      const steam = prev.steam
        ? r2 >= cfg.steamReleaseThreshold
        : r2 >= cfg.steamPressThreshold;
      const milk = prev.milk
        ? l2 >= cfg.milkReleaseThreshold
        : l2 >= cfg.milkPressThreshold;

      const multishotR1 = digitalDown(pad, 5, cfg.digitalThreshold);
      const multishotX = digitalDown(pad, 2, cfg.digitalThreshold);
      const multishot = cfg.multishotBinding === 'r1'
        ? multishotR1
        : cfg.multishotBinding === 'x'
          ? multishotX
          : (multishotR1 || multishotX);

      const confirm = digitalDown(pad, 0, cfg.digitalThreshold);
      const back = digitalDown(pad, 1, cfg.digitalThreshold);
      const pause = digitalDown(pad, 9, cfg.digitalThreshold);
      const mute = digitalDown(pad, 8, cfg.digitalThreshold); // View button candidate for quick mute

      const navUp = dpadUp || stickNavY === -1;
      const navDown = dpadDown || stickNavY === 1;
      const navLeft = dpadLeft || stickNavX === -1;
      const navRight = dpadRight || stickNavX === 1;

      const next = {
        moveLeft, moveRight, steam, milk, multishot, multishotR1, multishotX,
        confirm, back, pause, mute, navUp, navDown, navLeft, navRight,
      };

      const pressed = [];
      const released = [];
      for (const action of Object.keys(next)) {
        if (next[action] && !prev[action]) pressed.push(action);
        else if (!next[action] && prev[action]) released.push(action);
        prev[action] = next[action];
      }

      const simultaneous = [];
      const moving = moveLeft !== moveRight;
      if (moveLeft && steam) simultaneous.push('Move Left + Steam (R2)');
      if (moveRight && steam) simultaneous.push('Move Right + Steam (R2)');
      if (moving && steam && milk) simultaneous.push('Move + Steam (R2) + Milk (L2)');
      if (moving && steam && multishotR1) simultaneous.push('Move + Steam (R2) + Multishot (R1)');
      if (moving && steam && multishotX) simultaneous.push('Move + Steam (R2) + Multishot (X)');
      if (steam && milk) simultaneous.push('Both Triggers (L2 + R2)');
      if (steam && multishotR1) simultaneous.push('Steam (R2) + Multishot (R1)');
      if (steam && multishotX) simultaneous.push('Steam (R2) + Multishot (X)');

      const anyActivity = moveLeft || moveRight || steam || milk || multishot
        || confirm || back || pause || mute || navUp || navDown || navLeft || navRight;

      return {
        connectedPads: connected,
        activePad: { index: pad.index, id: pad.id, mapping: pad.mapping, armed: true },
        armed: true,
        connectedNew,
        disconnectedActive,
        neutral,
        held: {
          moveLeft: moveLeft && !moveRight,
          moveRight: moveRight && !moveLeft,
          rawMoveLeft: moveLeft,
          rawMoveRight: moveRight,
          steam,
          milk,
          multishot,
          confirm,
          back,
          pause,
        },
        pressed,
        released,
        analog: { leftX: lx, leftY: ly, l2, r2 },
        simultaneous,
        anyActivity,
      };
    },
  };
}
