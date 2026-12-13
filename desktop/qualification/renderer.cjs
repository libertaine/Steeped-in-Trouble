/* global window, document, AudioContext, requestAnimationFrame */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { app, powerMonitor } = require('electron');

const mode = process.env.STEEPED_PROBE_MODE;
const output = process.env.STEEPED_PROBE_OUTPUT;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const A = 0, X = 2, L2 = 6, R2 = 7, VIEW = 8, MENU = 9, DOWN = 13, UP = 12;

// This file is installed only into a disposable test copy. It runs the
// production entry point and drives it through the standard Gamepad API.
// A hidden save-recovery window can open before the game window; only the
// window that loads the game entry document is driven.
let driving = false;
app.on('browser-window-created', (_event, win) => {
  const wc = win.webContents;
  const errors = [];
  wc.on('console-message', ({ level, message }) => {
    if (level === 'error') errors.push(message);
  });
  wc.once('did-finish-load', () => {
    if (driving || !wc.getURL().startsWith('steeped://game/Steeped-in-Trouble/')) return;
    driving = true;
    run(win, errors).catch((error) => {
      console.error(error);
      app.exit(1);
    });
  });
});
require('./main.cjs');

async function run(win, errors) {
  const wc = win.webContents;
  const evaluate = (callback, value) => wc.executeJavaScript(
    `(${callback.toString()})(${JSON.stringify(value) ?? 'undefined'})`,
  );
  const report = { mode, runtime: process.versions };
  async function poll(callback, expected, label) {
    for (let i = 0; i < 120; i++) {
      const value = await evaluate(callback);
      if (value === expected) return;
      await pause(50);
    }
    assert.fail(`${label}: expected ${expected}, saw ${await evaluate(callback)}`);
  }
  function pad({ buttons = [], moving = false, external = false, connected = true } = {}) {
    return evaluate((state) => {
      window.testPad = state;
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, { buttons, moving, external, connected });
  }
  async function press(button) {
    await pad({ buttons: [button] });
    await pad();
  }
  async function focus(id, direction = DOWN) {
    for (let i = 0; i < 22; i++) {
      if (await evaluate(() => document.activeElement.id) === id) return;
      await press(direction);
    }
    assert.fail(`Controller could not reach ${id}`);
  }
  const phase = () => document.body.dataset.phase;
  const stats = () => {
    const { state } = window[Symbol.for('steeped-in-trouble')].game;
    return { angle: state.angle, fire: state.roundStats.volleys, milk: state.roundStats.milkUses, sugar: state.roundStats.sugarUses };
  };

  await poll(() => !document.querySelector('.splash-actions').hidden && document.hasFocus(), true, 'title and focus');
  assert.equal(wc.getURL(), 'steeped://game/Steeped-in-Trouble/');
  const preferences = wc.getLastWebPreferences();
  for (const key of ['sandbox', 'contextIsolation', 'webSecurity']) assert.equal(preferences[key], true, key);
  assert.equal(preferences.nodeIntegration, false);
  assert.notEqual(preferences.webviewTag, true);
  assert.equal(wc.session.isSpellCheckerEnabled(), false);
  wc.openDevTools({ mode: 'detach' });
  assert.equal(wc.isDevToolsOpened(), false);
  report.preferences = preferences;
  await evaluate(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => {
      const { buttons = [], moving = false, external = false, connected = true } = window.testPad ?? {};
      return connected ? [{
        id: external ? 'External standard test pad' : 'Primary standard test pad',
        index: Number(external), connected, mapping: 'standard',
        axes: [moving ? 0.8 : 0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => ({
          value: Number(buttons.includes(i)), pressed: buttons.includes(i),
        })),
      }] : [];
    } });
    const NativeAudioContext = AudioContext;
    window.AudioContext = class extends NativeAudioContext {
      constructor() {
        super();
        window.testAudio = this;
      }
      createOscillator() {
        window.testNotes = (window.testNotes ?? 0) + 1;
        return super.createOscillator();
      }
    };
    // Passive monotonic/wall-clock and lifecycle telemetry (does not alter game timing).
    const tel = window.__steepedProbeTelemetry = {
      maxFrameGapMs: 0, frameGapsOver100Ms: [], wallClockSteps: [],
      blurs: 0, visHidden: 0, runtimeSuspends: 0, runtimeResumes: 0,
    };
    window.addEventListener('blur', () => { tel.blurs++; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) tel.visHidden++; });
    window.addEventListener('steeped:runtime-suspend', () => { tel.runtimeSuspends++; });
    window.addEventListener('steeped:runtime-resume', () => { tel.runtimeResumes++; });
    let lastMono = performance.now(), lastWall = Date.now();
    const watchFrame = (now) => {
      const dMono = now - lastMono;
      const wall = Date.now();
      const dWall = wall - lastWall;
      if (dMono > tel.maxFrameGapMs) tel.maxFrameGapMs = Math.round(dMono);
      if (dMono >= 100 && tel.frameGapsOver100Ms.length < 32) tel.frameGapsOver100Ms.push(Math.round(dMono));
      const drift = dWall - dMono;
      if (Math.abs(drift) >= 500 && tel.wallClockSteps.length < 32) {
        tel.wallClockSteps.push({ atMs: Math.round(now), driftMs: Math.round(drift) });
      }
      lastMono = now;
      lastWall = wall;
      requestAnimationFrame(watchFrame);
    };
    requestAnimationFrame(watchFrame);
  });
  await pad();
  assert.equal(await evaluate(() => navigator.getGamepads()[0].mapping), 'standard');

  if (mode === 'first') {
    const security = await evaluate(() => ({
      origin: window.location.origin,
      secure: window.isSecureContext,
      node: typeof window.require,
      isolation: typeof window.process,
      analytics: !!document.querySelector('script[src*="umami"],link[href*="tracker-"]'),
      analyticsHidden: document.getElementById('analyticsNotice').hidden,
      titleArtLoaded: document.querySelector('.splash-screen img').naturalWidth > 0,
    }));
    assert.deepEqual(security, {
      origin: 'steeped://game', secure: true, node: 'undefined', isolation: 'undefined',
      analytics: false, analyticsHidden: true, titleArtLoaded: true,
    });
    report.security = security;
    const blocked = await evaluate(async () => {
      try { await fetch('https://example.invalid/steeped-offline-probe'); return false; }
      catch { return true; }
    });
    assert.equal(blocked, true);
    assert.equal(await evaluate(() => window.open('about:blank') === null), true);
    await press(VIEW);
    await poll(() => window.testAudio?.state, 'running', 'untrusted Gamepad API audio initialization');
    await poll(() => window.testNotes > 0, true, 'title synth');
    assert.equal(await evaluate(() => navigator.userActivation.hasBeenActive), false);
    await press(VIEW);
    assert.equal(await evaluate(() => document.getElementById('titleSoundBtn').dataset.muted), 'true');
    await press(VIEW);
    await press(A);
    await poll(() => document.getElementById('instructionOverlay').open, true, 'controller Field Guide');
    await focus('overlayPrimaryBtn');
    await press(A);
    await poll(phase, 'playing', 'controller gameplay');
    await evaluate(() => Object.assign(window[Symbol.for('steeped-in-trouble')].game.state, {
      spawnTimer: 1000, milkLeft: 3, sugarLeft: 2,
    }));
    const before = await evaluate(stats);
    await pad({ moving: true, buttons: [R2, L2, X] });
    await pause(250);
    await pad();
    const after = await evaluate(stats);
    assert.notEqual(after.angle, before.angle);
    assert.ok(after.fire > before.fire);
    assert.equal(after.milk, before.milk + 1);
    assert.equal(after.sugar, before.sugar + 1);
    await pad({ connected: false });
    await poll(phase, 'paused', 'controller disconnection');
    await pad({ external: true, moving: true, buttons: [R2, L2, X, MENU] });
    await pause(200);
    assert.deepEqual(await evaluate(stats), after);
    assert.equal(await evaluate(phase), 'paused');
    await pad({ external: true });
    await pad({ external: true, buttons: [MENU] });
    await poll(phase, 'playing', 'external pad deliberate resume');
    await pad();
    await poll(phase, 'paused', 'transition to primary pad');
    await pad();
    await press(MENU);
    await poll(phase, 'playing', 'primary pad deliberate resume');

    for (let i = 0; i < 3; i++) {
      powerMonitor.emit('suspend');
      await poll(phase, 'paused', 'focus-preserving host suspend');
      const pausedStats = await evaluate(stats);
      await pad({ moving: true, buttons: [R2, L2, X, MENU] });
      powerMonitor.emit('resume');
      await pause(200);
      assert.equal(await evaluate(phase), 'paused');
      assert.deepEqual(await evaluate(stats), pausedStats);
      await pad();
      await press(MENU);
      await poll(phase, 'playing', 'resume after neutral input');
      await poll(() => window.testAudio?.state, 'running', 'audio following simulated resume');
    }
    report.controlledPowerCycles = 3;

    wc.debugger.attach('1.3');
    report.viewports = [];
    for (const [width, height, deviceScaleFactor, corners] of [
      [1280, 800, 1, 'on'], [1024, 640, 1.25, 'on'], [960, 600, 1.333, 'on'],
      [1280, 720, 1, 'on'], [1920, 1080, 1, 'on'], [1024, 768, 1, 'off'],
    ]) {
      await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
      await pause(150);
      const result = await evaluate(() => {
        const canvas = document.getElementById('game').getBoundingClientRect();
        const scale = canvas.height * 1.16 * window.devicePixelRatio / 790;
        return {
          width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio,
          corners: document.body.dataset.corners, rimPixels: 546 * scale, porcelainPixels: 614 * scale,
        };
      });
      assert.equal(result.width, width);
      assert.equal(result.height, height);
      assert.equal(result.corners, corners);
      report.viewports.push(result);
      const picture = await wc.capturePage();
      fs.writeFileSync(path.join(output, `viewport-${width}-${height}.png`), picture.toPNG());
    }
    await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
    wc.debugger.detach();

    // Complete a cup through the existing simulation and checkpoint event. The
    // diagnostics are taken in the same renderer task, so they cannot change its timing.
    // Verify active playing state before injection without silently resuming an unexpected pause.
    const completeCup = (inject) => {
      const game = window[Symbol.for('steeped-in-trouble')].game, s = game.state;
      const look = () => ({
        bodyPhase: document.body.dataset.phase, phase: s.phase, round: s.round, kills: s.kills, target: s.target,
        enemies: s.enemies.length, shots: s.shots.length, hidden: document.hidden, focused: document.hasFocus(),
        stored: !!localStorage.getItem('steeped-in-trouble:pot-save'),
        telemetry: window.__steepedProbeTelemetry ?? null,
      });
      if (!inject) return look();
      const beforeCupCompletion = look();
      if (beforeCupCompletion.phase !== 'playing' || beforeCupCompletion.bodyPhase !== 'playing') {
        return { beforeCupCompletion, injected: false, afterCupCompletion: beforeCupCompletion };
      }
      s.current = null; s.modifiers.laneDrift = false; s.kills = s.target - 1;
      s.enemies = [{ angle: s.angle, radius: 180, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1 }];
      s.shots = [{ angle: s.angle, radius: 180, speed: 0, sugar: false, veer: 0, golden: false }];
      game.update(1 / 120);
      return { beforeCupCompletion, injected: true, afterCupCompletion: look() };
    };
    Object.assign(report, await evaluate(completeCup, true));
    if (!report.injected) {
      assert.fail(`unexpected product interruption before checkpoint injection: phase=${report.beforeCupCompletion.phase},`
        + ` bodyPhase=${report.beforeCupCompletion.bodyPhase}, hidden=${report.beforeCupCompletion.hidden},`
        + ` focused=${report.beforeCupCompletion.focused}, telemetry=${JSON.stringify(report.beforeCupCompletion.telemetry)}`);
    }
    try {
      await poll(() => !!localStorage.getItem('steeped-in-trouble:pot-save'), true, 'game-written checkpoint');
    } catch (error) {
      // Only on failure: does the page still get animation frames (which drain game events)?
      const frame = await evaluate(() => new Promise((resolve) => {
        const start = performance.now();
        requestAnimationFrame(() => resolve({ frameAfterMs: Math.round(performance.now() - start), visibility: document.visibilityState }));
        setTimeout(() => resolve({ frameAfterMs: null, visibility: document.visibilityState }), 3000);
      }));
      console.error(`checkpoint persistence failure diagnostics: before=${JSON.stringify(report.beforeCupCompletion)}`
        + ` after=${JSON.stringify(report.afterCupCompletion)} now=${JSON.stringify(await evaluate(completeCup, false))}`
        + ` frame=${JSON.stringify(frame)}`);
      throw error;
    }
    report.telemetry = await evaluate(() => window.__steepedProbeTelemetry ?? null);
    report.saves = await evaluate(() => Object.fromEntries(
      Object.entries(localStorage).filter(([key]) => key.startsWith('steeped-in-trouble:')),
    ));
    assert.equal(JSON.parse(report.saves['steeped-in-trouble:pot-save']).schemaVersion, 8);
    await press(MENU);
    await poll(() => document.getElementById('teaBreak').open, true, 'Tea Break');
    await focus('breakTitleBtn');
    await press(A);
    await poll(() => document.getElementById('arcadeSplash').open, true, 'Return to Title');
  } else {
    const first = JSON.parse(fs.readFileSync(path.join(output, 'renderer-first.json'), 'utf8'));
    report.saves = await evaluate(() => Object.fromEntries(
      Object.entries(localStorage).filter(([key]) => key.startsWith('steeped-in-trouble:')),
    ));
    assert.deepEqual(report.saves, first.saves);
    await press(A);
    await poll(() => document.getElementById('instructionOverlay').open, true, 'relaunch Field Guide');
    await focus('overlayPrimaryBtn');
    await press(A);
    const saved = JSON.parse(first.saves['steeped-in-trouble:pot-save']);
    await poll(phase, saved.state.phase, 'resume the saved checkpoint phase');
    await press(MENU);
    await poll(() => document.getElementById('teaBreak').open, true, 'relaunch Tea Break');
  }

  const breaking = mode !== 'first';
  const exit = breaking ? 'breakExitBtn' : 'titleExitBtn';
  await focus(exit, breaking ? DOWN : UP);
  const unexpected = errors.filter((error) => !error.includes('https://example.invalid/steeped-offline-probe'));
  assert.deepEqual(unexpected, []);
  report.resources = await evaluate(() =>
    [...document.querySelectorAll('img[src], script[src], link[href]')].map((node) => node.src || node.href));
  assert.ok(report.resources.some((url) => url.endsWith('/title-hero.svg')));
  assert.ok(report.resources.every((url) => url.startsWith('steeped://game/') && !url.includes('/tracker-')));
  report.exitButton = exit;
  fs.writeFileSync(path.join(output, `renderer-${mode}.json`), JSON.stringify(report, null, 2) + '\n');
  // Do not await a second renderer frame after closing the window.
  await evaluate((confirm) => { window.testPad = { buttons: [confirm], connected: true }; }, A);
  setTimeout(() => { console.error('Gamepad exit did not close Electron'); app.exit(1); }, 4000);
}
