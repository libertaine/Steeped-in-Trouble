const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, Menu, powerMonitor, protocol, session } = require('electron');
const { createAssetPolicy, readManifest, verifyPackagedFile, HEADERS, SCHEME, ENTRY } = require('./policy.cjs');
const { createSaveRules } = require('./saves.cjs');
const { EXIT, TransferError, exportSaves, importSaves, recoverJournal } = require('./save-transfer.cjs');
// No-op in the package. Qualification copies replace it to interrupt transfers on purpose.
const transferHooks = require('./transfer-hooks.cjs');

const unsafeSwitches = [
  'no-sandbox', 'disable-seccomp-filter-sandbox', 'disable-namespace-sandbox',
  'disable-gpu-sandbox', 'disable-web-security', 'allow-running-insecure-content',
  'remote-debugging-port', 'remote-debugging-pipe', 'inspect', 'inspect-brk',
];
// The save transfer document shares the game's origin (and so its Local Storage)
// and is served only while an export, import or journal recovery is running.
const TRANSFER_URL = `${SCHEME}://game/__steeped-save-transfer__`;
const JOURNAL_FILENAME = 'steeped-save-import-journal.json';
const BACKUP_DIRNAME = 'save-backups';

if (unsafeSwitches.some((name) => app.commandLine.hasSwitch(name))) {
  console.error('Steeped in Trouble refuses sandbox, browser security, and remote debugging overrides.');
  app.exit(2);
} else {
  start();
}

function parseTransfer(argv) {
  const request = { kind: null, file: null, overwrite: false, error: null };
  for (const arg of argv.slice(1)) {
    const match = /^--(export|import)-saves=(.*)$/s.exec(arg);
    if (match) {
      if (request.kind) request.error = 'Use either --export-saves or --import-saves, once.';
      request.kind = match[1];
      request.file = match[2];
      if (!request.file) request.error = `--${match[1]}-saves needs a file, for example --${match[1]}-saves="$HOME/steeped-in-trouble-saves.json"`;
    } else if (arg === '--overwrite') {
      request.overwrite = true;
    }
  }
  if (!request.error && request.overwrite && request.kind !== 'import') {
    request.error = '--overwrite is used only with --import-saves.';
  }
  return request;
}

function start() {
  const transfer = parseTransfer(process.argv);
  if (transfer.error) {
    console.error(transfer.error);
    app.exit(EXIT.REFUSED);
    return;
  }
  app.setName('Steeped in Trouble');
  app.setDesktopName('steeped-in-trouble.desktop');
  app.setPath('userData', path.join(app.getPath('appData'), 'steeped-in-trouble'));
  app.enableSandbox();
  for (const name of [
    'disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'disable-sync',
    'disable-breakpad', 'disable-default-apps', 'no-first-run', 'no-pings', 'metrics-recording-only',
  ]) app.commandLine.appendSwitch(name);
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');
  app.commandLine.appendSwitch('disable-features', [
    'AutofillServerCommunication', 'MediaRouter', 'OptimizationHints', 'Translate', 'SpellCheck',
    'InterestFeedContentSuggestions', 'NetworkTimeServiceQuerying', 'SafeBrowsingEnhancedProtection',
  ].join(','));
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  }]);

  if (process.argv.includes('--app-version')) {
    try {
      const { manifest } = createAssetPolicy(__dirname);
      const source = typeof manifest.sourceCommit === 'string' ? manifest.sourceCommit.slice(0, 12) : 'unknown';
      console.log(`Steeped in Trouble ${manifest.gameVersion} (${manifest.edition}, source ${source}), Electron ${process.versions.electron}, Chromium ${process.versions.chrome}`);
      app.exit(0);
    } catch (error) {
      console.error(error.message);
      app.exit(1);
    }
    return;
  }
  if (!app.requestSingleInstanceLock()) {
    if (transfer.kind) {
      console.error('Steeped in Trouble is running, or another save export or import is in progress. Close the game, then run the command again. Nothing was changed.');
      app.exit(EXIT.BUSY);
    } else {
      app.quit();
    }
    return;
  }

  let window;
  let storage;
  let quitting = false;
  let suspended = false;
  let locked = false;
  let transferOpen = false;
  let preparing = true;
  let pendingExit = null;
  const journalPath = path.join(app.getPath('userData'), JOURNAL_FILENAME);
  const flush = () => storage?.flushStorageData();
  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    for (const eventName of ['will-frame-navigate', 'will-redirect', 'will-attach-webview']) {
      contents.on(eventName, (event) => event.preventDefault());
    }
  });
  app.on('before-quit', () => {
    quitting = true;
    flush();
  });
  app.on('will-quit', (event) => {
    flush();
    if (pendingExit) {
      // Electron reports 0 for an ordinary quit; keep the transfer's exit code.
      const code = pendingExit;
      pendingExit = null;
      event.preventDefault();
      app.exit(code);
    }
  });
  // Hidden transfer windows open and close before the game window exists.
  app.on('window-all-closed', () => {
    if (!transfer.kind && !preparing) app.quit();
  });
  process.on('SIGTERM', () => app.quit());
  process.on('SIGINT', () => app.quit());

  function finish(code) {
    pendingExit = code;
    flush();
    for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.destroy();
    app.quit();
  }

  function notifyPower() {
    const paused = suspended || locked;
    if (!window || window.isDestroyed() || quitting) return;
    if (paused) flush();
    const signal = paused ? 'steeped:runtime-suspend' : 'steeped:runtime-resume';
    // The signal carries no data or privileged renderer interface.
    window.webContents.executeJavaScript(`window.dispatchEvent(new Event(${JSON.stringify(signal)}))`)
      .catch((error) => console.error(error.message));
  }

  function hardenSession(allow, serve) {
    storage = session.defaultSession;
    storage.setSpellCheckerEnabled(false);
    storage.setSpellCheckerLanguages([]);
    storage.setPermissionRequestHandler((_contents, _permission, decide) => decide(false));
    storage.setPermissionCheckHandler(() => false);
    storage.setDevicePermissionHandler(() => false);
    storage.on('will-download', (event) => event.preventDefault());
    storage.webRequest.onBeforeRequest((details, decide) => decide({
      cancel: details.method !== 'GET' || !(allow(details.url) || (transferOpen && details.url === TRANSFER_URL)),
    }));
    storage.protocol.handle(SCHEME, (request) => {
      if (transferOpen && request.url === TRANSFER_URL && request.method === 'GET') {
        return new Response('<!doctype html><meta charset="utf-8"><title>Steeped in Trouble saves</title>', {
          headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      return serve(request);
    });
  }

  function loadSaveRules(manifest) {
    const file = verifyPackagedFile(__dirname, 'save-validators.cjs', manifest.saveValidators);
    return createSaveRules(require(file));
  }

  async function withTransferWindow(task) {
    transferOpen = true;
    const win = new BrowserWindow({
      show: false, width: 640, height: 480,
      webPreferences: {
        sandbox: true, contextIsolation: true, nodeIntegration: false,
        webSecurity: true, allowRunningInsecureContent: false, spellcheck: false,
        webviewTag: false, navigateOnDragDrop: false, devTools: false,
      },
    });
    try {
      await win.loadURL(TRANSFER_URL);
      const run = (source) => win.webContents.executeJavaScript(source);
      return await task({
        readAll: (keys) => run(`(() => { const out = {}; for (const key of ${JSON.stringify(keys)}) {
          const value = localStorage.getItem(key); if (value !== null) out[key] = value; } return out; })()`),
        setItem: (key, value) => run(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)}); true`),
        removeItem: (key) => run(`localStorage.removeItem(${JSON.stringify(key)}); true`),
        flush: async () => flush(),
      });
    } finally {
      transferOpen = false;
      if (!win.isDestroyed()) win.destroy();
    }
  }

  function journalPresent() {
    try {
      fs.lstatSync(journalPath);
      return true;
    } catch (error) {
      return error.code !== 'ENOENT';
    }
  }

  async function runTransfer() {
    const manifest = readManifest(__dirname);
    hardenSession(() => false, () => new Response(null, { status: 404, headers: HEADERS }));
    const rules = loadSaveRules(manifest);
    const meta = { gameVersion: manifest.gameVersion, edition: manifest.edition };
    const profile = app.getPath('userData');
    return withTransferWindow(async (bridge) => {
      const recovered = await recoverJournal({ storage: bridge, rules, journalPath, hooks: transferHooks });
      if (recovered) {
        console.log(`Finished an earlier save import; the ${recovered.restored} are in place.`);
        if (recovered.cleanupError) console.error(`Warning: ${journalPath} could not be removed (${recovered.cleanupError}).`);
      }
      if (transfer.kind === 'export') {
        const result = await exportSaves({ storage: bridge, rules, destination: transfer.file, meta });
        console.log(`Exported ${result.keyCount} save entr${result.keyCount === 1 ? 'y' : 'ies'} from ${profile}`);
        console.log(`Backup: ${result.file}`);
        console.log(`Contents SHA-256: ${result.sha256}`);
        for (const [key, reason] of Object.entries(result.excluded)) {
          console.error(`Warning: left out ${key}, which the game cannot use (${reason}).`);
        }
        return EXIT.OK;
      }
      const result = await importSaves({
        storage: bridge, rules, source: transfer.file, overwrite: transfer.overwrite, journalPath,
        backupDir: path.join(profile, BACKUP_DIRNAME), meta, hooks: transferHooks,
      });
      if (result.status === 'unchanged') {
        console.log(`Your saves already match ${result.file}. Nothing was changed.`);
      } else {
        console.log(`Imported ${result.keyCount} save entr${result.keyCount === 1 ? 'y' : 'ies'} from ${result.file} into ${profile}`);
        if (result.backupFile) console.log(`Your previous saves were backed up to ${result.backupFile}`);
      }
      return EXIT.OK;
    });
  }

  app.whenReady().then(async () => {
    if (transfer.kind) {
      let code;
      try {
        code = await runTransfer();
      } catch (error) {
        console.error(error instanceof TransferError ? error.message : `Save transfer failed: ${error.message}`);
        code = error instanceof TransferError ? error.exitCode : EXIT.FAILED;
      }
      finish(code);
      return;
    }

    const policy = createAssetPolicy(__dirname);
    hardenSession((url) => !!policy.match(url), policy.serve);
    if (journalPresent()) {
      try {
        const rules = loadSaveRules(policy.manifest);
        const recovered = await withTransferWindow((bridge) => recoverJournal({ storage: bridge, rules, journalPath, hooks: transferHooks }));
        if (recovered) console.log(`Finished an earlier save import; the ${recovered.restored} are in place.`);
        if (recovered?.cleanupError) console.error(`Warning: ${journalPath} could not be removed (${recovered.cleanupError}).`);
      } catch (error) {
        console.error(error.message);
        if (!quitting) dialog.showErrorBox('Steeped in Trouble — saves need attention', error.message);
        finish(error instanceof TransferError ? error.exitCode : EXIT.RECOVERY);
        return;
      }
    }
    if (quitting) return;

    Menu.setApplicationMenu(null);
    window = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 640,
      minHeight: 480,
      fullscreen: !process.argv.includes('--windowed'),
      show: false,
      backgroundColor: '#211810',
      icon: path.join(__dirname, 'assets', 'icon-512.png'),
      webPreferences: {
        sandbox: true, contextIsolation: true, nodeIntegration: false,
        webSecurity: true, allowRunningInsecureContent: false, spellcheck: false,
        webviewTag: false, navigateOnDragDrop: false, devTools: false,
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    preparing = false;
    window.on('close', flush);
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && !input.isAutoRepeat && input.key === 'F11') {
        event.preventDefault();
        window.setFullScreen(!window.isFullScreen());
      }
    });
    powerMonitor.on('suspend', () => { suspended = true; notifyPower(); });
    powerMonitor.on('resume', () => { suspended = false; notifyPower(); });
    powerMonitor.on('lock-screen', () => { locked = true; notifyPower(); });
    powerMonitor.on('unlock-screen', () => { locked = false; notifyPower(); });
    await window.loadURL(ENTRY + (process.argv.includes('--multishot=r1') ? '?multishot=r1' : ''));
    if (quitting || window.isDestroyed()) return;
    window.show();
    if (suspended || locked) notifyPower();
  }).catch((error) => {
    console.error(`Steeped in Trouble could not start: ${error.message}`);
    if (!quitting) app.exit(1);
  });
}
