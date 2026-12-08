export function createControllerPrompts(doc, multishot) {
  doc.getElementById('controllerMultishot').textContent = multishot;
  const tokens = (selector, labels) => [...doc.querySelectorAll(selector)].map((node, index) => ({
    node, original: [...node.childNodes], label: labels[index],
  }));
  const bold = (parts) => parts.map((part) => (typeof part === 'string'
    ? doc.createTextNode(part)
    : Object.assign(doc.createElement('b'), { textContent: part.b })));
  const controls = [
    ...tokens('.overlay-controls-table td', ['Left stick / D-pad', ['R2', 'hold or tap'], 'L2', multishot, 'Menu · View']),
    ...tokens('.keyrow > span:last-child', ['Left stick / D-pad', 'R2', 'L2', multishot,
      'D-pad · A to buy', 'Menu / A', 'View', 'D-pad · A to pick']),
    ...tokens(':is([data-day], [data-errand], [data-choice], [data-supply]) kbd', []),
  ];
  const speakers = doc.querySelectorAll('[data-sound-toggle]');
  const sugarStatLabel = doc.getElementById('sugarCount')?.previousElementSibling;
  const captions = [
    ...tokens('.splash-hint', ['D-pad to choose · A to confirm · View for sound']),
    ...tokens('.overlay-footer', ['A confirms · B goes back · Right stick scrolls']),
    ...tokens('.overlay-controls-table th', [null, null, null, 'Fire multishot', null]),
    ...tokens('.overlay-notes p', [
      'Milk (L2) pushes leaves back and slows them.',
      `Multishot (${multishot}) fires a seven-lane burst.`,
    ]),
    ...tokens('.keyrow > span:first-child', [null, null, null, 'Multishot: seven-lane burst',
      'Restock Milk / Multishot (at a reading)', null, null, null]),
    ...(sugarStatLabel ? [{ node: sugarStatLabel, original: [...sugarStatLabel.childNodes], label: 'Multishot charges' }] : []),
  ];
  const notes = [
    ['weapons', [
      'Hold ', { b: 'R2' }, ' to fire Steam continuously, or turn on ', { b: 'Auto Steam' },
      ' in Chill Mode to fire at whatever lines up with the spoon. ', { b: 'L2' },
      ' pours Milk to wash leaves in its wedge back into the cup and slow them; ', { b: multishot },
      ' fires Multishot, launching seven strong crystalline darts across a wide arc. The tea strainer catches the first leaf to escape each cup.',
    ]],
    ['precision', [
      { b: 'Precision Streaks' }, ' add harmony as consecutive manual ', { b: 'R2' },
      ' Steam volleys land (turn Auto Steam off in Chill to build streaks). For a ', { b: 'Saucer Carom' },
      ', aim ', { b: 'R2' }, ' Steam down the marked rim lane to clear both linked leaves.',
    ]],
    ['bosses', [
      { b: 'Boss bouts' }, ' arrive between cups and never cost a cup on escape: fire ', { b: 'R2' },
      ' Steam at ', { b: 'The Daily Grind' }, '’s open valve (and return gold-diamond beans in rematches); cut roots, pop memos, and return Reply All envelopes against ',
      { b: 'The Mycelium Manager' }, '; play glowing notes on the beat and cork the spout against ',
      { b: 'Maestro Kettleby' }, '; track Gerald under the shuffling cups and return marked cards against ',
      { b: 'The Great Steepini' }, '.',
    ]],
    ['resources', [
      'Milk (', { b: 'L2' }, ') and Multishot (', { b: multishot },
      ') carry between cups. Chill restores 1 Milk after each normal cup; Arcade after every 2. At a reading, once the supply bar appears, select +Milk (10 Tea Cash) or +Multishot (25 Tea Cash) with the D-pad and press ',
      { b: 'A' }, ' before choosing an upgrade. Multishot has no automatic per-cup refill.',
    ]],
  ].map(([name, parts]) => {
    const node = doc.querySelector(`[data-controls-note="${name}"]`);
    return node ? { node, original: [...node.childNodes], parts } : null;
  }).filter(Boolean);
  let active = false;
  return {
    update(next) {
      if (next !== active) {
        active = next;
        for (const { node, original, label } of controls) {
          if (!active) node.replaceChildren(...original);
          else if (node.matches('kbd')) node.textContent = 'A';
          else if (label) {
            const [name, note] = [label].flat();
            const key = doc.createElement('kbd');
            key.textContent = name;
            const hint = note && Object.assign(doc.createElement('span'), { className: 'key-hint', textContent: ` (${note})` });
            node.replaceChildren(...[key, hint].filter(Boolean));
          }
        }
        for (const { node, original, label } of captions) {
          if (!label) continue;
          if (active) node.textContent = label;
          else node.replaceChildren(...original);
        }
        for (const { node, original, parts } of notes) {
          if (active) node.replaceChildren(...bold(parts));
          else node.replaceChildren(...original);
        }
      }
      for (const node of speakers) node.title = `${node.getAttribute('aria-label')} (${active ? 'View' : 'M'})`;
    },
  };
}
