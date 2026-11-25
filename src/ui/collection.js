import { ARCADE_IDS } from '../storage/localProgress.js';
import { dayOf } from '../gameplay/days.js';

const JOBS = {
  teaRun: ['The Tea Run', 'The tea shop is closing. The spoon has forgotten how walking works.'],
  dailyPour: ['The Daily Pour', 'Deliver the news. Try not to become it.'],
  biscuitBreakout: ['Biscuit Breakout', 'The biscuits have formed a wall. Negotiations have failed.'],
  crossingStreet: ['Crossing the Street', "Why did the spoon cross the road? Nobody knows. But apparently, it's our problem now."],
};

// Full-color illustrated miniature tea-tin postcards for each adventure.
function illustrate(canvas, id) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const line = (x, y, x2, y2, color, width = 2) => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
  };
  const spoon = (x, y, angle = 0, scale = 1) => {
    c.save(); c.translate(x, y); c.rotate(angle); c.scale(scale, scale);
    line(0, -4, 0, 20, '#cfd8d4', 4.5);
    line(-1, -4, -1, 18, '#ffffff', 1.4);
    const g = c.createRadialGradient(-2, -16, 1, 0, -13, 12);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#d8e3df'); g.addColorStop(1, '#7a948c');
    c.fillStyle = g; c.strokeStyle = '#253c32'; c.lineWidth = 1.6;
    c.beginPath(); c.ellipse(0, -13, 7, 10.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#253c32';
    c.beginPath(); c.arc(-2, -14, 1.2, 0, Math.PI * 2); c.arc(2.5, -14, 1.2, 0, Math.PI * 2); c.fill();
    // Tiny crimson cape
    c.fillStyle = '#993a41';
    c.beginPath(); c.moveTo(-2, -2); c.lineTo(-14, 7); c.lineTo(-10, 12); c.lineTo(-1, 3); c.closePath(); c.fill();
    c.restore();
  };

  c.save();
  if (id === 'teaRun') {
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#365e57'); sky.addColorStop(0.65, '#89a78e'); sky.addColorStop(1, '#e8d7a6');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fae1a2'; c.beginPath(); c.arc(255, 22, 14, 0, Math.PI * 2); c.fill();
    // Cozy shop silhouettes
    c.fillStyle = '#5c7c66'; c.fillRect(14, 28, 72, 42);
    c.fillStyle = '#8b5c49'; c.fillRect(96, 36, 70, 34);
    c.fillStyle = '#7b482e'; c.fillRect(210, 18, 78, 52);
    c.fillStyle = '#1b3a2c'; c.fillRect(218, 24, 62, 14);
    c.fillStyle = '#f6dc9a'; c.font = 'bold 8px ui-monospace,monospace'; c.textAlign = 'center';
    c.fillText('TEA SHOP', 249, 34);
    c.fillStyle = '#ffe9a8'; c.fillRect(240, 44, 18, 26);
    c.fillStyle = '#bdb79d'; c.fillRect(0, 70, W, 20);
    c.fillStyle = '#2d3b37'; c.fillRect(0, 81, W, 9);
    // Sugar cube obstacle
    c.fillStyle = '#fff9eb'; c.strokeStyle = '#a48d61'; c.lineWidth = 1.5;
    c.fillRect(172, 50, 20, 20); c.strokeRect(172, 50, 20, 20);
    line(178, 57, 180, 57, '#3a2a20', 2); line(185, 57, 187, 57, '#3a2a20', 2);
    // Sprinting spoon
    line(82, 62, 69, 69, '#c7d2ce', 2.4); line(82, 62, 96, 68, '#c7d2ce', 2.4);
    c.fillStyle = '#d94538'; c.fillRect(63, 67, 8, 4); c.fillRect(93, 66, 8, 4);
    spoon(84, 42, 0.32, 0.95);
    line(36, 34, 60, 34, '#fff8e2', 1.5); line(42, 43, 62, 43, '#fff8e2', 1.2);
  } else if (id === 'dailyPour') {
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#9fc4b6'); sky.addColorStop(1, '#f4e6be');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#8fa974'; c.fillRect(0, 54, W, 20);
    c.fillStyle = '#47615a'; c.fillRect(0, 72, W, 18);
    // House & mailbox
    c.fillStyle = '#d29b70'; c.fillRect(184, 24, 72, 34);
    c.fillStyle = '#52695c'; c.beginPath(); c.moveTo(176, 26); c.lineTo(220, 8); c.lineTo(264, 26); c.closePath(); c.fill();
    c.fillStyle = '#365a52'; c.fillRect(212, 34, 16, 24);
    c.fillStyle = '#6c5c46'; c.fillRect(246, 54, 4, 18);
    c.fillStyle = '#3e6e65'; c.fillRect(236, 46, 22, 11);
    line(252, 47, 252, 39, '#c95e42', 2.4);
    // Bicycle & spoon rider
    for (const wx of [76, 128]) {
      c.strokeStyle = '#1b362e'; c.lineWidth = 3.5;
      c.beginPath(); c.arc(wx, 67, 15, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#c8d7c5'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(wx, 67, 12, 0, Math.PI * 2); c.stroke();
    }
    line(76, 67, 102, 42, '#dca954', 3); line(102, 42, 128, 67, '#dca954', 3); line(76, 67, 128, 67, '#dca954', 2.6);
    line(128, 67, 116, 36, '#dca954', 3);
    spoon(100, 32, 0.24, 0.85);
    // Flying newspaper
    c.save(); c.translate(166, 28); c.rotate(-0.28);
    c.fillStyle = '#fff9e8'; c.strokeStyle = '#243a31'; c.lineWidth = 1.3;
    c.fillRect(-13, -7, 26, 14); c.strokeRect(-13, -7, 26, 14);
    line(-9, -2, 9, -2, '#243a31', 1.6); line(-9, 3, 6, 3, '#6b8072', 1);
    c.restore();
  } else if (id === 'biscuitBreakout') {
    c.fillStyle = '#7a5034'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#1f4d42'; c.fillRect(10, 6, W - 20, H - 12);
    c.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 10; x < W - 10; x += 28) c.fillRect(x, 6, 14, H - 12);
    for (let y = 6; y < H - 6; y += 28) c.fillRect(10, y, W - 20, 14);
    const tones = ['#dfb06b', '#6d4126', '#f0d69b'];
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 6; col++) {
        c.fillStyle = tones[(r + col) % 3];
        c.strokeStyle = '#53351d'; c.lineWidth = 1.2;
        c.fillRect(24 + col * 43, 12 + r * 18, 36, 13);
        c.strokeRect(24 + col * 43, 12 + r * 18, 36, 13);
      }
    }
    // Sugar cube & spoon paddle
    c.fillStyle = '#fffdf4'; c.strokeStyle = '#a48d61'; c.lineWidth = 1.2;
    c.fillRect(166, 48, 10, 10); c.strokeRect(166, 48, 10, 10);
    line(171, 46, 186, 33, '#ffe49e', 1.5);
    const g = c.createLinearGradient(110, 74, 175, 74);
    g.addColorStop(0, '#8ba39d'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#8ba39d');
    c.fillStyle = g; c.strokeStyle = '#253c32'; c.lineWidth = 1.3;
    c.beginPath(); c.ellipse(142, 74, 30, 6, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  } else {
    // Crossing the Street
    c.fillStyle = '#2e6b54'; c.fillRect(0, 0, W, 18);
    c.fillStyle = '#f5edd6'; c.fillRect(92, 3, 116, 12);
    c.fillStyle = '#2e6b54'; c.font = 'bold 8px Georgia,serif'; c.textAlign = 'center';
    c.fillText('STEEP STREET TEAS', 150, 12);
    c.fillStyle = '#384042'; c.fillRect(0, 18, W, 58);
    c.fillStyle = '#527e49'; c.fillRect(0, 44, W, 10);
    c.fillStyle = '#c4baa3'; c.fillRect(0, 76, W, 14);
    for (const y of [31, 65]) for (let x = 10; x < W; x += 32) line(x, y, x + 15, y, '#efe7cf', 1.6);
    // Cars & milk truck
    c.fillStyle = '#d9534a'; c.fillRect(42, 22, 42, 16); c.fillStyle = '#9cc9d6'; c.fillRect(70, 25, 8, 10);
    c.fillStyle = '#fbfbf6'; c.fillRect(190, 56, 62, 16); c.fillStyle = '#3a6ea5'; c.fillRect(236, 56, 18, 16);
    c.fillStyle = '#1f2526'; c.beginPath(); c.arc(204, 62, 3, 0, Math.PI * 2); c.arc(218, 66, 3.5, 0, Math.PI * 2); c.fill();
    spoon(146, 54, 0.12, 0.72);
  }
  // Engraved vintage frame border
  c.strokeStyle = '#b18f4b'; c.lineWidth = 2;
  c.strokeRect(1, 1, W - 2, H - 2);
  c.restore();
}

export function createCollectionUI({ doc, sessions, progress, presentation, settleInput, getMode = () => undefined, onActivate = () => {}, onOpen = () => {} }) {
  const el = (id) => doc.getElementById(id);
  const text = (id, value) => { const element = el(id); if (element && element.textContent !== value) element.textContent = value; };
  const dialog = el('arcadeCollection'), confirm = el('potConfirmation');
  const cleanups = [];
  let confirmAction = null, lastInfo = '', lastRecord = '', lastModeRecord = '';
  function on(id, event, fn) {
    const target = typeof id === 'string' ? el(id) : id;
    target.addEventListener(event, fn);
    cleanups.push(() => target.removeEventListener(event, fn));
  }
  const cards = {};
  for (const id of ARCADE_IDS) {
    const card = doc.createElement('article'); card.className = 'job-card';
    const picture = doc.createElement('canvas'); picture.width = 300; picture.height = 90;
    picture.setAttribute('aria-hidden', 'true'); illustrate(picture, id);
    const title = doc.createElement('h3'); title.textContent = JOBS[id][0];
    const copy = doc.createElement('p'); copy.textContent = JOBS[id][1];
    const record = doc.createElement('p'); record.className = 'job-record';
    const button = doc.createElement('button'); button.textContent = 'PLAY'; button.dataset.job = id;
    button.setAttribute('aria-label', `Play ${JOBS[id][0]}`);
    card.append(picture, title, copy, record, button); el('jobCards').append(card); cards[id] = record;
    on(button, 'click', () => { settleInput(); sessions.launch(id); dialog.close(); el('game').focus({ preventScroll: true }); });
  }
  function showRecords() {
    for (const [id, r] of Object.entries(progress.records.games)) {
      cards[id].textContent = r.plays ? `Personal best: ${r.bestScore} points`
        : "NO RECORD YET · The spoon's employment history is incomplete.";
    }
    el('recordNotice').textContent = progress.status.records;
  }
  function open() {
    presentation.closeMenu();
    onOpen();
    settleInput(); sessions.open(); showRecords();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function back() {
    settleInput(); sessions.back();
    if (dialog.open) dialog.close();
    el('game').focus({ preventScroll: true });
  }
  function ask(action, clear = false) {
    onOpen();
    settleInput();
    confirmAction = action;
    el('confirmPotTitle').textContent = clear ? 'Clear your saved pot?' : 'Replace your saved pot?';
    el('confirmPotText').textContent = clear ? 'Remove this checkpoint? Your active pot and arcade records stay.'
      : 'Your saved pot will be replaced. Arcade records stay.';
    el('confirmPotBtn').textContent = clear ? 'Clear saved pot' : 'Replace pot';
    confirm.showModal();
  }
  function cancelConfirm() { confirm.close(); confirmAction = null; settleInput(); }
  on('collectionBtn', 'click', open); on('breakCollectionBtn', 'click', open);
  on('chooseJobBtn', 'click', open); on('closeCollectionBtn', 'click', back); on('backPotBtn', 'click', back);
  on('closeCollectionTop', 'click', back);
  on(dialog, 'cancel', (e) => { e.preventDefault(); back(); });
  on('playAgainBtn', 'click', () => { settleInput(); sessions.replay(); el('game').focus({ preventScroll: true }); });
  on('retryBtn', 'click', () => { settleInput(); sessions.replay(true); el('game').focus({ preventScroll: true }); });
  on('newPotBtn', 'click', () => ask(() => { if (sessions.newPot(true, getMode())) onActivate(); }));
  on('clearPotBtn', 'click', () => ask(() => progress.clearPot(), true));
  on('cancelPotBtn', 'click', cancelConfirm);
  on(confirm, 'cancel', (e) => { e.preventDefault(); cancelConfirm(); });
  on('confirmPotBtn', 'click', () => {
    const action = confirmAction; cancelConfirm(); action?.();
    if (!el('teaBreak').open) el('game').focus({ preventScroll: true });
  });
  // Native buttons still get fresh Enter/Space activation. Auto-repeat must
  // never dismiss a confirmation or launch a second session.
  const stopRepeat = (e) => { if (e.repeat && ['Enter', 'Space'].includes(e.code)) e.preventDefault(); };
  on(doc, 'keydown', stopRepeat);
  return {
    open,
    get blocked() { return dialog.open || confirm.open; },
    askNewPot() { ask(() => { if (sessions.newPot(true, getMode())) onActivate(); }); },
    primary() {
      if (this.blocked) return true;
      if (sessions.training) return sessions.game.state.phase !== 'paused';
      if (!sessions.practice && sessions.game.state.phase === 'gameover' && progress.potInfo) {
        ask(() => { sessions.newPot(true, getMode()); onActivate(); }); return true;
      }
      if (!sessions.practice && sessions.game.state.phase === 'ready' && progress.pot) {
        settleInput(); sessions.continuePot(); onActivate();
        el('game').focus({ preventScroll: true }); return true;
      }
      return false;
    },
    update() {
      const practice = sessions.practice, s = sessions.game.state;
      doc.body.dataset.practice = String(!!practice);
      el('practiceBar').hidden = !practice;
      el('collectionEntry').hidden = !!practice || !['ready', 'gameover'].includes(s.phase);
      const saved = progress.potInfo;
      el('newPotBtn').hidden = !saved || s.phase !== 'ready';
      if (!practice && s.phase === 'ready') {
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
      const mission = practice?.practiceMission();
      const finished = mission?.stage === 'outro';
      doc.body.dataset.practiceResult = String(!!finished);
      el('playAgainBtn').hidden = !finished; el('retryBtn').hidden = !finished;
      el('mainBtn').hidden = !!practice && !!mission?.summary;
      el('personalBest').hidden = !finished || !sessions.result?.improved;
      if (practice && finished) text('gameTip', 'Rewards stay in practice. Replay a new layout or retry this seed.');
      const savedModeLabel = saved?.mode === 'chill' ? 'Chill' : 'Arcade';
      const info = saved ? `Saved pot (${savedModeLabel}): Day ${dayOf(saved.round)} · round ${saved.round} completed.` : 'No saved pot.';
      if (info !== lastInfo) { el('savedPotInfo').textContent = info; lastInfo = info; }
      el('clearPotBtn').hidden = !saved;
      const notice = practice ? progress.status.records : progress.status.pot || (saved
        ? "YOUR POT IS SAVED · The spoon has left things exactly as unreasonable as it found them. Latest completed normal round saved; closing mid-round returns here."
        : 'The latest completed normal round is saved automatically.');
      if (notice !== lastRecord) { el('potNotice').textContent = notice; lastRecord = notice; }
    },
    dispose() { for (const cleanup of cleanups) cleanup(); if (dialog.open) dialog.close(); if (confirm.open) confirm.close(); },
  };
}
