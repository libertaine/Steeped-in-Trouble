// DECK-R1A evidence summary: Markdown tables from the capture measurements,
// the input probe and the performance probe, for the comparison documents.
//
// node summarize.mjs --evidence tmp/deck-r1a-evidence > summary.md

import console from 'node:console';
import process from 'node:process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, all) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), all[index + 1]]);
  return pairs;
}, []));
const EVIDENCE = resolve(args.evidence ?? 'tmp/deck-r1a-evidence');
const load = (file) => (existsSync(join(EVIDENCE, file)) ? JSON.parse(readFileSync(join(EVIDENCE, file), 'utf8')) : null);
const out = [];
const line = (text = '') => out.push(text);
const table = (head, rows) => {
  line(`| ${head.join(' | ')} |`);
  line(`| ${head.map(() => '---').join(' | ')} |`);
  for (const row of rows) line(`| ${row.join(' | ')} |`);
  line();
};
const pct = (a, b) => `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(1)}%`;

const capture = load('captures/measurements.json');
const keyboard = load('captures/measurements-keyboard.json');
if (capture) {
  const rows = capture.rows;
  const find = (engine, view, layout, scenario, list = rows) => list.find((r) => r.engine === engine && r.view === view && r.layout === layout && r.scenario === scenario);
  const views = [...new Set(rows.map((r) => r.view))];
  line(`Captures: ${rows.length} (${capture.failures.length} failures, ${rows.filter((r) => r.errors.length).length} with page errors).`);
  line();

  line('### Cup size in play (ordinary cup, Chromium)');
  line();
  const viewName = (r) => `${r.viewport.w}×${r.viewport.h}`;
  table(['Viewport', 'A rim', 'B rim', 'C rim', 'A % height', 'B % height', 'C % height', 'B vs A', 'C vs A', 'C area vs A', 'C corners'],
    views.map((view) => {
      const [a, b, c] = ['a', 'b', 'c'].map((L) => find('chromium', view, L, 'ordinary'));
      if (!a || !b || !c) return null;
      return [`${view} (${viewName(a)})`, `${a.rimDiameter} px`, `${b.rimDiameter} px`, `${c.rimDiameter} px`,
        `${a.rimPctHeight}%`, `${b.rimPctHeight}%`, `${c.rimPctHeight}%`, pct(b.rimDiameter, a.rimDiameter), pct(c.rimDiameter, a.rimDiameter),
        pct(c.gameplayArea, a.gameplayArea), c.rimDiameter > b.rimDiameter ? 'on' : 'off (B tray)'];
    }).filter(Boolean));

  line('### 1280×800 geometry per treatment (ordinary cup, Chromium)');
  line();
  table(['Treatment', 'Canvas (x, y, w × h)', 'Rim ⌀', 'Porcelain ⌀', 'Spoon envelope ⌀', 'Rim % of height', 'Cup area % of screen', 'Gutters L / R / T / B'],
    ['a', 'b', 'c'].map((L) => {
      const r = find('chromium', 'deck', L, 'ordinary');
      const k = r.canvas.h / capture.geometry.H;
      const spoon = Math.round(2 * capture.geometry.SPOON * capture.geometry.CAMERA * k * 10) / 10;
      return [L.toUpperCase(), `${r.canvas.x}, ${r.canvas.y}, ${r.canvas.w} × ${r.canvas.h}`, `${r.rimDiameter} px`, `${r.porcelainDiameter} px`, `${spoon} px`,
        `${r.rimPctHeight}%`, `${r.gameplayPctViewport}%`, `${r.gutters.left} / ${r.gutters.right} / ${r.gutters.top} / ${r.gutters.bottom}`];
    }));

  line('### Smallest HUD text and obstruction, 1280×800, every play scene (Chromium)');
  line();
  const play = ['ordinary', 'dense', 'precision', 'powerups', 'boss-fight', 'boss-warning', 'steepini', 'paused'];
  table(['Treatment', 'Smallest visible HUD text', 'Where', 'HUD boxes inside the spoon envelope', 'Closest HUD box to the rim'],
    ['a', 'b', 'c'].map((L) => {
      let min = { font: Infinity }, closest = { gap: Infinity };
      let obstructions = 0;
      for (const scene of play) {
        const r = find('chromium', 'deck', L, scene);
        if (!r) continue;
        obstructions += r.obstructions.length;
        for (const [name, h] of Object.entries(r.hud)) {
          if (['header', 'hudTop', 'secondary', 'reading'].includes(name)) continue;
          if (h.minFont != null && h.minFont < min.font) min = { font: h.minFont, name, scene };
          if (h.rimGap < closest.gap) closest = { gap: h.rimGap, name, scene };
        }
      }
      return [L.toUpperCase(), `${min.font} px`, `${min.name} (${min.scene})`, String(obstructions), `${closest.name}: ${closest.gap} px outside the rim (${closest.scene})`];
    }));

  line('### Every capture, cup diameter by scene, 1280×800 (Chromium)');
  line();
  const scenes = [...new Set(rows.map((r) => r.scenario))];
  table(['Scene', 'A', 'B', 'C'], scenes.map((scene) => [scene, ...['a', 'b', 'c'].map((L) => {
    const r = find('chromium', 'deck', L, scene);
    return r ? `${r.rimDiameter} px${r.active ? '' : ' (between cups)'}` : '–';
  })]));

  const ff = rows.filter((r) => r.engine === 'firefox');
  if (ff.length) {
    line('### Firefox agreement');
    line();
    const deltas = ff.map((r) => {
      const c = find('chromium', r.view, r.layout, r.scenario);
      return c ? Math.abs(c.rimDiameter - r.rimDiameter) : 0;
    });
    line(`Firefox captures: ${ff.length}. Largest rim-diameter difference from Chromium for the same view, treatment and scene: ${Math.max(...deltas).toFixed(1)} px.`);
    line();
  }
  if (keyboard) {
    line(`Keyboard captures: ${keyboard.rows.length} (${keyboard.failures.length} failures), input source ${[...new Set(keyboard.rows.map((r) => r.inputSource))].join(', ')}.`);
    line();
  }
}

for (const engine of ['chromium', 'firefox']) {
  const probe = load(`input-probe-${engine}.json`);
  if (!probe) continue;
  const s = probe.summary;
  line(`### Determinism and input accuracy (${engine})`);
  line();
  line(`${probe.segments} segments × ${probe.framesPerSegment} frames = ${(probe.segments * probe.framesPerSegment / 60).toFixed(1)} s of game time per run. Runs: ${s.determinismRuns}; mismatches against A at 1280×800: ${s.determinismMismatches.length}. Hit tests: ${s.hitRuns}; cup misses: ${s.cupMisses.length}; control failures: ${s.controlFailures.length}; runs with page errors: ${s.pageErrors}.`);
  line();
  const byInput = {};
  for (const r of probe.determinism) (byInput[r.input] ??= []).push(r);
  table(['Input', 'Runs', 'Views × treatments', 'Final state hash', 'Event-stream hash', 'Events', 'End state', 'All match'],
    Object.entries(byInput).map(([input, list]) => {
      const states = [...new Set(list.map((r) => r.state))];
      const events = [...new Set(list.map((r) => r.events))];
      const r = list[0];
      return [input, String(list.length), `${new Set(list.map((x) => x.view)).size} × ${new Set(list.map((x) => x.layout)).size}`, states.join(', '), events.join(', '),
        String(r.eventCount), `${r.phase}, cup ${r.round}, score ${r.score}, lives ${r.lives}`, list.every((x) => x.matchesReference) ? 'yes' : 'NO'];
    }));
  const samples = probe.hits.reduce((n, h) => n + (h.samples ?? 0), 0);
  const controls = probe.hits.reduce((n, h) => n + (h.controls?.length ?? 0), 0);
  line(`Cup points sampled: ${samples}; control centres tapped: ${controls}.`);
  line();
}

const perf = load('perf-probe.json');
if (perf) {
  line(`### Frame cost (${perf.seconds} s windows, ${perf.reps} interleaved repetitions, medians)`);
  line();
  table(['Engine', 'View', 'Scene', 'Treatment', 'Canvas backing px', 'Frame JS mean', 'Frame JS p95', 'FPS', 'Interval p95', 'Frames > 25 ms'],
    perf.summary.map((r) => [r.engine, r.view, r.scene, r.layout.toUpperCase(), r.backingPx.toLocaleString('en-US'), `${r.jsMean} ms`, `${r.jsP95} ms`, String(r.fps), `${r.gapP95} ms`, String(r.longFrames)]));
}

console.log(out.join('\n'));
