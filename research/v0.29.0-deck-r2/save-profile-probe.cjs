// Loaded only in a disposable copy of the qualified Electron archive.
const assert = require('node:assert/strict');
const console = require('node:console');
const fs = require('node:fs');
const path = require('node:path');
const process = require('node:process');
const { app } = require('electron');

app.once('browser-window-created', (_event, window) => {
  const renderer = window.webContents;
  renderer.once('did-finish-load', () => inspect(renderer).then((report) => {
    console.log(JSON.stringify(report, null, 2));
    app.quit();
  }).catch((error) => {
    console.error(error);
    app.exit(1);
  }));
});
require('./main.cjs');

async function inspect(renderer) {
  const config = process.env.XDG_CONFIG_HOME;
  assert.equal(app.getPath('userData'), path.join(config, 'steeped-in-trouble'));
  const run = (script) => renderer.executeJavaScript(script);
  const key = 'steeped-in-trouble:pot-save';
  const record = 'steeped-in-trouble:arcade-records';
  const sentinel = '{"schemaVersion":1,"games":{"teaRun":{"plays":1,"bestScore":75}}}';
  const legacy = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'pot-0.25.0.json'), 'utf8'));
  const report = { profile: app.getPath('userData'), cases: [] };
  assert.equal(await run('localStorage.length'), 0);

  for (const [label, raw] of [
    ['invalid JSON', '{'],
    ['unsupported schema', '{"schemaVersion":99}'],
    ...Object.entries(legacy.checkpoints).map(([id, value]) => [id, JSON.stringify(value)]),
  ]) {
    await run(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(raw)});
      localStorage.setItem(${JSON.stringify(record)}, ${JSON.stringify(sentinel)});`);
    const loaded = new Promise((resolve) => renderer.once('did-finish-load', resolve));
    renderer.reload();
    await loaded;
    const button = await run("document.getElementById('mainBtn').textContent");
    if (label === 'invalid JSON' || label === 'unsupported schema') {
      assert.match(await run("document.getElementById('potNotice').textContent"), /could not be resumed/);
      assert.match(button, /Brew the first cup/);
    } else {
      assert.match(button, /continue your pot/i);
      const state = await run(`
        document.getElementById('titleContinueBtn').click();
        document.getElementById('overlayPrimaryBtn').click();
        (() => {
          const state = window[Symbol.for('steeped-in-trouble')].game.state;
          return { phase: state.phase, round: state.round };
        })();
      `);
      assert.deepEqual(state, { phase: 'reading', round: JSON.parse(raw).state.round });
    }
    assert.equal(await run(`localStorage.getItem(${JSON.stringify(key)})`), raw);
    assert.equal(await run(`localStorage.getItem(${JSON.stringify(record)})`), sentinel);
    report.cases.push(label);
  }

  for (const profile of ['chromium', 'mini-drifters']) {
    const sibling = path.join(config, profile);
    assert.deepEqual(fs.readdirSync(sibling), ['fixture']);
    assert.equal(fs.readFileSync(path.join(sibling, 'fixture'), 'utf8'), profile);
  }
  report.preservedSiblingFixtures = ['chromium', 'mini-drifters'];
  return report;
}
