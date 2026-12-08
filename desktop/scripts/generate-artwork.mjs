import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const icon = await readFile(new URL('../../public/favicon.svg', import.meta.url));
const hero = await readFile(new URL('../../public/title-hero.svg', import.meta.url));
const assets = new URL('../assets/', import.meta.url);
await mkdir(new URL('steam/', assets), { recursive: true });
const browser = await chromium.launch();
const asImage = (svg) => `data:image/svg+xml;base64,${svg.toString('base64')}`;

async function capture(filename, width, height, content, omitBackground = false) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(content, { waitUntil: 'load' });
  await page.screenshot({ path: fileURLToPath(new URL(filename, assets)), omitBackground });
  await page.close();
}

const iconImage = `<body style="margin:0"><img style="width:100vw;height:100vh" src="${asImage(icon)}" alt=""></body>`;
try {
  await capture('icon-256.png', 256, 256, iconImage, true);
  await capture('icon-512.png', 512, 512, iconImage, true);
  for (const [name, width, height] of [
    ['cover-landscape', 920, 430], ['cover-portrait', 600, 900], ['hero', 3840, 1240], ['logo', 1280, 720],
  ]) {
    const logo = name === 'logo';
    const title = name === 'hero' ? '' : '<h1>Steeped <em>in</em> Trouble</h1>';
    const art = logo ? '' : `<img src="${asImage(hero)}" alt="">`;
    await capture(`steam/${name}-${width}x${height}.png`, width, height,
      `<style>
        *{box-sizing:border-box}
        body{margin:0;width:100vw;height:100vh;display:flex;flex-direction:${height > width ? 'column' : 'row'};
          justify-content:center;align-items:center;gap:3vmin;padding:6vmin;color:#f4e7c9;
          background:${logo ? 'transparent' : 'radial-gradient(ellipse at 65% 55%,#435144,#201913 73%)'}}
        h1{text-align:center;font:700 ${logo ? 102 : Math.min(width, height) * .115}px Georgia,serif;
          letter-spacing:-.04em;line-height:.94;text-transform:uppercase;margin:0;
          max-width:${logo || height > width ? '85vw' : '37vw'};text-shadow:0 .055em .12em #201913}
        em{color:#d8b677;font-weight:400}
        img{width:${height > width ? '86vw' : '48vw'};max-height:87vh;object-fit:contain}
      </style>${title}${art}`, logo);
  }
} finally {
  await browser.close();
}
