// Responsive Immersive Tabletop presentation (DECK-R1B).
// Presentation only: the simulation, its logical 920 × 790 coordinates, input
// handling and saves never see the layout mode.
//
// - When the viewport leaves wide enough side gutters beside the 920 × 790 cup
//   and no on-screen touch buttons are shown, active play, encounters and the
//   brief leaf-settling ceremony park the existing HUD nodes into four tabletop
//   corner cards, keeping their ids so the HUD keeps writing to the same nodes.
// - Between cups and on narrower screens, the nodes return to the compact HUD
//   tray above the cup. Breakpoints are decided purely from available space.

export const MIN_CORNER_HEIGHT = 560;
export const MIN_CORNER_GUTTER = 124; // 112 px compact card + 8 px inset + 4 px clearance
export const MIN_CORNER_GUTTER_RATIO = 0.19; // scale-invariant: admits 16:10 (0.218) & 16:9 (0.307), excludes 3:2 (0.168) & 4:3 (0.084)
export const ARENA_ASPECT = 920 / 790;

const ACTIVE = new Set(['playing', 'chocolate', 'grind', 'manager', 'boss']);
const SLOTS = {
  tl: ['.resource-condition', '#resourceScore', '#hudMode', '#hudTea', '#hudOmen', '#hudAuto'],
  tr: ['.resource-progress', '#resource2', '#hudStatus', '#resourceGuidance'],
  bl: ['#resource0'],
  br: ['#resource1'],
  dock: ['#actionDock'],
};

/**
 * Whether the current presentation space leaves wide enough side gutters beside
 * the 920 × 790 arena for the four tabletop corner cards without touching the
 * cup or its corner badges. Uses both a minimum CSS gutter and a scale-invariant
 * gutter-to-height ratio so scaled 16:10/16:9 displays (e.g. 1024 × 640 at 1.25×
 * DPR) keep Immersive Tabletop while tight 3:2/4:3 displays fall back cleanly.
 * Determined from space alone, never device identity.
 */
export function cornersEligible({ width, height, onScreenControls = false }) {
  if (onScreenControls || width <= height || height < MIN_CORNER_HEIGHT) return false;
  const gutter = (width - height * ARENA_ASPECT) / 2;
  return gutter >= MIN_CORNER_GUTTER && gutter / height >= MIN_CORNER_GUTTER_RATIO;
}

/**
 * @param {object} options
 * @param {() => string} options.getPhase the phase on screen; a paused cup reports the phase it paused from
 */
export function createLayout({ doc = document, multishot = 'X', training = () => false, getPhase }) {
  const win = doc.defaultView;
  const body = doc.body;
  const corners = doc.getElementById('tabletopCorners');
  const strip = doc.getElementById('resourceStrip');
  const status = doc.getElementById('hudStatus');
  let parked = [];
  let cornersOn = false;

  body.dataset.padSugar = multishot;
  body.dataset.corners = 'off';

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

  function update() {
    // A paused cup keeps its scene so Tea Break and the pause card sit over the
    // same table; the 3.3 s leaf-settling ceremony keeps the table steady until
    // the reading card actually opens.
    const phase = getPhase();
    const settlingReading = phase === 'reading' && body.dataset.readingReady !== 'true';
    const scene = (ACTIVE.has(phase) || settlingReading) && !training() ? 'play' : 'between';
    if (body.dataset.scene !== scene) body.dataset.scene = scene;
    if (body.dataset.scenePhase !== phase) body.dataset.scenePhase = phase;
    const eligible = cornersEligible({
      width: win.innerWidth,
      height: win.innerHeight,
      onScreenControls: body.dataset.onscreenControls === 'shown',
    });
    setCorners(scene === 'play' && eligible);
    if (cornersOn) {
      // The resource strip's state attributes style its children wherever they sit.
      for (const key of ['normal', 'condition', 'alert']) {
        if (corners.dataset[key] !== strip.dataset[key]) corners.dataset[key] = strip.dataset[key] ?? '';
      }
    }
    const quiet = String(status?.textContent === 'DEFEND THE RIM');
    if (status && status.dataset.quiet !== quiet) status.dataset.quiet = quiet;
  }

  const onResize = () => update();
  win.addEventListener?.('resize', onResize);
  win.visualViewport?.addEventListener?.('resize', onResize);
  update();

  return {
    get corners() { return cornersOn; },
    update,
    dispose() {
      setCorners(false);
      win.removeEventListener?.('resize', onResize);
      win.visualViewport?.removeEventListener?.('resize', onResize);
    },
  };
}
