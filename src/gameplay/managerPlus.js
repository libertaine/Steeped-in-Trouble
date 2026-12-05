// The Mycelium Manager, enhanced for its rematches. Rung 1 is the classic
// lesson; rematches layer territory twists and counterplay:
//
//   orgChart (Rematch) — adjacent grown roots form a department reporting to
//     its longest root (gold tie); clearing it collapses the whole chain.
//   replyAll (Rematch) — meetings send a gold-edged envelope; steaming it
//     deals 6 damage and cancels Wave 1 (in Arcade R3/R4, Wave 2 Agenda
//     persists; in Chill, both waves are cancelled).
//   agenda (Advanced) — meetings announce a second session marked "2" with
//     its own ✓ safe pocket.
//   circular (Advanced) — every third memo release sends three faster memos
//     six lanes apart with a lilac CC cue.
//   satellite (Late-game) — filed memos open branch offices at the rim that
//     claim their lane until one dart closes them.
//   reorg (Late-game) — roots sprout in adjacent pairs.

import { CONFIG } from '../config.js';
import { LANES, LANE_STEP, angleDifference, laneAngle, laneOf, wrapLane } from './arena.js';
import { levers } from './bosses.js';
import { spoonLane } from './player.js';
import { spendDart } from './weapons.js';

const M = CONFIG.manager;
const RIM = CONFIG.arena.rimRadius;
const TOL = CONFIG.collision.radialTolerance;

export const MANAGER_PLUS = Object.freeze({
  department: 3,
  besideChance: 0.6,
  envelopeSpeed: 70,
  envelopeReach: 2,
  backfireSpeed: 540,
  backfireDamage: 6,
  agendaDelay: 1.35,
  agendaHalfWidth: 3,
  officeRadius: RIM - 26,
  circularEvery: 3,
  circularSpread: 6,
  circularSpeed: 1.3,
});

const has = (m, twist) => !!m.plus && m.twists.includes(twist);
const offset = (lane, from) => {
  const d = wrapLane(lane - from);
  return d >= LANES / 2 ? d - LANES : d;
};

function plus(m) {
  const p = m.plus;
  if (!p.ready) {
    Object.assign(p, {
      ready: true, chart: { departments: [], managers: [] }, envelope: null, returning: [], agenda: null, offices: [], releases: 0,
      circularFlash: null,
      tally: {
        collapses: 0, collapsed: 0, envelopes: 0, backfires: 0, cancelled: 0, agendaPersisted: 0, envelopeNotes: 0,
        offices: 0, officesClosed: 0, agendas: 0, circulars: 0,
      },
    });
  }
  return p;
}

/** claimedLanes(): branch offices claim their lanes too. */
export function officeLanes(m) {
  return m.plus?.ready ? m.plus.offices.map((o) => o.lane) : [];
}

/** sproutRoots(): with the org chart, a root prefers to sprout beside another. */
export function sproutLane({ state, rng }, free) {
  const m = state.manager;
  if (!has(m, 'orgChart') || !m.roots.length) return null;
  const beside = free.filter((lane) => m.roots.some((r) => Math.abs(offset(r.lane, lane)) === 1));
  if (!beside.length || rng.next() >= MANAGER_PLUS.besideChance) return null;
  return beside[rng.int(beside.length)];
}

/** updateMemos(): a filed memo opens a branch office instead of leaving a sticky note. */
export function openOffice({ state, emit }, memo) {
  const m = state.manager;
  if (!has(m, 'satellite')) return false;
  const p = plus(m);
  if (!p.offices.some((o) => o.lane === memo.lane)) {
    p.offices.push({ lane: memo.lane, radius: MANAGER_PLUS.officeRadius, time: 0 });
    p.tally.offices++;
    emit('officeOpen', { lane: memo.lane });
  }
  return true;
}

/** cutRoot(), once a root is cleared: a line manager takes its department with it. */
export function collapseDepartment({ state, emit }, root) {
  const m = state.manager;
  if (!has(m, 'orgChart')) return;
  const p = plus(m);
  const dept = p.chart.departments.find((d) => d.manager === root.lane);
  if (!dept) return;
  const lanes = [];
  for (const lane of dept.lanes) {
    const other = m.roots.find((r) => r.lane === lane);
    if (!other) continue;
    m.roots.splice(m.roots.indexOf(other), 1);
    m.tally.roots++;
    state.score += M.rootPoints;
    lanes.push(lane);
  }
  if (!lanes.length) return;
  p.tally.collapses++;
  p.tally.collapsed += lanes.length;
  emit('departmentCollapse', { manager: root.lane, lanes });
}

/** resolveShots(): darts meet branch offices or Reply All envelopes before standard targets. */
export function plusShot({ state, emit }, shot, index) {
  const m = state.manager;
  if (!m.plus?.ready) return false;
  const p = m.plus;
  const lane = laneOf(shot.angle);
  const office = p.offices.find((o) => o.lane === lane && Math.abs(o.radius - shot.radius) < TOL);
  if (office) {
    state.shots.splice(index, 1);
    spendDart(state, shot, true);
    p.offices.splice(p.offices.indexOf(office), 1);
    p.tally.officesClosed++;
    emit('officeClosed', { lane, sugar: shot.sugar });
    return true;
  }
  const e = p.envelope;
  if (e && Math.abs(e.radius - shot.radius) < TOL && Math.abs(angleDifference(e.angle, shot.angle)) < LANE_STEP * CONFIG.collision.laneTolerance) {
    state.shots.splice(index, 1);
    spendDart(state, shot, true);
    p.envelope = null;
    p.returning.push({ angle: e.angle, radius: e.radius });
    emit('envelopeReturn', { angle: e.angle, radius: e.radius, sugar: shot.sugar });
    return true;
  }
  return false;
}

/** releaseMemos(): the lanes of a circular (every third release), or null for default. */
export function circularLanes({ state, emit }, lane) {
  const m = state.manager;
  if (!has(m, 'circular')) return null;
  const p = plus(m);
  p.releases++;
  if (p.releases % MANAGER_PLUS.circularEvery) return null;
  m.memoTimer *= 2;
  p.tally.circulars++;
  const s = MANAGER_PLUS.circularSpread;
  const lanes = [lane, wrapLane(lane + s), wrapLane(lane - s)];
  p.hurry = MANAGER_PLUS.circularSpeed;
  p.circularFlash = { lanes: [...lanes], time: 0.9 };
  emit('circular', { lanes });
  return lanes;
}

/** releaseMemos(): speed multiplier for this memo release. */
export function memoHurry(m) {
  const hurry = m.plus?.hurry ?? 1;
  if (m.plus) m.plus.hurry = 1;
  return hurry;
}

/** updateMeeting(): spawn the Reply All envelope and announce the Agenda's second wave. */
export function meetingCalled(sim, lanes) {
  const { state, rng, emit } = sim;
  const m = state.manager;
  if (!m.plus) return;
  const p = plus(m);
  const spoon = spoonLane(state);
  if (has(m, 'replyAll') && !p.envelope) {
    const lane = wrapLane(spoon + MANAGER_PLUS.envelopeReach * (rng.next() < 0.5 ? -1 : 1));
    p.envelope = { lane, angle: laneAngle(lane), radius: M.bodyRadius + 8 };
    p.tally.envelopes++;
    emit('envelope', { lane });
  }
  if (has(m, 'agenda')) {
    const free = [];
    for (let d = -4; d < 4; d++) {
      const pair = [wrapLane(spoon + d), wrapLane(spoon + d + 1)];
      if (!pair.some((l) => lanes.includes(l))) free.push(d);
    }
    const first = free.length ? free.reduce((a, b) => (Math.abs(a + 0.5) <= Math.abs(b + 0.5) ? a : b)) : 0;
    const center = spoon + first;
    const step = (rng.next() < 0.5 ? -1 : 1) * (2 + rng.int(2));
    const pocket = [wrapLane(center + step), wrapLane(center + step + 1)];
    const invited = [];
    for (let d = -MANAGER_PLUS.agendaHalfWidth; d <= MANAGER_PLUS.agendaHalfWidth + 1; d++) {
      const lane = wrapLane(center + d);
      if (!pocket.includes(lane)) invited.push(lane);
    }
    p.agenda = { lanes: invited.sort((a, b) => a - b), pocket };
    p.tally.agendas++;
    emit('agenda', { lanes: [...p.agenda.lanes], pocket });
  }
}

/** updateMeeting(): call the announced second Agenda session. */
export function agendaSession(sim, callMeeting) {
  const m = sim.state.manager;
  const a = m.plus?.agenda;
  if (!a || !has(m, 'agenda')) return false;
  m.plus.agenda = null;
  callMeeting(sim, 2, a.lanes, MANAGER_PLUS.agendaDelay * levers(sim.state).telegraph);
  return true;
}

/** updateManager(): advance envelopes, backfires (with Arcade Agenda persistence), offices, and org chart. */
export function updateManagerPlus(sim, dt, damage, callMeeting = null) {
  const { state, emit } = sim;
  const m = state.manager;
  if (!m.plus || m.stage !== 'fight') return;
  const p = plus(m);
  if (p.circularFlash) {
    p.circularFlash.time -= dt;
    if (p.circularFlash.time <= 0) p.circularFlash = null;
  }
  const e = p.envelope;
  if (e) {
    e.radius += MANAGER_PLUS.envelopeSpeed * dt;
    if (e.radius >= RIM - 8) {
      p.envelope = null;
      if (!m.notes.includes(e.lane)) m.notes.push(e.lane);
      p.tally.envelopeNotes++;
      emit('envelopeFiled', { lane: e.lane });
    }
  }
  for (let i = p.returning.length - 1; i >= 0; i--) {
    const r = p.returning[i];
    r.radius -= MANAGER_PLUS.backfireSpeed * dt;
    if (r.radius > M.bodyRadius) continue;
    p.returning.splice(i, 1);
    p.tally.backfires++;
    const cancelled = m.meeting?.stage === 'warn' && m.meeting.wave === 1;
    let persistedAgenda = false;
    if (cancelled) {
      m.meeting = null;
      m.meetingTimer = M.meetingGap[0];
      p.tally.cancelled++;
      // Arcade R3/R4 keeps Wave 2 Agenda active ("Item two still stands!"); Chill cancels both.
      const persist = levers(state).overlap && has(m, 'agenda') && p.agenda && callMeeting;
      if (persist) {
        persistedAgenda = true;
        p.tally.agendaPersisted++;
        agendaSession(sim, callMeeting);
      } else {
        p.agenda = null;
      }
    }
    emit('backfire', { angle: r.angle, cancelled, persistedAgenda });
    damage(sim, MANAGER_PLUS.backfireDamage, { angle: r.angle, counter: true });
    if (m.stage !== 'fight') return;
  }
  for (const o of p.offices) o.time += dt;
  if (has(m, 'orgChart')) p.chart = chartOf(m);
}

/** Departments: runs of three or more adjacent grown roots, each led by its longest. */
export function chartOf(m) {
  const grown = new Map(m.roots.filter((r) => r.stage === 'grow').map((r) => [r.lane, r]));
  const prevManagers = new Set(m.plus?.chart?.managers ?? []);
  const departments = [];
  const seen = new Set();
  for (const lane of grown.keys()) {
    if (seen.has(lane)) continue;
    let start = lane;
    let guard = 0;
    while (grown.has(wrapLane(start - 1)) && guard++ < LANES) start = wrapLane(start - 1);
    const lanes = [];
    for (let l = start; grown.has(l) && !seen.has(l); l = wrapLane(l + 1)) {
      seen.add(l);
      lanes.push(l);
    }
    if (lanes.length < MANAGER_PLUS.department) continue;
    const kept = lanes.find((l) => prevManagers.has(l));
    const manager = kept ?? lanes.reduce((best, l) => (grown.get(l).tip > grown.get(best).tip ? l : best), lanes[0]);
    departments.push({ lanes, manager });
  }
  return { departments, managers: departments.map((d) => d.manager) };
}

/** finish(): clear transient rematch objects on encounter end. */
export function clearManagerPlus(m) {
  if (!m.plus?.ready) return;
  Object.assign(m.plus, { envelope: null, returning: [], agenda: null, offices: [], circularFlash: null });
}

/** Auto Steam targets for enhanced Manager encounters. */
export function managerAutoTargets(m, lane) {
  const p = m.plus;
  if (!p?.ready) return [];
  const targets = p.offices.filter((o) => o.lane === lane).map((o) => ({ radius: o.radius, angle: laneAngle(lane) }));
  if (p.envelope?.lane === lane) targets.push({ radius: p.envelope.radius, angle: p.envelope.angle });
  return targets;
}
