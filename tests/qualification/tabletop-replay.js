// The reference runs the preserved GAME-R1 overlay against its own source tree.
// All writes go to the supplied evidence directory in the integration worktree.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../../src/config.js';
import { createGame, readingReadyAt } from '../../src/core/game.js';
import { tabletop } from '../../src/gameplay/tabletop.js';
import { isPrecisionArrival, precisionTier, tierProgress } from '../../src/gameplay/precision.js';
import { caromNote, precisionChord } from '../../src/audio/precision.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const release = resolve(process.env.GAME_R2_RELEASE ?? resolve(repo, '../..'));
const research = resolve(process.env.GAME_R2_RESEARCH ?? resolve(repo, '../v0.27.0-game-r1'));
const output = resolve(process.env.GAME_R2_EVIDENCE ?? resolve(repo, 'tmp/game-r2-evidence/replay'));
const guardedReference = process.argv.includes('--formation-guard');
const releaseImport = (path) => import(pathToFileURL(resolve(release, path)));
const researchImport = (path) => import(pathToFileURL(resolve(research, path)));
const { overlay } = await researchImport('research/game-r1/patch.mjs');
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (result.format !== 'module' || !url.startsWith('file:')) return result;
    const path = fileURLToPath(url);
    if (!path.startsWith(research + sep)) return result;
    const id = path.slice(research.length + 1).replaceAll('\\', '/');
    const source = overlay(String(result.source), id);
    if (source) return { ...result, source };
    if (guardedReference && id === 'research/game-r1/treatments.mjs') {
      const text = String(result.source);
      const anchor = "leaf.kind === 'leaf' && state.enemies.includes(partner)";
      assert.equal(text.split(anchor).length, 2);
      return { ...result, source: text.replace(anchor, anchor + ' && !underPressure(state)') };
    }
    return result;
  },
});
const { createGame: createResearch } = await researchImport('src/core/game.js');
const { createGame: createRelease } = await releaseImport('src/core/game.js');
const { preparePreset } = await researchImport('research/game-r0/presets.mjs');
const { killLast } = await researchImport('tests/support/legacyPlay.js');
const { researchState, enableTreatments } = await researchImport('research/game-r1/treatments.mjs');
const { frequencies, reboundNote, isArrival, tierProgress: researchProgress } = await researchImport('research/game-r1/rules.mjs');
const { DT, createPilot, powerChoice, grindInput, managerInput } = await researchImport('research/game-r1/pilot.mjs');

for (let streak = 0; streak <= 120; streak++) {
  assert.deepEqual(precisionChord(streak), frequencies(streak));
  assert.equal(caromNote(streak), streak < 2 ? reboundNote(0) : reboundNote(streak));
  assert.equal(isPrecisionArrival(streak), isArrival(streak));
  assert.equal(tierProgress(streak), researchProgress(streak).progress);
  assert.equal(precisionTier(streak), researchProgress(streak).tier);
}

function prepare(source, { seed, mode, preset, policy }) {
  const game = source === 'production' ? createGame({ seed, mode })
    : source === 'research' ? createResearch({ seed, mode }) : createRelease({ seed, mode });
  preparePreset(game, preset);
  if (source === 'research') enableTreatments(game, { precision: true, carom: true });
  if (source === 'production') {
    // Reuse the accepted pilot unchanged. Only its read of the playable link is adapted.
    enableTreatments(game, { carom: true });
    Object.defineProperty(researchState(game.state), 'pair', { get: () => tabletop(game.state)?.pair });
  }
  if (policy.startsWith('auto')) game.setAutoSteam(true);
  game.drainEvents();
  return game;
}

function measure(game) {
  const digest = createHash('sha256');
  const counts = { links: 0, caroms: 0, hits: 0, duets: 0, trios: 0, cadences: 0, shortages: 0, buys: 0 };
  let lastLink;
  return {
    countLink(pair) {
      if (pair && pair !== lastLink) counts.links++;
      lastLink = pair;
    },
    drain() {
      for (const event of game.drainEvents()) {
        const { type, streak, tier, arrival } = event;
        if (type === 'researchLink' || type === 'researchStreakEnd') continue;
        if (type === 'precisionHit' || type === 'researchPrecision') {
          counts.hits++;
          if (arrival && streak === 6) counts.duets++;
          if (arrival && streak === 11) counts.trios++;
          if (arrival && streak === 16) counts.cadences++;
          digest.update(JSON.stringify(['precision', streak, tier, arrival]));
        } else if (type === 'saucerCarom' || type === 'researchCarom') {
          counts.caroms++;
          digest.update(JSON.stringify(['carom', streak]));
        } else {
          if (type === 'shortage') counts.shortages++;
          if (type === 'teaBought') counts.buys++;
          digest.update(JSON.stringify(event));
        }
      }
    },
    finish() { return { ...counts, digest: digest.digest('hex') }; },
  };
}

function advanceOtherPhase(game, state, bosses) {
  const { phase } = state;
  if (phase === 'reading') {
    if (state.readingTime < readingReadyAt(state)) return game.update(DT);
    if (state.milkLeft === 0 && state.teaCash >= CONFIG.teaCash.milkPrice + CONFIG.shortage.teaPrice) game.buySupply('milk');
    return state.offer ? game.chooseUpgrade(0) : game.primaryAction();
  }
  if (phase === 'shortage') {
    if (!game.errandOpen()) return game.update(DT);
    return game.chooseErrand(state.teaCash >= CONFIG.shortage.teaPrice ? 'buy' : 'skip');
  }
  if (phase === 'day') return game.chooseDay('keep');
  if (phase === 'grind' || phase === 'manager') {
    const boss = state[phase];
    if (boss.stage === 'intro') return game.primaryAction();
    if (boss.stage === 'fight') return game.update(DT, phase === 'grind' ? grindInput(state) : managerInput(state));
    if (boss.time < CONFIG.grind.outroMin) return game.update(DT);
    bosses.push({ phase, milestone: boss.milestone, result: boss.result, cash: boss.summary?.cash ?? 0 });
    return game.primaryAction();
  }
  if (phase === 'chocolate') {
    const chocolate = state.chocolate;
    if (chocolate.stage === 'play') { chocolate.left = 0; return game.update(DT); }
    if (chocolate.stage === 'outro') chocolate.time = Math.max(chocolate.time, CONFIG.chocolate.outroMin);
    return game.primaryAction();
  }
  throw new Error(`Unexpected phase ${phase}`);
}

function replay(source, plan) {
  const game = prepare(source, plan);
  const { state } = game;
  const pilot = createPilot(plan.policy, plan.seed);
  const meter = measure(game);
  let frames = 0, lastPower = -9;
  const cups = [], bosses = [];
  while (frames++ < 90_000 && state.phase !== 'gameover' && cups.length < plan.cups && bosses.length < (plan.bosses ?? Infinity)) {
    if (state.phase === 'playing') {
      const input = pilot(state);
      const now = frames * DT;
      const choice = powerChoice(state, { now, at: lastPower });
      if ((plan.powers && frames % 1_800 === 300) || choice === 'milk') {
        if (game.pourMilk()) lastPower = now;
      }
      if ((plan.powers && frames % 1_800 === 600) || choice === 'sugar') {
        if (game.sugarBurst()) lastPower = now;
      }
      game.update(DT, input);
      const cup = source === 'production' ? tabletop(state) : researchState(state);
      meter.countLink(cup?.pair);
      if (state.phase !== 'playing') {
        cups.push({ round: state.round, phase: state.phase, score: state.score, teaCash: state.teaCash, lives: state.lives,
          milk: state.milkLeft, sugar: state.sugarLeft, secrets: state.secrets, stats: { ...state.roundStats }, fortune: state.nextFortune });
      }
    } else advanceOtherPhase(game, state, bosses);
    meter.drain();
  }
  assert.ok(frames < 90_000, JSON.stringify(plan));
  const end = createHash('sha256').update(JSON.stringify([state, game.exportRandom(), game.exportCheckpoint()])).digest('hex');
  return { ...meter.finish(), frames, cups, bosses, end };
}

const seeds = [42, 1001, 2741, 6127];
const presets = ['cup1', 'cup10', 'cup30', 'cup50', 'cup80'];

function compare() {
  const rows = [];
  const mismatches = [];
  const saveCompatibility = [];
  function comparePlan(plan) {
    const expected = replay('research', plan);
    const actual = replay('production', plan);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      mismatches.push({ plan, actual, expected });
    }
    rows.push({ plan, actual });
  }
  for (const seed of seeds) for (const mode of ['arcade', 'chill']) for (const preset of presets) {
    const policies = ['hold', 'aim', 'human', 'humanseek', 'noviceseek', ...(mode === 'chill' ? ['autoseek'] : [])];
    for (const policy of policies) comparePlan({ seed, mode, preset, policy, cups: 8, powers: policy === 'humanseek' });
    if (preset === 'cup1') comparePlan({ seed, mode, preset, policy: 'idle', cups: 1 });
  }
  for (const mode of ['arcade', 'chill']) for (const preset of ['grind', 'grind-rematch', 'manager', 'manager-rematch']) {
    const plan = { seed: 1001, mode, preset, policy: 'hold', cups: 1, bosses: 1 };
    comparePlan(plan);
    assert.deepEqual(rows.at(-1).actual, replay('release', plan), `released boss parity: ${mode} ${preset}`);
  }
  for (const mode of ['arcade', 'chill']) for (const preset of presets) {
    const released = prepare('release', { seed: 1001, mode, preset, policy: 'hold' });
    killLast(released);
    const checkpoint = released.exportCheckpoint();
    assert.equal(checkpoint.schemaVersion, 7);
    const continued = createGame({ checkpoint: JSON.parse(JSON.stringify(checkpoint)) });
    assert.deepEqual(continued.exportCheckpoint(), checkpoint);
    assert.equal(tabletop(continued.state), undefined);
    assert.deepEqual(continued.exportRandom(), released.exportRandom());
    saveCompatibility.push({ mode, preset, schema: checkpoint.schemaVersion });
  }
  return { guardedReference, rows, mismatches, saveCompatibility, releasedBossPairs: 8 };
}

function benchmark() {
  const pct = (samples, q) => samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * q) - 1];
  const sources = ['release', 'research', 'production'];
  const result = {};
  for (const [preset, policy] of [['cup50', 'hold'], ['cup80', 'hold'], ['cup80', 'humanseek']]) {
    const samples = Object.fromEntries(sources.map((source) => [source, []]));
    for (let batch = 0; batch < 28; batch++) {
      for (const source of [...sources.slice(batch % 3), ...sources.slice(0, batch % 3)]) {
        const seed = 42 + batch;
        const game = prepare(source, { seed, mode: 'arcade', preset, policy });
        const pilot = createPilot(policy, seed);
        let elapsed = 0n, frames = 0;
        for (; frames < 900 && game.state.phase === 'playing'; frames++) {
          const input = pilot(game.state);
          const start = process.hrtime.bigint();
          game.update(DT, input);
          elapsed += process.hrtime.bigint() - start;
          game.drainEvents();
        }
        if (batch >= 4) samples[source].push(Number(elapsed) / frames / 1000);
      }
    }
    result[`${preset} ${policy}`] = Object.fromEntries(Object.entries(samples).map(([source, xs]) => [source,
      { n: xs.length, median: +pct(xs, 0.5).toFixed(3), p95: +pct(xs, 0.95).toFixed(3) }]));
  }
  return { unit: 'microseconds per update, samples average up to 900 frames', node: process.version, result };
}

mkdirSync(output, { recursive: true });
if (process.argv.includes('--bench')) {
  const result = benchmark();
  writeFileSync(resolve(output, 'simulation-timing.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(result);
} else {
  const result = compare();
  const file = guardedReference ? 'replay-guarded-reference.json' : 'replay-accepted-reference.json';
  writeFileSync(resolve(output, file), JSON.stringify(result) + '\n');
  console.log(`${result.rows.length - result.mismatches.length}/${result.rows.length} exact replay pairs (${file})`);
  if (guardedReference) assert.equal(result.mismatches.length, 0, 'production must match accepted D with the formation guard');
}
