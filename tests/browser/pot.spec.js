import { test, expect, openGame } from './fixtures.js';
import { readFileSync } from 'node:fs';
import { checkpointRound } from './checkpoint.js';

const read = (page, key) => page.evaluate((k) => localStorage.getItem('steeped-in-trouble:' + k), key);
test('Continue restores the complete saved reading; New Pot and Clear require confirmation', async ({ page, problems }) => {
  await openGame(page, '&seed=42'); await checkpointRound(page);
  const saved = await read(page, 'pot-save');
  const checkpoint = JSON.parse(saved);
  await page.reload(); await expect(page.locator('#mainBtn')).toHaveText('CONTINUE YOUR POT');
  await page.locator('#newPotBtn').click(); await page.locator('#cancelPotBtn').click();
  expect(await read(page, 'pot-save')).toBe(saved);
  await page.locator('#mainBtn').click();
  const resumed = await page.evaluate(() => ({ s: structuredClone(window.__TEACUP__.game.state), r: window.__TEACUP__.game.exportRandom() }));
  resumed.s.readingTime = checkpoint.state.readingTime;
  expect(resumed.s).toEqual(checkpoint.state); expect(resumed.r).toEqual(checkpoint.random);
  await expect(page.locator('#potNotice')).toContainText('YOUR POT IS SAVED');
  await page.reload(); await page.locator('#newPotBtn').click();
  await page.locator('#confirmPotBtn').click();
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  expect(await read(page, 'pot-save')).toBeNull();
  await checkpointRound(page); await page.locator('#menuBtn').click();
  // During a reading Tea Break opens on Tea & Fortunes; the save lives in Current Pot.
  await page.getByText('Current Pot', { exact: true }).click();
  await expect(page.locator('#savedPotInfo')).toContainText('round 1 completed');
  await page.locator('#clearPotBtn').click(); await page.locator('#cancelPotBtn').click();
  expect(await read(page, 'pot-save')).not.toBeNull();
  await page.locator('#clearPotBtn').click(); await page.locator('#confirmPotBtn').click();
  expect(await read(page, 'pot-save')).toBeNull();
  await expect(page.locator('#savedPotInfo')).toHaveText('No saved pot.');
  expect(problems).toEqual([]);
});

test('clearing a saved pot from the initial Tea Break restores the first-cup choice', async ({ page, problems }) => {
  await openGame(page, ''); await checkpointRound(page); await page.reload();
  await expect(page.locator('#mainBtn')).toHaveText('CONTINUE YOUR POT');
  await page.locator('#menuBtn').click(); await page.locator('#clearPotBtn').click();
  await page.locator('#confirmPotBtn').click(); await page.locator('#closeBreak').click();
  await expect(page.locator('#mainBtn')).toHaveText('Brew the first cup →');
  await page.locator('#mainBtn').click(); await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  expect(problems).toEqual([]);
});

const legacy = JSON.parse(readFileSync(new URL('../fixtures/pot-0.25.0.json', import.meta.url), 'utf8'));
const legacyRecords = JSON.stringify({ schemaVersion: 1, games: { teaRun: { plays: 1, wins: 1, bestScore: 75 } } });

test('storage denial leaves the tabletop playable', { tag: '@smoke' }, async ({ page, problems }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); });
  await openGame(page);
  await expect(page.locator('#potNotice')).toContainText('cannot be saved');
  await page.locator('#mainBtn').click();
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  expect(problems).toEqual([]);
});

test('invalid pot data keeps the historical job records intact', async ({ page, problems }) => {
  await openGame(page);
  await page.evaluate((records) => {
    localStorage.setItem('steeped-in-trouble:arcade-records', records);
    localStorage.setItem('steeped-in-trouble:pot-save', '{"schemaVersion":1,"state":{"phase":"golf"}}');
  }, legacyRecords);
  await page.reload();
  await expect(page.locator('#potNotice')).toContainText('could not be resumed');
  await expect(page.locator('#mainBtn')).toContainText('Brew the first cup');
  expect(await read(page, 'arcade-records')).toBe(legacyRecords);
  expect(problems).toEqual([]);
});

for (const [id, saved] of Object.entries(legacy.checkpoints)) {
  test('a v0.25.0 pot resumes without the pending ' + id + ' job', async ({ page, problems }) => {
    await openGame(page);
    const raw = JSON.stringify(saved);
    await page.evaluate(({ raw, legacyRecords }) => {
      localStorage.setItem('steeped-in-trouble:pot-save', raw);
      localStorage.setItem('steeped-in-trouble:arcade-records', legacyRecords);
    }, { raw, legacyRecords });
    await page.reload();
    await page.locator('#mainBtn').click();
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'reading');
    expect(await read(page, 'pot-save')).toBe(raw);
    const advanced = await page.evaluate(() => {
      const g = window.__TEACUP__.game;
      g.update(6);
      if (g.state.offer) g.chooseUpgrade(0); else g.confirm();
      return { phase: g.state.phase, round: g.state.round, cash: g.state.teaCash, score: g.state.score };
    });
    expect(advanced).toEqual({ phase: 'playing', round: saved.state.round + 1, cash: saved.state.teaCash, score: saved.state.score });
    expect(await read(page, 'arcade-records')).toBe(legacyRecords);
    expect(problems).toEqual([]);
  });
}

test('old job URLs never bypass onboarding or expose a job in any menu', async ({ page, problems }) => {
  for (const id of ['teaRun', 'dailyPour', 'biscuitBreakout', 'crossingStreet']) {
    await openGame(page, '&arcade=' + id, { onboarding: true });
    await expect(page.locator('#titleContinueBtn')).toBeVisible();
    await expect(page.locator('#collectionBtn, #breakCollectionBtn, #arcadeCollection, [data-job], [data-interlude], [data-errand="run"]')).toHaveCount(0);
    expect(await page.evaluate(() => {
      const { game, launchPractice, launchDailyPour, launchBiscuitBreakout, launchCrossingStreet, previewAerial } = window.__TEACUP__;
      return [game.chooseInterlude, game.practiceMission, game.jump, launchPractice, launchDailyPour,
        launchBiscuitBreakout, launchCrossingStreet, previewAerial].every((entry) => entry === undefined);
    })).toBe(true);
  }
  expect(problems).toEqual([]);
});
