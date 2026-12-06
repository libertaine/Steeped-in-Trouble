/* global window, document, performance, URLSearchParams */
// Isolated live-engine playable controller diagnostic for DECK-R0.
// Imports the unmodified Steeped in Trouble v0.28.0 simulation, input,
// renderer, effects, and procedural audio modules alongside the research-only
// gamepad-adapter.mjs bridge. Touches zero localStorage keys.

import { createGame } from '../../../src/core/game.js';
import { createLoop } from '../../../src/core/timing.js';
import { createControls } from '../../../src/input/controls.js';
import { createRenderer } from '../../../src/rendering/renderer.js';
import { createEffects } from '../../../src/rendering/effects.js';
import { createAudio } from '../../../src/audio/audio.js';
import { tabletop } from '../../../src/gameplay/tabletop.js';
import { createGamepadAdapter } from './gamepad-adapter.mjs';

const canvas = document.getElementById('game');
const modeSelect = document.getElementById('modeSelect');
const multishotSelect = document.getElementById('multishotSelect');
const soundBtn = document.getElementById('soundBtn');
const restartBtn = document.getElementById('restartBtn');
const hudOut = document.getElementById('hudOut');
const eventOut = document.getElementById('eventOut');

const params = new URLSearchParams(window.location.search);
const seed = params.has('seed') ? Number(params.get('seed')) : 2026;
let game = createGame({ seed: Number.isFinite(seed) ? seed : 2026, mode: modeSelect.value });
const effects = createEffects();
const renderer = createRenderer(canvas, { quality: 'high' });
const audio = createAudio({ enabled: false });
const adapter = createGamepadAdapter({ multishotBinding: multishotSelect.value });

const logs = [];
const startTime = performance.now();
function log(msg) {
  const ms = Math.round(performance.now() - startTime);
  logs.push(`${String(ms).padStart(6, ' ')}ms · ${msg}`);
  if (logs.length > 60) logs.shift();
  eventOut.textContent = logs.slice(-10).join('\n');
}

let activeSource = 'NONE';
const actionCounts = {
  moveLeft: 0, moveRight: 0, steam: 0, milk: 0, multishot: 0, confirm: 0, back: 0, pause: 0,
};

function updateSoundLabel() {
  soundBtn.textContent = `Sound: ${audio.enabled ? 'on' : 'off'}`;
}
soundBtn.addEventListener('click', () => {
  audio.toggle();
  updateSoundLabel();
  log(`audio toggled -> ${audio.enabled ? 'on' : 'off'} (state=${audio.snapshot().context})`);
  canvas.focus({ preventScroll: true });
});

function rebuildGame() {
  game = createGame({ seed: Number.isFinite(seed) ? seed : 2026, mode: modeSelect.value });
  adapter.settle();
  controls.reset();
  log(`new sandbox pot (${modeSelect.value})`);
  canvas.focus({ preventScroll: true });
}
modeSelect.addEventListener('change', rebuildGame);
restartBtn.addEventListener('click', rebuildGame);
multishotSelect.addEventListener('change', () => {
  adapter.setMultishotBinding(multishotSelect.value);
  log(`multishot binding -> ${multishotSelect.value}`);
  canvas.focus({ preventScroll: true });
});

const controls = createControls({
  doc: document,
  commands: {
    fire: () => { activeSource = 'KEYBOARD'; actionCounts.steam += 1; return game.fireSteam(); },
    milk: () => { activeSource = 'KEYBOARD'; actionCounts.milk += 1; return game.pourMilk(); },
    sugar: () => { activeSource = 'KEYBOARD'; actionCounts.multishot += 1; return game.sugarBurst(); },
    confirm: () => { activeSource = 'KEYBOARD'; actionCounts.confirm += 1; return game.confirm(); },
    togglePause: () => { activeSource = 'KEYBOARD'; actionCounts.pause += 1; return game.togglePause(); },
    restart: () => game.restart(),
    pause: () => game.pause(),
    choose: (i) => game.chooseUpgrade(i) || game.chooseDay(i === 0 ? 'fresh' : 'keep'),
  },
  enabled: () => document.visibilityState !== 'hidden',
});

window.addEventListener('blur', () => {
  adapter.settle();
  game.pause();
  log('window blur -> paused + neutral gate re-armed');
});

function setTile(act, on) {
  const el = document.querySelector(`.tile[data-act="${act}"]`);
  if (!el) return;
  el.classList.toggle('on', on);
  el.lastElementChild.textContent = on ? 'ACTIVE' : String(actionCounts[act]);
}

const RESETS = new Set(['paused', 'resumed', 'matchStart', 'roundStart', 'reading', 'gameover']);
function drain() {
  for (const ev of game.drainEvents()) {
    if (RESETS.has(ev.type)) {
      controls.reset();
      adapter.settle();
    }
    effects.handle(ev);
    audio.handle(ev);
    if (ev.type === 'precisionHit') log(`precision streak=${ev.streak} tier=${ev.tier}`);
    else if (ev.type === 'saucerCarom') log(`SAUCER CAROM! streak=${ev.streak}`);
    else if (['matchStart', 'roundStart', 'reading', 'paused', 'resumed', 'gameover'].includes(ev.type)) {
      log(`game:${ev.type}`);
    }
  }
}

const loop = createLoop((dt) => {
  const snap = adapter.poll();
  if (snap.connectedNew) log(`gamepad connected #${snap.activePad.index} (${snap.activePad.id})`);
  if (snap.disconnectedActive) {
    game.pause();
    log('active gamepad disconnected -> auto-paused');
  }

  if (snap.anyActivity) {
    activeSource = `GAMEPAD #${snap.activePad.index}`;
    audio.unlock();
  }

  for (const act of snap.pressed) {
    if (Object.hasOwn(actionCounts, act)) actionCounts[act] += 1;
    if (act === 'steam') game.fireSteam();
    else if (act === 'milk') {
      if (game.pourMilk()) log('MILK poured (L2)');
    } else if (act === 'multishot') {
      if (game.sugarBurst()) log('SUGAR 7-lane burst (R1/X)');
    } else if (act === 'confirm') {
      if (game.state.phase === 'paused') game.resume();
      else if (game.state.offer) game.chooseUpgrade(0);
      else game.confirm();
    } else if (act === 'back') {
      if (game.state.phase === 'paused') game.resume();
    } else if (act === 'pause') {
      game.togglePause();
    } else if (act === 'mute') {
      audio.toggle();
      updateSoundLabel();
    }
  }

  // Merge unmodified createControls() holds with gamepad adapter holds.
  const mergedInput = {
    left: controls.held.left || snap.held.moveLeft,
    right: controls.held.right || snap.held.moveRight,
    fire: controls.held.fire || snap.held.steam,
  };

  controls.update();
  drain();
  effects.update(dt, game.state);
  game.update(dt, mergedInput);
  drain();
  audio.update(game.state, dt, null);
  renderer.draw(game.state, effects.fx, dt, null);

  setTile('moveLeft', mergedInput.left);
  setTile('moveRight', mergedInput.right);
  setTile('steam', mergedInput.fire);
  setTile('milk', snap.held.milk);
  setTile('multishot', snap.held.multishot);
  setTile('confirm', snap.held.confirm);
  setTile('back', snap.held.back);
  setTile('pause', snap.held.pause);

  const cup = tabletop(game.state);
  const s = game.state;
  const padLine = snap.activePad
    ? `#${snap.activePad.index} ${snap.activePad.id} (${snap.activePad.mapping}, ${snap.armed ? 'ARMED' : 'RELEASE TO NEUTRAL'})`
    : 'None (press a controller button)';
  hudOut.textContent = [
    `Phase:     ${s.phase.toUpperCase()}  |  Mode: ${s.mode.toUpperCase()}  |  Cup: ${s.round}`,
    `Score:     ${s.score}  |  Leaves: ${s.kills}/${s.target}  |  Lives: ${s.lives}`,
    `Resources: Milk ${s.milkLeft}  |  Sugar ${s.sugarLeft}  |  Strainer ${s.strainerLeft}`,
    `Precision: Streak ${cup?.streak ?? 0}  |  Caroms ${cup?.caroms ?? 0}`,
    `Source:    ${activeSource}  |  Audio: ${audio.enabled ? audio.snapshot().context : 'muted'}`,
    `Pad:       ${padLine}`,
    `Analog:    LX=${snap.analog.leftX.toFixed(2)}  L2=${snap.analog.l2.toFixed(2)}  R2=${snap.analog.r2.toFixed(2)}`,
    `Combos:    ${snap.simultaneous.join(' | ') || 'none'}`,
  ].join('\n');
});

// Expose read-only inspection hook strictly inside this research sandbox.
window.__DECK_R0_SANDBOX__ = {
  getGame: () => game,
  getAdapter: () => adapter,
  getCounts: () => ({ ...actionCounts }),
  getAudio: () => audio.snapshot(),
  getStreak: () => tabletop(game.state)?.streak ?? 0,
};

loop.start();
