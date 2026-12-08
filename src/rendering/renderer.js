// Draws the game from state. Rendering reads state but never changes it.
//
// All drawing uses the logical coordinate system (CONFIG.arena width × height,
// origin at the top-left); draw() scales it onto the canvas backing store.

import { CONFIG } from '../config.js';
import { PHASE } from '../core/state.js';
import { LANES, LANE_STEP, TAU, laneAngle, toCanvasPoint as polar, wrapLane } from '../gameplay/arena.js';
import { FORTUNES, glyphPoint } from '../gameplay/fortunes.js';
import { readingReadyAt } from '../core/game.js';
import { COMBOS } from '../gameplay/combos.js';
import { spoonLane } from '../gameplay/player.js';
import { havocInProgress } from '../gameplay/chocolate.js';
import { grindInProgress } from '../gameplay/grind.js';
import { TEAS, currentStageLength } from '../gameplay/teas.js';
import { createGrindPainter } from './grind.js';
import { createManagerPainter } from './mycelium.js';
import { createBossPainter } from './bosses.js';
import { canvasPrompt } from '../ui/inputPrompts.js';
import { bossInProgress } from '../gameplay/bosses.js';
import { managerInProgress } from '../gameplay/mycelium.js';
import { createTeaPainter } from './tea.js';
import { createShortagePainter } from './shortage.js';
import { createPorcelainPainter } from './porcelain.js';
import { drawCarom, drawPrecisionBadge } from './tabletop.js';

const { width: W, height: H, centerX: CX, centerY: CY, rimRadius: OUTER } = CONFIG.arena;
const { revealAt, lieRetractAt } = CONFIG.fortunes;
const CHOC = CONFIG.chocolate;
const GOLD = '#ffd45e';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (t) => t * t * (3 - 2 * t);
const MONO = 'ui-monospace,monospace';

/**
 * The lane the aim highlight shows. It is always the lane the next shot takes,
 * because it asks the same question the weapons do (spoonLane()).
 */
export const aimedLane = (state) => spoonLane(state);

const AIM = {
  steam: '#d4ecff',
  golden: '#ffe08a',
  sugar: '#fff1c4',
  flame: '#ffb36b',
  valve: '#ffcf6a', // the coffee boss's open safety valve
  danger: '#ff5a3a', // and the lanes it is about to scald
  root: '#9be8c0', // the Mycelium Manager's roots sprouting
  invite: '#b77cff', // and the lanes its meeting has invited
};
const AIM_FADE = 0.12; // seconds for the highlight to cross-fade to a new lane

const KARMA = '#ffa6d9'; // Karma's rim and the leaves it has warned

// Strange Brews: leaf behaviours and Chai's currents. Each also has its own shape or arrow, never colour alone.
const DART = '#d9f59a';
const WANDER = '#d7c2f6';
const SPICE = '#ffb85c';
// Mushroom Tea: the puffball, its ripening warning, and its spores.
const PUFF = '#efe2d4';
const PUFF_SPOTS = '#a46fb8';
const RIPE = '#ffa25c';
const SPORE = '#8ef0dc';
const SPORE_RADIUS = CONFIG.spores.radius;
// Strange Happenings: the impostor's ghostly silver, and the rewind's tape tint.
const IMPOSTOR = { fill: '#dcd0ff', edge: '#3a2d5c', glow: '#b48cff', blur: 16, bowl: '#7a62b8', golden: false };
const IMPOSTOR_LOW = { ...IMPOSTOR, blur: 0 };
const TAPE = '#7fd6e8';

/** Is the spoon aiming right now (a round, the toasting, or the boss fight in progress, or paused during one)? */
function aiming(state) {
  const havoc = havocInProgress(state);
  if (havoc) return havoc.stage === 'play';
  const grind = grindInProgress(state);
  if (grind) return grind.stage === 'fight';
  const manager = managerInProgress(state);
  if (manager) return manager.stage === 'fight';
  const boss = bossInProgress(state);
  if (boss) return boss.stage === 'fight';
  return state.phase === PHASE.PLAYING || state.phase === PHASE.PAUSED;
}

function aimColor(state) {
  if (state.goldenSpoon > 0) return AIM.golden;
  return havocInProgress(state) ? AIM.flame : AIM.steam;
}

// Marshmallow colours by doneness (one step per flame), and once burned.
const COOKED = ['#fffaf2', '#f7e6c6', '#ebb86e', '#dc9c4c', '#c7792b'];
const BURNED = '#3a2417';

/** What the cup says when the havoc is over. Picked from the result, so it never changes mid-card. */
function havocQuip(summary) {
  const burned = summary.burned + summary.crumbled;
  if (summary.perfect + summary.toasted === 0) return 'The marshmallows remain uncooked. The cup is not angry, just disappointed.';
  if (burned >= 4 && burned > summary.perfect) return 'The cup would like a word about the smoke.';
  if (summary.grade === 'great') return 'The leaves are speechless. Briefly.';
  if (summary.grade === 'good') return 'A respectable toast. The cup is mildly impressed.';
  return 'Back to the tea, then.';
}

const HAVOC_REWARD = {
  great: (s) => `Master chocolatier: +${s.bonus}, and an extra sugar burst next cup`,
  good: (s) => `Nicely toasted: +${s.bonus}, and an extra sugar burst next cup`,
  modest: () => `Five perfect marshmallows earn a bonus. Next time!`,
};

/** A colour at a given opacity: '#rrggbb' or 'hsl(h, s%, l%)'. */
function fade(color, alpha) {
  if (color.startsWith('#')) return `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
  return color.replace(/^hsl\((.*)\)$/, `hsla($1, ${alpha})`);
}

function pulseColor(tone, lane) {
  if (tone === 'nova') return `hsl(${Math.round((lane / LANES) * 360)}, 100%, 78%)`;
  return AIM[tone] ?? AIM.steam;
}

const OVERLAY_TEXT = {
  [PHASE.READY]: {
    heading: 'A STORM IS STEEPING',
    title: 'Steeped in Trouble',
    line: () => 'Steer the spoon • fire steam',
    hint: (source) => canvasPrompt('readyHint', source),
  },
  [PHASE.PAUSED]: {
    heading: 'THE CUP IS PAUSED',
    title: 'Take a little sip',
    line: (state, source) => canvasPrompt('paused', source),
    hint: '',
  },
  [PHASE.GAME_OVER]: {
    heading: 'STRUCTURAL FAILURE',
    title: 'The cup has had enough.',
    line: () => 'Management regrets to announce a structural failure.',
    score: (state) => `Final score: ${state.score}`,
    hint: (source) => canvasPrompt('newPot', source),
  },
};

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ quality?: 'high' | 'low', source?: () => 'keyboard' | 'gamepad' | 'touch' }} [options]
 *   graphics quality can be changed later via renderer.quality; source names the input
 *   the prompts drawn on the canvas should describe (keyboard by default)
 */
export function createRenderer(canvas, { quality = 'high', source = () => 'keyboard' } = {}) {
  const prompt = (kind) => canvasPrompt(kind, source());
  const ctx = canvas.getContext('2d');
  let time = 0; // animation clock, independent of the simulation
  const leafGradients = new Map();
  const GUIDE_HALF = OUTER + 4;
  const GUIDE_BOX = GUIDE_HALF * 2;
  let guideCanvas = null;
  let guideScale = 0;
  const tea = createTeaPainter(ctx);
  const porcelain = createPorcelainPainter(ctx);
  const espresso = createGrindPainter(ctx, { circle, text, laneBeam, prompt, highQuality: () => renderer.quality === 'high' });
  const office = createManagerPainter(ctx, { circle, text, prompt, highQuality: () => renderer.quality === 'high' });
  const stage = createBossPainter(ctx, { circle, text, laneBeam, prompt, highQuality: () => renderer.quality === 'high' });
  const drawShortage = createShortagePainter(ctx, { circle, text });
  const aim = { lane: null, prev: null, fade: 1 }; // the highlighted lane, and the one fading out

  function leafGradient(color, size) {
    const s = Math.round(size * 2) / 2;
    const key = `${color}:${s}`;
    let fill = leafGradients.get(key);
    if (!fill) {
      fill = ctx.createLinearGradient(-s * 0.7, -s * 0.9, s * 0.7, s * 0.9);
      fill.addColorStop(0, '#fff2c2');
      fill.addColorStop(0.28, color);
      fill.addColorStop(1, '#4b5b34');
      if (leafGradients.size > 200) leafGradients.clear();
      leafGradients.set(key, fill);
    }
    return fill;
  }

  function line(a, b, color, width = 1, opacity = 1) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function circle(x, y, r, color, width = 1, fill = false, opacity = 1) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }

  function text(t, x, y, size, color, align = 'center', font = 'Georgia,serif', style = '') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = `${style}${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y);
    ctx.restore();
  }

  function leafShape(x, y, size, rotation, color, opacity = 1, urgent = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = leafGradient(color, size);
    ctx.strokeStyle = urgent > 0 ? '#7a2512' : '#14261c';
    ctx.lineWidth = urgent > 0 ? 1.45 : 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.88, -size * 0.42, size * 0.92, size * 0.64, 0, size);
    ctx.bezierCurveTo(-size * 0.82, size * 0.54, -size * 0.92, -size * 0.42, 0, -size);
    ctx.fill();
    ctx.stroke();
    // Wet glossy sheen along the upper-left blade edge.
    ctx.fillStyle = 'rgba(255, 250, 232, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-size * 0.24, -size * 0.24, size * 0.22, size * 0.48, -0.25, 0, TAU);
    ctx.fill();
    // Midrib and delicate lateral botanical veins.
    ctx.strokeStyle = 'rgba(252, 238, 192, 0.52)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.82);
    ctx.lineTo(0, size * 0.74);
    for (const vy of [-0.32, 0.08, 0.42]) {
      ctx.moveTo(0, size * vy);
      ctx.lineTo(size * 0.36, size * (vy - 0.2));
      ctx.moveTo(0, size * vy);
      ctx.lineTo(-size * 0.36, size * (vy - 0.2));
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Pre-bake static etched cup guides, compass hub and soft glare once per scale. */
  function bakeGuides(scale) {
    const q = Math.max(guideScale, Math.round(clamp(scale * 1.16, 1, 2.5) * 4) / 4);
    if (guideCanvas && q === guideScale) return guideCanvas;
    guideScale = q;
    const px = Math.ceil(GUIDE_BOX * q);
    const c = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(px, px)
      : Object.assign(document.createElement('canvas'), { width: px, height: px });
    const g = c.getContext('2d');
    g.setTransform(q, 0, 0, q, -(CX - GUIDE_HALF) * q, -(CY - GUIDE_HALF) * q);
    for (let ring = 1; ring <= 4; ring++) {
      g.globalAlpha = ring === 4 ? 0.24 : 0.055;
      g.strokeStyle = '#f3e3bd';
      g.lineWidth = ring === 4 ? 1.2 : 0.65;
      g.beginPath();
      g.arc(CX, CY, (ring * OUTER) / 4, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < LANES; i++) {
      const a = laneAngle(i);
      const major = i % 2 === 0;
      const p0 = polar(30, a);
      const p1 = polar(OUTER - 4, a);
      g.globalAlpha = major ? 0.12 : 0.065;
      g.strokeStyle = '#efdcb3';
      g.lineWidth = major ? 0.85 : 0.6;
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.stroke();
      const t0 = polar(OUTER - 8, a);
      const t1 = polar(OUTER - 2, a);
      g.globalAlpha = major ? 0.34 : 0.18;
      g.strokeStyle = '#f5dfb2';
      g.lineWidth = major ? 1.5 : 1;
      g.beginPath();
      g.moveTo(t0.x, t0.y);
      g.lineTo(t1.x, t1.y);
      g.stroke();
    }
    g.globalAlpha = 0.32;
    g.strokeStyle = '#e6ca91';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(CX, CY, 30, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(CX, CY, OUTER - 1, 0, TAU);
    g.clip();
    const glare = g.createLinearGradient(CX - 250, CY - 240, CX + 220, CY + 240);
    glare.addColorStop(0, '#f3ead914');
    glare.addColorStop(0.35, '#ffffff02');
    glare.addColorStop(1, '#0000001a');
    g.fillStyle = glare;
    g.fillRect(CX - OUTER, CY - OUTER, OUTER * 2, OUTER * 2);
    guideCanvas = c;
    return c;
  }

  /** Delicate hand-etched cup guides & antique compass hub — readable without sci-fi sonar clutter. */
  function drawGuides(scale) {
    ctx.drawImage(bakeGuides(scale), CX - GUIDE_HALF, CY - GUIDE_HALF, GUIDE_BOX, GUIDE_BOX);
  }

  /** Subtle rising steam ribbons above the freshly poured cup (High quality, non-reduced motion). */
  function drawAmbientSteam(reduced) {
    if (reduced || renderer.quality !== 'high') return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const cycle = ((time * (0.14 + k * 0.025) + k * 0.27) % 1);
      const env = Math.sin(Math.PI * cycle);
      const x0 = CX + (k - 1.5) * 86 + Math.sin(time * 0.45 + k * 2.1) * 18;
      const y0 = CY + 75 - cycle * 210;
      const w = 22 + cycle * 28;
      ctx.globalAlpha = 0.055 * env;
      ctx.strokeStyle = '#fff9eb';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + 55);
      ctx.bezierCurveTo(
        x0 + Math.sin(time * 0.9 + k) * 26, y0 + 18,
        x0 - Math.cos(time * 0.8 + k * 1.4) * 26, y0 - 22,
        x0 + Math.sin(time * 0.7 + k * 2) * 18, y0 - 60,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Follow the aimed lane, cross-fading from the previous one. Hidden between rounds. */
  function trackAim(state, dt) {
    const lane = aiming(state) ? aimedLane(state) : null;
    if (lane !== aim.lane) {
      aim.prev = aim.lane;
      aim.lane = lane;
      aim.fade = 0;
    }
    aim.fade = Math.min(1, aim.fade + dt / AIM_FADE);
  }

  /** A soft beam down one lane, brightest at the rim and fading towards the centre. */
  function laneBeam(lane, strength, color) {
    if (strength <= 0.01) return;
    const a = laneAngle(lane);
    const rim = polar(OUTER - 8, a);
    const hub = polar(32, a);
    const beam = ctx.createLinearGradient(rim.x, rim.y, hub.x, hub.y);
    beam.addColorStop(0, color);
    beam.addColorStop(0.5, fade(color, 0.4));
    beam.addColorStop(1, fade(color, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = beam;
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, 0.13 * strength);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(rim.x, rim.y);
    ctx.lineTo(hub.x, hub.y);
    ctx.stroke();
    ctx.globalAlpha = Math.min(1, 0.42 * strength);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * The aimed lane, highlighted beneath the action, plus a flash down each
   * lane that has just fired.
   */
  function drawAimBeams(state, fx) {
    const color = aimColor(state);
    if (state.training?.stage === 3 && state.training.preview > 0) {
      for (const offset of CONFIG.sugar.laneOffsets) laneBeam(wrapLane(spoonLane(state) + offset), .6, AIM.sugar);
    }
    if (aim.prev !== null && aim.fade < 1) laneBeam(aim.prev, 1 - aim.fade, color);
    if (aim.lane !== null) laneBeam(aim.lane, aim.fade, color);
    for (const pulse of fx.aimPulses ?? []) {
      const u = pulse.time / pulse.life;
      for (const lane of pulse.lanes) {
        laneBeam(lane, 2.6 * u * u, pulseColor(pulse.tone, lane));
      }
    }
  }

  /** The firing point: a bright chevron where the shot will appear, and a short arc of rim above it. */
  function rimMarker(lane, strength, color, pulse = 0) {
    if (strength <= 0.01) return;
    const a = laneAngle(lane);
    const tip = polar(OUTER - 13, a);
    ctx.save();
    ctx.globalAlpha = strength * (0.7 + 0.3 * pulse);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4 + 1.6 * pulse;
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER - 2, a - LANE_STEP * 0.26, a + LANE_STEP * 0.26);
    ctx.stroke();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(a);
    if (renderer.quality === 'high') {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10 + 10 * pulse;
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-6.5, 0); // points into the cup
    ctx.lineTo(1.5, -4.6);
    ctx.lineTo(-0.5, 0);
    ctx.lineTo(1.5, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (pulse > 0) circle(tip.x, tip.y, 6 + 16 * (1 - pulse), color, 1.6, false, pulse * strength);
  }

  function drawAimMarkers(state, fx) {
    const color = aimColor(state);
    if (state.training?.stage === 0) rimMarker(spoonLane(state), 1, AIM.steam);
    let flash = 0;
    for (const pulse of fx.aimPulses ?? []) {
      if (pulse.lanes.includes(aim.lane)) flash = Math.max(flash, pulse.time / pulse.life);
    }
    if (aim.prev !== null && aim.fade < 1) rimMarker(aim.prev, 1 - aim.fade, color);
    if (aim.lane !== null) rimMarker(aim.lane, aim.fade, color, flash);
  }

  /** The slowed wedge under each milk cloud; the marbled wisps live in the tea. */
  function drawClouds(clouds) {
    for (const c of clouds) {
      const alpha = Math.min(1, c.time / 0.75) * Math.min(1, (c.duration - c.time) / 0.5);
      const wash = ctx.createRadialGradient(CX, CY, 20, CX, CY, OUTER - 12);
      wash.addColorStop(0, 'rgba(240,232,214,0)');
      wash.addColorStop(0.35, 'rgba(240,232,214,0.08)');
      wash.addColorStop(1, 'rgba(240,232,214,0.17)');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.moveTo(CX, CY);
      const half = LANE_STEP * 1.55 * c.spread;
      ctx.arc(CX, CY, OUTER - 12, c.angle - half, c.angle + half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f4ecdc';
      ctx.lineWidth = 1;
      ctx.globalAlpha = alpha * 0.22;
      ctx.stroke();
      if (c.drift) {
        // The Perfect Storm: cream and amber streaks wheeling round with the current.
        ctx.clip();
        ctx.lineCap = 'round';
        for (let k = 0; k < 7; k++) {
          const r = 70 + k * 27;
          const start = c.angle - half + ((time * Math.sign(c.drift) * (0.9 + k * 0.13) + k * 0.7) % (half * 2));
          ctx.strokeStyle = k % 2 ? '#f4ecdc' : '#e8a95a';
          ctx.lineWidth = 3 + (k % 3);
          ctx.globalAlpha = alpha * (k % 2 ? 0.28 : 0.22);
          ctx.beginPath();
          ctx.arc(CX, CY, r, start, start + half * 0.55);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /** The Silver Tornado: a bright band of churned tea along the rim behind the spoon. */
  function drawWake(wake) {
    if (!wake) return;
    const from = wake.angle - wake.dir * wake.arc;
    const [a0, a1] = wake.dir > 0 ? [from, wake.angle] : [wake.angle, from];
    ctx.save();
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = 0.16 + 0.08 * k + 0.06 * Math.sin(time * 20 + k * 2);
      ctx.strokeStyle = k === 2 ? '#ffffff' : '#d8eef0';
      ctx.lineWidth = wake.depth * (1 - k * 0.3);
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER - wake.depth / 2, a0, a1);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** An unexpected brew, announced at the top of the cup the first time it happens. */
  function drawDiscovery(discovery) {
    if (!discovery) return;
    const combo = COMBOS[discovery.id];
    const age = discovery.life - discovery.time;
    const a = clamp(Math.min(age / 0.25, discovery.time / 0.6), 0, 1);
    const y0 = CY - 248;
    ctx.save();
    ctx.globalAlpha = a * 0.96;
    ctx.shadowColor = 'rgba(20, 12, 5, 0.32)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#faf2df';
    cardPath(CX - 204, y0, 408, 72, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#b98b34';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = `hsl(${(time * 140) % 360}, 65%, 52%)`;
    ctx.lineWidth = 1;
    cardPath(CX - 199, y0 + 4.5, 398, 63, 8);
    ctx.stroke();
    ctx.globalAlpha = a;
    const pop = 1 + 0.22 * Math.max(0, 1 - age / 0.3);
    text('✦ UNEXPECTED BREW DISCOVERED ✦', CX, y0 + 16, 10.5, '#7c5318', 'center', MONO, 'bold ');
    text(combo.name, CX, y0 + 37, 21 * pop, '#18372a', 'center', 'Georgia,serif', 'bold ');
    text(combo.words, CX, y0 + 58, 12.5, '#4b5a4c', 'center', 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /** Sculpted heirloom Victorian teaspoon silhouette (concave bowl inward over tea, fiddle handle outward). */
  function spoonHandlePath() {
    ctx.beginPath();
    ctx.moveTo(-2.4, -3.5);
    ctx.bezierCurveTo(-2.1, -13, -4.6, -21, -5.2, -26.5);
    ctx.bezierCurveTo(-5.5, -31.5, 5.5, -31.5, 5.2, -26.5);
    ctx.bezierCurveTo(4.6, -21, 2.1, -13, 2.4, -3.5);
    ctx.closePath();
  }

  function spoonBowlPath(sugarLevel = 0) {
    const bw = 10.4 + 1.15 * sugarLevel;
    const bh = 13.8 + 1.15 * sugarLevel;
    const cy = 8.4 + 0.5 * sugarLevel;
    ctx.beginPath();
    ctx.moveTo(0, cy - bh);
    ctx.bezierCurveTo(bw * 1.12, cy - bh * 0.65, bw * 1.12, cy + bh * 0.72, 0, cy + bh);
    ctx.bezierCurveTo(-bw * 1.12, cy + bh * 0.72, -bw * 1.12, cy - bh * 0.65, 0, cy - bh);
    ctx.closePath();
  }

  /** How the spoon looks: heirloom sterling silver, mirror-polished silver, or 24k burnished gold. */
  function spoonLook(state) {
    if (state.goldenSpoon > 0) {
      return {
        hi: '#fff8d4',
        fill: '#f2c654',
        lo: '#a87414',
        edge: '#4d3105',
        glow: GOLD,
        blur: 24,
        bowlHi: '#d49d2a',
        bowlLo: '#7e540c',
        ribbon: '#b92d23',
        ribbonHi: '#f06a5c',
        golden: true,
      };
    }
    const shine = state.spoon.polished;
    return {
      hi: '#ffffff',
      fill: ['#dde7e5', '#e9f2f0', '#f4faf8', '#ffffff'][shine],
      lo: ['#8a9da0', '#96aab0', '#a4b8be', '#b3c6cc'][shine],
      edge: '#1e3332',
      glow: shine ? '#e4fff7' : '#c6f0e4',
      blur: 14 + 5 * shine,
      bowlHi: ['#b2c4c4', '#c2d4d5', '#d0e2e2', '#dff0f0'][shine],
      bowlLo: ['#566c6d', '#627a7b', '#6d8789', '#7b9698'][shine],
      ribbon: '#c63b2f',
      ribbonHi: '#ee6f5f',
      golden: false,
    };
  }

  /**
   * Sculpted heirloom teaspoon perched on the porcelain rim, dressed in its
   * upgrades and wearing a small crimson hero ribbon around its slender neck.
   */
  function drawSpoonAt(state, angle, size, look, opacity = 1) {
    const { spoon } = state;
    const pos = polar(OUTER + 7, angle);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(pos.x, pos.y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.scale(size, size);

    const total = spoon.polished + spoon.quickStir + spoon.sugarScoop + spoon.strainer;
    const metalHi = look.hi ?? '#ffffff';
    const metalMid = look.fill;
    const metalLo = look.lo ?? look.bowl;

    // Grounded porcelain contact shadow beneath the spoon.
    if (opacity > 0.45) {
      ctx.save();
      ctx.translate(2.5, 4);
      ctx.globalAlpha = opacity * 0.34;
      ctx.fillStyle = '#181008';
      spoonHandlePath();
      ctx.fill();
      spoonBowlPath(spoon.sugarScoop);
      ctx.fill();
      ctx.restore();
    }

    // Ornate Victorian scroll filigree finial at the handle end once upgraded.
    if (total >= 3 || look.golden) {
      ctx.save();
      ctx.strokeStyle = look.golden ? '#ffe89c' : metalMid;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -29);
      ctx.bezierCurveTo(-7.5, -34, 6.5, -39, 0, -44);
      if (total >= 6 || look.golden) ctx.arc(-2.6, -45, 2.8, 0, TAU * 0.88);
      ctx.stroke();
      ctx.restore();
    }

    // Metallic gradient across the sculpted handle and bowl.
    const grad = ctx.createLinearGradient(-11, -18, 12, 18);
    grad.addColorStop(0, metalHi);
    grad.addColorStop(0.45, metalMid);
    grad.addColorStop(1, metalLo);

    if (renderer.quality === 'high' && look.blur) {
      ctx.shadowColor = look.glow;
      ctx.shadowBlur = look.blur;
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = 1.6;

    // Handle first, then bowl overlapping cleanly at the neck.
    spoonHandlePath();
    ctx.fill();
    ctx.stroke();

    spoonBowlPath(spoon.sugarScoop);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Concave hollow inside the spoon bowl (shaded opposite the top-left light).
    const bowlW = 6.2 + 1.05 * spoon.sugarScoop;
    const bowlH = 9.2 + 1.05 * spoon.sugarScoop;
    const bowlY = 8.8 + 0.55 * spoon.sugarScoop;
    const hollow = ctx.createLinearGradient(-bowlW, bowlY - bowlH, bowlW, bowlY + bowlH);
    hollow.addColorStop(0, look.bowlLo ?? look.bowl);
    hollow.addColorStop(0.55, look.bowlHi ?? look.bowl);
    hollow.addColorStop(1, metalHi);
    ctx.fillStyle = hollow;
    ctx.beginPath();
    ctx.ellipse(0, bowlY, bowlW, bowlH, 0, 0, TAU);
    ctx.fill();

    // Crisp specular crescent highlight along the left lip of the spoon bowl & handle ridge.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-1.3, -26);
    ctx.lineTo(-0.8, -8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-1.8, bowlY - 1.5, bowlW * 0.72, Math.PI * 0.85, Math.PI * 1.5);
    ctx.stroke();

    // Polished Spoon: travelling mirror-chrome gleam across the bowl.
    if (spoon.polished || look.golden) {
      ctx.save();
      spoonBowlPath(spoon.sugarScoop);
      ctx.clip();
      const sweep = ((time * 0.55 + angle * 0.1) % 1) * 44 - 22;
      ctx.globalAlpha = opacity * (look.golden ? 0.88 : 0.4 + 0.16 * spoon.polished);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(sweep - 7, bowlY + 15);
      ctx.lineTo(sweep + 7, bowlY - 15);
      ctx.stroke();
      ctx.restore();
    }

    // Quick Stir: engraved speed flutes down the handle.
    if (spoon.quickStir) {
      ctx.strokeStyle = look.golden ? '#7b530b' : '#3a615b';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let k = 0; k < spoon.quickStir; k++) {
        const y = -25 + k * 4.2;
        ctx.moveTo(-2.7, y + 2.2);
        ctx.lineTo(0, y);
        ctx.lineTo(2.7, y + 2.2);
      }
      ctx.stroke();
    }

    // Sugar Scoop: sparkling golden-white sugar crystals nestled inside the concave bowl.
    if (spoon.sugarScoop) {
      for (let k = 0; k < spoon.sugarScoop * 3 + 2; k++) {
        const a = k * 2.3 + time * 0.55;
        const rx = Math.cos(a) * bowlW * 0.48;
        const ry = bowlY + Math.sin(a) * bowlH * 0.42;
        ctx.fillStyle = k % 2 ? '#fffdf2' : '#ffe394';
        ctx.fillRect(rx - 1.1, ry - 1.1, 2.2, 2.2);
      }
    }

    // Strainer Attachment: pierced silver filigree collar and fine dark mesh perforations.
    if (spoon.strainer) {
      ctx.strokeStyle = look.golden ? '#fff4be' : '#f4fbff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, bowlY, bowlW + 1.5, bowlH + 1.5, 0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#142622';
      const holes = spoon.strainer * 3;
      for (let k = 0; k < holes; k++) {
        const row = Math.floor(k / 3);
        circleAt((k % 3 - 1) * 2.4, bowlY - 4 + row * 4.2 + (k % 3 === 1 ? 0.9 : 0), 0.9);
      }
    }

    // Iconic miniature crimson hero scarf-ribbon tied neatly around the spoon's neck.
    if (look.ribbon) {
      const flutter = Math.sin(time * 7 + angle * 2) * 1.4;
      ctx.fillStyle = look.ribbon;
      ctx.strokeStyle = '#5f1712';
      ctx.lineWidth = 0.85;
      // Fluttering scarf tails sweeping gently behind the neck.
      ctx.beginPath();
      ctx.moveTo(2.4, -5.5);
      ctx.quadraticCurveTo(9.5, -8.5 + flutter, 11.2, -13.5 + flutter);
      ctx.lineTo(7.4, -12.6 + flutter * 0.6);
      ctx.quadraticCurveTo(6.5, -7.8, 2.1, -3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Neck band & tiny brass clasp dot.
      ctx.fillStyle = look.ribbonHi;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-3.5, -7.2, 7, 3.6, 1.8);
      else ctx.rect(-3.5, -7.2, 7, 3.6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2c85b';
      circleAt(0, -5.4, 1.15);
    }
    ctx.restore();
  }

  function circleAt(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  /**
   * The Impostor Spoon: a translucent violet copy, drawn beneath the real
   * spoon and without an aim beam, with a pair of eyes that keep glancing at
   * the real one. Its pretend steam is hollow rings that fade within a short
   * way of the rim, so it never looks like a shot.
   */
  function drawImpostor(state, im) {
    if (im.opacity <= 0.01) return;
    const look = renderer.quality === 'high' ? IMPOSTOR : IMPOSTOR_LOW;
    drawSpoonAt(state, im.angle, im.scale, look, im.opacity);
    const pos = polar(OUTER + 7, im.angle);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(im.angle + Math.PI / 2);
    ctx.scale(im.scale, im.scale);
    ctx.globalAlpha = Math.min(1, im.opacity * 2);
    for (const x of [-3.6, 3.6]) {
      ctx.fillStyle = '#ffffff';
      circleAt(x, 6.5, 3);
      ctx.fillStyle = '#1b1430';
      circleAt(x + 1.1 * im.look, 6.2, 1.35);
    }
    ctx.restore();
    for (const p of im.puffs) {
      if (!p.live) continue;
      const u = p.age / CONFIG.strange.impostor.puffLife;
      const at = polar(OUTER - 12 - 60 * u, p.angle);
      circle(at.x, at.y, 4 + 7 * u, '#c9b6ff', 1.6, false, im.opacity * 1.4 * (1 - u));
    }
  }

  /** Time Rewind, over the cup: a tape tint and faint scan lines. Nothing flashes; it all eases in and out. */
  function drawRewindTint(rewind, reduced) {
    if (rewind.tint <= 0.01) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER + 40, 0, TAU);
    ctx.clip();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = 0.5 * rewind.tint;
    ctx.fillStyle = '#5f8fb0';
    ctx.fillRect(CX - OUTER - 40, CY - OUTER - 40, (OUTER + 40) * 2, (OUTER + 40) * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = (renderer.quality === 'high' ? 0.08 : 0.05) * rewind.tint;
    ctx.fillStyle = '#0a0f18';
    const drift = reduced ? 0 : (time * 40) % 6;
    for (let y = CY - OUTER - 40 + drift; y < CY + OUTER + 40; y += 6) ctx.fillRect(CX - OUTER - 40, y, (OUTER + 40) * 2, 2);
    if (renderer.quality === 'high' && !reduced && rewind.icon) {
      // The tape's tracking band, rolling slowly down the picture.
      const band = CY - OUTER + ((time * 120) % ((OUTER + 40) * 2));
      ctx.globalAlpha = 0.06 * rewind.tint;
      ctx.fillStyle = '#e8f6ff';
      ctx.fillRect(CX - OUTER - 40, band, (OUTER + 40) * 2, 14);
    }
    ctx.restore();
  }

  /** The tape's own label in the corner: ◀◀ while it winds back, ▶▶ as it catches up. */
  function drawRewindMark(rewind) {
    if (!rewind.icon || rewind.tint <= 0.01) return;
    const label = { rewind: '◀◀ REW', pause: '❚❚', forward: '▶▶ FF' }[rewind.icon];
    ctx.save();
    ctx.fillStyle = 'rgba(16, 33, 30, 0.9)';
    cardPath(28, 38, 128, 38, 8);
    ctx.fill();
    ctx.strokeStyle = TAPE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(label, 42, 58, 20, TAPE, 'left', MONO, 'bold ');
    ctx.restore();
  }

  function drawPlayer(state, fx) {
    const { angle, spoon } = state;
    const look = spoonLook(state);
    const size = (fx.spoonScale ?? 1) * (1 + 0.08 * spoon.sugarScoop);
    // The Golden Spoon flickers as it wears off, and a scalded spoon blinks while it recovers.
    const scalded = (grindInProgress(state) ?? managerInProgress(state) ?? bossInProgress(state))?.safe > 0;
    const flicker = scalded ? 0.35 + 0.65 * Math.abs(Math.sin(time * 18))
      : look.golden && state.goldenSpoon < 1.5 ? 0.6 + 0.4 * Math.abs(Math.sin(time * 14)) : 1;
    // Quick Stir: afterimages trail a hurrying spoon.
    const speed = fx.tea?.spoon.speed ?? 0;
    if (spoon.quickStir && Math.abs(speed) > 0.5 && state.phase === PHASE.PLAYING) {
      for (let k = spoon.quickStir; k >= 1; k--) {
        drawSpoonAt(state, angle - Math.sign(speed) * k * 0.05, size, look, 0.16 / k);
      }
    }
    const at = polar(OUTER + 7, angle);
    if (look.golden) circle(at.x, at.y, 30 * size, GOLD, 0, true, 0.12 * flicker);
    drawSpoonAt(state, angle, size, look, flicker);
    const havoc = havocInProgress(state);
    if (havoc && havoc.stage !== 'outro') {
      // In the hot chocolate the spoon carries a little pilot flame.
      const tip = polar(OUTER - 3, angle);
      flameShape(tip.x, tip.y, angle, 2.6, look.golden ? GOLD_FLAME : FLAME, 0.9);
    }
    drawAimMarkers(state, fx);
    if (fx.upgradeGlow > 0) {
      const u = 1 - fx.upgradeGlow;
      circle(at.x, at.y, 18 + 46 * u, '#f4f8f2', 2.5 * (1 - u), false, 0.8 * (1 - u));
    }
  }

  /**
   * The tea strainer: a fine silver mesh band on the rim, one ring per catch.
   * Rings that are still ready gleam; spent ones go dull.
   */
  function drawStrainer(state) {
    const capacity = CONFIG.strainer.perRound + state.spoon.strainer;
    ctx.save();
    ctx.setLineDash([3, 2.4]);
    ctx.lineWidth = 1.4;
    for (let k = 0; k < capacity; k++) {
      const ready = k < state.strainerLeft;
      ctx.globalAlpha = ready ? 0.55 + 0.1 * Math.sin(time * 2 + k) : 0.13;
      ctx.strokeStyle = ready ? '#e7f0f2' : '#9fb0a6';
      ctx.lineDashOffset = time * (k % 2 ? -3 : 3);
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER + 5 + k * 3.4, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A strainer catch: a metallic glint racing along the rim and a flash of mesh. */
  function drawGlints(glints) {
    for (const g of glints) {
      const u = 1 - g.time / g.life;
      const fade = 1 - u;
      const reach = 0.12 + 0.9 * Math.sqrt(u);
      ctx.save();
      // The whole silver trim rings once, briefly.
      if (u < 0.35) circle(CX, CY, OUTER + 6, '#f2f8fa', 3, false, 0.5 * (1 - u / 0.35));
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = '#e6f6ff';
      ctx.shadowBlur = 14;
      ctx.globalAlpha = fade;
      ctx.lineWidth = 5 * fade + 1;
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER + 4, g.angle - reach, g.angle + reach);
      ctx.stroke();
      // Two bright sparks lead the glint around the rim.
      for (const side of [-1, 1]) {
        const tip = polar(OUTER + 4, g.angle + side * reach);
        circle(tip.x, tip.y, 3.5 * fade + 1, '#ffffff', 0, true, fade);
      }
      // The mesh itself, briefly visible where it caught the leaf.
      const c = polar(OUTER - 6, g.angle);
      ctx.shadowBlur = 0;
      ctx.translate(c.x, c.y);
      ctx.rotate(g.angle);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.clip();
      ctx.globalAlpha = 0.85 * fade;
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#dfeaee';
      ctx.beginPath();
      for (let k = -15; k <= 15; k += 4) {
        ctx.moveTo(k, -15);
        ctx.lineTo(k, 15);
        ctx.moveTo(-15, k);
        ctx.lineTo(15, k);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  /** While the cup recovers from a spill, its rim pulses softly. */
  /** Karma: a bright arc where the rim threw a leaf back, or a little ring where one vanished. */
  function drawRebounds(rebounds) {
    for (const r of rebounds) {
      const fade = r.time / r.life;
      const u = 1 - fade;
      if (r.kind === 'puff') {
        const p = polar(r.radius, r.angle);
        circle(p.x, p.y, 6 + 18 * u, '#f7f1f5', 2 * fade + 0.5, false, 0.7 * fade);
        continue;
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = KARMA;
      ctx.shadowColor = KARMA;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = fade;
      ctx.lineWidth = 6 * fade + 1;
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER + 3, r.angle - 0.08 - 0.1 * u, r.angle + 0.08 + 0.1 * u);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Under Karma the whole rim carries a faint rose line, so the cup looks guarded. */
  function drawKarmaRim(state) {
    if (!state.modifiers.karma) return;
    circle(CX, CY, OUTER + 2, KARMA, 1.4, false, 0.35 + 0.1 * Math.sin(time * 2));
  }

  function drawRecovery(state) {
    if (state.graceTime <= 0) return;
    const left = state.graceTime / CONFIG.grace.duration;
    const pulse = 0.5 + 0.5 * Math.sin(time * 22);
    ctx.save();
    ctx.globalAlpha = (0.2 + 0.3 * pulse) * left;
    ctx.strokeStyle = '#f7e8cc';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#f0a878';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER - 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * A little flame, head first in the direction it travels (into the cup),
   * flickering. `palette` is outer, middle, and core colours.
   */
  function flameShape(x, y, angle, size, palette, opacity = 1) {
    const flick = 0.85 + 0.15 * Math.sin(time * 47 + x * 0.3 + y * 0.17);
    const s = size * flick;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = opacity;
    palette.forEach((color, i) => {
      const k = [1, 0.66, 0.36][i];
      const tail = s * (2.7 + 0.5 * Math.sin(time * 31 + x)) * k;
      const r = s * 0.75 * k;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(tail, 0);
      ctx.quadraticCurveTo(s * 0.6 * k, -s * 1.1 * k, -r * 0.2, -r);
      ctx.arc(-r * 0.2, 0, r, -Math.PI / 2, Math.PI / 2, true);
      ctx.quadraticCurveTo(s * 0.6 * k, s * 1.1 * k, tail, 0);
      ctx.fill();
    });
    ctx.restore();
  }

  const FLAME = ['#ff6a1a', '#ffb347', '#fff3c4'];
  const GOLD_FLAME = ['#f2a516', '#ffe08a', '#ffffff'];

  /** A flame shot: it lights the chocolate beneath it and burns down as it goes. */
  function drawFlame(f) {
    const p = polar(f.radius, f.angle);
    const left = Math.max(0, 1 - f.travelled / f.reach);
    const size = 3.4 + 2.6 * Math.min(1, left * 1.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    circle(p.x, p.y, size * 3.4, f.golden ? GOLD : '#ff8a2a', 0, true, 0.13 + 0.1 * left);
    ctx.restore();
    flameShape(p.x, p.y, f.angle, size, f.golden ? GOLD_FLAME : FLAME, 0.5 + 0.5 * Math.min(1, left * 3));
  }

  /** The puffy outline of a marshmallow seen from above, centred on the origin. */
  function pillow(s) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-s, -s * 0.84, s * 2, s * 1.68, s * 0.58);
    else ctx.ellipse(0, 0, s, s * 0.84, 0, 0, TAU);
  }

  /**
   * A marshmallow: it bobs up out of the chocolate, turns slowly, and takes on
   * colour as it cooks. Heat glows orange beneath it and makes it sizzle;
   * burned ones smoke. The giant one breathes, and looks alarmed near the end.
   */
  function drawMarshmallow(m, opacity = 1) {
    const p = polar(m.radius, m.angle);
    const rise = Math.min(1, m.age / 0.45);
    const hot = clamp(m.heat / CHOC.flashPoint, 0, 1);
    const breathe = m.giant ? 1 + 0.05 * Math.sin(time * 2.2) : 1 + 0.045 * Math.sin(time * 3.1 + m.seed);
    const s = m.size * breathe * (0.35 + 0.65 * smoothstep(rise));
    const shiver = hot > 0.55 ? Math.sin(time * 70 + m.seed) * 1.4 * hot : 0;
    const spin = m.seed + time * (0.25 + 0.2 * Math.sin(m.seed)) * (m.seed > Math.PI ? 1 : -1);
    const nervous = m.giant && m.hits >= CHOC.giantHits - 3;
    ctx.save();
    ctx.translate(p.x + shiver + (nervous ? Math.sin(time * 40) * 1.2 : 0), p.y);
    ctx.globalAlpha = opacity * rise;
    // Sitting in the chocolate: a soft shadow, and the heat glowing beneath.
    ctx.fillStyle = '#0c0400';
    ctx.globalAlpha = opacity * rise * 0.45;
    ctx.beginPath();
    ctx.ellipse(2, 3.5, s * 1.08, s * 0.98, 0, 0, TAU);
    ctx.fill();
    if (hot > 0.04 && !m.burned) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = opacity * (0.18 + 0.3 * hot) * (0.8 + 0.2 * Math.sin(time * 18 + m.seed));
      ctx.fillStyle = hot > 0.68 ? '#ff4a1a' : '#ff9a3c';
      ctx.beginPath();
      ctx.arc(0, 0, s * (1.5 + 0.6 * hot), 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    if (m.giant) {
      // Something is different about this one.
      ctx.globalAlpha = opacity * (0.35 + 0.15 * Math.sin(time * 3));
      ctx.strokeStyle = '#ffd6f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.35, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = opacity * rise;
    ctx.save();
    ctx.rotate(spin);
    const body = m.burned ? BURNED : COOKED[Math.min(COOKED.length - 1, m.cook)];
    ctx.fillStyle = body;
    ctx.strokeStyle = m.burned ? '#120a05' : m.cook >= 2 ? '#8a5a2a' : '#b9a58e';
    ctx.lineWidth = 1.2;
    pillow(s);
    ctx.fill();
    ctx.stroke();
    // A soft, puffy highlight, warmer as it toasts; scorch marks once burned.
    ctx.fillStyle = m.burned ? '#5a3a26' : m.cook >= 2 ? '#ffe2a8' : '#ffffff';
    ctx.globalAlpha = opacity * rise * (m.burned ? 0.6 : 0.7);
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, -s * 0.3, s * 0.52, s * 0.28, -0.3, 0, TAU);
    ctx.fill();
    if (m.cook >= 2 && !m.burned) {
      // Toasty freckles.
      ctx.fillStyle = '#9a5a22';
      ctx.globalAlpha = opacity * rise * 0.5;
      for (let k = 0; k < 4; k++) circleAt(Math.cos(m.seed + k * 1.7) * s * 0.55, Math.sin(m.seed * 2 + k * 2.1) * s * 0.45, s * 0.09);
    }
    ctx.restore();
    if (nervous) {
      // For a moment, it has a face. It does not look happy.
      ctx.fillStyle = '#3a2417';
      ctx.globalAlpha = opacity;
      circleAt(-s * 0.32, -s * 0.12, s * 0.09);
      circleAt(s * 0.32, -s * 0.12, s * 0.09);
      ctx.beginPath();
      ctx.ellipse(0, s * 0.3, s * 0.1, s * (0.12 + 0.04 * Math.sin(time * 9)), 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (m.burned) {
      // Smoke curling up, and an ember or two.
      for (let k = 0; k < 3; k++) {
        const u = ((time * 0.8 + k / 3 + m.seed) % 1);
        circle(p.x + Math.sin(u * 6 + k + m.seed) * 4, p.y - s - u * 26, 2.5 + u * 5, '#8a807a', 0, true, opacity * 0.35 * (1 - u));
      }
      circle(p.x + Math.cos(time * 3 + m.seed) * s * 0.4, p.y + Math.sin(time * 2 + m.seed) * s * 0.3, 1.4, '#ff7a2a', 0, true, opacity * (0.5 + 0.5 * Math.sin(time * 11 + m.seed)));
    }
  }

  /** A perfect marshmallow lifting out of the cup, sparkling. */
  function drawGhost(g) {
    const u = 1 - g.time / g.life;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.scale(1 + 0.4 * u, 1 + 0.4 * u);
    ctx.globalAlpha = 1 - u;
    ctx.save();
    ctx.rotate(g.spin + u * 2);
    ctx.fillStyle = COOKED[COOKED.length - 1];
    ctx.strokeStyle = '#8a5a2a';
    ctx.lineWidth = 1.2;
    pillow(g.size);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.ellipse(-g.size * 0.28, -g.size * 0.3, g.size * 0.52, g.size * 0.28, -0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // A four-point sparkle.
    ctx.fillStyle = '#fff8e2';
    const r = g.size * (1.2 + u);
    ctx.rotate(u * 3);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.16, 0);
    ctx.moveTo(-r, 0);
    ctx.lineTo(0, -r * 0.16);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r * 0.16);
    ctx.fill();
    ctx.restore();
  }

  function drawPopups(popups) {
    for (const p of popups) {
      const u = 1 - p.time / p.life;
      const px = Math.round(13 + 3.5 * (1 - u));
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - u) * 1.7);
      ctx.font = `bold ${px}px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(16, 26, 20, 0.85)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  /** The toasting clock: an arc round the outside of the cup that runs down. */
  function drawHavocClock(c) {
    const left = c.left / CHOC.duration;
    const hurry = c.left < 5;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = hurry ? '#ff8a5a' : '#f3c99a';
    ctx.globalAlpha = hurry ? 0.55 + 0.35 * Math.sin(time * 10) : 0.5;
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER + 33, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
    ctx.restore();
    if (c.left <= 3 && c.left > 0) {
      const n = Math.ceil(c.left);
      const u = n - c.left; // 0 → 1 within each second
      ctx.save();
      ctx.globalAlpha = 0.3 * (1 - u);
      text(String(n), CX, CY, 90 + 40 * u, '#ffe9cc', 'center', 'Georgia,serif', 'bold ');
      ctx.restore();
    }
  }

  /** A card in the middle of the cup, in the chocolate's colours. */
  function chocolateCard(y0, h, alpha, edge = '#e8a96a') {
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.fillStyle = '#2a1209';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(CX - 215, y0, 430, h, 12);
    else ctx.rect(CX - 215, y0, 430, h);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = alpha * (0.6 + 0.25 * Math.sin(time * 3));
    ctx.stroke();
    ctx.restore();
  }

  /** HOT CHOCOLATE HAVOC! It pops in, wobbles, and lingers into the first second of toasting. */
  function drawHavocTitle(appear, fade = 1) {
    if (appear <= 0 || fade <= 0) return;
    const pop = 1 + 0.35 * (1 - smoothstep(appear));
    ctx.save();
    ctx.globalAlpha = appear * fade;
    ctx.translate(CX, CY - 8);
    ctx.rotate(Math.sin(time * 4) * 0.025);
    ctx.scale(pop, pop);
    if (renderer.quality === 'high') {
      ctx.shadowColor = '#ff8a2a';
      ctx.shadowBlur = 24;
    }
    text('HOT CHOCOLATE HAVOC!', 0, 0, 34, '#ffe1b8', 'center', 'Georgia,serif', 'bold ');
    ctx.restore();
  }

  /** The prophecy, the title, and at the end the summary. */
  function drawHavocOverlay(c) {
    const t = c.time;
    if (c.stage === 'intro') {
      const prophecy = clamp(Math.min(t / 0.4, (2.4 - t) / 0.4), 0, 1);
      if (prophecy > 0) {
        chocolateCard(CY - 60, 92, prophecy);
        ctx.save();
        ctx.globalAlpha = prophecy;
        text('THE CHOCOLATE PROPHECY', CX, CY - 36, 13, '#f0c48a', 'center', MONO);
        text('“The leaves foresee a sweeter future.”', CX, CY, 20, '#f5dfb6', 'center', 'Georgia,serif', 'italic ');
        ctx.restore();
      }
      const title = clamp((t - 2.2) / 0.3, 0, 1);
      drawHavocTitle(title);
      if (title > 0) {
        ctx.save();
        ctx.globalAlpha = clamp((t - 2.6) / 0.4, 0, 1);
        text('Toast the marshmallows. Gently.', CX, CY + 36, 17, '#f3d6b0', 'center', 'Georgia,serif', 'italic ');
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(time * 2.5);
      text(prompt('skip'), CX, CY + 132, 12, '#e8c9a0', 'center', MONO);
      ctx.restore();
      return;
    }
    if (c.stage === 'play') {
      drawHavocClock(c);
      // Skipping the intro still shows the title, briefly.
      drawHavocTitle(clamp(c.time / 0.25, 0, 1), clamp((1.3 - c.time) / 0.4, 0, 1));
      return;
    }
    const s = c.summary;
    const a = clamp((t - 0.2) / 0.5, 0, 1);
    if (!s || a <= 0) return;
    const y0 = CY - 92;
    chocolateCard(y0, 196, a, s.grade === 'great' ? GOLD : '#e8a96a');
    ctx.save();
    ctx.globalAlpha = a;
    text('THE HAVOC SUBSIDES', CX, y0 + 20, 12, '#f0c48a', 'center', MONO);
    text(`+${s.total}`, CX, y0 + 54, 34, s.grade === 'great' ? GOLD : '#ffe1b8', 'center', 'Georgia,serif', 'bold ');
    const burned = s.burned + s.crumbled;
    text(`✦ ${s.perfect} perfect   ·   ${s.toasted} toasted   ·   ${burned} burned`, CX, y0 + 88, 14, '#f3d6b0', 'center', MONO);
    text(HAVOC_REWARD[s.grade](s), CX, y0 + 114, 14, s.grade === 'modest' ? '#d8bfa0' : '#ffe9a0');
    text(havocQuip(s), CX, y0 + 142, 14, '#e8dcc0', 'center', 'Georgia,serif', 'italic ');
    ctx.globalAlpha = a * clamp((t - CHOC.outroMin) / 0.4, 0, 1) * (0.65 + 0.35 * Math.sin(time * 2.5));
    text(prompt('back'), CX, y0 + 176, 12, '#e8c9a0', 'center', MONO);
    ctx.restore();
  }

  /** A big moment announced at the top of the cup: dark engraved brass plaque stays legible even while fading over dark coffee. */
  function drawBanner(banner, reduced = false) {
    if (!banner) return;
    const age = banner.life - banner.time;
    const a = clamp(Math.min(age / 0.2, banner.time / 0.6), 0, 1);
    const y0 = CY - 252;
    const pop = reduced ? 1 : 1 + 0.22 * Math.max(0, 1 - age / 0.35);
    ctx.save();
    ctx.globalAlpha = a * 0.95;
    ctx.shadowColor = 'rgba(10, 6, 2, 0.48)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#1b2b22';
    cardPath(CX - 216, y0, 432, 68, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#dfb256';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(223, 178, 86, 0.36)';
    ctx.lineWidth = 1;
    cardPath(CX - 210, y0 + 5, 420, 58, 8);
    ctx.stroke();
    ctx.globalAlpha = a;
    text(banner.title, CX, y0 + 25, 21 * pop, '#ffeab0', 'center', 'Georgia,serif', 'bold ');
    text(banner.words, CX, y0 + 50, 13, '#f0e2c4', 'center', 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /** Green Tea's darting leaf: a slim lance with a notched tail, always pointing at the rim. */
  function dartShape(x, y, size, rotation, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#cfe08a';
    ctx.strokeStyle = '#1c2a0c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.4);
    ctx.bezierCurveTo(size * 0.55, -size * 0.6, size * 0.55, size * 0.4, size * 0.3, size * 0.95);
    ctx.lineTo(0, size * 0.55);
    ctx.lineTo(-size * 0.3, size * 0.95);
    ctx.bezierCurveTo(-size * 0.55, size * 0.4, -size * 0.55, -size * 0.6, 0, -size * 1.4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6ffe0';
    ctx.beginPath();
    ctx.arc(0, -size * 1.15, size * 0.18, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /** Two chevrons along a lane, pointing outward from `radius`. */
  function laneChevrons(radius, angle, color, opacity, count = 2) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let k = 0; k < count; k++) {
      const tip = polar(radius + 10 * k, angle);
      const back = 6;
      const left = polar(radius + 10 * k - back, angle - 0.045);
      const right = polar(radius + 10 * k - back, angle + 0.045);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A curved arrow from a leaf towards the neighbouring lane it is about to glide into. */
  function wanderArrow(e, opacity) {
    const dir = e.wander.dir;
    const r = e.radius + e.size + 7;
    const end = e.angle + dir * LANE_STEP * 0.75;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = WANDER;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(CX, CY, r, e.angle, end, dir < 0);
    ctx.stroke();
    const tip = polar(r, end);
    const tangent = end + (dir * Math.PI) / 2;
    ctx.translate(tip.x, tip.y);
    ctx.rotate(tangent);
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.lineTo(0, 0);
    ctx.lineTo(-5, 4);
    ctx.stroke();
    ctx.restore();
    // Where it is going: a dashed ghost in the next lane.
    const ghost = polar(e.radius, e.angle + dir * LANE_STEP);
    ctx.save();
    ctx.globalAlpha = opacity * 0.6;
    ctx.strokeStyle = WANDER;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, e.size + 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawEnemy(e, reduced = false) {
    const p = polar(e.radius, e.angle);
    const lively = reduced ? 0 : 1;
    const scale = e.size * (1 + Math.sin(time * 7 + e.wiggle) * 0.08 * lively);
    const giggling = e.giggle > 0;
    // Giggling leaves wobble on the spot: rotation only, never position.
    const rotation = e.angle + Math.PI / 2 + Math.sin(time * 3 + e.wiggle) * 0.3 * lively
      + (giggling ? Math.sin(time * 22 + e.wiggle) * 0.45 * lively : 0);
    // A soft shadow lifts the leaf off the tea so it never melts into the currents.
    circle(p.x + 1.5, p.y + 2.5, scale * 1.15, '#0c0501', 0, true, e.alpha * 0.4);
    const urgent = clamp((e.radius - OUTER * 0.78) / (OUTER * 0.2), 0, 1);
    if (urgent > 0.05) {
      circle(p.x, p.y, scale + 5.5, '#ff8e52', 1.4, false, e.alpha * urgent * 0.55);
    }
    if (e.kind === 'darter') {
      const stage = e.dart?.stage;
      const crouch = stage === 'warning';
      // Crouching, it flickers sideways; with reduced motion the ring alone gives it away.
      const jitter = crouch ? Math.sin(time * 55) * 1.8 * lively : 0;
      const q = polar(e.radius, e.angle + jitter / Math.max(30, e.radius));
      dartShape(q.x, q.y, scale, e.angle + Math.PI / 2, e.alpha);
      if (crouch) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 18);
        circle(p.x, p.y, scale + 6 + 3 * pulse, DART, 1.8, false, e.alpha * (0.55 + 0.4 * pulse));
        laneChevrons(e.radius + scale + 10, e.angle, DART, e.alpha * (0.6 + 0.4 * pulse));
      } else if (stage === 'darting') {
        line(polar(e.radius - scale, e.angle), polar(e.radius - scale - 34, e.angle), DART, 3, e.alpha * 0.55);
      } else {
        circle(p.x, p.y, scale + 4, DART, 0.65, false, e.alpha * 0.3);
      }
    } else if (e.kind === 'wanderer') {
      leafShape(p.x, p.y, scale, rotation, '#dcc29a', e.alpha, urgent);
      // A curling tendril at its stem, and a lavender edge, mark a wanderer.
      ctx.save();
      ctx.globalAlpha = e.alpha * 0.8;
      ctx.strokeStyle = WANDER;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const stem = polar(e.radius - scale, e.angle);
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const a = t * 4.5;
        ctx.lineTo(stem.x + Math.cos(e.angle + Math.PI + a) * (2 + 4 * t), stem.y + Math.sin(e.angle + Math.PI + a) * (2 + 4 * t));
      }
      ctx.stroke();
      ctx.restore();
      const leaning = e.wander?.stage === 'warning';
      circle(p.x, p.y, scale + 4, WANDER, leaning ? 1.4 : 0.8, false, e.alpha * (leaning ? 0.8 : 0.45));
      if (leaning) wanderArrow(e, e.alpha * (0.7 + 0.3 * Math.sin(time * 14) * lively));
    } else if (e.kind === 'puffball') {
      drawPuffball(e, p, lively);
    } else if (e.kind === 'sprout') {
      leafShape(p.x, p.y, scale, rotation, '#d9cf9c', e.alpha, urgent);
      // A tiny cap on the stem: it came out of a puffball.
      const cap = polar(e.radius - scale * 0.9, e.angle);
      circle(cap.x, cap.y, 3.2, PUFF_SPOTS, 0, true, e.alpha);
      circle(p.x, p.y, scale + 3.5, RIPE, 0.9, false, e.alpha * 0.5);
    } else {
      leafShape(p.x, p.y, scale, rotation, '#dcb877', e.alpha, urgent);
      circle(p.x, p.y, scale + 4, '#ead199', 0.65, false, e.alpha * 0.3);
    }
    if (giggling) {
      // Giggling in the spores: a dotted teal ring (it spins unless motion is reduced).
      ctx.save();
      ctx.globalAlpha = e.alpha * Math.min(1, e.giggle / CONFIG.spores.linger) * 0.85;
      ctx.strokeStyle = SPORE;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2.5, 3.5]);
      ctx.lineDashOffset = -time * 14 * lively;
      ctx.beginPath();
      ctx.arc(p.x, p.y, scale + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (e.karma) {
      // Warned once by Karma: a rose ring, broken like a return arrow. Next time it reaches the rim, poof.
      ctx.save();
      ctx.globalAlpha = e.alpha * 0.85;
      ctx.strokeStyle = KARMA;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, scale + 6, e.angle + 0.6, e.angle + 0.6 + TAU * 0.8);
      ctx.stroke();
      ctx.restore();
    }
    if (e.backwash > 3) {
      // Washed back: a creamy streak on the rim side of the leaf.
      const tail = polar(e.radius + scale + Math.min(40, e.backwash * 0.45), e.angle);
      const head = polar(e.radius + scale * 0.6, e.angle);
      line(head, tail, '#f6efe2', 3.5, Math.min(0.6, e.backwash / 60) * e.alpha);
    }
  }

  /**
   * A puffball: a pale, spotted cap. Swelling, it grows, shivers in place and
   * glows amber, and two marks show the lanes its sprouts will slide into.
   * Reduced motion keeps the swelling, the glow and the marks, without the shiver.
   */
  function drawPuffball(e, p, lively) {
    const puff = e.puff;
    const ripening = puff?.stage === 'swelling' ? Math.min(1, puff.time / puff.warn) : 0;
    const size = e.size * (1 + 0.35 * ripening) * (1 + Math.sin(time * 4 + e.wiggle) * 0.04 * lively);
    const shiver = ripening ? Math.sin(time * 48) * 1.6 * ripening * lively : 0;
    const q = polar(e.radius, e.angle + shiver / Math.max(30, e.radius));
    ctx.save();
    ctx.globalAlpha = e.alpha;
    ctx.translate(q.x, q.y);
    ctx.rotate(e.angle + Math.PI / 2);
    ctx.fillStyle = ripening ? mixRipe(ripening) : PUFF;
    ctx.strokeStyle = '#2a1830';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PUFF_SPOTS;
    for (const [x, y, r] of [[-0.4, -0.35, 0.22], [0.38, -0.1, 0.17], [-0.05, 0.4, 0.15], [0.15, -0.55, 0.11]]) {
      ctx.beginPath();
      ctx.arc(x * size, y * size, r * size, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = e.alpha * 0.35;
    ctx.beginPath();
    ctx.ellipse(-size * 0.25, -size * 0.45, size * 0.35, size * 0.18, -0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (!ripening) {
      circle(p.x, p.y, size + 4, PUFF, 0.7, false, e.alpha * 0.35);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 16);
    circle(p.x, p.y, size + 5 + 3 * pulse * lively, RIPE, 2, false, e.alpha * (0.55 + 0.4 * ripening));
    for (const side of [-1, 1]) {
      // Where each sprout will go: a little ring in the next lane, filling in as the moment nears.
      const m = polar(e.radius, e.angle + side * LANE_STEP);
      circle(m.x, m.y, 6.5, RIPE, 2, false, e.alpha * (0.5 + 0.45 * ripening));
      circle(m.x, m.y, 6.5 * ripening, RIPE, 0, true, e.alpha * 0.55);
    }
  }

  /** A swelling puffball's colour, from cream towards amber. */
  function mixRipe(u) {
    const from = [0xef, 0xe2, 0xd4];
    const to = [0xff, 0xb8, 0x7a];
    return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * u)).join(',')})`;
  }

  /**
   * Mushroom Tea's spore clouds, under the leaves: a soft teal disc with a
   * dashed edge exactly where its hold ends, and a ring that runs down with
   * its time. High quality adds more drifting spores; reduced motion stills them.
   */
  function drawSpores(spores, reduced) {
    for (const c of spores) {
      const age = c.duration - c.time;
      const alpha = Math.min(1, age / 0.2) * Math.min(1, c.time / 0.4);
      const p = polar(c.radius, c.angle);
      ctx.save();
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, SPORE_RADIUS);
      glow.addColorStop(0, 'rgba(142,240,220,0.26)');
      glow.addColorStop(0.7, 'rgba(142,240,220,0.12)');
      glow.addColorStop(1, 'rgba(142,240,220,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, SPORE_RADIUS, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = SPORE;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = alpha * 0.5;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = alpha * 0.7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, SPORE_RADIUS + 4, -Math.PI / 2, -Math.PI / 2 + TAU * (c.time / c.duration));
      ctx.stroke();
      ctx.restore();
      const t = reduced ? 0 : time;
      for (let k = 0; k < (renderer.quality === 'high' ? 9 : 5); k++) {
        const a = k * 2.399 + t * (0.5 + 0.07 * k);
        const r = SPORE_RADIUS * (0.25 + 0.6 * ((k * 0.37 + t * 0.05) % 1));
        circle(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 1.6 + (k % 3) * 0.5, '#d9fff6', 0, true, alpha * 0.7);
      }
    }
  }

  /** Mushroom Tea: little caps have sprouted on the porcelain, well outside the spoon's path. */
  function drawRimMushrooms(reduced, breath = 0) {
    const bob = reduced || renderer.quality !== 'high' ? 0 : 1;
    // While the cup breathes, the little caps swell and settle with it.
    const swell = reduced ? 1 : 1 + 0.2 * breath;
    // Soft shadow on the saucer rim beneath each toadstool.
    for (let k = 0; k < 6; k++) {
      const a = 0.35 + (k * TAU) / 6 + (k % 2) * 0.17;
      const lean = Math.sin(time * 1.3 + k) * 0.12 * bob;
      const foot = polar(OUTER + 33, a);
      const head = polar(OUTER + 42 + (k % 3) * 2, a);
      circle(foot.x + 2, foot.y + 3, 5, '#302218', 0, true, 0.24);
      line(foot, head, '#efe2d4', 2.8, 0.95);
      line(foot, head, '#a89082', 1, 0.45);
      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.rotate(a + Math.PI / 2 + lean);
      ctx.scale(swell, swell);
      ctx.fillStyle = k % 2 ? '#a97cd0' : '#d682a8';
      ctx.strokeStyle = '#4e2e4c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 + (k % 3), 4.6, 0, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8f0';
      for (const [x, y, r] of [[-2.2, -2.1, 1.2], [2.4, -1.5, 0.95]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Chai's spice current: rings of chevrons pointing the way it will carry
   * the leaves. They brighten through the warning and sweep round while it
   * flows (and simply stay put with reduced motion).
   */
  function drawCurrent(current, reduced) {
    if (!current || current.stage === 'calm') return;
    const warning = current.stage === 'warning';
    const u = clamp(current.time / currentStageLength(current), 0, 1);
    const strength = warning ? 0.4 + 0.6 * u : 1 - 0.7 * u;
    const pulse = reduced ? 1 : 0.75 + 0.25 * Math.sin(time * (warning ? 10 : 16));
    const sweep = reduced ? 0 : current.dir * (warning ? u * 0.5 : 0.5 + u) * LANE_STEP;
    ctx.save();
    ctx.strokeStyle = SPICE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [radius, size, width, alpha] of [[OUTER - 30, 9, 2.6, 0.85], [OUTER * 0.5, 6, 1.8, 0.5]]) {
      ctx.lineWidth = width;
      ctx.globalAlpha = strength * pulse * alpha;
      for (let i = 0; i < LANES; i++) {
        const a = laneAngle(i) + LANE_STEP * 0.5 + sweep;
        const p = polar(radius, a);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(a + (current.dir * Math.PI) / 2); // along the rim, the current's way
        ctx.beginPath();
        ctx.moveTo(-size * 0.6, -size * 0.7);
        ctx.lineTo(size * 0.4, 0);
        ctx.lineTo(-size * 0.6, size * 0.7);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** A new chapter, announced at the top of the cup before its first tea, drawn under the leaves. */
  function drawChapterCard(card, reduced) {
    const chapter = card && CONFIG.chapters[card.chapter - 1];
    if (!chapter) return;
    const age = card.life - card.time;
    const a = clamp(Math.min(age / 0.3, card.time / 0.6), 0, 1);
    const pop = reduced ? 1 : 1 + 0.18 * Math.max(0, 1 - age / 0.4);
    // Lower than the tea card, clear of the HUD pills that overlay the top of the cup on small screens.
    const y0 = CY - 162;
    ctx.save();
    ctx.globalAlpha = a * 0.95;
    ctx.fillStyle = '#faf2df';
    cardPath(CX - 196, y0, 392, 88, 12);
    ctx.fill();
    ctx.strokeStyle = '#c49438';
    ctx.lineWidth = 2;
    if (renderer.quality === 'high' && !reduced) {
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 10 + 5 * Math.sin(time * 3);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(196, 148, 56, 0.45)';
    ctx.lineWidth = 1;
    cardPath(CX - 190, y0 + 5, 380, 78, 8);
    ctx.stroke();
    ctx.globalAlpha = a;
    text(`CHAPTER ${card.chapter} · ${chapter.name.toUpperCase()}`, CX, y0 + 17, 10, '#84591a', 'center', MONO, 'bold ');
    text('THE NEXT BREW AWAITS', CX, y0 + 45, 23 * pop, '#18372a', 'center', 'Georgia,serif', 'bold ');
    text('New teas are on the shelf.', CX, y0 + 70, 13, '#58442c', 'center', 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /**
   * Milk's recovery pulse: while the whole cup is slowed, a pale ring glows
   * just inside the rim, fading as the pulse runs out (the wave itself is in
   * the tea). It sits under the leaves and the aim markers.
   */
  function drawPulse(state, reduced) {
    const left = state.pulse ?? 0;
    if (left <= 0) return;
    const total = CONFIG.milk.pulse.duration;
    const a = clamp(left / 0.45, 0, 1) * clamp((total - left) / 0.15, 0, 1);
    const shimmer = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 8);
    ctx.save();
    ctx.globalAlpha = 0.45 * a * shimmer;
    ctx.strokeStyle = '#f6f1e6';
    ctx.lineWidth = 3;
    if (renderer.quality === 'high') {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER - 9, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  /** The round's tea, announced briefly at the top of the cup, drawn under the leaves. */
  function drawTeaCard(card, reduced) {
    if (!card || card.delay > 0) return;
    const tea = TEAS[card.tea];
    if (!tea) return;
    const age = card.life - card.time;
    const a = clamp(Math.min(age / 0.25, card.time / 0.5), 0, 1);
    const pop = reduced ? 1 : 1 + 0.15 * Math.max(0, 1 - age / 0.3);
    const y0 = CY - 236;
    ctx.save();
    ctx.globalAlpha = a * 0.94;
    ctx.fillStyle = '#faf3e2';
    cardPath(CX - 170, y0, 340, 74, 12);
    ctx.fill();
    ctx.strokeStyle = '#b98d3a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = tea.color;
    ctx.lineWidth = 1;
    cardPath(CX - 165, y0 + 4.5, 330, 65, 8);
    ctx.stroke();
    ctx.globalAlpha = a;
    text(card.debut ? '✦ NEW ON THE SHELF ✦' : 'NOW BREWING', CX, y0 + 15, 10, '#7c5318', 'center', MONO, 'bold ');
    text(tea.name, CX, y0 + 36, 22 * pop, '#18372a', 'center', 'Georgia,serif', 'bold ');
    text(`“${tea.quip}”`, CX, y0 + 59, 13, '#4f4635', 'center', 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /**
   * A spinning isometric sugar cube with a ring that runs down as it melts.
   * `faces(shine)` returns the top, left, and right face colours.
   */
  function sugarCube(cube, { size, glow, edge, ring, faces, spin = 1.6 }) {
    const p = polar(cube.radius, cube.angle);
    const left = cube.time / cube.life;
    const blink = left < 0.3 ? 0.65 + 0.35 * Math.sin(time * 30) : 1; // hurry!
    const pulse = 1 + 0.08 * Math.sin(time * 6);
    const s = size * pulse;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(p.x, p.y);
    if (renderer.quality === 'high') {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 22;
    } else {
      circle(0, 0, s + 9, glow, 0, true, 0.18);
    }
    // The faces catch the light as it turns.
    ctx.rotate(Math.sin(time * spin) * 0.35);
    const top = [[0, -s], [s * 0.87, -s * 0.5], [0, 0], [-s * 0.87, -s * 0.5]];
    const leftFace = [[-s * 0.87, -s * 0.5], [0, 0], [0, s], [-s * 0.87, s * 0.5]];
    const rightFace = [[s * 0.87, -s * 0.5], [0, 0], [0, s], [s * 0.87, s * 0.5]];
    const colors = faces(0.5 + 0.5 * Math.sin(time * 3));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    [top, leftFace, rightFace].forEach((face, i) => {
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      face.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
    // The time left, as a ring that empties.
    ctx.save();
    ctx.globalAlpha = 0.75 * blink;
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s + 11, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
    ctx.restore();
  }

  /** Golden Opportunity: the golden sugar cube. */
  function drawGolden(cube) {
    sugarCube(cube, {
      size: 13, glow: GOLD, edge: '#7a5410', ring: '#ffe9a0',
      faces: (shine) => ['#fff1b0', shine > 0.5 ? '#f2c13e' : '#d9a52a', shine > 0.5 ? '#d9a52a' : '#f2c13e'],
    });
  }

  /** The Prismatic Sugar Cube: smaller, quicker, and every colour at once. */
  function drawPrismatic(cube) {
    const hue = (time * 240) % 360;
    sugarCube(cube, {
      size: 10, glow: `hsl(${hue}, 100%, 70%)`, edge: '#ffffff', ring: `hsl(${(hue + 180) % 360}, 100%, 82%)`, spin: 4,
      faces: () => [0, 120, 240].map((offset, i) => `hsl(${(hue + offset) % 360}, 95%, ${82 - i * 10}%)`),
    });
  }

  /** Volumetric teardrop steam plume pointing inward toward the cup center. */
  function drawSteamPlume(x, y, angle, scale, coreColor, haloColor, trailLen) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Soft trailing vapor wake behind the dart (positive x is outward toward the rim).
    const trail = ctx.createLinearGradient(-4, 0, trailLen, 0);
    trail.addColorStop(0, haloColor);
    trail.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = trail;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5.4 * scale;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(trailLen, 0);
    ctx.stroke();

    // Two tiny billowing vapor puffs along the wake.
    ctx.fillStyle = haloColor;
    ctx.globalAlpha = 0.28;
    circleAt(trailLen * 0.42, Math.sin(time * 24 + y) * 1.8, 3.2 * scale);
    ctx.globalAlpha = 0.16;
    circleAt(trailLen * 0.78, -Math.sin(time * 20 + x) * 2.2, 2.3 * scale);

    // Volumetric teardrop steam head pointing inward (-x).
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = haloColor;
    ctx.beginPath();
    ctx.moveTo(-7.2 * scale, 0);
    ctx.bezierCurveTo(-3.2 * scale, -5.2 * scale, 4.5 * scale, -4.4 * scale, 7.6 * scale, 0);
    ctx.bezierCurveTo(4.5 * scale, 4.4 * scale, -3.2 * scale, 5.2 * scale, -7.2 * scale, 0);
    ctx.closePath();
    ctx.fill();

    // Pearly luminous inner core.
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.ellipse(-1.4 * scale, 0, 3.8 * scale, 2.2 * scale, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawShot(s, polish) {
    const p = polar(s.radius, s.angle);
    // Carried on by the cream: a pale streak behind the dart.
    if (s.cream) line(p, polar(s.radius + 32, s.angle - s.veer * 0.06), '#f6efe2', 4.5, 0.55);
    if (s.golden && !s.sugar) {
      if (renderer.quality === 'high') {
        ctx.save();
        ctx.shadowColor = GOLD;
        ctx.shadowBlur = 14;
        drawSteamPlume(p.x, p.y, s.angle, 1.15, '#ffffff', '#ffe494', 24 + 6 * polish);
        ctx.restore();
      } else {
        drawSteamPlume(p.x, p.y, s.angle, 1.15, '#ffffff', '#ffe494', 22 + 5 * polish);
      }
      if (s.veer) circle(p.x, p.y, 1.8, '#ffffff', 0, true, 0.7 + 0.3 * Math.sin(time * 25 + s.veer));
    } else if (s.nova) {
      const hue = ((s.angle / TAU) * 360 + time * 120) % 360;
      drawSteamPlume(p.x, p.y, s.angle, 1.2, '#ffffff', `hsl(${hue}, 100%, 78%)`, 28 + 6 * polish);
    } else if (s.sugar) {
      line(p, polar(Math.min(OUTER - 8, s.radius + 30), s.angle), '#ffe89c', 3.8, 0.58);
      circle(p.x, p.y, 11.5, '#f5c74a', 1.3, false, 0.5);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(s.angle + Math.PI / 4 + time * 4.5);
      if (renderer.quality === 'high') {
        ctx.shadowColor = '#ffe484';
        ctx.shadowBlur = 14;
      }
      // Faceted sparkling crystal cube.
      ctx.fillStyle = '#fff9df';
      ctx.strokeStyle = '#c88c1e';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-5.8, -5.8, 11.6, 11.6);
      ctx.strokeRect(-5.8, -5.8, 11.6, 11.6);
      ctx.fillStyle = '#f8d264';
      ctx.beginPath();
      ctx.moveTo(0, -5.4); ctx.lineTo(5.4, 0); ctx.lineTo(0, 5.4); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2.6, -2.6, 4.4, 4.4);
      ctx.restore();
    } else {
      const scale = 1 + 0.08 * polish;
      const trail = 15 + 7 * polish;
      drawSteamPlume(p.x, p.y, s.angle, scale, '#ffffff', polish ? '#dcfff4' : '#c8f6ea', trail);
      if (s.veer) circle(p.x, p.y, 1.7, '#ffffff', 0, true, 0.7 + 0.3 * Math.sin(time * 25 + s.veer));
    }
  }

  /** Where leaf i settles while the leaves are read. The Leaves Lie pretends to be a crown, then confesses. */
  function readingTarget(state, i, count) {
    if (state.nextFortune !== 'lie') return glyphPoint(state.nextFortune, i, count);
    const crown = glyphPoint('crown', i, count);
    const question = glyphPoint('lie', i, count);
    const m = smoothstep(clamp((state.readingTime - lieRetractAt) / 0.7, 0, 1));
    return { x: crown.x + (question.x - crown.x) * m, y: crown.y + (question.y - crown.y) * m };
  }

  function drawResidue(state) {
    const { residue, phase } = state;
    const points = phase === PHASE.READING ? [] : null;
    for (let i = 0; i < residue.length; i++) {
      const leaf = residue[i];
      const start = polar(leaf.radius, leaf.angle);
      let { x, y } = start;
      let size = leaf.size;
      let opacity = 0.75;
      let color = '#819c6b';
      if (phase === PHASE.READING) {
        // Leaves glide from where they fell into the fortune's glyph.
        const smooth = smoothstep(clamp((state.readingTime - 0.3) / 1.7, 0, 1));
        const g = readingTarget(state, i, residue.length);
        x = start.x + (CX + g.x - start.x) * smooth;
        y = start.y + (CY + g.y - start.y) * smooth;
        size += 1.7 * smooth;
        opacity = 0.7 + 0.28 * smooth;
        const lit = clamp((state.readingTime - revealAt) * 3 - (i / residue.length) * 1.5, 0, 1);
        points.push({ x, y, lit });
        if (lit > 0) {
          const f = FORTUNES[readingFortune(state)];
          const twinkle = 0.75 + 0.25 * Math.sin(time * 4 + i);
          circle(x, y, size * 2.1, f.color, 0, true, 0.18 * lit * twinkle);
          color = f.color;
          opacity = 0.98;
        }
      } else if (phase !== PHASE.PLAYING) {
        opacity = 0.38;
      }
      leafShape(x, y, size, leaf.spin + time * 0.13, color, opacity);
    }
    // Shimmering golden tasseography constellation threads linking the revealed fortune glyph.
    if (points && points.length > 1 && state.readingTime > revealAt) {
      const f = FORTUNES[readingFortune(state)];
      const alpha = clamp((state.readingTime - revealAt) / 0.8, 0, 1);
      ctx.save();
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = -time * 10;
      ctx.globalAlpha = 0.38 * alpha;
      ctx.beginPath();
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 110) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  /** The fortune the reading currently shows (The Leaves Lie poses as The Crown at first). */
  function readingFortune(state) {
    return state.nextFortune === 'lie' && state.readingTime < lieRetractAt ? 'crown' : state.nextFortune;
  }

  /** Engraved parlor ribbon nameplate beneath the saucer — high contrast over sunlit linen. */
  function drawWhisper(whisper) {
    if (!whisper) return;
    const age = whisper.life - whisper.time;
    const alpha = clamp(Math.min(age / 0.3, whisper.time / 0.6), 0, 1);
    const y = H - 30 + 4 * (1 - Math.min(1, age / 0.3));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'italic 16px Georgia,serif';
    const textW = Math.min(W - 84, Math.max(210, ctx.measureText(whisper.text).width + 38));
    ctx.shadowColor = 'rgba(26, 17, 8, 0.25)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(20, 44, 34, 0.93)';
    cardPath(CX - textW / 2, y - 16, textW, 32, 16);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(206, 166, 84, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    fitted(whisper.text, CX, y, 16, whisper.color, textW - 28, 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /** Text shrunk (never below 10 px) until it fits `width`. */
  function fitted(t, x, y, size, color, width, font = 'Georgia,serif', style = '') {
    ctx.save();
    let px = size;
    ctx.font = `${style}${px}px ${font}`;
    while (px > 10 && ctx.measureText(t).width > width) ctx.font = `${style}${--px}px ${font}`;
    ctx.restore();
    text(t, x, y, px, color, 'center', font, style);
  }

  function cardPath(x0, y0, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0, y0, w, h, r);
    else ctx.rect(x0, y0, w, h);
  }

  /** The brief theatrical reveal, including the Lie's claim and retraction. */
  function drawFortuneCard(state, fx) {
    const t = state.readingTime;
    if (t < revealAt || t >= readingReadyAt(state)) return;
    const a = clamp((t - (revealAt - 0.5)) / 0.6, 0, 1);
    if (a <= 0.01) return;
    const lying = state.nextFortune === 'lie';
    const shownId = readingFortune(state);
    const f = FORTUNES[shownId];
    const w = 420;
    const h = 82;
    const x0 = CX - w / 2;
    const y0 = CY + 140;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(18, 10, 4, 0.34)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = 'rgba(250, 243, 224, 0.96)';
    cardPath(x0, y0, w, h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    // Good omens glow gold, troublesome ones smoulder crimson-amber, odd ones shift colour.
    const tone = lying && t < lieRetractAt ? 'good' : f.tone;
    const edge = tone === 'trouble' ? '#b8482a' : tone === 'odd' ? `hsl(${(time * 90) % 360},55%,48%)` : '#b98932';
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.globalAlpha = a * (0.7 + 0.25 * Math.sin(time * 3));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(185, 137, 50, 0.42)';
    ctx.lineWidth = 1;
    cardPath(x0 + 5, y0 + 5, w - 10, h - 10, 8);
    ctx.stroke();
    // A warm gold shimmer sweeps once across the parchment as it appears.
    const sweep = (t - revealAt) / 0.7;
    if (sweep > 0 && sweep < 1) {
      ctx.clip();
      const sx = x0 - 60 + (w + 120) * sweep;
      const band = ctx.createLinearGradient(sx - 50, 0, sx + 50, 0);
      band.addColorStop(0, 'rgba(232,188,88,0)');
      band.addColorStop(0.5, 'rgba(232,188,88,0.28)');
      band.addColorStop(1, 'rgba(232,188,88,0)');
      ctx.globalAlpha = a;
      ctx.fillStyle = band;
      ctx.fillRect(x0, y0, w, h);
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = a;
    const confessed = lying && t >= lieRetractAt;
    const real = FORTUNES[state.nextFortune];
    const heading = lying ? (confessed ? 'NEXT CUP · THE LEAVES… RECONSIDER' : 'NEXT CUP · THE LEAVES FORETELL')
      : real.subtitle ? `NEXT CUP · ${real.subtitle.toUpperCase()}` : 'NEXT CUP';
    text(heading, CX, y0 + 17, 10.5, '#7a551c', 'center', MONO, 'bold ');
    const name = lying && !confessed ? fx.fib.claim : real.name;
    let nx = CX;
    let ny = y0 + 42;
    if (fx.glitch > 0) {
      nx += (Math.random() - 0.5) * 10 * fx.glitch;
      ny += (Math.random() - 0.5) * 6 * fx.glitch;
      text(name.toUpperCase(), nx + 3, ny, 24, '#c83a94', 'center', 'Georgia,serif', 'bold ');
      text(name.toUpperCase(), nx - 3, ny, 24, '#1b89a8', 'center', 'Georgia,serif', 'bold ');
    } else if (tone === 'trouble') {
      nx += Math.sin(time * 37) * 0.8; // a faint, ominous tremble
    }
    const nameColor = confessed ? '#6d3588' : tone === 'trouble' ? '#8c2e1c' : '#18372a';
    text(name.toUpperCase(), nx, ny, 24, nameColor, 'center', 'Georgia,serif', 'bold ');
    // Only the theatrical reveal belongs on the canvas. The final, readable
    // explanation and choices live beside the cup after the glyph settles.
    const remark = confessed ? fx.fib.retraction : lying ? 'The leaves have never been more certain.' : real.quote;
    fitted(remark, CX, y0 + 65, 14.5, '#4d412d', w - 28, 'Georgia,serif', 'italic ');
    ctx.restore();
  }

  /** Tactile typed particle painter: sparks, fluttering leaves, porcelain shards, vapor puffs, tea droplets. */
  function drawParticles(particles) {
    for (const p of particles) {
      const fade = clamp(p.time / p.life, 0, 1);
      const kind = p.kind;
      if (!kind || kind === 'droplet') {
        circle(p.x, p.y, p.size * (0.45 + 0.55 * fade), p.color, 0, true, fade);
      } else if (kind === 'spark') {
        const s = p.size * (0.65 + 0.55 * fade);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot ?? 0) * 0.5);
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.9); ctx.lineTo(s * 0.42, -s * 0.42);
        ctx.lineTo(s * 1.9, 0); ctx.lineTo(s * 0.42, s * 0.42);
        ctx.lineTo(0, s * 1.9); ctx.lineTo(-s * 0.42, s * 0.42);
        ctx.lineTo(-s * 1.9, 0); ctx.lineTo(-s * 0.42, -s * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (kind === 'leaf') {
        const s = p.size * 1.15;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot ?? 0);
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.65, s * 1.25, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'shard') {
        const s = p.size * 1.3;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot ?? 0);
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#6c563f';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s * 0.9, s * 0.5); ctx.lineTo(-s * 0.7, s * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (kind === 'puff') {
        circle(p.x, p.y, p.size * (1.45 - 0.45 * fade), p.color, 0, true, fade * 0.52);
      }
    }
  }

  function drawOverlay(state, fx) {
    if (state.phase === PHASE.PLAYING) return;
    const copy = OVERLAY_TEXT[state.phase];
    const hint = typeof copy?.hint === 'function' ? copy.hint(source()) : copy?.hint;
    // A broken cup is seen breaking before the news arrives (at once with reduced motion).
    const broken = state.phase === PHASE.GAME_OVER && fx.shatter && !fx.tea?.reduced
      ? clamp((fx.shatter.age - 0.9) / 0.4, 0, 1) : 1;
    if (copy && broken > 0) {
      const isOver = Boolean(copy.score);
      ctx.save();
      ctx.globalAlpha = broken;
      // Heirloom cream-parchment teacup coaster medallion with double antique brass filigree.
      ctx.shadowColor = 'rgba(18, 12, 6, 0.36)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 7;
      const med = ctx.createRadialGradient(CX - 48, CY - 56, 20, CX, CY, 194);
      med.addColorStop(0, 'rgba(253, 249, 238, 0.96)');
      med.addColorStop(0.75, 'rgba(246, 237, 216, 0.95)');
      med.addColorStop(1, 'rgba(232, 218, 188, 0.94)');
      ctx.fillStyle = med;
      ctx.beginPath();
      ctx.arc(CX, CY, 192, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = isOver ? '#a44332' : '#b78934';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      circle(CX, CY, 184, isOver ? '#c46c56' : '#c69d4c', 1.1, false, 0.72);
      // Four tiny brass compass diamonds on the medallion frame.
      ctx.fillStyle = isOver ? '#a44332' : '#b78934';
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const d = polar(184, a);
        ctx.beginPath();
        ctx.arc(d.x, d.y, 2.8, 0, TAU);
        ctx.fill();
      }
      // Subtle botanical rule divider beneath the heading.
      ctx.strokeStyle = isOver ? 'rgba(164, 67, 50, 0.35)' : 'rgba(183, 137, 52, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(CX - 72, CY - 42);
      ctx.lineTo(CX + 72, CY - 42);
      ctx.stroke();

      text(copy.heading, CX, CY - 60, 12.5, isOver ? '#923022' : '#7b551a', 'center', MONO, 'bold ');
      if (isOver) {
        fitted(copy.title.toUpperCase(), CX, CY - 18, 24, '#1b3529', 326, 'Georgia,serif', 'bold ');
        fitted(copy.line(state, source()), CX, CY + 14, 14, '#54422c', 320, 'Georgia,serif', 'italic ');
        text(copy.score(state), CX, CY + 45, 16, '#18372a', 'center', 'Georgia,serif', 'bold ');
        ctx.fillStyle = '#294c3b';
        cardPath(CX - 118, CY + 66, 236, 28, 14);
        ctx.fill();
        text(hint, CX, CY + 80, 11.5, '#f8eed5', 'center', MONO, 'bold ');
      } else {
        text(copy.title, CX, CY - 8, 30, '#18372a', 'center', 'Georgia,serif', 'bold ');
        text(copy.line(state, source()), CX, CY + 31, 15, '#4b4535', 'center', 'Georgia,serif', 'italic ');
        if (hint) {
          ctx.fillStyle = '#294c3b';
          cardPath(CX - 126, CY + 55, 252, 30, 15);
          ctx.fill();
          text(hint, CX, CY + 70, 12, '#f8eed5', 'center', MONO, 'bold ');
        }
      }
      ctx.restore();
    }
    if (state.phase === PHASE.READING) {
      drawFortuneCard(state, fx);
    }
    // Preserved from the prototype: the spill flash is drawn here, so it only
    // shows outside active play (e.g. on the final, game-ending spill).
    if (fx.flash > 0) {
      ctx.fillStyle = `rgba(241,150,110,${fx.flash * 0.18})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  const renderer = {
    quality,
    /**
     * @param {object} state simulation state (read only)
     * @param {{ particles: object[], flash: number, whisper: object, fib: object, glitch: number,
     *   glints: object[], spoonScale: number, upgradeGlow: number }} fx cosmetic effects
     * @param {number} dt seconds since the previous frame
     * @param {object} [strange] Mushroom Tea's Strange Happenings (rendering/strange.js), if one is under way
     */
    draw(state, fx, dt, strange = null) {
      time += dt;
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // A uniform presentation camera gives the cup more room in the stage.
      // Simulation coordinates and hitboxes remain unchanged. UI is
      // drawn after restoring this transform so warnings and text stay in bounds.
      ctx.save();
      const scenePhase = state.phase === PHASE.PAUSED ? state.pausedFrom : state.phase;
      const settlingReading = scenePhase === PHASE.READING && state.readingTime < readingReadyAt(state);
      const active = settlingReading
        || [PHASE.PLAYING, PHASE.CHOCOLATE, PHASE.GRIND, PHASE.MANAGER, PHASE.BOSS].includes(scenePhase);
      if (active) {
        ctx.translate(CX, CY);
        ctx.scale(1.16, 1.16);
        ctx.translate(-CX, -CY);
      }
      if (fx.shake > 0) {
        const k = fx.shake * 7;
        ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
      }
      trackAim(state, dt);
      const reduced = !!fx.tea?.reduced;
      const over = state.phase === PHASE.GAME_OVER;
      const havoc = havocInProgress(state);
      const grind = grindInProgress(state);
      const manager = managerInProgress(state);
      const act = bossInProgress(state);
      const cupStyle = {
        mode: state.mode,
        tea: state.tea,
        havoc: !!havoc,
        grind: !!grind,
        manager: !!manager,
        quality: renderer.quality,
        scale: canvas.width / W,
      };
      // The porcelain remembers: the sculpted heirloom bone-china cup, or at the end its shards.
      if (over) porcelain.drawShattered(state, fx.shatter?.age ?? Infinity, reduced, cupStyle);
      else porcelain.drawCup(cupStyle);
      const happening = strange?.kind ?? null;
      const breathing = happening === 'breathing' ? strange.breathing : null;
      if (fx.tea) tea.paint(fx.tea, state, { quality: renderer.quality, scale: canvas.width / W, breathing });
      drawGuides(canvas.width / W);
      const cup = { clock: fx.cupClock ?? 0, reduced };
      if (!over) {
        porcelain.drawFractures(state, fx, cup);
        porcelain.drawWarning(state, cup);
      }
      const boss = grind || manager || act;
      const inPlay = !havoc && !boss && (state.phase === PHASE.PLAYING || state.phase === PHASE.PAUSED);
      const live = inPlay || !!havoc || !!boss;
      if (inPlay) drawStrainer(state);
      if (inPlay) drawKarmaRim(state);
      drawAimBeams(state, fx);
      drawClouds(state.clouds);
      if (inPlay) drawSpores(state.spores ?? [], reduced);
      const breath = breathing ? breathing.intensity * breathing.breath : 0;
      if (inPlay && state.tea === 'mushroom') drawRimMushrooms(reduced, breath);
      // The porcelain itself seems to glow a little on each breath.
      if (breath > 0.01) circle(CX, CY, OUTER + 18, '#c9a2e8', 10, false, 0.1 * breath);
      if (inPlay) drawPulse(state, reduced);
      if (inPlay) drawCurrent(state.current, reduced);
      // The announcements sit beneath the leaves, so they can never hide one.
      if (state.phase === PHASE.PLAYING) {
        drawChapterCard(fx.chapterCard, reduced);
        drawTeaCard(fx.teaCard, reduced);
      }
      if (grind) espresso.drawField(grind, time);
      if (manager) office.drawField(manager, time, reduced);
      stage.drawField(state, grind, manager, act, time, reduced);
      drawResidue(state);
      for (const e of state.enemies) drawEnemy(e, reduced);
      if (havoc) {
        // At the end they melt back into the cup.
        const fade = havoc.stage === 'outro' ? clamp(1 - havoc.time / 0.8, 0, 1) : 1;
        if (fade > 0) for (const m of havoc.marshmallows) drawMarshmallow(m, fade);
        for (const f of havoc.flames) drawFlame(f);
      }
      for (const g of fx.ghosts ?? []) drawGhost(g);
      if (state.golden) drawGolden(state.golden);
      if (state.prismatic) drawPrismatic(state.prismatic);
      if (state.goldenLeaf) porcelain.drawGoldenLeaf(state.goldenLeaf, time);
      for (const s of state.shots) drawShot(s, state.spoon.polished);
      if (grind) espresso.drawMachine(grind, state, fx, time);
      if (manager) office.drawManager(manager, time, reduced);
      stage.drawBody(state, grind, manager, act, time, reduced);
      if (inPlay) drawWake(state.wake);
      if (inPlay) drawRecovery(state);
      if (inPlay && happening === 'impostor') drawImpostor(state, strange.impostor);
      drawPlayer(state, fx);
      drawGlints(fx.glints ?? []);
      if (inPlay) drawRebounds(fx.rebounds ?? []);
      drawCarom(ctx, state, reduced);
      drawParticles(fx.particles);
      if (inPlay || havoc || boss) drawPopups(fx.popups ?? []);
      if (!over && !boss) drawAmbientSteam(reduced);
      if (happening === 'rewind') drawRewindTint(strange.rewind, reduced);
      ctx.restore();
      if (happening === 'rewind') drawRewindMark(strange.rewind);
      if (state.phase === PHASE.GRIND) espresso.drawOverlay(grind, time);
      if (state.phase === PHASE.MANAGER) office.drawOverlay(manager, time);
      stage.drawOverlay(state, grind, manager, act, time);
      drawPrecisionBadge(ctx, state, reduced);
      drawOverlay(state, fx);
      if (state.phase === PHASE.SHORTAGE) drawShortage(state.shortage, state, time);
      if (state.phase === PHASE.CHOCOLATE) drawHavocOverlay(havoc);
      if (live) drawWhisper(fx.whisper);
      if (inPlay) drawDiscovery(fx.discovery);
      if (havoc || boss || inPlay) drawBanner(fx.banner, reduced);
    },
  };
  return renderer;
}
