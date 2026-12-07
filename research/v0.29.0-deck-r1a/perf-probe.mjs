// DECK-R1A presentation cost probe.
//
// For each treatment, in real time with a pad as the input source: a dense cup
// (30 leaves kept topped up, Steam held, spoon sweeping) and a live Maestro
// Kettleby fight. Every requestAnimationFrame callback is timed in the page;
// callbacks sharing a frame timestamp are summed, so a frame's figure is all
// of the page's frame JavaScript (simulation, canvas commands, HUD, layout).
// Frame intervals show whether the page kept the display rate.
//
// Headless Chromium rasterises the canvas in software here, so absolute
// numbers are a pessimistic desktop proxy, not Steam Deck figures. The
// comparison between treatments on the same machine is the result.
//
// node perf-probe.mjs --base http://127.0.0.1:4410/Steeped-in-Trouble/ --out <file.json>
//   [--engines chromium,firefox] [--views deck,fhd] [--reps 3] [--seconds 5]

/* global document, performance, requestAnimationFrame, setInterval, window */
import console from 'node:console';
import process from 'node:process';
import { chromium, firefox } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const BASE = args.base ?? 'http://127.0.0.1:4410/Steeped-in-Trouble/';
const OUT = resolve(args.out ?? 'tmp/deck-r1a-evidence/perf-probe.json');
const ENGINES = (args.engines ?? 'chromium').split(',');
const VIEWS = { deck: { width: 1280, height: 800 }, fhd: { width: 1920, height: 1080 } };
const VIEW_NAMES = (args.views ?? 'deck,fhd').split(',');
const REPS = Number(args.reps ?? 3);
const SECONDS = Number(args.seconds ?? 5);
const LAYOUTS = ['a', 'b', 'c'];
const SCENES = ['dense', 'boss'];

function installInstruments() {
  const raf = window.requestAnimationFrame.bind(window);
  const frames = new Map();
  window.__perf = { frames, on: false };
  window.requestAnimationFrame = (callback) => raf((t) => {
    const start = performance.now();
    try { callback(t); } finally {
      if (window.__perf.on) frames.set(t, (frames.get(t) ?? 0) + performance.now() - start);
    }
  });
  const pad = { index: 0, id: 'R1A perf pad', connected: true, mapping: 'standard',
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.defineProperty(window.navigator, 'getGamepads', { value: () => [pad] });
  window.__perfPad = (axes, buttons) => {
    pad.axes = [...axes, 0, 0].slice(0, 4);
    pad.buttons = pad.buttons.map((_, i) => { const v = buttons[i] ?? 0; return { value: v, pressed: v >= 0.5 }; });
  };
}

const wait = (page, ms) => page.waitForTimeout(ms);

async function scene(page, name) {
  // A pad edge, then neutral: the controller becomes the input source and arms.
  await page.evaluate(() => window.__perfPad([0, 0], { 12: 1 }));
  await wait(page, 120);
  await page.evaluate(() => window.__perfPad([0, 0], {}));
  await wait(page, 120);
  await page.evaluate((name) => {
    const g = window.__TEACUP__.game;
    if (g.state.phase === 'ready') g.confirm();
    const leaf = (angle, radius) => ({ kind: 'leaf', angle, radius, speed: 0, wiggle: 0, size: 10, alpha: 1 });
    if (name === 'dense') {
      g.state.round = 14;
      g.state.spawnTimer = 1e6;
      let n = 0;
      setInterval(() => {
        const s = g.state;
        if (s.phase !== 'playing') return;
        s.spawnTimer = 1e6;
        s.kills = Math.min(s.kills, 2); // the cup never finishes during the window
        while (s.enemies.length < 30) { n++; s.enemies.push(leaf((n * 2.399) % (Math.PI * 2), 70 + ((n * 37) % 190))); }
      }, 100);
    } else {
      const s = g.state;
      Object.assign(s, { spawnTimer: 1e6, kills: s.target - 1, current: null });
      s.enemies = [leaf(s.angle, 190)];
      s.shots = [{ angle: s.angle, radius: 190, speed: 0, sugar: false, veer: 0, golden: false }];
      g.update(1 / 120);
      Object.assign(s, { round: 20, heat: 19, readingTime: 20, offer: null, shortageDue: false, havocDue: false,
        grindDue: false, managerDue: false, bossDue: { boss: 'kettle', rung: 2, debut: false }, progress: { chapter: 3, starts: [1, 6, 11] } });
      g.confirm(); // reading -> boss intro
      g.confirm(); // skip the entrance
    }
  }, name);
  // Steer back and forth with Steam held for the whole window.
  await page.evaluate(() => {
    let t = 0;
    setInterval(() => { t++; window.__perfPad([Math.floor(t / 12) % 2 ? 1 : -1, 0], { 7: 1 }); }, 100);
  });
  await wait(page, name === 'boss' ? 4500 : 1000); // the entrance runs about four seconds
  const phase = await page.evaluate(() => { const s = window.__TEACUP__.game.state; return s.boss ? `${s.phase}:${s.boss.stage}` : s.phase; });
  await page.evaluate(() => { window.__perf.frames.clear(); window.__perf.on = true; });
  await wait(page, SECONDS * 1000);
  return page.evaluate((phase) => {
    window.__perf.on = false;
    const times = [...window.__perf.frames.keys()].sort((a, b) => a - b);
    const js = times.map((t) => window.__perf.frames.get(t)).sort((a, b) => a - b);
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    const q = (list, p) => list.length ? list[Math.min(list.length - 1, Math.floor(p * list.length))] : null;
    const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
    const r = (n) => n == null ? null : Math.round(n * 100) / 100;
    const canvas = document.getElementById('game');
    return {
      phaseAtStart: phase, phaseAtEnd: (() => { const s = window.__TEACUP__.game.state; return s.boss ? `${s.phase}:${s.boss.stage}` : s.phase; })(), layout: document.body.dataset.layout,
      corners: document.body.dataset.corners ?? 'off',
      backing: { w: canvas.width, h: canvas.height, px: canvas.width * canvas.height },
      css: { w: Math.round(canvas.getBoundingClientRect().width), h: Math.round(canvas.getBoundingClientRect().height) },
      frames: times.length, fps: r(times.length / ((times.at(-1) - times[0]) / 1000)),
      jsMean: r(mean(js)), jsP50: r(q(js, 0.5)), jsP95: r(q(js, 0.95)), jsMax: r(js.at(-1)),
      gapMean: r(mean(gaps)), gapP95: r(q(gaps, 0.95)), longFrames: gaps.filter((g) => g > 25).length,
    };
  }, phase);
}

const rows = [];
for (const engineName of ENGINES) {
  const browser = await { chromium, firefox }[engineName].launch();
  try {
    for (const view of VIEW_NAMES) {
      for (const name of SCENES) {
        for (let rep = 0; rep < REPS; rep++) {
          // Interleave the treatments in each repetition so drift affects them alike.
          for (const layout of rep % 2 ? [...LAYOUTS].reverse() : LAYOUTS) {
            const context = await browser.newContext({ viewport: VIEWS[view], deviceScaleFactor: 1 });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            try {
              await page.addInitScript(installInstruments);
              await page.goto(`${BASE}?debug&noOverlay&seed=1001&tea=house&mode=arcade&touch=classic&autosteam=off&analytics=off&ambientSeed=7&layout=${layout}`);
              await page.waitForFunction(() => window.__TEACUP__?.game);
              await page.evaluate(() => new Promise(requestAnimationFrame));
              rows.push({ engine: engineName, version: browser.version(), view, scene: name, rep, errors, ...(await scene(page, name)) });
              process.stdout.write('.');
            } catch (error) {
              rows.push({ engine: engineName, view, scene: name, rep, layout, error: error.message.split('\n')[0], errors });
              process.stdout.write('x');
            } finally { await context.close(); }
          }
        }
      }
    }
  } finally { await browser.close(); }
}

// Medians of the per-run figures, per engine, view, scene and treatment.
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const summary = [];
for (const engine of ENGINES) for (const view of VIEW_NAMES) for (const name of SCENES) for (const layout of LAYOUTS) {
  const runs = rows.filter((r) => r.engine === engine && r.view === view && r.scene === name && r.layout === layout && !r.error);
  if (!runs.length) continue;
  summary.push({ engine, view, scene: name, layout, runs: runs.length, corners: runs[0].corners, backingPx: runs[0].backing.px,
    fps: median(runs.map((r) => r.fps)), jsMean: median(runs.map((r) => r.jsMean)), jsP95: median(runs.map((r) => r.jsP95)),
    gapP95: median(runs.map((r) => r.gapP95)), longFrames: median(runs.map((r) => r.longFrames)),
    phases: [...new Set(runs.map((r) => `${r.phaseAtStart}->${r.phaseAtEnd}`))].join(' ') });
}
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ base: BASE, seconds: SECONDS, reps: REPS, summary, rows }, null, 2));
console.log();
console.table(summary);
