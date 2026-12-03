// Focused browser checks supplement the full release inventory.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, devices, firefox } from '@playwright/test';

const base = process.env.GAME_R2_URL ?? 'http://127.0.0.1:4398/Steeped-in-Trouble/';
const output = resolve(process.env.GAME_R2_EVIDENCE ?? 'tmp/game-r2-evidence/browser-focus');
const selected = process.argv[2];
const matrix = [
  ['chromium', chromium, devices['Desktop Chrome']],
  ['firefox', firefox, devices['Desktop Firefox']],
  ['mobile-chromium', chromium, { ...devices['Pixel 7'], reducedMotion: 'reduce' }],
];
mkdirSync(output, { recursive: true });

function instrument() {
  const observed = { badge: [], pulse: [], scale: [], marker: [], notes: [] };
  window.__tabletopTest = observed;
  const canvas = window.CanvasRenderingContext2D.prototype;
  const { fillText, stroke, scale, arc } = canvas;
  canvas.fillText = function (text, ...args) {
    if (this.canvas.id === 'game' && /^(Single|Duet|Trio|Cadence) · \d+$/.test(text)) observed.badge.push(text);
    return fillText.call(this, text, ...args);
  };
  canvas.stroke = function (...args) {
    if (this.canvas.id === 'game' && this.strokeStyle === '#ffdc88') observed.pulse.push(this.lineWidth);
    return stroke.apply(this, args);
  };
  canvas.scale = function (x, y) {
    if (this.canvas.id === 'game') observed.scale.push(x);
    return scale.call(this, x, y);
  };
  canvas.arc = function (x, y, radius, ...args) {
    if (this.canvas.id === 'game' && radius === 264 && this.strokeStyle !== '#a7f1d2') observed.marker.push(radius);
    return arc.call(this, x, y, radius, ...args);
  };
  const audio = window.AudioContext.prototype;
  const create = audio.createOscillator;
  audio.createOscillator = function () {
    const osc = create.call(this);
    const note = { starts: [], stops: [] };
    const { start, stop } = osc;
    osc.start = function (time) {
      note.starts.push(time);
      note.shape = osc.type;
      observed.notes.push(note);
      return start.call(this, time);
    };
    osc.stop = function (time) { note.stops.push(time); return stop.call(this, time); };
    const set = osc.frequency.setValueAtTime;
    osc.frequency.setValueAtTime = function (hz, time) { note.hz = hz; return set.call(this, hz, time); };
    return osc;
  };
}

for (const [name, engine, options] of matrix) {
  if (selected && name !== selected) continue;
  const browser = await engine.launch();
  try {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    const foreign = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('requestfailed', (request) => errors.push(request.url()));
    page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()); });
    page.on('request', (request) => { if (!request.url().startsWith(new URL(base).origin)) foreign.push(request.url()); });
    await context.addInitScript(instrument);
    await page.goto(base + '?debug&noOverlay&seed=1001&mode=arcade');
    await page.locator('#mainBtn').click();
    await page.waitForFunction(() => document.body.dataset.phase === 'playing');
    await page.locator('#headerSoundBtn').click();
    await page.locator('#game').focus();
    const mobile = name === 'mobile-chromium';
    const fire = () => mobile ? page.locator('[data-hold="fire"]:visible').tap() : page.keyboard.press('Space');

    // Retain the real update method and control its clock while the app keeps drawing and handling events.
    await page.evaluate(() => {
      const game = window.__TEACUP__.game;
      window.__tabletopTest.step = game.update;
      game.update = () => {};
      game.state.spawnTimer = 1000;
    });
    async function shootLeaf(expectedKills) {
      await page.evaluate(() => {
        const { state } = window.__TEACUP__.game;
        state.angle = -Math.PI / 2;
        state.shotCooldown = 0;
        state.enemies.push({ kind: 'leaf', angle: state.angle, radius: 200, speed: 0, wiggle: 0, size: 10, alpha: 1 });
      });
      await fire();
      await page.evaluate(() => { for (let frame = 0; frame < 16; frame++) window.__tabletopTest.step(1 / 60); });
      assert.equal(await page.evaluate(() => window.__TEACUP__.game.state.kills), expectedKills);
    }
    await shootLeaf(1);
    assert.deepEqual(await page.evaluate(() => window.__tabletopTest.badge), []);
    await shootLeaf(2);
    await page.waitForFunction(() => window.__tabletopTest.badge.includes('Single · 2'));
    await page.waitForFunction(() => window.__tabletopTest.notes.some(({ shape, hz }) => shape === 'sine' && hz === 523.25));
    await page.screenshot({ path: resolve(output, name + '-streak.png'), scale: 'css' });

    // A Duet's second voice can be distinguished from the ordinary hit and fire sounds.
    for (let kill = 3; kill <= 6; kill++) await shootLeaf(kill);
    await page.waitForFunction(() => window.__tabletopTest.badge.includes('Duet · 6'));
    await page.waitForFunction(() => window.__tabletopTest.pulse.length > 0);
    const drawing = await page.evaluate(() => {
      const { pulse, scale } = window.__tabletopTest;
      return { pulse, scale, width: document.getElementById('game').clientWidth };
    });
    if (mobile) {
      assert.ok(drawing.pulse.every((width) => width === 2));
      assert.ok(drawing.scale.some((scale) => scale > 1.16));
    } else assert.ok(drawing.pulse.some((width) => width > 2));
    await page.locator('#menuBtn').click();
    await page.locator('#teaBreak').waitFor();
    assert.equal(await page.evaluate(() => window.__TEACUP__.game.state.phase), 'paused');
    await page.locator('#closeBreak').click();
    await page.waitForFunction(() => document.body.dataset.phase === 'playing');

    // Same seed, fresh table. Advance genuine spawns to the first link.
    await page.reload();
    await page.locator('#mainBtn').click();
    await page.waitForFunction(() => document.body.dataset.phase === 'playing');
    await page.locator('#game').focus();
    await page.evaluate(() => {
      const game = window.__TEACUP__.game;
      window.__tabletopTest.step = game.update;
      game.update = () => {};
      for (let frame = 0; frame < 258; frame++) window.__tabletopTest.step(1 / 60);
    });
    await page.waitForFunction(() => window.__tabletopTest.marker.length >= 2);
    await page.screenshot({ path: resolve(output, name + '-link.png'), scale: 'css' });
    await page.evaluate(() => {
      const { state } = window.__TEACUP__.game;
      state.angle = state.enemies.at(-1).angle;
    });
    await fire();
    await page.evaluate(() => { for (let frame = 0; frame < 45; frame++) window.__tabletopTest.step(1 / 60); });
    const result = await page.evaluate(() => {
      const { state } = window.__TEACUP__.game;
      return { kills: state.kills, steamKills: state.roundStats.steamKills };
    });
    assert.deepEqual(result, { kills: 2, steamKills: 1 });
    await page.waitForFunction(() => window.__tabletopTest.notes.some(({ shape, hz }) => shape === 'triangle' && hz === 880));
    assert.deepEqual(errors, []);
    assert.deepEqual(foreign, []);
    console.log(`${name}: native controls, badge, Duet pulse, Tea Break, rim link and rebound passed (${drawing.width}px canvas)`);
    await context.close();
  } finally {
    await browser.close();
  }
}
