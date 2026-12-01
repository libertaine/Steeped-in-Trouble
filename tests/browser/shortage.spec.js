import { expect, gameState, openGame, test } from './fixtures.js';
import { toShortage } from './errand.js';

/** Carried Sugar plus the shortage reward and new fortune, limited by Scoop capacity. */
const nextSugar = (page, carried, reward = 0) => page.evaluate(([carried, reward]) => {
  const s = window.__TEACUP__.game.state;
  const capacity = window.__TEACUP__.config.modes[s.mode].maxSugar + s.spoon.sugarScoop;
  return Math.min(capacity, carried + reward + s.modifiers.bonusSugar);
}, [carried, reward]);

test('the tea tin runs out after round 9, and buying tea restocks the next cup', async ({ page, problems }) => {
  await openGame(page, '&seed=21');
  await toShortage(page, { teaCash: 45 });
  const carried = (await gameState(page)).sugarLeft;
  await expect(page.locator('#hudStatus')).toHaveText('THE TEA SHORTAGE');
  await expect(page.locator('#teaCash')).toHaveText('45');
  await expect(page.locator('[data-errand="buy"]')).toBeEnabled();
  await page.keyboard.press('Digit1');
  await expect(page.locator('#hudStatus')).toHaveText('DEFEND THE RIM');
  await expect(page.locator('#errandOffer')).toBeHidden();
  await expect(page.locator('#teaCash')).toHaveText('25');
  await expect(page.locator('#roundNum')).toHaveText('10');
  await expect(page.locator('#sugarCount')).toHaveText(String(await nextSugar(page, carried, 1)));
  expect(problems).toEqual([]);
});

test('without enough Tea Cash, buying is unavailable but the game carries on', async ({ page, problems }) => {
  await openGame(page, '&seed=22');
  await toShortage(page, { teaCash: 15 });
  const carried = (await gameState(page)).sugarLeft;
  await expect(page.locator('[data-errand="buy"]')).toBeDisabled();
  await expect(page.locator('[data-errand="buy"] small')).toContainText('Needs 20');
  await page.keyboard.press('Digit1');
  expect((await gameState(page)).phase).toBe('shortage');
  await page.locator('[data-errand="skip"]').click();
  await expect(page.locator('#roundNum')).toHaveText('10');
  await expect(page.locator('#sugarCount')).toHaveText(String(await nextSugar(page, carried)));
  expect(problems).toEqual([]);
});

test('Auto Steam can be switched on with a keyboard, and says so', async ({ page, problems }) => {
  await openGame(page, '&mode=chill');
  await page.locator('#menuBtn').click();
  await page.locator('#teaBreak summary').nth(3).click();
  await expect(page.locator('#autoSteamBtn')).toHaveText('Auto Steam: off');
  await page.locator('#autoSteamBtn').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#autoSteamBtn')).toHaveText('Auto Steam: on');
  await page.locator('#closeBreak').click();
  await expect(page.locator('#game')).toBeFocused();
  await page.locator('#mainBtn').click();
  await expect(page.locator('#hudAuto')).toHaveText('AUTO STEAM');
  await page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    s.spawnTimer = Infinity;
    s.enemies.push({ angle: s.angle, radius: 120, home: 40, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1, backwash: 0 });
  });
  await expect.poll(async () => (await gameState(page)).kills).toBe(1);
  // The choice is remembered.
  await page.reload();
  await page.waitForFunction(() => window.__TEACUP__?.game);
  await page.locator('#menuBtn').click();
  await page.locator('#teaBreak summary').nth(3).click();
  await expect(page.locator('#autoSteamBtn')).toBeVisible();
  await expect(page.locator('#autoSteamBtn')).toHaveText('Auto Steam: on');
  expect(problems).toEqual([]);
});
