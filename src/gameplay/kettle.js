// Maestro Kettleby, the Kettle Conductor: a copper whistling kettle in tails
// who takes over the cup's music and conducts a waltz (three beats a bar).
//
//   - Notes: on the beat one lane's note lights up, and the next two are
//     shown faintly, numbered, so the melody can be read ahead. Steam that
//     reaches a lit note plays it and hurts the Maestro.
//   - Harmony: consecutive played notes build a chain settled one volley at a
//     time in fire order. Four in a row double damage, eight treble it.
//   - The Whistle: a count-in bar marks a wedge of lanes round the melody,
//     and on the next downbeat scalding steam blows down them.
//   - Cork (rematch): steam the open spout during the second half of the
//     count-in to cancel the whistle burst and deal 8 counter damage.
//   - Sweeps (advanced) & Pincers (late-game): boiling arcs chase the melody
//     and cool on beat 3.
//
// Milk slows the waltz (a rallentando); Sugar plays every lit note it crosses
// and can cork, without advancing the chain.

import { CONFIG } from '../config.js';
import { LANES, laneAngle, laneOf, wrapLane } from './arena.js';
import {
  baseEncounter, createLedger, damageBoss, fury, hasTwist, levers, nearSpoonLane, noteVolleys,
  sayBoss, scaldBoss, settleDart, settleLedger, tickBossCommon,
} from './bosses.js';
import { spoonLane } from './player.js';
import { spendDart, steamSpeed } from './weapons.js';

const RIM = CONFIG.arena.rimRadius;
const TOL = CONFIG.collision.radialTolerance;

export const KETTLE = Object.freeze({
  health: 64,
  bodyRadius: 84,
  noteRadius: 196,
  spoutRadius: 106,
  tempo: [100, 112, 118, 124],
  accelerando: 0.12,
  early: 0.1,
  late: 0.62,
  chainTiers: [4, 8],
  cork: 8,
  wedge: [5, 5, 6, 7],
  jetSpeed: 900,
  burstTime: 0.6,
  spoutOpen: 1.5,
  rallentando: { factor: 0.8, time: 4 },
  previews: 2,
});

/** The waltz's melody: G major, clockwise is up the scale. */
export const SCALE = Object.freeze([67, 69, 71, 72, 74, 76, 78, 79, 81, 83]);

const CYCLES = {
  1: ['melody', 'melody', 'countIn', 'burst', 'melody', 'melody', 'melody', 'rest'],
  2: ['melody', 'melody', 'countIn', 'burst'],
  3: ['melody', 'sweep', 'countIn', 'burst', 'melody', 'melody', 'countIn', 'burst'],
  4: ['melody', 'pincer', 'countIn', 'burst', 'sweep', 'melody', 'countIn', 'burst'],
};

export const multiplier = (chain) => (chain >= KETTLE.chainTiers[1] ? 3 : chain >= KETTLE.chainTiers[0] ? 2 : 1);

function cycleFor(rung, overlap, twists) {
  const kinds = CYCLES[rung].map((bar) => {
    if (bar === 'pincer' && !twists.includes('pincer')) return 'sweep';
    if ((bar === 'sweep' || bar === 'pincer') && !twists.includes('sweep')) return 'melody';
    return bar;
  });
  if (overlap) return kinds;
  const out = [];
  for (const bar of kinds) {
    const kind = bar === 'pincer' ? 'sweep' : bar;
    if (kind === 'countIn' && out.at(-1) === 'sweep') out.push('rest');
    out.push(kind);
  }
  return rung === 1 ? ['melody', 'melody', 'melody', 'countIn', 'burst', 'melody', 'melody', 'rest'] : out;
}

export const KETTLE_TWISTS = Object.freeze({
  1: [],
  2: ['cork'],
  3: ['cork', 'sweep', 'accelerando'],
  4: ['cork', 'sweep', 'accelerando', 'pincer'],
});

export function createKettle({ rung = 1, debut = false, mode = 'arcade', twists = KETTLE_TWISTS[rung] } = {}) {
  const L = levers({ mode });
  const k = baseEncounter('kettle', { rung, debut, mode, health: KETTLE.health, twists });
  return Object.assign(k, {
    baseTempo: KETTLE.tempo[rung - 1] * L.tempo,
    tempo: KETTLE.tempo[rung - 1] * L.tempo,
    accelerated: false,
    pos: -1,
    beat: -1,
    cycle: cycleFor(rung, L.overlap, twists),
    bars: [],
    notes: [],
    lastLane: null,
    lastPitch: 4,
    direction: 1,
    planned: -1,
    whistle: null,
    arcs: [],
    warnArcs: null,
    rall: 0,
    ledger: createLedger(),
    lastChainShown: 0,
    consecutiveMisses: 0,
    tally: { ...k.tally, notes: 0, missed: 0, wasted: 0, corks: 0, bestChain: 0, sugarNotes: 0, whistles: 0 },
  });
}

const beatLength = (k) => 60 / k.tempo;
const barOf = (beat) => Math.floor(beat / 3);
const beatInBar = (beat) => ((beat % 3) + 3) % 3;
const reach = (k) => Math.max(1, Math.floor((0.85 * beatLength(k) * CONFIG.player.turnSpeed * LANES) / (2 * Math.PI)));
const maxStep = (k) => Math.min(levers({ mode: k.mode }).maxStep, k.rung === 1 ? 2 : 3, reach(k));

function planBar(k, index) {
  let bar = k.bars.find((b) => b.index === index);
  if (bar) return bar;
  const kind = index === 0 ? 'intro' : k.cycle[(index - 1) % k.cycle.length];
  bar = { index, kind };
  k.bars.push(bar);
  if (k.bars.length > 8) k.bars.shift();
  return bar;
}

function wedgeAround(k, center, rng) {
  const L = levers({ mode: k.mode });
  const width = Math.max(3, KETTLE.wedge[k.rung - 1] - (k.mode === 'chill' ? 2 : 0));
  const below = Math.floor((width - 1) / 2);
  const above = width - 1 - below;
  const lanes = [];
  for (let d = -below; d <= above; d++) lanes.push(wrapLane(center + d));
  const limit = Math.min(L.maxStep + 1, 2 * reach(k));
  let out = k.direction > 0 ? above + 1 : -(below + 1);
  if (Math.abs(out) > limit) out = above + 1 <= below + 1 ? above + 1 : -(below + 1);
  return { lanes, out, spout: center, seed: rng.int(1000) };
}

function planBeat(k, beat, rng, spoon) {
  const bar = planBar(k, barOf(beat));
  const at = beatInBar(beat);
  const L = levers({ mode: k.mode });
  if (k.lastLane === null) k.lastLane = spoon;
  let lane = null;
  if (bar.kind === 'melody') {
    if (rng.next() < 0.18) k.direction = -k.direction;
    const step = rng.int(maxStep(k) + 1);
    lane = wrapLane(k.lastLane + k.direction * Math.max(at === 0 ? 1 : 0, step));
  } else if (bar.kind === 'sweep' || bar.kind === 'pincer') {
    if (at === 0) {
      const d = k.direction;
      bar.center = k.lastLane;
      bar.arcs = bar.kind === 'pincer'
        ? [{ lane: wrapLane(k.lastLane - 3), dir: 1 }, { lane: wrapLane(k.lastLane + 3), dir: -1 }]
        : [{ lane: wrapLane(k.lastLane - d * 3), dir: d }];
    }
    lane = bar.kind === 'pincer' ? wrapLane(bar.center + (at === 0 ? 0 : rng.int(2)))
      : wrapLane(k.lastLane + k.direction * (1 + rng.int(Math.min(2, L.maxStep))));
  } else if (bar.kind === 'countIn') {
    if (at === 0) bar.wedge = wedgeAround(k, k.lastLane, rng);
    if (at === 1) lane = wrapLane(k.lastLane + bar.wedge.out);
    else if (at === 2) lane = wrapLane(k.lastLane + Math.sign(bar.wedge.out));
  }
  if (lane === null) return;
  const step = ((lane - k.lastLane + LANES + LANES / 2) % LANES) - LANES / 2;
  k.lastPitch = Math.max(0, Math.min(SCALE.length - 1, k.lastPitch + Math.sign(step) * Math.min(2, Math.abs(step))));
  const sweeping = bar.kind === 'sweep' || bar.kind === 'pincer';
  if (!sweeping && (k.lastPitch === 0 || k.lastPitch === SCALE.length - 1)) k.direction = -Math.sign(step || k.direction);
  k.lastLane = lane;
  k.notes.push({ beat, lane, pitch: SCALE[k.lastPitch], state: 'ghost' });
}

function startBar(sim, bar) {
  const { state, emit } = sim;
  const k = state.boss;
  k.arcs = [];
  const accel = hasTwist(k, 'accelerando') && fury(k) >= 0.5 ? 1 + KETTLE.accelerando : 1;
  if (accel > 1 && !k.accelerated) {
    k.accelerated = true;
    emit('accelerando', { id: 'kettle', tempo: k.baseTempo * accel });
    sayBoss(sim, 'allegro');
  }
  k.tempo = k.baseTempo * accel * (k.rall > 0 ? KETTLE.rallentando.factor : 1);
  if (bar.kind === 'countIn') {
    const w = bar.wedge;
    k.whistle = {
      bar: bar.index, lanes: w.lanes, spout: hasTwist(k, 'cork') ? w.spout : null, open: false,
      corked: false, stage: 'count', reach: KETTLE.bodyRadius, struck: false, time: 0,
    };
    k.tally.whistles++;
    emit('whistleWarn', { id: 'kettle', lanes: [...w.lanes], spout: k.whistle.spout, time: 3 * beatLength(k) });
    sayBoss(sim, 'fortissimo');
  } else if (bar.kind === 'burst' && k.whistle) {
    if (k.whistle.corked) {
      k.whistle = null;
    } else {
      Object.assign(k.whistle, { stage: 'burst', time: 0, open: false });
      emit('whistleBurst', { id: 'kettle', lanes: [...k.whistle.lanes] });
    }
  } else if (bar.kind === 'sweep' || bar.kind === 'pincer') {
    k.arcs = (bar.arcs ?? []).map((a) => ({ lane: a.lane, dir: a.dir, lanes: [], next: null }));
  }
  k.warnArcs = null;
}

function onBeat(sim, beat) {
  const { state, emit } = sim;
  const k = state.boss;
  const bar = planBar(k, barOf(beat));
  const at = beatInBar(beat);
  if (at === 0) startBar(sim, bar);
  else for (const arc of k.arcs) arc.lane = wrapLane(arc.lane + arc.dir);
  for (const arc of k.arcs) {
    arc.cooling = at === 2;
    arc.lanes = arc.cooling ? [] : [arc.lane, wrapLane(arc.lane + 1)];
    arc.next = at < 1 ? [wrapLane(arc.lane + arc.dir), wrapLane(arc.lane + 1 + arc.dir)] : null;
  }
  if (at === 2) {
    const next = planBar(k, bar.index + 1);
    if ((next.kind === 'sweep' || next.kind === 'pincer') && next.arcs) {
      k.warnArcs = next.arcs.map((a) => [a.lane, wrapLane(a.lane + 1)]);
      emit('sweepWarn', { id: 'kettle', pincer: next.kind === 'pincer', lanes: k.warnArcs.flat() });
    }
  }
  emit('kettleBeat', { beat, bar: bar.index, at, kind: bar.kind, tempo: k.tempo });
}

function litNote(k, lane) {
  return k.notes.find((n) => n.state === 'lit' && n.lane === lane);
}

function playNote(sim, note, shot) {
  const { state, emit } = sim;
  const k = state.boss;
  note.state = 'played';
  k.tally.notes++;
  k.consecutiveMisses = 0;
  if (shot.sugar) {
    k.tally.sugarNotes++;
    damageBoss(sim, 1, laneAngle(note.lane), { sugar: true, kind: 'note' });
    emit('notePlayed', { id: 'kettle', lane: note.lane, pitch: note.pitch, chain: k.ledger.chain, sugar: true, damage: 1 });
    return;
  }
  const chain = k.ledger.chain + 1;
  const amount = multiplier(chain);
  settleDart(k.ledger, shot, 'hit');
  emit('notePlayed', { id: 'kettle', lane: note.lane, pitch: note.pitch, chain, damage: amount, sugar: false });
  damageBoss(sim, amount, laneAngle(note.lane), { kind: 'note' });
}

function cork(sim, shot) {
  const { state, emit } = sim;
  const k = state.boss;
  const w = k.whistle;
  w.corked = true;
  w.open = false;
  k.tally.corks++;
  settleDart(k.ledger, shot, 'neutral');
  emit('corked', { id: 'kettle', lane: w.spout, sugar: shot.sugar });
  sayBoss(sim, 'mmmf');
  damageBoss(sim, KETTLE.cork, laneAngle(w.spout), { counter: true, sugar: shot.sugar, kind: 'cork' });
}

function breakChain(sim, why, keep = 0) {
  const k = sim.state.boss;
  const shown = Math.max(k.lastChainShown, k.ledger.chain);
  if (shown >= 2) sim.emit('chainBreak', { id: 'kettle', chain: shown, why, keep });
  if (why === 'wasted' && shown >= 4 && keep < 4) sayBoss(sim, 'flat');
  k.ledger.chain = keep;
  k.lastChainShown = keep;
}

function resolveShots(sim) {
  const { state, emit } = sim;
  const k = state.boss;
  noteVolleys(k.ledger, state.shots);
  for (let i = state.shots.length - 1; i >= 0 && k.stage === 'fight'; i--) {
    const shot = state.shots[i];
    const lane = laneOf(shot.angle);
    if (!shot.kettlePassed && Math.abs(shot.radius - KETTLE.noteRadius) < TOL) {
      const note = litNote(k, lane);
      if (note) {
        state.shots.splice(i, 1);
        spendDart(state, shot, true);
        playNote(sim, note, shot);
        continue;
      }
      if (shot.radius <= KETTLE.noteRadius) shot.kettlePassed = true;
    }
    const w = k.whistle;
    if (w?.open && !w.corked && lane === w.spout && Math.abs(shot.radius - KETTLE.spoutRadius) < TOL) {
      state.shots.splice(i, 1);
      spendDart(state, shot, true);
      cork(sim, shot);
      continue;
    }
    if (shot.radius > KETTLE.bodyRadius) continue;
    state.shots.splice(i, 1);
    spendDart(state, shot, true);
    settleDart(k.ledger, shot, 'miss');
    emit('baton', { id: 'kettle', angle: shot.angle, sugar: shot.sugar });
  }
  for (const step of settleLedger(k.ledger, { miss: (chain) => Math.floor(chain / 2) })) {
    if (step.result !== 'miss') continue;
    k.tally.wasted++;
    breakChain(sim, 'wasted', step.chain);
  }
  k.tally.bestChain = Math.max(k.tally.bestChain, k.ledger.best);
}

function updateWhistle(sim, dt) {
  const { state, emit } = sim;
  const k = state.boss;
  const w = k.whistle;
  if (!w) return;
  w.time += dt;
  if (w.stage === 'count') {
    const into = k.pos - w.bar * 3;
    const opensAt = KETTLE.spoutOpen - (levers(state).counter - 1) * 1.5;
    if (w.spout !== null && !w.corked && !w.open && into >= opensAt) {
      w.open = true;
      emit('spoutOpen', { id: 'kettle', lane: w.spout });
    }
    return;
  }
  w.reach = Math.min(RIM, w.reach + KETTLE.jetSpeed * dt);
  if (!w.struck && w.reach >= RIM - 8) {
    w.struck = true;
    const lane = w.lanes.find((l) => nearSpoonLane(state, l));
    if (lane !== undefined) scaldBoss(sim, lane, 'whistle');
  }
  if (w.time >= KETTLE.burstTime) k.whistle = null;
}

function updateArcs(sim) {
  const { state } = sim;
  const k = state.boss;
  for (const arc of k.arcs) {
    if (!arc.lanes.length) continue;
    const lane = arc.lanes.find((l) => nearSpoonLane(state, l));
    if (lane !== undefined && scaldBoss(sim, lane, 'sweep')) return;
  }
}

export function updateKettle(sim, dt) {
  const { state, rng } = sim;
  const k = state.boss;
  if (!tickBossCommon(sim, dt)) return;
  k.rall = Math.max(0, k.rall - dt);
  k.pos += dt / beatLength(k);
  while (k.beat < Math.floor(k.pos)) {
    k.beat++;
    while (k.planned < k.beat + KETTLE.previews) planBeat(k, ++k.planned, rng, spoonLane(state));
    onBeat(sim, k.beat);
    if (k.stage !== 'fight') return;
  }
  const L = levers(state);
  const late = KETTLE.late * (L.counter > 1 ? 1.2 : 1);
  for (const note of k.notes) {
    if (note.state === 'ghost' && k.pos >= note.beat - KETTLE.early) note.state = 'lit';
    if (note.state === 'lit' && k.pos > note.beat + late) {
      note.state = 'missed';
      k.tally.missed++;
      k.consecutiveMisses++;
      sim.emit('noteMissed', { id: 'kettle', lane: note.lane });
      if (k.rung > 1 || k.consecutiveMisses >= 2) {
        k.consecutiveMisses = 0;
        breakChain(sim, 'missed');
      }
    }
  }
  k.notes = k.notes.filter((n) => n.state === 'ghost' || n.state === 'lit' || n.beat > k.pos - 2);
  resolveShots(sim);
  if (k.stage !== 'fight') return;
  k.lastChainShown = k.ledger.chain;
  updateWhistle(sim, dt);
  if (k.stage !== 'fight') return;
  updateArcs(sim);
}

/** Milk: slows the waltz to a lullaby from the next bar line. */
export function milkKettle({ state, emit }) {
  const k = state.boss;
  k.rall = KETTLE.rallentando.time;
  emit('rallentando', { id: 'kettle' });
}

/** Auto Steam (Chill): lit note in the spoon's lane or open spout. */
export function kettleWantsSteam(state) {
  const k = state.boss;
  const lane = spoonLane(state);
  const covered = state.shots.some((s) => laneOf(s.angle) === lane && s.radius > KETTLE.noteRadius);
  if (covered) return false;
  const travel = (RIM - CONFIG.steam.spawnInset - KETTLE.noteRadius) / steamSpeed(state);
  const arrive = k.pos + travel / beatLength(k);
  const late = KETTLE.late * (levers(state).counter > 1 ? 1.2 : 1);
  if (k.notes.some((n) => n.lane === lane && n.state !== 'played' && n.state !== 'missed'
    && arrive >= n.beat - KETTLE.early && arrive <= n.beat + late)) return true;
  return !!(k.whistle?.open && !k.whistle.corked && k.whistle.spout === lane);
}

export function kettleDanger(state) {
  const k = state.boss;
  const lanes = new Set();
  if (k.whistle && !k.whistle.corked) for (const l of k.whistle.lanes) lanes.add(l);
  for (const arc of k.arcs) for (const l of [...arc.lanes, ...(arc.next ?? [])]) lanes.add(l);
  for (const pair of k.warnArcs ?? []) for (const l of pair) lanes.add(l);
  return lanes;
}

export const kettleInfo = (k) => ({ chain: k.ledger.chain, multiplier: multiplier(k.ledger.chain), tempo: k.tempo });
