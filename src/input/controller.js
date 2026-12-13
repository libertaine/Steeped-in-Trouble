import { createGamepadReader, readGamepads } from './gamepad.js';

const FRAME_GAP_MS = 1000;
const REPEAT_DELAY_MS = 350;
const REPEAT_MS = 115;
const MENU_ACTIONS = ['pause', 'back', 'confirm'];
const NO_HOLDS = { left: false, right: false, fire: false };

export function createController({ doc, multishot, getMenu, trainingNavigation, commands, onSource, onInterrupt, onActivity }) {
  const win = doc.defaultView;
  const reader = createGamepadReader(multishot);
  const cleanups = [];
  let source = doc.body.dataset.inputSource;
  let held = NO_HOLDS, neutral = true;
  let powerHeld = {};
  let suspended = false, wasAvailable = false, previousFrame;
  let repeat = '', repeatAt = 0;

  function listen(target, event, handler, capture = false) {
    target.addEventListener(event, handler, capture);
    cleanups.push(() => target.removeEventListener(event, handler, capture));
  }

  function settle() {
    reader.settle();
    held = NO_HOLDS;
    repeat = '';
  }

  function setSource(next) {
    if (next === source) return;
    const before = source;
    source = next;
    doc.body.dataset.inputSource = next;
    if (before === 'gamepad') settle();
    onSource(next, before);
  }

  function interrupt() {
    settle();
    if (source === 'gamepad') onInterrupt();
  }

  // Existing DOM controls keep their listeners. A fresh physical action takes ownership
  // before those listeners run. Button clicks issued by the controller are untrusted.
  listen(win, 'keydown', (e) => {
    if (e.isTrusted && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey
      && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) setSource('keyboard');
  }, true);
  listen(win, 'pointerdown', (e) => {
    if (e.isTrusted && e.isPrimary && e.button === 0) setSource(e.pointerType === 'touch' ? 'touch' : 'pointer');
  }, true);
  listen(win, 'blur', interrupt);
  listen(doc, 'visibilitychange', () => { if (doc.hidden) interrupt(); else settle(); });
  listen(win, 'pagehide', interrupt);
  listen(win, 'pageshow', settle);
  listen(win, 'gamepaddisconnected', (e) => { if (reader.disconnect(e.gamepad)) interrupt(); });
  // Host runtimes can pair explicit power notifications even if window focus is retained.
  listen(win, 'steeped:runtime-suspend', () => { suspended = true; interrupt(); });
  listen(win, 'steeped:runtime-resume', () => { suspended = false; settle(); });

  return {
    get active() { return source === 'gamepad'; },
    get held() { return held; },
    get released() { return neutral; },
    powerHeld: (name) => !!powerHeld[name],
    settle,
    update(frameTime) {
      // Elapsed frame-gap detection uses monotonic frameTime only so benign wall-clock
      // adjustments (NTP / Hyper-V sync) never spuriously pause active play. Real OS
      // suspends are handled by steeped:runtime-suspend/resume, visibility and focus events.
      const gap = previousFrame !== undefined && frameTime - previousFrame >= FRAME_GAP_MS;
      previousFrame = frameTime;
      const available = !suspended && !doc.hidden && doc.hasFocus();
      if (gap || (wasAvailable && !available)) interrupt();
      wasAvailable = available;
      if (!available) return;

      const pad = reader.poll(readGamepads(win));
      neutral = pad.neutral;
      powerHeld = pad.powerHeld;
      if (pad.lost) { interrupt(); return; }
      const menu = getMenu();
      const inPlay = menu.gameplay;
      const action = MENU_ACTIONS.find((key) => pad.edges[key] && (!inPlay || key === 'pause' || trainingNavigation()));
      const navigate = !inPlay || (trainingNavigation() && pad.vertical !== 0);
      const nav = navigate && (pad.vertical !== 0 || pad.across !== 0 || pad.scroll !== 0);
      const play = inPlay && (pad.left || pad.right || pad.edges.fire || pad.edges.milk || pad.edges.sugar);
      if (action || pad.edges.mute || nav || play) {
        setSource('gamepad');
        onActivity();
      }
      if (source !== 'gamepad') return;
      if (pad.edges.mute) commands.mute();
      held = NO_HOLDS;
      if (action && menu.act(action)) { settle(); return; }
      if (nav) {
        if (pad.scroll && !inPlay) menu.scroll(pad.scroll);
        const axis = pad.vertical ? 'vertical' : 'across';
        const direction = pad[axis];
        const key = direction ? `${axis}:${direction}` : '';
        if (key && (repeat !== key || frameTime >= repeatAt)) {
          menu.move(axis, direction);
          repeatAt = frameTime + (repeat === key ? REPEAT_MS : REPEAT_DELAY_MS);
          repeat = key;
        } else if (!key) repeat = '';
        return;
      }
      repeat = '';
      if (!inPlay) return;
      held = pad;
      if (pad.edges.fire) commands.fire();
      if (pad.edges.milk) commands.milk();
      if (pad.edges.sugar) commands.sugar();
    },
    dispose() { for (const cleanup of cleanups) cleanup(); },
  };
}
