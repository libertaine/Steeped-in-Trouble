// The Daily Grind, enhanced for its rematches. Rung 1 is the classic fight;
// nothing here acts unless state.grind.plus carries a twist.
//
//   returnService (Rematch) — one bean in each barrage is a gold diamond.
//     Steam sends it back to the machine for 4 and a cough that delays the
//     next attack. Sugar crunches it like any other bean, without returning it.
//   backPressure (Rematch) — steam that clanks off the shut machine fills a
//     dial on its side. Full, it hisses and spits scalding coffee down the
//     lane the spoon was in when it hissed.
//   cremaShield (Advanced) — a crema dome periodically seals the valve while
//     barrages carry two gold beans; ricochet beans bounce off the rim and
//     slide two lanes towards the spoon.
//   decoy (Late-game) — a painted decoy valve opens across from the real one.
//     Only the real valve vents steam; hitting the decoy jams the real valve.

import { CONFIG } from '../config.js';
import { LANES, LANE_STEP, angleDifference, laneAngle, laneOf, wrapLane } from './arena.js';
import { levers } from './bosses.js';
import { glide } from './enemies.js';
import { spoonLane } from './player.js';
import { spendDart } from './weapons.js';

const G = CONFIG.grind;
export const GRIND_RIM = CONFIG.arena.rimRadius;

export const GRIND_PLUS = Object.freeze({
  returnDamage: 4,
  returnSpeed: 470,
  cough: 0.8,
  shieldFirst: 9,
  shieldEvery: 14,
  shieldTime: 5,
  shieldGold: 2,
  ricochetEvery: 4,
  bounceBack: 70,
  bounceLanes: 2,
  bounceTime: 0.55,
  pressureFull: 5,
  pressureDrain: 0.5,
  spitWarn: 0.75,
  spitTime: 0.35,
});

const has = (g, twist) => !!g.plus?.twists?.includes(twist);

function plus(g) {
  const p = g.plus;
  if (!p.ready) {
    Object.assign(p, {
      ready: true, returns: [], shield: { timer: GRIND_PLUS.shieldFirst, left: 0, count: 0 }, decoy: null,
      launched: 0, pressure: 0, spit: null,
      tally: { gold: 0, returned: 0, returnDamage: 0, bounces: 0, shields: 0, decoyHits: 0, clanks: 0, spits: 0, spitScalds: 0 },
    });
  }
  return p;
}

const shielded = (g) => has(g, 'cremaShield') && plus(g).shield.left > 0;

/** updateValve(): the crema dome holds the valve shut (and frozen) until it melts. */
export function valveHeld(sim) {
  const g = sim.state.grind;
  if (!shielded(g)) return false;
  const v = g.valve;
  if (v.stage === 'open') {
    v.stage = 'turning';
    v.length = G.valveTurn[0];
  }
  v.time = 0;
  return true;
}

/** startAttack(): under the dome the machine only throws beans. */
export function forcedAttack(sim) {
  const g = sim.state.grind;
  return shielded(g) ? 'barrage' : null;
}

/** After a barrage is planned: how many gold beans it will carry. */
export function armBarrage(sim, attack) {
  const g = sim.state.grind;
  if (!has(g, 'returnService')) return;
  attack.gold = shielded(g) ? GRIND_PLUS.shieldGold : 1;
  if (attack.gold) sim.emit('goldBarrage', { gold: attack.gold });
}

const offset = (lane, from) => {
  const d = wrapLane(lane - from);
  return d >= LANES / 2 ? d - LANES : d;
};

/** launchBeans(): dress gold-diamond and ricochet beans. */
export function dressBeans({ state }, beans) {
  const g = state.grind;
  if (!g.plus || !beans.length) return;
  const p = plus(g);
  const a = g.attack;
  if (a?.gold > 0) {
    const spoon = spoonLane(state);
    const distance = (bean) => Math.abs(Math.abs(offset(laneOf(bean.angle), spoon)) - 2);
    const pick = [...beans].sort((x, y) => distance(x) - distance(y))[0];
    pick.gold = true;
    a.gold--;
    p.tally.gold++;
  }
  if (has(g, 'ricochet')) {
    for (const bean of beans) {
      p.launched++;
      if (!bean.gold && p.launched % GRIND_PLUS.ricochetEvery === 0) bean.ricochet = true;
    }
  }
}

/** updateBeans(): Steam on a gold bean sends it back. Returns true if it took the bean. */
export function returnBean({ state, emit }, bean, shot, struck) {
  const g = state.grind;
  if (!bean.gold || shot.sugar || !g.plus) return false;
  spendDart(state, state.shots.splice(struck, 1)[0], true);
  plus(g).returns.push({ angle: bean.angle, radius: bean.radius, spin: bean.spin });
  plus(g).tally.returned++;
  emit('beanReturn', { angle: bean.angle, radius: bean.radius });
  return true;
}

/** updateBeans(): a ricochet bean bounces once off the rim towards the spoon. */
export function bounceBean({ state, emit }, bean) {
  const g = state.grind;
  if (!bean.ricochet || bean.bounced || !g.plus) return false;
  if (Math.abs(angleDifference(bean.angle, state.angle)) < LANE_STEP * G.hitHalfWidth) return false;
  bean.bounced = true;
  bean.backwash = GRIND_PLUS.bounceBack;
  bean.home = G.bodyRadius + 40;
  const toward = Math.sign(angleDifference(state.angle, bean.angle)) || 1;
  const lanes = Math.min(GRIND_PLUS.bounceLanes, Math.round(Math.abs(angleDifference(state.angle, bean.angle)) / LANE_STEP));
  glide(bean, toward * lanes * LANE_STEP, GRIND_PLUS.bounceTime);
  bean.landing = wrapLane(laneOf(bean.angle) + toward * lanes);
  plus(g).tally.bounces++;
  emit('beanBounce', { angle: bean.angle, landing: bean.landing });
  return true;
}

/** strikeMachine(): a dart on the decoy jams the real valve shut. */
export function decoyStruck({ state, emit }, shot) {
  const g = state.grind;
  const d = g.plus?.decoy;
  if (!d || g.valve.stage !== 'open') return false;
  if (Math.abs(angleDifference(shot.angle, laneAngle(d.lane))) >= LANE_STEP * 0.5) return false;
  g.valve.time = g.valve.length;
  plus(g).tally.decoyHits++;
  g.plus.decoy = null;
  emit('decoyHit', { angle: shot.angle, lane: d.lane, real: g.valve.lane });
  return true;
}

/** strikeMachine(): steam clanks off the shut machine fill the back-pressure dial. */
export function clankBack({ state, emit }, shot) {
  const g = state.grind;
  if (!has(g, 'backPressure') || shot.sugar) return;
  const p = plus(g);
  p.tally.clanks++;
  if (p.spit) return;
  p.pressure = Math.min(GRIND_PLUS.pressureFull, p.pressure + 1);
  if (p.pressure < GRIND_PLUS.pressureFull) return;
  const lane = spoonLane(state);
  p.spit = { lane, stage: 'warn', time: 0, length: GRIND_PLUS.spitWarn * levers(state).telegraph };
  p.tally.spits++;
  emit('spitWarn', { lane, time: p.spit.length });
}

/** updateGrind(): returns in flight, back-pressure dial, crema dome, and decoy valve. */
export function updateGrindPlus(sim, dt, damage, scald) {
  const { state, emit, rng } = sim;
  const g = state.grind;
  if (!g.plus || g.stage !== 'fight') return;
  const p = plus(g);
  for (let i = p.returns.length - 1; i >= 0; i--) {
    const r = p.returns[i];
    r.radius -= GRIND_PLUS.returnSpeed * dt;
    r.spin += dt * 14;
    if (r.radius > G.bodyRadius) continue;
    p.returns.splice(i, 1);
    p.tally.returnDamage += Math.min(g.health, GRIND_PLUS.returnDamage);
    if (!g.attack) g.attackTimer += GRIND_PLUS.cough;
    emit('cough', { angle: r.angle });
    damage(sim, GRIND_PLUS.returnDamage, { angle: r.angle, sugar: false, counter: true });
    if (g.stage !== 'fight') return;
  }
  if (has(g, 'backPressure')) {
    const spit = p.spit;
    if (!spit) p.pressure = Math.max(0, p.pressure - GRIND_PLUS.pressureDrain * dt);
    else {
      spit.time += dt;
      if (spit.stage === 'warn' && spit.time >= spit.length) {
        Object.assign(spit, { stage: 'spit', time: 0, length: GRIND_PLUS.spitTime, struck: false });
        emit('spit', { lane: spit.lane });
      } else if (spit.stage === 'spit') {
        if (!spit.struck && Math.abs(angleDifference(laneAngle(spit.lane), state.angle)) < LANE_STEP * G.hitHalfWidth) {
          spit.struck = true;
          if (scald(sim, laneAngle(spit.lane), 'spit')) p.tally.spitScalds++;
          if (g.stage !== 'fight') return;
        }
        if (spit.time >= spit.length) {
          p.spit = null;
          p.pressure = 0;
        }
      }
    }
  }
  if (has(g, 'cremaShield')) {
    const s = p.shield;
    if (s.left > 0) {
      s.left = Math.max(0, s.left - dt);
      if (s.left === 0) emit('shieldMelt', {});
    } else {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.timer = GRIND_PLUS.shieldEvery;
        s.left = GRIND_PLUS.shieldTime / levers(state).counter;
        s.count++;
        p.tally.shields++;
        emit('cremaShield', { time: s.left });
        if (g.attack?.kind === 'pressure' && g.attack.stage === 'build') g.attack = null;
        if (!g.attack) g.attackTimer = Math.min(g.attackTimer, 0.5);
      }
    }
  }
  if (has(g, 'decoy')) {
    const v = g.valve;
    const opening = Math.round((g.clock - v.time) * 1000);
    if (v.stage === 'open' && p.decoyOpening !== opening) {
      p.decoyOpening = opening;
      const spoon = spoonLane(state);
      const away = offset(v.lane, spoon);
      let lane = wrapLane(spoon - away + (rng.next() < 0.5 ? -1 : 1));
      if (Math.abs(offset(lane, v.lane)) < 4) lane = wrapLane(v.lane + 4 * (Math.sign(-away) || 1));
      p.decoy = { lane };
      emit('decoyOpen', { lane, real: v.lane });
    } else if (v.stage !== 'open') {
      p.decoy = null;
    }
  }
}
