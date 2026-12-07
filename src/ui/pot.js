import { dayOf } from '../gameplay/days.js';

export function createPotUI({ doc, sessions, progress, settleInput, getMode = () => undefined, onActivate = () => {}, onOpen = () => {} }) {
  const el = (id) => doc.getElementById(id);
  const text = (id, value) => { const element = el(id); if (element && element.textContent !== value) element.textContent = value; };
  const confirm = el('potConfirmation');
  const cleanups = [];
  let confirmAction = null, lastInfo = '', lastNotice = '', lastModeRecord = '';
  function on(id, event, fn) {
    const target = typeof id === 'string' ? el(id) : id;
    target.addEventListener(event, fn);
    cleanups.push(() => target.removeEventListener(event, fn));
  }
  function ask(action, clear = false) {
    onOpen();
    settleInput();
    confirmAction = action;
    el('confirmPotTitle').textContent = clear ? 'Clear your saved pot?' : 'Replace your saved pot?';
    el('confirmPotText').textContent = clear ? 'Remove this checkpoint? Your active pot and records stay.'
      : 'Your saved pot will be replaced. Your records stay.';
    el('confirmPotBtn').textContent = clear ? 'Clear saved pot' : 'Replace pot';
    confirm.showModal();
  }
  function cancelConfirm() { confirm.close(); confirmAction = null; settleInput(); }
  on('newPotBtn', 'click', () => ask(() => { if (sessions.newPot(true, getMode())) onActivate(); }));
  on('clearPotBtn', 'click', () => ask(() => progress.clearPot(), true));
  on('cancelPotBtn', 'click', cancelConfirm);
  on(confirm, 'cancel', (e) => { e.preventDefault(); cancelConfirm(); });
  on('confirmPotBtn', 'click', () => {
    const action = confirmAction; cancelConfirm(); action?.();
    if (!el('teaBreak').open) el('game').focus({ preventScroll: true });
  });
  // Native buttons still get fresh Enter/Space activation. Auto-repeat must
  // never dismiss a confirmation.
  const stopRepeat = (e) => { if (e.repeat && ['Enter', 'Space'].includes(e.code)) e.preventDefault(); };
  on(doc, 'keydown', stopRepeat);
  return {
    get blocked() { return confirm.open; },
    askNewPot() { ask(() => { if (sessions.newPot(true, getMode())) onActivate(); }); },
    primary() {
      if (this.blocked) return true;
      if (sessions.training) return sessions.game.state.phase !== 'paused';
      if (sessions.game.state.phase === 'gameover' && progress.potInfo) {
        ask(() => { sessions.newPot(true, getMode()); onActivate(); }); return true;
      }
      if (sessions.game.state.phase === 'ready' && progress.pot) {
        settleInput(); sessions.continuePot(); onActivate({ resumed: true });
        el('game').focus({ preventScroll: true }); return true;
      }
      return false;
    },
    update() {
      const s = sessions.game.state;
      el('potActions').hidden = !['ready', 'gameover'].includes(s.phase);
      const saved = progress.potInfo;
      el('newPotBtn').hidden = !saved || s.phase !== 'ready';
      if (s.phase === 'ready') {
        text('mainBtn', saved ? 'CONTINUE YOUR POT' : 'Brew the first cup →');
        text('gameTip', saved ? `The leaves have been waiting. Day ${dayOf(saved.round)} · round ${saved.round} completed.`
          : 'Defend the rim. Your defeated leaves are the seeds of the next fortune.');
      }
      const modeRec = progress.modeRecords?.modes?.[s.mode === 'chill' ? 'chill' : 'arcade'];
      const modeLabel = s.mode === 'chill' ? 'Chill' : 'Arcade';
      const modeSummary = modeRec?.plays
        ? `${modeLabel} best: ${modeRec.bestScore} pts · Cup ${String(modeRec.bestRound).padStart(2, '0')}`
        : `${modeLabel} best: No record yet`;
      if (modeSummary !== lastModeRecord) {
        text('modeRecord', modeSummary);
        lastModeRecord = modeSummary;
      }
      const savedModeLabel = saved?.mode === 'chill' ? 'Chill' : 'Arcade';
      const info = saved ? `Saved pot (${savedModeLabel}): Day ${dayOf(saved.round)} · round ${saved.round} completed.` : 'No saved pot.';
      if (info !== lastInfo) { el('savedPotInfo').textContent = info; lastInfo = info; }
      el('clearPotBtn').hidden = !saved;
      const notice = progress.status.pot || (saved
        ? "YOUR POT IS SAVED · The spoon has left things exactly as unreasonable as it found them. Latest completed normal round saved; closing mid-round returns here."
        : 'The latest completed normal round is saved automatically.');
      if (notice !== lastNotice) { el('potNotice').textContent = notice; lastNotice = notice; }
    },
    dispose() { for (const cleanup of cleanups) cleanup(); if (confirm.open) confirm.close(); },
  };
}
