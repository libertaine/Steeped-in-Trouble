// Loaded only as the entry point of a disposable copy of a packaged archive
// (see prepare-probe.py). It runs the packaged main.cjs unchanged and reads or
// writes the game's own Local Storage through the game window, so the profile
// on disk is the one that runtime writes.
//
// STEEPED_PROBE_MODE
//   seed    the profile must be empty; write STEEPED_PROBE_PROFILE's entries,
//           reload, and check the game kept every value and offers to continue
//   verify  without writing anything, compare every entry with
//           STEEPED_PROBE_PROFILE, check settings took effect and resume the pot
//   dump    record the entries
// The report is written to STEEPED_PROBE_OUTPUT/profile-<mode>-<label>.json.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const mode = process.env.STEEPED_PROBE_MODE;
const label = process.env.STEEPED_PROBE_LABEL || 'run';
const output = process.env.STEEPED_PROBE_OUTPUT;
const profileFile = process.env.STEEPED_PROBE_PROFILE;
const PREFIX = 'steeped-in-trouble:';
const POT = 'steeped-in-trouble:pot-save';
const SOUND = 'steeped-in-trouble:sound';

let driving = false;
app.on('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', () => {
    if (driving || !win.webContents.getURL().startsWith('steeped://game/Steeped-in-Trouble/')) return;
    driving = true;
    probe(win.webContents).then((report) => {
      fs.writeFileSync(path.join(output, `profile-${mode}-${label}.json`), JSON.stringify(report, null, 2) + '\n');
      console.log(`profile probe ${mode} ${label}: PASS (${Object.keys(report.entries).length} entries)`);
      app.quit();
    }).catch((error) => {
      console.error(error);
      app.exit(1);
    });
  });
});
require('./main.cjs');

async function probe(contents) {
  const run = (source) => contents.executeJavaScript(source);
  const entries = () => run(`Object.fromEntries(Object.keys(localStorage)
    .filter((key) => key.startsWith(${JSON.stringify(PREFIX)})).sort()
    .map((key) => [key, localStorage.getItem(key)]))`);
  const reload = async () => {
    const loaded = new Promise((resolve) => contents.once('did-finish-load', resolve));
    contents.reload();
    await loaded;
  };
  const report = { mode, label, profile: app.getPath('userData'), runtime: process.versions.electron };
  const expected = profileFile ? JSON.parse(fs.readFileSync(profileFile, 'utf8')).entries : null;

  if (mode === 'seed') {
    assert.deepEqual(await entries(), {}, 'seeding needs an empty profile');
    for (const [key, value] of Object.entries(expected)) {
      await run(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)})`);
    }
    await reload();
  }

  report.entries = await entries();
  if (mode === 'seed' || mode === 'verify') {
    assert.deepEqual(report.entries, expected, 'every save entry is present and unchanged');
    if (expected[SOUND]) {
      const muted = await run("document.getElementById('titleSoundBtn').dataset.muted");
      assert.equal(muted, String(expected[SOUND] === 'off'), 'the stored sound setting is applied');
      report.soundMuted = muted;
    }
    if (expected[POT]) {
      assert.match(await run("document.getElementById('mainBtn').textContent"), /continue your pot/i);
      const saved = JSON.parse(expected[POT]);
      const resumed = await run(`(() => {
        document.getElementById('titleContinueBtn').click();
        document.getElementById('overlayPrimaryBtn').click();
        const state = window[Symbol.for('steeped-in-trouble')].game.state;
        return { phase: state.phase, round: state.round };
      })()`);
      assert.deepEqual(resumed, { phase: 'reading', round: saved.state.round }, 'the saved pot resumes');
      report.resumed = resumed;
      assert.deepEqual(await entries(), expected, 'resuming leaves the saves unchanged');
    }
  }
  return report;
}
