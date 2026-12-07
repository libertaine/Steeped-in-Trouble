// DECK-R1A: prompts that follow the input in use, and the treatment choice.
import { describe, expect, it } from 'vitest';
import { buttonLabel, canvasPrompt, flameHint, inputSource } from '../../src/ui/inputPrompts.js';
import { initialLayout, LAYOUTS } from '../../src/ui/layout.js';
import { hudText } from '../../src/ui/hud.js';
import { completeRound, playingGame } from './helpers.js';

const doc = (source) => ({ body: { dataset: source === undefined ? {} : { inputSource: source } } });
const params = (query) => new URLSearchParams(query);
const store = (value, { fail = false } = {}) => ({
  getItem: () => { if (fail) throw new Error('blocked'); return value; },
});

describe('input source', () => {
  it('reads the body attribute and treats anything unknown as keyboard', () => {
    expect(inputSource(doc('gamepad'))).toBe('gamepad');
    expect(inputSource(doc('touch'))).toBe('touch');
    expect(inputSource(doc('keyboard'))).toBe('keyboard');
    expect(inputSource(doc('pointer'))).toBe('keyboard');
    expect(inputSource(doc())).toBe('keyboard');
    expect(inputSource(null)).toBe('keyboard');
  });
});

describe('canvas prompts', () => {
  it('name the button the player is holding', () => {
    expect(canvasPrompt('paused', 'gamepad')).toBe('Press Menu to continue');
    expect(canvasPrompt('newPot', 'gamepad')).toBe('Press A for a new pot');
    expect(canvasPrompt('skip', 'gamepad')).toBe('A — SKIP');
    expect(canvasPrompt('back', 'gamepad')).toBe('A — BACK TO THE TEA');
    expect(canvasPrompt('readyHint', 'gamepad')).toBe('Press A on “Brew” to start');
  });

  it('keep the established keyboard copy by default and never mix inputs', () => {
    expect(canvasPrompt('paused')).toBe('Press P to continue');
    expect(canvasPrompt('skip', 'pointer')).toBe('ENTER — SKIP');
    for (const kind of ['readyHint', 'paused', 'newPot', 'skip', 'back']) {
      expect(canvasPrompt(kind, 'gamepad')).not.toMatch(/Enter|ENTER|\bP\b|Space|Click/);
      expect(canvasPrompt(kind, 'touch')).not.toMatch(/Enter|ENTER|\bP\b|Press A|Menu/);
    }
    expect(canvasPrompt('unknown', 'gamepad')).toBe('');
  });

  it('give Hot Chocolate Havoc a flame hint for each input', () => {
    expect(flameHint('gamepad')).toBe('Hold R2: flames');
    expect(flameHint('touch')).toBe('Hold the cup: flames');
    expect(flameHint()).toBe('Space / hold cup: flames');
  });
});

describe('button labels', () => {
  it('swap keyboard shortcut suffixes for controller buttons, or drop them on touch', () => {
    expect(buttonLabel('Resume cup (P)', 'gamepad')).toBe('Resume cup (Menu)');
    expect(buttonLabel('Choose a spoon upgrade (1 / 2)', 'gamepad')).toBe('Choose a spoon upgrade (A)');
    expect(buttonLabel('Pick a supply (1 / 3)', 'gamepad')).toBe('Pick a supply (A)');
    expect(buttonLabel('Resume cup (P)', 'touch')).toBe('Resume cup');
    expect(buttonLabel('Choose a spoon upgrade (1 / 2)', 'touch')).toBe('Choose a spoon upgrade');
    expect(buttonLabel('Resume cup (P)')).toBe('Resume cup (P)');
    expect(buttonLabel('Brew the first cup →', 'gamepad')).toBe('Brew the first cup →');
    expect(buttonLabel(undefined, 'gamepad')).toBeUndefined();
  });

  it('reach the HUD only through the source it is given', () => {
    const game = playingGame();
    completeRound(game);
    expect(hudText(game.state).mainBtn).toBe('Choose a spoon upgrade (1 / 2)');
    expect(hudText(game.state, 'gamepad').mainBtn).toBe('Choose a spoon upgrade (A)');
    expect(hudText(game.state, 'touch').mainBtn).toBe('Choose a spoon upgrade');
    expect(hudText(game.state, 'gamepad').flameHint).toBe('Hold R2: flames');
  });
});

describe('treatment choice', () => {
  it('is A unless the evaluation build asks for another', () => {
    expect(Object.keys(LAYOUTS)).toEqual(['a', 'b', 'c']);
    expect(initialLayout({ params: params(''), storage: store('c') })).toBe('a');
    expect(initialLayout({ params: params('?layout=b'), storage: store('c') })).toBe('b');
    expect(initialLayout({ params: params('?compare'), storage: store('c') })).toBe('c');
    expect(initialLayout({ params: params('?compare&layout=b'), storage: store('c') })).toBe('b');
  });

  it('ignores unknown values and storage that cannot be read', () => {
    expect(initialLayout({ params: params('?layout=z'), storage: store(null) })).toBe('a');
    expect(initialLayout({ params: params('?compare'), storage: store('z') })).toBe('a');
    expect(initialLayout({ params: params('?compare'), storage: store('c', { fail: true }) })).toBe('a');
    expect(initialLayout({ params: params('?compare'), storage: undefined })).toBe('a');
  });
});
