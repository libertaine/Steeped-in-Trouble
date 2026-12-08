// Boss painters in the Heirloom Parlor style: Maestro Kettleby, The Great
// Steepini, and rematch overlays for The Daily Grind and The Mycelium Manager.
// Every warning uses shape and pattern as well as colour, and with reduced
// motion animated pulses settle to steady marks.

import { CONFIG } from '../config.js';
import { PHASE } from '../core/state.js';
import { LANE_STEP, TAU, laneAngle, laneOf } from '../gameplay/arena.js';
import { BOSS_OUTRO_MIN, LADDERS, RUNG_LABELS } from '../gameplay/bosses.js';
import { GRIND_PLUS } from '../gameplay/grindPlus.js';
import { KETTLE, multiplier } from '../gameplay/kettle.js';
import { cupPosition } from '../gameplay/magician.js';

const { centerX: CX, centerY: CY, rimRadius: OUTER } = CONFIG.arena;
const G = CONFIG.grind;
const MONO = 'ui-monospace,monospace';
const SERIF = 'Georgia,serif';
const GOLD = '#ffd45e';
const DANGER = '#ff4a2a';
const COPPER = '#c8752e';
const LILAC = '#d8b8ff';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (t) => t * t * (3 - 2 * t);
const polar = (r, a) => ({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r });

const INTRO = {
  kettle: {
    says: '“The cup is now a concert hall. Silence, please.”', title: 'MAESTRO KETTLEBY', how: 'Steam each glowing note on its beat.',
    color: '#ffd9a8', glow: '#ff9a3a',
  },
  magician: {
    says: '“Nothing up my spout. Nothing in my cup. Or is there?”', title: 'THE GREAT STEEPINI', how: 'Follow Gerald, then steam his cup.',
    color: '#ecd6ff', glow: '#b48cff',
  },
};
const OUTRO = {
  kettle: {
    win: 'THE MAESTRO TAKES HIS FINAL BOW', lose: 'EXIT, STAGE LEFT', quip: '“Bravo… bravissimo…”', flee: '“I have a matinée.”',
    note: 'A kettle in tails. Who knew.',
  },
  magician: {
    win: 'THE TRICK IS ON STEEPINI', lose: 'AND NOW HE VANISHES', quip: '“For my final trick… I disappear!”',
    flee: '“You’ll never guess where I went.”', note: 'Gerald would like it known he was in on it.',
  },
};

export function createBossPainter(ctx, { circle, text, laneBeam, highQuality, prompt = (kind) => ({ skip: 'ENTER — SKIP', back: 'ENTER — BACK TO THE TEA' })[kind] }) {
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function sector(lane, r0, r1, width = 0.42) {
    const a = laneAngle(lane);
    ctx.beginPath();
    ctx.arc(CX, CY, r1, a - LANE_STEP * width, a + LANE_STEP * width);
    ctx.arc(CX, CY, r0, a + LANE_STEP * width, a - LANE_STEP * width, true);
    ctx.closePath();
  }

  function warnLanes(lanes, u, time, reduced, { r0 = 84, color = DANGER, mark = '!' } = {}) {
    const blink = reduced ? 0.85 : 0.6 + 0.4 * Math.sin(time * (9 + 22 * u));
    for (const lane of lanes) {
      ctx.save();
      sector(lane, r0, OUTER - 3);
      ctx.globalAlpha = (0.12 + 0.24 * u) * blink;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.clip();
      ctx.globalAlpha = (0.24 + 0.2 * u) * blink;
      ctx.strokeStyle = '#ffcf94';
      ctx.lineWidth = 1.6;
      const a = laneAngle(lane);
      for (let r = r0 + 12; r < OUTER; r += 18) {
        const p0 = polar(r, a - LANE_STEP * 0.42);
        const p1 = polar(r + 12, a + LANE_STEP * 0.42);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
      const p = polar(OUTER - 26, a);
      ctx.save();
      ctx.globalAlpha = 0.65 + 0.35 * blink;
      ctx.fillStyle = '#fff0d8';
      ctx.strokeStyle = '#a8220c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 9);
      ctx.lineTo(p.x + 8, p.y + 6);
      ctx.lineTo(p.x - 8, p.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      text(mark, p.x, p.y + 1, 9.5, '#a8220c', 'center', MONO, 'bold ');
      ctx.restore();
    }
  }

  function previewLanes(lanes, time, reduced, color = '#ffb36b', label = null) {
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = reduced ? 0 : -time * 16;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.7;
    for (const lane of lanes) {
      sector(lane, 96, OUTER - 6, 0.4);
      ctx.stroke();
      if (label) {
        const p = polar(OUTER - 20, laneAngle(lane));
        text(label, p.x, p.y, 11, color, 'center', MONO, 'bold ');
      }
    }
    ctx.restore();
  }

  function presence(b) {
    if (b.stage === 'intro') {
      const u = clamp((b.time - 0.7) / 1.3, 0, 1);
      const pop = u < 1 ? smoothstep(u) * (1 + 0.18 * Math.sin(u * Math.PI)) : 1;
      return { scale: 0.25 + 0.75 * pop, alpha: clamp(u * 3, 0, 1), sink: 40 * (1 - smoothstep(u)) };
    }
    if (b.stage === 'outro') {
      const u = clamp((b.time - 0.4) / 0.9, 0, 1);
      return b.result === 'victory' ? { scale: 1 - 0.3 * u, alpha: 1 - smoothstep(u), sink: 50 * smoothstep(u) }
        : { scale: 1 - 0.6 * u, alpha: 1 - u, sink: -30 * u };
    }
    return { scale: 1, alpha: 1, sink: 0 };
  }

  function readouts(b, name, color, time, extra) {
    if (b.stage !== 'fight') return;
    const appear = clamp(b.time / 0.6, 0, 1);
    const y = CY - 124;
    ctx.save();
    ctx.globalAlpha = appear;
    text(name, CX, y - 13, 10, color, 'center', MONO, 'bold ');
    ctx.fillStyle = '#1a0c06cc';
    roundRect(CX - 72, y - 5, 144, 10, 5);
    ctx.fill();
    const fill = ctx.createLinearGradient(CX - 70, 0, CX + 70, 0);
    fill.addColorStop(0, '#ff3a1a');
    fill.addColorStop(1, '#ffb34a');
    ctx.fillStyle = b.flinch > 0.15 ? '#fff4e0' : fill;
    roundRect(CX - 70, y - 3, 140 * (b.health / b.maxHealth), 6, 3);
    ctx.fill();
    ctx.strokeStyle = '#d9a464';
    ctx.lineWidth = 1;
    roundRect(CX - 72, y - 5, 144, 10, 5);
    ctx.stroke();
    ctx.restore();
    extra?.(y, appear);
    const left = b.left / G.duration;
    const hurry = b.left < 6;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = hurry ? '#ff7a4a' : '#d9a464';
    ctx.globalAlpha = appear * (hurry ? 0.55 + 0.35 * Math.sin(time * 10) : 0.5);
    ctx.beginPath();
    ctx.arc(CX, CY, OUTER + 33, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
    ctx.restore();
    const x0 = 50;
    const y0 = 714;
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.fillStyle = 'rgba(26, 13, 7, 0.88)';
    roundRect(x0 - 24, y0 - 44, 122, 68, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 164, 100, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    text('SCALDS', x0 + 36, y0 - 28, 12, '#f4d3b0', 'center', MONO, 'bold ');
    for (let i = 0; i < G.scalds; i++) {
      const hit = i < b.scalds;
      ctx.save();
      ctx.translate(x0 + i * 36, y0);
      if (hit) ctx.rotate(0.5);
      ctx.fillStyle = hit ? '#ff7a4a' : '#f4efe6';
      ctx.strokeStyle = hit ? '#8a2a10' : '#9aa7ab';
      ctx.lineWidth = 1.8;
      roundRect(-10, -9, 20, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, 0, 5, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function card(y0, h, alpha, time, edge = '#d9a464') {
    ctx.save();
    ctx.globalAlpha = alpha * 0.93;
    ctx.fillStyle = '#1c0f08';
    roundRect(CX - 222, y0, 444, h, 12);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = alpha * (0.6 + 0.25 * Math.sin(time * 3));
    ctx.stroke();
    ctx.restore();
  }

  function cards(b, time) {
    const t = b.time;
    const words = INTRO[b.id];
    if (b.stage === 'intro') {
      const say = clamp(Math.min((t - 0.15) / 0.4, (3.2 - t) / 0.4), 0, 1);
      if (say > 0) {
        card(CY - 252, 74, say, time, words.color);
        ctx.save();
        ctx.globalAlpha = say;
        text(b.debut ? 'A NEW ACT TAKES THE STAGE' : 'BY POPULAR DEMAND', CX, CY - 232, 12, words.color, 'center', MONO);
        text(words.says, CX, CY - 202, 18, '#f5dfb6', 'center', SERIF, 'italic ');
        ctx.restore();
      }
      const title = clamp((t - 2.1) / 0.25, 0, 1);
      if (title > 0) {
        ctx.save();
        ctx.globalAlpha = title;
        ctx.translate(CX, CY + 132);
        const pop = 1 + 0.4 * (1 - smoothstep(title));
        ctx.scale(pop, pop);
        if (highQuality()) {
          ctx.shadowColor = words.glow;
          ctx.shadowBlur = 22;
        }
        text(words.title, 0, 0, 34, words.color, 'center', SERIF, 'bold ');
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = clamp((t - 2.6) / 0.4, 0, 1);
        text(words.how, CX, CY + 168, 16, '#f3d6b0', 'center', SERIF, 'italic ');
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(time * 2.5);
      text(prompt('skip'), CX, CY + 200, 12, '#e8c9a0', 'center', MONO);
      ctx.restore();
      return;
    }
    if (b.stage !== 'outro') return;
    const s = b.summary;
    const a = clamp((t - 1.1) / 0.4, 0, 1);
    if (!s || a <= 0) return;
    const o = OUTRO[b.id];
    const win = s.result === 'victory';
    const y0 = CY - 104;
    const h = win ? 214 : 178;
    card(y0, h, a, time, win ? (s.perfect ? GOLD : words.color) : '#a88a72');
    ctx.save();
    ctx.globalAlpha = a;
    if (win) {
      text(o.win, CX, y0 + 20, 12, words.color, 'center', MONO);
      text(`+${s.bonus}`, CX, y0 + 54, 34, s.perfect ? GOLD : '#ffe1b8', 'center', SERIF, 'bold ');
      text(`✶ A Golden Spoon for the next cup · +${s.cash} Tea Cash`, CX, y0 + 86, 14, '#ffe9a0', 'center', MONO);
      if (s.perfect) {
        text('A FLAWLESS PERFORMANCE', CX, y0 + 112, 14, GOLD, 'center', SERIF, 'bold italic ');
        text(s.cup ? 'A cup is restored.' : `Your cups are full, so +${G.fullCupPoints} instead.`, CX, y0 + 132, 13, '#ffe9a0', 'center', MONO);
      } else {
        const tally = b.id === 'kettle' ? `${s.notes} notes · best run ${s.bestChain} · ${s.corks} corked`
          : `${s.right} right · ${s.wrong} wrong · ${s.marked} cards returned`;
        text(`${tally} · ${s.scalds} scald${s.scalds === 1 ? '' : 's'}`, CX, y0 + 116, 13, '#f3d6b0', 'center', MONO);
      }
      text(o.quip, CX, y0 + 160, 15, '#e8dcc0', 'center', SERIF, 'italic ');
    } else {
      text(o.lose, CX, y0 + 20, 12, '#d8bfa0', 'center', MONO);
      text(o.flee, CX, y0 + 62, 21, '#f5dfb6', 'center', SERIF, 'italic ');
      text(`${b.health} of ${b.maxHealth} left. ${o.note}`, CX, y0 + 104, 13, '#d8bfa0', 'center', MONO);
      text('Your cups, your spoon, and the next fortune are safe.', CX, y0 + 134, 14, '#e8dcc0', 'center', SERIF, 'italic ');
    }
    ctx.globalAlpha = a * clamp((t - BOSS_OUTRO_MIN) / 0.4, 0, 1) * (0.65 + 0.35 * Math.sin(time * 2.5));
    text(prompt('back'), CX, y0 + h - 22, 12, '#e8c9a0', 'center', MONO);
    ctx.restore();
  }

  function wrapLines(words, maxWidth, size, font, style = '') {
    ctx.save();
    ctx.font = `${style}${size}px ${font}`;
    if (ctx.measureText(words).width <= maxWidth) {
      ctx.restore();
      return [words];
    }
    const parts = words.split(' ');
    const lines = [];
    let line = '';
    for (const word of parts) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  /** Rung introduction banner below the boss title card. */
  function rungCard(state, grind, manager, boss, time) {
    let cur = null;
    let enc = null;
    if (state.phase === PHASE.BOSS && boss) {
      cur = { boss: boss.id, rung: boss.rung, debut: boss.debut };
      enc = boss;
    } else if (state.phase === PHASE.GRIND && grind) {
      cur = { boss: 'grind', rung: grind.plus?.rung ?? 1, debut: grind.milestone };
      enc = grind;
    } else if (state.phase === PHASE.MANAGER && manager) {
      cur = { boss: 'manager', rung: manager.plus?.rung ?? 1, debut: manager.milestone };
      enc = manager;
    }
    if (!cur || !enc || enc.stage !== 'intro' || enc.time < 0.4) return;
    const ladder = LADDERS[cur.boss]?.[cur.rung];
    if (!ladder) return;
    const a = clamp((enc.time - 0.4) / 0.4, 0, 1);
    const lines = wrapLines(ladder.adds, 412, 13, SERIF, 'italic ');
    const h = lines.length > 1 ? 66 : 50;
    const y0 = CY + 222;
    card(y0, h, a, time, cur.rung > 1 ? GOLD : '#d9a464');
    ctx.save();
    ctx.globalAlpha = a;
    text(`${cur.debut ? 'FIRST MEETING' : RUNG_LABELS[cur.rung].toUpperCase()} · ${ladder.name.toUpperCase()}${state.mode === 'chill' ? ' · CHILL' : ''}`,
      CX, y0 + 15, 11, cur.rung > 1 ? GOLD : '#e8c9a0', 'center', MONO, 'bold ');
    lines.forEach((line, i) => text(line, CX, y0 + 34 + i * 16, 13, '#f3d6b0', 'center', SERIF, 'italic '));
    ctx.restore();
  }

  // ── Maestro Kettleby ────────────────────────────────────────────────

  function noteHead(x, y, size, fill, stroke, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.72, 0, 0, TAU);
    if (fill) ctx.fill();
    ctx.stroke();
    ctx.rotate(0.35);
    ctx.beginPath();
    ctx.moveTo(size * 0.92, -size * 0.2);
    ctx.lineTo(size * 0.92, -size * 3);
    ctx.stroke();
    ctx.restore();
  }

  function kettleField(k, time, reduced) {
    const alpha = presence(k).alpha;
    if (k.stage !== 'fight') return;
    ctx.save();
    ctx.setLineDash([2, 7]);
    circle(CX, CY, KETTLE.noteRadius, '#f3d9a4', 1, false, 0.22 * alpha);
    ctx.restore();
    const w = k.whistle;
    if (w?.stage === 'count') {
      const into = clamp(k.pos - w.bar * 3, 0, 3);
      warnLanes(w.lanes, into / 3, time, reduced);
      const mid = w.lanes[Math.floor(w.lanes.length / 2)];
      const p = polar(OUTER - 46, laneAngle(mid));
      text(String(3 - Math.floor(into)), p.x, p.y, 20, '#fff0d8', 'center', SERIF, 'bold ');
      if (w.spout !== null) {
        const s = polar(KETTLE.spoutRadius, laneAngle(w.spout));
        if (w.open) {
          laneBeam(w.spout, 1.3 + (reduced ? 0 : 0.5 * Math.sin(time * 9)), GOLD);
          circle(s.x, s.y, 13 + (reduced ? 0 : 2 * Math.sin(time * 10)), GOLD, 2.5, false, 0.9);
          const rim = polar(OUTER - 4, laneAngle(w.spout));
          circle(rim.x, rim.y, 13, GOLD, 2, false, 0.8);
        } else {
          ctx.save();
          ctx.setLineDash([3, 3]);
          circle(s.x, s.y, 11, GOLD, 1.4, false, 0.55);
          ctx.restore();
        }
      }
    } else if (w?.stage === 'burst') {
      for (const lane of w.lanes) {
        const a = laneAngle(lane);
        const p0 = polar(KETTLE.bodyRadius, a);
        const p1 = polar(w.reach, a);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#fff4e0';
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.7 * (1 - clamp(w.time / KETTLE.burstTime, 0, 1));
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    for (const arc of k.arcs) {
      if (arc.cooling) previewLanes([arc.lane, (arc.lane + 1) % 16], time, reduced, '#c9b8a0');
      if (!arc.lanes.length) continue;
      warnLanes(arc.lanes, 1, time, reduced, { r0: 96, color: '#ff6a1a', mark: '~' });
      if (arc.next) previewLanes(arc.next.filter((l) => !arc.lanes.includes(l)), time, reduced);
    }
    for (const pair of k.warnArcs ?? []) previewLanes(pair, time, reduced);
    const upcoming = k.notes.filter((n) => n.state === 'ghost').sort((a, b) => a.beat - b.beat);
    for (const n of k.notes) {
      const p = polar(KETTLE.noteRadius, laneAngle(n.lane));
      if (n.state === 'ghost') {
        const order = upcoming.indexOf(n) + 1;
        noteHead(p.x, p.y, 7, null, '#f3d9a4', 0.5 * alpha);
        text(String(order), p.x + 12, p.y + 10, 10, '#f3d9a4', 'center', MONO, 'bold ');
      } else if (n.state === 'lit') {
        const toBeat = n.beat - k.pos;
        if (highQuality()) {
          ctx.save();
          ctx.shadowColor = GOLD;
          ctx.shadowBlur = 14;
          noteHead(p.x, p.y, 9, GOLD, '#7a4a10', alpha);
          ctx.restore();
        } else {
          noteHead(p.x, p.y, 9, GOLD, '#7a4a10', alpha);
        }
        laneBeam(n.lane, 0.8, GOLD);
        if (toBeat > 0) circle(p.x, p.y, 12 + 30 * clamp(toBeat, 0, 1), GOLD, 1.6, false, 0.75 * alpha);
      } else if (n.state === 'played') {
        const age = clamp(k.pos - n.beat, 0, 2) / 2;
        noteHead(p.x, p.y - 10 * age, 8, '#fff1c4', '#c8915a', (1 - age) * 0.7);
      } else {
        const age = clamp(k.pos - n.beat, 0, 2) / 2;
        noteHead(p.x, p.y + 6 * age, 7, null, '#8a7a6a', (1 - age) * 0.45);
      }
    }
  }

  function kettleBody(k, time, reduced) {
    const pr = presence(k);
    if (pr.alpha <= 0) return;
    const L = Math.max(0, k.pos);
    const beatPhase = L - Math.floor(L);
    const at = ((Math.floor(L) % 3) + 3) % 3;
    const sway = reduced ? 0 : Math.sin(beatPhase * Math.PI) * 0.06;
    const f = 1 - k.health / k.maxHealth;
    ctx.save();
    ctx.translate(CX, CY - 6 + pr.sink);
    ctx.scale(pr.scale, pr.scale);
    ctx.globalAlpha = pr.alpha;
    ctx.rotate(sway * (at === 0 ? 1 : -0.5));
    ctx.fillStyle = '#1a1214';
    ctx.beginPath();
    ctx.moveTo(-34, 30);
    ctx.lineTo(-52, 74);
    ctx.lineTo(-18, 50);
    ctx.lineTo(0, 66);
    ctx.lineTo(18, 50);
    ctx.lineTo(52, 74);
    ctx.lineTo(34, 30);
    ctx.closePath();
    ctx.fill();
    const body = ctx.createRadialGradient(-16, -18, 8, 0, 0, 62);
    body.addColorStop(0, '#ffd2a0');
    body.addColorStop(0.45, k.flinch > 0.15 ? '#fff4e0' : COPPER);
    body.addColorStop(1, '#6a3410');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#4a2408';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 6, 54, 46, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    const spoutAngle = k.whistle?.spout != null ? laneAngle(k.whistle.spout) : 0.2;
    ctx.save();
    ctx.rotate(spoutAngle);
    ctx.fillStyle = COPPER;
    ctx.beginPath();
    ctx.moveTo(38, -10);
    ctx.lineTo(70, -6);
    ctx.lineTo(70, 6);
    ctx.lineTo(38, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (k.whistle?.corked) circle(74, 0, 7, '#b0803a', 0, true, 1);
    ctx.restore();
    const rattle = reduced ? 0 : Math.sin(time * 40) * 2 * f;
    ctx.fillStyle = '#e0a060';
    ctx.beginPath();
    ctx.ellipse(0, -38 + rattle, 30, 9, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    circle(0, -48 + rattle, 6, '#2a1a10', 0, true, 1);
    ctx.fillStyle = '#9a1a2a';
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(-14, 14);
    ctx.lineTo(-14, 30);
    ctx.closePath();
    ctx.moveTo(0, 22);
    ctx.lineTo(14, 14);
    ctx.lineTo(14, 30);
    ctx.closePath();
    ctx.fill();
    const squint = k.flinch > 0.15;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff8ee';
      ctx.beginPath();
      ctx.ellipse(side * 15, -8, 7, squint ? 2 : 6, 0, 0, TAU);
      ctx.fill();
      if (!squint) circle(side * 15 + 1.5, -7, 2.6, '#1a1010', 0, true, 1);
      ctx.strokeStyle = '#2a1a10';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(side * 8, -17 - 3 * f);
      ctx.lineTo(side * 22, -15 + 2 * f);
      ctx.stroke();
    }
    ctx.fillStyle = '#3a2418';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-14, 0, -26, 8);
    ctx.quadraticCurveTo(-14, 6, 0, 8);
    ctx.quadraticCurveTo(14, 6, 26, 8);
    ctx.quadraticCurveTo(14, 0, 0, 2);
    ctx.fill();
    const swing = reduced ? 0 : (at === 0 ? 1 - beatPhase : at === 1 ? beatPhase : 1 - beatPhase * 0.5) * 0.9;
    ctx.save();
    ctx.translate(-46, 0);
    ctx.rotate(-1.1 + swing);
    ctx.strokeStyle = '#f8f0e0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -46);
    ctx.stroke();
    circle(0, 0, 4, '#1a1214', 0, true, 1);
    ctx.restore();
    ctx.restore();
    if (k.stage === 'fight' && f > 0.4 && !reduced) {
      const u = (time * 1.4) % 1;
      circle(CX + Math.sin(u * 7) * 6, CY - 60 - u * 30, 4 + u * 6, '#f4ece0', 0, true, 0.35 * (1 - u));
    }
  }

  function kettleExtra(k) {
    return (y, appear) => {
      const at = ((Math.floor(Math.max(0, k.pos)) % 3) + 3) % 3;
      const bar = k.bars.find((b) => b.index === Math.floor(Math.max(0, k.pos) / 3));
      const count = bar?.kind === 'countIn';
      ctx.save();
      ctx.globalAlpha = appear;
      for (let i = 0; i < 3; i++) circle(CX - 12 + i * 12, y + 14, i === at ? 4 : 2.5, count ? '#ff7a4a' : i === at ? GOLD : '#a88a62', 0, true, 1);
      const chain = k.ledger.chain;
      if (chain >= 1) {
        const m = multiplier(chain);
        text(`RUN ${chain}${m > 1 ? ` · ×${m}` : ''}`, CX + 104, y, 11, m > 2 ? GOLD : m > 1 ? '#ffe1a0' : '#e8c9a0', 'left', MONO, 'bold ');
      }
      ctx.restore();
    };
  }

  // ── The Great Steepini ──────────────────────────────────────────────

  function teacup(x, y, angle, lift, alpha, highlight) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.translate(0, -lift * 18);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#f6efe2';
    ctx.strokeStyle = highlight ? GOLD : '#6a5a7a';
    ctx.lineWidth = highlight ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, 10);
    ctx.quadraticCurveTo(-16, -8, -8, -12);
    ctx.lineTo(8, -12);
    ctx.quadraticCurveTo(16, -8, 15, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b48cff';
    ctx.fillRect(-14, 2, 28, 3);
    ctx.beginPath();
    ctx.arc(17, -1, 5, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.restore();
  }

  function gerald(x, y, alpha, time, reduced, waving = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#c03040';
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(-10, 9 + (reduced ? 0 : Math.sin(time * 6)));
    ctx.lineTo(10, 9);
    ctx.lineTo(6, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#a89aa8';
    ctx.lineWidth = 1;
    ctx.fillRect(-6, -7, 12, 12);
    ctx.strokeRect(-6, -7, 12, 12);
    circle(-2.5, -2, 1.3, '#1a1010', 0, true, 1);
    circle(2.5, -2, 1.3, '#1a1010', 0, true, 1);
    if (waving) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6, -2);
      ctx.lineTo(11, -8 + (reduced ? 0 : 3 * Math.sin(time * 12)));
      ctx.stroke();
    }
    ctx.restore();
  }

  function magicianField(m, time, reduced) {
    if (m.stage !== 'fight') return;
    const t = m.trick;
    const saw = t.saw;
    if (saw && saw.at <= 0) {
      const [a, b] = saw.lanes.map((l) => polar(OUTER - 4, laneAngle(l)));
      ctx.save();
      if (saw.stage === 'warn') {
        warnLanes(saw.lanes, clamp(saw.time / saw.length, 0, 1), time, reduced, { r0: 100, mark: '✂' });
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = reduced ? 0 : -time * 30;
        ctx.strokeStyle = '#ffcf94';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else {
        const u = clamp(saw.time / saw.length, 0, 1);
        const p = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
        warnLanes(saw.lanes, 1, time, reduced, { r0: 100, mark: '✂' });
        ctx.translate(p.x, p.y);
        ctx.rotate(reduced ? 0 : time * 20);
        ctx.fillStyle = '#dfe6ea';
        ctx.strokeStyle = '#5a6a72';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const r = i % 2 ? 18 : 24;
          const ang = (i / 16) * TAU;
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (t.stage === 'guess') for (const cup of m.cups) laneBeam(m.slots[cup.slot], 0.7, LILAC);
    const waiting = m.projectiles.filter((p) => p.kind === 'dove' && p.wait > 0);
    if (waiting.length) previewLanes(waiting.map((p) => laneOf(p.angle)), time, reduced, '#ffffff');
  }

  function projectile(p, time, reduced) {
    const at = polar(p.radius, p.angle);
    ctx.save();
    ctx.translate(at.x, at.y);
    if (p.kind === 'dove') {
      const flap = reduced ? 0.5 : (Math.sin(time * 18 + p.id) + 1) / 2;
      ctx.rotate(p.angle + Math.PI / 2);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#8a8aa0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4, 7, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(side * 9, -6 - 6 * flap, side * 14, 2 - 8 * flap);
        ctx.quadraticCurveTo(side * 8, 2, 0, 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.rotate(reduced ? p.angle : (p.spin ?? 0));
      const gold = p.kind === 'marked' || p.kind === 'return';
      ctx.fillStyle = gold ? '#ffe07a' : '#ffffff';
      ctx.strokeStyle = gold ? '#8a5a10' : '#6a5a7a';
      ctx.lineWidth = 1.4;
      roundRect(-6, -9, 12, 18, 2);
      ctx.fill();
      ctx.stroke();
      if (gold) {
        ctx.fillStyle = '#c03040';
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(4, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        text('♠', 0, 1, 9, '#2a1a2a', 'center', SERIF);
      }
    }
    ctx.restore();
  }

  function magicianBody(m, state, time, reduced) {
    const pr = presence(m);
    const t = m.trick;
    if (m.stage === 'fight' || m.stage === 'intro') {
      for (const [i, cup] of m.cups.entries()) {
        const at = cupPosition(m, i);
        const p = polar(at.radius, at.angle);
        const isGerald = i === m.gerald;
        const shown = cup.lift > 0.05 && isGerald;
        if (shown || (isGerald && m.peek > 0)) {
          const g = polar(at.radius, at.angle);
          gerald(g.x, g.y, shown ? 1 : 0.55, time, reduced, t.stage === 'show' || t.right === 'paid');
        }
        const highlight = t.stage === 'guess' && Math.abs(((at.angle - state.angle) % TAU + TAU + Math.PI) % TAU - Math.PI) < LANE_STEP * 0.5;
        teacup(p.x, p.y, at.angle, cup.lift, pr.alpha, highlight);
      }
    }
    for (const p of m.projectiles) projectile(p, time, reduced);
    if (pr.alpha <= 0) return;
    const bowing = t.stage === 'bow';
    const f = 1 - m.health / m.maxHealth;
    ctx.save();
    ctx.translate(CX, CY - 4 + pr.sink);
    ctx.scale(pr.scale, pr.scale);
    ctx.globalAlpha = pr.alpha;
    if (bowing) {
      ctx.rotate(reduced ? 0.35 : 0.35 + 0.05 * Math.sin(time * 6));
      circle(0, 4, 62, GOLD, 3, false, reduced ? 0.8 : 0.5 + 0.3 * Math.sin(time * 9));
    }
    const body = ctx.createRadialGradient(-14, -12, 6, 0, 4, 56);
    body.addColorStop(0, '#6a5aa8');
    body.addColorStop(0.5, m.flinch > 0.15 ? '#fff4ff' : '#2a2058');
    body.addColorStop(1, '#120c2a');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#b8a8e8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 8, 46, 40, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (const [sx, sy] of [[-24, 18], [20, 28], [28, -2], [-8, 34]]) text('✦', sx, sy, 8, '#e8e0ff', 'center', SERIF);
    ctx.fillStyle = '#2a2058';
    ctx.beginPath();
    ctx.moveTo(40, 4);
    ctx.quadraticCurveTo(62, -2, 66, -18);
    ctx.lineTo(58, -18);
    ctx.quadraticCurveTo(54, -6, 40, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-46, 8, 14, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(bowing ? -26 : 0, bowing ? -40 : -30);
    ctx.rotate(bowing ? -0.6 : 0);
    ctx.fillStyle = '#0c0a14';
    ctx.fillRect(-26, -2, 52, 6);
    ctx.fillRect(-17, -34, 34, 33);
    ctx.fillStyle = '#9a1a3a';
    ctx.fillRect(-17, -9, 34, 5);
    ctx.restore();
    const smug = t.stage === 'shuffle' || t.stage === 'guess';
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff8ee';
      ctx.beginPath();
      ctx.ellipse(side * 13, -2, 6, smug ? 3 : 5.5, 0, 0, TAU);
      ctx.fill();
      circle(side * 13 + (smug ? side * 1.5 : 0), -1.5, 2.2, '#1a1010', 0, true, 1);
    }
    ctx.strokeStyle = '#e8e0ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(-12, 6, -22, 12);
    ctx.quadraticCurveTo(-26, 6, -20, 4);
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(12, 6, 22, 12);
    ctx.quadraticCurveTo(26, 6, 20, 4);
    ctx.stroke();
    ctx.save();
    ctx.translate(34, 22);
    ctx.rotate(reduced ? -0.6 : t.stage === 'shuffle' ? time * 6 : -0.6 + 0.2 * Math.sin(time * 3));
    ctx.strokeStyle = '#0c0a14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -28);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -28);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    if (m.stage === 'fight' && f > 0.5 && !reduced) {
      const u = (time * 0.9) % 1;
      text('✦', CX - 40 + u * 80, CY - 60 - u * 20, 9, '#e8e0ff', 'center', SERIF);
    }
  }

  function magicianExtra(m) {
    return (y, appear) => {
      const t = m.trick;
      const label = {
        show: 'WATCH GERALD', shuffle: m.slow > 0 ? 'SHUFFLING (SLOWLY)' : 'SHUFFLING', settle: 'SHUFFLING',
        guess: `CHOOSE! ${Math.ceil(t.length - t.time)}`, reveal: t.right === 'paid' ? 'TA-DA!' : 'EMPTY!',
        bow: 'HE BOWS: STEAM HIM', between: '',
      }[t.stage] ?? '';
      ctx.save();
      ctx.globalAlpha = appear;
      text(label, CX, y + 16, 11, t.stage === 'guess' || t.stage === 'bow' ? GOLD : '#e8d8ff', 'center', MONO, 'bold ');
      ctx.restore();
    };
  }

  // ── The Daily Grind, rematches ──────────────────────────────────────

  function beanMark(b, gold) {
    const p = polar(b.radius, b.angle);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (gold) {
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -9, 18, 18);
    } else {
      ctx.strokeStyle = '#c8915a';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function grindPlusField(g, time, reduced) {
    const p = g.plus;
    if (!p?.ready || g.stage !== 'fight') return;
    for (const b of g.beans) {
      if (b.gold) beanMark(b, true);
      else if (b.ricochet) beanMark(b, false);
      if (b.landing !== undefined && b.backwash > 0) previewLanes([b.landing], time, reduced, '#c8915a');
    }
    for (const r of p.returns) {
      const at = polar(r.radius, r.angle);
      circle(at.x, at.y, 6, GOLD, 0, true, 0.95);
      const tail = polar(r.radius + 22, r.angle);
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(at.x, at.y);
      ctx.lineTo(tail.x, tail.y);
      ctx.stroke();
      ctx.restore();
    }
    if (p.spit) {
      if (p.spit.stage === 'warn') warnLanes([p.spit.lane], clamp(p.spit.time / p.spit.length, 0, 1), time, reduced, { color: COPPER, mark: '!' });
      else laneBeam(p.spit.lane, 5, '#7a3e14');
    }
    if (p.decoy && g.valve.stage === 'open') {
      laneBeam(p.decoy.lane, 1.4 + (reduced ? 0 : 0.6 * Math.sin(time * 8)), '#ffcf6a');
      const rim = polar(OUTER - 4, laneAngle(p.decoy.lane));
      circle(rim.x, rim.y, 13 + (reduced ? 0 : 2 * Math.sin(time * 8)), '#ffcf6a', 2, false, 0.7);
    }
  }

  function grindPlusBody(g, time, reduced) {
    const p = g.plus;
    if (!p?.ready) return;
    if (p.shield.left > 0 && g.stage === 'fight') {
      const wobble = reduced ? 0 : Math.sin(time * 5) * 2;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#e8c49a';
      ctx.beginPath();
      ctx.arc(CX, CY, G.bodyRadius + 8 + wobble, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#fff1d8';
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU + (reduced ? 0 : time * 0.6);
        const b = polar(G.bodyRadius + 2, a);
        circle(b.x, b.y, 4 + (k % 3), '#fff8ee', 0, true, 0.7);
      }
      text(`CREMA ${Math.ceil(p.shield.left)}s`, CX, CY + 2, 13, '#5a3418', 'center', MONO, 'bold ');
      ctx.restore();
    }
    if (g.plus.twists?.includes('backPressure') && g.stage === 'fight') {
      const x = CX - 74;
      const y = CY - 52;
      const u = p.spit ? 1 : clamp(p.pressure / GRIND_PLUS.pressureFull, 0, 1);
      const hot = u >= 0.8;
      ctx.save();
      circle(x, y, 15, '#f4ead6', 0, true, 0.96);
      circle(x, y, 15, '#7a5a2e', 2, false, 1);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#d24a24';
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, 11, Math.PI * 1.6, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const a = Math.PI * (0.8 + 1.2 * u);
      const shake = hot && !reduced ? Math.sin(time * 40) * 0.08 : 0;
      ctx.strokeStyle = hot ? '#b8321a' : '#3a2410';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a + shake) * 11, y + Math.sin(a + shake) * 11);
      ctx.stroke();
      text('PSI', x, y + 25, 9, hot ? '#ffb08a' : '#e3c68a', 'center', MONO, 'bold ');
      ctx.restore();
    }
    if (p.decoy && g.valve.stage === 'open' && g.stage === 'fight') {
      const a = laneAngle(p.decoy.lane);
      const at = polar(G.bodyRadius, a);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(a);
      ctx.fillStyle = '#ffb34a';
      ctx.strokeStyle = '#3a2410';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb34a';
      ctx.fillRect(-1.5, 8, 3, 7);
      ctx.restore();
    }
  }

  // ── The Mycelium Manager, rematches ─────────────────────────────────

  function managerPlusField(m, time, reduced) {
    const p = m.plus;
    if (!p?.ready || m.stage !== 'fight') return;
    for (const d of p.chart.departments) {
      const a0 = laneAngle(d.lanes[0]) - LANE_STEP * 0.4;
      const a1 = laneAngle(d.lanes.at(-1)) + LANE_STEP * 0.4;
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CX, CY, CONFIG.manager.bodyRadius + 10, a0, a1 < a0 ? a1 + TAU : a1);
      ctx.stroke();
      ctx.restore();
      const root = m.roots.find((r) => r.lane === d.manager);
      if (!root) continue;
      const at = polar(root.tip - 10, laneAngle(root.lane));
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(laneAngle(root.lane) + Math.PI / 2);
      ctx.fillStyle = GOLD;
      ctx.strokeStyle = '#7a4a10';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (p.circularFlash) {
      const alpha = Math.min(1, p.circularFlash.time / 0.45) * 0.42;
      for (const lane of p.circularFlash.lanes) {
        ctx.save();
        sector(lane, CONFIG.manager.bodyRadius + 12, OUTER - 6, 0.28);
        ctx.fillStyle = LILAC;
        ctx.globalAlpha = alpha;
        ctx.fill();
        ctx.restore();
        const at = polar(CONFIG.manager.bodyRadius + 46, laneAngle(lane));
        text('CC', at.x, at.y, 10, '#fff7d6', 'center', SERIF, 'bold ');
      }
    }
    if (p.agenda) {
      previewLanes(p.agenda.lanes, time, reduced, LILAC, '2');
      for (const lane of p.agenda.pocket) {
        const at = polar(OUTER - 20, laneAngle(lane));
        ctx.save();
        ctx.fillStyle = 'rgba(20, 62, 44, 0.8)';
        ctx.strokeStyle = '#9be8c0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(at.x, at.y, 9, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        text('✓', at.x, at.y + 4, 12, '#9be8c0', 'center', SERIF, 'bold ');
      }
    }
    for (const o of p.offices) {
      const a = laneAngle(o.lane);
      const activeWarn = m.meeting?.stage === 'warn' && m.meeting.lanes.includes(o.lane);
      ctx.save();
      sector(o.lane, o.radius - 14, OUTER - 4, 0.32);
      ctx.fillStyle = activeWarn ? '#ffcf6e' : '#ffe066';
      ctx.globalAlpha = activeWarn ? 0.34 : 0.2;
      ctx.fill();
      ctx.restore();
      const at = polar(o.radius, a);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = '#f6f0de';
      ctx.strokeStyle = '#7a6a3a';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-8, -6, 16, 12);
      ctx.strokeRect(-8, -6, 16, 12);
      ctx.fillStyle = '#7a6a3a';
      ctx.fillRect(-2, -1, 4, 7);
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.lineTo(0, -12);
      ctx.lineTo(10, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function envelope(x, y, angle, gold) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = gold ? GOLD : '#a89a7a';
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -7, 20, 14);
    ctx.strokeRect(-10, -7, 20, 14);
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(0, 1);
    ctx.lineTo(10, -7);
    ctx.stroke();
    ctx.restore();
  }

  function managerPlusBody(m) {
    const p = m.plus;
    if (!p?.ready || m.stage !== 'fight') return;
    if (p.envelope) {
      const at = polar(p.envelope.radius, p.envelope.angle);
      envelope(at.x, at.y, p.envelope.angle, true);
    }
    for (const r of p.returning) {
      const at = polar(r.radius, r.angle);
      envelope(at.x, at.y, r.angle + Math.PI, true);
    }
  }

  return {
    drawField(state, grind, manager, boss, time, reduced) {
      if (boss?.id === 'kettle') kettleField(boss, time, reduced);
      if (boss?.id === 'magician') magicianField(boss, time, reduced);
      if (grind) grindPlusField(grind, time, reduced);
      if (manager) managerPlusField(manager, time, reduced);
    },
    drawBody(state, grind, manager, boss, time, reduced) {
      if (boss?.id === 'kettle') kettleBody(boss, time, reduced);
      if (boss?.id === 'magician') magicianBody(boss, state, time, reduced);
      if (grind) grindPlusBody(grind, time, reduced);
      if (manager) managerPlusBody(manager);
    },
    drawOverlay(state, grind, manager, boss, time) {
      if (state.phase === PHASE.BOSS && boss) {
        if (boss.id === 'kettle') readouts(boss, 'MAESTRO KETTLEBY', '#ffd9a8', time, kettleExtra(boss));
        else readouts(boss, 'THE GREAT STEEPINI', '#ecd6ff', time, magicianExtra(boss));
        cards(boss, time);
      }
      rungCard(state, grind, manager, boss, time);
    },
  };
}
