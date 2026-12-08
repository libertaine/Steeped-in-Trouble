// DECK-R1B temporary LAN host for physical Steam Deck acceptance of the
// integrated production candidate.
//
// Serves the frozen production dist/ directory read-only under the production
// base path (/Steeped-in-Trouble/). The Gamepad API requires a secure context,
// so the acceptance URL is HTTPS with a temporary self-signed certificate; the
// plain HTTP port redirects to HTTPS with no query parameters added.
//
// node lan-server.mjs --root <dist> --cert <cert.pem> --key <key.pem>
//   [--host 0.0.0.0] [--https 4444] [--http 4081] [--log <requests.jsonl>]

import console from 'node:console';
import process from 'node:process';
import { createServer as createHttps } from 'node:https';
import { createServer as createHttp } from 'node:http';
import { createReadStream, readFileSync, appendFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { URL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const root = resolve(args.root ?? 'dist');
const host = args.host ?? '0.0.0.0';
const httpsPort = Number(args.https ?? 4444);
const httpPort = Number(args.http ?? 4081);
const log = args.log ? resolve(args.log) : null;
const diagLog = log ? join(dirname(log), 'deck-check.jsonl') : null;
const BASE = '/Steeped-in-Trouble/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg',
};

const DIAG_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>DECK-R1B Physical Viewport &amp; Controller Check</title>
<style>
  body { margin: 0; padding: 18px; background: #14261f; color: #f4ebd4; font: 600 16px/1.45 ui-monospace, monospace; }
  h1 { margin: 0 0 10px; font: 700 22px/1.2 Georgia, serif; color: #f8de9c; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
  button, a { padding: 10px 16px; border: 2px solid #c9a659; border-radius: 8px; background: #214135; color: #fbf3de; font: 700 16px/1.2 ui-monospace, monospace; text-decoration: none; cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
  .card { padding: 12px 14px; border: 1.5px solid #b5914a; border-radius: 8px; background: #1b342b; }
  .card h2 { margin: 0 0 6px; font: 700 15px/1.2 Georgia, serif; color: #f8de9c; }
  pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-size: 14px; }
  .ok { color: #8ef0b8; } .warn { color: #ffcf73; } .bad { color: #ff9c8a; }
</style></head><body>
<h1>DECK-R1B Steam Deck Viewport &amp; Controller Diagnostic</h1>
<div class="bar">
  <button id="fsBtn" type="button">1. Enter Fullscreen</button>
  <button id="sendBtn" type="button">2. Send Snapshot Now</button>
  <a href="/Steeped-in-Trouble/">Open Game</a>
  <span id="status" class="warn">Collecting...</span>
</div>
<div class="grid">
  <div class="card"><h2>Viewport / Zoom / DPR</h2><pre id="vp"></pre></div>
  <div class="card"><h2>Treatment C Breakpoint Check</h2><pre id="bp"></pre></div>
  <div class="card"><h2>Pointer / Touch / Storage</h2><pre id="pt"></pre></div>
  <div class="card"><h2>Controller / Gamepad API (press A)</h2><pre id="gp"></pre></div>
</div>
<script>
let lastPadEvent = null, sentPad = false;
function hasPrimaryTouch() {
  if (matchMedia('(pointer: coarse)').matches) return true;
  if (matchMedia('(pointer: fine)').matches || matchMedia('(pointer: none)').matches || matchMedia('(any-pointer: fine)').matches) return false;
  return (navigator.maxTouchPoints || 0) > 0;
}
function snapshot(reason) {
  const w = innerWidth, h = innerHeight, aspect = +(w / Math.max(1, h)).toFixed(4);
  const gutter = +((w - h * 920 / 790) / 2).toFixed(1);
  const pads = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean).map((p) => ({
    index: p.index, id: p.id, mapping: p.mapping, connected: p.connected,
    buttons: p.buttons.length, axes: p.axes.length,
    pressed: p.buttons.map((b, i) => (b.pressed || b.value >= 0.5 ? i : -1)).filter((i) => i >= 0),
  }));
  const storage = {};
  for (const k of ['steeped-in-trouble:onscreen-controls', 'steeped-in-trouble:controls', 'steeped-in-trouble:mode', 'steeped-in-trouble:sound']) {
    try { storage[k] = localStorage.getItem(k); } catch { storage[k] = 'unavailable'; }
  }
  const primaryTouch = hasPrimaryTouch();
  const onscreenPref = storage['steeped-in-trouble:onscreen-controls'] || 'auto';
  const r1aCornerQuery = matchMedia('(orientation: landscape) and (min-height: 560px) and (min-aspect-ratio: 3/2)').matches;
  const r1bEligible = w > h && h >= 560 && gutter >= 164;
  return {
    reason,
    ua: navigator.userAgent,
    isSecureContext,
    fullscreen: !!document.fullscreenElement,
    inner: { w, h, aspect },
    outer: { w: outerWidth, h: outerHeight },
    screen: { w: screen.width, h: screen.height, availW: screen.availWidth, availH: screen.availHeight },
    dpr: devicePixelRatio,
    visualViewport: visualViewport ? { w: +visualViewport.width.toFixed(1), h: +visualViewport.height.toFixed(1), scale: visualViewport.scale } : null,
    media: {
      landscape: matchMedia('(orientation: landscape)').matches,
      minH560: matchMedia('(min-height: 560px)').matches,
      minAspect3_2: matchMedia('(min-aspect-ratio: 3/2)').matches,
      minW1000: matchMedia('(min-width: 1000px)').matches,
      minW800: matchMedia('(min-width: 800px)').matches,
      pointerCoarse: matchMedia('(pointer: coarse)').matches,
      pointerFine: matchMedia('(pointer: fine)').matches,
      anyCoarse: matchMedia('(any-pointer: coarse)').matches,
      anyFine: matchMedia('(any-pointer: fine)').matches,
    },
    maxTouchPoints: navigator.maxTouchPoints || 0,
    hasPrimaryTouch: primaryTouch,
    onscreenPref,
    storage,
    gutterPx: gutter,
    r1aCornerQuery,
    r1bEligible,
    pads,
    lastPadEvent,
  };
}
function render(s) {
  document.getElementById('vp').textContent =
    'inner:  ' + s.inner.w + ' x ' + s.inner.h + ' (aspect ' + s.inner.aspect + ')\\n' +
    'outer:  ' + s.outer.w + ' x ' + s.outer.h + '\\n' +
    'screen: ' + s.screen.w + ' x ' + s.screen.h + ' (avail ' + s.screen.availW + 'x' + s.screen.availH + ')\\n' +
    'dpr:    ' + s.dpr + ' | vv.scale: ' + (s.visualViewport ? s.visualViewport.scale : 'n/a') + '\\n' +
    'visualViewport: ' + (s.visualViewport ? s.visualViewport.w + ' x ' + s.visualViewport.h : 'n/a') + '\\n' +
    'fullscreen: ' + s.fullscreen + ' | secureContext: ' + s.isSecureContext;
  document.getElementById('bp').textContent =
    'side gutter: ' + s.gutterPx + ' px (R1B needs >= 164 px)\\n' +
    'height >= 560: ' + s.media.minH560 + ' | width >= 1000 (glyphs): ' + s.media.minW1000 + '\\n' +
    'R1A c9df264 (3:2 & >=560): ' + s.r1aCornerQuery + '\\n' +
    'R1B df34d09 (gutter>=164): ' + s.r1bEligible;
  document.getElementById('pt').textContent =
    'pointer coarse/fine: ' + s.media.pointerCoarse + ' / ' + s.media.pointerFine + '\\n' +
    'any-pointer coarse/fine: ' + s.media.anyCoarse + ' / ' + s.media.anyFine + '\\n' +
    'maxTouchPoints: ' + s.maxTouchPoints + ' | hasPrimaryTouch: ' + s.hasPrimaryTouch + '\\n' +
    'onscreen-controls pref: ' + s.onscreenPref + '\\n' +
    'storage: ' + JSON.stringify(s.storage);
  document.getElementById('gp').textContent =
    'connected pads: ' + s.pads.length + '\\n' +
    (s.pads.length ? s.pads.map((p) => '#' + p.index + ' ' + p.mapping + ' (' + p.buttons + 'b/' + p.axes + 'a) ' + p.id + ' pressed=[' + p.pressed.join(',') + ']').join('\\n') : 'NONE DETECTED YET (press A on controller)') + '\\n' +
    'lastPadEvent: ' + JSON.stringify(s.lastPadEvent);
}
async function report(reason) {
  const s = snapshot(reason);
  render(s);
  try {
    const r = await fetch('/deck-check-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    document.getElementById('status').textContent = r.ok ? 'Sent to PC (' + reason + ')' : 'Post failed ' + r.status;
    document.getElementById('status').className = r.ok ? 'ok' : 'bad';
  } catch (e) {
    document.getElementById('status').textContent = 'Error: ' + e.message;
    document.getElementById('status').className = 'bad';
  }
}
document.getElementById('fsBtn').addEventListener('click', () => document.documentElement.requestFullscreen?.().catch(() => {}));
document.getElementById('sendBtn').addEventListener('click', () => report('manual'));
addEventListener('resize', () => report('resize'));
document.addEventListener('fullscreenchange', () => setTimeout(() => report('fullscreenchange'), 150));
addEventListener('gamepadconnected', () => report('gamepadconnected'));
function poll() {
  const pads = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean);
  for (const p of pads) {
    const pressed = p.buttons.map((b, i) => (b.pressed || b.value >= 0.5 ? i : -1)).filter((i) => i >= 0);
    if (pressed.length) {
      lastPadEvent = { id: p.id, mapping: p.mapping, pressed };
      if (!sentPad) { sentPad = true; report('pad-press'); }
      else render(snapshot('pad-poll'));
    }
  }
  requestAnimationFrame(poll);
}
report('load');
requestAnimationFrame(poll);
</script></body></html>`;

function record(entry) {
  if (!log) return;
  appendFileSync(log, `${JSON.stringify({ time: new Date().toISOString(), ...entry })}\n`);
}

function resolveFile(pathname) {
  if (!pathname.startsWith(BASE)) return null;
  let relative = decodeURIComponent(pathname.slice(BASE.length));
  if (relative === '' || relative.endsWith('/')) relative += 'index.html';
  const file = normalize(join(root, relative));
  if (file !== root && !file.startsWith(root + sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

function serve(req, res) {
  const url = new URL(req.url, 'https://placeholder');
  const remote = req.socket.remoteAddress;
  if (req.method === 'POST' && url.pathname === '/deck-check-report') {
    let body = '';
    req.on('data', (chunk) => { if (body.length < 32768) body += chunk; });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body);
        if (diagLog) appendFileSync(diagLog, `${JSON.stringify({ time: new Date().toISOString(), remote, ...parsed })}\n`);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"ok":true}');
      } catch {
        res.writeHead(400).end('Bad JSON');
      }
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    record({ remote, method: req.method, path: url.pathname, status: 405 });
    return;
  }
  if (url.pathname === '/deck-check' || url.pathname === '/deck-check/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    record({ remote, path: url.pathname, status: 200, agent: req.headers['user-agent'] });
    res.end(req.method === 'HEAD' ? undefined : DIAG_HTML);
    return;
  }
  if (url.pathname === '/' || url.pathname === BASE.slice(0, -1)) {
    res.writeHead(302, { Location: `${BASE}${url.search}`, 'Cache-Control': 'no-store' }).end();
    record({ remote, path: url.pathname, status: 302, agent: req.headers['user-agent'] });
    return;
  }
  const file = resolveFile(url.pathname);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    record({ remote, path: url.pathname, status: 404 });
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  record({
    remote, path: url.pathname, search: url.search, status: 200,
    agent: url.pathname.endsWith('.html') || url.pathname.endsWith('/') ? req.headers['user-agent'] : undefined,
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}

const secure = createHttps({ cert: readFileSync(args.cert), key: readFileSync(args.key) }, serve);
secure.listen(httpsPort, host, () => {
  console.log(`HTTPS  https://${host}:${httpsPort}${BASE}  (root ${root})`);
});

const plain = createHttp((req, res) => {
  const hostname = (req.headers.host ?? '').replace(/:\d+$/, '');
  const target = `https://${hostname}:${httpsPort}${req.url === '/' ? BASE : req.url}`;
  res.writeHead(302, { Location: target, 'Cache-Control': 'no-store' }).end();
  record({ remote: req.socket.remoteAddress, path: req.url, status: 302, redirect: target });
});
plain.listen(httpPort, host, () => console.log(`HTTP   http://${host}:${httpPort}/ -> HTTPS`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { secure.close(); plain.close(); process.exit(0); });
