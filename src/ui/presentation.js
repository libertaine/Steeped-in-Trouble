// Reuse the existing panels and choices: one set of buttons, one phase authority.
export function createPresentation({ doc = document, game, resetInput, onShowControls, onOpenMenu = () => {}, onTitle = () => {} }) {
  const win = doc.defaultView;
  const body = doc.body;
  const dialog = doc.getElementById('teaBreak');
  const close = doc.getElementById('closeBreak');
  const titleButton = doc.getElementById('breakTitleBtn');
  const breakControls = doc.getElementById('breakControlsBtn');
  const menu = doc.getElementById('menuBtn');
  const aside = doc.querySelector('aside');
  const main = doc.querySelector('main');
  const primary = doc.getElementById('mainBtn');
  const potActions = doc.getElementById('potActions');
  const dock = doc.getElementById('actionDock');
  const choices = doc.getElementById('phaseChoices');
  const offers = ['errandOffer', 'dayOffer'].map((id) => doc.getElementById(id)).filter(Boolean);
  const sections = [...aside.querySelectorAll('details')];
  sections[3].querySelector('.panel').prepend(doc.querySelector('.settings'));
  sections[0].querySelector('.panel').append(doc.querySelector('.save-controls'));
  let resumeOnClose = false;
  let resumeAfterControls = false;
  let opener = null;

  function closeMenu() {
    if (!dialog.open) return;
    dialog.close();
    main.append(aside);
    resetInput();
    if (resumeOnClose && doc.visibilityState !== 'hidden') game.resume();
    resumeOnClose = false;
    (body.dataset.inputSource === 'gamepad' && !game.touchGestures() && opener?.isConnected
      ? opener : doc.getElementById('game')).focus({ preventScroll: true });
  }

  function openMenu() {
    if (dialog.open || menu.disabled) return;
    onOpenMenu();
    opener = doc.activeElement;
    const before = game.state.phase;
    game.pause();
    resumeOnClose = before !== 'paused' && game.state.phase === 'paused';
    resetInput();
    close.textContent = resumeOnClose ? 'Resume game' : 'Back to cup';
    doc.getElementById('breakContent').append(aside);
    sections.forEach((section, index) => {
      section.open = index === (game.state.phase === 'reading' ? 1 : 0);
    });
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  // A backgrounded app must stay paused when the sheet is later dismissed.
  const backgrounded = () => { resumeOnClose = false; resumeAfterControls = false; };
  const visibility = () => { if (doc.visibilityState === 'hidden') backgrounded(); };
  const cancel = (e) => { e.preventDefault(); closeMenu(); };

  function handleBreakControls() {
    if (!dialog.open) return;
    resumeAfterControls = resumeOnClose;
    resumeOnClose = false;
    dialog.close();
    main.append(aside);
    resetInput();
    onShowControls?.(() => {
      openMenu();
      resumeOnClose = resumeAfterControls && doc.visibilityState !== 'hidden';
      resumeAfterControls = false;
      close.textContent = resumeOnClose ? 'Resume game' : 'Back to cup';
      sections[3].open = true;
      breakControls?.focus({ preventScroll: body.dataset.inputSource !== 'gamepad' });
    });
  }

  menu.addEventListener('click', openMenu);
  close.addEventListener('click', closeMenu);
  const returnToTitle = () => { backgrounded(); closeMenu(); onTitle(); };
  titleButton.addEventListener('click', returnToTitle);
  breakControls?.addEventListener('click', handleBreakControls);
  dialog.addEventListener('cancel', cancel);
  win.addEventListener('blur', backgrounded);
  win.addEventListener('steeped:runtime-suspend', backgrounded);
  doc.addEventListener('visibilitychange', visibility);
  // One layout: offers stay beside the cup and reference panels live in Tea Break.
  dock.prepend(primary);
  if (potActions) doc.querySelector('.playfield').append(potActions);
  offers.forEach((offer) => choices.append(offer));
  resetInput();

  return {
    openMenu,
    closeMenu,
    handleBreakControls,
    get blocked() { return dialog.open; },
    update() {
      const s = game.state;
      body.dataset.phase = s.phase;
      body.dataset.active = String(game.touchGestures() !== null);
      // The modal can suspend a reading at any point without advancing its clock.
      menu.disabled = s.phase === 'shortage';
      const play = ['playing', 'chocolate', 'grind', 'manager', 'boss'].includes(s.phase);
      // A controller names the button that does it; keyboard and touch keep the established label.
      const label = body.dataset.inputSource === 'gamepad'
        ? `${play ? 'Pause' : 'Tea Break'} (Menu)` : play ? 'Pause / Menu' : 'Tea Break';
      if (menu.textContent !== label) menu.textContent = label;
    },
    dispose() {
      closeMenu();
      menu.removeEventListener('click', openMenu);
      close.removeEventListener('click', closeMenu);
      titleButton.removeEventListener('click', returnToTitle);
      breakControls?.removeEventListener('click', handleBreakControls);
      dialog.removeEventListener('cancel', cancel);
      win.removeEventListener('blur', backgrounded);
      win.removeEventListener('steeped:runtime-suspend', backgrounded);
      doc.removeEventListener('visibilitychange', visibility);
    },
  };
}
