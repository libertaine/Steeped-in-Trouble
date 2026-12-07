const FOCUSABLE = 'button, summary, select, .reading-copy[tabindex]';
const MENU_SURFACES = {
  title: ['#arcadeSplash', FOCUSABLE, '#titleContinueBtn'],
  guide: ['#instructionOverlay', FOCUSABLE, '#overlayPrimaryBtn'],
  tea: ['#teaBreak', FOCUSABLE, '#closeBreak'],
  pot: ['#potConfirmation', FOCUSABLE, '#cancelPotBtn'],
  ready: ['body', '#mainBtn, #potActions button, #menuBtn, #headerSoundBtn', '#mainBtn'],
  gameover: ['body', '#mainBtn, #potActions button, #menuBtn, #headerSoundBtn', '#mainBtn'],
  paused: ['body', '#mainBtn, #menuBtn, #headerSoundBtn', '#mainBtn'],
  'reading-wait': ['body', '#menuBtn', '#menuBtn'],
  reading: ['body', '#upgradeOffer button, #restockOffer button, .reading-copy, #mainBtn, #menuBtn', '#upgradeOffer button, #mainBtn'],
  day: ['#phaseChoices', '#dayOffer button', '#dayOffer button'],
  shortage: ['#phaseChoices', '#errandOffer button', '#errandOffer button'],
  training: ['#trainingPanel', FOCUSABLE, '#trainingStart, #trainingRetry'],
  adventure: ['body', '#mainBtn, #menuBtn', '#mainBtn'],
};

function usable(el) {
  if (!el || el.matches(':disabled') || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const closed = el.closest('details:not([open])');
  if (closed && closed.querySelector(':scope > summary') !== el) return false;
  return el.getClientRects().length > 0 && el.checkVisibility?.({ visibilityProperty: true }) !== false;
}

export function createControllerMenu({ doc, game, title, overlay, presentation, potUI, trainingUI, training }) {
  const el = (id) => doc.getElementById(id);
  const trainingFocus = () => el('trainingPanel').contains(doc.activeElement);
  const focusCup = () => el('game').focus({ preventScroll: true });
  const click = (node) => { if (usable(node)) { node.click(); return true; } return false; };
  let lastSurface;

  function surface() {
    if (potUI.blocked) return 'pot';
    if (overlay.blocked) return 'guide';
    if (presentation.blocked) return 'tea';
    if (title.blocked) return 'title';
    if (training() && (trainingFocus() || training().training.view.complete)) return 'training';
    if (game.touchGestures()) return null;
    if (game.state.phase === 'reading' && doc.body.dataset.readingReady !== 'true') return 'reading-wait';
    return Object.hasOwn(MENU_SURFACES, game.state.phase) ? game.state.phase : 'adventure';
  }

  function list(key) {
    if (!key) return [];
    const [root, selector] = MENU_SURFACES[key];
    // Closed details and disabled choices are filtered before both navigation and activation.
    return [...doc.querySelector(root).querySelectorAll(selector)].filter(usable);
  }

  function focus(node) {
    if (!node) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }

  function refresh() {
    const key = surface();
    const changed = key !== lastSurface;
    const focusRestart = changed && key === 'gameover' && lastSurface !== 'tea' && lastSurface !== 'pot';
    lastSurface = key;
    if (!key) return;
    const [root, selector, preferred] = MENU_SURFACES[key];
    const active = doc.activeElement;
    if (!focusRestart && active?.closest(root) && active.matches(selector) && usable(active)
      && !(changed && key === 'reading' && active.id === 'menuBtn')) {
      if (changed) focus(active);
      return;
    }
    const buttons = list(key);
    focus(buttons.find((node) => node.matches(preferred)) ?? buttons[0]);
  }

  function cycleSelect(node, direction) {
    const options = [...node.options].filter((option) => !option.disabled && !option.hidden);
    const index = options.findIndex((option) => option.selected);
    if (!options.length) return;
    node.value = options[(index + direction + options.length) % options.length].value;
    node.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
  }

  function move(axis, direction) {
    const key = surface();
    if (!key && training() && axis === 'vertical') {
      const buttons = list('training');
      focus(direction > 0 ? buttons[0] : buttons.at(-1));
      return;
    }
    const nodes = list(key);
    if (!nodes.length) return;
    const index = nodes.indexOf(doc.activeElement);
    if (axis === 'across' && nodes[index]?.matches('select')) {
      cycleSelect(nodes[index], direction);
      return;
    }
    focus(nodes[index === -1 ? (direction > 0 ? 0 : nodes.length - 1)
      : (index + direction + nodes.length) % nodes.length]);
  }

  function scroll(direction) {
    const key = surface();
    if (!key) return;
    let pane = doc.querySelector(MENU_SURFACES[key][0]);
    const active = doc.activeElement;
    if (active?.matches('.reading-copy')) pane = active;
    else if (key === 'guide') pane = doc.getElementById('overlayBody');
    pane.scrollTop += direction * 15;
  }

  function act(action) {
    const key = surface();
    if (action === 'pause') {
      if (key === 'tea') return click(el('closeBreak'));
      if (['title', 'guide', 'pot', 'shortage'].includes(key)) return true;
      if (game.state.phase === 'paused') { game.resume(); return true; }
      return click(el('menuBtn'));
    }
    if (action === 'back') {
      if (key === 'pot') return click(el('cancelPotBtn'));
      if (key === 'tea') return click(el('closeBreak'));
      if (key === 'guide') {
        if (overlay.hasReturn) overlay.dismissPrimary();
        else { overlay.close(); title.show(); }
        return true;
      }
      if (training()) {
        if (trainingFocus() && !training().training.view.complete) focusCup();
        else trainingUI.leave();
        return true;
      }
      if (key === 'ready' || key === 'gameover') title.show();
      return true;
    }
    if (!key) return false;
    refresh();
    const current = doc.activeElement;
    if (!list(key).includes(current)) return true;
    if (current.matches('select')) cycleSelect(current, 1);
    else if (!current.matches('.reading-copy')) click(current);
    return true;
  }

  return { refresh, move, scroll, act, get gameplay() { return surface() === null; } };
}
