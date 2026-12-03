import { expect } from '@playwright/test';

// Observe the production Canvas and Web Audio calls from the browser.
function instrument() {
  const observed = { badges: [], pulses: [], scales: [], markers: 0, links: [], notes: [], events: [] };
  window.__tabletopTest = observed;
  const canvas = window.CanvasRenderingContext2D.prototype;
  const { fillText, stroke, scale } = canvas;
  canvas.fillText = function (text, ...args) {
    if (this.canvas.id === 'game' && /^(Single|Duet|Trio|Cadence) · \d+$/.test(text)) {
      observed.badges.push({ text, alpha: this.globalAlpha });
    }
    return fillText.call(this, text, ...args);
  };
  canvas.stroke = function (...args) {
    if (this.canvas.id === 'game') {
      if (this.strokeStyle === '#ffdc88') observed.pulses.push(this.lineWidth);
      if (this.strokeStyle === '#a7f1d2' && this.lineWidth === 3.5) observed.markers++;
      if (this.strokeStyle === '#a7f1d2' && [2, 3].includes(this.lineWidth)) {
        observed.links.push({ width: this.lineWidth, dash: this.getLineDash(), alpha: this.globalAlpha });
      }
    }
    return stroke.apply(this, args);
  };
  canvas.scale = function (x, y) {
    if (this.canvas.id === 'game') observed.scales.push(x);
    return scale.call(this, x, y);
  };

  const audio = window.AudioContext.prototype;
  const create = audio.createOscillator;
  audio.createOscillator = function () {
    const osc = create.call(this);
    const note = { stops: [] };
    const { start, stop } = osc;
    const set = osc.frequency.setValueAtTime;
    osc.frequency.setValueAtTime = function (hz, time) {
      note.hz ??= hz;
      return set.call(this, hz, time);
    };
    osc.start = function (at) {
      Object.assign(note, { at, shape: osc.type });
      observed.notes.push(note);
      return start.call(this, at);
    };
    osc.stop = function (at) {
      note.stops.push(at ?? null);
      return stop.call(this, at);
    };
    return osc;
  };
}

export async function openTable(page, { isMobile, mode = 'arcade', sound = false } = {}) {
  await page.emulateMedia({ reducedMotion: isMobile ? 'reduce' : 'no-preference' });
  await page.addInitScript(instrument);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('requestfailed', (request) => errors.push(request.url()));
  page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto(`./?debug&noOverlay&seed=1001&tea=house&touch=classic&autosteam=off&analytics=off&mode=${mode}`);
  await page.evaluate(() => {
    const { game, effects } = window.__TEACUP__;
    const observation = window.__tabletopTest;
    // Step the real simulation by hand while the browser keeps drawing and handling input.
    const { update } = game;
    observation.step = (frames = 16) => {
      for (let frame = 0; frame < frames; frame++) update(1 / 60);
    };
    game.update = () => {};
    const { handle } = effects;
    effects.handle = (event) => {
      if (['precisionHit', 'saucerCarom', 'kill', 'dartWarn'].includes(event.type)) observation.events.push(event);
      handle(event);
    };
    observation.leaf = (angle, radius = 200) =>
      ({ kind: 'leaf', angle, radius, speed: 0, wiggle: 0, size: 10, alpha: 1 });
  });
  const activate = (selector) => isMobile ? page.locator(selector).tap() : page.locator(selector).click();
  await activate('#mainBtn');
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing');
  if (sound) {
    await activate('#headerSoundBtn');
    await expect.poll(() => page.evaluate(() => window.__TEACUP__.audio().unlocked)).toBe(true);
  }
  await page.locator('#game').focus();
  const fire = () => isMobile ? activate('[data-hold="fire"]:visible') : page.keyboard.press('Space');
  return { fire, errors };
}

// Snapshot a fresh frame so disappearance and reduced-motion assertions cannot
// read marks left over from earlier draws.
export function readTable(page) {
  return page.evaluate(async () => {
    const table = window.__tabletopTest;
    Object.assign(table, { badges: [], pulses: [], scales: [], markers: 0, links: [] });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const { badges, pulses, scales, markers, links, notes, events } = table;
    return { badges, pulses, scales, markers, links, notes, events };
  });
}
