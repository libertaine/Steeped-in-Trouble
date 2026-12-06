// Production coverage for the four-boss ladder, migration, encounter
// boundaries, HUD/resources, audio priority and ordinary-cup compatibility.

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config.js';
import { createBossVoice, BOSS_WARNINGS, bossMood } from '../../src/audio/bosses.js';
import { POT_SCHEMA_VERSION, captureCheckpoint, migrateCheckpoint, validateCheckpoint } from '../../src/core/checkpoint.js';
import { createGame } from '../../src/core/game.js';
import { PHASE } from '../../src/core/state.js';
import { LANES, laneAngle, wrapLane } from '../../src/gameplay/arena.js';
import { autoSteamWantedInBoss, autoSteamWantedInManager } from '../../src/gameplay/autoSteam.js';
import {
  CHILL_TOP, CUP_FLOOR, LADDERS, ROSTER, VICTORY_CASH,
  createLedger, finishBoss, noteVolleys, rungFor, rungNow, scheduleBoss, seedBossBook,
  settleDart, settleLedger, victoryCash,
} from '../../src/gameplay/bosses.js';
import { GRIND_PLUS } from '../../src/gameplay/grindPlus.js';
import { KETTLE, multiplier } from '../../src/gameplay/kettle.js';
import { MAGICIAN, cupPosition } from '../../src/gameplay/magician.js';
import { MANAGER_PLUS } from '../../src/gameplay/managerPlus.js';
import { tabletop } from '../../src/gameplay/tabletop.js';
import { usableTray } from '../../src/gameplay/teaTray.js';
import { hudText } from '../../src/ui/hud.js';
import { resourceView } from '../../src/ui/resources.js';
import releasedPots from '../fixtures/pot-0.27.1.json' with { type: 'json' };
import { finishNormal, leaveReading } from '../support/checkpoints.js';
import { omit, V8_KEYS } from '../support/legacyPlay.js';
import { IDLE, killOne, placeEnemy, playingGame, step } from './helpers.js';

const DT = 1 / 60;

/** Launch any of the four bosses at a chosen rung through the real reading hand-off. */
function launchBoss({ boss, rung = 1, debut = rung === 1, mode = 'arcade', round = 20, seed = 1001 } = {}) {
  const game = createGame({ seed, mode });
  game.primaryAction();
  const s = game.state;
  const chapter = boss === 'grind' && debut ? 1 : boss === 'manager' && debut ? 2 : 3;
  Object.assign(s, {
    phase: PHASE.READING, readingTime: 10, offer: null, round, heat: Math.min(20, round - 1),
    nextFortune: 'star', havocDue: false, shortageDue: false,
    progress: { chapter, starts: [1, 6, 11].slice(0, chapter) },
    grindAfter: boss === 'grind' && debut ? round : null,
    lastGrind: chapter >= 2 ? 5 : 0,
    managerAfter: boss === 'manager' && debut ? round : null,
    lastManager: chapter >= 3 ? 10 : 0,
    grindDue: boss === 'grind',
    managerDue: boss === 'manager',
    bossDue: { boss, rung, debut },
  });
  game.primaryAction(); // enter boss intro
  game.primaryAction(); // skip intro into fight
  game.drainEvents();
  return game;
}

const activeEncounter = (s) => s.boss ?? s.grind ?? s.manager;

// ── 1. Volley ledger & Maestro Kettleby ─────────────────────────────────

describe('Maestro Kettleby & volley ledger', () => {
  it('enforces one-step-per-volley in fire order, miss halving, and neutral corks', () => {
    const ledger = createLedger();
    const shots = [{ volley: 1, id: 'a' }, { volley: 1, id: 'b' }, { volley: 2, id: 'c' }];
    noteVolleys(ledger, shots);
    settleDart(ledger, shots[0], 'hit');
    settleDart(ledger, shots[1], 'hit');
    settleDart(ledger, shots[2], 'hit');
    expect(settleLedger(ledger)).toHaveLength(2);
    expect(ledger.chain).toBe(2);

    const missShot = [{ volley: 3, id: 'd' }];
    noteVolleys(ledger, missShot);
    settleDart(ledger, missShot[0], 'miss');
    settleLedger(ledger, { miss: (c) => Math.floor(c / 2) });
    expect(ledger.chain).toBe(1);

    const corkShot = [{ volley: 4, id: 'e' }];
    noteVolleys(ledger, corkShot);
    settleDart(ledger, corkShot[0], 'neutral');
    settleLedger(ledger, { miss: (c) => Math.floor(c / 2) });
    expect(ledger.chain).toBe(1);
  });

  it('forgives one missed note in Overture (R1) and breaks on two consecutive; rematches break on the first miss', () => {
    const g1 = launchBoss({ boss: 'kettle', rung: 1 });
    const k1 = g1.state.boss;
    k1.ledger.chain = 4;
    k1.lastChainShown = 4;
    k1.pos = 10;
    k1.beat = 10;
    k1.notes = [{ beat: 9, lane: 0, pitch: 72, state: 'lit' }];
    g1.update(DT, IDLE);
    expect(k1.tally.missed).toBe(1);
    expect(k1.consecutiveMisses).toBe(1);
    expect(k1.ledger.chain).toBe(4);

    k1.notes.push({ beat: 9, lane: 2, pitch: 74, state: 'lit' });
    g1.update(DT, IDLE);
    expect(k1.tally.missed).toBe(2);
    expect(k1.ledger.chain).toBe(0);

    const g2 = launchBoss({ boss: 'kettle', rung: 2 });
    const k2 = g2.state.boss;
    k2.ledger.chain = 4;
    k2.lastChainShown = 4;
    k2.pos = 10;
    k2.beat = 10;
    k2.notes = [{ beat: 9, lane: 0, pitch: 72, state: 'lit' }];
    g2.update(DT, IDLE);
    expect(k2.tally.missed).toBe(1);
    expect(k2.ledger.chain).toBe(0);
  });

  it('supports cork counter (8 damage, chain neutral), Chill non-overlap, Milk rallentando, and Auto Steam', () => {
    expect(multiplier(3)).toBe(1);
    expect(multiplier(4)).toBe(2);
    expect(multiplier(8)).toBe(3);

    const gc = launchBoss({ boss: 'kettle', rung: 4, mode: 'chill' });
    const kc = gc.state.boss;
    expect(kc.cycle).not.toContain('pincer');
    for (let i = 1; i < kc.cycle.length; i++) {
      expect(kc.cycle[i] === 'countIn' && kc.cycle[i - 1] === 'sweep').toBe(false);
    }

    const g2 = launchBoss({ boss: 'kettle', rung: 2, seed: 1002 });
    const k2 = g2.state.boss;
    k2.ledger.chain = 5;
    k2.whistle = { bar: 3, lanes: [15, 0, 1, 2, 3], spout: 1, open: true, corked: false, stage: 'count', reach: KETTLE.bodyRadius, struck: false, time: 1 };
    g2.state.angle = laneAngle(1);
    expect(autoSteamWantedInBoss(g2.state)).toBe(true);
    g2.state.shotCooldown = 0;
    g2.fireSteam();
    const hpBefore = k2.health;
    step(g2, 0.4);
    expect(k2.whistle.corked).toBe(true);
    expect(hpBefore - k2.health).toBe(KETTLE.cork);
    expect(k2.ledger.chain).toBe(5);

    expect(g2.pourMilk()).toBe(true);
    expect(k2.rall).toBe(KETTLE.rallentando.time);
  });
});

// ── 2. The Great Steepini ───────────────────────────────────────────────

describe('The Great Steepini', () => {
  it('rewards right cup guesses (10 dmg + bow), punishes hecklers, returns marked cards, and schedules the R3 saw', () => {
    const g = launchBoss({ boss: 'magician', rung: 1 });
    const m = g.state.boss;
    for (let i = 0; i < 600 && m.trick.stage !== 'guess'; i++) g.update(DT, IDLE);
    expect(m.trick.stage).toBe('guess');
    const rightLane = m.slots[m.cups[m.gerald].slot];
    g.state.angle = laneAngle(rightLane);
    g.state.shotCooldown = 0;
    g.fireSteam();
    step(g, 0.4);
    expect(m.tally.right).toBe(1);
    expect(m.health).toBe(MAGICIAN.health - MAGICIAN.guessDamage);

    // Wrong cup releases 3 doves.
    const gw = launchBoss({ boss: 'magician', rung: 1, seed: 1002 });
    const mw = gw.state.boss;
    for (let i = 0; i < 600 && mw.trick.stage !== 'guess'; i++) gw.update(DT, IDLE);
    const wrongIdx = (mw.gerald + 1) % mw.count;
    gw.state.angle = laneAngle(mw.slots[mw.cups[wrongIdx].slot]);
    gw.state.shotCooldown = 0;
    gw.fireSteam();
    step(gw, 0.35);
    expect(mw.tally.wrong).toBe(1);
    expect(mw.projectiles.filter((p) => p.kind === 'dove').length).toBeGreaterThanOrEqual(3);

    // Heckling mid-shuffle adds a swap and withholds marked cards for that shuffle.
    const g2 = launchBoss({ boss: 'magician', rung: 2 });
    const m2 = g2.state.boss;
    for (let i = 0; i < 300 && m2.trick.stage !== 'shuffle'; i++) g2.update(DT, IDLE);
    const swapsBefore = m2.trick.swaps.length;
    g2.state.angle = cupPosition(m2, 0).angle;
    g2.state.shotCooldown = 0;
    g2.fireSteam();
    step(g2, 0.35);
    expect(m2.trick.heckles).toBeGreaterThanOrEqual(1);
    expect(m2.trick.swaps.length).toBe(swapsBefore + m2.trick.heckles);
    m2.cardTimer = 0;
    g2.update(DT, IDLE);
    expect(m2.projectiles.some((p) => p.kind === 'marked')).toBe(false);

    // Unheckled R2 throws marked cards on flank lanes; steaming one returns it for 5 dmg + Gerald peek.
    const g2b = launchBoss({ boss: 'magician', rung: 2, seed: 1003 });
    const m2b = g2b.state.boss;
    for (let i = 0; i < 300 && m2b.trick.stage !== 'shuffle'; i++) g2b.update(DT, IDLE);
    let markedLane = null;
    for (let i = 0; i < 180 && m2b.trick.stage === 'shuffle' && markedLane === null; i++) {
      g2b.update(DT, IDLE);
      for (const ev of g2b.drainEvents()) {
        if (ev.type === 'cards' && ev.marked !== null) markedLane = ev.marked;
      }
    }
    expect(markedLane).not.toBeNull();
    expect(markedLane).not.toBe(0);
    g2b.state.angle = laneAngle(markedLane);
    g2b.state.shotCooldown = 0;
    g2b.fireSteam();
    const hp2 = m2b.health;
    step(g2b, 0.8);
    expect(hp2 - m2b.health).toBe(MAGICIAN.cardDamage);
    expect(m2b.tally.peeks).toBe(1);

    // R3 has 4 cups and schedules a saw during guess; Milk slows shuffles.
    const g3 = launchBoss({ boss: 'magician', rung: 3 });
    const m3 = g3.state.boss;
    expect(m3.count).toBe(4);
    expect(g3.pourMilk()).toBe(true);
    expect(m3.slow).toBe(MAGICIAN.milkTime);
    for (let i = 0; i < 900 && m3.trick.stage !== 'guess'; i++) g3.update(DT, IDLE);
    expect(m3.trick.saw).not.toBeNull();
  });
});

// ── 3. The Daily Grind enhanced ─────────────────────────────────────────

describe('The Daily Grind enhanced rungs', () => {
  it('keeps R1 plain, adds gold bean return & back-pressure at R2, Crema Shield at R3, and decoy valve at R4', () => {
    const g1 = launchBoss({ boss: 'grind', rung: 1 });
    expect(g1.state.grind.plus.twists).toEqual([]);

    // R2: back-pressure dial fills on shut clanks and triggers spit.
    const g2 = launchBoss({ boss: 'grind', rung: 2 });
    const gr = g2.state.grind;
    gr.attack = null;
    gr.attackTimer = Infinity;
    Object.assign(gr.valve, { stage: 'turning', time: 0, length: Infinity });
    g2.state.angle = laneAngle(0);
    for (let i = 0; i < 120 && (gr.plus.tally?.spits ?? 0) === 0; i++) {
      g2.update(DT, { left: false, right: false, fire: true });
    }
    expect(gr.plus.tally.spits).toBeGreaterThanOrEqual(1);
    expect(gr.plus.tally.clanks).toBeGreaterThanOrEqual(GRIND_PLUS.pressureFull);

    // R2: Return to Sender sends gold bean back for 4 damage.
    const g2r = launchBoss({ boss: 'grind', rung: 2, seed: 1004 });
    const gr2 = g2r.state.grind;
    gr2.attackTimer = Infinity;
    Object.assign(gr2.valve, { stage: 'turning', time: 0, length: Infinity });
    gr2.beans.push({ id: 99, angle: laneAngle(0), radius: 190, home: 88, speed: 60, backwash: 0, alpha: 1, shifted: true, spin: 0, gold: true });
    g2r.state.angle = laneAngle(0);
    g2r.state.shotCooldown = 0;
    const hpBefore = gr2.health;
    g2r.fireSteam();
    step(g2r, 0.6);
    expect(hpBefore - gr2.health).toBe(GRIND_PLUS.returnDamage);
    expect(gr2.plus.tally.returned).toBe(1);

    // R3: Crema Shield activates and seals the valve.
    const g3 = launchBoss({ boss: 'grind', rung: 3 });
    step(g3, GRIND_PLUS.shieldFirst + 0.5);
    expect(g3.state.grind.plus.tally.shields).toBeGreaterThanOrEqual(1);

    // R3: Ricochet bean bounces off the rim and glides toward the spoon.
    const g3b = launchBoss({ boss: 'grind', rung: 3, seed: 1005 });
    const gr3 = g3b.state.grind;
    gr3.attack = null;
    gr3.attackTimer = Infinity;
    g3b.state.angle = laneAngle(4);
    gr3.beans.push({
      id: 201, angle: laneAngle(0), radius: CONFIG.arena.rimRadius - 9, home: 88, speed: 60,
      backwash: 0, alpha: 1, shifted: true, spin: 0, ricochet: true,
    });
    step(g3b, 0.1);
    expect(gr3.plus.tally.bounces).toBe(1);
    expect(gr3.beans[0]?.bounced).toBe(true);
    expect(gr3.beans[0]?.landing).toBe(2);

    // R4: decoy valve opens alongside real valve and jams it when steamed.
    const g4 = launchBoss({ boss: 'grind', rung: 4 });
    const gr4 = g4.state.grind;
    gr4.attack = null;
    gr4.attackTimer = Infinity;
    for (let i = 0; i < 300 && !gr4.plus?.decoy; i++) g4.update(DT, IDLE);
    expect(gr4.plus.decoy).not.toBeNull();
    g4.state.angle = laneAngle(gr4.plus.decoy.lane);
    g4.state.shotCooldown = 0;
    g4.fireSteam();
    step(g4, 0.4);
    expect(gr4.plus.tally.decoyHits).toBe(1);
  });
});

// ── 4. The Mycelium Manager enhanced & BOSS-R1 refinements ──────────────

describe('The Mycelium Manager enhanced rungs & Agenda persistence', () => {
  it('collapses Org Chart departments, triggers Reply All cancel, and opens/closes R4 Branch Offices', () => {
    const g2 = launchBoss({ boss: 'manager', rung: 2 });
    const mgr = g2.state.manager;
    Object.assign(mgr, { memoTimer: Infinity, meetingTimer: Infinity, rootTimer: Infinity });
    mgr.roots = [
      { lane: 1, stage: 'grow', time: 2, tip: 120, frozen: false },
      { lane: 2, stage: 'grow', time: 3, tip: 160, frozen: false },
      { lane: 3, stage: 'grow', time: 2, tip: 130, frozen: false },
    ];
    g2.update(DT, IDLE);
    expect(mgr.plus.chart.managers).toEqual([2]);
    g2.state.angle = laneAngle(2);
    for (let k = 0; k < 5 && mgr.roots.some((r) => r.lane === 2); k++) {
      g2.state.shotCooldown = 0;
      g2.fireSteam();
      step(g2, 0.25);
    }
    expect(mgr.roots).toHaveLength(0);
    expect(mgr.plus.tally.collapses).toBe(1);

    // R2 Reply All cancels meeting and deals 6 damage.
    mgr.meetingTimer = 0;
    g2.update(DT, IDLE);
    expect(mgr.plus.envelope).not.toBeNull();
    const hpBefore = mgr.health;
    g2.state.angle = laneAngle(mgr.plus.envelope.lane);
    expect(autoSteamWantedInManager(g2.state)).toBe(true);
    g2.state.shotCooldown = 0;
    g2.fireSteam();
    step(g2, 0.6);
    expect(hpBefore - mgr.health).toBe(MANAGER_PLUS.backfireDamage);
    expect(mgr.plus.tally.cancelled).toBe(1);
    expect(mgr.meeting).toBeNull();

    // R4 Branch Office opens on filed memo and closes on 1 dart.
    const g4 = launchBoss({ boss: 'manager', rung: 4 });
    const m4 = g4.state.manager;
    Object.assign(m4, { meetingTimer: Infinity, rootTimer: Infinity, memoTimer: Infinity, roots: [] });
    m4.memos = [{ id: 99, lane: 4, angle: laneAngle(4), radius: CONFIG.arena.rimRadius - 9, speed: 200 }];
    step(g4, 0.1);
    expect(m4.plus.offices).toHaveLength(1);
    expect(m4.plus.offices[0].lane).toBe(4);
    g4.state.angle = laneAngle(4);
    expect(autoSteamWantedInManager(g4.state)).toBe(true);
    g4.state.shotCooldown = 0;
    g4.fireSteam();
    step(g4, 0.2);
    expect(m4.plus.offices).toHaveLength(0);
    expect(m4.plus.tally.officesClosed).toBe(1);
  });

  it('sends three faster memos six lanes apart on every third Manager R3 circular release', () => {
    const g3 = launchBoss({ boss: 'manager', rung: 3, seed: 1007 });
    const mgr = g3.state.manager;
    Object.assign(mgr, { rootTimer: Infinity, meetingTimer: Infinity, roots: [], memos: [] });
    let circularEvent = null;
    for (let release = 0; release < MANAGER_PLUS.circularEvery; release++) {
      mgr.memoTimer = 0;
      g3.update(DT, IDLE);
      for (const ev of g3.drainEvents()) {
        if (ev.type === 'circular') circularEvent = ev;
      }
    }
    expect(mgr.plus.tally.circulars).toBe(1);
    expect(circularEvent?.lanes).toHaveLength(3);
    expect(mgr.plus.circularFlash?.lanes).toEqual(circularEvent.lanes);
  });

  it('persists Agenda Wave 2 after Reply All in Arcade R3/R4 while Chill cancels both waves', () => {
    for (const [mode, rung, expectAgenda] of [['arcade', 3, true], ['arcade', 4, true], ['chill', 3, false]]) {
      const g = launchBoss({ boss: 'manager', rung, mode });
      const mgr = g.state.manager;
      Object.assign(mgr, { rootTimer: Infinity, memoTimer: Infinity, meetingTimer: 0 });
      g.update(DT, IDLE);
      expect(mgr.plus.envelope).not.toBeNull();
      expect(mgr.plus.agenda).not.toBeNull();
      g.state.angle = laneAngle(mgr.plus.envelope.lane);
      g.state.shotCooldown = 0;
      g.fireSteam();
      step(g, 0.6);
      expect(mgr.plus.tally.cancelled).toBe(1);
      if (expectAgenda) {
        expect(mgr.plus.tally.agendaPersisted).toBe(1);
        expect(mgr.meeting?.wave).toBe(2);
      } else {
        expect(mgr.plus.tally.agendaPersisted).toBe(0);
        expect(mgr.meeting).toBeNull();
      }
    }
  });
});

// ── 5. Pause/resume & escalating rewards across all 4 bosses ────────────

describe('Pause/resume & escalating Tea Cash rewards', () => {
  it('preserves state across pause/resume and settles 15 / 10 / 12 / 15 Tea Cash exactly once for all four bosses', () => {
    const expected = { 1: 15, 2: 10, 3: 12, 4: 15 };
    expect(victoryCash({ debut: true, rung: 1 })).toBe(15);
    expect(victoryCash({ debut: false, rung: 2 })).toBe(10);
    expect(victoryCash({ debut: false, rung: 3 })).toBe(12);
    expect(victoryCash({ debut: false, rung: 4 })).toBe(15);

    for (const boss of ROSTER) {
      for (const rung of [1, 2, 3, 4]) {
        const g = launchBoss({ boss, rung, debut: rung === 1 });
        const enc = activeEncounter(g.state);
        const startCash = g.state.teaCash;
        const startScore = g.state.score;
        const startSugar = g.state.sugarLeft;
        const startMilk = g.state.milkLeft;
        g.state.milkLeft = 0;
        g.state.sugarLeft = 0;
        g.state.lives = CONFIG.grind.maxLives;

        // Pause freezes clock.
        const leftBefore = enc.left;
        g.pause();
        expect(g.state.phase).toBe(PHASE.PAUSED);
        step(g, 0.4);
        expect(enc.left).toBe(leftBefore);
        g.resume();

        enc.health = 1;
        if (boss === 'grind') {
          g.state.grind.valve = { stage: 'open', lane: 0, from: 0, time: 0, length: 5 };
          g.state.angle = laneAngle(0);
          g.state.shotCooldown = 0;
          g.fireSteam();
          step(g, 0.4);
        } else if (boss === 'manager') {
          g.state.manager.roots = [];
          g.state.manager.memos = [{ id: 1, lane: 0, angle: laneAngle(0), radius: 160, speed: 60 }];
          g.state.angle = laneAngle(0);
          g.state.shotCooldown = 0;
          g.fireSteam();
          step(g, 1.0);
        } else {
          finishBoss({ state: g.state, emit: () => {} }, 'victory');
          finishBoss({ state: g.state, emit: () => {} }, 'victory'); // idempotent
        }

        expect(g.state.teaCash - startCash).toBe(expected[rung]);
        expect(g.state.sugarLeft).toBe(1);
        expect(g.state.milkLeft).toBe(rung === 1 ? 1 : 0);
        expect(g.state.score - startScore).toBeGreaterThanOrEqual(CONFIG.grind.points + CONFIG.grind.fullCupPoints);
        expect(g.state.goldenSpoon).toBeGreaterThanOrEqual(CONFIG.grind.goldenSpoon);
        expect(startSugar).toBeGreaterThanOrEqual(0);
        expect(startMilk).toBeGreaterThanOrEqual(0);
      }
    }

    // Escape pays zero rewards and costs no cup.
    for (const boss of ['kettle', 'magician']) {
      const ge = launchBoss({ boss, rung: 1 });
      const before = { lives: ge.state.lives, cash: ge.state.teaCash, score: ge.state.score };
      ge.state.boss.left = 0.01;
      step(ge, 0.1);
      expect(ge.state.boss.result).toBe('escaped');
      expect({ lives: ge.state.lives, cash: ge.state.teaCash, score: ge.state.score }).toEqual(before);
      ge.state.boss.time = 5;
      ge.primaryAction();
      expect(ge.state.bossBook[boss].escapes).toBe(1);
      expect(ge.state.boss).toBeNull();
    }
  });

  it('settles real-combat kills, Perfect Brew cup restore, non-perfect victories, 3-scald escapes, and repeated primaryAction once', () => {
    const G = CONFIG.grind;
    // Kettleby & Steepini real-combat Perfect Brew restores a lost cup; repeated primaryAction before/after outroMin never double-pays.
    for (const [boss, rung, wantCash] of [['kettle', 1, 15], ['magician', 3, 12]]) {
      const g = launchBoss({ boss, rung, debut: rung === 1, round: 50 });
      g.state.lives = G.maxLives - 1;
      g.state.milkLeft = 0;
      g.state.sugarLeft = 0;
      const startCash = g.state.teaCash;
      const b = g.state.boss;
      b.health = 1;
      if (boss === 'kettle') {
        b.pos = 0;
        b.planned = 1;
        b.notes = [{ beat: 1, lane: 0, pitch: 72, state: 'lit' }];
        g.state.angle = laneAngle(0);
      } else {
        for (let i = 0; i < 600 && b.trick.stage !== 'guess'; i++) {
          b.cardTimer = Infinity;
          g.update(DT, IDLE);
        }
        g.state.angle = laneAngle(b.slots[b.cups[b.gerald].slot]);
      }
      g.state.shotCooldown = 0;
      g.fireSteam();
      step(g, 0.8);
      expect(b.stage).toBe('outro');
      expect(b.result).toBe('victory');
      expect(g.state.teaCash - startCash).toBe(wantCash);
      expect(g.state.lives).toBe(G.maxLives);
      expect(b.summary.perfect).toBe(true);
      expect(b.summary.cup).toBe(true);
      // Repeated primaryAction/confirm before outroMin is a no-op; after outroMin leaves once.
      const settledCash = g.state.teaCash;
      b.time = 0.2;
      g.primaryAction();
      g.confirm();
      expect(g.state.phase).toBe(PHASE.BOSS);
      expect(g.state.teaCash).toBe(settledCash);
      b.time = G.outroMin + 0.1;
      g.primaryAction();
      expect(g.state.phase).toBe(PHASE.PLAYING);
      expect(g.state.teaCash).toBe(settledCash);
      expect(g.state.bossBook[boss].wins).toBe(1);
    }

    // Non-perfect victory (1 scald) pays base points + exact cash without restoring a cup, and 3-scald escape pays zero without losing a cup.
    const gNonPerfect = launchBoss({ boss: 'kettle', rung: 4, debut: false, round: 70 });
    gNonPerfect.state.lives = G.maxLives - 1;
    gNonPerfect.state.boss.scalds = 1;
    gNonPerfect.state.boss.health = 1;
    gNonPerfect.state.boss.pos = 0;
    gNonPerfect.state.boss.planned = 1;
    gNonPerfect.state.boss.notes = [{ beat: 1, lane: 0, pitch: 72, state: 'lit' }];
    gNonPerfect.state.angle = laneAngle(0);
    gNonPerfect.state.shotCooldown = 0;
    const cashNP = gNonPerfect.state.teaCash;
    gNonPerfect.fireSteam();
    step(gNonPerfect, 0.8);
    expect(gNonPerfect.state.teaCash - cashNP).toBe(15);
    expect(gNonPerfect.state.lives).toBe(G.maxLives - 1);
    expect(gNonPerfect.state.boss.summary.perfect).toBe(false);
    expect(gNonPerfect.state.boss.summary.bonus).toBe(G.points);

    const gScald = launchBoss({ boss: 'grind', rung: 2, debut: false, round: 25 });
    const gr = gScald.state.grind;
    const before = { lives: gScald.state.lives, cash: gScald.state.teaCash, score: gScald.state.score };
    gr.scalds = G.scalds - 1;
    gr.safe = 0;
    gr.beans = [{ id: 1, angle: gScald.state.angle, radius: CONFIG.arena.rimRadius - 7, home: 88, speed: 50, backwash: 0, alpha: 1, shifted: true, spin: 0 }];
    step(gScald, 0.05);
    expect(gr.result).toBe('escaped');
    expect(gr.summary.reason).toBe('scalds');
    expect({ lives: gScald.state.lives, cash: gScald.state.teaCash, score: gScald.state.score }).toEqual(before);
  });

  it('orders Shortage (20 Tea Cash) before a pending boss and resolves the boss before a Day choice', () => {
    const g = createGame({ seed: 777, mode: 'chill' });
    g.primaryAction();
    g.state.spawnTimer = 10;
    g.state.kills = g.state.target - 1;
    killOne(g, 0);
    Object.assign(g.state, {
      round: 20, heat: 10, teaCash: 40, sugarLeft: 0, extraSugar: 0,
      offer: ['traySugar', 'trayMilk'], havocDue: false, shortageDue: true, dayPending: true,
      progress: { chapter: 3, starts: [1, 6, 11] },
      grindAfter: null, lastGrind: 5, managerAfter: null, lastManager: 10,
      bossDue: { boss: 'magician', rung: 1, debut: true },
      readingTime: 10,
    });
    expect(g.chooseUpgrade(0)).toBe(true);
    expect(g.state.phase).toBe(PHASE.SHORTAGE);
    g.state.shortage.time = 5;
    expect(g.chooseErrand('buy')).toBe(true);
    expect(g.state.teaCash).toBe(20);
    expect(g.state.extraSugar).toBe(1);
    expect(g.state.phase).toBe(PHASE.BOSS);
    expect(g.state.tray).toBe('traySugar');
    g.primaryAction();
    g.state.boss.left = 0.01;
    step(g, 0.1);
    g.state.boss.time = 5;
    g.primaryAction();
    expect(g.state.phase).toBe(PHASE.DAY);
    expect(g.chooseDay('fresh')).toBe(true);
    expect(g.state.phase).toBe(PHASE.PLAYING);
    expect(g.state.round).toBe(21);
    expect(g.state.heat).toBe(0);
    expect(g.state.extraSugar).toBe(0);
    expect(g.state.tray).toBeNull();
    expect(g.state.sugarLeft).toBeGreaterThanOrEqual(2);
  });
});

// ── 6. M4 Scheduling & Authorized 45/70 Hybrid Ladder ───────────────────

describe('M4 Restless Cup scheduling & 45/70 Hybrid Ladder', () => {
  it('uses authorized 45/70 Arcade cup floors, jump cap, Chill cap, and debut escape protection', () => {
    expect(CUP_FLOOR).toEqual([[70, 4], [45, 3], [0, 2]]);
    // Cup 35–44 stays Rung 2 for a 1-win boss (opening Rung 2 window for Steepini's first rematch).
    expect(rungFor({ wins: 1, cup: 35, mode: 'arcade' })).toBe(2);
    expect(rungFor({ wins: 1, cup: 44, mode: 'arcade' })).toBe(2);
    expect(rungFor({ wins: 1, cup: 45, mode: 'arcade' })).toBe(3);
    expect(rungFor({ wins: 1, cup: 69, mode: 'arcade' })).toBe(3);
    // Jump cap: wins=1 at cup 70+ steps to R3 first, then R4 at wins=2.
    expect(rungFor({ wins: 1, cup: 70, mode: 'arcade' })).toBe(3);
    expect(rungFor({ wins: 2, cup: 70, mode: 'arcade' })).toBe(4);
    expect(rungFor({ wins: 2, cup: 69, mode: 'arcade' })).toBe(3);
    expect(rungFor({ wins: 3, cup: 30, mode: 'arcade' })).toBe(4);
    // Chill advances by victories only and caps at Rung 3.
    expect(rungFor({ wins: 1, cup: 80, mode: 'chill' })).toBe(2);
    expect(rungFor({ wins: 5, cup: 80, mode: 'chill' })).toBe(CHILL_TOP);

    // Unbeaten new-boss escape repeats Rung 1 with debut: true until first win.
    const g = createGame({ seed: 2026, mode: 'arcade' });
    g.primaryAction();
    const s = g.state;
    Object.assign(s, {
      round: 25, progress: { chapter: 3, starts: [1, 6, 11] }, grindAfter: null, managerAfter: null, havocDue: false,
      grindDue: false, managerDue: false,
    });
    Object.assign(s.bossBook.kettle, { wins: 0, escapes: 1, appearances: 1, last: 15 });
    Object.assign(s.bossBook.grind, { wins: 1, escapes: 0, appearances: 1, last: 20 });
    Object.assign(s.bossBook.manager, { wins: 1, escapes: 0, appearances: 1, last: 20 });
    Object.assign(s.bossBook.magician, { wins: 1, escapes: 0, appearances: 1, last: 20 });
    s.bossBook.lastBoss = 17; // 8 cups ago -> guaranteed rematch
    scheduleBoss(s, { next: () => 0.99 });
    expect(s.bossDue).toEqual({ boss: 'kettle', rung: 1, debut: true });
    expect(usableTray(s)).not.toContain('trayGolden');

    // After first win, next rematch is Rung 2 with debut: false.
    s.bossBook.kettle.wins = 1;
    s.bossBook.kettle.appearances = 2;
    scheduleBoss(s, { next: () => 0.99 });
    expect(s.bossDue).toEqual({ boss: 'kettle', rung: 2, debut: false });

    // Jump cap through rungNow on restored late-game cup 80 save.
    s.round = 80;
    expect(rungNow(s, 'kettle')).toBe(3);
    s.bossBook.kettle.wins = 2;
    expect(rungNow(s, 'kettle')).toBe(4);
  });
});

// ── 7. Schema 7 -> Schema 8 save migration & boundaries ─────────────────

describe('Schema 7 -> Schema 8 migration & validation', () => {
  it.each(Object.entries(releasedPots.checkpoints))('preserves the complete released Schema 7 %s checkpoint', (_name, saved) => {
    const original = structuredClone(saved);
    const migrated = migrateCheckpoint(saved);
    expect(validateCheckpoint(migrated)).toBe(true);
    expect(saved).toEqual(original);
    expect(omit(migrated.state, V8_KEYS)).toEqual(original.state);
    expect(omit(migrated.random, ['bosses'])).toEqual(original.random);
    expect(migrated.pinnedTea).toBe(original.pinnedTea);
    const continued = createGame({ checkpoint: original });
    expect(continued.exportCheckpoint()).toEqual(migrated);
    if (original.state.progress.chapter === 3) {
      const before = continued.state.teaCash;
      leaveReading(continued);
      expect(continued.state.progress).toEqual(original.state.progress);
      expect(continued.state.grindAfter).toBeNull();
      expect(continued.state.managerAfter).toBeNull();
      expect(continued.state.teaCash - before).toBe(original.state.grindDue ? 10 : 0);
      finishNormal(continued);
      const settled = continued.exportCheckpoint();
      expect(createGame({ checkpoint: settled }).exportCheckpoint()).toEqual(settled);
      expect(settled.state.bossBook).toEqual(continued.state.bossBook);
      expect(settled.state.teaCash).toBe(continued.state.teaCash);
    }
  });

  it('maps synthetic Schema 7 milestone, Grind and Manager scheduling boundaries', () => {
    for (const [label, cup, chapter, managerVisits, grindDue, managerDue, mode] of [
      ['early Ch1 Arcade', 3, 1, 0, false, false, 'arcade'],
      ['mid Ch2 Chill', 8, 2, 0, false, false, 'chill'],
      ['mid-late Ch3 Grind rematch', 22, 3, 2, true, false, 'arcade'],
      ['late Ch3 Manager rematch', 65, 3, 5, false, true, 'arcade'],
      ['pending Ch1 milestone', 5, 1, 0, true, false, 'arcade'],
    ]) {
      const g = createGame({ seed: 4040 + cup, mode });
      g.primaryAction();
      g.state.spawnTimer = 10;
      g.state.kills = g.state.target - 1;
      killOne(g, 0);
      const cp8 = g.exportCheckpoint();
      expect(cp8.schemaVersion).toBe(POT_SCHEMA_VERSION);
      // Make a historical-format boundary fixture that the release recording
      // does not necessarily encounter at this exact cup.
      const v7 = structuredClone(cp8);
      v7.schemaVersion = 7;
      delete v7.state.bossBook;
      delete v7.state.bossDue;
      delete v7.state.boss;
      delete v7.random.bosses;
      Object.assign(v7.state, {
        round: cup, heat: Math.min(mode === 'chill' ? 14 : 20, cup - 1), score: cup * 500, teaCash: cup * 8,
        teaAge: 1, teaServed: { [v7.state.tea]: cup }, dayPending: cup % 10 === 0,
        progress: { chapter, starts: [1, 6, 11].slice(0, chapter) },
        grindAfter: chapter >= 2 ? null : 5, lastGrind: chapter >= 2 ? 5 : 0,
        managerAfter: chapter === 2 ? 10 : null, lastManager: chapter >= 3 ? 10 : 0,
        managerVisits, grindDue, managerDue, havocDue: false,
      });

      const migrated = migrateCheckpoint(structuredClone(v7));
      expect(migrated, label).not.toBeNull();
      expect(migrated.schemaVersion).toBe(8);
      expect(validateCheckpoint(migrated)).toBe(true);
      // 100% of existing progress preserved.
      expect(migrated.state.round).toBe(v7.state.round);
      expect(migrated.state.score).toBe(v7.state.score);
      expect(migrated.state.teaCash).toBe(v7.state.teaCash);
      expect(migrated.state.milkLeft).toBe(v7.state.milkLeft);
      expect(migrated.state.sugarLeft).toBe(v7.state.sugarLeft);
      expect(migrated.state.spoon).toEqual(v7.state.spoon);
      expect(migrated.state.progress).toEqual(v7.state.progress);
      expect(migrated.state.mode).toBe(mode);
      expect(migrated.state.grindAfter).toBe(v7.state.grindAfter);
      expect(migrated.state.managerAfter).toBe(v7.state.managerAfter);
      // Deterministic bossBook defaults.
      expect(migrated.state.bossBook).toEqual(seedBossBook(v7.state));
      expect(migrated.state.boss).toBeNull();
      expect(typeof migrated.random.bosses.state).toBe('number');
      if (grindDue && chapter >= 2) expect(migrated.state.bossDue).toEqual({ boss: 'grind', rung: 2, debut: false });
      if (grindDue && chapter === 1) expect(migrated.state.bossDue).toBeNull(); // pending milestone
      if (managerDue) expect(migrated.state.bossDue).toEqual({ boss: 'manager', rung: 3, debut: false }); // cup 65 -> R3 under 45/70
      // Restoring works cleanly and completed milestones stay null (cannot be rewarded again).
      const restored = createGame({ checkpoint: v7 });
      expect(restored.state).toEqual(migrated.state);
    }
  });

  it('rejects corrupt Schema 8 saves, future schemas, and interrupted in-progress bosses', () => {
    const g = createGame({ seed: 77, mode: 'arcade' });
    g.primaryAction();
    g.state.spawnTimer = 10;
    g.state.kills = g.state.target - 1;
    killOne(g, 0);
    const cp = g.exportCheckpoint();
    expect(cp).not.toBeNull();

    // Interrupted encounter boundary: checkpoint is never captured mid-boss, so restoring returns to reading cleanly.
    g.state.offer = null;
    g.state.bossDue = { boss: 'kettle', rung: 1, debut: true };
    const cpWithPending = g.exportCheckpoint();
    expect(validateCheckpoint(cpWithPending)).toBe(true);
    g.primaryAction();
    expect(g.state.phase).toBe(PHASE.BOSS);
    expect(g.exportCheckpoint()).toBeNull();
    const resumed = createGame({ checkpoint: cpWithPending });
    expect(resumed.state.phase).toBe(PHASE.READING);
    expect(resumed.state.bossBook.kettle.appearances).toBe(0);
    expect(resumed.state.bossDue).toEqual({ boss: 'kettle', rung: 1, debut: true });

    // Malformed / future schema fail closed.
    const bads = [
      (c) => { c.schemaVersion = 9; },
      (c) => { c.state.boss = { id: 'kettle' }; },
      (c) => { c.state.bossBook.kettle.wins = 2; c.state.bossBook.kettle.appearances = 1; },
      (c) => { c.state.bossBook.lastBoss = c.state.round + 5; },
      (c) => { c.state.bossDue = { boss: 'kettle', rung: 1, debut: true }; c.state.havocDue = true; },
      (c) => { c.state.bossDue = { boss: 'grind', rung: 2, debut: false }; c.state.grindDue = false; },
      (c) => { c.state.bossDue = { boss: 'kettle', rung: 4, debut: false }; },
      (c) => {
        c.state.bossBook.kettle = { wins: 1, escapes: 0, appearances: 1, last: 1 };
        c.state.bossBook.lastBoss = 1;
        c.state.bossDue = { boss: 'kettle', rung: 1, debut: true };
      },
      (c) => { c.state.grindAfter = null; c.state.grindDue = true; },
      (c) => { delete c.state.bossBook.magician; },
      (c) => { c.state.bossBook.grind.wins = -1; },
      (c) => { c.state.bossDue = { boss: 'kettle', rung: 1, debut: false }; },
      (c) => { c.state.bossDue = { boss: 'unknown', rung: 1, debut: true }; },
      (c) => { delete c.random.bosses; },
    ];
    for (const mutate of bads) {
      const bad = structuredClone(cp);
      mutate(bad);
      expect(validateCheckpoint(bad)).toBe(false);
      expect(migrateCheckpoint(bad)).toBeNull();
    }
    expect(captureCheckpoint(g.state, {})).toBeNull();
  });
});

// ── 8. Audio priority, HUD/resources, Precision protection & determinism ─

describe('Boss audio priority, HUD, ordinary-cup protection & determinism', () => {
  it('ducks musical cues during warning windows, never ducks warnings, and silences music during Kettleby', () => {
    const voice = createBossVoice();
    const beeps = [];
    const swells = [];
    const io = { beep: (s) => beeps.push(s), swell: (s) => swells.push(s), enabled: true };
    expect(BOSS_WARNINGS.has('whistleWarn')).toBe(true);
    expect(BOSS_WARNINGS.has('spitWarn')).toBe(true);
    expect(BOSS_WARNINGS.has('circular')).toBe(true);

    voice.handle({ type: 'notePlayed', pitch: 72, chain: 2, damage: 1, sugar: false }, io);
    const loud = beeps.at(-1)[3];
    expect(voice.snapshot().recent.at(-1).ducked).toBe(false);

    voice.handle({ type: 'whistleWarn' }, io);
    expect(swells).toHaveLength(1);
    expect(voice.snapshot().quiet).toBeGreaterThan(0);

    voice.handle({ type: 'notePlayed', pitch: 72, chain: 2, damage: 1, sugar: false }, io);
    expect(voice.snapshot().recent.at(-1).ducked).toBe(true);
    expect(beeps.at(-1)[3]).toBeCloseTo(loud / 3, 9);

    voice.handle({ type: 'spoutOpen' }, io);
    expect(voice.snapshot().recent.at(-1).ducked).toBe(false);

    voice.cancel();
    expect(voice.snapshot().quiet).toBe(0);
    const beforeMute = beeps.length;
    voice.handle({ type: 'notePlayed', pitch: 72, chain: 2, damage: 1, sugar: false }, { ...io, enabled: false });
    expect(beeps).toHaveLength(beforeMute);

    const gk = launchBoss({ boss: 'kettle', rung: 1 });
    expect(bossMood(gk.state).section).toBe('silent');
  });

  it('projects clean HUD and resource strip state for Kettleby and Steepini', () => {
    for (const [boss, expectedMeter] of [['kettle', 'Maestro’s composure'], ['magician', 'Steepini’s mystique']]) {
      const g = launchBoss({ boss, rung: 2 });
      const text = hudText(g.state);
      expect(text.roundNum).toBe('20½');
      expect(text.killLabel).toBe(expectedMeter);
      expect(text.hudOmen).toBe('');
      expect(text.hudTea).toBe('');
      const rv = resourceView(g.state, text);
      expect(rv.normal).toBe(false);
      expect(rv.progressLabel).toBe(expectedMeter);
    }
  });

  it('keeps Precision Streaks and Saucer Carom intact in ordinary cups', () => {
    const game = playingGame({ seed: 42, spawning: false, tea: 'house', mode: 'arcade' });
    const s = game.state;
    const cup = tabletop(s);
    const lead = placeEnemy(s, { lane: 0, radius: 190, speed: 0 });
    const partner = placeEnemy(s, { lane: wrapLane(3), radius: 190, speed: 0 });
    cup.pair = { lead, partner, until: cup.clock + 5 };
    s.angle = laneAngle(0);
    s.shotCooldown = 0;
    game.fireSteam();
    step(game, 0.6);
    expect(game.drainEvents().some((e) => e.type === 'saucerCarom')).toBe(true);
    expect(s.enemies).toHaveLength(0);
    expect(cup.streak).toBe(1);
    expect(LANES).toBe(16);
    expect(VICTORY_CASH).toEqual({ first: 15, 2: 10, 3: 12, 4: 15 });
  });

  it('is deterministic across identical seeds for all four bosses at Rung 1 and Rung 4', () => {
    for (const boss of ROSTER) {
      for (const rung of [1, 4]) {
        expect(LADDERS[boss][rung].name.length).toBeGreaterThan(0);
        expect(LADDERS[boss][rung].adds.length).toBeGreaterThan(0);
        const digest = () => {
          const g = launchBoss({ boss, rung, seed: 31337 });
          const ev = [];
          for (let f = 0; f < 300; f++) {
            const enc = activeEncounter(g.state);
            if (!enc || enc.stage !== 'fight') break;
            g.update(DT, { left: f % 60 < 20, right: f % 60 >= 40, fire: f % 15 === 0 });
            ev.push(...g.drainEvents().map((e) => e.type));
          }
          return createHash('sha256').update(JSON.stringify({ ev, hp: activeEncounter(g.state)?.health })).digest('hex');
        };
        expect(digest()).toBe(digest());
      }
    }
  });
});
