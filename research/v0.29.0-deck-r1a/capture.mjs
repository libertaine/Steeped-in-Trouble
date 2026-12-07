// DECK-R1A presentation capture and measurement.
//
// Drives the production build through comparable, frozen game states for each
// presentation treatment and viewport, saves a screenshot and measures the
// rendered cup, HUD geometry, text sizes and obstruction of the play area.
//
// node capture.mjs --base http://127.0.0.1:4410/Steeped-in-Trouble/ --out <dir>
//   [--layouts a,b,c] [--engines chromium,firefox] [--views deck,hd,wxga,fhd,phone,phone-land]
//   [--scenarios ordinary,dense,...] [--input pad|keyboard]
//
// --input keyboard leaves the pad disconnected on desktop views, so the page
// keeps its keyboard prompts (output under <engine>/<view>-keyboard/).
//
// Simulation note: after setup each page replaces game.update with a no-op so
// the state is frozen; setup steps the real simulation by hand (1/60 s frames).
// Nothing here changes gameplay sources.

/* global document, getComputedStyle, innerHeight, innerWidth, navigator, NodeFilter, requestAnimationFrame, window */
import console from 'node:console';
import process from 'node:process';
import { chromium, firefox, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const BASE = args.base ?? 'http://127.0.0.1:4410/Steeped-in-Trouble/';
const OUT = resolve(args.out ?? 'tmp/deck-r1a-evidence/captures');
const LAYOUTS = (args.layouts ?? 'a,b,c').split(',');
const ENGINES = (args.engines ?? 'chromium,firefox').split(',');
const VIEWS = {
  deck: { width: 1280, height: 800 },
  hd: { width: 1280, height: 720 },
  wxga: { width: 1440, height: 900 },
  fhd: { width: 1920, height: 1080 },
  xga: { width: 1024, height: 768 },
  phone: { ...devices['Pixel 7'], mobile: true },
  'phone-land': { ...devices['Pixel 7 landscape'], mobile: true },
};
const VIEW_NAMES = (args.views ?? Object.keys(VIEWS).join(',')).split(',');
const FIREFOX_VIEWS = new Set(['deck', 'fhd']);
const INPUT = args.input ?? 'pad';
const SCENARIOS = (args.scenarios ?? 'title,guide,ready,ordinary,dense,precision,powerups,boss-intro,boss-fight,boss-warning,steepini,paused,tea-break,reading,gameover').split(',');

// Logical cup geometry (src/config.js arena and rendering constants).
const GEOMETRY = { H: 790, W: 920, CX: 451, CY: 400, RIM: 273, PORCELAIN: 307, SPOON: 321, CAMERA: 1.16 };

/** Installed before the game loads: a standard pad the harness can drive. */
function installPad({ present }) {
  const createPad = (index) => ({ index, id: `R1A standard pad ${index}`, connected: true, mapping: 'standard',
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  let calls = 0;
  const pad = createPad(0);
  Object.defineProperty(navigator, 'getGamepads', { value: () => { calls++; return [present ? pad : null]; } });
  window.__r1aPad = {
    async set(buttons) {
      for (const [key, value] of Object.entries(buttons)) pad.buttons[key] = { value, pressed: value >= 0.5 };
      const until = calls + 2;
      for (let frame = 0; frame < 8 && calls < until; frame++) await new Promise(requestAnimationFrame);
    },
  };
}

async function press(page, button) {
  await page.evaluate(async (button) => {
    await window.__r1aPad.set({});
    await window.__r1aPad.set({ [button]: 1 });
    await window.__r1aPad.set({ [button]: 0 });
  }, button);
}

/** Page-context helpers: a frozen game stepped by hand. */
function prepare() {
  const T = window.__TEACUP__;
  const g = T.game;
  const update = g.update;
  const leaf = (angle, radius = 200, extra = {}) => ({ kind: 'leaf', angle, radius, speed: 0, wiggle: 0, size: 10, alpha: 1, ...extra });
  window.__r1a = {
    g, update, leaf,
    step(frames = 1) { for (let i = 0; i < frames; i++) update(1 / 60); },
    freeze() { g.update = () => {}; },
    start() {
      if (g.state.phase === 'ready') g.confirm();
      if (g.state.phase !== 'playing') throw new Error(`expected playing, got ${g.state.phase}`);
      g.state.spawnTimer = 1e6;
    },
    finishCup() {
      const s = g.state;
      Object.assign(s, { spawnTimer: 1e6, kills: s.target - 1, current: null });
      s.enemies = [leaf(s.angle, 190)];
      s.shots = [{ angle: s.angle, radius: 190, speed: 0, sugar: false, veer: 0, golden: false }];
      update(1 / 120);
      if (s.phase !== 'reading') throw new Error(`cup did not finish: ${s.phase}`);
    },
    boss(boss, rung = 2) {
      const s = g.state;
      this.finishCup();
      const chapter = 3;
      Object.assign(s, { round: 20, heat: 19, readingTime: 20, offer: null, shortageDue: false, havocDue: false,
        grindDue: boss === 'grind', managerDue: boss === 'manager',
        bossDue: ['kettle', 'magician'].includes(boss) ? { boss, rung, debut: false } : null,
        progress: { chapter, starts: [1, 6, 11] } });
      g.confirm();
    },
  };
}

const scenarios = {
  async title(page) { await page.waitForSelector('#titleContinueBtn:not([disabled])'); },
  async guide(page, { pad }) {
    await page.waitForSelector('#titleContinueBtn:not([disabled])');
    if (pad) await press(page, 0); else await page.keyboard.press('Enter');
    await page.waitForSelector('#instructionOverlay[open]');
  },
  async ready() {},
  async ordinary(page) {
    await page.evaluate(() => {
      const { g, leaf } = window.__r1a;
      window.__r1a.start();
      const s = g.state;
      s.round = 3;
      s.kills = 5;
      s.enemies = [0.4, 1.3, 2.2, 3.4, 4.1, 5.0, 5.8].map((a, i) => leaf(a, 70 + i * 26));
      s.angle = -Math.PI / 2;
      window.__r1a.step(2);
    });
  },
  async dense(page) {
    await page.evaluate(() => {
      const { g, leaf } = window.__r1a;
      window.__r1a.start();
      const s = g.state;
      s.round = 14;
      s.kills = 11;
      s.enemies = Array.from({ length: 30 }, (_, i) => leaf((i * 2.399) % (Math.PI * 2), 60 + ((i * 37) % 200)));
      s.angle = 0.6;
      s.shotCooldown = 0;
      g.fireSteam();
      window.__r1a.step(3);
    });
  },
  async precision(page) {
    await page.evaluate(() => {
      const { g, leaf } = window.__r1a;
      window.__r1a.start();
      const s = g.state;
      for (let hit = 0; hit < 6; hit++) {
        s.spawnTimer = 1e6;
        s.shotCooldown = 0;
        s.angle = -Math.PI / 2;
        s.enemies.push(leaf(s.angle));
        g.fireSteam();
        window.__r1a.step(16);
      }
      s.enemies.push(leaf(1.1, 150), leaf(2.6, 120), leaf(4.4, 180));
    });
  },
  async powerups(page) {
    await page.evaluate(() => {
      const { g, leaf } = window.__r1a;
      window.__r1a.start();
      const s = g.state;
      s.round = 6;
      s.milkLeft = 3;
      s.sugarLeft = 2;
      s.enemies = [0.2, 1.9, 3.7, 4.9].map((a, i) => leaf(a, 140 + i * 20));
      s.angle = 1.9;
      g.pourMilk();
      window.__r1a.step(6);
    });
  },
  async 'boss-intro'(page) {
    await page.evaluate(() => { window.__r1a.start(); window.__r1a.boss('kettle'); window.__r1a.step(150); });
  },
  async 'boss-fight'(page) {
    await page.evaluate(() => {
      const { g } = window.__r1a;
      window.__r1a.start(); window.__r1a.boss('kettle');
      g.confirm();
      window.__r1a.step(240);
      if (g.state.boss?.stage !== 'fight') throw new Error('Kettleby did not start');
    });
  },
  async 'boss-warning'(page) {
    await page.evaluate(() => {
      const { g } = window.__r1a;
      window.__r1a.start(); window.__r1a.boss('kettle');
      g.confirm();
      const k = g.state.boss;
      if (k?.stage !== 'fight') throw new Error('Kettleby did not start');
      k.pos = 9.25;
      k.whistle = { bar: 3, lanes: [15, 0, 1, 2, 3], spout: 0, open: true, corked: false, stage: 'count', reach: 84, struck: false, time: 1 };
    });
  },
  async steepini(page) {
    await page.evaluate(() => {
      const { g } = window.__r1a;
      window.__r1a.start(); window.__r1a.boss('magician');
      g.confirm();
      window.__r1a.step(200);
      if (g.state.boss?.stage !== 'fight') throw new Error('Steepini did not start');
    });
  },
  async paused(page) {
    await page.evaluate(() => { window.__r1a.start(); window.__r1a.g.state.enemies.push(window.__r1a.leaf(1, 150)); window.__r1a.g.pause(); });
  },
  async 'tea-break'(page, { pad }) {
    await page.evaluate(() => window.__r1a.start());
    if (pad) await press(page, 9); else await page.locator('#menuBtn').click();
    await page.waitForSelector('#teaBreak[open]');
  },
  async reading(page) {
    await page.evaluate(() => {
      const { g } = window.__r1a;
      window.__r1a.start();
      g.state.round = 2;
      window.__r1a.finishCup();
      Object.assign(g.state, { offer: ['polished', 'strainer'], teaCash: 40 });
      window.__r1a.step(60 * 12);
    });
    await page.waitForSelector('#readingPresentation:not([hidden])');
  },
  async gameover(page) {
    await page.evaluate(() => {
      const { g, leaf } = window.__r1a;
      window.__r1a.start();
      const s = g.state;
      s.score = 4210;
      s.lives = 1;
      s.strainerLeft = 0;
      s.enemies = [leaf(2.5, 268, { speed: 400 })];
      for (let i = 0; i < 240 && s.phase !== 'gameover'; i++) window.__r1a.step(1);
      if (s.phase !== 'gameover') throw new Error(`no game over: ${s.phase}`);
      window.__r1a.step(240);
    });
  },
};

/** Measure the presentation in the page. */
function measure(G) {
  const visible = (el) => {
    if (!el) return null;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (style.display === 'none' || style.visibility === 'hidden' || !box.width || !box.height || el.closest('[hidden]')) return null;
    return box;
  };
  const round = (n) => Math.round(n * 10) / 10;
  const rect = (box) => box && { x: round(box.x), y: round(box.y), w: round(box.width), h: round(box.height) };
  const s = window.__TEACUP__.game.state;
  const phase = s.phase === 'paused' ? s.pausedFrom : s.phase;
  const active = ['playing', 'chocolate', 'grind', 'manager', 'boss'].includes(phase);
  const camera = active ? G.CAMERA : 1;
  const canvas = document.getElementById('game').getBoundingClientRect();
  const k = canvas.height / G.H;
  const center = { x: canvas.x + G.CX * k, y: canvas.y + G.CY * k };
  const radius = (r) => r * camera * k;
  const view = { w: innerWidth, h: innerHeight };
  const fontOf = (el) => parseFloat(getComputedStyle(el).fontSize);
  function minText(el) {
    let min = Infinity;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || !visible(node.parentElement)) continue;
      min = Math.min(min, fontOf(node.parentElement));
    }
    return Number.isFinite(min) ? min : null;
  }
  const distance = (box) => {
    const dx = Math.max(box.x - center.x, 0, center.x - (box.x + box.width));
    const dy = Math.max(box.y - center.y, 0, center.y - (box.y + box.height));
    return Math.hypot(dx, dy);
  };
  const ids = {
    header: 'header', hudTop: '.hud-top', condition: '.resource-condition', progress: '.resource-progress',
    milk: '#resource0', sugar: '#resource1', third: '#resource2', secondary: '.resource-secondary',
    mode: '#hudMode', status: '#hudStatus', guidance: '#resourceGuidance', score: '#resourceScore',
    controllerGuide: '#controllerHudGuide', menu: '#menuBtn', sound: '#headerSoundBtn', dock: '#actionDock',
    mainBtn: '#mainBtn', potActions: '#potActions', reading: '#readingPresentation', touch: '.controls-mobile:not([inert])',
    r1aBoss: '#r1aBossCard',
  };
  const hud = {};
  for (const [name, selector] of Object.entries(ids)) {
    const el = document.querySelector(selector);
    const box = visible(el);
    if (!box) continue;
    const gap = distance(box);
    hud[name] = { ...rect(box), font: fontOf(el), minFont: minText(el),
      rimGap: round(gap - radius(G.RIM)), spoonGap: round(gap - radius(G.SPOON)),
      text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) };
  }
  const playfield = document.querySelector('.playfield').getBoundingClientRect();
  const rimD = 2 * radius(G.RIM);
  return {
    phase: s.phase, active, camera, layout: document.body.dataset.layout ?? 'a', inputSource: document.body.dataset.inputSource,
    viewport: view, canvas: rect(canvas), playfield: rect(playfield), scale: round(k * 1000) / 1000,
    rimDiameter: round(rimD), porcelainDiameter: round(2 * radius(G.PORCELAIN)),
    rimPctHeight: round((rimD / view.h) * 100), rimPctShort: round((rimD / Math.min(view.w, view.h)) * 100),
    gameplayArea: Math.round(Math.PI * (rimD / 2) ** 2), gameplayPctViewport: round((Math.PI * (rimD / 2) ** 2) / (view.w * view.h) * 100),
    canvasBottomOverflow: round(Math.max(0, canvas.bottom - view.h)),
    gutters: { left: round(canvas.x - playfield.x), right: round(playfield.right - canvas.right),
      top: round(canvas.y), bottom: round(view.h - canvas.bottom) },
    obstructions: Object.entries(hud).filter(([, box]) => box.spoonGap < 0).map(([name, box]) => ({ name, spoonGap: box.spoonGap })),
    hud,
  };
}

const rows = [];
const failures = [];
for (const engineName of ENGINES) {
  const engine = { chromium, firefox }[engineName];
  const browser = await engine.launch();
  try {
    for (const viewName of VIEW_NAMES) {
      if (engineName === 'firefox' && !FIREFOX_VIEWS.has(viewName)) continue;
      const view = VIEWS[viewName];
      for (const layout of LAYOUTS) {
        for (const scenario of SCENARIOS) {
          const mobile = !!view.mobile;
          const pad = !mobile && INPUT === 'pad';
          const options = mobile
            ? { viewport: view.viewport, deviceScaleFactor: view.deviceScaleFactor, isMobile: true, hasTouch: true, userAgent: view.userAgent }
            : { viewport: { width: view.width, height: view.height } };
          const context = await browser.newContext({ ...options, reducedMotion: 'no-preference' });
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
          try {
            await page.addInitScript(installPad, { present: pad });
            const onTitle = scenario === 'title' || scenario === 'guide';
            const query = `?debug${onTitle ? '&holdSplash' : '&noOverlay'}&seed=1001&tea=house&mode=arcade&touch=classic&autosteam=off&analytics=off&ambientSeed=7&layout=${layout}`;
            await page.goto(`${BASE}${query}`);
            await page.waitForFunction(() => window.__TEACUP__?.game);
            await page.evaluate(prepare);
            // A deliberate pad edge makes the controller the input source, as on a Steam Deck.
            if (pad) await press(page, onTitle ? 13 : 12);
            await scenarios[scenario](page, { pad, mobile });
            await page.evaluate(() => window.__r1a.freeze());
            await page.waitForTimeout(450);
            const data = await page.evaluate(measure, GEOMETRY);
            const dir = join(OUT, engineName, !mobile && INPUT !== 'pad' ? `${viewName}-${INPUT}` : viewName);
            await mkdir(dir, { recursive: true });
            const file = join(dir, `${layout}-${scenario}.png`);
            await page.screenshot({ path: file });
            rows.push({ engine: engineName, view: viewName, input: mobile ? 'touch' : INPUT, layout, scenario, file: file.slice(OUT.length + 1).replaceAll('\\', '/'), errors, ...data });
            process.stdout.write('.');
          } catch (error) {
            failures.push({ engine: engineName, view: viewName, layout, scenario, error: error.message.split('\n')[0], errors });
            process.stdout.write('x');
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
}
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, INPUT === 'pad' ? 'measurements.json' : `measurements-${INPUT}.json`), JSON.stringify({ base: BASE, geometry: GEOMETRY, rows, failures }, null, 2));
console.log(`\n${rows.length} captures, ${failures.length} failures`);
for (const failure of failures) console.log(failure);
