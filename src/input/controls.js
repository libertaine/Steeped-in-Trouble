// Keyboard, pointer, and touch input.
//
// Held controls (turn left/right, fire) are exposed as `held` and read by the
// simulation every frame. One-shot actions call the supplied commands
// immediately. Holds are released whenever the window loses focus, the page
// is hidden, a pointer is released or cancelled, or reset() is called (the
// game calls it on pause, restart, and on the way into and out of the Tea
// Shortage). Upgrade cards can be picked by number, click or tap. At a
// shortage, 1 buys tea and 3 skips it. Q / Up pour Milk and E / Down / S use Sugar.
//
// Easy Touch adds gestures on the cup itself (input/gestures.js): double-tap
// for milk, long-press for sugar, or in the hot chocolate, hold for flames.
// They are read only on the element marked [data-gestures] (the canvas), so
// steering pads, upgrade cards, and buttons never take part, and a
// half-made gesture is forgotten whenever the game moves on to something else.

import { createGestures } from './gestures.js';

const KEY_BINDINGS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'fire',
};

// Number keys (top row or keypad) that pick an offered upgrade, or answer the Tea Shortage.
const CHOICE_KEYS = { Digit1: 0, Numpad1: 0, Digit2: 1, Numpad2: 1, Digit3: 2, Numpad3: 2 };

// Keys whose default browser action (scrolling) is suppressed.
const CAPTURED_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp', 'ArrowDown']);

const MILK_KEYS = new Set(['KeyQ', 'ArrowUp']);
const SUGAR_KEYS = new Set(['KeyE', 'KeyS', 'ArrowDown']);

/**
 * @param {object} options
 * @param {Document} options.doc
 * @param {{ fire(): void, milk(): void, sugar(): void, confirm(): boolean,
 *   togglePause(): boolean, restart(): boolean, pause(): void, choose(index: number): boolean,
 *   errand?(choice: string): boolean }} options.commands
 * @param {() => ('cup' | 'flame' | null)} [options.gestureMode] what the cup's gestures do right now
 * @param {() => ('easy' | 'classic')} [options.scheme] the touch layout; gestures only work in Easy Touch
 * @param {(kind: string, point?: { x: number, y: number }) => void} [options.onGesture]
 *   feedback: 'press' (a finger is charging a long press), 'milk', 'sugar', or 'release'
 * @param {() => number} [options.now] milliseconds, for timing gestures
 */
export function createControls({
  doc = document, commands, gestureMode = () => null, scheme = () => 'classic', onGesture = () => {},
  now = () => performance.now(), gestures = createGestures(),
  enabled = () => true,
  acceptGameplay = () => true,
}) {
  const win = doc.defaultView;
  const held = { left: false, right: false, fire: false };
  const keyboardPads = new Map();
  const down = new Set(); // key codes physically held
  const stale = new Set(); // keys ignored until released after a modal or session transition
  const cleanups = [];
  const captured = new Map();
  let mode = null; // the gesture mode last seen
  let flamePointer = null; // the finger holding the flame in the hot chocolate
  let point = null; // where the gesture finger last landed

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  }

  function forgetGestures() {
    gestures.reset();
    if (flamePointer !== null) held.fire = false;
    flamePointer = null;
    onGesture('release');
  }

  function reset() {
    keyboardPads.clear();
    held.left = false;
    held.right = false;
    held.fire = false;
    forgetGestures();
    for (const [id, element] of captured) {
      try { element.releasePointerCapture?.(id); } catch { /* It may already have ended. */ }
    }
    captured.clear();
  }

  function release() {
    reset();
    commands.pause();
  }

  /** The gesture mode now, forgetting any half-made gesture if it has changed. */
  function currentMode() {
    const next = scheme() === 'easy' ? gestureMode() : null;
    if (next !== mode) {
      forgetGestures();
      mode = next;
    }
    return mode;
  }

  function act(kind) {
    if (kind === 'milk') commands.milk();
    else if (kind === 'sugar') commands.sugar();
    onGesture(kind, point);
  }

  // Observe physical holds before modal handlers consume the event.
  // Holds need a fresh release before becoming gameplay after a dialog.
  listen(win, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!CAPTURED_KEYS.has(e.code) && !Object.hasOwn(KEY_BINDINGS, e.code) && !SUGAR_KEYS.has(e.code) && !MILK_KEYS.has(e.code)) return;
    down.add(e.code);
    if (!enabled()) stale.add(e.code);
  }, true);

  listen(win, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    if (!enabled() || !acceptGameplay()) return;
    const target = e.target;
    if (target?.closest?.('input, select, textarea, [contenteditable="true"]')) return;
    const code = e.code;
    if (target?.closest?.('button:not(#mainBtn), a') && (code === 'Space' || code === 'Enter')) {
      const hold = target.closest('[data-hold]')?.dataset.hold;
      if (hold) {
        e.preventDefault();
        held[hold] = true;
        keyboardPads.set(code, hold);
        if (hold === 'fire' && !e.repeat) commands.fire();
      }
      return; // Native activation belongs to the focused UI, never to a gameplay shortcut.
    }
    if (CAPTURED_KEYS.has(code)) e.preventDefault();
    if (stale.has(code)) return;
    down.add(code);
    const hold = KEY_BINDINGS[code];
    if (hold) {
      held[hold] = true;
      if (hold === 'fire') commands.fire();
    }
    if (e.repeat) return;
    let handled = false;
    // Q / E (and ↑ / ↓ / S) only ever pour milk or fire sugar; supplies are B / N.
    if (MILK_KEYS.has(code)) commands.milk();
    else if (SUGAR_KEYS.has(code)) commands.sugar();
    else if (code === 'KeyB') handled = !!commands.buySupply?.('milk');
    else if (code === 'KeyN') handled = !!commands.buySupply?.('sugar');
    else if (code === 'Enter') handled = commands.confirm();
    else if (code === 'KeyP') commands.togglePause();
    else if (code === 'KeyR') commands.restart();
    else if (code in CHOICE_KEYS) handled = commands.choose(CHOICE_KEYS[code]);
    // Stops a focused button from also receiving the Enter as a click.
    if (handled) e.preventDefault();
  });

  listen(win, 'keyup', (e) => {
    down.delete(e.code);
    stale.delete(e.code);
    const padHold = keyboardPads.get(e.code);
    if (padHold) held[padHold] = false;
    keyboardPads.delete(e.code);
    const hold = KEY_BINDINGS[e.code];
    if (hold) held[hold] = false;
  });

  listen(win, 'blur', () => {
    down.clear();
    stale.clear();
    release();
  });
  listen(doc, 'visibilitychange', () => {
    if (doc.visibilityState === 'hidden') release();
  });

  /** Capture a pointer so its release reaches the element even if the finger slides off. */
  function capture(element, e) {
    try {
      element.setPointerCapture?.(e.pointerId);
      captured.set(e.pointerId, element);
    } catch {
      // The pointer may already be gone (e.g. a very quick tap).
    }
  }

  listen(doc, 'lostpointercapture', (e) => captured.delete(e.pointerId));

  // On-screen buttons that act while held (both touch layouts' steering pads, and STEAM).
  for (const button of doc.querySelectorAll('[data-hold]')) {
    const hold = button.dataset.hold;
    listen(button, 'pointerdown', (e) => {
      if (!enabled() || !acceptGameplay()) return;
      e.preventDefault();
      held[hold] = true;
      if (hold === 'fire') commands.fire();
      capture(button, e);
    });
    const up = (e) => {
      e.preventDefault();
      held[hold] = false;
    };
    listen(button, 'pointerup', up);
    listen(button, 'pointercancel', up);
    listen(button, 'lostpointercapture', up);
  }

  const milkButton = doc.querySelector('#milkBtn');
  const sugarButton = doc.querySelector('#sugarBtn');
  if (milkButton) listen(milkButton, 'click', () => { if (enabled() && acceptGameplay()) commands.milk(); });
  if (sugarButton) listen(sugarButton, 'click', () => { if (enabled() && acceptGameplay()) commands.sugar(); });
  for (const card of doc.querySelectorAll('[data-choice]')) {
    listen(card, 'click', () => { if (enabled()) commands.choose(Number(card.dataset.choice)); });
  }
  for (const button of doc.querySelectorAll('[data-errand]')) {
    listen(button, 'click', () => { if (enabled()) commands.errand?.(button.dataset.errand); });
  }
  for (const button of doc.querySelectorAll('[data-day]')) {
    listen(button, 'click', () => { if (enabled() && doc.visibilityState !== 'hidden') commands.day?.(button.dataset.day); });
  }
  for (const button of doc.querySelectorAll('[data-supply]')) {
    listen(button, 'click', () => { if (enabled()) commands.buySupply?.(button.dataset.supply); });
  }

  // Easy Touch: gestures on the cup.
  const area = doc.querySelector('[data-gestures]');
  if (area) {
    listen(area, 'pointerdown', (e) => {
      if (!enabled() || !acceptGameplay()) return;
      const gesture = currentMode();
      if (!gesture) return;
      e.preventDefault(); // no text selection, callouts, or zoom
      capture(area, e);
      point = { x: e.clientX, y: e.clientY };
      if (gesture === 'flame') {
        if (flamePointer !== null) return;
        flamePointer = e.pointerId;
        held.fire = true;
        commands.fire();
        return;
      }
      const hit = gestures.down(e.pointerId, e.clientX, e.clientY, now());
      if (hit) act(hit);
      else if (gestures.pressing) onGesture('press', point);
    });
    listen(area, 'pointermove', (e) => {
      if (mode === 'cup') gestures.move(e.pointerId, e.clientX, e.clientY);
    });
    const lift = (e, cancelled) => {
      if (e.pointerId === flamePointer) {
        flamePointer = null;
        held.fire = false;
        return;
      }
      if (mode !== 'cup') return;
      if (cancelled) gestures.cancel(e.pointerId);
      else {
        const hit = gestures.up(e.pointerId, e.clientX, e.clientY, now());
        if (hit) act(hit);
      }
      if (!gestures.pressing) onGesture('release');
    };
    listen(area, 'pointerup', (e) => lift(e, false));
    listen(area, 'pointercancel', (e) => lift(e, true));
    listen(area, 'lostpointercapture', (e) => lift(e, true));
  }

  // Scope browser callout protection to the play surface and its controls, in both schemes.
  for (const surface of doc.querySelectorAll('.playfield')) {
    listen(surface, 'contextmenu', (e) => e.preventDefault());
    listen(surface, 'selectstart', (e) => e.preventDefault());
  }
  // Also covers the isolated canvas used by embedders and the unit input harness.
  if (area) listen(area, 'contextmenu', (e) => e.preventDefault());

  return {
    held,
    get released() { return down.size === 0 && captured.size === 0 && !gestures.pressing; },
    reset,
    /** Drop holds and wait for a fresh press of any key still down. */
    settle() {
      reset();
      for (const code of down) stale.add(code);
    },
    /** Call every frame: notices a long press, and forgets gestures when the game moves on. */
    update() {
      if (!enabled()) { reset(); return; }
      if (currentMode() !== 'cup') return;
      const hit = gestures.tick(now());
      if (hit) act(hit);
    },
    dispose() {
      reset();
      for (const cleanup of cleanups.splice(0)) cleanup();
    },
  };
}
