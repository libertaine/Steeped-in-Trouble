// The words a prompt uses for the input the player is actually holding.
//
// body[data-input-source] is 'keyboard', 'gamepad' or 'touch' (see main.js and
// input/controller.js). Keyboard copy is the established default, so anything
// that does not know the source keeps saying what it always said. Copy only:
// no prompt changes what an input does.

export function inputSource(doc = globalThis.document) {
  const source = doc?.body?.dataset.inputSource;
  return source === 'gamepad' || source === 'touch' ? source : 'keyboard';
}

const CANVAS = {
  readyHint: { keyboard: 'Click “Brew” or press Enter', gamepad: 'Press A on “Brew” to start', touch: 'Tap “Brew the first cup”' },
  paused: { keyboard: 'Press P to continue', gamepad: 'Press Menu to continue', touch: 'Tap “Resume cup” to continue' },
  newPot: { keyboard: 'Press Enter for a new pot', gamepad: 'Press A for a new pot', touch: 'Tap “Start a fresh pot”' },
  skip: { keyboard: 'ENTER — SKIP', gamepad: 'A — SKIP', touch: 'TAP THE BUTTON TO SKIP' },
  back: { keyboard: 'ENTER — BACK TO THE TEA', gamepad: 'A — BACK TO THE TEA', touch: 'TAP THE BUTTON FOR THE TEA' },
};

/** A canvas prompt for the current source: readyHint, paused, newPot, skip or back. */
export function canvasPrompt(kind, source = 'keyboard') {
  return CANVAS[kind]?.[source] ?? CANVAS[kind]?.keyboard ?? '';
}

/** The flame hint during Hot Chocolate Havoc. */
export function flameHint(source = 'keyboard') {
  return { gamepad: 'Hold R2: flames', touch: 'Hold the cup: flames' }[source] ?? 'Space / hold cup: flames';
}

/**
 * Rewrite a keyboard shortcut suffix such as "(P)" or "(1 / 2)" on a button
 * label for the current source: Menu or A on a controller, nothing on touch.
 */
export function buttonLabel(text, source = 'keyboard') {
  if (source === 'keyboard' || typeof text !== 'string') return text;
  if (source === 'touch') return text.replace(/ \((?:P|\d \/ \d)\)$/, '');
  return text.replace(/\(P\)$/, '(Menu)').replace(/\(\d \/ \d\)$/, '(A)');
}
