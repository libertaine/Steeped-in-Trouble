// DECK-R1A determinism and input-accuracy probe.
//
// 1. Determinism. The same seeded game is played through the real input
//    layers (keyboard events, or a standard pad read by the Gamepad API) on
//    Playwright's fake clock, so every run sees the same 16 ms frames. Each
//    presentation treatment and viewport must end with the same game state and
//    the same event stream as treatment A at 1280x800 with the same input.
// 2. Input accuracy. In the play scene every sampled point of the cup disc must
//    hit the canvas (gestures are read there), and every visible on-screen
//    control and header button must receive a tap at its centre.
//
// node input-probe.mjs --base http://127.0.0.1:4410/Steeped-in-Trouble/ --out <file.json>
//   [--engines chromium,firefox] [--segments 300]

/* global document, getComputedStyle, innerHeight, innerWidth, navigator, window */
import console from 'node:console';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { chromium, firefox, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const BASE = args.base ?? 'http://127.0.0.1:4410/Steeped-in-Trouble/';
const OUT = resolve(args.out ?? 'tmp/deck-r1a-evidence/input-probe.json');
const ENGINES = (args.engines ?? 'chromium,firefox').split(',');
const SEGMENTS = Number(args.segments ?? 300); // 10 frames each: 300 segments = 48 s of game time
const LAYOUTS = ['a', 'b', 'c'];
const DESKTOP = {
  deck: { width: 1280, height: 800 }, hd: { width: 1280, height: 720 }, xga: { width: 1024, height: 768 },
  wxga: { width: 1440, height: 900 }, fhd: { width: 1920, height: 1080 },
};
const TOUCH = { phone: devices['Pixel 7'], 'phone-land': devices['Pixel 7 landscape'] };
const FIREFOX_VIEWS = new Set(['deck', 'fhd']);
const GEOMETRY = { H: 790, CX: 451, CY: 400, RIM: 273, CAMERA: 1.16 };
const query = (layout) => `?debug&noOverlay&seed=1001&tea=house&mode=arcade&touch=classic&autosteam=off&analytics=off&ambientSeed=7&layout=${layout}`;
const sha = (value) => createHash('sha256').update(value).digest('hex').slice(0, 16);

/** A standard pad whose state the probe sets directly between clock steps. */
function installPad({ present }) {
  const pad = { index: 0, id: 'R1A probe pad', connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [present ? pad : null] });
  window.__probePad = (state) => {
    pad.axes = [state.x ?? 0, 0, 0, 0];
    pad.buttons = pad.buttons.map((_, i) => { const v = state.buttons?.[i] ?? 0; return { value: v, pressed: v >= 0.5 }; });
  };
}

/**
 * Record every event the main loop hands to the effects, with the simulation
 * step it arrived on. (The debug game is a session Proxy whose methods
 * delegate at call time, so drainEvents cannot be wrapped in place; update
 * is returned raw, and effects.handle sees every game event.)
 */
function teeEvents() {
  const { game, effects } = window.__TEACUP__;
  window.__probeEvents = [];
  let step = 0;
  const update = game.update;
  game.update = (...a) => { step++; return update(...a); };
  const handle = effects.handle.bind(effects);
  effects.handle = (event) => { window.__probeEvents.push(`${step}:${event.type}`); return handle(event); };
}

/**
 * The input schedule: identical intent for keyboard and pad. Every fifth
 * segment releases everything, as a player does between bursts: after a
 * menu action or a reset the controller waits for a neutral pad, and held
 * keys go stale, so input only resumes after a release.
 */
function plan(i, aim) {
  const k = i % 10;
  const rest = k === 4 || k === 9;
  const menu = i % 20 === 5 || i % 20 === 15; // confirm / first choice, from neutral
  return {
    rest, menu,
    // Steer toward the outermost leaf (read from the state at the segment
    // boundary, so it is the same decision in every run), else sweep.
    right: aim ? aim > 0 : Math.floor(i / 9) % 2 === 1,
    still: aim === 0,
    fire: !rest && !menu && i % 15 < 12,
    milk: i % 40 === 12,
    sugar: i % 50 === 22,
    confirm: i % 20 === 5,
    choice: i % 20 === 15,
  };
}

async function snapshot(page) {
  return page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    return { state: JSON.stringify(s), events: window.__probeEvents.join(','),
      summary: { phase: s.phase, round: s.round, score: s.score, kills: s.kills, lives: s.lives } };
  });
}

async function playScripted(page, input) {
  const checkpoints = [];
  // Start the first cup with the input under test: A on Brew, or Enter.
  if (input === 'pad') {
    await page.evaluate(() => window.__probePad({}));
    await page.clock.runFor(48); // a neutral poll arms the pad
    await page.evaluate(() => window.__probePad({ buttons: { 0: 1 } }));
    await page.clock.runFor(48);
    await page.evaluate(() => window.__probePad({}));
  } else await page.keyboard.press('Enter');
  await page.clock.runFor(96);
  const started = await page.evaluate(() => window.__TEACUP__.game.state.phase);
  if (started !== 'playing') throw new Error(`first cup did not start from ${input}: ${started}`);
  let held = { left: false, right: false, fire: false };
  for (let i = 0; i < SEGMENTS; i++) {
    const aim = await page.evaluate(() => {
      const s = window.__TEACUP__.game.state;
      if (s.phase !== 'playing' || !s.enemies.length) return null;
      const TAU = Math.PI * 2, step = TAU / 16;
      const lane = (a) => -Math.PI / 2 + Math.round((((a % TAU) + TAU) % TAU + Math.PI / 2) / step) * step;
      const target = s.enemies.reduce((best, e) => (!best || e.radius > best.radius ? e : best), null);
      const d = Math.atan2(Math.sin(lane(target.angle) - s.angle), Math.cos(lane(target.angle) - s.angle));
      return Math.abs(d) < 0.04 ? 0 : Math.sign(d);
    });
    const p = plan(i, aim);
    if (input === 'keyboard') {
      const steer = !p.rest && !p.menu && !p.still;
      const want = { left: steer && !p.right, right: steer && p.right, fire: p.fire };
      for (const [name, code] of [['left', 'ArrowLeft'], ['right', 'ArrowRight'], ['fire', 'Space']]) {
        if (want[name] && !held[name]) await page.keyboard.down(code);
        if (!want[name] && held[name]) await page.keyboard.up(code);
      }
      held = want;
      if (p.milk) await page.keyboard.press('KeyQ');
      if (p.sugar) await page.keyboard.press('KeyE');
      if (p.choice) await page.keyboard.press('Digit1');
      if (p.confirm) await page.keyboard.press('Enter');
    } else {
      const buttons = {};
      if (p.fire) buttons[7] = 1;
      if (p.milk) buttons[6] = 1;
      if (p.sugar) buttons[2] = 1;
      if (p.confirm || p.choice) buttons[0] = 1;
      await page.evaluate((state) => window.__probePad(state), { x: p.rest || p.menu || p.still ? 0 : p.right ? 1 : -1, buttons });
    }
    await page.clock.runFor(160);
    if (i % 50 === 49) {
      const snap = await snapshot(page);
      checkpoints.push({ segment: i + 1, state: sha(snap.state), events: sha(snap.events), ...snap.summary });
    }
  }
  const final = await snapshot(page);
  return { started, checkpoints, state: sha(final.state), events: sha(final.events), eventCount: final.events.split(',').length, ...final.summary };
}

/** In the play scene: does every sampled cup point reach the canvas, and every visible control its own tap? */
function hitTest(G) {
  const canvas = document.getElementById('game');
  const box = canvas.getBoundingClientRect();
  const k = box.height / G.H;
  const cx = box.x + G.CX * k;
  const cy = box.y + G.CY * k;
  const rim = G.RIM * G.CAMERA * k;
  let samples = 0;
  const misses = [];
  for (const fraction of [0, 0.35, 0.7, 0.98]) {
    for (let deg = 0; deg < 360; deg += fraction ? 10 : 360) {
      const a = (deg * Math.PI) / 180;
      const x = cx + Math.cos(a) * rim * fraction;
      const y = cy + Math.sin(a) * rim * fraction;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      samples++;
      const hit = document.elementFromPoint(x, y);
      if (hit !== canvas && !hit?.closest('#touchRing')) {
        misses.push({ deg, fraction, hit: hit ? `${hit.tagName.toLowerCase()}${hit.id ? `#${hit.id}` : ''}.${[...hit.classList].join('.')}` : null });
      }
    }
  }
  const controls = [];
  const targets = [...document.querySelectorAll('.controls-mobile:not([inert]) button, header button, #actionDock button, #mainBtn')];
  for (const el of new Set(targets)) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!r.width || !r.height || style.visibility === 'hidden' || style.display === 'none' || el.closest('[hidden]')) continue;
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const hit = document.elementFromPoint(x, y);
    controls.push({ id: el.id || el.className || el.textContent.trim().slice(0, 20), ok: !!hit && (hit === el || el.contains(hit)),
      hit: hit && hit !== el && !el.contains(hit) ? `${hit.tagName.toLowerCase()}#${hit.id}` : undefined });
  }
  return { layout: document.body.dataset.layout, corners: document.body.dataset.corners ?? 'off', samples, misses, controls,
    controlFailures: controls.filter((c) => !c.ok) };
}

async function open(browser, options, layout, pad) {
  const context = await browser.newContext({ ...options, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(installPad, { present: pad });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.goto(`${BASE}${query(layout)}`);
  await page.waitForFunction(() => window.__TEACUP__?.game);
  await page.evaluate(teeEvents);
  return { context, page, errors };
}

const determinism = [];
const hits = [];
for (const engineName of ENGINES) {
  const browser = await { chromium, firefox }[engineName].launch();
  try {
    for (const [view, size] of Object.entries(DESKTOP)) {
      if (engineName === 'firefox' && !FIREFOX_VIEWS.has(view)) continue;
      for (const layout of LAYOUTS) {
        for (const input of ['keyboard', 'pad']) {
          const { context, page, errors } = await open(browser, { viewport: size }, layout, input === 'pad');
          try {
            const result = await playScripted(page, input);
            const corners = await page.evaluate(() => document.body.dataset.corners ?? 'off');
            determinism.push({ engine: engineName, view, layout, input, corners, errors, ...result });
            process.stdout.write('.');
          } catch (error) {
            determinism.push({ engine: engineName, view, layout, input, error: error.message.split('\n')[0], errors });
            process.stdout.write('x');
          } finally { await context.close(); }
        }
      }
    }
    const hitViews = [
      ...Object.entries(DESKTOP).map(([view, size]) => [view, { viewport: size }, true]),
      ...Object.entries(TOUCH).map(([view, d]) => [view, { viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, userAgent: d.userAgent }, false]),
    ];
    for (const [view, options, pad] of hitViews) {
      if (engineName === 'firefox' && !FIREFOX_VIEWS.has(view)) continue;
      for (const layout of LAYOUTS) {
        const { context, page, errors } = await open(browser, options, layout, pad);
        try {
          if (pad) {
            await page.evaluate(() => window.__probePad({ buttons: { 12: 1 } }));
            await page.clock.runFor(48);
            await page.evaluate(() => window.__probePad({}));
          }
          await page.evaluate(() => { const g = window.__TEACUP__.game; if (g.state.phase === 'ready') g.confirm(); });
          await page.clock.runFor(320);
          const result = await page.evaluate(hitTest, GEOMETRY);
          hits.push({ engine: engineName, view, input: pad ? 'pad' : 'touch', errors, phase: await page.evaluate(() => window.__TEACUP__.game.state.phase), ...result });
          process.stdout.write('+');
        } catch (error) {
          hits.push({ engine: engineName, view, layout, error: error.message.split('\n')[0], errors });
          process.stdout.write('x');
        } finally { await context.close(); }
      }
    }
  } finally { await browser.close(); }
}

// Verdicts: every run must match treatment A at 1280x800 for its engine and input.
const reference = (row) => determinism.find((r) => r.engine === row.engine && r.input === row.input && r.view === 'deck' && r.layout === 'a');
for (const row of determinism) {
  const ref = reference(row);
  row.matchesReference = !!ref && !row.error && row.state === ref.state && row.events === ref.events;
}
const summary = {
  determinismRuns: determinism.length,
  determinismMismatches: determinism.filter((r) => !r.matchesReference).map(({ engine, view, layout, input, state, events, error }) => ({ engine, view, layout, input, state, events, error })),
  hitRuns: hits.length,
  cupMisses: hits.filter((h) => h.misses?.length).map(({ engine, view, layout, misses }) => ({ engine, view, layout, misses: misses.length, first: misses[0] })),
  controlFailures: hits.filter((h) => h.controlFailures?.length).map(({ engine, view, layout, controlFailures }) => ({ engine, view, layout, controlFailures })),
  pageErrors: [...determinism, ...hits].filter((r) => r.errors?.length || r.error).length,
};
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ base: BASE, segments: SEGMENTS, framesPerSegment: 10, summary, determinism, hits }, null, 2));
console.log('\n', JSON.stringify(summary, null, 2));
