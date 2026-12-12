// Temporary LAN download for one physical Steam Deck test. Serves only the named
// package's archive, checksum and manifest from one folder, refuses to start
// unless the archive matches the expected SHA-256, and exits by itself.
//   node lan-server.mjs DIRECTORY ADDRESS PORT PACKAGE_NAME EXPECTED_SHA256 [MINUTES]
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { setTimeout } from 'node:timers';

const [folder, address, requestedPort, packageName, expected, minutesText = '60'] = process.argv.slice(2);
if (!folder || !address || !requestedPort || !packageName || !expected) {
  throw new Error('Usage: node lan-server.mjs DIRECTORY ADDRESS PORT PACKAGE_NAME EXPECTED_SHA256 [MINUTES]');
}
if (!/^steeped-in-trouble-v[0-9.]+(-[a-z0-9-]+)?-linux-x64$/.test(packageName)) throw new Error('Unexpected package name');
if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error('EXPECTED_SHA256 must be 64 lowercase hexadecimal characters');
const minutes = Number(minutesText);
if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) throw new Error('MINUTES must be 1 to 240');

const directory = resolve(folder);
const archive = `${packageName}.tar.gz`;
const allowed = new Map([
  [`/${archive}`, 'application/gzip'],
  [`/${archive}.sha256`, 'text/plain; charset=utf-8'],
  [`/${packageName}.manifest.json`, 'application/json'],
  ['/SHA256SUMS', 'text/plain; charset=utf-8'],
]);
const regular = (name) => {
  const info = lstatSync(join(directory, name));
  if (!info.isFile()) throw new Error(`${name} is not a regular file`);
  return info.size;
};
for (const path of allowed.keys()) regular(path.slice(1));
const actual = createHash('sha256').update(readFileSync(join(directory, archive))).digest('hex');
if (actual !== expected) throw new Error(`${archive} is ${actual}, not the approved ${expected}; nothing is served`);
for (const name of [`${archive}.sha256`, 'SHA256SUMS']) {
  if (readFileSync(join(directory, name), 'utf8') !== `${expected}  ${archive}\n`) throw new Error(`${name} does not name the approved archive`);
}

const server = createServer((request, response) => {
  const type = allowed.get(request.url);
  let status = 404;
  if (type && (request.method === 'GET' || request.method === 'HEAD')) {
    try {
      const size = regular(request.url.slice(1));
      status = 200;
      response.writeHead(200, {
        'Content-Type': type, 'Content-Length': size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      });
      if (request.method === 'HEAD') response.end();
      else createReadStream(join(directory, request.url.slice(1))).on('error', () => response.destroy()).pipe(response);
    } catch {
      status = 404;
    }
  }
  if (status === 404) response.writeHead(404).end();
  console.log(`${new Date().toISOString()} ${request.socket.remoteAddress} ${request.method} ${request.url} ${status}`);
});
server.listen(Number(requestedPort), address, () => {
  console.log(`Serving ${archive} (SHA-256 ${expected}) for ${minutes} minutes:`);
  console.log(`http://${address}:${server.address().port}/${archive}`);
  setTimeout(() => {
    console.log('Time is up; the download server has stopped.');
    server.close();
    server.closeAllConnections();
  }, minutes * 60_000).unref();
});
