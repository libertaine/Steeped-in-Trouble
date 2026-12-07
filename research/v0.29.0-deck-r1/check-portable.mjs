/* global AudioContext, document, innerHeight, innerWidth, isSecureContext, navigator, setTimeout, window */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium, firefox } from 'playwright';

const [filename, output] = process.argv.slice(2);
if (!filename || !output) throw new Error('Pass the portable HTML path and a fresh evidence output directory.');
await mkdir(output, { recursive: true });
const address = pathToFileURL(resolve(filename));
address.search = 'debug';

// Run the first controller sequence inside the page before any automation
// evaluation can inadvertently grant Chromium a synthetic user gesture.
function instrument() {
  const native = typeof navigator.getGamepads === 'function';
  const pad = { index: 0, id: 'Portable probe', mapping: 'standard', connected: true, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const sample = (button, value) => { pad.buttons[button] = { pressed: value >= 0.5, value }; };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  const delay = (ms) => new Promise((done) => setTimeout(done, ms));
  const press = async (button) => { sample(button, 1); await delay(85); sample(button, 0); await delay(85); };
  let oscillators = 0;
  const create = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function (...args) { oscillators++; return create.apply(this, args); };
  window.addEventListener('load', async () => {
    await delay(160);
    await press(8); // View enables sound while the title is still open.
    await press(0);
    await press(0);
    const game = window.__TEACUP__.game;
    Object.assign(game.state, { spawnTimer: 1000, milkLeft: 2, sugarLeft: 2 });
    await delay(300);
    const musicNodes = oscillators;
    sample(7, 1); sample(6, 1); sample(2, 1);
    await delay(260);
    sample(7, 0); sample(6, 0); sample(2, 0);
    await delay(85);
    const { roundStats } = game.state;
    const combat = { volleys: roundStats.volleys, milk: roundStats.milkUses, sugar: roundStats.sugarUses };
    await press(9);
    const paused = game.state.phase === 'paused' && document.getElementById('teaBreak').open;
    await press(9);
    window.__portableProbe = { native, secure: isSecureContext, phase: game.state.phase, activated: navigator.userActivation.hasBeenActive,
      audio: window.__TEACUP__.audio(), musicNodes, totalOscillators: oscillators, combat, paused,
      hero: document.querySelector('.splash-screen img').naturalWidth, source: document.body.dataset.inputSource,
      commit: document.querySelector('meta[name="deck-r1-source"]').content };
  }, { once: true });
}

const cases = [
  ['chromium-default', chromium, {}],
  ['chromium-gesture-required', chromium, { args: ['--autoplay-policy=user-gesture-required'] }],
  ['chromium-controller-audio', chromium, { args: ['--autoplay-policy=no-user-gesture-required'] }],
  ['firefox-default', firefox, {}],
];
const summary = {};
for (const [name, engine, options] of cases) {
  const browser = await engine.launch(options);
  try {
    const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const outside = [], pageErrors = [], warnings = [];
    page.on('request', (request) => { if (/^https?:/.test(request.url())) outside.push(request.url()); });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'warning') warnings.push(message.text()); });
    await page.addInitScript(instrument);
    await page.goto(address.href);
    await wait(3100);
    const result = await page.evaluate(() => window.__portableProbe);
    const trusted = await page.locator('body').evaluate(() => {
      document.body.addEventListener('click', () => document.documentElement.requestFullscreen().catch(() => {}), { once: true });
      return { before: document.fullscreenElement === null, fonts: document.fonts.status };
    });
    await page.locator('.brand').click();
    await page.waitForFunction(() => document.fullscreenElement !== null && window.__TEACUP__.audio().context === 'running');
    const fullscreen = await page.evaluate(() => {
      const rect = document.getElementById('game').getBoundingClientRect();
      return { width: innerWidth, height: innerHeight, canvasBottom: rect.bottom, clipped: rect.top < 0 || rect.bottom > innerHeight + 1,
        audio: window.__TEACUP__.audio(), active: !!document.fullscreenElement };
    });
    await page.screenshot({ path: resolve(output, `${name}-fullscreen.png`) });
    await page.evaluate(() => document.exitFullscreen());
    const record = { browser: browser.version(), result, trusted, fullscreen, outside, pageErrors, warnings };
    summary[name] = record;
    await writeFile(resolve(output, `${name}.json`), JSON.stringify(record, null, 2), { flag: 'wx' });
    assert.ok(result?.native && result.secure && result.hero > 0 && result.paused);
    assert.equal(result.activated, false);
    assert.equal(result.phase, 'playing');
    assert.equal(result.source, 'gamepad');
    assert.ok(result.combat.volleys >= 2);
    assert.deepEqual([result.combat.milk, result.combat.sugar], [1, 1]);
    assert.deepEqual(outside, []);
    assert.deepEqual(pageErrors, []);
    assert.ok(fullscreen.active && !fullscreen.clipped);
    if (name === 'chromium-gesture-required') assert.equal(result.audio.context, 'suspended');
    if (name === 'chromium-controller-audio') {
      assert.equal(result.audio.context, 'running');
      assert.ok(result.musicNodes > 0 && result.totalOscillators > result.musicNodes);
    }
  } finally {
    await browser.close();
  }
}
await writeFile(resolve(output, 'summary.json'), JSON.stringify(summary, null, 2), { flag: 'wx' });
