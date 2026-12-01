// Shared steps for the Tea Shortage browser tests.

import { expect } from './fixtures.js';

/**
 * Skip ahead to the first Tea Shortage: the round-9 reading of a pot already
 * in Chapter 2, with no bonus round or rematch waiting behind it. The round
 * is finished by a real dart hitting a real leaf, and the reading's upgrade
 * offer (if any) is declined.
 */
export async function toShortage(page, { teaCash = 45 } = {}) {
  await page.locator('#mainBtn').click();
  await page.evaluate((cash) => {
    const s = window.__TEACUP__.game.state;
    Object.assign(s, {
      round: 9, progress: { chapter: 2, starts: [1, 6] }, grindAfter: null, lastGrind: 9, havocAfter: null, lastHavoc: 9,
      teaCash: cash - window.__TEACUP__.config.teaCash.round, kills: s.target - 1, spawnTimer: Infinity, current: null,
    });
    s.enemies = [];
    s.shots.push({ angle: s.angle, radius: 120, speed: 0, sugar: false, veer: 0, golden: false });
    s.enemies.push({ angle: s.angle, radius: 120, home: 40, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1, backwash: 0 });
  }, teaCash);
  await page.waitForFunction(() => window.__TEACUP__.game.state.phase === 'reading');
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    game.state.offer = null;
    game.primaryAction();
  });
  await expect(page.locator('#errandOffer')).toBeVisible();
}