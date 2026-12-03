import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { startPreviewDiagnostics } from './preview-diagnostics.js';

const execute = promisify(execFile);
const output = resolve(process.argv[2] ?? 'coverage/preview-stress');
const port = Number(process.env.PREVIEW_STRESS_PORT ?? 4418);
const workers = 2;
const contextsPerWorker = 12;
const navigationsPerContext = 2;
const expectedNavigations = workers * contextsPerWorker * navigationsPerContext;
const treatments = ['A', 'B', 'B', 'A']; // Balance run position across repeated arms.
const dist = resolve('dist');
const paths = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort();
for (const expected of ['index.html', 'title-hero.svg', 'favicon.svg']) assert.ok(paths.includes(expected), expected);
assert.ok(paths.some((path) => path.endsWith('.js')) && paths.some((path) => path.endsWith('.css')));
await mkdir(output, { recursive: true });

const ipv4 = { host: '127.0.0.1', strictPort: true };
const failures = [];
const results = [];
const reportPath = join(output, 'comparison.json');
const increment = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };

async function runArm(browser, treatment, sequence) {
  // A uses Vite's baseline preview defaults and the localhost URL. Both arms use
  // the same Vite config, build, port, workload and Node process.
  const server = await preview({ preview: { port, ...(treatment === 'B' ? ipv4 : {}) } });
  const { httpServer } = server;
  const address = httpServer.address();
  assert.equal(address.port, port);
  const host = treatment === 'A' ? 'localhost' : ipv4.host;
  const url = `http://${host}:${port}${server.config.base}`;
  const label = `${sequence}-${treatment}`;
  const stopDiagnostics = startPreviewDiagnostics(url, join(output, `${label}-network.jsonl`), 10_000);
  const sockets = new WeakSet();
  const serverRequests = {};
  const serverConnectionHeaders = {};
  const remoteAddresses = {};
  const failed = [];
  let browserRequests = 0, connections = 0, active = 0, peak = 0, reusedRequests = 0, requestsInFlight = 0;
  let peakRequestsInFlight = 0, navigations = 0, contexts = 0;
  const serverStartedAt = new Date().toISOString();
  const started = performance.now();
  httpServer.on('connection', (socket) => {
    connections++;
    increment(remoteAddresses, socket.remoteAddress);
    peak = Math.max(peak, ++active);
    socket.once('close', () => { active--; });
  });
  httpServer.prependListener('request', (request, response) => {
    increment(serverRequests, new URL(request.url, url).pathname);
    increment(serverConnectionHeaders, request.headers.connection ?? '(absent)');
    if (sockets.has(request.socket)) reusedRequests++;
    sockets.add(request.socket);
    peakRequestsInFlight = Math.max(peakRequestsInFlight, ++requestsInFlight);
    response.once('close', () => { requestsInFlight--; });
  });
  const fail = (url, reason) => failed.push({ time: new Date().toISOString(), url, reason });

  async function navigate() {
    for (let run = 0; run < contextsPerWorker; run++) {
      const context = await browser.newContext();
      contexts++;
      context.on('request', () => { browserRequests++; });
      context.on('requestfailed', (request) => fail(request.url(), request.failure()?.errorText));
      context.on('response', (response) => {
        if (response.status() >= 400) fail(response.url(), response.status());
      });
      try {
        const page = await context.newPage();
        for (let nav = 0; nav < navigationsPerContext; nav++) {
          navigations++;
          try {
            const response = await page.goto(`${url}?analytics=off`, { waitUntil: 'load', timeout: 15_000 });
            assert.equal(response?.status(), 200);
            // Use concurrent real requests for every public file, including
            // lazy assets that the landing page might leave untouched.
            const batch = await page.evaluate(async (paths) => Promise.all(paths.map(async (path) => {
              try {
                const response = await fetch(path, { cache: 'no-store' });
                const bytes = (await response.arrayBuffer()).byteLength;
                return { path, http: response.status, bytes };
              } catch (error) { return { path, error: error.message }; }
            })), paths);
            for (const entry of batch) {
              if (entry.http !== 200 || !entry.bytes) fail(new URL(entry.path, url).href, entry.error ?? entry.http);
            }
          } catch (error) { fail(url, error.message); }
        }
      } finally { await context.close(); }
    }
  }

  try {
    const settled = await Promise.allSettled(Array.from({ length: workers }, navigate));
    for (const worker of settled) if (worker.status === 'rejected') fail(url, worker.reason.message);
  } finally {
    const durationMs = Math.round(performance.now() - started);
    await stopDiagnostics();
    await server.close();
    const result = {
      sequence, treatment, url, address, processId: process.pid, workers, contexts, navigations, browserRequests,
      serverRequests, connections, reusedRequests, peakOpenConnections: peak, peakRequestsInFlight,
      keepAliveTimeoutMs: httpServer.keepAliveTimeout, serverConnectionHeaders, remoteAddresses,
      serverStartedAt, serverClosedAt: new Date().toISOString(), durationMs, failed,
    };
    results.push(result);
    failures.push(...failed);
    await writeFile(reportPath, JSON.stringify({ assets: paths, expectedNavigations, results }, null, 2));
    console.log(`${label}: ${navigations} navigations, ${browserRequests} requests, ${connections} sockets, ${failed.length} failures`);
  }
}

async function browserCase(server, name) {
  const url = `http://127.0.0.1:${port}${server.config.base}`;
  const args = [
    'node_modules/@playwright/test/cli.js', 'test', 'viewportFit.spec.js', '--project=chromium',
    '--grep=layout contains the complete arena and controls at 1280x800', '--workers=1', '--retries=0',
    '--reporter=list', `--output=${join(output, name)}`,
  ];
  try {
    const run = await execute(process.execPath, args, {
      env: { ...process.env, BASE_URL: url, PLAYWRIGHT_PORT: String(port) }, timeout: 120_000, windowsHide: true,
    }).catch((error) => ({ stdout: error.stdout, stderr: error.stderr, exit: error.code }));
    const log = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
    await writeFile(join(output, `${name}.log`), log);
    return { exit: run.exit ?? 0, log };
  } finally { await server.close(); }
}

const browser = await chromium.launch();
try {
  for (const [index, treatment] of treatments.entries()) await runArm(browser, treatment, index + 1);
} finally { await browser.close(); }

const positive = await browserCase(await preview({ preview: { port, ...ipv4 } }), 'external-base-url');
assert.equal(positive.exit, 0);
assert.match(positive.log, /\b1 passed\b/);

// Omit the image from a private copy. MPA mode lets a missing path produce
// its actual 404 instead of the preview server's SPA history fallback.
const missing = join(output, 'negative-dist');
await cp(dist, missing, { recursive: true, filter: (path) => basename(path) !== 'title-hero.svg' });
const negative = await browserCase(await preview({
  appType: 'mpa', build: { outDir: missing }, preview: { port, ...ipv4 },
}), 'missing-title-image');
assert.equal(negative.exit, 1);
assert.match(negative.log, /\b1 failed\b/);
assert.match(negative.log, /404: http:\/\/127\.0\.0\.1:\d+\/Steeped-in-Trouble\/title-hero\.svg/);
assert.match(negative.log, /expect\(problems\)\.toEqual\(\[\]\)/);
console.log('External BASE_URL passed. The unchanged browser assertion rejected a real title image 404.');
for (const { navigations, serverRequests } of results) {
  assert.equal(navigations, expectedNavigations);
  for (const path of paths) assert.ok(serverRequests[`/Steeped-in-Trouble/${path}`] >= expectedNavigations, path);
}
assert.deepEqual(failures, []);
