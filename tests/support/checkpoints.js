import { expect } from 'vitest';
import { createGame } from '../../src/core/game.js';
import { answerShortage, completeRound, finishBonus } from '../unit/helpers.js';

// Real finishing collision, fortune, reward and scheduling, with a finite
// spawning clock. Production checkpoints reject test-only Infinity sentinels.
export function finishNormal(game) {
  game.state.current = null;
  game.state.modifiers.laneDrift = false;
  game.state.spawnTimer = 1e6;
  completeRound(game);
  expect(game.state.phase).toBe('reading');
}

export function leaveReading(game, day = 'keep') {
  game.update(5);
  if (game.state.offer) game.chooseUpgrade(0); else game.primaryAction();
  answerShortage(game);
  finishBonus(game, { win: true });
  game.chooseDay(day);
  expect(game.state.phase, 'continuing round ' + game.state.round).toBe('playing');
}

export function checkpointAfter(round, { day = 'keep', seed = 42, mode = 'arcade' } = {}) {
  const game = createGame({ seed, mode }); game.primaryAction();
  for (let i = 1; i <= round; i++) {
    finishNormal(game);
    if (i < round) leaveReading(game, day);
  }
  const checkpoint = game.exportCheckpoint();
  expect(checkpoint).not.toBeNull();
  return { game, checkpoint };
}
