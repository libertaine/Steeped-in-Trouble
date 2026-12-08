const path = require('node:path');
const { app, BrowserWindow, Menu, powerMonitor, protocol, session } = require('electron');
const { createAssetPolicy, SCHEME, ENTRY } = require('./policy.cjs');

const unsafeSwitches = [
  'no-sandbox', 'disable-seccomp-filter-sandbox', 'disable-namespace-sandbox',
  'disable-gpu-sandbox', 'disable-web-security', 'allow-running-insecure-content',
  'remote-debugging-port', 'remote-debugging-pipe', 'inspect', 'inspect-brk',
];
if (unsafeSwitches.some((name) => app.commandLine.hasSwitch(name))) {
  console.error('Steeped in Trouble refuses sandbox, browser security, and remote debugging overrides.');
  app.exit(2);
} else {
  start();
}

function start() {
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
      console.log(`Steeped in Trouble ${manifest.pilotVersion}, Electron ${process.versions.electron}, Chromium ${process.versions.chrome}`);
      app.exit(0);
    } catch (error) {
      console.error(error.message);
      app.exit(1);
    }
    return;
  }
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }

  let window;
  let storage;
  let quitting = false;
  let suspended = false;
  let locked = false;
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
  app.on('will-quit', flush);
  app.on('window-all-closed', () => app.quit());
  process.on('SIGTERM', () => app.quit());
  process.on('SIGINT', () => app.quit());

  function notifyPower() {
    const paused = suspended || locked;
    if (!window || window.isDestroyed() || quitting) return;
    if (paused) flush();
    const signal = paused ? 'steeped:runtime-suspend' : 'steeped:runtime-resume';
    // The signal carries no data or privileged renderer interface.
    window.webContents.executeJavaScript(`window.dispatchEvent(new Event(${JSON.stringify(signal)}))`)
      .catch((error) => console.error(error.message));
  }

  app.whenReady().then(async () => {
    const policy = createAssetPolicy(__dirname);
    storage = session.defaultSession;
    storage.setSpellCheckerEnabled(false);
    storage.setSpellCheckerLanguages([]);
    storage.setPermissionRequestHandler((_contents, _permission, decide) => decide(false));
    storage.setPermissionCheckHandler(() => false);
    storage.setDevicePermissionHandler(() => false);
    storage.on('will-download', (event) => event.preventDefault());
    storage.webRequest.onBeforeRequest((details, decide) => decide({
      cancel: details.method !== 'GET' || !policy.match(details.url),
    }));
    storage.protocol.handle(SCHEME, policy.serve);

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
