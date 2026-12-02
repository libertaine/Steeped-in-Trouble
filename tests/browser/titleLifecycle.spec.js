import { expect, openGame, test } from './fixtures.js';
import { angularError, ORIENTATION_TOLERANCE } from './angles.js';

test('D1 reproduction: Pause Menu, resume, Space fires instead of reopening Tea Break', { tag: '@smoke' }, async ({ page, problems }) => {
  await openGame(page);
  await page.keyboard.press('Enter');
  await page.locator('#menuBtn').click();
  await page.locator('#closeBreak').click();
  await page.keyboard.press('Space');
  await expect(page.locator('#teaBreak')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__TEACUP__.game.state.shots.length)).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('production title waits for an explicit gesture and each Enter advances one screen', { tag: '@smoke' }, async ({ page, problems }) => {
  await page.goto('./');
  const title = page.locator('#arcadeSplash');
  const instructions = page.locator('#instructionOverlay');
  await expect(page.locator('#titleContinueBtn')).toBeEnabled();
  await expect(title).toBeVisible();
  await expect(instructions).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(title).toBeVisible();
  await page.waitForTimeout(3200);
  await expect(title).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator('#titleInstructionsBtn')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#titleContinueBtn')).toBeFocused();
  await page.keyboard.down('Enter');
  await expect(title).toBeHidden();
  await expect(instructions).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
  await expect(instructions).toBeVisible();
  await expect(page.locator('#hudStatus')).toHaveText('READY TO BREW');
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await expect(instructions).toBeHidden();
  await expect(page.locator('#hudStatus')).toHaveText('DEFEND THE RIM');
  expect(problems).toEqual([]);
});

test('complete welcome and Tea Break flow uses browser keyboard and pointer input', { tag: '@smoke' }, async ({ page, problems }) => {
  await openGame(page, '&seed=42', { onboarding: true });
  await expect(page.locator('#titleContinueBtn')).toBeEnabled();
  await expect(page.locator('#arcadeSplash')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#instructionOverlay')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  const state = () => page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    return { angle: s.angle, shots: s.shots.filter((shot) => !shot.sugar).length, milk: s.milkLeft, sugar: s.sugarLeft };
  });
  for (const key of ['ArrowLeft', 'ArrowRight', 'a', 'd']) {
    const before = await state();
    await page.keyboard.down(key);
    await expect.poll(async () => angularError((await state()).angle, before.angle)).toBeGreaterThan(ORIENTATION_TOLERANCE);
    await page.keyboard.up(key);
  }
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state()).shots).toBeGreaterThan(0);
  const supplies = await state();
  await page.keyboard.press('q');
  await expect.poll(async () => (await state()).milk).toBe(supplies.milk - 1);
  await page.keyboard.press('s');
  await expect.poll(async () => (await state()).sugar).toBe(supplies.sugar - 1);
  await expect.poll(async () => (await state()).shots).toBe(0);
  await page.locator('#menuBtn').click();
  await page.getByText('Controls & Settings', { exact: true }).click();
  await page.locator('#breakControlsBtn').click();
  await expect(page.locator('#instructionOverlay')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#teaBreak')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'paused');
  await page.locator('#closeBreak').click();
  await expect(page.locator('#game')).toBeFocused();
  // The earlier steam expired, so a new shot demonstrates fresh input.
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state()).shots).toBeGreaterThan(0);
  await expect(page.locator('#teaBreak')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  expect(problems).toEqual([]);
});

test('title and instructions isolate held steam and steering until release', { tag: '@smoke' }, async ({ page, problems }) => {
  await openGame(page, '', { onboarding: true });
  const snapshot = () => page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    return { phase: s.phase, angle: s.angle, time: s.time, shots: s.shots.length };
  });
  const before = await snapshot();
  await page.keyboard.down('Space');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(250);
  expect(await snapshot()).toEqual(before);
  await page.locator('#titleContinueBtn').click();
  await page.keyboard.down('Space');
  await page.keyboard.down('ArrowRight');
  await page.locator('#overlayPrimaryBtn').click();
  // Starting Cup 1 initializes the spoon's angle; compare after that action.
  const cupAngle = (await snapshot()).angle;
  await page.keyboard.down('Space');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__TEACUP__.game.state.shots.length)).toBe(0);
  expect(angularError((await snapshot()).angle, cupAngle)).toBeLessThan(ORIENTATION_TOLERANCE);
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__TEACUP__.game.state.shots.length)).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

for (const exit of ['click', 'Enter', 'Escape', 'controls']) {
  test(`D1: Tea Break ${exit} restores cup focus and fresh steam`, async ({ page, problems }) => {
    await openGame(page, '');
    await page.keyboard.press('Enter');
    await page.evaluate(() => { window.__TEACUP__.game.state.spawnTimer = Infinity; });
    await page.locator('#menuBtn').click();
    if (exit === 'controls') {
      await page.getByText('Controls & Settings', { exact: true }).click();
      await page.locator('#breakControlsBtn').click();
      await page.keyboard.press('Enter');
      await expect(page.locator('#teaBreak')).toBeVisible();
      await expect(page.locator('#breakControlsBtn')).toBeFocused();
      await expect(page.locator('body')).toHaveAttribute('data-phase', 'paused');
    }
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('Space');
    if (exit === 'Escape') await page.keyboard.press('Escape');
    else if (exit === 'Enter') {
      await page.locator('#closeBreak').focus();
      await page.keyboard.press('Enter');
    } else await page.locator('#closeBreak').click();
    await expect(page.locator('#game')).toBeFocused();
    const spoonAngle = () => page.evaluate(() => window.__TEACUP__.game.state.angle);
    const angle = await spoonAngle();
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('Space');
    await page.waitForTimeout(100);
    expect(angularError(await spoonAngle(), angle)).toBeLessThan(ORIENTATION_TOLERANCE);
    expect(await page.evaluate(() => window.__TEACUP__.game.state.shots.length)).toBe(0);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.up('Space');
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => window.__TEACUP__.game.state.shots.length)).toBeGreaterThan(0);
    await expect(page.locator('#teaBreak')).toBeHidden();
    await page.keyboard.press('p');
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'paused');
    await page.keyboard.press('p');
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
    for (const key of ['ArrowLeft', 'ArrowRight', 'a', 'd']) {
      const start = await spoonAngle();
      await page.keyboard.down(key);
      await expect.poll(async () => angularError(await spoonAngle(), start)).toBeGreaterThan(ORIENTATION_TOLERANCE);
      await page.keyboard.up(key);
    }
    // Deliberate keyboard navigation still gives a button native activation.
    await page.locator('#game').focus();
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab');
      if (await page.locator('#menuBtn').evaluate((button) => button === document.activeElement)) break;
    }
    await expect(page.locator('#menuBtn')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('#teaBreak')).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test('Back to cup restores Enter in ready and gameover phases', async ({ page, problems }) => {
  await openGame(page);
  for (const phase of ['ready', 'gameover']) {
    await page.evaluate((phase) => { window.__TEACUP__.game.state.phase = phase; }, phase);
    await page.locator('#menuBtn').click();
    await expect(page.locator('#closeBreak')).toHaveText('Back to cup');
    await page.locator('#closeBreak').click();
    await expect(page.locator('#game')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
    await expect(page.locator('#teaBreak')).toBeHidden();
  }
  expect(problems).toEqual([]);
});
