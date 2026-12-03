import { expect, it } from 'vitest';
import { CONFIG } from '../../src/config.js';
import { createGame } from '../../src/core/game.js';
import { createTraining } from '../../src/core/training.js';
import { laneAngle } from '../../src/gameplay/arena.js';
import { findSecrets } from '../../src/gameplay/secrets.js';
import {
  finishTabletopStep, tabletop, trackSteamDart, trackSteamVolley, updateCarom,
} from '../../src/gameplay/tabletop.js';
import { steamNova } from '../../src/gameplay/weapons.js';
import { drawCarom, drawPrecisionBadge } from '../../src/rendering/tabletop.js';
import { killOne, placeEnemy, playingGame, step } from './helpers.js';

function pairedCup({ mode = 'arcade', partnerLane = 3 } = {}) {
  const game = playingGame({ mode });
  const { state } = game;
  const lead = placeEnemy(state, { lane: 0, radius: 150 });
  const partner = placeEnemy(state, { lane: partnerLane, radius: 180 });
  tabletop(state).pair = { lead, partner, until: 3.2 };
  state.angle = laneAngle(0);
  return { game, state, lead, partner, cup: tabletop(state) };
}

function precisionSteps(game) {
  return game.drainEvents().filter(({ type }) => type === 'precisionHit').map(({ streak }) => streak);
}

it('settles volleys in fire order and ignores a duplicate dart before the other twin hits', () => {
  const { state } = playingGame();
  const voiced = [];
  const flush = () => finishTabletopStep(state, (type, data) => voiced.push({ type, ...data }));
  trackSteamVolley(state, 1, 2);
  trackSteamVolley(state, 2, 1);
  const twin = { volley: 1 };
  trackSteamDart(state, { volley: 2 }, true, true);
  trackSteamDart(state, twin, false);
  trackSteamDart(state, twin, false);
  flush();
  expect(voiced).toEqual([]);
  const carrying = { volley: 1 };
  trackSteamDart(state, carrying, true, true);
  trackSteamDart(state, carrying, true, true);
  flush();
  expect(voiced).toEqual([{ type: 'precisionHit', streak: 2, tier: 1, arrival: false }]);
  expect(tabletop(state).pending.size).toBe(0);
});

it('keeps a special-only volley neutral and breaks the streak on a whole miss', () => {
  const { state } = playingGame();
  const cup = tabletop(state);
  const flush = () => finishTabletopStep(state, () => {});
  cup.streak = 6;
  trackSteamVolley(state, 1, 2);
  trackSteamDart(state, { volley: 1 }, true);
  trackSteamDart(state, { volley: 1 }, false);
  flush();
  expect(cup.streak).toBe(6);
  trackSteamVolley(state, 2, 2);
  trackSteamDart(state, { volley: 2 }, false);
  flush();
  expect(cup.streak).toBe(6);
  trackSteamDart(state, { volley: 2 }, false);
  flush();
  expect(cup).toMatchObject({ streak: 0, fade: { streak: 6, until: 0.5 } });
});

it('credits two clears and one streak step, with no carom cash, supplies or Golden Spoon credit', () => {
  const { game, state, cup } = pairedCup({ partnerLane: 1 });
  cup.streak = 5;
  const minVolleys = Math.max(CONFIG.secrets.perfectMinVolleys, CONFIG.secrets.thriftyMinVolleys);
  Object.assign(state.roundStats, { volleys: minVolleys, steamKills: minVolleys });
  game.pourMilk();
  const before = { score: state.score, teaCash: state.teaCash, milkLeft: state.milkLeft, sugarLeft: state.sugarLeft };
  game.fireSteam();
  step(game, 0.5);
  expect(state).toMatchObject({ ...before, score: before.score + 2 * CONFIG.scoring.steamKill, kills: 2 });
  expect(cup).toMatchObject({ streak: 6, caroms: 1 });
  expect(state.roundStats).toMatchObject({ milkKills: 2, steamKills: minVolleys + 1, wastedVolleys: 0 });
  expect(findSecrets(state.roundStats)).toEqual(['notADropWasted']);
  expect(game.drainEvents().filter(({ type }) => ['precisionHit', 'saucerCarom'].includes(type)))
    .toEqual([{ type: 'precisionHit', streak: 6, tier: 2, arrival: true }, { type: 'saucerCarom', streak: 6 }]);
});

it('does not repeat a clear when both linked leaves take simultaneous Twin Steam hits', () => {
  const { game, state, lead, partner, cup } = pairedCup({ partnerLane: 0 });
  partner.radius = lead.radius;
  state.modifiers.twinSteam = true;
  game.fireSteam();
  step(game, 0.4);
  expect(state.kills).toBe(2);
  expect(state.roundStats.steamKills).toBe(2);
  expect(state.score).toBe(2 * CONFIG.scoring.steamKill);
  expect(cup.caroms).toBe(0);
  expect(precisionSteps(game)).toEqual([1]);
});

it('preserves normal Twin Steam caroms and excludes Sugar and Steam Nova', () => {
  const twin = pairedCup();
  twin.state.modifiers.twinSteam = true;
  twin.game.fireSteam();
  step(twin.game, 0.5);
  expect(twin.cup).toMatchObject({ streak: 1, caroms: 1 });
  for (const power of ['sugar', 'nova']) {
    const { game, state, lead, cup } = pairedCup({ partnerLane: 8 });
    if (power === 'sugar') game.sugarBurst();
    else steamNova({ state, emit: () => {} });
    step(game, 0.5);
    expect(state.enemies).not.toContain(lead);
    expect(cup).toMatchObject({ streak: 0, caroms: 0 });
    expect(precisionSteps(game)).toEqual([]);
  }
});

it('lets a carom finish the cup and discards all live feedback on a reading or restore', () => {
  const { game, state } = pairedCup();
  state.spawnTimer = 100;
  state.kills = state.target - 2;
  game.fireSteam();
  state.shotCooldown = 0;
  state.angle = laneAngle(8);
  game.fireSteam();
  step(game, 0.5);
  expect(state.phase).toBe('reading');
  expect(tabletop(state)).toBeUndefined();
  expect(state.kills).toBe(state.target);
  expect(precisionSteps(game)).toEqual([1]);
  const saved = game.exportCheckpoint();
  expect(saved).not.toBeNull();
  const restored = createGame({ checkpoint: saved });
  expect(restored.exportCheckpoint()).toEqual(saved);
  expect(tabletop(restored.state)).toBeUndefined();
  restored.update(10);
  if (restored.state.offer) restored.chooseUpgrade(0);
  else restored.primaryAction();
  expect(restored.state.phase).toBe('playing');
  expect(tabletop(restored.state)).toMatchObject({ streak: 0, pair: null });
  expect(tabletop(restored.state).pending.size).toBe(0);
});

it('retains the table through pause, but starts a fresh table on a restart', () => {
  const { game, state, cup } = pairedCup();
  game.fireSteam();
  game.togglePause();
  step(game, 2);
  expect(tabletop(state)).toBe(cup);
  expect(cup.clock).toBe(0);
  expect(cup.pending.size).toBe(1);
  game.togglePause();
  step(game, 0.5);
  expect(cup).toMatchObject({ streak: 1, caroms: 1 });
  state.phase = 'gameover';
  game.restart();
  expect(tabletop(state)).toMatchObject({ streak: 0, pair: null, caroms: 0 });
  expect(precisionSteps(game)).toEqual([1]);
});

it('qualifies manual Chill Steam and leaves Auto Steam neutral while supporting its caroms', () => {
  const { game, state, cup } = pairedCup({ mode: 'chill' });
  killOne(game, 8);
  expect(cup.streak).toBe(1);
  game.setAutoSteam(true);
  state.angle = laneAngle(0);
  step(game, 1); // Auto Steam will take the lead when aligned.
  expect(cup).toMatchObject({ streak: 1, caroms: 1 });
  expect(cup.pending.size).toBe(0);
  expect(game.drainEvents().filter(({ type }) => type === 'saucerCarom')).toEqual([{ type: 'saucerCarom', streak: 0 }]);
});

it.each([
  { dart: { stage: 'warning' } }, { wander: { stage: 'warning' } }, { puff: { stage: 'swelling' } },
  { radius: CONFIG.arena.rimRadius * 0.8 + 1 },
])('holds back a carom when pressure starts before scheduling or while the pair is forming (%j)', (pressure) => {
  for (const waitForFormation of [false, true]) {
    const { state } = playingGame();
    const cup = tabletop(state);
    cup.clock = 4;
    state.spawnTimer = 1;
    const urgent = placeEnemy(state);
    if (!waitForFormation) Object.assign(urgent, pressure);
    const partner = Object.assign(placeEnemy(state), { kind: 'leaf' });
    updateCarom(state, 0, 1);
    if (waitForFormation) {
      expect(cup.formation.partner).toBe(partner);
      Object.assign(urgent, pressure);
      Object.assign(placeEnemy(state), { kind: 'leaf' });
      state.spawnTimer = 1;
      updateCarom(state, 0.22, 2);
      expect(state.spawnTimer).toBeCloseTo(1.78); // repay the original spawn interval
    }
    expect(cup.pair).toBeNull();
    expect(cup.formation).toBeNull();
  }
});

it('pairs the arrivals three lanes apart, expires at 3.2 s and keeps the normal spawner interval', () => {
  const { state } = playingGame();
  const cup = tabletop(state);
  state.spawnTimer = 1;
  const partner = Object.assign(placeEnemy(state, { lane: 6 }), { kind: 'leaf' });
  updateCarom(state, 3.6, 0);
  expect(state.spawnTimer).toBe(0.22);
  const lead = Object.assign(placeEnemy(state, { lane: 1 }), { kind: 'leaf' });
  state.spawnTimer = 1;
  updateCarom(state, 0.22, 1);
  expect(cup.pair).toEqual({ lead, partner, until: cup.clock + 3.2 });
  expect(lead.angle).toBe(laneAngle(3));
  expect(state.spawnTimer).toBeCloseTo(1.78);
  updateCarom(state, 3.19, 2);
  expect(cup.pair).not.toBeNull();
  updateCarom(state, 0.02, 2);
  expect(cup.pair).toBeNull();
});

function drawing(width) {
  const calls = [];
  const ctx = new Proxy({ canvas: { clientWidth: width }, measureText: () => ({ width: 100 }) }, {
    get: (obj, key) => key in obj ? obj[key] : (...args) => calls.push([key, ...args]),
    set: (_, key, value) => { calls.push([key, value]); return true; },
  });
  return { ctx, calls };
}

it('shows the badge only from hit two, scales up on mobile and honors reduced motion', () => {
  const { state, cup } = pairedCup();
  const small = drawing(356);
  const wide = drawing(860);
  cup.streak = 1;
  drawPrecisionBadge(small.ctx, state, false);
  expect(small.calls).toEqual([]);
  Object.assign(cup, { streak: 6, pulseUntil: 0.34 });
  drawPrecisionBadge(small.ctx, state, true);
  drawPrecisionBadge(wide.ctx, state, false);
  expect(small.calls).toContainEqual(['fillText', 'Duet · 6', 13, 18]);
  expect(small.calls).toContainEqual(['lineWidth', 2]);
  expect(wide.calls).toContainEqual(['lineWidth', 5]);
  expect(small.calls.find(([method]) => method === 'scale')[1]).toBeGreaterThan(1);
  expect(small.calls.filter(([method]) => method === 'arc')).toHaveLength(4);
  expect(small.calls.filter(([method]) => method === 'fillRect')).toHaveLength(2);
  state.autoSteam = true;
  const hidden = drawing(356);
  drawPrecisionBadge(hidden.ctx, state, false);
  expect(hidden.calls).toEqual([]);
});

it('fades a broken streak and an ending link, with a fixed dotted link under reduced motion', () => {
  const { state, cup } = pairedCup();
  Object.assign(cup, { clock: 3, fade: { streak: 6, until: 3.25 } });
  const normal = drawing(860), reduced = drawing(860);
  drawPrecisionBadge(normal.ctx, state, false);
  drawPrecisionBadge(reduced.ctx, state, true);
  expect(normal.calls).toContainEqual(['globalAlpha', 0.5]);
  expect(reduced.calls).toEqual([]);
  drawCarom(normal.ctx, state, false);
  drawCarom(reduced.ctx, state, true);
  expect(normal.calls.some(([key, alpha]) => key === 'globalAlpha' && alpha < 0.5)).toBe(true);
  expect(reduced.calls).toContainEqual(['setLineDash', [2, 6]]);
  expect(reduced.calls.some(([key]) => key === 'globalAlpha')).toBe(false);
  expect(reduced.calls.filter(([key, , , radius]) => key === 'arc' && radius === CONFIG.arena.rimRadius - 9)).toHaveLength(2);
});

it('keeps the real Training Cup outside the mechanics and checkpoint lifecycle', () => {
  const training = createTraining();
  const { state } = training;
  step(training, 4);
  expect(state.phase).toBe('playing');
  expect(tabletop(state)).toBeUndefined();
  expect(precisionSteps(training)).toEqual([]);
  expect(training.exportCheckpoint()).toBeNull();
});
