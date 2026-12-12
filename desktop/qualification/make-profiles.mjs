// Write the two realistic, non-default save profiles the Linux qualification
// seeds through the packaged runtimes. Values are produced by the game's own
// code (a real Schema 8 checkpoint from a simulated pot) and match the
// PROFILE_A / PROFILE_B fixtures of tests/unit/standaloneSaves.test.js.
//   node desktop/qualification/make-profiles.mjs A.json B.json
import { writeFileSync } from 'node:fs';
import { MODE_RECORDS_KEY, POT_KEY } from '../../src/storage/localProgress.js';
import { MODE_KEY, ONSCREEN_KEY, SETTINGS_KEY, SOUND_KEY } from '../../src/input/settings.js';
import { checkpointAfter } from '../../tests/support/checkpoints.js';

const GRAPHICS_KEY = 'steeped-in-trouble:graphics';
const records = (arcade, chill) => JSON.stringify({ schemaVersion: 1, modes: {
  chill: { plays: chill, bestScore: 4200 + chill, bestRound: 9, cups: 12, lastPlayed: '2026-12-10T18:22:05.123Z' },
  arcade: { plays: arcade, bestScore: 18750 + arcade, bestRound: 21, cups: 40, lastPlayed: '2026-12-11T20:01:44.900Z' },
} });
const potAfter = (round, seed) => JSON.stringify(checkpointAfter(round, { seed }).checkpoint);
const sorted = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)));

const profiles = {
  A: {
    [SETTINGS_KEY]: '{"touch":"classic","autoSteam":true}', [ONSCREEN_KEY]: 'hide', [SOUND_KEY]: 'on',
    [MODE_KEY]: 'chill', [GRAPHICS_KEY]: 'low', [MODE_RECORDS_KEY]: records(7, 3), [POT_KEY]: potAfter(8, 42),
  },
  B: {
    [SETTINGS_KEY]: '{"touch":"easy","autoSteam":true}', [SOUND_KEY]: 'off', [MODE_KEY]: 'arcade',
    [MODE_RECORDS_KEY]: records(11, 0), [POT_KEY]: potAfter(11, 7),
  },
};

const [fileA, fileB] = process.argv.slice(2);
if (!fileA || !fileB) throw new Error('usage: make-profiles.mjs A.json B.json');
writeFileSync(fileA, `${JSON.stringify({ label: 'A', entries: sorted(profiles.A) }, null, 2)}\n`);
writeFileSync(fileB, `${JSON.stringify({ label: 'B', entries: sorted(profiles.B) }, null, 2)}\n`);
