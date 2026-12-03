import { CONFIG } from '../config.js';
import { PHASE } from '../core/state.js';
import { laneAngle, laneOf, wrapLane } from './arena.js';
import {
  isPrecisionArrival, precisionTier, PRECISION_BADGE_START, PRECISION_FADE, PRECISION_PULSE,
} from './precision.js';

const cups = new WeakMap(); // Live-table feedback has no checkpoint or historical stats representation.
const oddLinks = new WeakSet(); // Alternate lead direction across cups in the same pot.
const PAIR_GAP = 0.22;
const LINK_LIFE = 3.2;
const CALLOUT_TIME = 0.42;
const URGENT_RADIUS = CONFIG.arena.rimRadius * 0.8;

export const tabletop = (state) => cups.get(state);

export function resetCaromDirection(state) {
  oddLinks.delete(state);
}

export function beginTabletopCup(state) {
  cups.set(state, {
    clock: 0, nextPair: 3.6, formation: null, pair: null, pendingCarom: null, callout: null,
    caroms: 0, pending: new Map(), settledDarts: new WeakSet(),
    streak: 0, pulseUntil: 0, fade: null,
  });
}

export function trackSteamVolley(state, volley, darts) {
  if (state.phase === PHASE.PLAYING && !state.autoSteam) {
    tabletop(state)?.pending.set(volley, { left: darts, special: false, result: null });
  }
}

export function trackSteamDart(state, shot, hit, leaf) {
  const cup = tabletop(state);
  const entry = cup?.pending.get(shot.volley);
  if (!entry || entry.result || state.phase !== PHASE.PLAYING) return;
  // A direct hit settles the whole volley. Other contact is neutral if none of its darts hits a leaf.
  if (hit && leaf) {
    entry.result = 'hit';
    return;
  }
  if (cup.settledDarts.has(shot)) return;
  cup.settledDarts.add(shot);
  entry.special ||= hit;
  if (--entry.left === 0) entry.result = entry.special ? 'neutral' : 'miss';
}

function settlePrecision(cup, emit) {
  let latest = 0;
  for (const [id, entry] of cup.pending) {
    if (!entry.result) break; // A later dart can arrive first. Score the streak in firing order.
    cup.pending.delete(id);
    if (entry.result === 'hit') {
      const tier = precisionTier(cup.streak);
      latest = ++cup.streak;
      cup.fade = null;
      if (precisionTier(latest) > tier) cup.pulseUntil = cup.clock + PRECISION_PULSE;
    } else if (entry.result === 'miss') {
      if (cup.streak >= PRECISION_BADGE_START) {
        cup.fade = { streak: cup.streak, until: cup.clock + PRECISION_FADE };
      }
      cup.streak = 0;
      cup.pulseUntil = 0;
      latest = 0;
    }
  }
  // Only the last uninterrupted step of the frame is voiced.
  if (latest) emit('precisionHit', { streak: latest, tier: precisionTier(latest), arrival: isPrecisionArrival(latest) });
}

export function caromPairPresent(state, pair) {
  return pair && state.enemies.includes(pair.lead) && state.enemies.includes(pair.partner);
}

function underPressure(state) {
  return state.enemies.some((enemy) => enemy.radius >= URGENT_RADIUS
    || enemy.dart?.stage === 'warning' || enemy.wander?.stage === 'warning' || enemy.puff?.stage === 'swelling');
}

/** Pair ordinary arrivals, repaying the shortened interval to the spawner on the next arrival. */
export function updateCarom(state, dt, enemyCountBeforeSpawn) {
  const cup = tabletop(state);
  if (!cup) return;
  cup.clock += dt;
  if (cup.callout?.until <= cup.clock) cup.callout = null;
  if (cup.pair && (!caromPairPresent(state, cup.pair) || cup.pair.until <= cup.clock)) cup.pair = null;
  if (state.enemies.length <= enemyCountBeforeSpawn) return;
  const leaf = state.enemies.at(-1);
  if (cup.formation) {
    const { partner, deferred } = cup.formation;
    cup.formation = null;
    state.spawnTimer += deferred;
    if (leaf.kind === 'leaf' && state.enemies.includes(partner) && !underPressure(state)) {
      const offset = oddLinks.has(state) ? 1 : 0;
      const direction = (state.round + offset) % 2 === 0 ? 1 : -1;
      leaf.angle = laneAngle(wrapLane(laneOf(partner.angle) + 3 * direction));
      cup.pair = { lead: leaf, partner, until: cup.clock + LINK_LIFE };
      if (offset) oddLinks.delete(state);
      else oddLinks.add(state);
    }
    return;
  }
  if (leaf.kind !== 'leaf' || state.rush || cup.pair || cup.clock < cup.nextPair
    || cup.caroms >= 3 || state.kills > state.target - 3 || state.spawnTimer <= PAIR_GAP || underPressure(state)) return;
  cup.formation = { partner: leaf, deferred: state.spawnTimer - PAIR_GAP };
  state.spawnTimer = PAIR_GAP;
  cup.nextPair = cup.clock + 8;
}

export function queueCarom(state, enemy, shot) {
  const cup = tabletop(state);
  if (cup?.pair?.lead !== enemy || !shot.volley || shot.sugar || shot.nova) return;
  cup.pendingCarom = cup.pair;
  cup.pair = null;
}

export function finishTabletopStep(state, emit, clearPartner) {
  const cup = tabletop(state);
  if (!cup) return;
  if (state.phase === PHASE.PLAYING) {
    settlePrecision(cup, emit);
    const pair = cup.pendingCarom;
    cup.pendingCarom = null;
    const index = pair ? state.enemies.indexOf(pair.partner) : -1;
    if (index >= 0) {
      const [partner] = state.enemies.splice(index, 1);
      cup.caroms++;
      cup.callout = { from: pair.lead, to: partner, until: cup.clock + CALLOUT_TIME };
      emit('saucerCarom', { streak: state.autoSteam ? 0 : cup.streak });
      clearPartner(partner);
    }
  }
  if (state.phase !== PHASE.PLAYING) cups.delete(state);
}
