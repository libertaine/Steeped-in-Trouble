// Saucer Carom and Precision Streaks at the edges of the accepted rules: link
// scheduling limits, links that never pay out, cup completion, Double Gilt and
// the encounters that run without the table.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config.js';
import { laneAngle } from '../../src/gameplay/arena.js';
import {
  finishTabletopStep, tabletop, trackSteamDart, trackSteamVolley, updateCarom,
} from '../../src/gameplay/tabletop.js';
import {
  answerShortage, completeRound, finishBonus, placeEnemy, playingGame, step,
} from './helpers.js';

const tableEvents = (game) => game.drainEvents()
  .filter(({ type }) => type === 'precisionHit' || type === 'saucerCarom');

function pairedCup({ lead = { lane: 0, radius: 150 }, partner = { lane: 3, radius: 180 } } = {}) {
  const game = playingGame();
  const { state } = game;
  const pair = { lead: placeEnemy(state, lead), partner: placeEnemy(state, partner), until: 3.2 };
  tabletop(state).pair = pair;
  state.angle = laneAngle(lead.lane);
  return { game, state, cup: tabletop(state), ...pair };
}

/** A cup ready to schedule a link on its next ordinary arrival. */
function schedulingCup() {
  const { state } = playingGame();
  const cup = tabletop(state);
  cup.clock = 4;
  state.spawnTimer = 1;
  return { state, cup };
}

/** One arrival from the spawner, as updateCarom sees it. */
function arrive(state, dt, kind = 'leaf') {
  const before = state.enemies.length;
  const enemy = Object.assign(placeEnemy(state), { kind });
  updateCarom(state, dt, before);
  return enemy;
}

describe('Saucer Carom scheduling', () => {
  it.each([
    ['the cup has already had three caroms', ({ cup }) => { cup.caroms = 3; }],
    ['the previous attempt was under 8 s ago', ({ cup }) => { cup.nextPair = cup.clock + 0.5; }],
    ['fewer than three leaves remain to clear', ({ state }) => { state.kills = state.target - 2; }],
    ['a Rush Hour is under way', ({ state }) => { state.rush = { left: 3 }; }],
    ['a link is already live', ({ state, cup }) => {
      cup.pair = { lead: placeEnemy(state), partner: placeEnemy(state), until: cup.clock + 2 };
    }],
    ['the next arrival is already due', ({ state }) => { state.spawnTimer = 0.2; }],
  ])('schedules nothing when %s', (_, arrange) => {
    const table = schedulingCup();
    arrange(table);
    const { state, cup } = table;
    const timer = state.spawnTimer;
    const live = cup.pair;
    arrive(state, 0);
    expect(cup.formation).toBeNull();
    expect(cup.pair).toBe(live);
    expect(state.spawnTimer).toBe(timer);
  });

  it('spaces link attempts 8 s apart, counted from the start of the last attempt', () => {
    const { state, cup } = schedulingCup();
    arrive(state, 0);
    state.spawnTimer = 1;
    arrive(state, 0.22);
    expect(cup.pair).not.toBeNull();
    cup.pair = null;
    state.spawnTimer = 1;
    arrive(state, 7.7);
    expect(cup.formation).toBeNull();
    arrive(state, 0.1);
    expect(cup.formation).not.toBeNull();
  });

  it('waits 3.6 s into a cup and pairs only ordinary leaves', () => {
    const { state } = playingGame();
    const cup = tabletop(state);
    state.spawnTimer = 1;
    arrive(state, 3.5);
    expect(cup.formation).toBeNull();
    arrive(state, 0.2, 'darter');
    expect(cup.formation).toBeNull();
    const partner = arrive(state, 0);
    expect(cup.formation).toMatchObject({ partner });
  });

  it.each([
    ['the second arrival is not an ordinary leaf', () => {}, 'puffball'],
    ['the partner left the cup first', (state, partner) => state.enemies.splice(state.enemies.indexOf(partner), 1), 'leaf'],
  ])('repays the interval without a link when %s', (_, beforeArrival, kind) => {
    const { state, cup } = schedulingCup();
    const partner = arrive(state, 0);
    expect(state.spawnTimer).toBe(0.22);
    beforeArrival(state, partner);
    state.spawnTimer = 1; // the spawner's next interval, before repayment
    arrive(state, 0.22, kind);
    expect(cup.pair).toBeNull();
    expect(cup.formation).toBeNull();
    expect(state.spawnTimer).toBeCloseTo(1.78);
  });
});

it('pulses the Precision badge only on the hit that reaches a new tier', () => {
  const { state } = playingGame();
  const cup = tabletop(state);
  let volley = 0;
  const hit = () => {
    volley++;
    trackSteamVolley(state, volley, 1);
    trackSteamDart(state, { volley }, true, true);
    finishTabletopStep(state, () => {});
    return cup.pulseUntil;
  };
  cup.clock = 1;
  const pulses = [];
  for (let streak = 1; streak <= 20; streak++) {
    cup.pulseUntil = 0;
    if (hit() > 0) pulses.push([cup.streak, cup.pulseUntil]);
  }
  expect(pulses).toEqual([[1, 1.34], [6, 1.34], [11, 1.34], [16, 1.34]]);
});

describe('links that do not pay out', () => {
  it('clears nothing extra once the link has expired', () => {
    const { game, state, cup, partner } = pairedCup();
    cup.clock = 3.2;
    game.fireSteam();
    step(game, 0.5);
    expect(state.kills).toBe(1);
    expect(state.enemies).toContain(partner);
    expect(cup).toMatchObject({ caroms: 0, pair: null, callout: null });
    expect(tableEvents(game).map(({ type }) => type)).toEqual(['precisionHit']);
  });

  it('drops the link when the lead leaves the cup another way, and the partner stays', () => {
    const { game, state, cup, lead, partner } = pairedCup({ lead: { lane: 0, radius: CONFIG.arena.rimRadius - 1 } });
    lead.speed = 120;
    step(game, 0.5);
    expect(state.enemies).not.toContain(lead);
    expect(state.enemies).toContain(partner);
    expect(cup).toMatchObject({ caroms: 0, pair: null });
    expect(state.kills).toBe(0);
  });

  it('ends the cup on the lead without clearing or rewarding the partner', () => {
    const { game, state } = pairedCup();
    state.spawnTimer = 100;
    state.kills = state.target - 1;
    const score = state.score;
    game.fireSteam();
    step(game, 0.5);
    expect(state.phase).toBe('reading');
    expect(state.kills).toBe(state.target);
    expect(state.score - score).toBe(Math.round(CONFIG.scoring.steamKill * state.modifiers.scoreMultiplier));
    expect(tabletop(state)).toBeUndefined();
    expect(tableEvents(game)).toEqual([]);
  });
});

describe('Double Gilt and Saucer Carom', () => {
  const gilded = (table) => {
    table.state.goldenSpoon = 10;
    table.state.modifiers.twinSteam = true;
    table.game.fireSteam();
    step(table.game, 0.5);
    return table;
  };

  it('never clears a partner twice when the golden splash reaches it first', () => {
    const { game, state, cup, partner } = gilded(pairedCup({ partner: { lane: 0, radius: 110 } }));
    expect(state.enemies).not.toContain(partner);
    expect(state.kills).toBe(2);
    expect(state.roundStats.steamKills).toBe(1);
    expect(cup.caroms).toBe(0);
    expect(tableEvents(game)).toEqual([{ type: 'precisionHit', streak: 1, tier: 1, arrival: false }]);
  });

  it('splashes a third leaf and still caroms to the partner exactly once', () => {
    const table = pairedCup({ partner: { lane: 8, radius: 150 } });
    const bystander = placeEnemy(table.state, { lane: 0, radius: 110 });
    const { game, state, cup, partner } = gilded(table);
    expect(state.enemies).not.toContain(bystander);
    expect(state.enemies).not.toContain(partner);
    expect(state.kills).toBe(3);
    expect(state.roundStats.steamKills).toBe(1);
    expect(cup.caroms).toBe(1);
    expect(tableEvents(game).map(({ type }) => type)).toEqual(['precisionHit', 'saucerCarom']);
  });
});

it('keeps both mechanics out of The Daily Grind, the Mycelium Manager and Hot Chocolate Havoc', () => {
  const game = playingGame();
  const { state } = game;
  const seen = new Set();
  for (let cup = 1; cup < 40 && !(seen.has('grind') && seen.has('manager')); cup++) {
    state.current = null;
    state.modifiers = { ...state.modifiers, laneDrift: false };
    completeRound(game);
    state.offer = null;
    game.primaryAction();
    answerShortage(game);
    if (['grind', 'manager', 'chocolate'].includes(state.phase)) {
      seen.add(state.phase);
      game.primaryAction(); // past the entrance
      game.drainEvents();
      for (let volley = 0; volley < 6; volley++) {
        state.shotCooldown = 0;
        game.fireSteam();
        step(game, 0.25, { left: false, right: false, fire: true });
        expect(tabletop(state)).toBeUndefined();
      }
      expect(tableEvents(game)).toEqual([]);
      finishBonus(game, { win: true });
    }
    game.chooseDay('keep');
    expect(state.phase).toBe('playing');
    expect(tabletop(state)).toMatchObject({ streak: 0, pair: null, caroms: 0, clock: 0 });
  }
  expect(seen).toContain('grind');
  expect(seen).toContain('manager');
});
