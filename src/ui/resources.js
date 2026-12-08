// Presentation only. Quantities and mode lifetimes belong to the simulation.
import { CONFIG } from '../config.js';
import { PHASE } from '../core/state.js';
import { cupCondition } from '../gameplay/porcelain.js';
import { milkCapacity, sugarCapacity } from '../gameplay/weapons.js';
import { strainerCapacity } from '../gameplay/upgrades.js';
import { grindInProgress } from '../gameplay/grind.js';
import { managerInProgress } from '../gameplay/mycelium.js';
import { bossInProgress } from '../gameplay/bosses.js';
import { multiplier } from '../gameplay/kettle.js';
import { havocInProgress } from '../gameplay/chocolate.js';
import { inputSource } from './inputPrompts.js';

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (body) => `<svg viewBox="0 0 48 52" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** Condition-aware porcelain teacup icon: clean ivory, cracked fissures, amber warning, or Kintsugi gold. */
function cupIconFor(conditionId = 'stable', hasSeams = false) {
  const crackPath = conditionId === 'cracked'
    ? '<path d="M18 15l-3 7 4 5-2 6" stroke="#2c1910" stroke-width="1.9" stroke-linecap="round"/>'
    : conditionId === 'critical'
      ? '<path d="M16 15l-3 8 4 5-3 7M29 15l2 6-3 5 2 6" stroke="#ffae42" stroke-width="2.1" stroke-linecap="round"/>'
      : conditionId === 'shattered'
        ? '<path d="M14 15l5 16M30 15l-5 15M22 22l4 13" stroke="#ff9668" stroke-width="2" stroke-linecap="round"/>'
        : '';
  const goldPath = conditionId === 'reinforced' || hasSeams
    ? '<path d="M27 16l-2 6 3 5-2 5" stroke="#ffd86b" stroke-width="1.9" stroke-linecap="round"/>'
    : '';
  const bodyFill = conditionId === 'critical' ? '#fae3c6' : '#f7f0dc';
  const rimStroke = conditionId === 'reinforced' ? '#ffe08a' : '#c9a659';
  return svg(
    `<ellipse cx="22" cy="46.5" rx="18" ry="3.2" fill="#d9cca9" stroke="${rimStroke}" stroke-width="1.5"/>`
    + `<path d="M35 19h4.5a6.5 6.5 0 0 1 0 13H35" stroke="#efe6ce" stroke-width="2.4"/>`
    + `<path d="M8 15h28v15a14 14 0 0 1-28 0z" fill="${bodyFill}" stroke="#354e41" stroke-width="1.8"/>`
    + `<ellipse cx="22" cy="15" rx="14" ry="3.4" fill="#a86a2a" stroke="${rimStroke}" stroke-width="1.6"/>`
    + `<path d="M10 24q12 5 24 0" stroke="#53725b" stroke-width="1.5" opacity=".75"/>`
    + goldPath + crackPath,
  );
}

export const cupIcon = cupIconFor('stable', false);

const cube = (full) => svg(
  full
    ? '<path fill="#fffbee" stroke="#a68a4c" stroke-width="1.6" d="m24 5 18 10-18 10L6 15z"/>'
      + '<path fill="#efe3c2" stroke="#a68a4c" stroke-width="1.6" d="M6 15l18 10v22L6 37z"/>'
      + '<path fill="#d8c89e" stroke="#a68a4c" stroke-width="1.6" d="M42 15 24 25v22l18-10z"/>'
      + '<path d="m14 14 10 5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>'
    : '<path fill="none" stroke="#859c90" stroke-width="1.8" stroke-dasharray="3 2" d="m24 5 18 10v22L24 47 6 37V15z"/>'
      + '<path d="m6 15 18 10 18-10M24 25v22" stroke="#647c71" stroke-width="1.3"/>',
);

const mesh = svg(
  '<path d="M24 36v13" stroke="#d5e2df" stroke-width="3" stroke-linecap="round"/>'
  + '<path d="M7 18q17-12 34 0v6q-17 21-34 0z" fill="#233b32" stroke="#e4ece9" stroke-width="2"/>'
  + '<path d="m11 17 22 14M18 14l19 12M9 24l16-10M15 30l18-16M22 33l17-14" stroke="#b6ccc6" stroke-width="1.15"/>'
  + '<ellipse cx="24" cy="18" rx="17" ry="4" stroke="#e6c474" stroke-width="1.4"/>',
);

const seconds = (n) => `${Math.max(0, Math.ceil(n - 1e-6))}s`;
const stat = (label, value) => ({ label, value: String(value) });
const inventory = (kind, label, current, capacity, note = '') => ({ kind, label, current, capacity, note, value: `${current}/${capacity}` });

/** A fresh projection, never a second inventory. Existing helpers include pause. */
export function resourceView(s, text, source = 'keyboard') {
  const g = grindInProgress(s), c = havocInProgress(s), m = managerInProgress(s), b = bossInProgress(s);
  const phase = s.phase === PHASE.PAUSED ? s.pausedFrom : s.phase;
  const milkCap = milkCapacity(s);
  const milk = inventory('milk', 'Milk', s.milkLeft, milkCap, s.milkLeft > milkCap ? '+ bonus' : '');
  const cap = sugarCapacity(s);
  const sugarLabel = source === 'gamepad' ? 'Multishot' : 'Sugar';
  const sugar = inventory('sugar', sugarLabel, s.sugarLeft, cap, s.sugarLeft > cap ? '+ bonus'
    : s.modifiers.sugarRegenInterval && s.sugarLeft < cap ? `Next ${seconds(s.sugarRegenTimer)}` : '');
  const normal = !g && !m && !c && !b;
  // A boss attack the player must step away from right now (presentation emphasis only).
  let alert = false;
  let items, progress = [s.kills, s.target], progressLabel = `Cup ${s.round} · Leaves`;
  let cue = [text.hudStatus, text.hudOmen, text.hudTea, text.hudAuto].filter(Boolean).join(' · ');
  if (g) {
    items = [milk, sugar, stat('Scalds', `${g.scalds}/${CONFIG.grind.scalds}`)];
    progress = [g.health, CONFIG.grind.health]; progressLabel = 'Machine health';
    alert = g.stage === 'fight' && g.attack?.stage === 'warn';
    cue = `${text.hudStatus} · ${g.stage === 'fight' ? `${s.phase === PHASE.PAUSED ? `${seconds(g.left)} · ` : ''}${g.valve.stage === 'open' ? 'Valve open: shoot' : 'Wait for open valve'}${g.attack?.stage === 'warn' ? ' · Dodge glowing lanes' : ''}` : text.roundTitle}`;
  } else if (m) {
    items = [milk, sugar, stat('Scalds', `${m.scalds}/${CONFIG.grind.scalds}`)];
    progress = [m.health, CONFIG.manager.health]; progressLabel = 'Manager patience';
    const invited = m.meeting?.stage === 'warn' && m.meeting.lanes.length;
    alert = m.stage === 'fight' && !!invited;
    cue = `${text.hudStatus} · ${m.stage === 'fight' ? invited ? 'Leave invited lanes' : 'Pop memos · cut roots' : text.roundTitle}`;
  } else if (b) {
    items = [milk, sugar, stat('Scalds', `${b.scalds}/${CONFIG.grind.scalds}`)];
    progress = [b.health, b.maxHealth];
    progressLabel = b.id === 'kettle' ? 'Maestro’s composure' : 'Steepini’s mystique';
    if (b.stage === 'fight') {
      const pausedLeft = s.phase === PHASE.PAUSED ? `${seconds(b.left)} · ` : '';
      if (b.id === 'kettle') {
        const chain = b.ledger.chain;
        alert = b.whistle?.stage === 'count';
        cue = `${text.hudStatus} · ${pausedLeft}${b.whistle?.stage === 'count' ? 'Count-in: leave the wedge' : 'Play the glowing notes'}${chain >= 2 ? ` · run ${chain} (×${multiplier(chain)})` : ''}`;
      } else {
        const stage = b.trick.stage;
        const sawWarn = !!(b.trick.saw && b.trick.saw.at <= 0 && b.trick.saw.stage === 'warn');
        alert = sawWarn;
        cue = `${text.hudStatus} · ${pausedLeft}${stage === 'guess' ? 'Choose a cup' : stage === 'bow' ? 'He is bowing: steam him' : stage === 'shuffle' ? 'Follow Gerald' : 'Watch the cups'}${sawWarn ? ' · Sidestep the saw' : ''}`;
      }
    } else {
      cue = text.roundTitle;
    }
  } else if (c) {
    items = [stat('Perfect', c.tally.perfect), stat('Toasted', c.tally.toasted), stat('Time', seconds(c.left))];
    progress = null; cue = `${text.hudStatus} · ${text.flameHint ?? 'Space / hold cup: flames'} · Use short bursts; avoid burning`;
  } else {
    items = [milk, sugar, inventory('strainer', 'Leaf catches', s.strainerLeft, strainerCapacity(s.spoon),
      s.strainerLeft === 0 ? 'exhausted' : s.strainerLeft > strainerCapacity(s.spoon) ? '+ bonus' : '')];
    if ([PHASE.SHORTAGE, PHASE.DAY].includes(phase)) {
      items = [stat('Tea Cash', s.teaCash), stat('Status', text.roundTitle), stat('Choice', phase === PHASE.SHORTAGE ? `Tin ${CONFIG.shortage.teaPrice} · skip free` : 'See choices below')];
      progress = null; cue = text.hudStatus;
    }
  }
  return { normal, alert, title: g ? 'Espresso machine' : c ? 'Hot Chocolate Havoc' : text.roundTitle,
    condition: cupCondition(s.lives), margin: s.lives === 1 ? 'Next spill breaks' : `${s.lives} spills to break`,
    items, progress, progressLabel, cue, tea: normal ? text.teaName : '', score: normal ? `Score ${s.score}` : '' };
}

function illustration(item) {
  const { kind, current: n, capacity: cap } = item;
  if (kind === 'milk') {
    const height = 28 * Math.min(1, Math.max(0, n / cap));
    return svg(
      '<defs><clipPath id="hud-jug"><path d="M12 14h21l4 29Q24 51 9 43z"/></clipPath></defs>'
      + '<path d="M12 14 7 8h26v6l4 29Q24 51 9 43z" fill="#223b32" stroke="none"/>'
      + `<rect x="7" y="${46 - height}" width="32" height="${height}" fill="#f7f1e0" stroke="none" clip-path="url(#hud-jug)"/>`
      + (height > 2 ? `<ellipse cx="23" cy="${46 - height}" rx="12" ry="2.2" fill="#ffffff" stroke="none" clip-path="url(#hud-jug)"/>` : '')
      + '<path d="M12 14 7 8h26v6l4 29Q24 51 9 43zM36 17h5q9 12-3 18" stroke="#e4dbc4" stroke-width="1.9"/>'
      + '<path d="M12 14h21" stroke="#c9a659" stroke-width="1.5"/>',
    );
  }
  if (kind === 'sugar') return `<span class="resource-cubes" aria-hidden="true">${n > 4 ? `${cube(true)}×${n}` : Array.from({ length: Math.max(1, n) }, () => cube(n > 0)).join('')}</span>`;
  return `<span class="resource-strainer" aria-hidden="true">${mesh}<span class="catch-pips">${n > 8 ? `×${n}` : '<i></i>'.repeat(n)}</span></span>`;
}

export function createResources(doc) {
  const root = doc.getElementById('resourceStrip');
  if (!root) return { update() {}, handle() {} };
  const cache = new Map();
  const announcements = [];
  function announceNext() {
    const region = doc.getElementById('resourceAnnouncement');
    // Clear in a separate task so repeated identical messages are new live-
    // region updates. Queue same-frame events instead of collapsing them.
    region.textContent = '';
    doc.defaultView.setTimeout(() => {
      region.textContent = announcements[0];
      doc.defaultView.setTimeout(() => {
        announcements.shift();
        if (announcements.length) announceNext();
      }, 600);
    }, 100);
  }
  const write = (id, value, html = false) => {
    if (cache.get(id) === value) return;
    cache.set(id, value);
    const el = doc.getElementById(id);
    el[html ? 'innerHTML' : 'textContent'] = value;
  };
  return {
    update(s, text, source = inputSource(doc)) {
      const v = resourceView(s, text, source);
      if (root.dataset.normal !== String(v.normal)) root.dataset.normal = String(v.normal);
      if (root.dataset.condition !== v.condition.id) root.dataset.condition = v.condition.id;
      if (root.dataset.alert !== String(v.alert)) root.dataset.alert = String(v.alert);
      const hasSeams = !!s.porcelain?.fractures?.some((f) => f.kind === 'seam');
      write('resourceCupIcon', v.normal ? cupIconFor(v.condition.id, hasSeams) : '', true);
      write('resourceTitle', v.title);
      write('spillMargin', v.normal ? v.margin : 'Normal pot suspended');
      write('resourceProgressLabel', v.progress ? `${v.progressLabel} ${v.progress.map((n) => Math.round(n)).join('/')}` : '');
      const bar = doc.getElementById('resourceProgress');
      bar.hidden = !v.progress;
      if (v.progress) {
        bar.max = Math.max(1, v.progress[1]); bar.value = v.progress[0];
        bar.setAttribute('aria-label', v.progressLabel);
      }
      v.items.forEach((item, i) => {
        write(`resource${i}`, `${item.kind ? illustration(item) : ''}<span><span class="resource-label">${escape(item.label)}</span><b>${escape(item.value)}</b>${item.note ? `<small>${escape(item.note)}</small>` : ''}</span>`, true);
        const el = doc.getElementById(`resource${i}`);
        const kind = item.kind ?? 'stat';
        if (el.dataset.kind !== kind) el.dataset.kind = kind;
        const label = item.kind ? `${item.label}: ${item.current} available, ${item.capacity} normal capacity${item.note ? `, ${item.note}` : ''}` : `${item.label}: ${item.value}`;
        if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      });
      const guidance = v.normal ? '' : v.cue.replace(`${text.hudStatus} · `, '').replace(text.hudStatus, '');
      write('resourceGuidance', guidance === v.title ? '' : guidance);
      write('resourceScore', v.score);
    },
    handle(event) {
      const sugarName = inputSource(doc) === 'gamepad' ? 'Multishot' : 'Sugar';
      const feedback = {
        milk: [0, 'Milk used'],
        sugar: [1, `${sugarName} used`],
        strain: [2, 'Leaf caught'],
        supplyBought: [event.kind === 'sugar' ? 1 : 0, `${event.kind === 'sugar' ? sugarName : 'Milk'} restocked`],
      }[event.type];
      if (!feedback) return;
      const el = doc.getElementById(`resource${feedback[0]}`);
      // Browser animation owns only a brief visual cue, never resource state.
      if (!doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.getAnimations?.().forEach((animation) => animation.cancel());
        el.animate?.([{ backgroundColor: 'rgba(218, 178, 96, 0.34)' }, { backgroundColor: 'transparent' }], { duration: 260 });
      }
      announcements.push(feedback[1]);
      if (announcements.length === 1) announceNext();
    },
  };
}
