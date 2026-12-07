export function createControllerPrompts(doc, multishot) {
  doc.getElementById('controllerMultishot').textContent = multishot;
  const tokens = (selector, labels) => [...doc.querySelectorAll(selector)].map((node, index) => ({
    node, original: [...node.childNodes], label: labels[index],
  }));
  const controls = [
    ...tokens('.overlay-controls-table td', ['Left stick / D-pad', 'R2', 'L2', multishot, 'Menu / View']),
    ...tokens('.keyrow > span:last-child', ['Left stick / D-pad', 'R2', 'L2', multishot,
      'D-pad · A to buy', 'Menu / A', 'View', 'D-pad · A to pick']),
    ...tokens(':is([data-day], [data-errand], [data-choice], [data-supply]) kbd', []),
  ];
  const speakers = doc.querySelectorAll('[data-sound-toggle]');
  const captions = [
    ...tokens('.splash-hint', ['D-pad to choose · A to confirm · View for sound']),
    ...tokens('.overlay-footer', ['A confirms · B goes back · Right stick scrolls']),
  ];
  let active = false;
  return {
    update(next) {
      if (next !== active) {
        active = next;
        for (const { node, original, label } of controls) {
          if (!active) node.replaceChildren(...original);
          else if (node.matches('kbd')) node.textContent = 'A';
          else if (label) {
            const key = doc.createElement('kbd');
            key.textContent = label;
            node.replaceChildren(key);
          }
        }
        for (const { node, original, label } of captions) {
          if (active) node.textContent = label;
          else node.replaceChildren(...original);
        }
      }
      for (const node of speakers) node.title = `${node.getAttribute('aria-label')} (${active ? 'View' : 'M'})`;
    },
  };
}
