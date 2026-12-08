import { createServer } from 'node:http';
import { createReadStream, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import console from 'node:console';

const [folder, address, requestedPort] = process.argv.slice(2);
const packageName = 'steeped-in-trouble-v0.29.0-deck-r2-linux-x64';
const allowed = new Map([
  [`/${packageName}.tar.gz`, 'application/gzip'],
  [`/${packageName}.manifest.json`, 'application/json'],
  ['/SHA256SUMS', 'text/plain; charset=utf-8'],
]);
if (!folder || !address || !requestedPort) throw new Error('Usage: node lan-server.mjs DIRECTORY ADDRESS PORT');
const directory = resolve(folder);
const server = createServer((request, response) => {
  const type = allowed.get(request.url);
  if (!type || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(404).end();
    return;
  }
  const filename = join(directory, request.url.slice(1));
  let size;
  try {
    const info = lstatSync(filename);
    if (!info.isFile()) throw new Error('File unavailable');
    size = info.size;
  } catch {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': type, 'Content-Length': size,
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(filename).on('error', () => response.destroy()).pipe(response);
});
server.listen(Number(requestedPort), address, () => {
  console.log(`http://${address}:${server.address().port}/${packageName}.tar.gz`);
});
