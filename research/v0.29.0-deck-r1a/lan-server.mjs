// DECK-R1A temporary LAN host for the A/B/C presentation comparison.
//
// Serves one built directory, read only, under the production base path. The
// Gamepad API is limited to secure contexts, so the evaluation address is
// HTTPS with a temporary self-signed certificate. The plain HTTP port only
// redirects to it, so a typed http:// address still reaches a page where the
// controller works.
//
// An optional --gallery directory (build-gallery.mjs) is served at
// /r1a-gallery/: native-size A/B/C screenshots of scenes that take long to
// reach in play, such as the later bosses.
//
// node lan-server.mjs --root <dist> --cert <cert.pem> --key <key.pem>
//   [--gallery <dir>] [--host 0.0.0.0] [--https 4443] [--http 4080] [--log <requests.jsonl>]

import console from 'node:console';
import process from 'node:process';
import { createServer as createHttps } from 'node:https';
import { createServer as createHttp } from 'node:http';
import { createReadStream, readFileSync, appendFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { URL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const root = resolve(args.root ?? 'dist');
const host = args.host ?? '0.0.0.0';
const httpsPort = Number(args.https ?? 4443);
const httpPort = Number(args.http ?? 4080);
const log = args.log ? resolve(args.log) : null;
const BASE = '/Steeped-in-Trouble/';
const GALLERY = '/r1a-gallery/';
const MOUNTS = [[BASE, root], ...(args.gallery ? [[GALLERY, resolve(args.gallery)]] : [])];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg',
};

function record(entry) {
  if (!log) return;
  appendFileSync(log, `${JSON.stringify({ time: new Date().toISOString(), ...entry })}\n`);
}

function resolveFile(pathname) {
  const mount = MOUNTS.find(([prefix]) => pathname.startsWith(prefix));
  if (!mount) return null;
  const [prefix, dir] = mount;
  let relative = decodeURIComponent(pathname.slice(prefix.length));
  if (relative === '' || relative.endsWith('/')) relative += 'index.html';
  const file = normalize(join(dir, relative));
  if (file !== dir && !file.startsWith(dir + sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

function serve(req, res) {
  const url = new URL(req.url, 'https://placeholder');
  const remote = req.socket.remoteAddress;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    record({ remote, method: req.method, path: url.pathname, status: 405 });
    return;
  }
  // The bare address opens the comparison build: ?compare shows the A/B/C
  // switch on the title and in Tea Break and remembers the last choice.
  if (url.pathname === GALLERY.slice(0, -1)) {
    res.writeHead(302, { Location: GALLERY, 'Cache-Control': 'no-store' }).end();
    return;
  }
  if (url.pathname === '/' || url.pathname === BASE.slice(0, -1)) {
    res.writeHead(302, { Location: `${BASE}${url.search || '?compare'}`, 'Cache-Control': 'no-store' }).end();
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
  record({ remote, path: url.pathname, search: url.search, status: 200,
    agent: url.pathname.endsWith('.html') || url.pathname.endsWith('/') ? req.headers['user-agent'] : undefined });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}

const secure = createHttps({ cert: readFileSync(args.cert), key: readFileSync(args.key) }, serve);
secure.listen(httpsPort, host, () => {
  for (const [prefix, dir] of MOUNTS) console.log(`HTTPS  https://${host}:${httpsPort}${prefix}  (root ${dir})`);
});

const plain = createHttp((req, res) => {
  const hostname = (req.headers.host ?? '').replace(/:\d+$/, '');
  const target = `https://${hostname}:${httpsPort}${req.url === '/' ? `${BASE}?compare` : req.url}`;
  res.writeHead(302, { Location: target, 'Cache-Control': 'no-store' }).end();
  record({ remote: req.socket.remoteAddress, path: req.url, status: 302, redirect: target });
});
plain.listen(httpPort, host, () => console.log(`HTTP   http://${host}:${httpPort}/ -> HTTPS`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { secure.close(); plain.close(); process.exit(0); });
