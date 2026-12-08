export function isStandalone(location) {
  return location.protocol === 'steeped:' && location.host === 'game';
}

// The Electron main process owns the window and flushes the profile on close.
export function attachStandaloneUI(doc) {
  const win = doc.defaultView;
  const exit = doc.createElement('button');
  exit.type = 'button';
  exit.id = 'titleExitBtn';
  exit.className = 'splash-secondary';
  exit.textContent = 'Exit Game';
  exit.addEventListener('click', () => win.close());
  doc.querySelector('.splash-actions').append(exit);

  const breakExit = exit.cloneNode(true);
  breakExit.id = 'breakExitBtn';
  breakExit.removeAttribute('class');
  breakExit.addEventListener('click', () => win.close());
  doc.getElementById('breakTitleBtn').after(breakExit);
  doc.getElementById('analyticsNotice').hidden = true;
  doc.getElementById('footerAnalyticsNotice').hidden = true;
  doc.getElementById('saveLocationNotice').textContent =
    'Progress and mode records are saved in the offline edition on this device.';
  return exit;
}
