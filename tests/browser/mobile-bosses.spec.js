import { expect, openGame, test } from './fixtures.js';

// Representative mobile touch-emulation & reduced-motion browser coverage for
// the new Chapter 3 bosses (Maestro Kettleby & The Great Steepini).

async function enterBoss(page, { boss, rung = 1 } = {}) {
  await page.locator('#mainBtn').tap();
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const s = game.state;
    s.spawnTimer = 1e6;
    s.kills = s.target - 1;
    s.enemies.push({ angle: -Math.PI / 2, radius: 200, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1 });
    s.angle = -Math.PI / 2;
    s.shotCooldown = 0;
    game.fireSteam();
  });
  await page.waitForFunction(() => window.__TEACUP__.game.state.phase === 'reading');
  await page.evaluate(({ boss, rung }) => {
    const s = window.__TEACUP__.game.state;
    Object.assign(s, {
      round: 25, heat: 10, offer: null, havocDue: false, shortageDue: false,
      progress: { chapter: 3, starts: [1, 6, 11] },
      grindAfter: null, managerAfter: null, grindDue: false, managerDue: false,
      bossDue: { boss, rung, debut: rung === 1 },
      readingTime: 10,
    });
  }, { boss, rung });
  await expect(page.locator('#mainBtn')).toBeEnabled();
  await page.locator('#mainBtn').tap();
}

test('Maestro Kettleby renders cleanly on touch viewport with Tea Break pause and reduced motion', async ({ page, problems }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openGame(page, '&seed=1001&mode=chill&touch=classic');
  await enterBoss(page, { boss: 'kettle', rung: 3 });
  await expect(page.locator('#hudStatus')).toHaveText('THE ORCHESTRA IS TUNING');
  await page.locator('#mainBtn').tap();
  await expect(page.locator('#hudStatus')).toHaveText(/^MAESTRO KETTLEBY · \d+s$/);
  await expect(page.locator('#resourceProgressLabel')).toContainText('Maestro’s composure');
  await expect(page.locator('#menuBtn')).toHaveText('Pause / Menu');

  // Tea Break opens, pauses the boss fight, and resumes cleanly.
  await page.locator('#menuBtn').tap();
  await expect(page.locator('#teaBreak')).toBeVisible();
  expect(await page.evaluate(() => window.__TEACUP__.game.state.phase)).toBe('paused');
  await page.locator('#closeBreak').tap();
  await expect(page.locator('#teaBreak')).toBeHidden();
  expect(await page.evaluate(() => window.__TEACUP__.game.state.phase)).toBe('boss');
  expect(problems).toEqual([]);
});

test('The Great Steepini responds to touch Steam controls on mobile without layout errors', async ({ page, problems }) => {
  await openGame(page, '&seed=1001&mode=arcade&touch=classic');
  await enterBoss(page, { boss: 'magician', rung: 3 });
  await expect(page.locator('#hudStatus')).toHaveText('LADIES AND GENTLEMEN…');
  await page.locator('#mainBtn').tap();
  await expect(page.locator('#hudStatus')).toHaveText(/^THE GREAT STEEPINI · \d+s$/);
  await expect(page.locator('#resourceProgressLabel')).toContainText('Steepini’s mystique');
  const steamBtn = page.locator('.controls-classic [data-hold="fire"]');
  await expect(steamBtn).toBeVisible();
  const volleys = () => page.evaluate(() => window.__TEACUP__.game.state.roundStats.volleys);
  const before = await volleys();
  await steamBtn.tap();
  await expect.poll(volleys).toBe(before + 1);
  expect(problems).toEqual([]);
});
