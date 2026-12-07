// DECK-R1A presentation treatments (research): A stays the default, B folds the
// header into a compact tray, C moves the HUD into the table's corners during
// play. One HUD implementation: C re-parents the same nodes and returns them.
import { expect, openGame, test } from './fixtures.js';
import { mockController } from './controller.js';

const A = 0, MENU = 9, DOWN = 13, RIGHT = 15;
const DECK = { width: 1280, height: 800 };
const KEY = 'steeped-in-trouble:r1a-layout';
const phase = (page, value) => expect(page.locator('body')).toHaveAttribute('data-phase', value);
const corners = (page, value) => expect(page.locator('body')).toHaveAttribute('data-corners', value);
const canvasBox = (page) => page.locator('#game').boundingBox();
const glyph = (page, selector) => page.locator(selector).evaluate((el) => getComputedStyle(el, '::after').content);
const hudOrder = (page) => page.evaluate(() => [...document.querySelectorAll('.hud-top [id], .hud-top .resource-condition, .hud-top .resource-progress')]
  .map((el) => el.id || el.className));
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function focusWithPad(page, pad, selector) {
  const target = page.locator(selector).first();
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((element) => document.activeElement === element)) return;
    await pad.press(DOWN);
  }
  await expect(target).toBeFocused();
}

/** Finish the current cup with a real steam shot, as the regression suites do. */
async function finishCup(page) {
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const s = game.state;
    s.current = null;
    s.kills = s.target - 1;
    s.enemies.push({ kind: 'leaf', angle: s.angle, radius: 200, home: 40, speed: 0, wiggle: 0, shifted: true, size: 10, alpha: 1, backwash: 0 });
    s.shotCooldown = 0;
    game.fireSteam();
  });
  await phase(page, 'reading');
}

test('treatment A is the default and the comparison controls stay hidden without ?compare', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  await page.addInitScript((key) => localStorage.setItem(key, 'c'), KEY);
  await openGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'a');
  await expect(page.locator('#titleLayoutBtn')).toBeHidden();
  await expect(page.locator('#layoutSelect')).toBeHidden();
  await page.keyboard.press('Enter');
  await phase(page, 'playing');
  await expect(page.locator('#r1aCorners')).toBeHidden();
  await expect(page.locator('body')).not.toHaveAttribute('data-corners', 'on');
  expect(problems).toEqual([]);
});

test('?compare offers the treatment on the title and in Tea Break, and remembers it', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  await openGame(page, '&compare', { onboarding: true });
  const button = page.locator('#titleLayoutBtn');
  await expect(button).toHaveText('Layout: A · Current');
  await button.click();
  await expect(button).toHaveText('Layout: B · Expanded cup');
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'c');
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe('c');
  await page.reload();
  await page.waitForFunction(() => window.__TEACUP__?.game);
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'c');
  await page.evaluate(() => window.__TEACUP__.layout.set('b'));
  await expect(page.locator('#layoutSelect')).toHaveValue('b');
  expect(problems).toEqual([]);
});

test('C on a Steam Deck screen: corners in play, the same nodes back in the tray between cups', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  const pad = await mockController(page);
  await openGame(page, '&layout=c&seed=7');
  const before = await hudOrder(page);
  await pad.press(DOWN);
  await expect(page.locator('body')).toHaveAttribute('data-input-source', 'gamepad');
  // Starting by controller is covered by controller.spec.js; here the cup only needs to begin.
  await page.evaluate(() => window.__TEACUP__.game.confirm());
  await phase(page, 'playing');
  await corners(page, 'on');
  await expect(page.locator('[data-slot="bl"] #resource0')).toBeVisible();
  await expect(page.locator('[data-slot="br"] #resource1')).toBeVisible();
  await expect(page.locator('[data-slot="tl"] #resourceScore')).toBeVisible();
  await expect(page.locator('[data-slot="tr"] .resource-progress')).toBeVisible();
  expect(await glyph(page, '#resource0')).toBe('"L2"');
  expect(await glyph(page, '#resource1')).toBe('"X"');
  await expect(page.locator('.r1a-steam .pad-only')).toBeVisible();
  // The cup fills the height and nothing visible covers it.
  const box = await canvasBox(page);
  expect(box.height).toBeGreaterThan(780);
  for (const selector of ['[data-slot="tl"]', '[data-slot="tr"]', '[data-slot="bl"]', '[data-slot="br"]', 'header']) {
    const card = await page.locator(selector).boundingBox();
    const cx = box.x + (451 / 790) * box.height, cy = box.y + (400 / 790) * box.height, rim = (273 * 1.16 / 790) * box.height;
    const dx = Math.max(card.x - cx, 0, cx - (card.x + card.width)), dy = Math.max(card.y - cy, 0, cy - (card.y + card.height));
    expect(Math.hypot(dx, dy), `${selector} clears the rim`).toBeGreaterThan(rim);
  }
  // Tea Break over the same table, by controller.
  await pad.press(MENU);
  await phase(page, 'paused');
  await expect(page.locator('#closeBreak')).toBeFocused();
  await corners(page, 'on');
  await pad.press(MENU);
  await phase(page, 'playing');
  await finishCup(page);
  await corners(page, 'off');
  await expect(page.locator('#r1aCorners')).toBeHidden();
  expect(await hudOrder(page)).toEqual(before);
  expect(problems).toEqual([]);
});

test('C keyboard glyphs, and the tray on narrower 4:3 screens', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  await openGame(page, '&layout=c');
  await page.keyboard.press('Enter');
  await phase(page, 'playing');
  await corners(page, 'on');
  expect(await glyph(page, '#resource0')).toBe('"Q"');
  expect(await glyph(page, '#resource1')).toBe('"E"');
  await expect(page.locator('.r1a-steam .key-only')).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await corners(page, 'off');
  await expect(page.locator('.hud-top #resource0')).toBeVisible();
  await page.setViewportSize(DECK);
  await corners(page, 'on');
  expect(problems).toEqual([]);
});

test('B enlarges the cup at 1280x800 without the tray touching the header buttons', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  await openGame(page, '&layout=a');
  await page.keyboard.press('Enter');
  await phase(page, 'playing');
  const a = await canvasBox(page);
  await page.evaluate(() => window.__TEACUP__.layout.set('b'));
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'b');
  await expect.poll(async () => (await canvasBox(page)).height).toBeGreaterThan(a.height * 1.1);
  const tray = await page.locator('#resourceStrip').boundingBox();
  for (const selector of ['#menuBtn', '#headerSoundBtn']) {
    const button = await page.locator(selector).boundingBox();
    expect(overlaps(tray, button), `${selector} is clear of the tray`).toBe(false);
  }
  expect(problems).toEqual([]);
});

test('a controller alone reaches the treatment switch on the title and in Tea Break', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  const pad = await mockController(page);
  await openGame(page, '&compare', { onboarding: true });
  await focusWithPad(page, pad, '#titleLayoutBtn');
  await pad.press(A);
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'b');
  await expect(page.locator('#titleLayoutBtn')).toBeFocused();
  await focusWithPad(page, pad, '#titleContinueBtn');
  await pad.press(A);
  await focusWithPad(page, pad, '#overlayPrimaryBtn');
  await pad.press(A);
  await phase(page, 'playing');
  await pad.press(MENU);
  await phase(page, 'paused');
  await focusWithPad(page, pad, '#teaBreak details:nth-of-type(4) summary');
  await pad.press(A);
  await focusWithPad(page, pad, '#layoutSelect');
  await pad.press(RIGHT);
  await expect(page.locator('#layoutSelect')).toHaveValue('c');
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'c');
  await pad.press(MENU);
  await phase(page, 'playing');
  await corners(page, 'on');
  expect(problems).toEqual([]);
});
