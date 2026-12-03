import { CONFIG } from '../config.js';
import { toCanvasPoint, laneOf, laneAngle, LANE_STEP } from '../gameplay/arena.js';
import { PHASE } from '../core/state.js';
import { caromPairPresent, tabletop } from '../gameplay/tabletop.js';
import {
  precisionTier, tierProgress, TIER_NAMES, PRECISION_BADGE_START, PRECISION_FADE, PRECISION_PULSE,
} from '../gameplay/precision.js';

const colors = { cream: '#fff7dd', ink: '#143329', mint: '#a7f1d2', gold: '#ffdc88' };
const pointFor = (target) => toCanvasPoint(target.radius, target.angle);
const RIM = CONFIG.arena.rimRadius;
const LINK_FADE = 0.8;

function line(ctx, a, b, color, width, dash = null) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash ?? []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function brackets(ctx, point, r, color, count = 4) {
  const { x, y } = point;
  for (let i = 0; i < count; i++) {
    const start = (i + 0.09) * Math.PI * 2 / count;
    ctx.beginPath();
    ctx.arc(x, y, r, start, start + Math.PI * 1.35 / count);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

/** Two short arcs just inside the rim: the lane to steer to for the carom. */
function rimMarker(ctx, lane) {
  const angle = laneAngle(lane);
  const { centerX: cx, centerY: cy } = CONFIG.arena;
  for (const side of [-1, 1]) {
    const from = angle + side * LANE_STEP * 0.16, to = angle + side * LANE_STEP * 0.42;
    ctx.beginPath();
    ctx.arc(cx, cy, RIM - 9, Math.min(from, to), Math.max(from, to));
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = colors.mint;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
}

export function drawCarom(ctx, state, reduced) {
  const cup = tabletop(state);
  if (!cup || state.phase !== PHASE.PLAYING) return;
  const pair = cup.pair;
  if (caromPairPresent(state, pair)) {
    const a = pointFor(pair.lead), b = pointFor(pair.partner);
    const left = pair.until - cup.clock;
    const ending = left < LINK_FADE;
    ctx.save();
    // Reduced motion: no fading, the line turns dotted for its last moments instead.
    if (ending && !reduced) ctx.globalAlpha = Math.max(0.15, left / LINK_FADE);
    const dash = ending && reduced ? [2, 6] : [4, 6];
    line(ctx, a, b, colors.ink, 4, dash);
    line(ctx, a, b, colors.mint, 2, dash);
    brackets(ctx, a, 19, colors.mint);
    brackets(ctx, b, 14, colors.cream, 2);
    rimMarker(ctx, laneOf(pair.lead.angle));
    ctx.restore();
  }
  const cue = cup.callout;
  const timeLeft = cue && cue.until - cup.clock;
  if (!timeLeft || timeLeft <= 0) return;
  const a = pointFor(cue.from), b = pointFor(cue.to);
  ctx.save();
  if (!reduced) ctx.globalAlpha = Math.min(1, timeLeft * 4);
  line(ctx, a, b, colors.ink, 6);
  line(ctx, a, b, colors.mint, 3);
  brackets(ctx, b, 19, colors.mint);
  ctx.restore();
}

/** Keep the badge's text at least ~13 CSS pixels on small screens. */
function badgeScale(ctx) {
  const shown = ctx.canvas?.clientWidth;
  if (!shown) return 1;
  const display = shown / CONFIG.arena.width;
  return Math.min(1.7, Math.max(1, 13 / (21 * display)));
}

export function drawPrecisionBadge(ctx, state, reduced) {
  const cup = tabletop(state);
  if (!cup || state.phase !== PHASE.PLAYING || state.autoSteam) return;
  let streak = cup.streak, alpha = 1;
  if (streak < PRECISION_BADGE_START) {
    const fading = !reduced && cup.fade && cup.clock < cup.fade.until;
    if (!fading) return;
    streak = cup.fade.streak;
    alpha = (cup.fade.until - cup.clock) / PRECISION_FADE;
  }
  const tier = precisionTier(streak);
  const pulse = alpha === 1 && cup.clock < cup.pulseUntil;
  const accent = pulse ? colors.gold : colors.mint;
  const label = `${TIER_NAMES[tier]} · ${streak}`;
  const scale = badgeScale(ctx);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(55, 36);
  ctx.scale(scale, scale);
  ctx.font = 'bold 21px Georgia, serif';
  // The width adapts to the label so the pips never touch the text ("Cadence · 32").
  const textWidth = ctx.measureText(label).width;
  const width = Math.max(214, 13 + textWidth + 16 + 4 * 15 + 4);
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 38, 7);
  ctx.fill();
  ctx.lineWidth = pulse && !reduced ? 2 + 3 * ((cup.pulseUntil - cup.clock) / PRECISION_PULSE) : 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.fillStyle = colors.cream;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 13, 18);
  // Four tier pips, then a thin line that fills toward the next tier.
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(width - 64 + (i - 1) * 15, 19, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = i <= tier ? (pulse && i === tier ? colors.gold : colors.mint) : '#2f5246';
    ctx.fill();
  }
  const progress = tierProgress(streak, tier);
  ctx.fillStyle = '#2f5246';
  ctx.fillRect(10, 32, width - 20, 2.5);
  ctx.fillStyle = tier >= 4 ? colors.gold : colors.mint;
  ctx.fillRect(10, 32, (width - 20) * progress, 2.5);
  ctx.restore();
}
