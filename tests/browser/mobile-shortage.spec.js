import { expect, openGame, test } from './fixtures.js';
import { toShortage } from './errand.js';

for (const [width, height] of [[393, 851], [851, 393], [768, 1024], [1024, 768]]) {
  test('shortage choices tap and fit at ' + width + '×' + height, async ({ page, problems }, info) => {
    await page.setViewportSize({ width, height });
    for (const choice of ['buy', 'skip']) {
      await openGame(page, '&seed=21');
      await toShortage(page, { teaCash: 45 });
      await expect(page.locator('#errandOffer button')).toHaveCount(2);
      const button = page.locator('[data-errand="' + choice + '"]');
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();
      const bounds = await button.boundingBox();
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      if (choice === 'buy') await page.screenshot({ path: info.outputPath('shortage.png'), scale: 'css' });
      await button.tap();
      await expect(page.locator('#roundNum')).toHaveText('10');
      await expect(page.locator('#teaCash')).toHaveText(choice === 'buy' ? '25' : '45');
    }
    expect(problems).toEqual([]);
  });
}
