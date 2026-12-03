import { execFile } from 'node:child_process';
import dns from 'node:dns';
import { appendFileSync, mkdirSync } from 'node:fs';
import { availableParallelism, freemem, loadavg, platform, release, totalmem } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const windowsScript = fileURLToPath(new URL('./preview-diagnostics.ps1', import.meta.url));
const countStates = (rows) => Object.fromEntries(Object.entries(Object.groupBy(rows, ([state]) => state))
  .map(([state, connections]) => [state, connections.length]));

async function readSockets(port, since, metadata) {
  const options = { timeout: 12_000, windowsHide: true };
  if (process.platform === 'win32') {
    const args = ['-NoProfile', '-NonInteractive', '-File', windowsScript, '-Port', String(port), '-Since', since];
    if (metadata) args.push('-Metadata');
    const { stdout } = await exec('powershell.exe', args, options);
    return JSON.parse(stdout);
  }
  const { stdout } = await exec('ss', ['-Htanp'], { ...options, maxBuffer: 4 * 1024 * 1024 });
  const rows = stdout.trim().split('\n').filter(Boolean).map((line) => line.trim().split(/\s+/, 6));
  const preview = rows.filter(([, , , local, peer]) => local?.endsWith(`:${port}`) || peer?.endsWith(`:${port}`));
  return {
    listeners: preview.filter(([state]) => state === 'LISTEN').map(([, , , address, , owner]) => ({
      address, process: owner?.match(/"([^"]+)"/)?.[1], pid: Number(owner?.match(/pid=(\d+)/)?.[1]) || null,
    })),
    tcpStates: countStates(rows),
    previewStates: countStates(preview),
  };
}

// Samples the host and the preview listener without opening any extra HTTP connections.
export function startPreviewDiagnostics(url, output, intervalMs = 30_000) {
  const port = Number(new URL(url).port);
  const start = new Date().toISOString();
  const warned = new Set();
  let previousListeners;
  function warn(message) {
    if (warned.has(message)) return;
    warned.add(message);
    console.warn(`Preview diagnostics: ${message}`);
  }
  function record(fields) {
    try {
      appendFileSync(output, JSON.stringify({ time: new Date().toISOString(), port, ...fields }) + '\n');
    } catch (error) { warn(error.message); }
  }
  try { mkdirSync(dirname(output), { recursive: true }); } catch (error) { warn(error.message); }

  async function sample(phase) {
    const time = new Date().toISOString();
    const host = { freeBytes: freemem(), loadAverage: platform() === 'win32' ? null : loadavg() };
    const sockets = await readSockets(port, start, phase === 'start').catch((error) => {
      const message = error.stderr?.trim() || error.message;
      warn(message);
      return { unavailable: message };
    });
    for (const error of sockets.diagnosticErrors ?? []) warn(error);
    const listeners = sockets.listeners?.map(({ address, pid }) => `${address} pid=${pid}`).sort().join(', ');
    const listenerTransition = listeners !== undefined && listeners !== previousListeners
      ? { from: previousListeners ?? null, to: listeners } : undefined;
    if (listeners !== undefined) previousListeners = listeners;
    record({ time, phase, host, listenerTransition, ...sockets });
  }

  let pending = (async () => {
    const localhost = await dns.promises.lookup('localhost', { all: true })
      .catch(({ code }) => ({ unavailable: code }));
    record({
      phase: 'configuration', url, node: process.version, platform: platform(), release: release(),
      availableParallelism: availableParallelism(), memoryBytes: totalmem(),
      dnsOrder: dns.getDefaultResultOrder(), localhost,
    });
    await sample('start');
  })();
  let sampling = true;
  async function tick() {
    if (!sampling) return;
    await pending;
    if (sampling) {
      pending = sample('running');
      await pending;
      if (sampling) timer = setTimeout(tick, intervalMs);
    }
  }
  let timer = setTimeout(tick, intervalMs);
  return async () => {
    sampling = false;
    clearTimeout(timer);
    await pending;
    await sample('finish');
  };
}

export default function collectReleaseDiagnostics(config) {
  return startPreviewDiagnostics(config.projects[0].use.baseURL,
    process.env.PREVIEW_NETWORK_LOG ?? 'coverage/preview-network.jsonl');
}
