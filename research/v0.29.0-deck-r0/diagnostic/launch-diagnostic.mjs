#!/usr/bin/env node
/* global process, console */
// Local launcher for the isolated DECK-R0 controller diagnostics.
// Starts Vite in dev mode rooted at this research worktree without touching
// production dist/ or index.html, and prints direct URLs for both:
//   1. Standalone zero-server diagnostic (deck-input.html)
//   2. Live unmodified v0.28.0 engine controller sandbox (live-game-sandbox.html)
//
// Usage:
//   node research/v0.29.0-deck-r0/diagnostic/launch-diagnostic.mjs
//   node research/v0.29.0-deck-r0/diagnostic/launch-diagnostic.mjs --host 0.0.0.0 --port 4189

import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

let host = '127.0.0.1';
let port = 4189;
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i];
  if (arg === '--host' && process.argv[i + 1]) host = process.argv[++i];
  else if (arg.startsWith('--host=')) host = arg.slice('--host='.length);
  else if (arg === '--port' && process.argv[i + 1]) port = Number(process.argv[++i]);
  else if (arg.startsWith('--port=')) port = Number(arg.slice('--port='.length));
}

const server = await createServer({
  root: repoRoot,
  base: '/',
  configFile: false,
  server: { host, port, strictPort: true },
  define: { __APP_VERSION__: JSON.stringify('0.28.0-deck-r0') },
});

await server.listen();

const basePath = '/research/v0.29.0-deck-r0/diagnostic';
console.log('\nSteeped in Trouble — DECK-R0 Isolated Controller Diagnostics');
console.log('-----------------------------------------------------------');
console.log(`Local standalone diagnostic: http://127.0.0.1:${port}${basePath}/deck-input.html`);
console.log(`Local live-engine sandbox:   http://127.0.0.1:${port}${basePath}/live-game-sandbox.html`);

if (host === '0.0.0.0' || host === '::') {
  console.log('\nNote: Chromium requires a Secure Context (file://, https://, or http://127.0.0.1)');
  console.log('for navigator.getGamepads(). On Steam Deck, either:');
  console.log('  - Open deck-input.html directly from ~/Downloads via file:// (zero server), OR');
  console.log('  - Forward port 4189 over SSH (ssh -L 4189:127.0.0.1:4189 <host>) and open http://127.0.0.1:4189/...');
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const iface of entries || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`  LAN reference (${iface.address}): http://${iface.address}:${port}${basePath}/deck-input.html`);
      }
    }
  }
}

console.log('\nPress Ctrl+C to stop.\n');
process.on('SIGINT', async () => {
  await server.close();
  process.exit(0);
});
