import { CONFIG } from '../config.js';
const { width: W, height: H, centerX: CX, centerY: CY } = CONFIG.arena;
const MONO = 'ui-monospace,monospace';
const SERIF = 'Georgia,serif';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function createShortagePainter(ctx, { text, circle }) {
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function panel(x, y, w, h, edge = '#c89b3c', fill = '#153227f0') {
    ctx.save();
    ctx.shadowColor = 'rgba(14, 18, 14, 0.32)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = fill;
    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 199, 122, 0.35)';
    ctx.lineWidth = 1;
    roundRect(x + 5, y + 5, w - 10, h - 10, 10);
    ctx.stroke();
    ctx.restore();
  }

  /** An empty tea tin, lid off, one sad leaf at the bottom. */
  function drawTin(x, y, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.06 * Math.sin(time * 2.2));
    ctx.fillStyle = '#c84a3a';
    roundRect(-34, -40, 68, 80, 8);
    ctx.fill();
    ctx.fillStyle = '#e9c46a';
    ctx.fillRect(-34, -14, 68, 22);
    text('TEA', 0, -3, 15, '#5a2a1a', 'center', MONO, 'bold ');
    ctx.fillStyle = '#2a1712';
    ctx.beginPath();
    ctx.ellipse(0, -40, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The lid, rolling away in despair.
    ctx.save();
    ctx.translate(x + 64, y + 30);
    ctx.rotate(time * 0.8);
    circle(0, 0, 16, '#e9c46a', 0, true);
    circle(0, 0, 16, '#a8862e', 2);
    ctx.restore();
  }

  function drawShortage(shortage, state, time) {
    const t = shortage.time;
    const a = clamp(t / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(12,27,24,.72)';
    ctx.fillRect(0, 0, W, H);
    panel(CX - 300, CY - 250, 600, 300, '#e88a62');
    const shake = t < 1 ? Math.sin(t * 60) * 3 * (1 - t) : 0;
    text('DISASTER!', CX + shake, CY - 212, 30, '#ff9a7a', 'center', SERIF, 'bold ');
    text('THE TEA TIN IS EMPTY!', CX, CY - 172, 26, '#f6dc9a', 'center', SERIF, 'bold ');
    text('Someone forgot to put tea on the shopping list.', CX, CY - 138, 16, '#e8dcc0', 'center', SERIF, 'italic ');
    drawTin(CX - 20, CY - 60, time);
    const price = CONFIG.shortage.teaPrice;
    text(`TEA CASH ${state.teaCash}  ·  A TIN COSTS ${price}`, CX, CY + 22, 13, '#f2c94c', 'center', MONO, 'bold ');
    ctx.restore();
    // The choice is made with the buttons beneath (or 1 / 3).
  }

  return drawShortage;
}
