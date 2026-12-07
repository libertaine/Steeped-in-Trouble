import { expect, test } from '@playwright/test';
import { openTable, readTable } from '../qualification/tabletop-browser.js';
import { mockController } from './controller.js';

async function directHits(page, count) {
  await page.evaluate((count) => {
    const { game } = window.__TEACUP__;
    const { leaf, step } = window.__tabletopTest;
    const { state } = game;
    state.spawnTimer = 1000;
    state.angle = -Math.PI / 2;
    for (let hit = 0; hit < count; hit++) {
      state.shotCooldown = 0;
      state.enemies.push(leaf(state.angle));
      game.fireSteam();
      step();
    }
  }, count);
}

async function manualHit(page, fire, twin = false) {
  await page.evaluate((twin) => {
    const { state } = window.__TEACUP__.game;
    state.spawnTimer = 1000;
    state.shotCooldown = 0;
    state.angle = -Math.PI / 2;
    state.enemies.push(window.__tabletopTest.leaf(state.angle));
    if (twin) {
      state.modifiers.twinSteam = true;
      state.enemies.push(window.__tabletopTest.leaf(state.angle));
    }
  }, twin);
  await fire();
  await page.evaluate(() => window.__tabletopTest.step());
}

const steps = ({ events }) => events.filter(({ type }) => type === 'precisionHit').map(({ streak }) => streak);
const labels = ({ badges }) => [...new Set(badges.map(({ text }) => text))];

test('R2 taps build Precision and trigger Saucer Carom through the production simulation', async ({ page }) => {
  const pad = await mockController(page);
  await openTable(page, { isMobile: false });
  const fire = () => pad.press(7);
  await manualHit(page, fire);
  await manualHit(page, fire);
  const precision = await readTable(page);
  expect(steps(precision)).toEqual([1, 2]);
  expect(labels(precision)).toEqual(['Single · 2']);
  await page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    const { step } = window.__tabletopTest;
    step(230);
    s.spawnTimer = 0;
    step(30);
    const [partner, lead] = s.enemies.slice(-2);
    s.enemies = [partner, lead];
    Object.assign(partner, { radius: 180, speed: 0 });
    Object.assign(lead, { radius: 180, speed: 0 });
    Object.assign(s, { angle: lead.angle, shotCooldown: 0, spawnTimer: 1000 });
  });
  await fire();
  await page.evaluate(() => window.__tabletopTest.step(22));
  const carom = await readTable(page);
  expect(carom.events.filter((event) => event.type === 'saucerCarom')).toHaveLength(1);
  expect(steps(carom)).toEqual([1, 2, 3]);
});

test('Precision Streaks advances tiers, pulses, breaks on a miss and starts over', async ({ page, isMobile }) => {
  const { fire, errors } = await openTable(page, { isMobile });
  await manualHit(page, fire);
  expect(labels(await readTable(page))).toEqual([]);
  await manualHit(page, fire);
  expect(labels(await readTable(page))).toEqual(['Single · 2']);

  await directHits(page, 4);
  const duet = await readTable(page);
  expect(labels(duet)).toEqual(['Duet · 6']);
  expect(steps(duet)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(duet.pulses.length).toBeGreaterThan(0);
  if (isMobile) {
    expect([...new Set(duet.pulses)]).toEqual([2]);
    expect(Math.max(...duet.scales)).toBeGreaterThan(1.16);
  } else {
    expect(Math.max(...duet.pulses)).toBeGreaterThan(2);
  }
  await page.evaluate(() => { window.__TEACUP__.game.state.shotCooldown = 0; });
  await fire();
  await page.evaluate(() => window.__tabletopTest.step(45));
  const missed = await readTable(page);
  if (isMobile) expect(missed.badges).toEqual([]);
  else {
    expect(missed.badges.length).toBeGreaterThan(0);
    expect(missed.badges.every(({ alpha }) => alpha > 0 && alpha < 1)).toBe(true);
  }
  await page.evaluate(() => window.__tabletopTest.step(45));
  expect(labels(await readTable(page))).toEqual([]);
  await manualHit(page, fire);
  expect(steps(await readTable(page)).at(-1)).toBe(1);
  await manualHit(page, fire);
  expect(labels(await readTable(page))).toEqual(['Single · 2']);
  expect(errors).toEqual([]);
});

test('Precision Streaks schedules four Cadence notes and gives a live warning precedence', async ({ page, isMobile }) => {
  const { errors } = await openTable(page, { isMobile, sound: true });
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const { state } = game;
    const { leaf, step } = window.__tabletopTest;
    state.spawnTimer = 1000;
    state.kills = state.target - 1;
    state.enemies.push(leaf(state.angle));
    game.fireSteam();
    step();
    step(600);
    if (state.offer) game.chooseUpgrade(0);
    else game.primaryAction();
  });
  await expect.poll(() => page.evaluate(() => window.__TEACUP__.game.state.round)).toBe(2);
  await directHits(page, 15);
  expect(labels(await readTable(page))).toEqual(['Trio · 15']);
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const { leaf, step, notes } = window.__tabletopTest;
    const { state } = game;
    function hit() {
      state.shotCooldown = 0;
      state.enemies.push(leaf(state.angle));
      game.fireSteam();
      step();
    }
    notes.length = 0;
    hit();
    const darter = leaf(Math.PI / 2, 95);
    darter.dart = { stage: 'waiting', at: 90, warn: 1, distance: 20, time: 0 };
    state.enemies.push(darter);
    step(1);
    hit();
  });
  const cadence = await readTable(page);
  expect(labels(cadence)).toEqual(['Cadence · 17']);
  expect(steps(cadence).slice(-2)).toEqual([16, 17]);
  expect(cadence.events.some(({ type }) => type === 'dartWarn')).toBe(true);
  const harmonies = [...Map.groupBy(cadence.notes.filter(({ shape }) => shape === 'sine'), ({ at }) => at).values()];
  const arrival = harmonies.find((notes) => notes.map(({ hz }) => hz).join(',') === '523.25,659.25,783.99,1046.5');
  expect(arrival).toHaveLength(4);
  expect(arrival.every(({ stops }) => stops.length === 2 && stops[1] === null)).toBe(true);
  expect(cadence.notes.some(({ shape, hz }) => shape === 'triangle' && hz === 1100)).toBe(true);
  expect(harmonies.some((notes) => notes.map(({ hz }) => hz).join(',') === '523.25,698.46,880')).toBe(false);
  expect(errors).toEqual([]);
});

test('Saucer Carom combines with Precision and preserves direct Steam rewards', async ({ page, isMobile }) => {
  const { fire, errors } = await openTable(page, { isMobile, sound: true });
  await directHits(page, 1);
  await page.evaluate(() => {
    const { state } = window.__TEACUP__.game;
    const { step } = window.__tabletopTest;
    step(230);
    state.spawnTimer = 0;
    step(30);
  });
  const linked = await readTable(page);
  expect(linked.markers).toBeGreaterThanOrEqual(2);
  expect(linked.links).toContainEqual({ width: 2, dash: [4, 6], alpha: 1 });
  const before = await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const { state } = game;
    const [partner, lead] = state.enemies.slice(-2);
    state.enemies = [partner, lead];
    // Leave the live link intact and bring its targets into one short shot window.
    Object.assign(partner, { radius: 180, speed: 0 });
    Object.assign(lead, { radius: 180, speed: 0 });
    state.angle = lead.angle;
    state.shotCooldown = 0;
    state.spawnTimer = 1000;
    state.clouds.push({ angle: partner.angle, time: 2, duration: 2, spread: 1, drift: 0 });
    return {
      score: state.score, teaCash: state.teaCash, milk: state.milkLeft, sugar: state.sugarLeft,
      directScore: Math.round(window.__TEACUP__.config.scoring.steamKill * state.modifiers.scoreMultiplier),
    };
  });
  await fire();
  await page.evaluate(() => window.__tabletopTest.step(22));
  const result = await page.evaluate(() => {
    const { state } = window.__TEACUP__.game;
    return {
      kills: state.kills, steamKills: state.roundStats.steamKills, milkKills: state.roundStats.milkKills,
      volleys: state.roundStats.volleys, score: state.score, teaCash: state.teaCash,
      milk: state.milkLeft, sugar: state.sugarLeft, enemies: state.enemies.length,
    };
  });
  expect(result).toEqual({
    kills: 3, steamKills: 2, milkKills: 1, volleys: 2, score: before.score + 2 * before.directScore,
    teaCash: before.teaCash, milk: before.milk, sugar: before.sugar, enemies: 0,
  });
  const combined = await readTable(page);
  expect(steps(combined)).toEqual([1, 2]);
  expect(labels(combined)).toEqual(['Single · 2']);
  expect(combined.markers).toBe(0);
  expect(combined.links.some(({ width, dash }) => width === 3 && dash.length === 0)).toBe(true);
  expect(combined.events.filter(({ type }) => type === 'kill').map(({ by }) => by)).toEqual([undefined, undefined, 'carom']);
  expect(combined.notes.some(({ shape, hz }) => shape === 'triangle' && hz === 659.25)).toBe(true);
  expect(errors).toEqual([]);
});

test('Saucer Carom suppresses an urgent link and an expired link leaves its partner', async ({ page, isMobile }) => {
  const { fire, errors } = await openTable(page, { isMobile });
  await page.evaluate(() => {
    const { state } = window.__TEACUP__.game;
    const { leaf, step } = window.__tabletopTest;
    state.spawnTimer = 1000;
    step(230);
    state.enemies.push(leaf(Math.PI / 2, 225));
    state.spawnTimer = 0;
    step(30);
  });
  expect((await readTable(page)).markers).toBe(0);
  expect(await page.evaluate(() => window.__TEACUP__.game.state.enemies.length)).toBe(2);
  await page.evaluate(() => {
    const { state } = window.__TEACUP__.game;
    // With pressure gone, use the next real arrival and its partner.
    state.enemies = [];
    state.spawnTimer = 0;
    window.__tabletopTest.step(30);
    const [partner, lead] = state.enemies.slice(-2);
    partner.speed = 0;
    lead.speed = 0;
    state.angle = lead.angle;
    state.spawnTimer = 1000;
  });
  expect((await readTable(page)).markers).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => window.__tabletopTest.step(145));
  const ending = await readTable(page);
  expect(ending.markers).toBeGreaterThanOrEqual(2);
  if (isMobile) expect(ending.links).toContainEqual({ width: 2, dash: [2, 6], alpha: 1 });
  else expect(ending.links.some(({ alpha }) => alpha > 0 && alpha < 1)).toBe(true);
  await page.evaluate(() => window.__tabletopTest.step(65));
  expect((await readTable(page)).markers).toBe(0);
  await fire();
  await page.evaluate(() => window.__tabletopTest.step(45));
  const expired = await readTable(page);
  expect(expired.events.filter(({ type }) => type === 'kill')).toHaveLength(1);
  expect(expired.events.some(({ type }) => type === 'saucerCarom')).toBe(false);
  expect(await page.evaluate(() => window.__TEACUP__.game.state.enemies.length)).toBe(1);
  expect(errors).toEqual([]);
});

test('Precision Streaks qualifies manual Steam in Chill', async ({ page, isMobile }) => {
  const { fire, errors } = await openTable(page, { isMobile, mode: 'chill' });
  await expect(page.locator('#hudMode')).toHaveText('CHILL MODE');
  await manualHit(page, fire);
  await manualHit(page, fire, true);
  const chill = await readTable(page);
  expect(steps(chill)).toEqual([1, 2]);
  expect(labels(chill)).toEqual(['Single · 2']);
  expect(chill.events.filter(({ type }) => type === 'kill')).toHaveLength(3);
  expect(errors).toEqual([]);
});
