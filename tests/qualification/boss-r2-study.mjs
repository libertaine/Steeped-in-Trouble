// Compare the real release, accepted research loader and candidate. All three
// receive the same cup/boss pilots, seed, mode and purchase policy.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { gzipSync } from 'node:zlib';

const candidate = new URL('../../', import.meta.url);
const release = root(process.env.BOSS_R2_RELEASE, '../../');
const research = root(process.env.BOSS_R2_RESEARCH, '../v0.28.0-boss-r1/');
const researchEntry = 'research/boss-r1/';
const bosses = ['grind', 'manager', 'kettle', 'magician'];
const modes = ['arcade', 'chill'];
const seeds = [1001, 1002, 1003, 1004, 1005, 1006];
const rungs = [1, 2, 3, 4];
const DT = 1 / 60;
const studyConfig = { enhanced: true, schedule: 'M4', ladder: 'hybrid', rewardModel: 'escalating', refinement: 'r1' };
const digest = (value) => createHash('sha256').update(JSON.stringify(value) ?? 'undefined').digest('hex');
const round = (n) => +n.toFixed(4);
const mean = (values) => round(values.reduce((sum, v) => sum + v, 0) / values.length);
const isBoss = (phase) => ['grind', 'manager', 'boss'].includes(phase);

function root(value, relative, base = candidate) {
  return value ? pathToFileURL(value.replace(/[\\/]+$/, '') + '/') : new URL(relative, base);
}
function from(base, path) {
  return import(new URL(path, base));
}

const { createBossPilot, createCupPilot, cupSupplies } = await from(research, researchEntry + 'pilots.mjs');
const { rungFor } = await from(candidate, 'src/gameplay/bosses.js');

async function loadEngine(name) {
  const directory = { release, research, candidate }[name];
  const { createGame, readingReadyAt } = await from(directory, 'src/core/game.js');
  const { CONFIG } = await from(directory, 'src/config.js');
  return {
    name, CONFIG, readingReadyAt,
    create(options) {
      const game = createGame(options);
      if (!options.checkpoint) {
        game.primaryAction();
        if (name === 'research') game.research.attach(studyConfig);
      }
      return game;
    },
  };
}

function active(game) {
  const s = game.state;
  return s.boss ?? s.research?.boss ?? s.grind ?? s.manager;
}

function pilotView(game) {
  // R1's instrument reads the laboratory's host field. Give it the same
  // encounter on the candidate without writing anything to the actual state.
  return {
    ...game,
    get state() {
      const s = game.state;
      return s.boss ? Object.create(s, { research: { value: { boss: s.boss } } }) : s;
    },
  };
}

function runCampaign(engine, { seed, mode, game = engine.create({ seed, mode }), escape = null,
  strategy = 'counter', capture = null, through = 100, cupFloor = null } = {}) {
  const s = game.state;
  const cupPilot = createCupPilot(seed);
  const supply = { at: -9, now: 0 };
  const encounters = [], shortages = [], saves = {}, samples = {};
  let encounter, bossPilot, snapshot, escaped = false;
  let reached = 0;
  for (let frame = 0; frame < 60 * 60 * 180 && s.phase !== 'gameover'; frame++) {
    const phase = s.phase;
    if (s.round > through) break;
    if (phase === 'playing') {
      supply.now += DT;
      const choice = cupSupplies(s, supply);
      if (choice === 'milk' && game.pourMilk()) supply.at = supply.now;
      if (choice === 'sugar' && game.sugarBurst()) supply.at = supply.now;
      game.update(DT, cupPilot(s));
    } else if (phase === 'reading') {
      if (reached !== s.round) {
        reached = s.round;
        if (cupFloor && s.bossDue && !s.bossDue.debut) {
          s.bossDue.rung = rungFor({ wins: s.bossBook[s.bossDue.boss].wins, cup: s.round, mode, cupFloor });
        }
        if (capture === 'release' && ([3, 8, 19, 65].includes(reached) || (reached >= 35 && reached <= 44 && s.grindDue))) {
          saves[reached] = game.exportCheckpoint();
        }
        if (capture === 'encounters' && s.bossDue) {
          const { boss, rung } = s.bossDue;
          saves[`${boss}-r${rung}`] ??= game.exportCheckpoint();
        }
        if ([20, 40, 60, 80, 100].includes(reached)) {
          samples[reached] = { cash: s.teaCash, score: s.score, chapter: s.progress.chapter, lives: s.lives };
        }
      }
      if (s.readingTime < engine.readingReadyAt(s)) game.update(DT);
      else if (s.offer) game.chooseUpgrade(0);
      else game.primaryAction();
    } else if (phase === 'shortage') {
      if (!game.errandOpen()) game.update(DT);
      else {
        const cash = s.teaCash;
        const bought = cash >= engine.CONFIG.shortage.teaPrice;
        assert.equal(game.chooseErrand(bought ? 'buy' : 'skip'), true);
        const spent = cash - s.teaCash;
        assert.equal(spent, bought ? 20 : 0);
        shortages.push({ cup: s.round, bought, spent });
      }
    } else if (phase === 'day') {
      game.chooseDay('keep');
    } else if (phase === 'chocolate') {
      const c = s.chocolate;
      if (c.stage === 'intro') game.primaryAction();
      else if (c.stage === 'play') { c.left = 0; game.update(DT); }
      else { c.time = engine.CONFIG.chocolate.outroMin; game.primaryAction(); }
    } else if (isBoss(phase)) {
      const enc = active(game);
      const id = phase === 'boss' ? enc.id : phase;
      if (enc !== encounter) {
        encounter = enc;
        bossPilot = createBossPilot(pilotView(game), { strategy, seed: seed + s.round });
        const current = s.research?.current;
        snapshot = { id, cup: s.round, cash: s.teaCash,
          rung: current?.rung ?? enc.rung ?? enc.plus?.rung ?? (enc.milestone ? 1 : 2),
          debut: current?.debut ?? enc.debut ?? enc.milestone ?? false };
      }
      if (enc.stage === 'intro') game.primaryAction();
      else if (enc.stage === 'fight') {
        if (escape === id && !escaped) { enc.left = 0; escaped = true; }
        game.update(DT, bossPilot());
      } else {
        encounters.push({ ...snapshot, cash: s.teaCash - snapshot.cash, result: enc.result,
          perfect: !!enc.summary?.perfect, scalds: enc.scalds, seconds: round(enc.clock) });
        const endCash = s.teaCash;
        game.update(DT);
        assert.equal(s.teaCash, endCash, 'outro must settle once');
        enc.time = Math.max(enc.time, engine.CONFIG.grind.outroMin);
        game.primaryAction();
        assert.equal(s.teaCash, endCash, 'leaving an encounter must preserve its settled reward');
      }
    } else {
      throw new Error('Unexpected campaign phase ' + phase);
    }
    game.drainEvents();
  }
  assert.ok(s.phase === 'gameover' || (reached === through && s.round > through), 'campaign did not reach its end');
  return {
    seed, mode, reached, gameOver: s.phase === 'gameover', strategy, chapter: s.progress.chapter,
    endCash: s.teaCash, earned: s.teaCash + shortages.reduce((sum, shortage) => sum + shortage.spent, 0),
    score: s.score, encounters, shortages, samples, ...(capture ? { saves } : {}),
  };
}

function launch(engine, { boss, rung, mode, seed }) {
  const game = engine.create({ seed, mode });
  const s = game.state;
  const chapter = boss === 'grind' && rung === 1 ? 1 : boss === 'manager' && rung === 1 ? 2 : 3;
  Object.assign(s, {
    phase: 'reading', round: 24, readingTime: 10, offer: null, nextFortune: 'star',
    havocDue: false, shortageDue: false, progress: { chapter, starts: [1, 6, 11].slice(0, chapter) },
    grindAfter: boss === 'grind' && rung === 1 ? 24 : null, lastGrind: chapter > 1 ? 5 : 0,
    managerAfter: boss === 'manager' && rung === 1 ? 24 : null, lastManager: chapter > 2 ? 10 : 0,
  });
  if (engine.name === 'research') {
    game.research.attach(studyConfig);
    game.research.launch({ boss, rung });
  } else {
    s.grindDue = boss === 'grind';
    s.managerDue = boss === 'manager';
    if (engine.name === 'candidate') s.bossDue = { boss, rung, debut: rung === 1 };
    game.primaryAction();
  }
  game.primaryAction();
  assert.equal(active(game)?.stage, 'fight');
  game.drainEvents();
  return game;
}

function traceEncounter(engine, options) {
  const game = launch(engine, options);
  const s = game.state, enc = active(game);
  const pilot = createBossPilot(pilotView(game), { seed: options.seed + 24, strategy: options.strategy });
  const events = [];
  const frames = [];
  const seconds = [];
  for (let f = 0; f < 60 * 60 && enc.stage === 'fight'; f++) {
    const input = pilot();
    const start = performance.now();
    game.update(DT, input);
    seconds.push(performance.now() - start);
    const newEvents = game.drainEvents();
    events.push(...newEvents);
    frames.push([
      enc.stage, enc.health, enc.scalds, enc.result, s.angle, s.score, s.teaCash, s.lives, s.milkLeft, s.sugarLeft,
      s.goldenSpoon, enc.tally ?? enc.plus?.tally ?? null,
    ]);
  }
  assert.equal(enc.stage, 'outro');
  // R1 and production expose a few scorekeeping/presentation event fields
  // under different shapes. Compare gameplay frame state and ordered event types.
  return {
    ...options, result: enc.result, cash: enc.summary?.cash ?? s.teaCash, health: enc.health, scalds: enc.scalds,
    counters: (enc.tally ?? enc.plus?.tally ?? null),
    frames: frames.length, frameHash: digest(frames), eventHash: digest(events.map(({ type }) => type)),
    sampleEvents: Object.fromEntries([...new Set(events.map(({ type }) => type))].sort()
      .map((type) => [type, events.filter((event) => event.type === type).length])),
    timing: timing(seconds),
  };
}

function timing(times) {
  times.sort((a, b) => a - b);
  return { frames: times.length, medianMs: round(times[Math.floor(times.length / 2)]),
    p95Ms: round(times[Math.floor(times.length * 0.95)]) };
}

async function ordinaryTrace(engine) {
  const { tabletop } = await from(engine.name === 'candidate' ? candidate : release, 'src/gameplay/tabletop.js');
  const cases = [];
  for (const mode of modes) {
    for (const seed of [1001, 2025, 4242]) {
      const game = engine.create({ seed, mode });
      const s = game.state, time = { at: -9, now: 0 };
      const pilot = createCupPilot(seed);
      const history = [], events = [], times = [];
      for (let f = 0; f < 60 * 120 && s.round <= 4; f++) {
        if (s.phase === 'playing') {
          time.now += DT;
          const choice = cupSupplies(s, time);
          if (choice === 'milk' && game.pourMilk()) time.at = time.now;
          if (choice === 'sugar' && game.sugarBurst()) time.at = time.now;
          const input = pilot(s);
          const start = performance.now();
          game.update(DT, input);
          times.push(performance.now() - start);
        } else if (s.phase === 'reading') {
          if (s.readingTime < engine.readingReadyAt(s)) game.update(DT);
          else if (s.offer) game.chooseUpgrade(0);
          else game.primaryAction();
        } else if (s.phase === 'chocolate') {
          if (s.chocolate.stage === 'intro') game.primaryAction();
          else if (s.chocolate.stage === 'play') { s.chocolate.left = 0; game.update(DT); }
          else { s.chocolate.time = 5; game.primaryAction(); }
        } else throw new Error('Unexpected early cup phase ' + s.phase);

        for (const event of game.drainEvents()) if (event.type !== 'checkpoint') events.push(event);
        if (f % 10 === 0) history.push([
          s.round, s.score, s.lives, s.teaCash, s.angle, s.enemies, s.shots, s.fortune,
          s.nextFortune, s.spoon, tabletop(s), game.exportRandom().normal, game.exportRandom().tea,
        ].map((item) => digest(item)));
      }
      assert.equal(s.round, 5);
      cases.push({ seed, mode, frameHash: digest(history), eventHash: digest(events),
        eventTypes: [...new Set(events.map(({ type }) => type))].sort(), timing: timing(times) });
    }
  }
  return cases;
}

function campaignSummary(runs) {
  const encounters = runs.flatMap((run) => run.encounters);
  const cups = runs.reduce((sum, r) => sum + r.reached, 0);
  const ranges = runs.flatMap((run) => run.encounters.slice(1).map((e, i) => e.cup - run.encounters[i].cup));
  const count = (xs, f) => xs.filter(f).length;
  const perBoss = Object.fromEntries(bosses.map((id) => {
    const matched = encounters.filter((e) => e.id === id);
    return [id, {
      count: matched.length, wins: count(matched, (e) => e.result === 'victory'),
      debutCups: runs.map((r) => r.encounters.find((e) => e.id === id)?.cup ?? null),
      rungs: Object.fromEntries(rungs.map((n) => [n, count(matched, (e) => e.rung === n)])),
    }];
  }));
  return {
    runs: runs.length, cups, gameOvers: count(runs, (r) => r.gameOver),
    per10: round(encounters.length / cups * 10), encounterCount: encounters.length,
    wins: count(encounters, (e) => e.result === 'victory'), perfect: count(encounters, (e) => e.perfect),
    repeats: runs.reduce((total, run) => total + count(run.encounters.slice(1), (e, i) => e.id === run.encounters[i].id), 0),
    gaps: { max: Math.max(...ranges), mean: mean(ranges) }, perBoss,
    steepiniFirstRematches: runs.map((run) => {
      const [, first] = run.encounters.filter((e) => e.id === 'magician');
      return first ? { seed: run.seed, cup: first.cup, rung: first.rung } : null;
    }),
    meanBossCash: mean(runs.map((r) => r.encounters.reduce((sum, e) => sum + e.cash, 0))),
    meanEarned: mean(runs.map((r) => r.earned)), meanEndCash: mean(runs.map((r) => r.endCash)),
    shortagesBought: count(runs.flatMap((r) => r.shortages), (x) => x.bought),
    shortagesOffered: runs.flatMap((r) => r.shortages).length,
  };
}

function strip(result) {
  return Object.fromEntries(Object.entries(result).filter(([key]) => key !== 'timing'));
}

async function inspectEngine(name) {
  const engine = await loadEngine(name);
  const runs = modes.flatMap((mode) => seeds.map((seed) => runCampaign(engine, {
    seed, mode, capture: name === 'release' && seed === seeds[0] ? 'release' : null,
  })));
  const traces = [];
  for (const mode of modes) {
    for (const boss of name === 'release' ? bosses.slice(0, 2) : bosses) {
      for (const rung of name === 'release' ? [1, 2] : rungs) {
        for (const strategy of ['hold', 'supplies']) traces.push(traceEncounter(engine, { boss, rung, strategy, mode, seed: 31337 }));
      }
    }
  }
  return { name, runs, traces, ordinary: name === 'research' ? [] : await ordinaryTrace(engine) };
}

function bundle(directory) {
  const assets = new URL('assets/', directory);
  const files = readdirSync(assets).filter((name) => /\.(css|js)$/.test(name));
  const forbidden = ['research/boss-r1', 'compare.html', 'attachResearch', 'rewardModel', 'CAMPAIGN_PRESETS', 'ladder-probe'];
  return files.map((file) => {
    const data = readFileSync(new URL(file, assets));
    return { file, bytes: data.length, gzip: gzipSync(data).length, leaks: forbidden.filter((name) => data.includes(name)) };
  });
}

async function main() {
  const releaseData = await inspectEngine('release');
  const researchData = await inspectEngine('research');
  const production = await inspectEngine('candidate');
  assert.equal(production.traces.length, researchData.traces.length);
  const equivalence = production.traces.map(({ timing, ...actual }, i) => {
    const expected = strip(researchData.traces[i]);
    const differences = Object.keys(actual).filter((key) => digest(actual[key]) !== digest(expected[key]));
    return { boss: actual.boss, rung: actual.rung, mode: actual.mode, strategy: actual.strategy, differences,
      ...(differences.length ? { expected, actual } : {}), productionTiming: timing, researchTiming: researchData.traces[i].timing };
  });
  const ordinary = production.ordinary.map(({ timing, ...actual }, i) => ({
    ...actual, equal: digest(actual) === digest(strip(releaseData.ordinary[i])),
    candidate: timing, released: releaseData.ordinary[i].timing,
  }));
  const engine = await loadEngine('candidate');
  const escapes = ['kettle', 'magician'].map((escape) => {
    const opts = { seed: 1001, mode: 'arcade', escape, through: 80, strategy: 'supplies' };
    const results = runCampaign(engine, opts).encounters.filter((e) => e.id === escape);
    const firstVictory = results.findIndex((e) => e.result === 'victory');
    assert.ok(firstVictory >= 1);
    assert.ok(results.slice(0, firstVictory + 1).every((e) => e.rung === 1 && e.debut));
    assert.equal(results[firstVictory].cash, 15);
    return { boss: escape, results };
  });
  const { migrateCheckpoint, validateCheckpoint } = await from(candidate, 'src/core/checkpoint.js');
  const legacy = releaseData.runs.flatMap((run) => Object.entries(run.saves ?? {}).map(([cup, checkpoint]) => {
    assert.ok(checkpoint);
    const migrated = migrateCheckpoint(checkpoint);
    assert.ok(validateCheckpoint(migrated));
    const { bossBook, bossDue, boss, ...kept } = migrated.state;
    const { bosses: stream, ...streams } = migrated.random;
    assert.deepEqual(kept, checkpoint.state);
    assert.deepEqual(streams, checkpoint.random);
    assert.deepEqual(migrateCheckpoint(checkpoint), migrated);
    assert.deepEqual(engine.create({ checkpoint: migrated }).exportCheckpoint(), migrated);
    return { cup, mode: checkpoint.state.mode, bossBook, bossDue, boss, stream };
  }));
  const late = releaseData.runs[0].saves[65];
  const resumed = runCampaign(engine, { seed: 1001, mode: 'arcade', game: engine.create({ checkpoint: late }), through: 95 });
  const deterministic = production.traces.map((trace) => {
    const { boss, rung, strategy, mode, seed } = trace;
    return digest(strip(traceEncounter(engine, { boss, rung, strategy, mode, seed }))) === digest(strip(trace));
  });
  // Pass only scenario inputs into a fresh trace, so timing and results from
  // the first execution do not become part of the second execution's inputs.
  const candidate35 = { name: 'candidate35', runs: modes.flatMap((mode) => seeds.map((seed) =>
    runCampaign(engine, { mode, seed, cupFloor: [[60, 4], [35, 3], [0, 2]] }))) };
  const campaigns = Object.fromEntries([releaseData, researchData, production, candidate35].map(({ name, runs }) => [
    name, Object.fromEntries(modes.map((mode) => [mode, campaignSummary(runs.filter((run) => run.mode === mode))])),
  ]));
  const baselineDist = root(process.env.BOSS_R2_RELEASE_DIST, 'dist/', release);
  const candidateDist = root(process.env.BOSS_R2_CANDIDATE_DIST, 'dist/');
  const builds = { release: bundle(baselineDist), candidate: bundle(candidateDist) };
  assert.ok(builds.candidate.every((asset) => !asset.leaks.length));
  const sameFloorCampaigns = candidate35.runs.map((run, i) => digest(run) === digest(researchData.runs[i]));

  // Extend the original six Arcade seeds with 24 consecutive seed values.
  const extendedSeeds = Array.from({ length: 24 }, (_, i) => 1007 + i);
  const floorSensitivity = Object.fromEntries([
    ['35/60', { cupFloor: [[60, 4], [35, 3], [0, 2]], existing: candidate35.runs }],
    ['45/70', { cupFloor: null, existing: production.runs }],
  ].map(([floors, { cupFloor, existing }]) => {
    const runs = [...existing.filter(({ mode }) => mode === 'arcade'),
      ...extendedSeeds.map((seed) => runCampaign(engine, { mode: 'arcade', seed, cupFloor }))];
    return [floors, campaignSummary(runs)];
  }));
  return {
    thresholds: { research: [35, 60], candidate: [45, 70] },
    campaigns, sameFloorCampaigns, floorSensitivity, equivalence, ordinary, legacy, resumed, escapes, deterministic, builds,
    runs: [releaseData, researchData, production, candidate35].map(({ name, runs }) => ({ name, runs })),
    nodeCost: [releaseData, researchData, production].map(({ name, traces }) => ({
      name, cases: traces.map(({ boss, rung, mode, strategy, timing }) => ({ boss, rung, mode, strategy, ...timing })),
    })),
  };
}

async function acceptanceSaves() {
  const engine = await loadEngine('candidate');
  const { validateCheckpoint } = await from(candidate, 'src/core/checkpoint.js');
  return Object.fromEntries(modes.map((mode) => {
    const saves = {};
    for (const seed of seeds) {
      const captured = runCampaign(engine, { seed, mode, capture: 'encounters' }).saves;
      for (const [name, saved] of Object.entries(captured)) {
        assert.ok(validateCheckpoint(saved));
        saves[name] ??= saved;
      }
    }
    return [mode, saves];
  }));
}

if (process.argv.includes('--release-only')) {
  process.stdout.write(JSON.stringify(await inspectEngine('release'), null, 2) + '\n');
} else if (process.argv.includes('--with-research-pilots')) {
  if (process.argv.includes('--acceptance-saves')) {
    process.stdout.write(JSON.stringify(await acceptanceSaves(), null, 2) + '\n');
  } else {
    const result = await main();
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (result.equivalence.some(({ differences }) => differences.length)
      || result.ordinary.some(({ equal }) => !equal)
      || result.deterministic.some((equal) => !equal)
      || result.sameFloorCampaigns.some((equal) => !equal)) process.exitCode = 1;
  }
} else {
  // All three engines must use the same pilot module. Its Manager aiming
  // logic imports the R1 overlay, which adds envelopes and branch offices.
  const child = spawnSync(process.execPath, [
    '--import', './' + researchEntry + 'loader.mjs',
    fileURLToPath(import.meta.url), '--with-research-pilots', ...process.argv.slice(2),
  ], { cwd: research, stdio: 'inherit' });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
}
