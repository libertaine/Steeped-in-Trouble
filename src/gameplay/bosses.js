// Shared boss roster, M4 Restless Cup scheduling, Hybrid Ladder progression,
// escalating Tea Cash rewards, and common encounter rules for all four bosses:
// The Daily Grind, The Mycelium Manager, Maestro Kettleby, and The Great Steepini.

import { CONFIG } from '../config.js';
import { PHASE } from '../core/state.js';
import { LANE_STEP, angleDifference, laneAngle } from './arena.js';
import { restoreLife } from './porcelain.js';
import { milkCapacity, sugarCapacity } from './weapons.js';

const G = CONFIG.grind;

/** Salts the shared boss expansion PRNG stream from the pot's seed. */
export const BOSS_SALT = 0xb055e5;

export const ROSTER = Object.freeze(['grind', 'manager', 'kettle', 'magician']);
export const NEW_BOSS_IDS = Object.freeze(['kettle', 'magician']);
export const BOSS_NAMES = Object.freeze({
  grind: 'The Daily Grind',
  manager: 'The Mycelium Manager',
  kettle: 'Maestro Kettleby',
  magician: 'The Great Steepini',
});

/** Encounter rungs. Rung 1 always teaches; later rungs add or combine twists. */
export const RUNGS = Object.freeze([1, 2, 3, 4]);
export const RUNG_LABELS = Object.freeze({ 1: 'Introduction', 2: 'Rematch', 3: 'Advanced', 4: 'Late-game' });

export const BOSS_INTRO = 4.6;
export const BOSS_OUTRO_MIN = G.outroMin;

/** When each new boss first appears: this many cups into Chapter 3 (no new chapter). */
export const DEBUT_CUP = Object.freeze({ kettle: 5, magician: 12 });

/** M4 Restless Cup: chance at 4, 5, 6, 7 and 8+ cups since the last boss of any kind. */
export const REMATCH_MIN_GAP = 4;
export const RESTLESS = Object.freeze([0.15, 0.25, 0.4, 0.6, 1]);

/**
 * Arcade and Chill differ in warning time, attack spacing, how many threats
 * may overlap, counter windows and rematch complexity. Health, the clock,
 * the three-scald rule and rewards are shared, so a Chill victory is the
 * same victory.
 */
export const MODE_LEVERS = Object.freeze({
  arcade: Object.freeze({ telegraph: 1, gap: 1, counter: 1, overlap: true, tempo: 1, maxStep: 3, complexity: 0 }),
  chill: Object.freeze({ telegraph: 1.3, gap: 1.2, counter: 1.35, overlap: false, tempo: 1, maxStep: 2, complexity: -1 }),
});

export const levers = (state) => MODE_LEVERS[state?.mode] ?? MODE_LEVERS.arcade;

/** Each boss's ladder: what each rung adds, used by the intro card and HUD. */
export const LADDERS = Object.freeze({
  grind: Object.freeze({
    1: { name: 'House Blend', adds: 'Steam the open safety valve.', twists: [] },
    2: {
      name: 'Return Service',
      adds: 'Steam the gold-diamond bean to send it back for 4. Steam on the shut machine builds back-pressure.',
      twists: ['returnService', 'backPressure'],
    },
    3: {
      name: 'Crema Shield',
      adds: 'Shield phases close the valve; returns and ricochet beans take over.',
      twists: ['returnService', 'backPressure', 'cremaShield', 'ricochet'],
    },
    4: {
      name: 'Double Shot',
      adds: 'A decoy valve opens too. Only the real one vents steam.',
      twists: ['returnService', 'backPressure', 'cremaShield', 'ricochet', 'decoy'],
    },
  }),
  manager: Object.freeze({
    1: { name: 'Quick Sync', adds: 'Cut roots, pop memos, and dodge the all-hands meeting.', twists: [] },
    2: {
      name: 'Org Chart',
      adds: 'Root chains report to a line manager. Clear it and the chain collapses. Reply to the invite.',
      twists: ['orgChart', 'replyAll'],
    },
    3: {
      name: 'The Agenda',
      adds: 'Meetings announce a second wave, and circulars send three memos at once. Plan a route.',
      twists: ['orgChart', 'replyAll', 'agenda', 'circular'],
    },
    4: {
      name: 'Hostile Takeover',
      adds: 'Filed memos open branch offices at the rim. Roots sprout in pairs.',
      twists: ['orgChart', 'replyAll', 'agenda', 'circular', 'satellite', 'reorg'],
    },
  }),
  kettle: Object.freeze({
    1: { name: 'Overture', adds: 'Steam each glowing note on the beat. Follow the melody out of the whistle.', twists: [] },
    2: { name: 'Corked', adds: 'Hold your lane and steam the open spout to cork the whistle.', twists: ['cork'] },
    3: { name: 'Allegro', adds: 'A boiling sweep chases the melody, and the tempo rises.', twists: ['cork', 'sweep', 'accelerando'] },
    4: { name: 'Grand Finale', adds: 'Pincer sweeps straight into the whistle, at full tempo.', twists: ['cork', 'sweep', 'accelerando', 'pincer'] },
  }),
  magician: Object.freeze({
    1: { name: 'The Classic', adds: 'Follow Gerald under the cups, then steam the right one.', twists: [] },
    2: { name: 'Pick a Card', adds: 'Card fans fly during the shuffle. Return the marked card.', twists: ['cards', 'markedCard'] },
    3: {
      name: 'Sawn in Half',
      adds: 'Four cups, a feint, and a saw across the cup while you choose.',
      twists: ['cards', 'markedCard', 'fourCups', 'feint', 'saw'],
    },
    4: {
      name: 'The Grand Illusion',
      adds: 'Double swaps, two feints and the saw, faster.',
      twists: ['cards', 'markedCard', 'fourCups', 'feint', 'saw', 'doubleSwap'],
    },
  }),
});

/** Tea Cash for a victory: debut/milestone 15, rematches escalating 10 / 12 / 15 by rung. */
export const VICTORY_CASH = Object.freeze({ first: 15, 2: 10, 3: 12, 4: 15 });

export function victoryCash({ debut = false, rung = 2 } = {}) {
  if (debut) return VICTORY_CASH.first;
  return VICTORY_CASH[rung] ?? VICTORY_CASH[2];
}

/**
 * Hybrid Ladder cup floors for Arcade (Rung 3 from Cup 45, Rung 4 from Cup 70).
 * Arcade caps cup-floor lift to `wins + 2` so restored late-game saves step
 * Rung 1 → Rung 3 → Rung 4 rather than jumping straight to Rung 4.
 * Chill advances by victories only and tops out at Rung 3 (Advanced).
 */
export const CUP_FLOOR = Object.freeze([[70, 4], [45, 3], [0, 2]]);
export const CHILL_TOP = 3;

export function rungFor({ wins = 0, cup = 1, mode = 'arcade', cupFloor = CUP_FLOOR } = {}) {
  const floor = cupFloor.find(([from]) => cup >= from)[1];
  const arcadeFloor = Math.min(wins + 2, floor);
  const raw = Math.max(1 + wins, mode === 'chill' ? 2 : arcadeFloor);
  return Math.max(2, Math.min(mode === 'chill' ? CHILL_TOP : 4, raw));
}

/** A rung's twists for any boss. */
export function twistsForBoss(boss, rung) {
  return [...LADDERS[boss][rung].twists];
}

export const isNewBoss = (id) => NEW_BOSS_IDS.includes(id);

// ── Boss ledger (persisted in state.bossBook) ───────────────────────────

const emptyEntry = () => ({ wins: 0, escapes: 0, appearances: 0, last: 0 });

/** A fresh per-pot boss ledger. */
export function createBossBook() {
  const book = Object.fromEntries(ROSTER.map((id) => [id, emptyEntry()]));
  book.lastBoss = 0;
  return book;
}

/**
 * Infer a boss book from a v0.27.1 (Schema 7) save: a beaten milestone counts
 * as one win and one appearance, each Manager rematch as one more appearance,
 * and nothing else is invented. New bosses start unmet.
 */
export function seedBossBook(state) {
  const book = createBossBook();
  if (state.grindAfter === null && state.lastGrind > 0) {
    Object.assign(book.grind, { wins: 1, appearances: 1, last: state.lastGrind });
  }
  if (state.progress?.chapter >= 3) {
    Object.assign(book.manager, { wins: 1, appearances: 1 + (state.managerVisits ?? 0), last: state.lastManager ?? 0 });
  }
  book.lastBoss = Math.max(state.lastGrind ?? 0, state.lastManager ?? 0);
  return book;
}

// ── M4 Restless Cup scheduling ──────────────────────────────────────────

function ch3Start(state) {
  return state.progress.chapter >= 3 ? state.progress.starts[2] : null;
}

function rematchPool(state) {
  const pool = [];
  for (const id of ROSTER) {
    const entry = state.bossBook[id];
    if (id === 'grind' && state.grindAfter === null && entry.appearances > 0) pool.push(id);
    else if (id === 'manager' && state.progress.chapter >= 3) pool.push(id);
    else if (isNewBoss(id) && entry.appearances > 0) pool.push(id);
  }
  return pool;
}

function debutWaiting(state) {
  const start = ch3Start(state);
  if (start === null) return null;
  for (const id of NEW_BOSS_IDS) {
    if (state.bossBook[id].appearances > 0) continue;
    if (state.round >= start + DEBUT_CUP[id] - 1 && state.round - state.bossBook.lastBoss >= 2) return id;
  }
  return null;
}

/** The least recently seen boss, never the one just met unless it is alone. */
function leastRecent(state, pool) {
  const book = state.bossBook;
  const sorted = [...pool].sort((a, b) => book[a].last - book[b].last || ROSTER.indexOf(a) - ROSTER.indexOf(b));
  const fresh = sorted.filter((id) => book[id].last !== book.lastBoss || book.lastBoss === 0);
  return (fresh.length ? fresh : sorted)[0];
}

function chooseRematch(state, rng) {
  const pool = rematchPool(state);
  if (!pool.length) return null;
  const since = state.round - state.bossBook.lastBoss;
  if (since < REMATCH_MIN_GAP) return null;
  const chance = RESTLESS[Math.min(RESTLESS.length - 1, since - REMATCH_MIN_GAP)];
  return rng.next() < chance ? leastRecent(state, pool) : null;
}

/** The rung a boss is met at now: debuts and unbeaten new-boss retries teach (Rung 1); rematches follow Hybrid Ladder. */
export function rungNow(state, id, { first = false, cupFloor = CUP_FLOOR } = {}) {
  if (first) return 1;
  const entry = state.bossBook[id];
  if (isNewBoss(id) && entry.wins === 0) return 1;
  return rungFor({ wins: entry.wins, cup: state.round, mode: state.mode, cupFloor });
}

/**
 * At a reading, after milestone and Hot Chocolate Havoc checks: schedule a
 * Chapter 3 debut or M4 Restless Cup rematch, if any. Never stacks with a
 * milestone boss or Hot Chocolate Havoc.
 */
export function scheduleBoss(state, rng, { cupFloor = CUP_FLOOR } = {}) {
  state.bossDue = null;
  if (state.grindDue || state.managerDue) {
    if (state.grindDue && state.grindAfter === null) {
      state.bossDue = { boss: 'grind', rung: rungNow(state, 'grind', { cupFloor }), debut: false };
    } else if (state.managerDue && state.managerAfter === null && state.progress.chapter >= 3) {
      state.bossDue = { boss: 'manager', rung: rungNow(state, 'manager', { cupFloor }), debut: false };
    }
    return;
  }
  if (state.havocDue) return;
  const debut = debutWaiting(state);
  const id = debut ?? chooseRematch(state, rng);
  if (!id) return;
  const unbeatenNew = !debut && isNewBoss(id) && state.bossBook[id].wins === 0;
  state.bossDue = {
    boss: id,
    rung: debut || unbeatenNew ? 1 : rungNow(state, id, { cupFloor }),
    debut: !!debut || unbeatenNew,
  };
  if (id === 'grind') state.grindDue = true;
  else if (id === 'manager') state.managerDue = true;
}

/** Consume the pending encounter spec (or infer it for a direct milestone/test launch). */
export function takeBossSpec(state, id, milestone = false) {
  const spec = state.bossDue?.boss === id
    ? state.bossDue
    : { boss: id, rung: milestone ? 1 : rungNow(state, id), debut: milestone };
  state.bossDue = null;
  return { ...spec, rung: milestone ? 1 : spec.rung, debut: milestone || spec.debut };
}

/** Record an encounter start in the boss book and emit the rung announcement. */
export function noteBossStart(state, spec, emit) {
  const entry = state.bossBook[spec.boss];
  entry.appearances++;
  entry.last = state.round;
  state.bossBook.lastBoss = state.round;
  const ladder = LADDERS[spec.boss][spec.rung];
  emit?.('bossRung', {
    boss: spec.boss, rung: spec.rung, name: ladder.name, adds: ladder.adds, debut: spec.debut,
  });
}

/** Record an encounter outcome in the boss book. */
export function noteBossResult(state, id, result) {
  const entry = state.bossBook[id];
  if (result === 'victory') entry.wins++;
  else entry.escapes++;
}

/** The Chapter 3 boss encounter in progress (or paused), or null. */
export function bossInProgress(state) {
  const inIt = state?.phase === PHASE.BOSS || (state?.phase === PHASE.PAUSED && state.pausedFrom === PHASE.BOSS);
  return inIt ? state.boss ?? null : null;
}

// ── Shared encounter mechanics (Kettleby & Steepini) ────────────────────

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const fury = (b) => 1 - b.health / b.maxHealth;
export const by = ([calm, furious], f) => calm + (furious - calm) * f;

/** Is the spoon within a hazard's hit width of this lane (same rule as Grind & Manager)? */
export const nearSpoonLane = (state, lane) => Math.abs(angleDifference(laneAngle(lane), state.angle)) < LANE_STEP * G.hitHalfWidth;

/** Common encounter state record. Each boss adds its own fields. */
export function baseEncounter(id, { rung = 1, debut = false, mode = 'arcade', health, twists = [] }) {
  return {
    id, rung, debut, mode, twists,
    stage: 'intro', time: 0, left: G.duration, clock: 0,
    health, maxHealth: health, scalds: 0, safe: 0, flinch: 0, rage: 0,
    said: [], result: null, summary: null,
    tally: { damage: 0, counters: 0, counterDamage: 0, sugarDamage: 0, scaldsBy: {} },
  };
}

export const hasTwist = (b, twist) => b.twists.includes(twist);

export function sayBoss({ state, emit }, line) {
  const b = state.boss;
  if (b.said.includes(line)) return;
  b.said.push(line);
  emit('bossSay', { id: b.id, line });
}

/** A hazard reaches the spoon: safe window after each, three scalds and the boss escapes. */
export function scaldBoss(sim, lane, source) {
  const { state, emit } = sim;
  const b = state.boss;
  if (b.safe > 0 || b.stage !== 'fight') return false;
  b.scalds++;
  b.safe = G.safeTime;
  b.tally.scaldsBy[source] = (b.tally.scaldsBy[source] ?? 0) + 1;
  emit('scald', { angle: laneAngle(lane), by: source, scalds: b.scalds, left: G.scalds - b.scalds });
  if (b.scalds >= G.scalds) finishBoss(sim, 'escaped', 'scalds');
  return true;
}

export function damageBoss(sim, amount, angle, { counter = false, sugar = false, kind = 'hit' } = {}) {
  const { state, emit } = sim;
  const b = state.boss;
  if (b.stage !== 'fight' || amount <= 0) return;
  const dealt = Math.min(b.health, amount);
  b.health -= dealt;
  b.flinch = Math.max(b.flinch, counter ? 0.6 : 0.3);
  b.tally.damage += dealt;
  if (counter) { b.tally.counters++; b.tally.counterDamage += dealt; }
  if (sugar) b.tally.sugarDamage += dealt;
  state.score += counter ? 40 : 10;
  emit('bossHit', { id: b.id, angle, damage: dealt, health: b.health, counter, sugar, kind });
  const rage = fury(b) >= 0.8 ? 2 : fury(b) >= 0.5 ? 1 : 0;
  if (rage > b.rage && b.health > 0) {
    b.rage = rage;
    emit('bossRage', { id: b.id, level: rage });
  }
  if (b.health === 0) finishBoss(sim, 'victory');
}

/** Tick shared encounter timers. Returns false once the fight has ended. */
export function tickBossCommon(sim, dt) {
  const b = sim.state.boss;
  b.clock += dt;
  b.safe = Math.max(0, b.safe - dt);
  b.flinch = Math.max(0, b.flinch - dt);
  if (b.stage !== 'fight') return false;
  b.left = Math.max(0, b.left - dt);
  if (b.left === 0) {
    finishBoss(sim, 'escaped', 'time');
    return false;
  }
  return true;
}

/**
 * Victory or escape (idempotent: settles exactly once). Victory pays points,
 * escalating Tea Cash, a Golden Spoon for the next cup, +1 Sugar, +1 Milk on
 * debut, and a Perfect Brew cup restoration (or bonus points when full).
 */
export function finishBoss(sim, result, reason = null) {
  const { state, emit } = sim;
  const b = state.boss;
  if (!b || b.stage === 'outro') return;
  b.stage = 'outro';
  b.time = 0;
  b.result = result;
  state.shots = [];
  state.volleys = {};
  b.onFinish?.(b);
  const summary = {
    id: b.id, rung: b.rung, debut: b.debut, result, reason, perfect: false, cup: false, bonus: 0, cash: 0,
    sugar: 0, milk: 0, scalds: b.scalds, time: b.clock, health: b.health, ...b.tally,
  };
  if (result === 'victory') {
    summary.bonus = G.points;
    summary.cash = victoryCash({ debut: b.debut, rung: b.rung });
    state.teaCash += summary.cash;
    const sugar = state.sugarLeft;
    const milk = state.milkLeft;
    state.sugarLeft = Math.min(sugarCapacity(state), state.sugarLeft + 1);
    if (b.debut) state.milkLeft = Math.min(milkCapacity(state), state.milkLeft + 1);
    summary.sugar = state.sugarLeft - sugar;
    summary.milk = state.milkLeft - milk;
    state.goldenSpoon = Math.max(state.goldenSpoon, G.goldenSpoon);
    if (b.scalds === 0) {
      summary.perfect = true;
      if (restoreLife(sim, G.maxLives, b.id)) summary.cup = true;
      else summary.bonus += G.fullCupPoints;
    }
    state.score += summary.bonus;
  }
  b.summary = summary;
  emit(result === 'victory' ? 'bossDefeat' : 'bossEscape', summary);
}

/**
 * A volley ledger in fire order: each Steam volley settles once as a hit, a
 * miss, or neutral, so one volley moves a chain by at most one step.
 */
export function createLedger() {
  return { pending: new Map(), seen: new Set(), chain: 0, best: 0 };
}

export function noteVolleys(ledger, shots) {
  for (const shot of shots) {
    if (!shot.volley || ledger.seen.has(shot.volley)) continue;
    ledger.seen.add(shot.volley);
    ledger.pending.set(shot.volley, { left: shots.filter((s) => s.volley === shot.volley).length, result: null });
  }
}

export function settleDart(ledger, shot, outcome) {
  const entry = shot.volley ? ledger.pending.get(shot.volley) : null;
  if (!entry || entry.result) return;
  if (outcome === 'hit') entry.result = 'hit';
  else if (--entry.left <= 0) entry.result = outcome;
}

export function settleLedger(ledger, { miss = () => 0 } = {}) {
  const steps = [];
  for (const [id, entry] of ledger.pending) {
    if (!entry.result) break;
    ledger.pending.delete(id);
    if (entry.result === 'hit') {
      ledger.chain++;
      ledger.best = Math.max(ledger.best, ledger.chain);
    } else if (entry.result === 'miss') {
      ledger.chain = miss(ledger.chain);
    }
    steps.push({ result: entry.result, chain: ledger.chain });
  }
  return steps;
}
