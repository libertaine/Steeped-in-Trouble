// DECK-R1A native-size comparison gallery.
//
// Copies the 1280x800 Chromium captures of each scene in treatments A, B and C
// into one static page for the LAN host (lan-server.mjs --gallery). On a Steam
// Deck in full screen each screenshot fills the display pixel for pixel, so
// scenes that take long to reach in play (Maestro Kettleby, The Great
// Steepini) can still be compared at true size.
//
// Controls: D-pad, arrow keys or taps on the screen edges. Left and Right change the
// treatment, Up and Down change the scene, A or Enter toggles the caption.
//
// node build-gallery.mjs --captures <captures dir> --out <gallery dir> [--candidate <sha>]

/* global document, navigator, requestAnimationFrame, window */
import console from 'node:console';
import process from 'node:process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const CAPTURES = resolve(args.captures ?? 'tmp/deck-r1a-evidence/captures');
const OUT = resolve(args.out ?? 'tmp/deck-r1a-evidence/gallery');
const CANDIDATE = args.candidate ?? '';
const SCENES = [
  ['ordinary', 'Ordinary cup'],
  ['dense', 'Dense cup, steam firing'],
  ['precision', 'Precision Streak'],
  ['powerups', 'Milk poured, Sugar ready'],
  ['boss-intro', 'Maestro Kettleby entrance'],
  ['boss-fight', 'Maestro Kettleby fight'],
  ['boss-warning', 'Kettleby whistle count-in (warning)'],
  ['steepini', 'The Great Steepini'],
  ['paused', 'Paused cup'],
  ['tea-break', 'Tea Break'],
  ['reading', 'Reading and upgrade offer'],
  ['gameover', 'Game over'],
  ['guide', 'Field Guide (controller)'],
  ['ready', 'Ready to brew'],
];
const LAYOUTS = [['a', 'A · Current'], ['b', 'B · Expanded cup'], ['c', 'C · Immersive tabletop']];

const measurements = JSON.parse(await readFile(join(CAPTURES, 'measurements.json'), 'utf8'));
const row = (layout, scene) => measurements.rows.find((r) => r.engine === 'chromium' && r.view === 'deck' && r.layout === layout && r.scenario === scene);
await mkdir(join(OUT, 'img'), { recursive: true });
const entries = [];
for (const [scene, title] of SCENES) {
  const shots = [];
  for (const [layout, name] of LAYOUTS) {
    const r = row(layout, scene);
    if (!r) continue;
    const file = `${layout}-${scene}.png`;
    await copyFile(join(CAPTURES, 'chromium', 'deck', file), join(OUT, 'img', file));
    shots.push({ layout, name, file: `img/${file}`, rim: r.active ? `${r.rimDiameter} px cup (${r.rimPctHeight}% of height)` : '' });
  }
  if (shots.length) entries.push({ scene, title, shots });
}

function viewer() {
  const data = JSON.parse(document.getElementById('data').textContent);
  const img = document.getElementById('shot');
  const caption = document.getElementById('caption');
  let scene = 0, shot = 0, showCaption = true;
  const show = () => {
    const entry = data.entries[scene];
    shot = Math.min(shot, entry.shots.length - 1);
    const s = entry.shots[shot];
    img.src = s.file;
    img.alt = `${entry.title}, ${s.name}`;
    caption.hidden = !showCaption;
    caption.querySelector('b').textContent = s.name;
    caption.querySelector('span').textContent = `${entry.title}${s.rim ? ` · ${s.rim}` : ''} · scene ${scene + 1}/${data.entries.length}`;
  };
  const move = (dScene, dShot) => {
    scene = (scene + dScene + data.entries.length) % data.entries.length;
    const count = data.entries[scene].shots.length;
    shot = (shot + dShot + count) % count;
    show();
  };
  window.addEventListener('keydown', (e) => {
    const act = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (act) { e.preventDefault(); move(...act); }
    if (e.key === 'Enter' || e.key === ' ') { showCaption = !showCaption; show(); }
  });
  document.getElementById('stage').addEventListener('click', (e) => {
    const x = e.clientX / window.innerWidth, y = e.clientY / window.innerHeight;
    if (y < 0.2) move(-1, 0);
    else if (y > 0.8) move(1, 0);
    else if (x < 0.33) move(0, -1);
    else if (x > 0.67) move(0, 1);
    else { showCaption = !showCaption; show(); }
  });
  // A standard controller: D-pad changes scene and treatment, A toggles the caption.
  const last = {};
  const poll = () => {
    for (const pad of [...(navigator.getGamepads?.() ?? [])].filter(Boolean)) {
      for (const [index, action] of [[12, [-1, 0]], [13, [1, 0]], [14, [0, -1]], [15, [0, 1]], [0, 'caption']]) {
        const down = !!pad.buttons[index]?.pressed;
        if (down && !last[`${pad.index}:${index}`]) {
          if (action === 'caption') { showCaption = !showCaption; show(); } else move(...action);
        }
        last[`${pad.index}:${index}`] = down;
      }
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
  show();
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DECK-R1A A/B/C screenshots</title>
<style>
  html, body { margin: 0; height: 100%; background: #10140f; color: #f4ead2; font: 15px/1.4 system-ui, sans-serif; overflow: hidden; }
  #stage { position: fixed; inset: 0; display: grid; place-items: center; cursor: pointer; }
  #shot { max-width: 100vw; max-height: 100vh; image-rendering: auto; }
  #caption { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); padding: 8px 16px; border-radius: 8px;
    background: rgba(16, 20, 15, .88); border: 1px solid #b99a5b; white-space: nowrap; pointer-events: none; }
  #caption b { color: #ffd88a; margin-right: 10px; }
  #caption small { display: block; opacity: .75; }
  a { color: #ffd88a; }
</style>
</head>
<body>
<div id="stage"><img id="shot" alt=""></div>
<div id="caption"><b></b><span></span><small>D-pad / arrows or tap the sides: ◀ ▶ treatment · ▲ ▼ scene · A, Enter or tap the middle hides this · <a href="/Steeped-in-Trouble/?compare" style="pointer-events:auto">play the comparison</a>${CANDIDATE ? ` · candidate ${CANDIDATE.slice(0, 7)}` : ''}</small></div>
<script type="application/json" id="data">${JSON.stringify({ entries })}</script>
<script>(${viewer.toString()})();</script>
</body>
</html>
`;
await writeFile(join(OUT, 'index.html'), html);
console.log(`${entries.length} scenes, ${entries.reduce((n, e) => n + e.shots.length, 0)} screenshots -> ${OUT}`);
