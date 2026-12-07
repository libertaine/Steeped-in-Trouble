// DECK-R1A presentation treatments: A (current), B (expanded cup) and C
// (immersive tabletop). Presentation only: the simulation, its logical
// 920 × 790 coordinates, input handling and saves never see the treatment.
//
// - body[data-layout] selects the stylesheet rules (styles/deck-r1a.css).
// - C moves the existing HUD nodes into four tabletop corner cards while an
//   active cup or encounter is on screen, and puts them back between cups.
//   The nodes keep their ids, so the HUD keeps writing to the same elements.
// - Comparison controls (title button, Tea Break select) appear only in the
//   evaluation build: ?compare or ?layout=a|b|c. The choice is remembered.

const KEY = 'steeped-in-trouble:r1a-layout';
export const LAYOUTS = Object.freeze({ a: 'A · Current', b: 'B · Expanded cup', c: 'C · Immersive tabletop' });
const ORDER = Object.keys(LAYOUTS);
const ACTIVE = new Set(['playing', 'chocolate', 'grind', 'manager', 'boss']);
// Landscape at 3:2 or wider leaves room for the cards beside or over the empty
// canvas corners. Narrower (4:3, 5:4) the top-left card would sit over the
// Precision badge, so those screens keep B's compact tray.
const CORNER_QUERY = '(orientation: landscape) and (min-height: 560px) and (min-aspect-ratio: 3/2)';
const SLOTS = {
  tl: ['.resource-condition', '#resourceScore', '#hudMode', '#hudTea', '#hudOmen', '#hudAuto'],
  tr: ['.resource-progress', '#resource2', '#hudStatus', '#resourceGuidance'],
  bl: ['#resource0'],
  br: ['#resource1'],
  dock: ['#actionDock'],
};

const valid = (value) => (Object.hasOwn(LAYOUTS, value) ? value : null);

/** The treatment for this visit: ?layout, else the remembered comparison choice, else A. */
export function initialLayout({ params, storage }) {
  const fromUrl = valid(params.get('layout'));
  if (fromUrl) return fromUrl;
  if (!params.has('compare')) return 'a';
  try {
    return valid(storage?.getItem(KEY)) ?? 'a';
  } catch {
    return 'a';
  }
}

/**
 * @param {object} options
 * @param {() => string} options.getPhase the phase on screen; a paused cup reports the phase it paused from
 */
export function createLayout({ doc = document, params, storage, multishot = 'X', training = () => false, getPhase }) {
  const win = doc.defaultView;
  const body = doc.body;
  const compare = params.has('compare') || params.has('layout');
  const select = doc.getElementById('layoutSelect');
  const titleButton = doc.getElementById('titleLayoutBtn');
  const corners = doc.getElementById('r1aCorners');
  const strip = doc.getElementById('resourceStrip');
  const status = doc.getElementById('hudStatus');
  const cornerMedia = win.matchMedia?.(CORNER_QUERY);
  let layout = initialLayout({ params, storage });
  let parked = [];
  let cornersOn = false;

  body.dataset.padSugar = multishot;
  if (select) {
    select.closest('.control-visibility').hidden = !compare;
    select.value = layout;
  }
  if (titleButton) titleButton.hidden = !compare;

  function label() {
    if (titleButton) titleButton.textContent = `Layout: ${LAYOUTS[layout]}`;
    if (select && select.value !== layout) select.value = layout;
  }

  function park() {
    for (const [slot, selectors] of Object.entries(SLOTS)) {
      const target = corners.querySelector(`[data-slot="${slot}"]`);
      for (const selector of selectors) {
        const node = doc.querySelector(selector);
        if (!node) continue;
        parked.push({ node, parent: node.parentNode, next: node.nextSibling });
        target.append(node);
      }
    }
  }

  function unpark() {
    for (const { node, parent, next } of parked.reverse()) {
      if (next && next.parentNode === parent) parent.insertBefore(node, next);
      else parent.append(node);
    }
    parked = [];
  }

  function setCorners(on) {
    if (on === cornersOn || !corners) return;
    cornersOn = on;
    if (on) park();
    else unpark();
    corners.hidden = !on;
    body.dataset.corners = on ? 'on' : 'off';
  }

  function apply(next, { save = false } = {}) {
    layout = valid(next) ?? 'a';
    body.dataset.layout = layout;
    label();
    if (save && compare) {
      try {
        storage?.setItem(KEY, layout);
      } catch {
        // The choice still applies to this visit.
      }
    }
    update();
  }

  function update() {
    // A paused cup keeps its scene: the Tea Break and pause card sit over the same table.
    const scene = ACTIVE.has(getPhase()) && !training() ? 'play' : 'between';
    if (body.dataset.scene !== scene) body.dataset.scene = scene;
    setCorners(layout === 'c' && scene === 'play' && body.dataset.onscreenControls !== 'shown'
      && !!cornerMedia?.matches);
    if (cornersOn) {
      // The resource strip's state attributes style its children wherever they sit.
      for (const key of ['normal', 'condition', 'alert']) {
        if (corners.dataset[key] !== strip.dataset[key]) corners.dataset[key] = strip.dataset[key] ?? '';
      }
    }
    const quiet = String(status?.textContent === 'DEFEND THE RIM');
    if (status && status.dataset.quiet !== quiet) status.dataset.quiet = quiet;
  }

  const change = () => apply(select.value, { save: true });
  const cycle = () => apply(ORDER[(ORDER.indexOf(layout) + 1) % ORDER.length], { save: true });
  select?.addEventListener('change', change);
  titleButton?.addEventListener('click', cycle);
  const media = () => update();
  cornerMedia?.addEventListener?.('change', media);
  apply(layout);

  return {
    get layout() { return layout; },
    get corners() { return cornersOn; },
    set: (next) => apply(next, { save: true }),
    update,
    dispose() {
      setCorners(false);
      select?.removeEventListener('change', change);
      titleButton?.removeEventListener('click', cycle);
      cornerMedia?.removeEventListener?.('change', media);
    },
  };
}
