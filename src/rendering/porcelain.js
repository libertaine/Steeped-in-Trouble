// The teacup's porcelain: sculpted heirloom bone-china cup and scalloped saucer,
// its cracks, chips and Kintsugi gold seams, the critical warning, the Golden
// Leaf, and the final break.
//
// Drawing only. Every shape comes from a fracture's stored seed through a
// private generator (never a gameplay stream), is built once, and is cached,
// so nothing about the cup changes from frame to frame except the animation.
// Static porcelain geometry (saucer, flutes, handle, glazed rim, drop shadows)
// is pre-baked onto an offscreen canvas keyed by glaze theme & DPI scale so
// per-frame cost stays a single blit.

import { CONFIG } from '../config.js';
import { createRandom } from '../core/random.js';
import { LANES, TAU, laneAngle, toCanvasPoint as polar } from '../gameplay/arena.js';

const { width: W, height: H, centerX: CX, centerY: CY, rimRadius: OUTER } = CONFIG.arena;
const RIM_OUT = OUTER + 34; // the porcelain's outer edge, where cracks start
const RIM_IN = OUTER - 10; // how far a crack may reach into the tea
const SAUCER_R = OUTER + 49; // stays cleanly inside 1.16x active camera bounds (max 336)
const AMBER = '#e07b1a';
const AMBER_GLOW = '#ffae42';
const GOLD = '#e6b23c';
const GOLD_DARK = '#66430a';
const GOLD_LIGHT = '#fff3be';

// Mode and encounter glaze palettes for the hand-painted porcelain band & saucer trim.
const GLAZE_THEMES = {
  arcade: {
    band: '#2b5544',
    bandHi: '#427762',
    bandLo: '#1b3a2d',
    porcelainHi: '#fffdf7',
    porcelainMid: '#f3ebda',
    porcelainLo: '#d5c7ac',
    saucerHi: '#fdf9ef',
    saucerMid: '#ece2cc',
    saucerLo: '#c9b99c',
    gold: '#cfa042',
    goldHi: '#faebb8',
    shadow: 'rgba(34, 23, 12, 0.23)',
    occlusion: 'rgba(28, 18, 9, 0.28)',
    speck: '#c89b3c',
  },
  chill: {
    band: '#437965',
    bandHi: '#629d86',
    bandLo: '#2d5747',
    porcelainHi: '#fffefa',
    porcelainMid: '#f6f0e1',
    porcelainLo: '#dcd0b8',
    saucerHi: '#fffcf4',
    saucerMid: '#f0e7d4',
    saucerLo: '#d0c2a8',
    gold: '#d8ae54',
    goldHi: '#fff2c4',
    shadow: 'rgba(36, 30, 18, 0.19)',
    occlusion: 'rgba(32, 24, 14, 0.24)',
    speck: '#d7ae56',
  },
  chocolate: {
    band: '#8f4624',
    bandHi: '#b6623a',
    bandLo: '#5f2c14',
    porcelainHi: '#fff8ec',
    porcelainMid: '#eee0c8',
    porcelainLo: '#c8b292',
    saucerHi: '#faf0df',
    saucerMid: '#e3d2b6',
    saucerLo: '#b89e7c',
    gold: '#d69948',
    goldHi: '#ffe7b3',
    shadow: 'rgba(10, 4, 1, 0.42)',
    occlusion: 'rgba(18, 8, 2, 0.42)',
    speck: '#d89b4a',
  },
  grind: {
    band: '#4b2d1d',
    bandHi: '#744830',
    bandLo: '#2b170d',
    porcelainHi: '#fcf4e8',
    porcelainMid: '#e6d8c3',
    porcelainLo: '#bcab92',
    saucerHi: '#f4ead8',
    saucerMid: '#dacab0',
    saucerLo: '#ab997e',
    gold: '#d49d44',
    goldHi: '#ffebb6',
    shadow: 'rgba(8, 3, 1, 0.48)',
    occlusion: 'rgba(14, 6, 2, 0.45)',
    speck: '#d9a452',
  },
  manager: {
    band: '#3c5c4a',
    bandHi: '#59826a',
    bandLo: '#243a2e',
    porcelainHi: '#f8faf4',
    porcelainMid: '#e4eadc',
    porcelainLo: '#bcc5b2',
    saucerHi: '#f4f7ef',
    saucerMid: '#dce4d4',
    saucerLo: '#b0bca6',
    gold: '#bfa35a',
    goldHi: '#f2e8c0',
    shadow: 'rgba(6, 12, 8, 0.46)',
    occlusion: 'rgba(12, 22, 16, 0.42)',
    speck: '#92be9e',
  },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - (1 - t) ** 3;

function offscreen(width, height) {
  return typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
}

/** Gentle 24-lobe scalloped saucer perimeter path. */
function traceScallopedSaucer(g, cx, cy, baseR, amp = 2.1, lobes = 24, from = 0, to = TAU) {
  const steps = Math.max(24, Math.round(144 * ((to - from) / TAU)));
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const r = baseR + amp * Math.cos(a * lobes);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
}

/**
 * A fracture's shape: polylines of [radius, angle, width] points. The main
 * line runs from the outer edge inwards; each branch has a level, and level 2
 * branches show only once the cup is critical. Chips are short and shallow.
 */
export function fractureShape({ angle, seed, kind }) {
  const rng = createRandom(seed);
  const chip = kind === 'chip';
  const inner = chip ? OUTER + 18 + rng.range(0, 6) : RIM_IN - rng.range(0, 5);
  const steps = chip ? 3 : 7;
  const lean = rng.range(-0.014, 0.014); // porcelain seldom breaks straight across
  const main = [];
  let a = angle + rng.range(-0.01, 0.01);
  for (let i = 0; i <= steps; i++) {
    const r = RIM_OUT - ((RIM_OUT - inner) * i) / steps;
    main.push([r, a, (chip ? 1.6 : 3) * (1 - 0.55 * (i / steps)) * rng.range(0.8, 1.15)]);
    a += lean + rng.range(-0.014, 0.014);
  }
  // Branches mostly run along the band of porcelain, as cracks round a rim do.
  const branches = [];
  const count = chip ? 1 : 2 + rng.int(2);
  for (let b = 0; b < count + (chip ? 0 : 3); b++) {
    const level = b < count ? 1 : 2;
    const from = main[1 + rng.int(Math.min(main.length - 2, 5))];
    const side = b % 2 ? 1 : -1;
    const length = chip ? 2 : 3 + rng.int(level === 2 ? 3 : 2);
    const path = [from];
    let [r, ba] = from;
    for (let i = 0; i < length; i++) {
      r = clamp(r + rng.range(-6, 4), RIM_IN + 4, RIM_OUT);
      ba += side * rng.range(0.02, 0.038);
      path.push([r, ba, from[2] * 0.7 * (1 - i / (length + 1))]);
    }
    branches.push({ level, path });
  }
  return { main, branches };
}

function resolveTheme(options = {}) {
  if (options.havoc) return 'chocolate';
  if (options.grind) return 'grind';
  if (options.manager) return 'manager';
  return options.mode === 'chill' ? 'chill' : 'arcade';
}

export function createPorcelainPainter(ctx) {
  const shapes = new Map(); // `${id}:${seed}:${kind === 'chip'}` -> fractureShape()
  const cupCache = new Map(); // `${theme}:${quality}` -> { scaleQ, canvas }: one bake per glaze theme

  function shapeOf(f) {
    const key = `${f.id}:${f.seed}:${f.kind === 'chip'}`;
    let shape = shapes.get(key);
    if (!shape) {
      if (shapes.size > 64) shapes.clear();
      shape = fractureShape(f);
      shapes.set(key, shape);
    }
    return shape;
  }

  function trace(path, width, color, alpha = 1, scale = 1, offsetX = 0, offsetY = 0) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < path.length; i++) {
      const a = polar(path[i - 1][0], path[i - 1][1]);
      const b = polar(path[i][0], path[i][1]);
      ctx.lineWidth = Math.max(0.5, (width ?? path[i - 1][2]) * scale);
      ctx.beginPath();
      ctx.moveTo(a.x + offsetX, a.y + offsetY);
      ctx.lineTo(b.x + offsetX, b.y + offsetY);
      ctx.stroke();
    }
    ctx.restore();
  }

  function paths(shape, critical) {
    return [shape.main, ...shape.branches.filter((b) => b.level === 1 || critical).map((b) => b.path)];
  }

  /** Sculpted 3D bone-china ear handle with cast shadow and hand-painted gold dorsal stripe. */
  function paintHandle(g, palette, high = true) {
    const traceCurve = () => {
      g.beginPath();
      g.moveTo(CX + OUTER + 10, CY - 62);
      g.bezierCurveTo(CX + OUTER + 106, CY - 94, CX + OUTER + 108, CY + 96, CX + OUTER + 10, CY + 64);
    };
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Cast shadow onto the saucer & tablecloth beneath the handle.
    g.save();
    g.translate(6, 11);
    g.strokeStyle = palette.shadow;
    g.lineWidth = 22;
    traceCurve();
    g.stroke();
    g.restore();

    // Subtle porcelain attachment shadows where the handle meets the cup wall.
    g.fillStyle = palette.occlusion;
    for (const dy of [-60, 62]) {
      g.beginPath();
      g.ellipse(CX + OUTER + 16, CY + dy + 2, 10, 12, dy < 0 ? -0.35 : 0.35, 0, TAU);
      g.fill();
    }

    // Outer porcelain shadow profile.
    g.strokeStyle = '#8b7b62';
    g.lineWidth = 21;
    traceCurve();
    g.stroke();

    // Main sculpted ivory bone-china body with directional light gradient.
    const bodyGrad = g.createLinearGradient(CX + OUTER + 10, CY - 78, CX + OUTER + 102, CY + 78);
    bodyGrad.addColorStop(0, palette.porcelainHi);
    bodyGrad.addColorStop(0.45, palette.porcelainMid);
    bodyGrad.addColorStop(1, palette.porcelainLo);
    g.strokeStyle = bodyGrad;
    g.lineWidth = 17.5;
    traceCurve();
    g.stroke();

    // Upper-edge specular glaze ridge.
    g.save();
    g.translate(-1.8, -2.6);
    g.strokeStyle = 'rgba(255, 255, 252, 0.85)';
    g.lineWidth = 5.2;
    traceCurve();
    g.stroke();
    g.restore();

    // Hand-painted antique gold dorsal filigree stripe along the handle spine.
    const goldGrad = g.createLinearGradient(CX + OUTER + 14, CY - 66, CX + OUTER + 96, CY + 66);
    goldGrad.addColorStop(0, palette.goldHi);
    goldGrad.addColorStop(0.45, palette.gold);
    goldGrad.addColorStop(1, '#8c651d');
    g.strokeStyle = goldGrad;
    g.lineWidth = 3.2;
    traceCurve();
    g.stroke();

    if (high) {
      // Fine specular glint on top of the gold dorsal line.
      g.save();
      g.translate(-1, -1.5);
      g.strokeStyle = 'rgba(255, 250, 224, 0.7)';
      g.lineWidth = 1.1;
      traceCurve();
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  /** Bake the full heirloom scalloped saucer, handle, and glazed teacup rim to an offscreen canvas. */
  function bakeCup(themeKey, quality, res) {
    const palette = GLAZE_THEMES[themeKey] ?? GLAZE_THEMES.arcade;
    const high = quality === 'high';
    const canvas = offscreen(Math.ceil(W * res), Math.ceil(H * res));
    const g = canvas.getContext('2d');
    g.setTransform(res, 0, 0, res, 0, 0);

    // 1. Directional drop shadow grounding the saucer on the linen tablecloth.
    g.save();
    const drop = g.createRadialGradient(CX + 9, CY + 12, OUTER + 20, CX + 9, CY + 12, SAUCER_R + 12);
    drop.addColorStop(0, palette.shadow);
    drop.addColorStop(0.76, palette.shadow);
    drop.addColorStop(1, 'rgba(34, 23, 12, 0)');
    g.fillStyle = drop;
    g.beginPath();
    g.arc(CX + 9, CY + 12, SAUCER_R + 12, 0, TAU);
    g.fill();
    g.restore();

    // 2. Scalloped bone-china saucer body.
    g.save();
    g.beginPath();
    traceScallopedSaucer(g, CX, CY, SAUCER_R, high ? 2.2 : 0, 24);
    g.closePath();
    const saucerGrad = g.createLinearGradient(CX - SAUCER_R, CY - SAUCER_R, CX + SAUCER_R, CY + SAUCER_R);
    saucerGrad.addColorStop(0, palette.saucerHi);
    saucerGrad.addColorStop(0.45, palette.saucerMid);
    saucerGrad.addColorStop(1, palette.saucerLo);
    g.fillStyle = saucerGrad;
    g.fill();

    // Crisp outer porcelain rim contour + burnished gold trim.
    g.strokeStyle = '#998769';
    g.lineWidth = 1.6;
    g.stroke();

    // Concave saucer wing shading (subtle rim catchlight + saucer well slope).
    g.clip();
    const wingShade = g.createRadialGradient(CX - 30, CY - 36, OUTER + 18, CX, CY, SAUCER_R + 2);
    wingShade.addColorStop(0, 'rgba(92, 72, 48, 0.22)');
    wingShade.addColorStop(0.48, 'rgba(255, 252, 242, 0.08)');
    wingShade.addColorStop(0.86, 'rgba(255, 254, 248, 0.35)');
    wingShade.addColorStop(1, 'rgba(130, 108, 78, 0.24)');
    g.fillStyle = wingShade;
    g.fillRect(CX - SAUCER_R - 6, CY - SAUCER_R - 6, (SAUCER_R + 6) * 2, (SAUCER_R + 6) * 2);

    // 24 subtle ceramic flutes across the scalloped saucer wing.
    if (high) {
      g.lineCap = 'round';
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const p0 = polar(OUTER + 27, a);
        const p1 = polar(SAUCER_R - 4, a);
        g.strokeStyle = 'rgba(255, 253, 246, 0.42)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(p0.x - 0.6, p0.y - 0.6);
        g.lineTo(p1.x - 0.6, p1.y - 0.6);
        g.stroke();
        g.strokeStyle = 'rgba(116, 95, 66, 0.14)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(p0.x + 0.8, p0.y + 0.8);
        g.lineTo(p1.x + 0.8, p1.y + 0.8);
        g.stroke();
      }
    }

    // Gilded scalloped hairline & dainty gold-leaf diamond ornaments along saucer wing.
    g.beginPath();
    traceScallopedSaucer(g, CX, CY, SAUCER_R - 3.6, high ? 2.0 : 0, 24);
    g.closePath();
    const goldRing = g.createLinearGradient(CX - SAUCER_R, CY - SAUCER_R, CX + SAUCER_R, CY + SAUCER_R);
    goldRing.addColorStop(0, palette.goldHi);
    goldRing.addColorStop(0.45, palette.gold);
    goldRing.addColorStop(1, '#926b22');
    g.strokeStyle = goldRing;
    g.lineWidth = 1.8;
    g.stroke();

    // Inner saucer hairline ring.
    g.strokeStyle = 'rgba(196, 152, 66, 0.45)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(CX, CY, OUTER + 36, 0, TAU);
    g.stroke();

    // Eight heirloom gold-leaf botanical motifs on the saucer edge.
    g.fillStyle = palette.speck;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      const p = polar(OUTER + 42.5, a);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(a + Math.PI / 2);
      g.globalAlpha = 0.72;
      g.beginPath();
      g.moveTo(0, -3.6);
      g.lineTo(2.4, 0);
      g.lineTo(0, 3.6);
      g.lineTo(-2.4, 0);
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(-6, 0, 1.15, 0, TAU);
      g.arc(6, 0, 1.15, 0, TAU);
      g.fill();
      g.restore();
    }
    g.restore();

    // 3. Sculpted bone-china handle resting over the right saucer wing.
    paintHandle(g, palette, high);

    // 4. Cup-to-saucer contact shadow (lifts the teacup body clearly above the saucer well).
    g.save();
    const cupDrop = g.createRadialGradient(CX + 5, CY + 7, OUTER + 12, CX + 5, CY + 7, OUTER + 34);
    cupDrop.addColorStop(0, palette.occlusion);
    cupDrop.addColorStop(0.55, palette.occlusion);
    cupDrop.addColorStop(1, 'rgba(28, 18, 9, 0)');
    g.fillStyle = cupDrop;
    g.beginPath();
    g.arc(CX + 5, CY + 7, OUTER + 34, 0, TAU);
    g.fill();
    g.restore();

    // 5. Teacup outer rolled porcelain wall (OUTER to OUTER + 24).
    const CUP_R = OUTER + 24;
    g.save();
    const wallGrad = g.createLinearGradient(CX - CUP_R, CY - CUP_R, CX + CUP_R, CY + CUP_R);
    wallGrad.addColorStop(0, palette.porcelainHi);
    wallGrad.addColorStop(0.45, palette.porcelainMid);
    wallGrad.addColorStop(1, palette.porcelainLo);
    g.fillStyle = wallGrad;
    g.beginPath();
    g.arc(CX, CY, CUP_R, 0, TAU);
    g.fill();

    // Subtle porcelain outer lip definition.
    g.strokeStyle = '#927f63';
    g.lineWidth = 1.6;
    g.stroke();

    // Hand-painted colored glaze band around the cup rim (signature mode/encounter identity).
    const bandGrad = g.createLinearGradient(CX - OUTER, CY - OUTER, CX + OUTER, CY + OUTER);
    bandGrad.addColorStop(0, palette.bandHi);
    bandGrad.addColorStop(0.5, palette.band);
    bandGrad.addColorStop(1, palette.bandLo);
    g.strokeStyle = bandGrad;
    g.lineWidth = 10.5;
    g.beginPath();
    g.arc(CX, CY, OUTER + 13.5, 0, TAU);
    g.stroke();

    // Burnished gold pinstripes framing the glaze band.
    const trimGrad = g.createLinearGradient(CX - OUTER, CY - OUTER, CX + OUTER, CY + OUTER);
    trimGrad.addColorStop(0, palette.goldHi);
    trimGrad.addColorStop(0.5, palette.gold);
    trimGrad.addColorStop(1, '#8a621a');
    g.strokeStyle = trimGrad;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(CX, CY, OUTER + 19.2, 0, TAU);
    g.stroke();
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(CX, CY, OUTER + 8, 0, TAU);
    g.stroke();

    // 16 subtle gilded lane pearls along the glazed band (functional aim landmarks!).
    for (let i = 0; i < LANES; i++) {
      const a = laneAngle(i);
      const p = polar(OUTER + 13.5, a);
      const major = i % 2 === 0;
      g.fillStyle = major ? palette.goldHi : palette.gold;
      g.globalAlpha = major ? 0.92 : 0.62;
      g.beginPath();
      g.arc(p.x, p.y, major ? 2.1 : 1.35, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;

    // Rolled bone-china inner lip highlight & concave drop bevel into the tea.
    g.strokeStyle = palette.porcelainHi;
    g.lineWidth = 6.5;
    g.beginPath();
    g.arc(CX, CY, OUTER + 3.6, 0, TAU);
    g.stroke();

    // Specular glazed porcelain highlight arc along upper-left rim.
    g.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    g.lineCap = 'round';
    g.lineWidth = 3.2;
    g.beginPath();
    g.arc(CX, CY, OUTER + 21.2, -2.75, -1.65);
    g.stroke();
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(CX, CY, OUTER + 4.5, -2.65, -1.75);
    g.stroke();

    // Subtle cool reflected rim sheen on lower-right edge.
    g.strokeStyle = 'rgba(255, 248, 228, 0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(CX, CY, OUTER + 20.8, 0.45, 1.35);
    g.stroke();

    // Inner lip shadow bevel meeting the tea meniscus.
    g.strokeStyle = 'rgba(58, 38, 20, 0.46)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(CX, CY, OUTER + 0.6, 0, TAU);
    g.stroke();

    // Clear the liquid interior cleanly (tea.js paints inside OUTER).
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(CX, CY, OUTER - 0.5, 0, TAU);
    g.fill();
    g.restore();

    return canvas;
  }

  function getCupSprite(options = {}) {
    const theme = resolveTheme(options);
    const quality = options.quality === 'low' ? 'low' : 'high';
    const res = quality === 'low' ? 1 : Math.max(1, Math.min(2, options.scale ?? 1));
    const scaleQ = Math.round(res * 4);
    const key = `${theme}:${quality}`;
    let entry = cupCache.get(key);
    // Keep each theme's bake at the finest scale its canvas has needed: a smaller canvas reuses
    // it, a larger one replaces it. Window drags and layout changes therefore never pile up
    // full-canvas bitmaps or re-bake when moving between layouts (VIS-R1-06).
    if (!entry || scaleQ > entry.scaleQ) {
      entry = { scaleQ, canvas: bakeCup(theme, quality, res) };
      cupCache.set(key, entry);
    }
    return entry.canvas;
  }

  /** An open crack: deep espresso-umber fissure with raised glaze bevel (glowing amber when critical). */
  function drawCrack(f, critical, glow) {
    for (const path of paths(shapeOf(f), critical)) {
      trace(path, null, 'rgba(255, 250, 238, 0.65)', 0.7, 0.85, -0.9, -0.9);
      trace(path, null, '#22150d', 0.96, 1.15);
      trace(path, 0.9, critical ? AMBER_GLOW : '#806952', critical ? 0.55 + 0.4 * glow : 0.4);
    }
  }

  /** Kintsugi: molten metallic 24k gold over dark urushi lacquer, catching light across bone china. */
  function drawSeam(f, shine = 0) {
    for (const path of paths(shapeOf(f), false)) {
      trace(path, null, GOLD_DARK, 0.92, 1.38);
      trace(path, null, GOLD, 1, 0.98);
      trace(path.filter((_, i) => i % 2 === 0), 0.95, GOLD_LIGHT, 0.6 + 0.4 * shine, 1, -0.5, -0.5);
    }
  }

  /** A shallow porcelain rim chip exposing warm unglazed bisque clay. */
  function drawChip(f) {
    const { main } = shapeOf(f);
    const tip = polar(OUTER + 23.5, main[0][1]);
    ctx.save();
    ctx.fillStyle = '#6c563f';
    ctx.beginPath();
    ctx.arc(tip.x + 0.5, tip.y + 0.8, 3.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d7c5a6';
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 2.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    trace(main, null, '#3b2819', 0.78, 0.95);
  }

  return {
    /** The heirloom bone-china cup and scalloped saucer (pre-baked for 60fps performance). */
    drawCup(options = {}) {
      const sprite = getCupSprite(options);
      ctx.drawImage(sprite, 0, 0, W, H);
    },

    /**
     * Every fracture in the cup. `fx.impacts` flash where the rim has just
     * given way; `fx.mends` shimmer along newly gilded seams.
     */
    drawFractures(state, fx, { clock, reduced }) {
      const critical = state.lives === 1;
      const glow = reduced ? 0.5 : 0.5 + 0.5 * Math.sin((clock * TAU) / 2.6);
      const mends = new Map((fx.mends ?? []).map((m) => [m.id, m.time / m.life]));
      for (const f of state.porcelain.fractures) {
        if (f.kind === 'seam') drawSeam(f, mends.get(f.id) ?? 0);
        else if (f.kind === 'crack') drawCrack(f, critical, glow);
        else drawChip(f);
      }
      for (const hit of fx.impacts ?? []) {
        const f = state.porcelain.fractures.find((x) => x.id === hit.id);
        if (!f) continue;
        const k = hit.time / hit.life;
        trace(shapeOf(f).main, 3.4, '#fff9ea', 0.9 * k);
        const p = polar(OUTER + 18, f.angle);
        ctx.save();
        ctx.globalAlpha = 0.65 * k;
        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + 18 * (1 - k), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    },

    /** Structural failure imminent: a warm pulsing crimson-amber rim aura (steady with reduced motion). */
    drawWarning(state, { clock, reduced }) {
      if (state.lives !== 1) return;
      const k = reduced ? 0.55 : 0.5 + 0.5 * Math.sin((clock * TAU) / 2.2);
      ctx.save();
      ctx.strokeStyle = AMBER;
      ctx.shadowColor = AMBER_GLOW;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = 0.24 + 0.36 * k;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER + 25.5, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#b93822';
      ctx.globalAlpha = 0.14 + 0.22 * k;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(CX, CY, SAUCER_R + 2, 0, TAU);
      ctx.stroke();
      ctx.restore();
    },

    /** The Golden Leaf: an embossed 24k gilded botanical leaf with a luminous halo. */
    drawGoldenLeaf(leaf, time) {
      const p = polar(leaf.radius, leaf.angle);
      const fade = clamp(Math.min((leaf.life - leaf.time) / 0.4, leaf.time / 0.8), 0, 1);
      const size = 13.5;
      ctx.save();
      ctx.globalAlpha = fade * (0.32 + 0.14 * Math.sin(time * 3.4));
      ctx.strokeStyle = '#ffe9a0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size + 8, 0, TAU);
      ctx.stroke();
      ctx.translate(p.x, p.y);
      ctx.rotate(leaf.angle + Math.PI / 2 + 0.35 * Math.sin(time * 1.6));
      ctx.globalAlpha = fade;
      const fill = ctx.createLinearGradient(-size, -size, size, size);
      fill.addColorStop(0, '#fff7cc');
      fill.addColorStop(0.45, '#f2c34a');
      fill.addColorStop(1, '#a87616');
      ctx.fillStyle = fill;
      ctx.shadowColor = '#ffd45e';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = GOLD_DARK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.bezierCurveTo(size * 0.86, -size * 0.4, size * 0.9, size * 0.65, 0, size);
      ctx.bezierCurveTo(-size * 0.8, size * 0.53, -size * 0.9, -size * 0.4, 0, -size);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      // Embossed midrib & veins.
      ctx.strokeStyle = '#7e5610';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.85);
      ctx.lineTo(0, size * 1.25);
      for (const y of [-0.35, 0.05, 0.42]) {
        ctx.moveTo(0, size * y);
        ctx.lineTo(size * 0.45, size * (y - 0.28));
        ctx.moveTo(0, size * y);
        ctx.lineTo(-size * 0.45, size * (y - 0.28));
      }
      ctx.stroke();
      ctx.restore();
    },

    /**
     * The final break: cracks race round the bone-china rim, sculpted porcelain
     * shards slide apart across the linen, and glistening tea pools between them.
     */
    drawShattered(state, age, reduced, options = {}) {
      const palette = GLAZE_THEMES[resolveTheme(options)] ?? GLAZE_THEMES.arcade;
      const t = reduced ? Infinity : age;
      const spread = clamp(t / 0.35, 0, 1);
      const apart = ease(clamp((t - 0.3) / 0.9, 0, 1));
      const spill = ease(clamp((t - 0.3) / 1.3, 0, 1));
      const bounds = shardBounds(state.porcelain);

      // Spilled tea soaking into the linen and glistening in pools beyond the rim.
      if (spill > 0) {
        bounds.forEach((b, i) => {
          const reach = (44 + 26 * ((i * 5) % 3)) * spill;
          ctx.save();
          ctx.globalAlpha = 0.58 * spill;
          ctx.fillStyle = '#5c3112';
          for (let k = 0; k <= 4; k++) {
            const f = k / 4;
            const p = polar(OUTER - 2 + reach * f, b + 0.03 * Math.sin(i + f * 3) * f);
            ctx.beginPath();
            ctx.arc(p.x, p.y, (8 + 10 * f + 4 * ((i + k) % 2)) * (0.5 + 0.5 * spill), 0, TAU);
            ctx.fill();
          }
          const pool = polar(OUTER - 2 + reach, b);
          ctx.globalAlpha = 0.42 * spill;
          ctx.fillStyle = '#c48442';
          ctx.beginPath();
          ctx.arc(pool.x - 3, pool.y - 3, 6.5 * spill, 0, TAU);
          ctx.fill();
          ctx.restore();
        });
      }

      // Parting bone-china saucer & teacup shards with bisque fracture edges.
      bounds.forEach((from, i) => {
        let to = bounds[(i + 1) % bounds.length];
        if (to <= from) to += TAU;
        const mid = (from + to) / 2;
        const push = (16 + 11 * ((i * 7) % 3)) * apart;
        const turn = (i % 2 ? 1 : -1) * 0.04 * apart;
        const centre = polar(OUTER + 24, mid);
        const gap = 0.014 * apart;
        ctx.save();
        ctx.translate(Math.cos(mid) * push, Math.sin(mid) * push);
        ctx.translate(centre.x, centre.y);
        ctx.rotate(turn);
        ctx.translate(-centre.x, -centre.y);

        // Shard drop shadow on linen.
        ctx.save();
        ctx.translate(5, 7);
        ctx.strokeStyle = palette.shadow;
        ctx.lineWidth = 48;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 24, from + gap, to - gap);
        ctx.stroke();
        ctx.restore();

        // Saucer shard ring.
        ctx.strokeStyle = palette.saucerMid;
        ctx.lineWidth = 26;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 36, from + gap, to - gap);
        ctx.stroke();
        ctx.strokeStyle = palette.gold;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 47, from + gap, to - gap);
        ctx.stroke();

        // Handle stays attached to the shard wrapping past angle 0.
        if (to >= TAU) paintHandle(ctx, palette, true);

        // Cup wall shard with glaze band & gilded stripes.
        ctx.strokeStyle = palette.porcelainMid;
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 12, from + gap, to - gap);
        ctx.stroke();
        ctx.strokeStyle = palette.band;
        ctx.lineWidth = 10.5;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 13.5, from + gap, to - gap);
        ctx.stroke();
        ctx.strokeStyle = palette.gold;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 19.2, from + gap, to - gap);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(CX, CY, OUTER + 8, from + gap, to - gap);
        ctx.stroke();

        // Crisp exposed bisque fracture lines at each shard edge.
        if (apart > 0.08) {
          ctx.strokeStyle = '#68543d';
          ctx.lineWidth = 1.6;
          for (const edge of [from + gap, to - gap]) {
            const p0 = polar(OUTER, edge);
            const p1 = polar(OUTER + 49, edge);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
        ctx.restore();
      });

      // The breaks themselves, racing round before the pieces part.
      if (apart < 1) {
        bounds.forEach((b, i) => {
          if (i / bounds.length > spread) return;
          trace([[OUTER + 50, b, 2.6], [OUTER + 24, b + 0.012, 2.3], [OUTER + 8, b - 0.01, 1.9], [RIM_IN, b + 0.006, 1.3]],
            null, '#22150d', 0.94 * (1 - apart));
        });
      }
      for (const f of state.porcelain.fractures) if (f.kind === 'seam') drawSeam(f, 0);
    },
  };
}

/** Where the broken cup parts: at every crack, then evenly between, nudged by the cracks' own seeds. */
export function shardBounds(porcelain) {
  const cracks = porcelain.fractures.filter((f) => f.kind === 'crack');
  const seed = cracks.reduce((s, f) => (Math.imul(s, 31) + f.seed) >>> 0, 0x5eed);
  const rng = createRandom(seed);
  const bounds = cracks.map((f) => ((f.angle % TAU) + TAU) % TAU);
  const want = 8;
  const base = bounds[0] ?? 0.4;
  for (let i = 1; bounds.length < want; i++) {
    const a = (((base + (i * TAU) / want + rng.range(-0.2, 0.2)) % TAU) + TAU) % TAU;
    if (bounds.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.35)) bounds.push(a);
    if (i > 40) break;
  }
  return bounds.sort((x, y) => x - y);
}
