import { expect, gameState, openGame, test } from './fixtures.js';
import legacy from '../fixtures/pot-0.27.1.json' with { type: 'json' };
import { mockController } from './controller.js';

// Permanent release browser coverage for the four-boss BOSS-R2 integration:
// Maestro Kettleby, The Great Steepini, enhanced Daily Grind and Mycelium
// Manager rematches, counterattacks, Manager Agenda persistence (Arcade vs
// Chill), 45/70 Hybrid Ladder & M4 scheduling, escalating rewards, pause/resume,
// reduced motion, and Schema 7 -> Schema 8 localStorage save migration.

/** Finish cup 1 cleanly and launch any boss at any rung through the real reading hand-off. */
async function enterBoss(page, { boss, rung = 1, debut = rung === 1, round = 20 } = {}, confirm = () => page.keyboard.press('Enter')) {
  await confirm();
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
  await page.evaluate(({ boss, rung, debut, round }) => {
    const s = window.__TEACUP__.game.state;
    const chapter = boss === 'grind' && debut ? 1 : boss === 'manager' && debut ? 2 : 3;
    Object.assign(s, {
      round, heat: Math.min(20, round - 1), offer: null, havocDue: false, shortageDue: false,
      progress: { chapter, starts: [1, 6, 11].slice(0, chapter) },
      grindAfter: boss === 'grind' && debut ? round : null,
      lastGrind: chapter >= 2 ? 5 : 0,
      managerAfter: boss === 'manager' && debut ? round : null,
      lastManager: chapter >= 3 ? 10 : 0,
      grindDue: boss === 'grind',
      managerDue: boss === 'manager',
      bossDue: { boss, rung, debut },
      readingTime: 10,
    });
  }, { boss, rung, debut, round });
  await expect(page.locator('#mainBtn')).toBeEnabled();
  await confirm();
}

for (const boss of ['grind', 'manager', 'kettle', 'magician']) {
  test(`controller A transitions and R2 counterattack against ${boss}`, async ({ page, problems }, info) => {
    const pad = await mockController(page);
    await openGame(page, '&seed=1001&mode=arcade');
    await enterBoss(page, { boss, rung: 2 }, () => pad.press(0));
    const stage = () => page.evaluate((boss) => {
      const s = window.__TEACUP__.game.state;
      return (s[boss] ?? s.boss)?.stage;
    }, boss);
    await expect.poll(stage).toBe('intro');
    await info.attach('boss-intro', { body: await page.screenshot(), contentType: 'image/png' });
    await pad.press(0);
    await expect.poll(stage).toBe('fight');
    const hp = await page.evaluate((boss) => {
      const { game } = window.__TEACUP__;
      const s = game.state;
      const actor = s[boss] ?? s.boss;
      const { update } = game;
      game.update = () => {};
      window.__stepDeckBoss = (count) => { for (let i = 0; i < count; i++) update(1 / 60); };
      const angle = -Math.PI / 2;
      Object.assign(s, { shotCooldown: 0, angle });
      const target = { id: 999, angle, radius: 190, home: 90, speed: 0, backwash: 0, alpha: 1, shifted: true, spin: 0 };
      if (boss === 'grind') {
        actor.attackTimer = 1e6;
        actor.valve = { lane: 8, from: 8, stage: 'turning', time: 0, length: 1e6 };
        actor.beans = [{ ...target, gold: true }];
      } else if (boss === 'manager') {
        Object.assign(actor, { rootTimer: 1e6, memoTimer: 1e6, meetingTimer: 0 });
        update(1 / 60);
        s.angle = angle + actor.plus.envelope.lane * Math.PI / 8;
      } else if (boss === 'kettle') {
        actor.whistle = { bar: 3, lanes: [15, 0, 1, 2, 3], spout: 0, open: true, corked: false,
          stage: 'count', reach: 84, struck: false, time: 1 };
      } else {
        for (let i = 0; i < 200 && actor.trick.stage !== 'shuffle'; i++) update(1 / 60);
        actor.projectiles.push({ ...target, kind: 'marked', wait: 0 });
      }
      return actor.health;
    }, boss);
    await pad.press(7);
    const result = await page.evaluate(({ boss, hp }) => {
      window.__stepDeckBoss(45);
      const s = window.__TEACUP__.game.state;
      const actor = s[boss] ?? s.boss;
      const tally = boss === 'grind' ? actor.plus.tally.returned : boss === 'manager' ? actor.plus.tally.cancelled
        : boss === 'kettle' ? actor.tally.corks : actor.tally.peeks;
      const damage = hp - actor.health;
      actor.left = 0.001;
      window.__stepDeckBoss(120);
      return { tally, damage };
    }, { boss, hp });
    expect(result).toEqual({ tally: 1, damage: { grind: 4, manager: 6, kettle: 8, magician: 5 }[boss] });
    await expect.poll(stage).toBe('outro');
    await pad.press(0);
    await expect(page.locator('#roundNum')).toHaveText('21');
    expect(problems).toEqual([]);
  });
}

test('Maestro Kettleby plays through intro, note and Cork counter, pause/resume and escalating victory', { tag: '@smoke' }, async ({ page, problems }) => {
  await openGame(page, '&seed=1001&mode=arcade');
  await enterBoss(page, { boss: 'kettle', rung: 2, debut: false });
  await expect(page.locator('#hudStatus')).toHaveText('THE ORCHESTRA IS TUNING');
  await expect(page.locator('#roundNum')).toHaveText('20½');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hudStatus')).toHaveText(/^MAESTRO KETTLEBY · \d+s$/);
  await expect(page.locator('#resourceProgressLabel')).toContainText('Maestro’s composure');

  // Pause & resume preserves encounter state.
  await page.keyboard.press('p');
  await expect(page.locator('#hudStatus')).toHaveText('PAUSED');
  const frozen = await page.evaluate(() => window.__TEACUP__.game.state.boss.left);
  await page.waitForTimeout(220);
  expect(await page.evaluate(() => window.__TEACUP__.game.state.boss.left)).toBe(frozen);
  await page.keyboard.press('p');
  await expect(page.locator('#hudStatus')).toHaveText(/^MAESTRO KETTLEBY/);

  // Cork counterattack deals 8 damage and cancels whistle.
  const corkResult = await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const k = game.state.boss;
    k.whistle = { bar: 3, lanes: [15, 0, 1, 2, 3], spout: 0, open: true, corked: false, stage: 'count', reach: 84, struck: false, time: 1 };
    game.state.angle = -Math.PI / 2;
    game.state.shotCooldown = 0;
    const before = k.health;
    game.fireSteam();
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    return { corked: k.whistle.corked, dealt: before - k.health, corks: k.tally.corks };
  });
  expect(corkResult).toEqual({ corked: true, dealt: 8, corks: 1 });

  // Finish Kettleby Rung 2 -> 10 Tea Cash settled once; return cleanly to cup 21.
  const cashBefore = (await gameState(page)).teaCash;
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const k = game.state.boss;
    k.health = 1;
    k.pos = 0;
    k.planned = 1;
    k.notes = [{ beat: 1, lane: 0, pitch: 72, state: 'lit' }];
    game.state.angle = -Math.PI / 2;
    game.state.shotCooldown = 0;
    game.fireSteam();
    for (let i = 0; i < 60 && k.stage === 'fight'; i++) game.update(1 / 60);
  });
  await expect(page.locator('#hudStatus')).toHaveText('STANDING OVATION');
  expect((await gameState(page)).teaCash - cashBefore).toBe(10);
  await page.waitForFunction(() => window.__TEACUP__.game.state.boss?.time >= 1.65);
  await page.keyboard.press('Enter');
  await expect(page.locator('#roundNum')).toHaveText('21');
  expect(await page.evaluate(() => window.__TEACUP__.game.state.bossBook.kettle.wins)).toBe(1);
  expect((await gameState(page)).teaCash - cashBefore).toBe(10);
  expect(problems).toEqual([]);
});

test('The Great Steepini plays through cup guess, bow punish, marked-card counter, and escape without losing a cup', async ({ page, problems }) => {
  await openGame(page, '&seed=1001&mode=arcade');
  await enterBoss(page, { boss: 'magician', rung: 2 });
  await expect(page.locator('#hudStatus')).toHaveText('LADIES AND GENTLEMEN…');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hudStatus')).toHaveText(/^THE GREAT STEEPINI · \d+s$/);
  await expect(page.locator('#resourceProgressLabel')).toContainText('Steepini’s mystique');

  // Return marked card for 5 damage + Gerald peek, then guess Gerald's cup for 10 damage.
  const outcome = await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const s = game.state;
    const m = s.boss;
    for (let i = 0; i < 200 && m.trick.stage !== 'shuffle'; i++) game.update(1 / 60);
    m.projectiles.push({
      id: 999, kind: 'marked', angle: -Math.PI / 2, radius: 190, home: 90,
      speed: 0, wait: 0, backwash: 0, alpha: 1, shifted: true, spin: 0,
    });
    s.angle = -Math.PI / 2;
    s.shotCooldown = 0;
    const hpStart = m.health;
    game.fireSteam();
    for (let i = 0; i < 45; i++) game.update(1 / 60);
    const afterCard = hpStart - m.health;

    for (let i = 0; i < 450 && m.trick.stage !== 'guess'; i++) game.update(1 / 60);
    const lane = m.slots[m.cups[m.gerald].slot];
    s.angle = -Math.PI / 2 + lane * Math.PI / 8;
    s.shotCooldown = 0;
    const beforeGuess = m.health;
    game.fireSteam();
    for (let i = 0; i < 40; i++) game.update(1 / 60);
    return { afterCard, peeks: m.tally.peeks, guessDamage: beforeGuess - m.health, right: m.tally.right };
  });
  expect(outcome).toEqual({ afterCard: 5, peeks: 1, guessDamage: 10, right: 1 });

  // Escape leaves cups and Tea Cash untouched.
  const beforeEscape = await gameState(page);
  await page.evaluate(() => { window.__TEACUP__.game.state.boss.left = 0.05; });
  await expect(page.locator('#hudStatus')).toHaveText('AND NOW HE VANISHES');
  const afterEscape = await gameState(page);
  expect(afterEscape.lives).toBe(beforeEscape.lives);
  expect(afterEscape.teaCash).toBe(beforeEscape.teaCash);
  await page.waitForFunction(() => window.__TEACUP__.game.state.boss?.time >= 1.65);
  await page.keyboard.press('Enter');
  await expect(page.locator('#roundNum')).toHaveText('21');
  expect(await page.evaluate(() => window.__TEACUP__.game.state.bossBook.magician.escapes)).toBe(1);
  expect(problems).toEqual([]);
});

test('Daily Grind Return to Sender and Rung 3 Tea Cash reward work in browser', async ({ page, problems }) => {
  await openGame(page, '&seed=1001&mode=arcade');
  await enterBoss(page, { boss: 'grind', rung: 3, debut: false, round: 50 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#hudStatus')).toHaveText(/^THE DAILY GRIND · \d+s$/);
  const cashBefore = (await gameState(page)).teaCash;

  const returned = await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const g = game.state.grind;
    g.attackTimer = 1e6;
    g.valve = { lane: 8, from: 8, stage: 'turning', time: 0, length: 1e6 };
    g.beans = [{ id: 1, angle: -Math.PI / 2, radius: 190, home: 88, speed: 0, backwash: 0, alpha: 1, shifted: true, spin: 0, gold: true }];
    game.state.angle = -Math.PI / 2;
    game.state.shotCooldown = 0;
    const before = g.health;
    game.fireSteam();
    for (let i = 0; i < 40; i++) game.update(1 / 60);
    return { dealt: before - g.health, returned: g.plus.tally.returned };
  });
  expect(returned).toEqual({ dealt: 4, returned: 1 });

  // Finish Rung 3 -> 12 Tea Cash.
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const g = game.state.grind;
    g.health = 1;
    g.valve = { lane: 0, from: 0, stage: 'open', time: 0, length: 10 };
    game.state.angle = -Math.PI / 2;
    game.state.shotCooldown = 0;
    game.fireSteam();
  });
  await expect(page.locator('#hudStatus')).toHaveText('ORDER UP');
  expect((await gameState(page)).teaCash - cashBefore).toBe(12);
  expect(problems).toEqual([]);
});

for (const [mode, expectWave2] of [['arcade', true], ['chill', false]]) {
  test(`Mycelium Manager Rung 3 Reply All keeps the expected Agenda waves in ${mode}`, async ({ page, problems }) => {
    await openGame(page, `&seed=1001&mode=${mode}`);
    await enterBoss(page, { boss: 'manager', rung: 3, debut: false, round: 50 });
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.__TEACUP__.game.state.mode)).toBe(mode);
    const result = await page.evaluate(() => {
      const { game } = window.__TEACUP__;
      const m = game.state.manager;
      Object.assign(m, { rootTimer: 1e6, memoTimer: 1e6, meetingTimer: 0 });
      game.update(1 / 60);
      const lane = m.plus.envelope.lane;
      game.state.angle = -Math.PI / 2 + lane * Math.PI / 8;
      game.state.shotCooldown = 0;
      game.fireSteam();
      for (let i = 0; i < 45; i++) game.update(1 / 60);
      return {
        cancelled: m.plus.tally.cancelled,
        agendaPersisted: m.plus.tally.agendaPersisted,
        meetingWave: m.meeting?.wave ?? null,
      };
    });
    expect(result.cancelled).toBe(1);
    expect(result.agendaPersisted).toBe(expectWave2 ? 1 : 0);
    expect(result.meetingWave).toBe(expectWave2 ? 2 : null);
    expect(problems).toEqual([]);
  });
}

test('M4 schedules the least-recently-seen boss at the Cup 45 floor', async ({ page, problems }) => {
  await openGame(page, '&seed=4040&mode=arcade');
  await page.keyboard.press('Enter');
  await page.evaluate(() => {
    const { game } = window.__TEACUP__;
    const s = game.state;
    Object.assign(s, {
      round: 45, progress: { chapter: 3, starts: [1, 6, 11] },
      grindAfter: null, lastGrind: 30, managerAfter: null, lastManager: 34,
      havocAfter: null, lastHavoc: 44,
    });
    for (const [boss, last] of [['magician', 26], ['grind', 30], ['manager', 34], ['kettle', 37]]) {
      Object.assign(s.bossBook[boss], { wins: 1, appearances: 1, last });
    }
    s.bossBook.lastBoss = 37;
    s.current = null;
    s.spawnTimer = 1e6;
    s.kills = s.target - 1;
    s.enemies = [{ angle: -Math.PI / 2, radius: 200, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1 }];
    s.angle = -Math.PI / 2;
    s.shotCooldown = 0;
    game.fireSteam();
  });
  await page.waitForFunction(() => window.__TEACUP__.game.state.phase === 'reading');
  expect(await page.evaluate(() => window.__TEACUP__.game.state.bossDue))
    .toEqual({ boss: 'magician', rung: 3, debut: false });
  expect(problems).toEqual([]);
});

test('a released Schema 7 pot resumes its pending Grind rematch at Rung 2', async ({ page, problems }) => {
  const saved = legacy.checkpoints.pendingRematch;
  const raw = JSON.stringify(saved);
  await page.addInitScript((pot) => localStorage.setItem('steeped-in-trouble:pot-save', pot), raw);
  await openGame(page);
  await expect(page.locator('#mainBtn')).toHaveText('CONTINUE YOUR POT');
  await page.locator('#mainBtn').click();
  const migrated = await page.evaluate(() => {
    const s = window.__TEACUP__.game.state;
    return {
      round: s.round, score: s.score, teaCash: s.teaCash, chapter: s.progress.chapter,
      bossDue: s.bossDue, grindWins: s.bossBook.grind.wins, managerApp: s.bossBook.manager.appearances,
      kettleApp: s.bossBook.kettle.appearances, magicianApp: s.bossBook.magician.appearances,
    };
  });
  // Cup 41 is below the authorized Arcade Rung 3 floor.
  expect(migrated).toEqual({
    round: saved.state.round, score: saved.state.score, teaCash: saved.state.teaCash, chapter: 3,
    bossDue: { boss: 'grind', rung: 2, debut: false }, grindWins: 1, managerApp: 1 + saved.state.managerVisits,
    kettleApp: 0, magicianApp: 0,
  });
  expect(await page.evaluate(() => localStorage.getItem('steeped-in-trouble:pot-save'))).toBe(raw);
  await page.locator('[data-choice="0"]').click();
  await expect.poll(() => page.evaluate(() => window.__TEACUP__.game.state.grind?.plus?.rung)).toBe(2);
  expect(problems).toEqual([]);
});

test('reduced-motion Kettleby R4 and Steepini R3 render cleanly without errors', async ({ page, problems }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [boss, rung] of [['kettle', 4], ['magician', 3]]) {
    await openGame(page, '&seed=1001&mode=arcade');
    await enterBoss(page, { boss, rung, debut: false, round: 70 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => window.__TEACUP__.game.state.phase)).toBe('boss');
    await page.evaluate(() => localStorage.removeItem('steeped-in-trouble:pot-save'));
  }
  expect(problems).toEqual([]);
});
