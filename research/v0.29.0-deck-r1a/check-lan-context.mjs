// Does a LAN address expose the Gamepad API? Plain HTTP on a non-loopback
// address is not a secure context; HTTPS is, even with a self-signed
// certificate the visitor has accepted (modelled here by ignoreHTTPSErrors).
//
// node check-lan-context.mjs <lan-ip> <http-port> <https-port> <out.json>
// Expects a static server on both ports (see lan-server.mjs). The plain port
// redirects to HTTPS, so the HTTP case is measured on a raw server started here.

/* global navigator, window */
import console from 'node:console';
import process from 'node:process';
import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';

const [ip, , httpsPort, out] = process.argv.slice(2);
const raw = createServer((req, res) => res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>probe</title>'));
await new Promise((done) => raw.listen(0, '0.0.0.0', done));
const rawPort = raw.address().port;

const cases = [
  ['plain-http-lan', `http://${ip}:${rawPort}/`],
  ['https-self-signed-lan', `https://${ip}:${httpsPort}/Steeped-in-Trouble/`],
];
const rows = [];
for (const [engineName, engine] of [['chromium', chromium], ['firefox', firefox]]) {
  const browser = await engine.launch();
  try {
    for (const [name, url] of cases) {
      const context = await browser.newContext({ ignoreHTTPSErrors: true });
      const page = await context.newPage();
      await page.goto(url);
      rows.push({ engine: engineName, version: browser.version(), case: name, url, ...(await page.evaluate(() => ({
        isSecureContext: window.isSecureContext,
        getGamepads: typeof navigator.getGamepads,
        callable: (() => { try { return Array.isArray([...navigator.getGamepads()]); } catch (error) { return String(error); } })(),
      }))) });
      await context.close();
    }
  } finally { await browser.close(); }
}
raw.close();
await writeFile(out, JSON.stringify(rows, null, 2));
console.table(rows.map(({ engine, case: name, isSecureContext, getGamepads, callable }) => ({ engine, name, isSecureContext, getGamepads, callable })));
