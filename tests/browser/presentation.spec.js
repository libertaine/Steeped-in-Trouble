// DECK-R1B production responsive presentation: Immersive Tabletop corners on
// wide landscape viewports, compact tray fallback on narrower screens and
// between cups, controller-first Multishot/X terminology, and zero research UI.
import { expect, openGame, test } from './fixtures.js';
import { mockController } from './controller.js';

const A = 0, MENU = 9, DOWN = 13;
const DECK = { width: 1280, height: 800 };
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

test('no research treatment selectors ship in production and ?compare / ?layout are ignored', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  await openGame(page, '&compare&layout=a', { onboarding: true });
  await expect(page.locator('#titleLayoutBtn')).toHaveCount(0);
  await expect(page.locator('#layoutSelect')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveAttribute('data-layout', /.+/);
  expect(await page.evaluate(() => 'layout' in window.__TEACUP__)).toBe(false);
  await page.locator('#titleContinueBtn').click();
  await page.locator('#overlayPrimaryBtn').click();
  await phase(page, 'playing');
  await corners(page, 'on');
  expect(problems).toEqual([]);
});

test('Immersive Tabletop is default at 1280x800 with controller indicators and stable settling reading', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  const pad = await mockController(page);
  await openGame(page, '&seed=7');
  const before = await hudOrder(page);
  await pad.press(DOWN);
  await expect(page.locator('body')).toHaveAttribute('data-input-source', 'gamepad');
  await page.evaluate(() => window.__TEACUP__.game.confirm());
  await phase(page, 'playing');
  await corners(page, 'on');
  await expect(page.locator('[data-slot="bl"] #resource0')).toBeVisible();
  await expect(page.locator('[data-slot="br"] #resource1')).toBeVisible();
  await expect(page.locator('[data-slot="tl"] #resourceScore')).toBeVisible();
  await expect(page.locator('[data-slot="tr"] .resource-progress')).toBeVisible();
  await expect(page.locator('#resource1 .resource-label')).toHaveText('Multishot');
  expect(await glyph(page, '#resource0')).toBe('"L2"');
  expect(await glyph(page, '#resource1')).toBe('"X"');
  await expect(page.locator('.tabletop-steam .pad-only')).toBeVisible();
  await expect(page.locator('.tabletop-steam .steam-action')).toBeVisible();
  const box = await canvasBox(page);
  expect(box.height).toBeGreaterThan(790);
  for (const selector of ['[data-slot="tl"]', '[data-slot="tr"]', '[data-slot="bl"]', '[data-slot="br"]', 'header']) {
    const card = await page.locator(selector).boundingBox();
    const cx = box.x + (451 / 790) * box.height, cy = box.y + (400 / 790) * box.height, rim = (273 * 1.16 / 790) * box.height;
    const dx = Math.max(card.x - cx, 0, cx - (card.x + card.width)), dy = Math.max(card.y - cy, 0, cy - (card.y + card.height));
    expect(Math.hypot(dx, dy), `${selector} clears the rim`).toBeGreaterThan(rim);
  }
  await pad.press(MENU);
  await phase(page, 'paused');
  await expect(page.locator('#closeBreak')).toBeFocused();
  await corners(page, 'on');
  await pad.press(MENU);
  await phase(page, 'playing');
  await finishCup(page);
  // During the 3.3 s settling-reading ceremony, the table stays steady (no double shift).
  await expect(page.locator('body')).toHaveAttribute('data-reading-ready', 'false');
  await corners(page, 'on');
  expect((await canvasBox(page)).height).toBeCloseTo(box.height, 0);
  // Once the reading card opens, corners return cleanly to the compact tray in original DOM order.
  await page.evaluate(() => { window.__TEACUP__.game.state.readingTime = 10; });
  await expect(page.locator('body')).toHaveAttribute('data-reading-ready', 'true');
  await corners(page, 'off');
  await expect(page.locator('#tabletopCorners')).toBeHidden();
  expect(await hudOrder(page)).toEqual(before);
  expect(problems).toEqual([]);
});

test('controller uses Multishot/X while keyboard preserves Sugar/E across all surfaces', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  const pad = await mockController(page);
  await openGame(page, '&seed=7', { onboarding: true });
  await pad.press(A);
  await expect(page.locator('.overlay-controls-table')).toContainText('Fire multishot');
  await expect(page.locator('.overlay-notes')).toContainText('Multishot (X) fires a seven-lane burst.');
  await pad.press(A);
  await phase(page, 'playing');
  await expect(page.locator('#resource1 .resource-label')).toHaveText('Multishot');
  await expect(page.locator('#resource1')).toHaveAccessibleName('Multishot: 1 available, 2 normal capacity');
  await pad.press(MENU);
  await focusWithPad(page, pad, '#teaBreak details:nth-of-type(4) summary');
  await pad.press(A);
  await expect(page.locator('#activeControls')).toContainText('X fires Multishot.');
  await expect(page.locator('#teaBreak .keyrow').nth(3)).toContainText('Multishot: seven-lane burst');
  await expect(page.locator('[data-controls-note="precision"]')).toContainText('R2 Steam');
  await pad.press(MENU);
  // Switching back to keyboard immediately restores Sugar/Q/E everywhere.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('body')).toHaveAttribute('data-input-source', 'keyboard');
  await expect(page.locator('#resource1 .resource-label')).toHaveText('Sugar');
  expect(await glyph(page, '#resource0')).toBe('"Q"');
  expect(await glyph(page, '#resource1')).toBe('"E"');
  await expect(page.locator('.tabletop-steam .key-only')).toBeVisible();
  await finishCup(page);
  await page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    Object.assign(s, { readingTime: 10, teaCash: 50, offer: null });
  });
  await expect(page.locator('[data-supply="sugar"]')).toContainText('+Sugar · 25 Cash');
  await pad.press(DOWN);
  await expect(page.locator('[data-supply="sugar"]')).toContainText('+Multishot · 25 Cash');
  expect(problems).toEqual([]);
});

test('narrow and 3:2/4:3 viewports fall back cleanly to the compact tray without clipping or overflow', async ({ page, problems }) => {
  await openGame(page, '&seed=7');
  await page.keyboard.press('Enter');
  await phase(page, 'playing');
  for (const [width, height] of [[1200, 800], [1024, 768], [960, 540], [800, 600]]) {
    await page.setViewportSize({ width, height });
    await corners(page, 'off');
    await expect(page.locator('.hud-top #resource0')).toBeVisible();
    const check = await page.evaluate(() => {
      const strip = document.querySelector('#resourceStrip').getBoundingClientRect();
      const progress = document.querySelector('#resourceProgress').getBoundingClientRect();
      const margin = document.querySelector('#spillMargin');
      const buttons = ['#menuBtn', '#headerSoundBtn'].map((s) => document.querySelector(s).getBoundingClientRect());
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        progressInside: progress.top >= strip.top && progress.bottom <= strip.bottom + 1,
        marginFull: margin.scrollWidth <= margin.clientWidth + 1,
        clearOfHeader: buttons.every((b) => strip.right <= b.left + 1 || strip.bottom <= b.top + 1),
      };
    });
    expect(check, `${width}x${height}`).toEqual({ overflow: 0, progressInside: true, marginFull: true, clearOfHeader: true });
  }
  await page.setViewportSize(DECK);
  await corners(page, 'on');
  expect(problems).toEqual([]);
});

test('Immersive Tabletop scales across native, scaled 16:10 handheld, and desktop resolutions without cup overlap', async ({ page, problems }) => {
  const pad = await mockController(page);
  await openGame(page, '&seed=7');
  await pad.press(A);
  await phase(page, 'playing');
  await page.evaluate(() => { window.__TEACUP__.game.state.spawnTimer = Infinity; });
  for (const [width, height] of [[1024, 640], [960, 600], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    await corners(page, 'on');
    await expect(page.locator('#resource1 .resource-label')).toHaveText('Multishot');
    expect(await glyph(page, '#resource0'), `${width}x${height} L2 glyph`).toBe('"L2"');
    expect(await glyph(page, '#resource1'), `${width}x${height} X glyph`).toBe('"X"');
    const box = await canvasBox(page);
    expect(box.height, `${width}x${height} full height`).toBeGreaterThan(height - 12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const header = await page.locator('header').boundingBox();
    const tl = await page.locator('[data-slot="tl"]').boundingBox();
    const tr = await page.locator('[data-slot="tr"]').boundingBox();
    const bl = await page.locator('[data-slot="bl"]').boundingBox();
    const br = await page.locator('[data-slot="br"]').boundingBox();
    expect(overlaps(header, tr), `${width}x${height} header clear of TR`).toBe(false);
    expect(overlaps(tl, bl), `${width}x${height} TL clear of BL`).toBe(false);
    expect(overlaps(tr, br), `${width}x${height} TR clear of BR`).toBe(false);
    for (const [name, card] of [['tl', tl], ['tr', tr], ['bl', bl], ['br', br]]) {
      const cx = box.x + (451 / 790) * box.height, cy = box.y + (400 / 790) * box.height, rim = (273 * 1.16 / 790) * box.height;
      const dx = Math.max(card.x - cx, 0, cx - (card.x + card.width)), dy = Math.max(card.y - cy, 0, cy - (card.y + card.height));
      expect(Math.hypot(dx, dy), `${width}x${height} ${name} clears rim`).toBeGreaterThan(rim);
    }
  }
  expect(problems).toEqual([]);
});

test('Hot Chocolate Havoc switches the action chip to Flames and boss warnings alert in corners', async ({ page, problems }) => {
  await page.setViewportSize(DECK);
  const pad = await mockController(page);
  await openGame(page, '&seed=7');
  await pad.press(A);
  await phase(page, 'playing');
  await page.evaluate(() => {
    const g = window.__TEACUP__.game;
    Object.assign(g.state, { phase: 'reading', readingTime: 10, offer: null, havocDue: true, grindDue: false, shortageDue: false });
    g.primaryAction();
    g.primaryAction();
  });
  await phase(page, 'chocolate');
  await corners(page, 'on');
  await expect(page.locator('.tabletop-steam .flame-action')).toBeVisible();
  await expect(page.locator('.tabletop-steam .steam-action')).toBeHidden();
  await expect(page.locator('#resourceGuidance')).toContainText('Hold R2: flames');
  await page.evaluate(() => {
    const g = window.__TEACUP__.game;
    Object.assign(g.state, { phase: 'reading', readingTime: 10, offer: null, havocDue: false, grindDue: true, shortageDue: false });
    g.primaryAction();
    g.primaryAction();
    g.state.grind.attack = { kind: 'pressure', stage: 'warn', time: 0, length: 1.5, lanes: [0, 1, 2], pattern: 'wedge', milked: false, reach: 0 };
  });
  await phase(page, 'grind');
  await corners(page, 'on');
  await expect(page.locator('#tabletopCorners')).toHaveAttribute('data-alert', 'true');
  await expect(page.locator('#resourceGuidance')).toContainText('Dodge glowing lanes');
  expect(problems).toEqual([]);
});
