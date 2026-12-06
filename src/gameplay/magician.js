// The Great Steepini: a stage-magician teapot in a top hat, with his
// assistant Gerald, a sugar cube in a tiny cape. He plays the cups and ball
// with teacups on the cup's own lanes.
//
//   - A trick: the cups lift to show Gerald, settle, and shuffle. When
//     Steepini says "Choose!", the first Steam dart to reach a cup is the
//     guess. The right cup deals 10 and leaves Steepini bowing (open to
//     Steam); a wrong cup releases doves.
//   - Heckling: Steam tinking off a cup mid-shuffle adds a swap and withholds
//     marked cards for that shuffle.
//   - Pick a Card (rematch): fans of cards fly during the shuffle; steaming
//     the gold-backed marked card returns it for 5 and makes Gerald peek.
//   - Sawn in Half (advanced): four cups, a feint, and a saw during the guess.
//   - The Grand Illusion (late-game): double swaps and two feints, faster.
//
// Milk slows the shuffle and washes cards/doves back; Sugar lifts every cup
// its darts reach without releasing doves.

import { CONFIG } from '../config.js';
import { LANES, LANE_STEP, angleDifference, laneAngle, laneOf, wrapLane } from './arena.js';
import {
  baseEncounter, damageBoss, hasTwist, levers, nearSpoonLane, sayBoss, scaldBoss, tickBossCommon,
} from './bosses.js';
import { advanceEnemy } from './enemies.js';
import { spoonLane } from './player.js';
import { findStrikingShot, spendDart, steamSpeed } from './weapons.js';

const RIM = CONFIG.arena.rimRadius;
const TOL = CONFIG.collision.radialTolerance;

export const MAGICIAN = Object.freeze({
  health: 48,
  bodyRadius: 84,
  cupRadius: 158,
  swing: 24,
  cupCount: [3, 3, 4, 4],
  swaps: [4, 6, 6, 8],
  swapTime: [0.62, 0.52, 0.47, 0.42],
  show: 1.2,
  settle: 0.35,
  guess: 3.2,
  reveal: 0.75,
  bow: 2.0,
  between: 0.6,
  guessDamage: 10,
  bowDamage: 1,
  bowSugar: 3,
  cardDamage: 5,
  doveDelay: 0.55,
  doveSpeed: 165,
  cardSpeed: 150,
  returnSpeed: 460,
  cardEvery: [1.7, 1.25],
  sawWarn: 1.0,
  sawCut: 0.45,
  peek: 0.7,
  milkSlow: 1.6,
  milkTime: 4,
  dwell: 0.3,
  heckles: [1, 2, 2, 2],
});

const SLOTS = { 3: [-4, 0, 4], 4: [-6, -2, 2, 6] };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

export function createMagician({ rung = 1, debut = false, mode = 'arcade', twists = [] } = {}) {
  const m = baseEncounter('magician', { rung, debut, mode, health: MAGICIAN.health, twists });
  const count = hasTwist(m, 'fourCups') ? 4 : 3;
  return Object.assign(m, {
    count,
    center: 0,
    slots: [],
    cups: [],
    gerald: 0,
    trick: { stage: 'between', time: 0, length: 0.2, swaps: [], next: 0, guessed: null, saw: null, n: 0 },
    projectiles: [],
    cardTimer: 0,
    slow: 0,
    peek: 0,
    dwell: { lane: null, time: 0 },
    nextId: 1,
    tally: {
      ...m.tally, tricks: 0, right: 0, wrong: 0, timeouts: 0, cards: 0, marked: 0, doves: 0, bowHits: 0,
      sugarGuesses: 0, peeks: 0, saws: 0, heckles: 0,
    },
  });
}

const L = (m) => levers({ mode: m.mode });
const cupAngle = (m, cup) => {
  const from = laneAngle(m.slots[cup.from ?? cup.slot]);
  const to = laneAngle(m.slots[cup.to ?? cup.slot]);
  const t = cup.to === undefined || cup.to === null ? 0 : ease(cup.t);
  return from + angleDifference(to, from) * t;
};

/** Current polar position of cup `index`: { angle, radius, lift }. */
export function cupPosition(m, index) {
  const cup = m.cups[index];
  const moving = cup.to !== null && cup.to !== undefined;
  const bow = moving ? Math.sin(Math.PI * cup.t) * MAGICIAN.swing * cup.side : 0;
  return { angle: cupAngle(m, cup), radius: MAGICIAN.cupRadius + bow, lift: cup.lift };
}

function layTable(sim, center) {
  const m = sim.state.boss;
  m.center = wrapLane(center);
  m.slots = SLOTS[m.count].map((d) => wrapLane(m.center + d));
  if (!m.cups.length) m.cups = m.slots.map((_, i) => ({ slot: i, from: null, to: null, t: 0, lift: 0, side: 1, feint: false }));
}

function planSwaps(m, rng) {
  const n = MAGICIAN.swaps[m.rung - 1] + (m.mode === 'chill' && m.rung > 1 ? -1 : 0);
  const swaps = [];
  const feints = hasTwist(m, 'feint') ? (hasTwist(m, 'doubleSwap') ? 2 : 1) : 0;
  const feintAt = new Set();
  while (feintAt.size < feints) feintAt.add(1 + rng.int(n - 1));
  for (let k = 0; k < n; k++) {
    const pairs = [];
    const first = rng.int(m.count - 1);
    pairs.push([first, first + 1]);
    if (hasTwist(m, 'doubleSwap') && m.count === 4 && k % 2 === 1) {
      const rest = [0, 1, 2, 3].filter((s) => s !== first && s !== first + 1);
      if (rest.length === 2) pairs.push(rest);
    } else if (m.count === 4 && hasTwist(m, 'feint') && rng.next() < 0.2) {
      pairs[0] = [0, 3];
    }
    swaps.push({ pairs, feint: feintAt.has(k) });
  }
  return swaps;
}

function startTrick(sim) {
  const { state, rng, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  t.n++;
  m.tally.tricks++;
  const turn = m.rung === 1 || t.n === 1 ? 0 : (2 + rng.int(3)) * (rng.next() < 0.5 ? -1 : 1);
  layTable(sim, (t.n === 1 ? spoonLane(state) : m.center) + turn);
  for (const [i, cup] of m.cups.entries()) Object.assign(cup, { slot: i, from: null, to: null, t: 0, lift: 1 });
  m.gerald = rng.int(m.count);
  Object.assign(t, {
    stage: 'show', time: 0, length: MAGICIAN.show * L(m).telegraph, swaps: planSwaps(m, rng), next: 0,
    guessed: null, saw: null, right: null, heckles: 0,
  });
  m.cardTimer = 0.9;
  emit('trickShow', { id: 'magician', slots: [...m.slots], gerald: m.slots[m.gerald], turn, trick: t.n });
  if (t.n === 1) sayBoss(sim, 'observe');
}

const cupInSlot = (m, slot) => m.cups.findIndex((c) => c.slot === slot);

function nextSwap(sim) {
  const { state, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  if (t.next >= t.swaps.length) {
    Object.assign(t, { stage: 'settle', time: 0, length: MAGICIAN.settle });
    return;
  }
  const swap = t.swaps[t.next++];
  for (const [a, b] of swap.pairs) {
    const ca = m.cups[cupInSlot(m, a)];
    const cb = m.cups[cupInSlot(m, b)];
    Object.assign(ca, { from: a, to: b, t: 0, side: 1, feint: swap.feint });
    Object.assign(cb, { from: b, to: a, t: 0, side: -1, feint: swap.feint });
  }
  t.swapTime = MAGICIAN.swapTime[m.rung - 1] * (m.mode === 'chill' ? 1.3 : 1);
  emit('cupSwap', { id: 'magician', pairs: swap.pairs.map(([a, b]) => [m.slots[a], m.slots[b]]), feint: swap.feint });
}

function updateShuffle(sim, dt) {
  const m = sim.state.boss;
  const t = m.trick;
  const moving = m.cups.filter((c) => c.to !== null);
  if (!moving.length) {
    nextSwap(sim);
    return;
  }
  const rate = 1 / (t.swapTime * (m.slow > 0 ? MAGICIAN.milkSlow : 1));
  for (const cup of moving) {
    if (cup.feint) {
      cup.t += rate * dt * 2;
      if (cup.t >= 0.45 && !cup.turned) {
        cup.turned = true;
        sim.emit('feint', { id: 'magician' });
        sayBoss(sim, 'orIsIt');
      }
      if (cup.turned) {
        cup.t -= rate * dt * 4;
        if (cup.t <= 0) Object.assign(cup, { from: null, to: null, t: 0, feint: false, turned: false });
      }
      continue;
    }
    cup.t = Math.min(1, cup.t + rate * dt);
    if (cup.t >= 1) Object.assign(cup, { slot: cup.to, from: null, to: null, t: 0 });
  }
}

function openGuess(sim) {
  const { state, rng, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  Object.assign(t, { stage: 'guess', time: 0, length: MAGICIAN.guess * (m.mode === 'chill' ? 1.25 : 1) });
  emit('trickGuess', { id: 'magician', slots: [...m.slots], time: t.length });
  sayBoss(sim, 'choose');
  if (hasTwist(m, 'saw')) {
    const lane = m.slots[rng.int(m.count)];
    t.saw = {
      lanes: [lane, wrapLane(lane + LANES / 2)], stage: 'warn', time: 0,
      length: MAGICIAN.sawWarn * L(m).telegraph, at: 0.5 + rng.range(0, 0.6),
    };
    m.tally.saws++;
  }
}

function updateSaw(sim, dt) {
  const { state, emit } = sim;
  const m = state.boss;
  const saw = m.trick.saw;
  if (!saw) return;
  if (saw.at > 0) {
    saw.at -= dt;
    if (saw.at <= 0) emit('sawWarn', { id: 'magician', lanes: [...saw.lanes], time: saw.length });
    return;
  }
  saw.time += dt;
  if (saw.stage === 'warn' && saw.time >= saw.length) {
    Object.assign(saw, { stage: 'cut', time: 0, length: MAGICIAN.sawCut });
    emit('sawCut', { id: 'magician', lanes: [...saw.lanes] });
    sayBoss(sim, 'voila');
  } else if (saw.stage === 'cut') {
    const lane = saw.lanes.find((l) => nearSpoonLane(state, l));
    if (lane !== undefined) scaldBoss(sim, lane, 'saw');
    if (saw.time >= saw.length) m.trick.saw = null;
  }
}

function releaseDoves(sim, lane) {
  const { state, emit } = sim;
  const m = state.boss;
  const lanes = [wrapLane(lane - 1), lane, wrapLane(lane + 1)];
  for (const l of lanes) {
    m.projectiles.push({
      id: m.nextId++, kind: 'dove', angle: laneAngle(l), radius: MAGICIAN.cupRadius, home: MAGICIAN.cupRadius,
      speed: MAGICIAN.doveSpeed, wait: MAGICIAN.doveDelay * L(m).telegraph, backwash: 0, alpha: 1, shifted: true,
    });
  }
  emit('doves', { id: 'magician', lanes, time: MAGICIAN.doveDelay * L(m).telegraph });
}

function guess(sim, index, shot) {
  const { state, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  if (t.guessed !== null && !shot.sugar) return;
  const right = index === m.gerald;
  if (t.guessed === null) {
    t.guessed = index;
    t.right = right;
    Object.assign(t, { stage: 'reveal', time: 0, length: MAGICIAN.reveal });
  }
  m.cups[index].lift = 1;
  if (shot.sugar) m.tally.sugarGuesses++;
  emit('cupLift', { id: 'magician', lane: m.slots[m.cups[index].slot], right, sugar: shot.sugar });
  if (right && t.right !== 'paid') {
    t.right = 'paid';
    t.guessed = index;
    m.tally.right++;
    emit('trickRight', { id: 'magician', lane: m.slots[m.cups[index].slot] });
    sayBoss(sim, 'bravo');
    damageBoss(sim, MAGICIAN.guessDamage, laneAngle(m.slots[m.cups[index].slot]), { counter: true, sugar: shot.sugar, kind: 'guess' });
  } else if (!right && !shot.sugar) {
    m.tally.wrong++;
    emit('trickWrong', { id: 'magician', lane: m.slots[m.cups[index].slot] });
    releaseDoves(sim, m.slots[m.cups[index].slot]);
  }
}

function throwCards(sim) {
  const { state, rng, emit } = sim;
  const m = state.boss;
  const spoon = spoonLane(state);
  const fan = rng.next() < 0.5 ? [-2, 0, 2] : [-1, 1];
  const thin = !L(m).overlap && fan.length > 2 ? [-2, 2] : fan;
  const flanks = thin.map((d, i) => [d, i]).filter(([d]) => d !== 0).map(([, i]) => i);
  const marked = hasTwist(m, 'markedCard') && !(m.trick.heckles > 0) && flanks.length ? flanks[rng.int(flanks.length)] : -1;
  const lanes = thin.map((d) => wrapLane(spoon + d));
  lanes.forEach((l, i) => m.projectiles.push({
    id: m.nextId++, kind: i === marked ? 'marked' : 'card', angle: laneAngle(l),
    radius: MAGICIAN.bodyRadius + 6, home: MAGICIAN.bodyRadius + 6, speed: MAGICIAN.cardSpeed, wait: 0, backwash: 0, alpha: 0.5,
    shifted: true, spin: rng.range(0, 6),
  }));
  m.tally.cards += lanes.length;
  emit('cards', { id: 'magician', lanes, marked: marked >= 0 ? lanes[marked] : null });
}

function updateTrick(sim, dt) {
  const { state, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  t.time += dt;
  switch (t.stage) {
    case 'between':
      if (t.time >= t.length) startTrick(sim);
      break;
    case 'show':
      if (t.time >= t.length * 0.7) for (const cup of m.cups) cup.lift = Math.max(0, cup.lift - dt / (t.length * 0.3));
      if (t.time >= t.length) {
        for (const cup of m.cups) cup.lift = 0;
        Object.assign(t, { stage: 'shuffle', time: 0 });
        emit('shuffle', { id: 'magician', swaps: t.swaps.length });
      }
      break;
    case 'shuffle':
      updateShuffle(sim, dt);
      if (hasTwist(m, 'cards')) {
        m.cardTimer -= dt;
        if (m.cardTimer <= 0) {
          throwCards(sim);
          const [calm, angry] = MAGICIAN.cardEvery;
          m.cardTimer = (calm + (angry - calm) * (1 - m.health / m.maxHealth)) * L(m).gap;
        }
      }
      break;
    case 'settle':
      if (t.time >= t.length) openGuess(sim);
      break;
    case 'guess':
      updateSaw(sim, dt);
      if (t.time >= t.length) {
        m.tally.timeouts++;
        emit('trickTimeout', { id: 'magician', gerald: m.slots[m.cups[m.gerald].slot] });
        sayBoss(sim, 'tooSlow');
        for (const cup of m.cups) cup.lift = 1;
        for (const [i, cup] of m.cups.entries()) {
          if (i === m.gerald) continue;
          m.projectiles.push({
            id: m.nextId++, kind: 'dove', angle: laneAngle(m.slots[cup.slot]), radius: MAGICIAN.cupRadius,
            home: MAGICIAN.cupRadius, speed: MAGICIAN.doveSpeed, wait: MAGICIAN.doveDelay * L(m).telegraph, backwash: 0, alpha: 1,
            shifted: true,
          });
        }
        Object.assign(t, { stage: 'reveal', time: 0, length: MAGICIAN.reveal, guessed: -1, right: false });
      }
      break;
    case 'reveal':
      updateSaw(sim, dt);
      m.cups[m.gerald].lift = 1;
      if (t.time >= t.length) {
        if (t.right === 'paid') {
          Object.assign(t, { stage: 'bow', time: 0, length: MAGICIAN.bow * L(m).counter });
          emit('bow', { id: 'magician', time: t.length });
        } else {
          Object.assign(t, { stage: 'between', time: 0, length: MAGICIAN.between });
        }
      }
      break;
    case 'bow':
      if (t.time >= t.length) {
        emit('bowEnd', { id: 'magician' });
        Object.assign(t, { stage: 'between', time: 0, length: MAGICIAN.between });
      }
      break;
    default:
      break;
  }
}

function updateProjectiles(sim, dt) {
  const { state, emit } = sim;
  const m = state.boss;
  for (let i = m.projectiles.length - 1; i >= 0; i--) {
    const p = m.projectiles[i];
    if (p.kind === 'return') {
      p.radius -= MAGICIAN.returnSpeed * dt;
      if (p.radius > MAGICIAN.bodyRadius) continue;
      m.projectiles.splice(i, 1);
      m.tally.marked++;
      m.peek = MAGICIAN.peek;
      m.tally.peeks++;
      emit('peek', { id: 'magician', lane: laneOf(cupPosition(m, m.gerald).angle) });
      sayBoss(sim, 'ahem');
      damageBoss(sim, MAGICIAN.cardDamage, p.angle, { counter: true, kind: 'card' });
      if (m.stage !== 'fight') return;
      continue;
    }
    if (p.wait > 0) {
      p.wait -= dt;
      continue;
    }
    if (p.kind === 'card' || p.kind === 'marked') p.spin = (p.spin ?? 0) + dt * 9;
    advanceEnemy(p, sim, dt);
    const struck = findStrikingShot(state.shots, p);
    if (struck >= 0) {
      const shot = state.shots[struck];
      if (!shot.sugar) spendDart(state, state.shots.splice(struck, 1)[0], true);
      m.projectiles.splice(i, 1);
      state.score += 5;
      if (p.kind === 'marked' && !shot.sugar) {
        m.projectiles.push({ ...p, kind: 'return' });
        emit('cardReturn', { id: 'magician', angle: p.angle, radius: p.radius });
      } else {
        emit(p.kind === 'dove' ? 'dovePop' : 'cardCrunch', { id: 'magician', angle: p.angle, radius: p.radius, sugar: shot.sugar });
      }
      continue;
    }
    if (p.radius < RIM - 8) continue;
    m.projectiles.splice(i, 1);
    if (p.kind === 'dove') m.tally.doves++;
    const lane = laneOf(p.angle);
    if (nearSpoonLane(state, lane) && scaldBoss(sim, lane, p.kind === 'dove' ? 'dove' : 'card')) {
      if (m.stage !== 'fight') return;
    } else {
      emit('flutter', { id: 'magician', angle: p.angle, kind: p.kind });
    }
  }
}

function heckle(sim) {
  const { state, rng, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  if ((t.heckles ?? 0) >= MAGICIAN.heckles[m.rung - 1]) return;
  t.heckles = (t.heckles ?? 0) + 1;
  m.tally.heckles = (m.tally.heckles ?? 0) + 1;
  const first = rng.int(m.count - 1);
  t.swaps.push({ pairs: [[first, first + 1]], feint: false });
  emit('heckle', { id: 'magician', extra: t.heckles });
  sayBoss(sim, 'heckler');
}

function resolveShots(sim) {
  const { state, emit } = sim;
  const m = state.boss;
  const t = m.trick;
  for (let i = state.shots.length - 1; i >= 0 && m.stage === 'fight'; i--) {
    const shot = state.shots[i];
    if (Math.abs(shot.radius - MAGICIAN.cupRadius) < TOL + MAGICIAN.swing * 0.5) {
      const index = m.cups.findIndex((_, k) => {
        const at = cupPosition(m, k);
        return Math.abs(shot.radius - at.radius) < TOL && Math.abs(angleDifference(at.angle, shot.angle)) < LANE_STEP * 0.5;
      });
      if (index >= 0) {
        if (shot.cupDone?.includes(index)) continue;
        if (t.stage === 'guess' || (shot.sugar && t.stage === 'reveal' && t.guessed !== null)) {
          if (shot.sugar) {
            (shot.cupDone ??= []).push(index);
            guess(sim, index, shot);
            continue;
          }
          state.shots.splice(i, 1);
          spendDart(state, shot, true);
          guess(sim, index, shot);
          continue;
        }
        if (m.cups[index].lift > 0.5) continue;
        state.shots.splice(i, 1);
        spendDart(state, shot, true);
        emit('tink', { id: 'magician', angle: shot.angle, sugar: shot.sugar });
        if (t.stage === 'shuffle' && !shot.sugar) heckle(sim);
        continue;
      }
    }
    if (shot.radius > MAGICIAN.bodyRadius) continue;
    state.shots.splice(i, 1);
    spendDart(state, shot, true);
    if (t.stage === 'bow') {
      m.tally.bowHits++;
      damageBoss(sim, shot.sugar ? MAGICIAN.bowSugar : MAGICIAN.bowDamage, shot.angle, { sugar: shot.sugar, kind: 'bow' });
    } else {
      emit('wand', { id: 'magician', angle: shot.angle, sugar: shot.sugar });
    }
  }
}

export function updateMagician(sim, dt) {
  const { state } = sim;
  const m = state.boss;
  if (!tickBossCommon(sim, dt)) return;
  m.slow = Math.max(0, m.slow - dt);
  m.peek = Math.max(0, m.peek - dt);
  const lane = spoonLane(state);
  m.dwell = m.dwell.lane === lane ? { lane, time: m.dwell.time + dt } : { lane, time: 0 };
  updateTrick(sim, dt);
  if (m.stage !== 'fight') return;
  resolveShots(sim);
  if (m.stage !== 'fight') return;
  updateProjectiles(sim, dt);
}

/** Milk: slows the shuffle and washes cards/doves back. */
export function milkMagician({ state, emit }) {
  const m = state.boss;
  m.slow = MAGICIAN.milkTime;
  const cloud = state.clouds.at(-1);
  if (cloud) {
    for (const p of m.projectiles) {
      if (p.kind !== 'return' && Math.abs(angleDifference(cloud.angle, p.angle)) < LANE_STEP * CONFIG.milk.slowHalfWidthLanes) {
        p.backwash = Math.max(p.backwash ?? 0, CONFIG.milk.backwash);
      }
    }
  }
  emit('slowShuffle', { id: 'magician' });
}

/** Auto Steam (Chill): cards/doves, bowing Steepini, or a cup once settled in front of it. */
export function magicianWantsSteam(state) {
  const m = state.boss;
  const lane = spoonLane(state);
  const angle = laneAngle(lane);
  const inLane = (a) => Math.abs(angleDifference(a, angle)) < LANE_STEP * 0.5;
  if (state.shots.some((s) => inLane(s.angle) && s.radius > MAGICIAN.cupRadius)) return false;
  if (m.projectiles.some((p) => p.kind !== 'return' && p.wait <= 0 && inLane(p.angle))) return true;
  const t = m.trick;
  if (t.stage === 'bow') return true;
  if (t.stage === 'guess' && t.guessed === null && m.dwell.time >= MAGICIAN.dwell) {
    return m.cups.some((_, k) => inLane(cupPosition(m, k).angle));
  }
  return false;
}

export function magicianDanger(state) {
  const m = state.boss;
  const lanes = new Set();
  const travel = (p) => (RIM - p.radius) / Math.max(1, p.speed) + (p.wait ?? 0);
  for (const p of m.projectiles) if (p.kind !== 'return' && travel(p) < 1.1) lanes.add(laneOf(p.angle));
  const saw = m.trick.saw;
  if (saw && saw.at <= 0) for (const l of saw.lanes) lanes.add(l);
  return lanes;
}

export const steamTravelToCups = (state) => (RIM - CONFIG.steam.spawnInset - MAGICIAN.cupRadius) / steamSpeed(state);
