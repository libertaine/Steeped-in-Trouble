import { describe, expect, it, vi } from 'vitest';
import { createController } from '../../src/input/controller.js';

function createHarness({ gameplay = true } = {}) {
  const win = new EventTarget();
  const doc = new EventTarget();
  let focused = true;
  let hidden = false;
  let padState = {
    index: 0, mapping: 'standard', connected: true, id: 'Deck Test Pad',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  };
  let connected = true;

  Object.defineProperty(doc, 'hidden', { get: () => hidden });
  doc.hasFocus = () => focused;
  doc.defaultView = win;
  doc.body = { dataset: { inputSource: 'keyboard' } };
  win.navigator = { getGamepads: () => (connected ? [padState] : []) };

  const menu = {
    gameplay,
    act: vi.fn(() => true),
    move: vi.fn(),
    scroll: vi.fn(),
  };
  const commands = {
    fire: vi.fn(),
    milk: vi.fn(),
    sugar: vi.fn(),
    mute: vi.fn(),
  };
  const onSource = vi.fn();
  const onInterrupt = vi.fn();
  const onActivity = vi.fn();

  const controller = createController({
    doc,
    multishot: 'x',
    getMenu: () => menu,
    trainingNavigation: () => false,
    commands,
    onSource,
    onInterrupt,
    onActivity,
  });

  const setButtons = (pressed = {}) => {
    padState.buttons = Array.from({ length: 17 }, (_, i) => ({
      value: pressed[i] ?? 0,
      pressed: Boolean(pressed[i]),
    }));
  };
  const setConnected = (next) => { connected = next; };
  const setFocused = (next) => { focused = next; };
  const setHidden = (next) => { hidden = next; };

  // Arm controller with a neutral frame, then activate gamepad source.
  let t = 100;
  const tick = (dtMs = 16) => { t += dtMs; controller.update(t); };
  tick(16);

  return {
    win, doc, menu, commands, onSource, onInterrupt, onActivity, controller,
    setButtons, setConnected, setFocused, setHidden, tick,
  };
}

describe('controller clock domains and interruption semantics (F-02 / F-03)', () => {
  it('ignores forward, backward, sub-threshold, and repeated wall-clock Date.now() steps during menu and gameplay', () => {
    const realDateNow = Date.now;
    let wallOffset = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => realDateNow() + wallOffset);
    try {
      const h = createHarness({ gameplay: false });
      // J1: Forward wall-clock step (+1300 ms) right before mute press on menu
      wallOffset += 1300;
      h.setButtons({ 8: 1 }); // VIEW (mute)
      h.tick(16);
      expect(h.commands.mute).toHaveBeenCalledTimes(1);
      expect(h.onInterrupt).not.toHaveBeenCalled();

      // Release and enter gameplay
      h.setButtons({});
      h.tick(16);
      h.menu.gameplay = true;

      // J2: Forward wall-clock step (+1300 ms) while firing R2 in gameplay
      h.setButtons({ 7: 1 });
      h.tick(16);
      expect(h.commands.fire).toHaveBeenCalledTimes(1);
      wallOffset += 1300;
      h.tick(16);
      expect(h.onInterrupt).not.toHaveBeenCalled();
      expect(h.controller.held.fire).toBe(true);

      // J3 / J4 / J5 & repeated adjustments: +1300, +900, -1300, +5000, -2500
      for (const delta of [1300, 900, -1300, 5000, -2500]) {
        wallOffset += delta;
        h.tick(16);
      }
      expect(h.onInterrupt).not.toHaveBeenCalled();
      expect(h.controller.held.fire).toBe(true);
      h.controller.dispose();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('triggers interruption and neutral-input settling on a genuine monotonic frame gap (>= 1000 ms)', () => {
    const h = createHarness({ gameplay: true });
    h.setButtons({ 7: 1 }); // Activate gamepad + fire
    h.tick(16);
    expect(h.controller.active).toBe(true);
    expect(h.commands.fire).toHaveBeenCalledTimes(1);

    // Sub-threshold monotonic gap (900 ms) does not interrupt.
    h.tick(900);
    expect(h.onInterrupt).not.toHaveBeenCalled();

    // Genuine long monotonic frame interruption (1200 ms) interrupts and settles.
    h.tick(1200);
    expect(h.onInterrupt).toHaveBeenCalledTimes(1);
    expect(h.controller.held.fire).toBe(false);

    // Held inputs (R2, L2, X) remain ignored until neutral.
    h.setButtons({ 7: 1, 6: 1, 2: 1 });
    h.tick(16);
    expect(h.commands.milk).not.toHaveBeenCalled();
    expect(h.commands.sugar).not.toHaveBeenCalled();

    // Neutral frame re-arms; next deliberate press succeeds.
    h.setButtons({});
    h.tick(16);
    h.setButtons({ 6: 1 });
    h.tick(16);
    expect(h.commands.milk).toHaveBeenCalledTimes(1);
    h.controller.dispose();
  });

  it('preserves explicit runtime suspend/resume, focus/visibility transitions, and disconnect/reconnect', () => {
    const h = createHarness({ gameplay: true });
    h.setButtons({ 7: 1 });
    h.tick(16);
    expect(h.controller.active).toBe(true);

    // Explicit host suspend pauses immediately and blocks input until resume + neutral.
    h.win.dispatchEvent(new Event('steeped:runtime-suspend'));
    expect(h.onInterrupt).toHaveBeenCalledTimes(1);
    h.setButtons({ 6: 1, 2: 1, 9: 1 });
    h.tick(16);
    expect(h.commands.milk).not.toHaveBeenCalled();
    expect(h.menu.act).not.toHaveBeenCalled();

    h.win.dispatchEvent(new Event('steeped:runtime-resume'));
    h.tick(16); // Still holding buttons — must not fire or resume!
    expect(h.commands.milk).not.toHaveBeenCalled();
    expect(h.commands.sugar).not.toHaveBeenCalled();
    expect(h.menu.act).not.toHaveBeenCalled();

    h.setButtons({});
    h.tick(16);
    h.setButtons({ 9: 1 }); // Deliberate Menu press after neutral
    h.tick(16);
    expect(h.menu.act).toHaveBeenCalledWith('pause');

    // Focus loss via doc.hasFocus() === false interrupts.
    h.onInterrupt.mockClear();
    h.setButtons({});
    h.tick(16);
    h.setFocused(false);
    h.tick(16);
    expect(h.onInterrupt).toHaveBeenCalledTimes(1);
    h.setFocused(true);
    h.tick(16);

    // Visibility hidden interrupts.
    h.onInterrupt.mockClear();
    h.setHidden(true);
    h.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.onInterrupt).toHaveBeenCalledTimes(1);
    h.setHidden(false);
    h.doc.dispatchEvent(new Event('visibilitychange'));
    h.tick(16);

    // Disconnection interrupts and reconnection requires neutral.
    h.onInterrupt.mockClear();
    h.setConnected(false);
    h.tick(16);
    expect(h.onInterrupt).toHaveBeenCalledTimes(1);
    h.setConnected(true);
    h.setButtons({ 2: 1 });
    h.tick(16);
    expect(h.commands.sugar).not.toHaveBeenCalled();
    h.setButtons({});
    h.tick(16);
    h.setButtons({ 2: 1 });
    h.tick(16);
    expect(h.commands.sugar).toHaveBeenCalledTimes(1);
    h.controller.dispose();
  });
});
