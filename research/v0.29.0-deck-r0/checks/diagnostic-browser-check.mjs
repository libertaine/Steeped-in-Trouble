#!/usr/bin/env node
/* global console, window, document, navigator, Event */
// Automated Chromium + Firefox verification of BOTH DECK-R0 controller
// diagnostics:
//   1. Standalone file:// deck-input.html (zero server)
//   2. Live unmodified v0.28.0 engine sandbox (live-game-sandbox.html via Vite)
//
// Uses mocked W3C standard Steam Deck gamepad snapshots. Clearly distinct from
// physical Steam Deck hardware testing.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, firefox } from 'playwright';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const diagnosticHtml = path.join(repoRoot, 'research', 'v0.29.0-deck-r0', 'diagnostic', 'deck-input.html');
const evidenceDir = path.join(repoRoot, 'tmp', 'deck-r0-evidence');
fs.mkdirSync(evidenceDir, { recursive: true });

const MOCK_GAMEPAD_INIT = () => {
  window.__MOCK_PADS__ = [];
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => window.__MOCK_PADS__,
  });
  window.__setMockPad__ = (spec) => {
    if (!spec) {
      window.__MOCK_PADS__ = [];
      return;
    }
    const buttons = Array.from({ length: 17 }, (_, i) => {
      const v = spec.buttons?.[i] ?? 0;
      return { pressed: v >= 0.5, touched: v > 0, value: v };
    });
    window.__MOCK_PADS__ = [{
      index: spec.index ?? 0,
      id: spec.id ?? 'Valve Steam Deck Virtual Gamepad (STANDARD GAMEPAD Vendor: 28de Product: 11ff)',
      mapping: spec.mapping ?? 'standard',
      connected: spec.connected ?? true,
      axes: spec.axes ?? [0, 0, 0, 0],
      buttons,
    }];
  };
};

const viteServer = await createServer({
  root: repoRoot,
  base: '/',
  configFile: false,
  server: { host: '127.0.0.1', port: 4193, strictPort: true },
  define: { __APP_VERSION__: JSON.stringify('0.28.0-deck-r0') },
});
await viteServer.listen();

const results = { engines: {} };

try {
  for (const [engineName, launcher] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await launcher.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(MOCK_GAMEPAD_INIT);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    // --- Part A: Standalone file:// deck-input.html ---
    await page.goto(pathToFileURL(diagnosticHtml).href);
    await page.waitForSelector('#status');
    const fileSecure = await page.evaluate(() => ({
      protocol: window.location.protocol,
      isSecureContext: window.isSecureContext,
    }));

    // Connect neutral Steam Deck standard pad
    await page.evaluate(() => {
      window.__setMockPad__({});
      window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: window.__MOCK_PADS__[0] }));
    });
    await page.waitForTimeout(80);

    // Exercise simultaneous Move Left + Steam (R2) + Milk (L2) + Multishot (R1)
    await page.evaluate(() => window.__setMockPad__({ axes: [-0.9, 0, 0, 0], buttons: { 5: 1, 6: 0.9, 7: 0.85 } }));
    await page.waitForTimeout(80);
    // Exercise Move Right + Steam (R2) + Multishot (X) + Confirm (A) + Back (B) + Pause (Menu)
    await page.evaluate(() => window.__setMockPad__({ axes: [0.9, 0, 0, 0], buttons: { 0: 1, 1: 1, 2: 1, 7: 0.8, 9: 1 } }));
    await page.waitForTimeout(80);
    // Release to neutral
    await page.evaluate(() => window.__setMockPad__({}));
    await page.waitForTimeout(60);

    const fileSnap = await page.evaluate(() => {
      const tiles = Object.fromEntries(
        Array.from(document.querySelectorAll('.tile[data-action]'), (el) => [
          el.dataset.action,
          { seen: el.classList.contains('seen'), count: Number(el.querySelector('.count').textContent) },
        ]),
      );
      const combos = Array.from(document.querySelectorAll('.combo-item.captured'), (el) => el.dataset.combo);
      return {
        status: document.getElementById('status').textContent,
        source: document.getElementById('activeSource').textContent,
        gate: document.getElementById('armBadge').textContent,
        tiles,
        combos,
      };
    });

    for (const act of ['moveLeft', 'moveRight', 'steam', 'milk', 'multishot', 'confirm', 'back', 'pause']) {
      assert.equal(fileSnap.tiles[act]?.seen, true, `${engineName}: expected ${act} tile seen`);
      assert.ok(fileSnap.tiles[act]?.count >= 1, `${engineName}: expected ${act} count >= 1`);
    }
    assert.ok(fileSnap.combos.includes('Move Left + Steam (R2)'));
    assert.ok(fileSnap.combos.includes('Move Right + Steam (R2)'));
    assert.ok(fileSnap.combos.includes('Move + Steam (R2) + Milk (L2)'));
    assert.ok(fileSnap.combos.includes('Move + Steam (R2) + Multishot (R1)'));
    assert.ok(fileSnap.combos.includes('Move + Steam (R2) + Multishot (X)'));
    assert.ok(fileSnap.combos.includes('Both Triggers (L2 + R2)'));

    if (engineName === 'chromium') {
      await page.screenshot({ path: path.join(evidenceDir, 'diagnostic-deck-input-1280x800.png'), fullPage: false });
    }

    // --- Part B: Live unmodified v0.28.0 engine sandbox ---
    await page.goto('http://127.0.0.1:4193/research/v0.29.0-deck-r0/diagnostic/live-game-sandbox.html');
    await page.waitForFunction(() => Boolean(window.__DECK_R0_SANDBOX__));

    // Arm neutral pad, press A to start, steer + R2 fire + L2 milk + R1 sugar + Menu pause + disconnect pause
    await page.evaluate(() => window.__setMockPad__({}));
    await page.waitForTimeout(70);
    await page.evaluate(() => window.__setMockPad__({ buttons: { 0: 1 } })); // A confirm -> playing
    await page.waitForTimeout(70);
    await page.evaluate(() => window.__setMockPad__({})); // neutral after phase reset
    await page.waitForTimeout(70);

    await page.evaluate(() => window.__setMockPad__({ axes: [0.85, 0, 0, 0], buttons: { 5: 1, 6: 0.85, 7: 0.85 } }));
    await page.waitForTimeout(100);

    const livePlaying = await page.evaluate(() => {
      const g = window.__DECK_R0_SANDBOX__.getGame();
      return {
        phase: g.state.phase,
        shotsFired: g.state.roundStats.volleys,
        milkUses: g.state.roundStats.milkUses,
        sugarUses: g.state.roundStats.sugarUses,
        motionTime: g.state.roundStats.motionTime,
      };
    });
    assert.equal(livePlaying.phase, 'playing');
    assert.ok(livePlaying.shotsFired >= 1, `${engineName}: R2 must fire manual Steam`);
    assert.equal(livePlaying.milkUses, 1, `${engineName}: L2 must pour Milk`);
    assert.equal(livePlaying.sugarUses, 1, `${engineName}: R1 must fire Sugar burst`);
    assert.ok(livePlaying.motionTime > 0, `${engineName}: Left stick must move spoon`);

    // Disconnect active pad -> auto-pause
    await page.evaluate(() => window.__setMockPad__(null));
    await page.waitForTimeout(80);
    const afterDisconnect = await page.evaluate(() => window.__DECK_R0_SANDBOX__.getGame().state.phase);
    assert.equal(afterDisconnect, 'paused', `${engineName}: active pad disconnect must auto-pause`);

    assert.equal(errors.length, 0, `${engineName} page errors: ${errors.join('; ')}`);
    results.engines[engineName] = {
      pass: true,
      fileDiagnostic: { ...fileSecure, combosCaptured: fileSnap.combos.length, actionsVerified: 8 },
      liveSandbox: { ...livePlaying, autoPausedOnDisconnect: afterDisconnect === 'paused' },
    };
    await browser.close();
  }
} finally {
  await viteServer.close();
}

const outPath = path.join(evidenceDir, 'diagnostic-browser-check.json');
fs.writeFileSync(outPath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
console.log(`Diagnostic browser check PASSED in Chromium and Firefox. Report: ${outPath}`);
