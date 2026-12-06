#!/usr/bin/env node
/* global process, console, window, document, navigator, fetch, localStorage, AudioContext */
// Isolated DECK-R0 Electron feasibility probe (Windows Electron v45.6.1).
// Proves empirically that Steeped in Trouble's verbatim Vite dist/ bundle
// (6 files, base: '/Steeped-in-Trouble/') runs cleanly under Mini Drifters'
// hardened Electron v45.6.1 architecture with:
//   - sandbox: true, contextIsolation: true, nodeIntegration: false
//   - app://steeped-in-trouble/Steeped-in-Trouble/index.html protocol
//   - SVG rendering (title-hero.svg), zero console/page errors
//   - default-deny network firewall + Umami completely inactive
//   - controller-ready Web Audio unlock (autoplay-policy=no-user-gesture-required)
//   - Schema 8 pot checkpoint + mode-records + settings persistence across relaunch
//
// NOTE: Executed on Windows 11 Electron v45.6.1 for technical feasibility only.
// Does NOT claim physical SteamOS / Steam Deck verification.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const distDir = path.join(repoRoot, 'dist');
const evidenceDir = path.join(repoRoot, 'tmp', 'deck-r0-evidence');
const runtimeDir = path.join(repoRoot, 'tmp', 'deck-r0-electron-win32');
const userDataDir = path.join(repoRoot, 'tmp', 'deck-r0-electron-userdata');
fs.mkdirSync(evidenceDir, { recursive: true });

// Read-only lookup of Mini Drifters' already-verified Electron v45.6.1 Windows zip
// (zero writes inside mini-drifters).
const EXPECTED_SHA256 = 'e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d';
const cachedZip = path.resolve(
  repoRoot, '..', 'mini-drifters-v0.12.0-deck-r3a', '.cache', 'electron', 'electron-v45.6.1-win32-x64.zip',
);

const electronExe = path.join(runtimeDir, 'electron.exe');
if (!fs.existsSync(electronExe)) {
  if (!fs.existsSync(cachedZip)) {
    throw new Error(`Expected cached Electron zip at ${cachedZip}`);
  }
  const actualHash = createHash('sha256').update(fs.readFileSync(cachedZip)).digest('hex');
  assert.equal(actualHash, EXPECTED_SHA256, 'Cached Electron win32 zip SHA-256 mismatch');
  fs.rmSync(runtimeDir, { recursive: true, force: true });
  fs.mkdirSync(runtimeDir, { recursive: true });
  execFileSync('tar', ['-xf', cachedZip, '-C', runtimeDir], { stdio: 'inherit' });
}

assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'Run npm run build before electron-probe.mjs');
fs.rmSync(userDataDir, { recursive: true, force: true });
fs.mkdirSync(userDataDir, { recursive: true });

const results = {
  environment: `Windows ${process.arch} Node ${process.version}`,
  electronVersion: '45.6.1',
  note: 'Desktop Windows Electron feasibility probe only; NOT physical Steam Deck verification.',
  checks: {},
};

const CLEAN_ENV = { ...process.env };
delete CLEAN_ENV.ELECTRON_RUN_AS_NODE;
delete CLEAN_ENV.ELECTRON_NO_ASAR;

const launchArgs = [
  __dirname,
  `--dist-dir=${distDir}`,
  `--user-data-dir=${userDataDir}`,
  '--windowed',
  '--size=1280x800',
];

const t0 = Date.now();
const app1 = await electron.launch({ executablePath: electronExe, args: launchArgs, env: CLEAN_ENV });
const page1 = await app1.firstWindow();
const consoleErrors = [];
const pageErrors = [];
page1.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page1.on('pageerror', (err) => pageErrors.push(String(err)));

await page1.waitForSelector('#titleContinueBtn:not([disabled])', { timeout: 15000 });
const coldBootMs = Date.now() - t0;

// 1. Sandbox, origin, SVG artwork, Umami inactive, Gamepad API exposed
const bootInfo = await page1.evaluate(() => {
  const hero = document.querySelector('.splash-screen img');
  return {
    href: window.location.href,
    origin: window.location.origin,
    pathname: window.location.pathname,
    isSecureContext: window.isSecureContext,
    hasGetGamepads: typeof navigator.getGamepads === 'function',
    hasRequire: typeof window.require !== 'undefined',
    hasProcess: typeof window.process !== 'undefined',
    hasBuffer: typeof window.Buffer !== 'undefined',
    hasUmamiScript: Boolean(document.querySelector('script[src*="umami"]')),
    heroComplete: Boolean(hero?.complete),
    heroNaturalWidth: hero?.naturalWidth ?? 0,
    versionText: document.getElementById('version')?.textContent ?? '',
    viewport: [window.innerWidth, window.innerHeight],
  };
});

assert.equal(bootInfo.origin, 'app://steeped-in-trouble');
assert.equal(bootInfo.pathname, '/Steeped-in-Trouble/index.html');
assert.equal(bootInfo.isSecureContext, true);
assert.equal(bootInfo.hasGetGamepads, true);
assert.equal(bootInfo.hasRequire, false);
assert.equal(bootInfo.hasProcess, false);
assert.equal(bootInfo.hasBuffer, false);
assert.equal(bootInfo.hasUmamiScript, false);
assert.equal(bootInfo.heroComplete, true);
assert.ok(bootInfo.heroNaturalWidth > 0, 'title-hero.svg must load and decode');
results.checks.hardened_boot_and_verbatim_dist = { pass: true, coldBootMs, ...bootInfo };

await page1.screenshot({ path: path.join(evidenceDir, 'electron-1280x800-title.png') });

// 2. Default-deny external network firewall & protocol traversal defense
const firewall = await page1.evaluate(async () => {
  const probe = async (url) => {
    try {
      const res = await fetch(url);
      return { ok: res.ok, status: res.status };
    } catch (e) {
      return { blocked: true, error: e.name };
    }
  };
  return {
    umamiBlocked: await probe('https://cloud.umami.is/script.js'),
    externalBlocked: await probe('https://example.com/'),
    traversalBlocked: await probe('app://steeped-in-trouble/Steeped-in-Trouble/%2e%2e/package.json'),
    outsideBaseBlocked: await probe('app://steeped-in-trouble/package.json'),
    popupDenied: window.open('https://example.com/') === null,
  };
});
assert.equal(firewall.umamiBlocked.blocked, true);
assert.equal(firewall.externalBlocked.blocked, true);
assert.equal(firewall.traversalBlocked.ok, false);
assert.equal(firewall.outsideBaseBlocked.ok, false);
assert.equal(firewall.popupDenied, true);
results.checks.offline_firewall_and_traversal = { pass: true, ...firewall };

// 3. Procedural Web Audio unlock without mouse/keyboard gesture (autoplay-policy)
const audioCheck = await page1.evaluate(async () => {
  const ctx = new AudioContext();
  await ctx.resume();
  const state = ctx.state;
  await ctx.close();
  return { state };
});
assert.equal(audioCheck.state, 'running');
results.checks.autoplay_web_audio_unlock = { pass: true, ...audioCheck };

// 4. Advance into gameplay at 1280x800, toggle sound, verify canvas renders, and write authentic Schema 8 save + preferences
await page1.keyboard.press('Enter'); // leave title -> instructions
await page1.waitForSelector('#instructionOverlay[open]');
await page1.keyboard.press('Enter'); // start cup
await page1.waitForFunction(() => document.body.dataset.phase === 'playing', { timeout: 10000 });
await page1.keyboard.press('KeyM'); // enable sound
await page1.waitForTimeout(250);
await page1.screenshot({ path: path.join(evidenceDir, 'electron-1280x800-playing.png') });

// Seed an authentic v0.27.1 Schema 7 fixture (tests/fixtures/pot-0.27.1.json) to verify
// migration & persistence across Electron exit and relaunch!
const fixture = JSON.parse(fs.readFileSync(path.join(repoRoot, 'tests', 'fixtures', 'pot-0.27.1.json'), 'utf8'));
const samplePot = fixture.checkpoints.early;
assert.ok(samplePot && samplePot.schemaVersion === 7, 'Expected authentic v0.27.1 Schema 7 checkpoint fixture');
const sampleRecords = {
  schemaVersion: 1,
  modes: {
    chill: { plays: 1, bestScore: 420, bestRound: 3, cups: 3, lastPlayed: '2026-12-06T12:00:00.000Z' },
    arcade: { plays: 2, bestScore: 1280, bestRound: 5, cups: 9, lastPlayed: '2026-12-06T12:05:00.000Z' },
  },
};
await page1.evaluate(({ pot, records }) => {
  localStorage.setItem('steeped-in-trouble:pot-save', JSON.stringify(pot));
  localStorage.setItem('steeped-in-trouble:mode-records', JSON.stringify(records));
  localStorage.setItem('steeped-in-trouble:sound', 'on');
  localStorage.setItem('steeped-in-trouble:graphics', 'low');
  localStorage.setItem('steeped-in-trouble:mode', 'arcade');
}, { pot: samplePot, records: sampleRecords });

await app1.close();

// 5. Relaunch against the exact same userDataDir and verify all saves + Schema 7->8 migration
const app2 = await electron.launch({ executablePath: electronExe, args: launchArgs, env: CLEAN_ENV });
const page2 = await app2.firstWindow();
await page2.waitForSelector('#titleContinueBtn:not([disabled])', { timeout: 15000 });
await page2.keyboard.press('Enter');
await page2.waitForSelector('#instructionOverlay[open]');

const relaunchInfo = await page2.evaluate(() => ({
  primaryText: document.getElementById('overlayPrimaryBtn')?.textContent?.trim() ?? '',
  newPotVisible: !document.getElementById('overlayNewPotBtn')?.hidden,
  soundStored: localStorage.getItem('steeped-in-trouble:sound'),
  graphicsStored: localStorage.getItem('steeped-in-trouble:graphics'),
  modeRecord: document.getElementById('modeRecord')?.textContent?.trim() ?? '',
  savedPotInfo: document.getElementById('savedPotInfo')?.textContent?.trim() ?? '',
}));

assert.ok(relaunchInfo.primaryText.includes('CONTINUE YOUR POT'), `Expected continue prompt, got ${relaunchInfo.primaryText}`);
assert.equal(relaunchInfo.newPotVisible, true);
assert.equal(relaunchInfo.soundStored, 'on');
assert.equal(relaunchInfo.graphicsStored, 'low');
assert.ok(relaunchInfo.modeRecord.includes('1280 pts'), `Expected persisted Arcade best score, got ${relaunchInfo.modeRecord}`);
assert.ok(relaunchInfo.savedPotInfo.includes('round 3 completed'), `Expected migrated pot round 3, got ${relaunchInfo.savedPotInfo}`);

results.checks.relaunch_save_and_schema_migration = { pass: true, ...relaunchInfo };
await app2.close();

// Note: intentional blocked fetches log Chromium's ERR_BLOCKED_BY_CLIENT messages;
// verify zero uncaught page errors and zero non-firewall console errors.
const unexpectedConsole = consoleErrors.filter(
  (m) => !m.includes('ERR_BLOCKED_BY_CLIENT')
    && !m.includes('Content Security Policy')
    && !m.includes('404'),
);
assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
assert.equal(unexpectedConsole.length, 0, `Unexpected console errors: ${unexpectedConsole.join('; ')}`);
results.checks.zero_runtime_errors = { pass: true, pageErrors: pageErrors.length, unexpectedConsoleErrors: unexpectedConsole.length };

const outPath = path.join(evidenceDir, 'electron-feasibility-probe.json');
fs.writeFileSync(outPath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
console.log(`Electron v45.6.1 feasibility probe PASSED (cold boot ${coldBootMs} ms). Report: ${outPath}`);
