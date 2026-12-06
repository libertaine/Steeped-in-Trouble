#!/usr/bin/env node
/* global console, window, document, getComputedStyle */
// Automated DECK-R0 Steam Deck & desktop presentation audit across:
//   - 1280 x 800 (native Steam Deck 16:10)
//   - 1280 x 720 (720p / docked HD)
//   - 1920 x 1080 (1080p desktop / docked TV)
//   - 1440 x 900 (representative 16:10 desktop browser)
// in BOTH Chromium and Firefox against the exact built v0.28.0 dist/.
//
// Measures layout fit, canvas dimensions, button visibility/clipping, HUD text
// font sizes, dialog scrollability, and fullscreen API readiness. Captures
// screenshots at 1280x800 in tmp/deck-r0-evidence/.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright';
import { preview } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const evidenceDir = path.join(repoRoot, 'tmp', 'deck-r0-evidence');
fs.mkdirSync(evidenceDir, { recursive: true });

const VIEWPORTS = [
  { name: '1280x800-deck', width: 1280, height: 800 },
  { name: '1280x720-hd', width: 1280, height: 720 },
  { name: '1920x1080-fhd', width: 1920, height: 1080 },
  { name: '1440x900-desktop', width: 1440, height: 900 },
];

const server = await preview({
  root: repoRoot,
  preview: { host: '127.0.0.1', port: 4194, strictPort: true },
});
const baseUrl = 'http://127.0.0.1:4194/Steeped-in-Trouble/';

function measureScreenScript() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const canvas = document.getElementById('game');
  const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
  const headerRect = document.querySelector('header')?.getBoundingClientRect() ?? null;
  const hudRect = document.querySelector('.hud-top')?.getBoundingClientRect() ?? null;
  const openDialog = document.querySelector('dialog[open]');
  const root = openDialog || document.body;

  const visibleButtons = Array.from(root.querySelectorAll('button:not([hidden]):not([disabled])'))
    .filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

  const clippedButtons = visibleButtons.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1;
  }).map((el) => ({
    id: el.id || el.textContent.trim().slice(0, 24),
    rect: [Math.round(el.getBoundingClientRect().left), Math.round(el.getBoundingClientRect().top),
      Math.round(el.getBoundingClientRect().right), Math.round(el.getBoundingClientRect().bottom)],
  }));

  const hudFontPx = (() => {
    const el = document.getElementById('hudLives') || document.getElementById('resourceTitle');
    return el ? Number.parseFloat(getComputedStyle(el).fontSize) : null;
  })();

  return {
    viewport: [vw, vh],
    docOverflowX: document.documentElement.scrollWidth > vw + 1,
    docOverflowY: document.documentElement.scrollHeight > vh + 1,
    openDialog: openDialog?.id ?? null,
    dialogScrollable: openDialog ? openDialog.scrollHeight > openDialog.clientHeight + 2 : false,
    canvas: canvasRect ? {
      w: Math.round(canvasRect.width),
      h: Math.round(canvasRect.height),
      top: Math.round(canvasRect.top),
      bottom: Math.round(canvasRect.bottom),
      fitsViewport: canvasRect.left >= -1 && canvasRect.top >= -1 && canvasRect.right <= vw + 1 && canvasRect.bottom <= vh + 1,
    } : null,
    headerHeight: headerRect ? Math.round(headerRect.height) : null,
    hudTopHeight: hudRect ? Math.round(hudRect.height) : null,
    hudFontPx,
    visibleButtonCount: visibleButtons.length,
    clippedButtons,
    onscreenControls: document.body.dataset.onscreenControls ?? '',
    gameMode: document.body.dataset.gameMode ?? '',
    phase: document.body.dataset.phase ?? '',
  };
}

const report = {
  baseline: 'v0.28.0',
  note: 'Headless Windows Playwright measurement only; physical Steam Deck legibility/frame pacing requires owner hardware review.',
  measurements: [],
};

try {
  for (const [engineName, launcher] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await launcher.launch({ headless: true });
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      // 1. Title screen
      await page.goto(`${baseUrl}?analytics=off`);
      await page.waitForSelector('#titleContinueBtn:not([disabled])', { timeout: 15000 });
      const titleMetrics = await page.evaluate(measureScreenScript);
      if (engineName === 'chromium' && vp.name === '1280x800-deck') {
        await page.screenshot({ path: path.join(evidenceDir, 'presentation-1280x800-title.png') });
      }

      // 2. Instruction overlay (Field Guide)
      await page.keyboard.press('Enter');
      await page.waitForSelector('#instructionOverlay[open]');
      const overlayMetrics = await page.evaluate(measureScreenScript);
      if (engineName === 'chromium' && vp.name === '1280x800-deck') {
        await page.screenshot({ path: path.join(evidenceDir, 'presentation-1280x800-instructions.png') });
      }

      // 3. Active Gameplay (Cup 1)
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.dataset.phase === 'playing', { timeout: 10000 });
      await page.waitForTimeout(300);
      const playingMetrics = await page.evaluate(measureScreenScript);
      if (engineName === 'chromium' && vp.name === '1280x800-deck') {
        await page.screenshot({ path: path.join(evidenceDir, 'presentation-1280x800-playing.png') });
      }

      // 4. Tea Break / Settings Modal
      await page.click('#menuBtn');
      await page.waitForSelector('#teaBreak[open]');
      const teaBreakMetrics = await page.evaluate(measureScreenScript);
      if (engineName === 'chromium' && vp.name === '1280x800-deck') {
        await page.screenshot({ path: path.join(evidenceDir, 'presentation-1280x800-teabreak.png') });
      }

      // 5. Training Cup
      await page.click('#breakTrainingBtn');
      await page.waitForFunction(() => document.body.dataset.training === 'true');
      await page.waitForTimeout(150);
      const trainingMetrics = await page.evaluate(measureScreenScript);
      if (engineName === 'chromium' && vp.name === '1280x800-deck') {
        await page.screenshot({ path: path.join(evidenceDir, 'presentation-1280x800-training.png') });
      }

      assert.equal(errors.length, 0, `${engineName} ${vp.name} page errors: ${errors.join('; ')}`);
      report.measurements.push({
        engine: engineName,
        viewport: vp.name,
        width: vp.width,
        height: vp.height,
        screens: {
          title: titleMetrics,
          instructions: overlayMetrics,
          playing: playingMetrics,
          teaBreak: teaBreakMetrics,
          training: trainingMetrics,
        },
      });
      await context.close();
    }
    await browser.close();
  }
} finally {
  server.httpServer.close();
}

const outPath = path.join(evidenceDir, 'presentation-audit.json');
fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`Presentation audit completed (${report.measurements.length} engine×viewport profiles, 40 screens). Report: ${outPath}`);
