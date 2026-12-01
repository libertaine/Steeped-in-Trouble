export async function checkpointRound(page) {
  await page.evaluate(() => {
    const g = window.__TEACUP__.game, s = g.state;
    if (s.phase === 'ready') g.primaryAction();
    s.spawnTimer = 1000; s.current = null; s.modifiers.laneDrift = false; s.kills = s.target - 1;
    s.enemies = [{ angle: s.angle, radius: 180, speed: 0, wiggle: 0, shifted: false, size: 10, alpha: 1 }];
    s.shots = [{ angle: s.angle, radius: 180, speed: 0, sugar: false, veer: 0, golden: false }];
    g.update(1 / 120);
  });
  await page.waitForFunction(() => localStorage.getItem('steeped-in-trouble:pot-save'));
}
