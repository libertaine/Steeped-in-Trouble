'use strict';
/* global process, console, Response, setTimeout, __dirname */

// Isolated DECK-R0 Electron feasibility prototype main process.
// Serves Steeped in Trouble's verbatim Vite dist/ directory under
// app://steeped-in-trouble/Steeped-in-Trouble/index.html with Mini Drifters'
// hardened Electron security configuration.

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, protocol, session } = require('electron');
const {
  APP_SCHEME,
  APP_ENTRY_URL,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  resolveGameRequest,
  resolveSafeFilePath,
  responseHeaders,
  classifyInputEvent,
  verifyAssetManifest,
} = require('./policy-prototype.cjs');

let distRoot = null;
let userDataDir = null;
let windowed = false;
let width = 1280;
let height = 800;

for (const arg of process.argv.slice(1)) {
  if (arg.startsWith('--dist-dir=')) distRoot = path.resolve(arg.slice('--dist-dir='.length));
  else if (arg.startsWith('--user-data-dir=')) userDataDir = path.resolve(arg.slice('--user-data-dir='.length));
  else if (arg === '--windowed') windowed = true;
  else if (arg.startsWith('--size=')) {
    const m = /^(\d{3,4})x(\d{3,4})$/i.exec(arg.slice('--size='.length));
    if (m) { width = Number(m[1]); height = Number(m[2]); }
  }
}

if (!distRoot) {
  distRoot = path.resolve(__dirname, '..', '..', '..', 'dist');
}

app.setName('steeped-in-trouble');
if (userDataDir) app.setPath('userData', userDataDir);
app.enableSandbox();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: false,
    },
  },
]);

function buildRuntimeInventory(root) {
  const files = [];
  function walk(dir, prefix = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, rel);
      else if (entry.isFile()) files.push({ path: rel, bytes: fs.statSync(full).size });
    }
  }
  walk(root);
  return { files };
}

let flushing = false;
app.on('before-quit', (event) => {
  if (flushing || !app.isReady()) return;
  flushing = true;
  event.preventDefault();
  Promise.resolve()
    .then(() => session.defaultSession.flushStorageData())
    .catch(() => {})
    .finally(() => app.quit());
});

app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
  contents.on('will-redirect', (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);

  const manifest = buildRuntimeInventory(distRoot);
  const check = verifyAssetManifest(distRoot, manifest, { checkHashes: false });
  if (!check.ok) {
    console.error('Feasibility manifest check failed:', check);
    app.exit(1);
    return;
  }

  const allowlist = new Set(manifest.files.map((f) => f.path));
  const defaultSession = session.defaultSession;
  defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  defaultSession.setPermissionCheckHandler(() => false);
  defaultSession.webRequest.onBeforeRequest((details, cb) => {
    cb({ cancel: !isAllowedNetworkUrl(details.url) });
  });

  protocol.handle(APP_SCHEME, async (request) => {
    const resolved = resolveGameRequest(request.url, allowlist, request.method);
    if (!resolved.ok) {
      return new Response('Not found', { status: resolved.status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const targetPath = resolveSafeFilePath(distRoot, resolved.relativePath);
    if (!targetPath) return new Response('Forbidden', { status: 403 });
    const stat = await fs.promises.lstat(targetPath);
    if (!stat.isFile() || stat.isSymbolicLink()) return new Response('Forbidden', { status: 403 });
    const body = request.method.toUpperCase() === 'HEAD' ? null : await fs.promises.readFile(targetPath);
    return new Response(body, {
      status: 200,
      headers: responseHeaders(resolved.contentType, resolved.isDocument),
    });
  });

  const win = new BrowserWindow({
    width,
    height,
    minWidth: 1024,
    minHeight: 600,
    fullscreen: !windowed,
    fullscreenable: true,
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#13231f',
    title: 'Steeped in Trouble',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      devTools: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  const wc = win.webContents;
  wc.setVisualZoomLevelLimits(1, 1).catch(() => {});
  wc.setZoomFactor(1);
  wc.on('context-menu', (event) => event.preventDefault());
  wc.on('before-input-event', (event, input) => {
    const action = classifyInputEvent(input, { devMode: false });
    if (action === 'quit') { event.preventDefault(); app.quit(); }
    else if (action === 'toggle-fullscreen') { event.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
    else if (action === 'block') event.preventDefault();
  });

  win.once('ready-to-show', () => win.show());
  setTimeout(() => { if (!win.isDestroyed()) win.show(); }, 1500);
  await win.loadURL(APP_ENTRY_URL);
});

app.on('window-all-closed', () => app.quit());
