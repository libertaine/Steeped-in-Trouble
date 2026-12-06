// The scripted play behind tests/fixtures/pot-0.16.0.json. The generator runs
// it against the v0.16.0 release; the tests run it against this tree. It only
// calls public game methods, so both play out the same.
import { laneAngle } from '../../src/gameplay/arena.js';
import { answerShortage, finishBonus } from '../unit/helpers.js';

/** Finish the cup with a real steam kill (no currents or drift in the way). */
export function killLast(game) {
  const s = game.state;
  s.current = null; s.modifiers.laneDrift = false; s.spawnTimer = 1e6;
  s.kills = s.target - 1;
  s.enemies = [{ angle: s.angle, radius: 200, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1 }];
  s.shotCooldown = 0; game.fireSteam();
  for (let i = 0; i < 15 && s.phase === 'playing'; i++) game.update(1 / 60);
  if (s.phase !== 'reading') throw new Error(`no reading: ${s.phase}`);
}

/** A genuine damaging escape down a lane, then the grace period passes. */
export function spill(game, lane) {
  const s = game.state;
  s.strainerLeft = 0; s.graceTime = 0; s.spawnTimer = 1e6;
  s.enemies.push({ angle: laneAngle(lane), radius: 268, speed: 60, wiggle: 0, shifted: false, size: 10, alpha: 1 });
  const before = s.lives;
  for (let i = 0; i < 60 && s.lives === before; i++) game.update(1 / 60);
  for (let i = 0; i < 70; i++) game.update(1 / 60);
}

/** Leave a reading for the next cup: first upgrade, no errands or adventures, bosses beaten, kettle kept on. */
export function leave(game) {
  game.update(5);
  if (game.state.offer) game.chooseUpgrade(0); else game.primaryAction();
  if (game.state.phase === 'shortage') { game.state.shortage.time = 5; game.chooseErrand('skip'); }
  answerShortage(game);
  finishBonus(game, { win: true });
  if (game.state.phase === 'arcadeOffer') game.chooseInterlude(false); // historical fixture generators
  game.chooseDay('keep');
  if (game.state.phase !== 'playing') throw new Error(`stuck in ${game.state.phase}`);
}

/** What a reading settled, and every original random stream's cursor. */
export function signature(game, streams = Object.keys(game.exportRandom())) {
  const s = game.state;
  const random = game.exportRandom();
  return { round: s.round, nextFortune: s.nextFortune, offer: s.offer, tea: s.tea, score: s.score, lives: s.lives,
    havocDue: s.havocDue, grindDue: s.grindDue, shortageDue: s.shortageDue, ...(Object.hasOwn(s, 'arcadeDue') ? { arcadeDue: s.arcadeDue } : {}), dayPending: s.dayPending,
    heat: s.heat, chapter: s.progress.chapter, random: Object.fromEntries(streams.map((id) => [id, random[id]])) };
}

/**
 * A reading as a release before the Tea Tray (0.19.0) would have recorded it:
 * the tray's cards dropped from the offer, and an offer left empty is none.
 * The tray draws no random numbers, so everything else must already match.
 */
export function withoutTray(reading) {
  if (!reading.offer) return reading;
  const offer = reading.offer.filter((id) => !id.startsWith('tray'));
  return { ...reading, offer: offer.length ? offer : null };
}

/** The schema 5 (0.19.0) state: the Manager's schedule and Mushroom Tea's cup count. */
export const V5_KEYS = Object.freeze(['managerAfter', 'lastManager', 'managerVisits', 'managerDue', 'manager',
  'mushroomCups', 'strangeFirst', 'rush', 'mode']);

/** The schema 8 (0.28.0) state: four-boss M4 ledger, pending encounter, and active Chapter 3 boss. */
export const V8_KEYS = Object.freeze(['bossBook', 'bossDue', 'boss']);

/** A copy of an object without some keys. */
export const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

export const retiredState = ['run', 'interlude', 'dailyPour', 'biscuitBreakout', 'crossingStreet', 'aerialDiscoveries', 'arcade', 'arcadeDue'];
export const retiredStreams = ['teaRun', 'dailyPour', 'biscuitBreakout', 'crossingStreet'];
/** Compare readings on the fields and streams available before BOSS-R2. */
const tabletopReading = (reading) => ({
  ...omit(reading, ['arcadeDue']),
  random: omit(reading.random, [...retiredStreams, 'bosses']),
});

/** Paired historical readings after accounting for the changed rematch schedule. */
export function historicalReadings(current, recorded) {
  if (current.length !== recorded.length) throw new Error('Historical comparison requires every recorded reading');
  const readings = [[], []];
  let rematchesDiffer = false;
  let previousHadGrind = false;
  for (let i = 0; i < current.length; i++) {
    const pair = [current[i], recorded[i]];
    for (const [side, raw] of pair.entries()) {
      const value = tabletopReading(raw);
      // Once chapter 2 opens, M4 uses a separate RNG for rematch draws.
      // The original stream's seed and all ordinary-cup cursors still match.
      if (recorded[i].chapter >= 2) {
        delete value.grindDue;
        value.random.boss = { seed: value.random.boss.seed };
      }
      if (rematchesDiffer) {
        // A different earlier fight can change the running score and life
        // total. Compare the local change whenever neither side fought Grind.
        if (previousHadGrind) {
          delete value.score;
          delete value.lives;
        } else {
          const prev = (side === 0 ? current : recorded)[i - 1];
          value.score -= prev.score;
          value.lives -= prev.lives;
        }
      }
      readings[side].push(value);
    }
    previousHadGrind = pair.some((reading) => reading.grindDue);
    if (recorded[i].chapter >= 2 && current[i].grindDue !== recorded[i].grindDue) rematchesDiffer = true;
  }
  return readings;
}

/**
 * Keep The Mycelium Manager (0.19.0) out of a pot recorded before it existed,
 * so everything else can be checked against the recording for every cup.
 * It draws only from its own stream, so this changes nothing else.
 */
export function withoutManager(game) {
  game.state.managerAfter = null;
}

/**
 * Restore a checkpoint and play `rounds` more cups, recording each reading,
 * with the Manager kept out of the way unless `manager` is set.
 */
export function continueFrom(createGame, checkpoint, rounds, streams, { manager = false } = {}) {
  const game = createGame({ checkpoint: structuredClone(checkpoint) });
  const out = [];
  for (let i = 0; i < rounds; i++) {
    if (!manager) withoutManager(game);
    leave(game);
    if (!manager) withoutManager(game);
    killLast(game);
    out.push(signature(game, streams));
  }
  return { game, readings: out };
}

/** An undefended pot: no input at all until the cup is lost. Where every leaf goes, sampled twice a second. */
export function undefended(game, seconds = 120) {
  const s = game.state;
  const r6 = (n) => Math.round(n * 1e6) / 1e6;
  const trace = [];
  for (let frame = 0; frame < seconds * 60 && s.phase === 'playing'; frame++) {
    game.update(1 / 60);
    if (frame % 30 === 0) trace.push({ frame, lives: s.lives, enemies: s.enemies.map((e) => [r6(e.angle), r6(e.radius)]) });
  }
  return { trace, phase: s.phase, lives: s.lives, score: s.score };
}
