// DECK-R1B: responsive tabletop presentation breakpoints, controller-first prompts,
// provisional Multishot terminology and boss warning cues.
import { describe, expect, it } from 'vitest';
import { buttonLabel, canvasPrompt, flameHint, inputSource } from '../../src/ui/inputPrompts.js';
import { ARENA_ASPECT, MIN_CORNER_GUTTER, MIN_CORNER_GUTTER_RATIO, MIN_CORNER_HEIGHT, cornersEligible } from '../../src/ui/layout.js';
import { hudText, restockView } from '../../src/ui/hud.js';
import { resourceView } from '../../src/ui/resources.js';
import { trainingHeading, trainingInstruction } from '../../src/ui/training.js';
import { createMagician } from '../../src/gameplay/magician.js';
import { completeRound, playingGame } from './helpers.js';

const doc = (source) => ({ body: { dataset: source === undefined ? {} : { inputSource: source } } });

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

describe('button labels and controller-first Multishot terminology', () => {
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

  it('reach the HUD, resource labels and restock bar only through the active input source', () => {
    const game = playingGame();
    expect(resourceView(game.state, hudText(game.state), 'keyboard').items[1].label).toBe('Sugar');
    expect(resourceView(game.state, hudText(game.state, 'touch'), 'touch').items[1].label).toBe('Sugar');
    expect(resourceView(game.state, hudText(game.state, 'gamepad'), 'gamepad').items[1].label).toBe('Multishot');
    completeRound(game);
    game.state.readingTime = 10;
    game.state.teaCash = 50;
    expect(hudText(game.state).mainBtn).toBe('Choose a spoon upgrade (1 / 2)');
    expect(hudText(game.state, 'gamepad').mainBtn).toBe('Choose a spoon upgrade (A)');
    expect(hudText(game.state, 'touch').mainBtn).toBe('Choose a spoon upgrade');
    expect(hudText(game.state, 'gamepad').flameHint).toBe('Hold R2: flames');
    expect(restockView(game.state, 'keyboard').sugar.label).toBe('+Sugar · 25 Cash');
    expect(restockView(game.state, 'gamepad').sugar.label).toBe('+Multishot · 25 Cash');
    game.state.sugarLeft = 2;
    expect(restockView(game.state, 'gamepad').sugar.label).toBe('Multishot full (2/2)');
  });

  it('update Training Cup Stage 3 copy for controller Multishot while keeping keyboard and touch intact', () => {
    expect(trainingHeading(3, { multishot: 'X' })).toBe('MULTISHOT COVERS MORE GROUND.');
    expect(trainingHeading(3, { multishot: null })).toBe('SUGAR COVERS MORE GROUND.');
    expect(trainingInstruction(3, { touch: 'classic', autoSteam: false, visible: false, multishot: 'X' }))
      .toContain('Press X for Multishot');
    expect(trainingInstruction(3, { touch: 'classic', autoSteam: false, visible: false, multishot: 'R1' }))
      .toContain('Press R1 for Multishot');
    expect(trainingInstruction(3, { touch: 'classic', autoSteam: false, visible: false, multishot: null }))
      .toContain('Press E to fire');
    expect(trainingInstruction(1, { touch: 'classic', autoSteam: true, visible: false, multishot: 'X' }))
      .toContain('Auto Steam');
  });

  it('flags Steepini buzzsaw warnings as active HUD alerts', () => {
    const game = playingGame();
    const boss = createMagician({ rung: 3, debut: false });
    boss.stage = 'fight';
    boss.trick.stage = 'shuffle';
    boss.trick.saw = { at: 0, stage: 'warn', lanes: [0, 8], time: 0.4, length: 1.1 };
    Object.assign(game.state, { phase: 'boss', boss });
    const view = resourceView(game.state, hudText(game.state, 'gamepad'), 'gamepad');
    expect(view.alert).toBe(true);
    expect(view.cue).toContain('Sidestep the saw');
    boss.trick.saw.stage = 'sweep';
    expect(resourceView(game.state, hudText(game.state, 'gamepad'), 'gamepad').alert).toBe(false);
  });
});

describe('space-based responsive tabletop breakpoints', () => {
  it('enables Immersive Tabletop corners on widescreen handheld, scaled 16:10, and desktop viewports', () => {
    expect(MIN_CORNER_HEIGHT).toBe(560);
    expect(MIN_CORNER_GUTTER).toBe(124);
    expect(MIN_CORNER_GUTTER_RATIO).toBe(0.19);
    expect(ARENA_ASPECT).toBeCloseTo(920 / 790, 5);
    for (const [width, height] of [
      [1280, 800], [1164, 727], [1024, 640], [960, 600],
      [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440],
    ]) {
      expect(cornersEligible({ width, height }), `${width}x${height}`).toBe(true);
    }
  });

  it('falls back to the compact tray where gutters are narrow, tight 3:2/4:3, short, portrait or touch-rail active', () => {
    for (const [width, height] of [[1200, 800], [1080, 720], [1024, 768], [960, 540], [900, 600], [853, 533], [800, 600], [610, 600], [844, 390], [412, 839], [375, 667]]) {
      expect(cornersEligible({ width, height }), `${width}x${height}`).toBe(false);
    }
    expect(cornersEligible({ width: 1280, height: 800, onScreenControls: true })).toBe(false);
    expect(cornersEligible({ width: 1024, height: 640, onScreenControls: true })).toBe(false);
    expect(cornersEligible({ width: 1920, height: 1080, onScreenControls: true })).toBe(false);
  });
});
