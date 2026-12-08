// Entry point: wires the simulation to rendering, input, audio, and the HUD.

import { CONFIG } from './config.js';
import { createGame } from './core/game.js';
import { createSessions } from './core/sessions.js';
import { excludeScenario } from './core/recordEligibility.js';
import { createLocalProgress } from './storage/localProgress.js';
import { createPotUI } from './ui/pot.js';
import { createTrainingUI } from './ui/training.js';
import { createLoop } from './core/timing.js';
import { ERRANDS } from './gameplay/shortage.js';
import { FORTUNES } from './gameplay/fortunes.js';
import { createControls } from './input/controls.js';
import { createController } from './input/controller.js';
import { readGamepads, standardPad } from './input/gamepad.js';
import { hasControlPreference, hasPrimaryTouch, initialMode, initialSettings, initialSound, normalize, saveMode, saveSettings } from './input/settings.js';
import { createAudio } from './audio/audio.js';
import { attachCanvasScaling } from './rendering/canvas.js';
import { createAmbient } from './ui/ambient.js';
import { createEffects } from './rendering/effects.js';
import { createStrangeHappenings } from './rendering/strange.js';
import { createRenderer } from './rendering/renderer.js';
import { createHud } from './ui/hud.js';
import { createPresentation } from './ui/presentation.js';
import { createOnScreenControls } from './ui/onScreenControls.js';
import { prepareDayPractice } from './dev/days.js';
import { prepareCheckpoint } from './dev/checkpoint.js';
import { prepareCup, seedLegacyPot } from './dev/cup.js';
import { prepareManager, prepareProgression } from './dev/manager.js';
import { POT_SCHEMA_VERSION } from './core/checkpoint.js';
import { createInstructionOverlay } from './ui/instructionOverlay.js';
import { createTitleScreen } from './ui/titleScreen.js';
import { createSoundToggle } from './ui/soundToggle.js';
import { createDayPalette } from './ui/dayPalette.js';
import { createControllerMenu } from './ui/controllerMenu.js';
import { createControllerPrompts } from './ui/controllerPrompts.js';
import { inputSource } from './ui/inputPrompts.js';
import { createLayout } from './ui/layout.js';
import { attachStandaloneUI, isStandalone } from './ui/standalone.js';


const INSTANCE_KEY = Symbol.for('steeped-in-trouble');
const QUALITY_KEY = 'steeped-in-trouble:graphics';

/** Graphics quality: ?graphics=low|high, else the last choice, else high. */
function initialQuality(params) {
  const fromUrl = params.get('graphics');
  if (fromUrl === 'low' || fromUrl === 'high') return fromUrl;
  try {
    return localStorage.getItem(QUALITY_KEY) === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

/** Read an optional ?seed=<number> to replay a gameplay sequence (or another named seed). */
function seedFromUrl(params, name = 'seed') {
  const raw = params.get(name);
  if (raw === null || raw.trim() === '') return undefined;
  const seed = Number(raw);
  return Number.isFinite(seed) ? seed : undefined;
}

function boot() {
  // Guard against a second initialization creating duplicate loops/listeners.
  if (window[INSTANCE_KEY]) return window[INSTANCE_KEY];

  // Load optional analytics early without preventing the game from starting.
  // Optional: privacy extensions may block the analytics module itself. A blocked
  // import must never prevent gameplay from initializing.
  let analytics = null;
  const standalone = isStandalone(window.location);
  let analyticsPending = import.meta.env.PROD && !standalone && location.protocol !== 'file:';
  let analyticsDisposed = false;
  const pendingAnalytics = [];
  function recordAnalytics(method, ...args) {
    if (analyticsDisposed) return;
    if (analytics) analytics[method](...args);
    else if (analyticsPending && pendingAnalytics.length < 64) pendingAnalytics.push([method, args]);
  }
  if (analyticsPending) {
    import('./analytics/tracker.js').then(({ startAnalytics }) => {
      if (analyticsDisposed) return;
      analytics = startAnalytics({ win: window, production: true });
      analyticsPending = false;
      if (analytics) for (const [method, args] of pendingAnalytics) analytics[method](...args);
      pendingAnalytics.length = 0;
    }).catch(() => {
      analyticsPending = false;
      pendingAnalytics.length = 0;
    });
  }

  const params = new URLSearchParams(window.location.search);
  const canvas = document.getElementById('game');
  // Control settings: Easy or Classic Touch, Auto Steam, and gameplay Mode (see input/settings.js).
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    // Storage may be unavailable; the defaults will do.
  }
  const primaryTouch = hasPrimaryTouch(window);
  const initialTouch = primaryTouch && !readGamepads(window).some(standardPad);
  document.body.dataset.inputSource = initialTouch ? 'touch' : 'keyboard';
  const multishot = params.get('multishot') === 'r1' ? 'R1' : 'X';
  const prompts = createControllerPrompts(document, multishot);
  let currentMode = initialMode({ params, storage, touchDevice: initialTouch });
  let modeChosen = false, settingsChosen = false;
  // ?tea=<id> brews only one variety (see gameplay/teas.js); unknown ids are ignored.
  const mainPot = createGame({ seed: seedFromUrl(params), tea: params.get('tea') ?? undefined, mode: currentMode });
  const effects = createEffects();
  const renderer = createRenderer(canvas, { quality: initialQuality(params), source: () => inputSource(document) });
  const hud = createHud(document);
  // The page ground's quiet Day tint (decoration only; see ui/dayPalette.js).
  const dayPalette = createDayPalette(document);

  // A remembered "on" still waits for the player's first gesture (see audio/audio.js).
  const audio = createAudio({ enabled: initialSound(storage) });
  const exit = standalone ? attachStandaloneUI(document) : null;
  if (standalone) audio.unlock();
  // Before the title screen, so its Enter (which it keeps to itself) can still unlock audio.
  const sound = createSoundToggle({ doc: document, audio, storage });
  // Migration preview uses a disposable store; the browser's real pot stays intact.
  const migrationPreview = import.meta.env.DEV && params.has('debug') && params.get('cup') === 'migrated';
  const progress = createLocalProgress(migrationPreview ? seedLegacyPot() : storage, { eligible: !migrationPreview });
  const sessions = createSessions(mainPot, progress);
  const game = sessions.game;
  // Mushroom Tea's Strange Happenings (presentation only). With ?debug, ?strange=rewind|breathing|impostor
  // brings one in the next Mushroom Tea cup, ?strange=often one every cup, and ?strange=off none.
  const strange = createStrangeHappenings({ reduced: () => effects.fx.tea.reduced, seed: () => game.seed,
    mode: params.has('debug') ? params.get('strange') : null });
  let settings = initialSettings({ params, storage, touchDevice: initialTouch });
  let controls, controller;
  const onScreen = createOnScreenControls({ doc: document, storage,
    resetInput: () => controls?.settle(), onChange: describeControls });
  const touchButton = document.getElementById('touchBtn');
  const autoButton = document.getElementById('autoSteamBtn');
  const modeButton = document.getElementById('modeBtn');
  const headerModeButton = document.getElementById('headerModeBtn');
  const modeSelectButtons = [...document.querySelectorAll('[data-select-mode]')];
  let lastModeSyncKey = '';
  function syncModeUI() {
    const canSwitch = !sessions.training
      && (game.state.phase === 'ready' || game.state.phase === 'gameover');
    const activeMode = game.state.mode === 'chill' ? 'chill' : 'arcade';
    const key = `${activeMode}:${currentMode}:${canSwitch}:${settings.autoSteam}:${settings.touch}`;
    if (key === lastModeSyncKey) return;
    lastModeSyncKey = key;
    document.body.dataset.gameMode = activeMode;
    const label = activeMode === 'chill' ? 'Chill' : 'Arcade';
    if (modeButton) {
      modeButton.textContent = `Mode: ${label}${canSwitch ? '' : ' (locked)'}`;
      modeButton.disabled = !canSwitch;
    }
    if (headerModeButton) {
      headerModeButton.disabled = !canSwitch;
      headerModeButton.dataset.gameMode = activeMode;
      headerModeButton.title = canSwitch ? 'Switch gameplay mode (Chill / Arcade)' : `${label} mode active for this pot`;
    }
    for (const btn of modeSelectButtons) {
      const selected = btn.dataset.selectMode === currentMode;
      btn.setAttribute('aria-pressed', String(selected));
      btn.classList.toggle('is-selected', selected);
    }
    if (autoButton) {
      if (activeMode === 'arcade') {
        autoButton.textContent = 'Auto Steam: off (Arcade)';
        autoButton.disabled = true;
      } else {
        autoButton.textContent = `Auto Steam: ${settings.autoSteam ? 'on' : 'off'}${settings.touch === 'easy' ? ' (Easy Touch)' : ''}`;
        autoButton.disabled = settings.touch === 'easy';
      }
    }
    describeControls();
  }
  function selectMode(nextMode, { save = true } = {}) {
    if (nextMode !== 'chill' && nextMode !== 'arcade') return false;
    currentMode = nextMode;
    if (save) { modeChosen = true; saveMode(storage, currentMode); }
    if (!sessions.training && (game.state.phase === 'ready' || game.state.phase === 'gameover')) {
      game.setMode(currentMode);
      game.setAutoSteam(settings.autoSteam);
    }
    lastModeSyncKey = '';
    syncModeUI();
    hud.update(game.state);
    return true;
  }
  function applySettings(next, { save = false } = {}) {
    settings = normalize(next);
    document.body.dataset.touch = settings.touch;
    game.setAutoSteam(settings.autoSteam);
    if (touchButton) touchButton.textContent = `Touch: ${settings.touch}`;
    lastModeSyncKey = '';
    syncModeUI();
    if (save) { settingsChosen = true; saveSettings(storage, settings); }
    describeControls();
  }
  function describeControls() {
    const autoAllowed = game.state.mode === 'chill';
    const autoOn = autoAllowed && settings.autoSteam;
    document.getElementById('activeControls').textContent = document.body.dataset.inputSource === 'gamepad'
      ? `Left stick or D-pad to steer. Hold or tap R2 for Steam. L2 pours Milk. ${multishot} fires Multishot. Menu pauses and opens Tea Break. A confirms, B goes back and View mutes.${autoOn ? ' Auto Steam is on in Chill Mode.' : ''}`
      : !onScreen.visible
      ? `On-screen gameplay buttons are hidden. Use a keyboard to steer and play adventures; Space fires steam, and milk and sugar shortcuts still work. ${autoOn ? 'Auto Steam is on. ' : ''}${settings.touch === 'easy' ? 'Easy Touch cup gestures still work: double-tap for milk, hold for sugar or hot-chocolate flames. ' : ''}Choose Show to restore the buttons on a touch-only device.`
      : settings.touch === 'easy'
      ? `Easy Touch: hold ◀ / ▶ to steer; ${autoAllowed ? 'Auto Steam fires at targets; ' : 'hold Steam to fire; '}double-tap the cup for milk; hold the cup for sugar. In hot chocolate, hold the cup for flames. Keyboard controls work too.`
      : 'Classic Touch: hold Turn to steer and Steam to fire; tap Milk or Sugar. Keyboard controls work too.';
  }
  applySettings(settings);
  touchButton?.addEventListener('click', () => {
    const touch = settings.touch === 'easy' ? 'classic' : 'easy';
    // Leaving Easy Touch keeps Auto Steam on until it is turned off, so nothing changes mid-cup but the buttons.
    applySettings({ touch, autoSteam: settings.autoSteam }, { save: true });
  });
  autoButton?.addEventListener('click', () => {
    if (game.state.mode === 'arcade') return;
    applySettings({ ...settings, autoSteam: !settings.autoSteam }, { save: true });
  });
  const toggleMode = () => selectMode(currentMode === 'chill' ? 'arcade' : 'chill', { save: true });
  modeButton?.addEventListener('click', toggleMode);
  headerModeButton?.addEventListener('click', toggleMode);
  for (const btn of modeSelectButtons) {
    btn.addEventListener('click', () => selectMode(btn.dataset.selectMode, { save: true }));
  }

  // A ring under the finger for Easy Touch gestures.
  const ring = document.getElementById('touchRing');
  const stage = ring?.parentElement;
  ring?.style.setProperty('--press', `${CONFIG.touch.longPress}ms`);
  function showRing(kind, point) {
    if (!ring || !stage) return;
    if (kind === 'release') {
      if (ring.classList.contains('charging')) ring.hidden = true;
      return;
    }
    if (point) {
      const box = stage.getBoundingClientRect();
      ring.style.left = `${point.x - box.left}px`;
      ring.style.top = `${point.y - box.top}px`;
    }
    ring.className = 'touch-ring';
    ring.hidden = false;
    void ring.offsetWidth; // restart the animation
    ring.classList.add(kind === 'press' ? 'charging' : kind);
  }

  let presentation, potUI, overlay, title, trainingUI;
  function settleInput() {
    controls.settle();
    controller?.settle();
  }
  // Mixed Steam Input layouts can emit a keyboard shortcut alongside a pad edge.
  // Ignore a second source's matching edge; the existing inventory remains authoritative.
  const lastPower = new Map();
  function power(name, perform) {
    if (strange.holding) return;
    const source = document.body.dataset.inputSource === 'gamepad' ? 'gamepad' : 'dom';
    const time = performance.now();
    const last = lastPower.get(name);
    if (last && last.source !== source && (time - last.time < 120
      || (last.source === 'gamepad' && controller.powerHeld(name)))) return;
    if (perform()) lastPower.set(name, { source, time });
  }
  const actions = {
    fire: () => !strange.holding && game.fireSteam(),
    milk: () => power('milk', game.pourMilk),
    sugar: () => power('sugar', game.sugarBurst),
  };
  let controllerMenu;
  controller = createController({ doc: document, multishot: multishot.toLowerCase(),
    getMenu: () => controllerMenu,
    trainingNavigation: () => !!sessions.training,
    commands: { ...actions, mute: sound.toggle },
    onActivity: () => audio.unlock(),
    onInterrupt: () => { controls.settle(); game.pause(); },
    onSource(next, before) {
      const pad = next === 'gamepad';
      if (pad || before === 'gamepad') controls.settle();
      onScreen.setControllerActive(pad);
      if ((pad || before === 'gamepad' || next === 'touch') && game.state.phase === 'ready' && !sessions.training && !progress.pot) {
        const options = { params, storage, touchDevice: !pad && primaryTouch };
        if (!modeChosen && !settingsChosen) selectMode(initialMode(options));
        if (!settingsChosen) applySettings(initialSettings(options));
      }
      prompts.update(pad);
      if (overlay.isOpen) overlay.describe();
      describeControls();
    },
  });

  controls = createControls({
    doc: document,
    commands: {
      // While a rewind holds time still, the spoon's actions wait too (pausing still works, and ends it).
      ...actions,
      confirm: () => potUI?.primary() || game.confirm(),
      togglePause: game.togglePause,
      restart: () => game.state.phase === 'gameover' && (potUI?.primary() || game.restart()),
      pause: game.pause,
      // 1 and 2 pick an upgrade; during the Tea Shortage, 1 buys tea and 3 skips it.
      choose: (index) => game.chooseUpgrade(index) || game.chooseErrand(ERRANDS[index])
        || (index < 2 && game.chooseDay(index === 0 ? 'fresh' : 'keep')),
      day: game.chooseDay,
      errand: game.chooseErrand,
      buySupply: game.buySupply,
    },
    gestureMode: game.touchGestures,
    scheme: () => settings.touch,
    onGesture: showRing,
    acceptGameplay: () => !controller?.active,
    enabled: () => !title?.blocked && !presentation?.blocked && !potUI?.blocked && !overlay?.blocked && document.visibilityState !== 'hidden',
  });
  const continueTitle = () => {
    settleInput();
    if (game.state.phase === 'ready') overlay.show({ hasSavedPot: !!progress.pot });
    else {
      game.resume();
      canvas.focus({ preventScroll: true });
    }
  };
  title = createTitleScreen({ doc: document, onTraining: () => trainingUI.launch(), onGraphics: toggleGraphics,
    sound: document.getElementById('titleSoundBtn'), exit, onContinue: continueTitle,
    onInstructions: () => {
      if (game.state.phase === 'ready') { continueTitle(); return; }
      overlay.show({ fromTitle: true, onReturn: () => {
        title.show();
        document.getElementById('titleInstructionsBtn').focus();
      } });
    },
  });
  overlay = createInstructionOverlay({
    doc: document,
    version: __APP_VERSION__,
    onTraining: () => trainingUI.launch(),
    touch: () => ({ scheme: settings.touch, autoSteam: game.state.autoSteam, visible: onScreen.visible }),
    onStart: ({ fromTeaBreak, isNewPot }) => {
      settleInput();
      if (fromTeaBreak) return;
      if (isNewPot) {
        potUI.askNewPot();
        return;
      }
      if (!potUI.primary()) game.confirm();
      document.getElementById('game')?.focus({ preventScroll: true });
    },
    onClose: settleInput,
  });
  presentation = createPresentation({
    doc: document,
    game,
    resetInput: settleInput,
    onShowControls: (returnToMenu) => overlay.show({ fromTeaBreak: true, onReturn: returnToMenu }),
    onOpenMenu: () => { if (!overlay.fromTeaBreak) overlay.close(); },
    onTitle: title.show,
  });
  potUI = createPotUI({
    doc: document,
    sessions,
    progress,
    settleInput,
    getMode: () => currentMode,
    onActivate: ({ resumed = false } = {}) => {
      currentMode = game.state.mode;
      if (resumed && (controller.active || primaryTouch !== initialTouch) && currentMode === 'chill'
        && !settingsChosen && !hasControlPreference({ params, storage })) {
        applySettings({ touch: 'classic', autoSteam: game.state.autoSteam });
      } else game.setAutoSteam(settings.autoSteam);
      lastModeSyncKey = '';
      syncModeUI();
      // Continuing a saved pot raises no game event, so it is reported here.
      recordAnalytics('gameStarted');
    },
    onOpen: () => overlay.close(),
  });
  trainingUI = createTrainingUI({ doc: document, sessions, controls: { settle: settleInput,
    get released() { return controller?.active ? controller.released : controls.released; } },
    settings: () => ({ ...settings, multishot: controller?.active ? multishot : null }),
    visible: () => onScreen.visible, presentation, overlay, potUI });

  // Responsive Immersive Tabletop presentation; presentation only.
  const layout = createLayout({ doc: document, multishot, training: () => !!sessions.training,
    getPhase: () => (game.state.phase === 'paused' ? game.state.pausedFrom : game.state.phase) });

  controllerMenu = createControllerMenu({ doc: document, game, title, overlay, presentation, potUI,
    trainingUI, training: () => sessions.training });

  document.getElementById('mainBtn').addEventListener('click', () => {
    if (game.state.phase === 'reading') { game.confirm(); return; }
    if (!potUI.primary()) game.primaryAction();
  });

  const graphicsButton = document.getElementById('graphicsBtn');
  const titleGraphicsButton = document.getElementById('titleGraphicsBtn');
  const showQuality = () => {
    if (graphicsButton) graphicsButton.textContent = `Graphics: ${renderer.quality}`;
    titleGraphicsButton.textContent = `Graphics: ${renderer.quality}`;
  };
  function toggleGraphics() {
    renderer.quality = renderer.quality === 'high' ? 'low' : 'high';
    showQuality();
    try {
      localStorage.setItem(QUALITY_KEY, renderer.quality);
    } catch {
      // Storage may be unavailable (private mode); the choice just won't persist.
    }
  }
  graphicsButton?.addEventListener('click', toggleGraphics);
  showQuality();

  const version = document.getElementById('version');
  if (version) version.textContent = `VERSION ${__APP_VERSION__}`;

  // A resize repaints the moment already on screen: dt 0, so no time passes.
  const detachScaling = attachCanvasScaling(canvas, () => renderer.draw(strange.shown(game.state), effects.fx, 0, strange.view));
  // Decorative visitors in the stage gutters: stepped below, never part of the game.
  // With ?debug, ?ambientSeed=<number> fixes their cosmetic randomness and
  // ?ambientAnts=<0-12> replaces the display's population ceiling (for profiling).
  const ambientLayer = document.getElementById('ambientLayer');
  const ambient = ambientLayer ? createAmbient({ canvas: ambientLayer, quality: () => renderer.quality,
    seed: params.has('debug') ? seedFromUrl(params, 'ambientSeed') : undefined,
    ants: params.has('debug') ? seedFromUrl(params, 'ambientAnts') : undefined }) : null;

  // Holds and half-made gestures never cross into (or out of) the shortage.
  const RESETS = new Set(['paused', 'resumed', 'matchStart', 'roundStart', 'reading', 'shortage',
    'dayEnd', 'dayStart', 'chocolateStart', 'havocStart', 'havocEnd',
    'grindStart', 'grindFight', 'grindDefeat', 'grindEscape',
    'managerStart', 'managerFight', 'managerDefeat', 'managerEscape',
    'bossStart', 'bossFight', 'bossDefeat', 'bossEscape', 'gameover']);

  function handleEvents() {
    for (const event of game.drainEvents()) {
      recordAnalytics('handle', event, sessions.ordinary);
      sessions.handle(event);
      strange.handle(event);
      if (RESETS.has(event.type)) { controls.reset(); controller.settle(); }
      effects.handle(event);
      audio.handle(event);
      hud.handle(event);
      dayPalette.handle(event);
    }
  }

  const loop = createLoop((dt, frameTime) => {
    // A rewind holds time still: the simulation and its particles wait for it.
    if (!strange.holding) effects.update(dt, game.state);
    if (!controller.active) controls.update();
    handleEvents();
    if (overlay.isOpen && !overlay.hasReturn && game.state.phase !== 'ready') {
      overlay.close();
    }
    controller.update(frameTime, Date.now());
    handleEvents();
    const blocked = title.blocked || presentation.blocked || potUI.blocked || overlay.blocked;
    if (!blocked && !strange.holding) game.update(dt, controller.active ? controller.held : controls.held);
    handleEvents();
    analytics?.frame(game.state.phase, !blocked && sessions.ordinary);
    strange.update(dt, game.state, { blocked });
    for (const event of strange.drainEvents()) {
      if (event.type === 'strangeStart') game.noteStrange(); // the pot's plan follows its first
      effects.handle(event);
      audio.handle(event);
    }
    audio.update(game.state, dt, strange.view);
    // During a rewind, a recorded moment is drawn (and its score shown) in place of the live one.
    const shown = strange.shown(game.state);
    renderer.draw(shown, effects.fx, dt, strange.view);
    hud.update(shown);
    dayPalette.update(game.state, { quality: renderer.quality });
    presentation.update();
    potUI.update();
    syncModeUI();
    trainingUI.update();
    layout.update();
    title.update(dt, renderer.quality);
    if (controller.active) controllerMenu.refresh();
    // After the HUD and panels, so this frame's layout is the one measured.
    const s = game.state;
    ambient?.update(dt, { phase: s.phase, pausedFrom: s.pausedFrom, offer: !!s.offer, holding: strange.holding,
      readingReady: document.body.dataset.readingReady === 'true', readingKey: `${s.round}:${s.nextFortune}:${s.tea}`,
      blocked: title.blocked || presentation.blocked || potUI.blocked || overlay.blocked });
  });

  hud.update(game.state);
  dayPalette.update(game.state, { quality: renderer.quality });
  presentation.update();
  potUI.update();
  loop.start();

  const isDirectScenario = params.has('day') || params.has('cup') || params.has('fortune')
    || params.has('boss') || params.has('progress') || params.has('noOverlay');
  title.ready({ bypass: isDirectScenario && !params.has('holdSplash') });

  const instance = {
    game,
    stop() {
      loop.stop();
      controller.dispose();
      controls.dispose();
      onScreen.dispose();
      presentation.dispose();
      potUI.dispose();
      trainingUI.dispose();
      layout.dispose();
      overlay.dispose();
      title.dispose();
      sound.dispose();
      audio.dispose();
      ambient?.dispose();
      analyticsDisposed = true;
      pendingAnalytics.length = 0;
      analytics?.dispose();
      detachScaling();
      delete window[INSTANCE_KEY];
    },
  };
  window[INSTANCE_KEY] = instance;

  // ?debug exposes the running game for automated browser tests and tinkering.
  if (params.has('debug')) {
    window.__TEACUP__ = {
      game,
      effects,
      strange: {
        force: (kind) => strange.force(kind),
        schedule: (cups) => strange.schedule(cups),
        get active() { return strange.active; },
        get holding() { return strange.holding; },
        get recorded() { return strange.recorded; },
        view: strange.view,
      },
      version: __APP_VERSION__,
      config: CONFIG,
      ambient: ambient && { snapshot: () => ambient.snapshot(), summon: (n) => ambient.summon(n),
        socialize: (kind) => ambient.socialize(kind), crumble: () => ambient.crumble(),
        sweeten: (options) => ambient.sweeten(options), stealText: () => ambient.stealText() },
      settings: () => ({ ...settings }),
      // Read only: whether sound is on, unlocked, and what the AudioContext and master volume are doing.
      audio: () => audio.snapshot(),
      overlay: {
        show: (opts) => overlay.show(opts),
        close: () => overlay.close(),
        dismissPrimary: () => overlay.dismissPrimary(),
        get isOpen() { return overlay.isOpen; },
        get blocked() { return overlay.blocked; },
      },
    };
    if (import.meta.env.DEV) {
      window.__TEACUP__.createCheckpoint = () => prepareCheckpoint(sessions);
      window.__TEACUP__.restoreCheckpoint = () => { controls.settle(); return sessions.continuePot(); };
      window.__TEACUP__.saveSchema = () => POT_SCHEMA_VERSION;
      window.__TEACUP__.practiceDay = (mode = 'end') => {
        const result = prepareDayPractice(game, mode);
        controls.reset();
        return result;
      };
      if (params.has('day')) window.__TEACUP__.practiceDay(params.get('day'));
      // A fresh pot brewed straight into a cup (cup 2 by default) under a chosen fortune, through the real reading
      // hand-off (so it lasts exactly that one cup). ?fortune=karma does this on load.
      window.__TEACUP__.brewWithFortune = (id = 'karma', { cup = 2 } = {}) => {
        if (!Object.hasOwn(FORTUNES, id)) return false;
        excludeScenario(game);
        game.state.phase = 'gameover';
        game.restart();
        Object.assign(game.state, { round: Math.max(1, cup - 1), phase: 'reading', readingTime: 10, nextFortune: id, offer: null,
          grindAfter: null, havocDue: false, grindDue: false, shortageDue: false });
        game.primaryAction();
        controls.reset();
        return game.state.fortune === id;
      };
      if (params.has('fortune')) window.__TEACUP__.brewWithFortune(params.get('fortune'));
      // The Cup Remembers: healthy, cracked, critical, leaf, repair, seams or shatter (see dev/cup.js).
      window.__TEACUP__.cup = (mode = 'cracked') => {
        const ok = prepareCup(game, mode);
        controls.reset();
        return ok;
      };
      if (params.has('cup') && params.get('cup') !== 'migrated') window.__TEACUP__.cup(params.get('cup'));
      // The Mycelium Manager (see dev/manager.js): ?boss=manager&visit=N meets it at once (1 = the
      // milestone, 2+ the rematches); ?progress=manager starts Chapter 2's fifth cup, a few leaves
      // from done, so the reading, the fight, Chapter 3 and its first Mushroom Tea follow for real.
      window.__TEACUP__.manager = (visit = 1) => {
        const ok = prepareManager(game, visit);
        controls.reset();
        return ok;
      };
      window.__TEACUP__.managerProgression = () => {
        const ok = prepareProgression(game);
        controls.reset();
        return ok;
      };
      if (params.get('boss') === 'manager') window.__TEACUP__.manager(params.get('visit') ?? 1);
      if (params.get('progress') === 'manager') window.__TEACUP__.managerProgression();
    }
  }
  return instance;
}

boot();
