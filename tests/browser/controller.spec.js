import { expect, openGame, test } from './fixtures.js';
import { mockController } from './controller.js';
import { checkpointRound } from './checkpoint.js';

const A = 0, B = 1, X = 2, R1 = 5, L2 = 6, R2 = 7, VIEW = 8, MENU = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const phase = (page, value) => expect(page.locator('body')).toHaveAttribute('data-phase', value);
const source = (page, value) => expect(page.locator('body')).toHaveAttribute('data-input-source', value);
const stats = (page) => page.evaluate(() => {
  const { state } = window.__TEACUP__.game;
  return { angle: state.angle, fire: state.roundStats.volleys, milk: state.roundStats.milkUses, sugar: state.roundStats.sugarUses };
});
const practice = (page) => page.evaluate(() => {
  const s = window.__TEACUP__.game.state;
  Object.assign(s, { spawnTimer: 1000, milkLeft: 3, sugarLeft: 2 });
});

async function focusWithPad(page, pad, selector) {
  const target = page.locator(selector).first();
  for (let i = 0; i < 22; i++) {
    if (await target.evaluate((element) => document.activeElement === element)) return;
    await pad.press(DOWN);
  }
  await expect(target).toBeFocused();
}

test('controller-only title, Field Guide, mode, Tea Break, high scores and title return', async ({ page, problems }) => {
  const pad = await mockController(page);
  await openGame(page, '', { onboarding: true });
  await pad.press(DOWN);
  await expect(page.locator('#titleInstructionsBtn')).toBeFocused();
  await pad.press(A);
  await expect(page.locator('#overlayPrimaryBtn')).toHaveText('PRESS A TO START');
  await expect(page.locator('.overlay-controls-table')).toContainText('R2');
  await pad.press(B);
  await expect(page.locator('#titleContinueBtn')).toBeFocused();
  await pad.press(A);
  await focusWithPad(page, pad, '#overlayModes [data-select-mode="chill"]');
  await pad.press(A);
  await expect(page.locator('body')).toHaveAttribute('data-game-mode', 'chill');
  await focusWithPad(page, pad, '#overlayPrimaryBtn');
  await pad.set({ buttons: { [A]: 1, [R2]: 1, [L2]: 1, [X]: 1 } });
  await phase(page, 'playing');
  expect(await stats(page)).toMatchObject({ milk: 0, sugar: 0, fire: 0 });
  await pad.set({ buttons: { [A]: 0, [R2]: 0, [L2]: 0, [X]: 0 } });
  await pad.press(MENU);
  await phase(page, 'paused');
  await expect(page.locator('#closeBreak')).toBeFocused();
  await expect(page.locator('#modeRecord')).toHaveText('Chill best: No record yet');
  await focusWithPad(page, pad, '#breakTitleBtn');
  await pad.press(A);
  await expect(page.locator('#titleContinueBtn')).toBeFocused();
  await pad.press(DOWN);
  await pad.press(A);
  await expect(page.locator('#overlayPrimaryBtn')).toHaveText('BACK TO TITLE (A)');
  await pad.press(B);
  await expect(page.locator('#titleInstructionsBtn')).toBeFocused();
  await pad.press(UP);
  await pad.press(A);
  await phase(page, 'playing');
  expect(problems).toEqual([]);
});

test('binary movement, manual Steam hold and release, and simultaneous single-edge power-ups', async ({ page }) => {
  const pad = await mockController(page);
  await openGame(page, '&mode=arcade&seed=42');
  await pad.press(A);
  await phase(page, 'playing');
  await practice(page);
  const start = await stats(page);
  await pad.set({ axes: { 0: 0.27 }, buttons: { [R2]: 0.21, [L2]: 0.39, [UP]: 1, [DOWN]: 1 } });
  expect(await stats(page)).toEqual(start);
  await pad.set({ axes: { 0: 0.50 }, buttons: { [R2]: 0.23, [L2]: 0.41, [X]: 1 } });
  await expect.poll(async () => (await stats(page)).fire).toBeGreaterThanOrEqual(2);
  expect(await stats(page)).toMatchObject({ milk: 1, sugar: 1 });
  expect((await stats(page)).angle).not.toBe(start.angle);
  await pad.set({ axes: { 0: 0 }, buttons: { [R2]: 0.11, [UP]: 0, [DOWN]: 0 } });
  const released = await stats(page);
  await page.waitForTimeout(260);
  expect(await stats(page)).toEqual(released);
  await pad.set({ buttons: { [L2]: 0.17, [X]: 0, [LEFT]: 1 } });
  const left = await stats(page);
  expect(left.angle).not.toBe(released.angle);
  await pad.set({ buttons: { [RIGHT]: 1, [L2]: 0.4, [X]: 1 } });
  expect(await stats(page)).toMatchObject({ milk: 2, sugar: 2 });
  const cancelled = await stats(page);
  await pad.set({});
  expect((await stats(page)).angle).toBe(cancelled.angle);
});

test('delayed discovery, input ownership, disconnect, focus loss and focus-preserving host wake', async ({ page }) => {
  const pad = await mockController(page, { present: false });
  await openGame(page, '&mode=arcade&seed=42');
  await pad.set({ connection: true, buttons: { [A]: 1, [R2]: 1 } });
  await phase(page, 'ready');
  await pad.set({ buttons: { [A]: 0, [R2]: 0 } });
  await pad.press(A);
  await phase(page, 'playing');
  await practice(page);
  await pad.set({ axes: { 0: 0.8 }, buttons: { [R2]: 1, [X]: 1 } });
  await page.mouse.move(120, 120);
  await source(page, 'gamepad');
  await page.keyboard.press('KeyE');
  await source(page, 'keyboard');
  expect((await stats(page)).sugar).toBe(1);
  const stopped = await stats(page);
  await page.waitForTimeout(250);
  expect(await stats(page)).toEqual(stopped);
  await pad.set({ axes: { 0: 0 }, buttons: { [R2]: 0, [X]: 0 } });
  await pad.set({ buttons: { [R2]: 1 } });
  await pad.set({ connection: false });
  await phase(page, 'paused');
  await pad.set({ connection: true, buttons: { [R2]: 1, [L2]: 1, [MENU]: 1 } });
  await phase(page, 'paused');
  await pad.set({ buttons: { [R2]: 0, [L2]: 0, [MENU]: 0 } });
  await pad.press(MENU);
  await phase(page, 'playing');
  expect((await stats(page)).milk).toBe(0);

  const interrupt = (event) => page.evaluate((event) => window.dispatchEvent(new Event(event)), event);
  await pad.set({ buttons: { [R2]: 1 } });
  await interrupt('blur');
  await phase(page, 'paused');
  await pad.set({ buttons: { [R2]: 0 } });
  await pad.press(MENU);
  await phase(page, 'playing');
  await pad.set({ buttons: { [R2]: 1 } });
  await interrupt('steeped:runtime-suspend');
  await phase(page, 'paused');
  expect(await page.evaluate(() => document.hasFocus())).toBe(true);
  await pad.set({ buttons: { [R2]: 0 } });
  await pad.press(MENU);
  await phase(page, 'paused');
  await interrupt('steeped:runtime-resume');
  await pad.set({});
  await pad.press(MENU);
  await phase(page, 'playing');
  await pad.set({ buttons: { [R2]: 1 } });
  await page.evaluate(() => { document.hasFocus = () => false; });
  await phase(page, 'paused');
  await pad.set({ buttons: { [R2]: 0 } });
  await page.evaluate(() => { delete document.hasFocus; });
  await pad.press(MENU);
  await phase(page, 'playing');
  // Benign wall-clock adjustments (forward or backward) must not pause active play or drop input.
  await page.evaluate(() => {
    window.__realDateNow = Date.now;
    window.__wallOffset = 5000;
    Date.now = () => window.__realDateNow() + window.__wallOffset;
  });
  await pad.set({ buttons: { [R2]: 1 } });
  const beforeWall = await stats(page);
  await phase(page, 'playing');
  await page.evaluate(() => { window.__wallOffset = -5000; });
  await pad.set({ buttons: { [R2]: 0 } });
  await phase(page, 'playing');
  await page.evaluate(() => { Date.now = window.__realDateNow; delete window.__realDateNow; delete window.__wallOffset; });
  expect((await stats(page)).fire).toBeGreaterThanOrEqual(beforeWall.fire);
});

test('a delayed pad replaces only fresh primary-touch defaults and restores keyboard prompts', async ({ page }) => {
  const pad = await mockController(page, { hybrid: true, present: false });
  await openGame(page, '', { onboarding: true });
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-game-mode', 'chill');
  await expect(body).toHaveAttribute('data-touch', 'easy');
  await pad.set({ connection: true });
  await pad.press(A);
  await expect(body).toHaveAttribute('data-game-mode', 'arcade');
  await expect(body).toHaveAttribute('data-touch', 'classic');
  await expect(body).toHaveAttribute('data-onscreen-controls', 'hidden');
  await expect(page.locator('#overlayPrimaryBtn')).toHaveText('PRESS A TO START');
  await page.keyboard.press('Tab');
  await source(page, 'keyboard');
  await expect(page.locator('.overlay-controls-table')).toContainText('SPACE');
  await expect(page.locator('#overlayPrimaryBtn')).toContainText('ENTER');
});

test.describe('hybrid touch input', () => {
  test.use({ hasTouch: true });
  test('a real touch interaction restores touch prompts and automatic buttons', async ({ page }) => {
    const pad = await mockController(page, { hybrid: true });
    await openGame(page, '', { onboarding: true });
    await pad.press(A);
    await source(page, 'gamepad');
    await expect(page.locator('#overlayTouchSummary')).toBeHidden();
    const heading = await page.locator('#instructionTitle').boundingBox();
    await page.touchscreen.tap(heading.x + heading.width / 2, heading.y + heading.height / 2);
    await source(page, 'touch');
    await expect(page.locator('#overlayTouchSummary')).toContainText('Easy Touch');
    await expect(page.locator('#overlayTouchSummary')).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-onscreen-controls', 'shown');
  });
});

test('hybrid touch capability preserves saved controls and the isolated R1 evaluation', async ({ page }) => {
  const controls = JSON.stringify({ touch: 'classic', autoSteam: true });
  const pad = await mockController(page, { hybrid: false, saves: { controls, mode: 'chill', 'onscreen-controls': 'show' } });
  await openGame(page, '&multishot=r1', { onboarding: true });
  await pad.press(A);
  await expect(page.locator('.overlay-controls-table')).toContainText('R1');
  await pad.press(A);
  await phase(page, 'playing');
  await expect(page.locator('body')).toHaveAttribute('data-game-mode', 'chill');
  await expect(page.locator('body')).toHaveAttribute('data-onscreen-controls', 'shown');
  await practice(page);
  await pad.press(X);
  expect((await stats(page)).sugar).toBe(0);
  await pad.press(R1);
  expect((await stats(page)).sugar).toBe(1);
  await page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    s.enemies.push({ kind: 'leaf', angle: s.angle, radius: 190, speed: 0, wiggle: 0, size: 10, alpha: 1 });
  });
  await expect.poll(async () => (await stats(page)).fire).toBeGreaterThan(0);
  expect(await page.evaluate(() => ({ ...window.__TEACUP__.settings(),
    stored: localStorage.getItem('steeped-in-trouble:controls'), auto: window.__TEACUP__.game.state.autoSteam,
  }))).toEqual({ touch: 'classic', autoSteam: true, stored: controls, auto: true });
  await pad.press(VIEW);
  await expect(page.locator('#headerSoundBtn')).toHaveAttribute('aria-label', 'Mute audio');
  await pad.press(VIEW);
  await expect(page.locator('#headerSoundBtn')).toHaveAttribute('aria-label', 'Unmute audio');
});

test('controller training, checkpoint continue, replace cancellation and game-over restart', async ({ page }) => {
  const pad = await mockController(page);
  await openGame(page, '&seed=42', { onboarding: true });
  await focusWithPad(page, pad, '#titleTrainingBtn');
  await pad.press(A);
  await expect(page.locator('body')).toHaveAttribute('data-training', 'true');
  await expect(page.locator('#trainingInstruction')).toContainText('left stick');
  await pad.set({ axes: { 0: -0.8 } });
  await page.waitForTimeout(310);
  await pad.set({ axes: { 0: 0.8 } });
  await expect(page.locator('#trainingHint')).toContainText('Release your controls');
  await pad.set({ axes: { 0: 0 } });
  await expect(page.locator('#trainingInstruction')).toContainText('R2');
  await pad.press(B);
  await expect(page.locator('#teaBreak')).toBeVisible();
  await pad.press(B);
  await pad.press(A);
  await phase(page, 'playing');
  await checkpointRound(page);
  await phase(page, 'reading');
  const saved = await page.evaluate(() => localStorage.getItem('steeped-in-trouble:pot-save'));
  await page.reload();
  await pad.press(A);
  await expect(page.locator('#overlayPrimaryBtn')).toHaveText('CONTINUE YOUR POT (A)');
  await focusWithPad(page, pad, '#overlayNewPotBtn');
  await pad.press(A);
  await expect(page.locator('#cancelPotBtn')).toBeFocused();
  await pad.press(B);
  expect(await page.evaluate(() => localStorage.getItem('steeped-in-trouble:pot-save'))).toBe(saved);
  await focusWithPad(page, pad, '#mainBtn');
  await pad.press(A);
  await phase(page, 'reading');
  expect(await page.evaluate(() => window.__TEACUP__.game.state.round)).toBe(JSON.parse(saved).state.round);
  await page.evaluate(() => { window.__TEACUP__.game.state.phase = 'gameover'; });
  await phase(page, 'gameover');
  await expect(page.locator('#mainBtn')).toBeFocused();
  await pad.press(B);
  await expect(page.locator('#titleContinueBtn')).toBeFocused();
  await pad.press(A);
  await pad.press(A);
  await expect(page.locator('#potConfirmation')).toBeVisible();
  await focusWithPad(page, pad, '#confirmPotBtn');
  await pad.press(A);
  await phase(page, 'playing');
});

test('a paired controller retains a Chill checkpoint’s Auto Steam when no preference was saved separately', async ({ page }) => {
  const pad = await mockController(page, { hybrid: true });
  await openGame(page, '&mode=chill&autosteam=on&seed=42');
  await pad.press(A);
  await checkpointRound(page);
  await openGame(page, '', { onboarding: true });
  await pad.press(A);
  await pad.press(A);
  await phase(page, 'reading');
  expect(await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    return [game.state.mode, game.state.autoSteam, localStorage.getItem('steeped-in-trouble:controls')];
  })).toEqual(['chill', true, null]);
});

test('controller upgrades, disabled shortage options and a day-end choice use their real commands', async ({ page }) => {
  const pad = await mockController(page);
  await openGame(page, '&mode=chill&seed=42');
  await pad.press(A);
  await checkpointRound(page);
  await page.evaluate(() => {
    const { state } = window.__TEACUP__.game;
    Object.assign(state, { offer: ['quickStir', 'sugarScoop'], readingTime: 20, shortageDue: true,
      havocDue: false, grindDue: false, managerDue: false, bossDue: null, teaCash: 0, dayPending: true });
  });
  await expect(page.locator('[data-choice="0"]')).toBeFocused();
  await expect(page.locator('[data-choice="0"] kbd')).toHaveText('A');
  await pad.set({ axes: { 0: 0.82 } });
  await expect(page.locator('[data-choice="1"]')).toBeFocused();
  await pad.set({ axes: { 0: 0 } });
  await pad.press(A);
  await phase(page, 'shortage');
  await expect(page.locator('[data-errand="buy"]')).toBeDisabled();
  await expect(page.locator('[data-errand="skip"]')).toBeFocused();
  await pad.press(LEFT);
  await expect(page.locator('[data-errand="skip"]')).toBeFocused();
  await pad.press(A);
  await phase(page, 'day');
  await expect(page.locator('[data-day="fresh"]')).toBeFocused();
  await pad.press(RIGHT);
  await expect(page.locator('[data-day="keep"]')).toBeFocused();
  await pad.press(A);
  await phase(page, 'playing');
  expect(await page.evaluate(() => window.__TEACUP__.game.state.spoon.sugarScoop)).toBe(1);
});

for (const [width, height] of [[1280, 800], [1280, 720], [1440, 900], [1920, 1080]]) {
  test(`Tea Break scroll and focus at ${width}x${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    const pad = await mockController(page);
    await openGame(page, '&mode=chill&touch=classic', { onboarding: true });
    await pad.press(A);
    await expect(page.locator('#overlayPrimaryBtn')).toBeFocused();
    await testInfo.attach('field-guide', { body: await page.screenshot(), contentType: 'image/png' });
    await pad.press(A);
    await phase(page, 'playing');
    const bounds = await page.locator('#game').boundingBox();
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    await expect(page.locator('body')).toHaveAttribute('data-corners', 'on');
    await expect(page.locator('#resource1 .resource-label')).toHaveText('Multishot');
    await expect(page.locator('.tabletop-steam .pad-only')).toBeVisible();
    await testInfo.attach('playing', { body: await page.screenshot(), contentType: 'image/png' });
    await pad.press(MENU);
    await focusWithPad(page, pad, '#teaBreak details:nth-of-type(4) summary');
    await pad.press(A);
    await focusWithPad(page, pad, '#onScreenControls');
    await pad.press(RIGHT);
    await expect(page.locator('#onScreenControls')).toHaveValue('show');
    await pad.press(LEFT);
    await expect(page.locator('#onScreenControls')).toHaveValue('auto');
    await focusWithPad(page, pad, '#autoSteamBtn');
    await pad.press(A);
    await expect(page.locator('#autoSteamBtn')).toHaveText('Auto Steam: on');
    await focusWithPad(page, pad, '#graphicsBtn');
    const clip = await page.locator('#graphicsBtn').evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dialog = document.getElementById('teaBreak');
      const viewport = dialog.getBoundingClientRect();
      return { visible: rect.top >= viewport.top && rect.bottom <= viewport.bottom && rect.bottom <= innerHeight,
        outline: getComputedStyle(node).outlineWidth, scroll: dialog.scrollTop };
    });
    expect(clip).toMatchObject({ visible: true, outline: '3px' });
    expect(clip.scroll).toBeGreaterThan(0);
    await testInfo.attach('tea-break', { body: await page.screenshot(), contentType: 'image/png' });
    await focusWithPad(page, pad, '#breakControlsBtn');
    await pad.press(A);
    await expect(page.locator('#overlayPrimaryBtn')).toHaveText('BACK TO TEA BREAK (A)');
    await pad.press(B);
    await expect(page.locator('#breakControlsBtn')).toBeFocused();
    await pad.press(MENU);
    await phase(page, 'playing');
    expect(await page.locator('#game').boundingBox()).toEqual(bounds);
  });
}
