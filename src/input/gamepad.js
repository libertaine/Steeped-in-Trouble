// W3C standard mapping and provisional DECK-R0 thresholds.
export const GAMEPAD_LIMITS = Object.freeze({
  move: [0.28, 0.18], menu: [0.55, 0.30], steam: [0.22, 0.12], milk: [0.40, 0.18],
});
const BUTTON = { confirm: 0, back: 1, x: 2, r1: 5, milk: 6, steam: 7,
  mute: 8, pause: 9, up: 12, down: 13, left: 14, right: 15 };
const DIGITAL = ['confirm', 'back', 'x', 'r1', 'mute', 'pause', 'up', 'down', 'left', 'right'];
const EMPTY = { left: false, right: false, fire: false, vertical: 0, across: 0, scroll: 0 };

export function readGamepads(win) {
  try { return Array.from(win.navigator.getGamepads?.() ?? []); }
  catch { return []; }
}

export const standardPad = (pad) => pad?.connected && pad.mapping === 'standard'
  && pad.buttons?.length >= 16 && pad.axes?.length >= 2;

const axis = (pad, index) => Number.isFinite(pad.axes[index]) ? pad.axes[index] : 0;
const value = (button) => Number.isFinite(button?.value) ? button.value : Number(!!button?.pressed);
const direction = (negative, positive) => Number(positive) - Number(negative);
const axisDirection = (raw, last, [press, release]) => {
  const sign = Math.sign(raw);
  return Math.abs(raw) >= (sign === last ? release : press) ? sign : 0;
};

export function createGamepadReader(multishot = 'x') {
  let active = null;
  let armed = false;
  let previous = {};
  let steer = 0, menuX = 0, menuY = 0, scroll = 0;

  function settle() {
    armed = false;
    previous = {};
    steer = menuX = menuY = scroll = 0;
  }

  const matches = (pad) => active && active.index === pad.index && active.id === pad.id;
  function disconnect(pad) {
    if (!matches(pad)) return false;
    active = null;
    settle();
    return true;
  }

  return {
    settle,
    disconnect,
    poll(pads) {
      const available = pads.filter(standardPad);
      let pad = available.find(matches);
      const lost = !!active && !pad;
      if (!pad) {
        pad = available[0];
        active = pad ? { index: pad.index, id: pad.id } : null;
        settle();
      }
      const idle = { ...EMPTY, edges: {}, powerHeld: {}, neutral: true, lost };
      if (!pad) return idle;

      const x = axis(pad, 0), y = axis(pad, 1), rightY = axis(pad, 3);
      const buttons = Object.fromEntries(DIGITAL.map((name) => {
        const button = pad.buttons[BUTTON[name]];
        return [name, !!button?.pressed || value(button) >= 0.5];
      }));
      const steam = value(pad.buttons[BUTTON.steam]), milk = value(pad.buttons[BUTTON.milk]);
      const powerHeld = { milk: milk >= GAMEPAD_LIMITS.milk[1], sugar: buttons[multishot] };
      const neutral = Math.abs(x) < GAMEPAD_LIMITS.move[1] && Math.abs(y) < GAMEPAD_LIMITS.menu[1]
        && Math.abs(rightY) < GAMEPAD_LIMITS.menu[1] && steam < GAMEPAD_LIMITS.steam[1]
        && milk < GAMEPAD_LIMITS.milk[1] && !Object.values(buttons).some(Boolean);
      if (!armed) {
        armed = neutral && !lost;
        return { ...idle, neutral, powerHeld };
      }

      steer = axisDirection(x, steer, GAMEPAD_LIMITS.move);
      menuX = axisDirection(x, menuX, GAMEPAD_LIMITS.menu);
      menuY = axisDirection(y, menuY, GAMEPAD_LIMITS.menu);
      scroll = axisDirection(rightY, scroll, GAMEPAD_LIMITS.menu);
      const move = direction(buttons.left || steer < 0, buttons.right || steer > 0);
      const next = { fire: steam >= GAMEPAD_LIMITS.steam[Number(!!previous.fire)],
        milk: milk >= GAMEPAD_LIMITS.milk[Number(!!previous.milk)], sugar: buttons[multishot],
        confirm: buttons.confirm, back: buttons.back, pause: buttons.pause, mute: buttons.mute };
      const edges = Object.fromEntries(Object.entries(next).map(([key, down]) => [key, down && !previous[key]]));
      previous = next;
      return { left: move < 0, right: move > 0, fire: next.fire, edges, powerHeld, neutral, lost, scroll,
        vertical: direction(buttons.up || menuY < 0, buttons.down || menuY > 0),
        across: direction(buttons.left || menuX < 0, buttons.right || menuX > 0) };
    },
  };
}
