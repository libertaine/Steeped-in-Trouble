// Offline edition save export/import (desktop/saves.cjs, desktop/save-transfer.cjs).
// Storage is a Local Storage double; files are real, in a disposable folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as checkpoint from '../../src/core/checkpoint.js';
import * as progress from '../../src/storage/localProgress.js';
import * as settings from '../../src/input/settings.js';
import { checkpointAfter } from '../support/checkpoints.js';
import legacy025 from '../fixtures/pot-0.25.0.json';
import legacy0271 from '../fixtures/pot-0.27.1.json';

const require = createRequire(import.meta.url);
const saves = require('../../desktop/saves.cjs');
const transfer = require('../../desktop/save-transfer.cjs');
const { EXIT } = transfer;

const game = { ...checkpoint, ...progress, ...settings };
const rules = saves.createSaveRules(game);
const meta = { gameVersion: '0.29.0', edition: 'standalone-linux-x64' };
const K = {
  controls: settings.SETTINGS_KEY, onScreen: settings.ONSCREEN_KEY, sound: settings.SOUND_KEY,
  mode: settings.MODE_KEY, graphics: saves.GRAPHICS_KEY, records: progress.MODE_RECORDS_KEY, pot: progress.POT_KEY,
};

const records = (arcade, chill) => JSON.stringify({ schemaVersion: 1, modes: {
  chill: { plays: chill, bestScore: 4200 + chill, bestRound: 9, cups: 12, lastPlayed: '2026-12-10T18:22:05.123Z' },
  arcade: { plays: arcade, bestScore: 18750 + arcade, bestRound: 21, cups: 40, lastPlayed: '2026-12-11T20:01:44.900Z' },
} });
const potAfter = (round, seed) => JSON.stringify(checkpointAfter(round, { seed }).checkpoint);
// A realistic non-default profile, written in the game's own formats.
const PROFILE_A = Object.freeze({
  [K.controls]: '{"touch":"classic","autoSteam":true}', [K.onScreen]: 'hide', [K.sound]: 'on',
  [K.mode]: 'chill', [K.graphics]: 'low', [K.records]: records(7, 3), [K.pot]: potAfter(8, 42),
});
const PROFILE_B = Object.freeze({
  [K.controls]: '{"touch":"easy","autoSteam":true}', [K.sound]: 'off', [K.mode]: 'arcade',
  [K.records]: records(11, 0), [K.pot]: potAfter(11, 7),
});

function createStorage(initial = {}, { failSet } = {}) {
  const data = new Map(Object.entries(initial));
  let sets = 0;
  const storage = {
    data, dead: false,
    check() { if (storage.dead) throw new Error('the process has stopped'); },
    async readAll(keys) { storage.check(); return Object.fromEntries(keys.filter((k) => data.has(k)).map((k) => [k, data.get(k)])); },
    async setItem(key, value) {
      storage.check();
      const error = failSet?.(key, ++sets);
      if (error) throw error;
      data.set(key, String(value));
    },
    async removeItem(key) { storage.check(); data.delete(key); },
    async flush() { storage.check(); },
    snapshot() { return Object.fromEntries([...data].sort(([a], [b]) => (a < b ? -1 : 1))); },
  };
  return storage;
}
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
const fsError = (code) => Object.assign(new Error(`${code}: simulated`), { code });

/** node:fs with injected failures: each rule returns an error to throw or nothing. */
function faultyFs(...faults) {
  const state = { dead: false };
  const proxy = new Proxy(fs, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value !== 'function') return value;
      return (...args) => {
        if (state.dead) throw fsError('EIO');
        for (const fault of faults) {
          const error = fault(prop, args);
          if (error) throw error;
        }
        return value.apply(target, args);
      };
    },
  });
  return { fs: proxy, state };
}

let dir;
let journalPath;
let backupDir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steeped-saves-'));
  journalPath = path.join(dir, 'profile', 'steeped-save-import-journal.json');
  backupDir = path.join(dir, 'profile', 'save-backups');
  fs.mkdirSync(path.dirname(journalPath));
});
afterEach(() => {
  fs.chmodSync(dir, 0o700);
  fs.rmSync(dir, { recursive: true, force: true });
});

const file = (name) => path.join(dir, name);
const exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const leftovers = (folder) => fs.readdirSync(folder).filter((name) => name.endsWith('.tmp'));
async function exportTo(storage, name = 'backup.json', extra = {}) {
  return transfer.exportSaves({ storage, rules, destination: file(name), meta, ...extra });
}
async function importFrom(storage, name, extra = {}) {
  return transfer.importSaves({ storage, rules, source: file(name), journalPath, backupDir, meta, ...extra });
}
async function expectCode(promise, code, pattern) {
  const error = await promise.then(() => null, (e) => e);
  expect(error, 'expected the operation to fail').toBeInstanceOf(transfer.TransferError);
  expect(error.exitCode, error.message).toBe(code);
  if (pattern) expect(error.message).toMatch(pattern);
  return error;
}
function writeBundle(name, mutate = (b) => b, raw) {
  const bundle = saves.createBundle(rules, PROFILE_A, { ...meta, exportedAt: '2026-12-12T00:00:00.000Z' });
  fs.writeFileSync(file(name), raw ?? `${JSON.stringify(mutate(structuredClone(bundle)), null, 2)}\n`);
}
/** A symbolic link where one can be created, otherwise (unprivileged Windows) a directory junction. */
function linkAt(linkPath, targetFile) {
  try {
    fs.symlinkSync(targetFile, linkPath);
  } catch {
    const folder = `${targetFile}.folder`;
    fs.mkdirSync(folder);
    fs.symlinkSync(folder, linkPath, 'junction');
  }
  expect(fs.lstatSync(linkPath).isSymbolicLink()).toBe(true);
}
const resign = (b) => { b.keyCount = Object.keys(b.keys).length; b.sha256 = saves.digestEntries(b.keys); return b; };

describe('save rules', () => {
  it('cover every Steeped in Trouble storage key the game writes', () => {
    expect(rules.keys).toEqual(Object.values(K).sort());
    const main = fs.readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
    expect(main).toContain(`const QUALITY_KEY = '${saves.GRAPHICS_KEY}';`);
    const found = new Set();
    for (const entry of fs.readdirSync(new URL('../../src/', import.meta.url), { recursive: true })) {
      if (!entry.endsWith('.js') || entry.startsWith('dev')) continue;
      const text = fs.readFileSync(new URL(`../../src/${entry.replaceAll('\\', '/')}`, import.meta.url), 'utf8');
      for (const [, key] of text.matchAll(/'(steeped-in-trouble:[a-z-]+)'/g)) found.add(key);
    }
    expect([...found].sort()).toEqual(rules.keys);
  });

  it('accept the realistic profile and supported legacy checkpoints', () => {
    for (const [key, value] of Object.entries({ ...PROFILE_A, ...PROFILE_B })) expect(rules.problem(key, value)).toBeNull();
    expect(JSON.parse(PROFILE_A[K.pot]).schemaVersion).toBe(checkpoint.POT_SCHEMA_VERSION);
    const legacy = [...Object.values(legacy025.checkpoints), ...Object.values(legacy0271.checkpoints)];
    expect(new Set(legacy.map((pot) => pot.schemaVersion))).toEqual(new Set([6, 7]));
    for (const pot of legacy) expect(rules.problem(K.pot, JSON.stringify(pot))).toBeNull();
  });

  it.each([
    [K.sound, 'loud', /unknown value/], [K.mode, 'hard', /unknown value/], [K.graphics, '', /unknown value/],
    [K.onScreen, 'SHOW', /unknown value/], [K.controls, '{"touch":"easy","extra":1}', /unknown control/],
    [K.controls, '[]', /not a control/], [K.controls, '{"autoSteam":"yes"}', /Auto Steam/],
    [K.records, '{"schemaVersion":2,"modes":{}}', /newer than this version/], [K.records, '{}', /damaged/],
    [K.pot, '{"schemaVersion":9,"state":{}}', /checkpoint schema 9, newer/], [K.pot, '{"schemaVersion":0}', /no recognised/],
    [K.pot, '{"schemaVersion":8,"state":{}}', /damaged or incomplete/], [K.pot, '{oops', /not valid JSON/],
    ['steeped-in-trouble:unknown', 'x', /not a Steeped in Trouble save entry/], [K.sound, 7, /not a stored text/],
  ])('reject %s = %s', (key, value, reason) => {
    expect(rules.problem(key, value)).toMatch(reason);
  });
});

describe('export', () => {
  it('writes every non-default entry byte for byte and leaves the saves unchanged', async () => {
    const storage = createStorage(PROFILE_A);
    const result = await exportTo(storage);
    expect(result.keyCount).toBe(7);
    const bundle = JSON.parse(fs.readFileSync(result.file, 'utf8'));
    expect(bundle).toMatchObject({ format: 'steeped-in-trouble-saves', formatVersion: 1, gameVersion: '0.29.0',
      schemas: { checkpoint: 8, modeRecords: 1 }, keyCount: 7 });
    expect(bundle.keys).toEqual(PROFILE_A);
    expect(bundle.sha256).toBe(result.sha256);
    expect(storage.snapshot()).toEqual(sorted(PROFILE_A));
    expect(leftovers(dir)).toEqual([]);
  });

  it('never replaces an existing file', async () => {
    fs.writeFileSync(file('backup.json'), 'keep me');
    await expectCode(exportTo(createStorage(PROFILE_A)), EXIT.REFUSED, /already exists/);
    expect(fs.readFileSync(file('backup.json'), 'utf8')).toBe('keep me');
  });

  it('refuses a missing folder and reports an empty profile', async () => {
    await expectCode(exportTo(createStorage(PROFILE_A), 'missing/backup.json'), EXIT.REFUSED, /does not exist/);
    await expectCode(exportTo(createStorage({})), EXIT.EMPTY, /no Steeped in Trouble saves/);
    expect(exists(file('backup.json'))).toBe(false);
  });

  it('leaves out stored values the game cannot use and says so', async () => {
    const storage = createStorage({ ...PROFILE_A, [K.pot]: '{"schemaVersion":8,"state":{}}' });
    const result = await exportTo(storage);
    expect(result.excluded).toEqual({ [K.pot]: expect.stringMatching(/damaged/) });
    expect(Object.keys(JSON.parse(fs.readFileSync(result.file, 'utf8')).keys)).not.toContain(K.pot);
  });

  it.each(['ENOSPC', 'EACCES', 'EROFS'])('fails cleanly on %s without a partial backup', async (code) => {
    const { fs: broken } = faultyFs((op) => (op === 'writeSync' ? fsError(code) : null));
    await expectCode(exportTo(createStorage(PROFILE_A), 'backup.json', { fs: broken }), EXIT.FAILED, /not changed/);
    expect(fs.readdirSync(dir)).toEqual(['profile']);
  });

  it('falls back to exclusive creation where hard links are unsupported (FAT/exFAT)', async () => {
    const { fs: noLinks } = faultyFs((op) => (op === 'linkSync' ? fsError('EPERM') : null));
    const result = await exportTo(createStorage(PROFILE_A), 'backup.json', { fs: noLinks });
    expect(JSON.parse(fs.readFileSync(result.file, 'utf8')).keys).toEqual(PROFILE_A);
    expect(leftovers(dir)).toEqual([]);
  });
});

describe('import', () => {
  it('round-trips into an empty profile and finishes the committed journal on the next launch', async () => {
    await exportTo(createStorage(PROFILE_A));
    const target = createStorage({});
    const result = await importFrom(target, 'backup.json');
    expect(result).toMatchObject({ status: 'imported', keyCount: 7, backupFile: null });
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(JSON.parse(fs.readFileSync(journalPath, 'utf8')).phase).toBe('committed');
    const recovered = await transfer.recoverJournal({ storage: target, rules, journalPath });
    expect(recovered).toMatchObject({ phase: 'committed', cleanupError: null });
    expect(exists(journalPath)).toBe(false);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(await transfer.recoverJournal({ storage: target, rules, journalPath })).toBeNull();
  });

  it('refuses to replace existing saves without --overwrite and changes nothing', async () => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    await expectCode(importFrom(target, 'backup.json'), EXIT.REFUSED, /would replace your existing saves.*--overwrite/s);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath) || exists(backupDir)).toBe(false);
  });

  it('replaces the complete save set with --overwrite after backing up the previous saves', async () => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    const result = await importFrom(target, 'backup.json', { overwrite: true });
    expect(target.snapshot()).toEqual(sorted(PROFILE_B));
    expect(result.replaced.sort()).toEqual(Object.keys(PROFILE_A).sort());
    expect(JSON.parse(fs.readFileSync(result.backupFile, 'utf8')).keys).toEqual(sorted(PROFILE_A));
    // The pre-import backup is itself importable.
    const restore = await transfer.importSaves({ storage: target, rules, source: result.backupFile,
      journalPath: `${journalPath}.2`, backupDir, meta, overwrite: true });
    expect(restore.status).toBe('imported');
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
  });

  it('adds entries to a partial profile without --overwrite when nothing existing changes', async () => {
    await exportTo(createStorage(PROFILE_A));
    const subset = { [K.sound]: PROFILE_A[K.sound], [K.mode]: PROFILE_A[K.mode] };
    const target = createStorage(subset);
    expect((await importFrom(target, 'backup.json')).replaced).toEqual([]);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
  });

  it('does nothing when the saves already match', async () => {
    await exportTo(createStorage(PROFILE_A));
    const result = await importFrom(createStorage(PROFILE_A), 'backup.json');
    expect(result.status).toBe('unchanged');
    expect(exists(journalPath) || exists(backupDir)).toBe(false);
  });

  const invalid = [
    ['missing backup', () => {}, /not found/],
    ['empty backup', () => fs.writeFileSync(file('b.json'), ''), /is empty/],
    ['malformed JSON', () => writeBundle('b.json', null, '{"format": "steeped-in-trouble-saves", '), /not valid JSON/],
    ['invalid UTF-8', () => fs.writeFileSync(file('b.json'), Buffer.from([0x7b, 0xff, 0xfe, 0x7d])), /not UTF-8/],
    ['JSON that is not an object', () => writeBundle('b.json', null, '[1,2,3]'), /not a save backup/],
    ['another program\'s file', () => writeBundle('b.json', (b) => ({ ...b, format: 'mini-drifters-saves-v1' })), /not a Steeped in Trouble save backup/],
    ['a future format', () => writeBundle('b.json', (b) => ({ ...b, formatVersion: 2 })), /newer version/],
    ['a future checkpoint schema', () => writeBundle('b.json', (b) => resign({ ...b,
      keys: { ...b.keys, [K.pot]: JSON.stringify({ ...JSON.parse(b.keys[K.pot]), schemaVersion: 9 }) } })), /schema 9, newer/],
    ['future schema metadata', () => writeBundle('b.json', (b) => ({ ...b, schemas: { checkpoint: 9, modeRecords: 1 } })), /newer than this version/],
    ['missing keys', () => writeBundle('b.json', (b) => { delete b.keys; return b; }), /missing its "keys"/],
    ['missing checksum', () => writeBundle('b.json', (b) => { delete b.sha256; return b; }), /missing its "sha256"/],
    ['missing format version', () => writeBundle('b.json', (b) => { delete b.formatVersion; return b; }), /"formatVersion"/],
    ['an unexpected field', () => writeBundle('b.json', (b) => ({ ...b, script: 'rm -rf ~' })), /unexpected field/],
    ['an unknown entry', () => writeBundle('b.json', (b) => resign({ ...b, keys: { ...b.keys, 'other-game:save': '1' } })), /unexpected entry/],
    ['a traversal-shaped entry', () => writeBundle('b.json', (b) => resign({ ...b, keys: { ...b.keys, '../../.config/autostart/x': '1' } })), /unexpected entry/],
    ['a __proto__ entry', () => writeBundle('b.json', null,
      JSON.stringify(resign(saves.createBundle(rules, PROFILE_A, { ...meta, exportedAt: 'x' }))).replace('"keys":{', '"keys":{"__proto__":"x",')), /unexpected entry|checksum/],
    ['a non-text value', () => writeBundle('b.json', (b) => resign({ ...b, keys: { ...b.keys, [K.sound]: true } })), /not a stored text/],
    ['a damaged checkpoint', () => writeBundle('b.json', (b) => resign({ ...b, keys: { ...b.keys, [K.pot]: '{"schemaVersion":8}' } })), /damaged or incomplete/],
    ['no saved data', () => writeBundle('b.json', (b) => resign({ ...b, keys: {} })), /no saved data/],
    ['a checksum mismatch', () => writeBundle('b.json', (b) => ({ ...b, keys: { ...b.keys, [K.mode]: 'arcade' } })), /checksum does not match/],
    ['an entry count mismatch', () => writeBundle('b.json', (b) => ({ ...b, keyCount: 3 })), /entry count/],
    ['truncation', () => writeBundle('b.json', null, fs.readFileSync(file('good.json'), 'utf8').slice(0, -40)), /not valid JSON/],
    ['an oversized file', () => fs.writeFileSync(file('b.json'), Buffer.alloc(saves.MAX_BUNDLE_BYTES + 1, 32)), /larger than/],
    ['a directory', () => fs.mkdirSync(file('b.json')), /not a regular file/],
  ];
  it.each(invalid)('rejects %s and leaves the saves untouched', async (_label, make, pattern) => {
    writeBundle('good.json');
    make();
    const target = createStorage(PROFILE_B);
    await expectCode(importFrom(target, 'b.json', { overwrite: true }), EXIT.INVALID, pattern);
    expect(target.snapshot()).toEqual(sorted(PROFILE_B));
    expect(exists(journalPath) || exists(backupDir)).toBe(false);
  });

  it('refuses a symbolic link instead of following it', async () => {
    writeBundle('real.json');
    linkAt(file('b.json'), file('real.json'));
    const target = createStorage(PROFILE_B);
    await expectCode(importFrom(target, 'b.json', { overwrite: true }), EXIT.INVALID, /symbolic link/);
    expect(target.snapshot()).toEqual(sorted(PROFILE_B));
  });

  const points = ['before-journal', 'journal-written', 'applied-1', 'applied-4', 'applied-7', 'verified', 'committed'];
  it.each(points)('recovers deterministically after an interruption at %s', async (point) => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    const { fs: crashing, state } = faultyFs();
    const hooks = { at(name) { if (name === point) { target.dead = true; state.dead = true; throw new Error('process interrupted'); } } };
    const failure = await importFrom(target, 'backup.json', { overwrite: true, fs: crashing, hooks }).then(() => null, (e) => e);
    expect(failure).not.toBeNull();
    // Relaunch on the same disk and storage.
    target.dead = false;
    const recovered = await transfer.recoverJournal({ storage: target, rules, journalPath });
    const expected = point === 'committed' ? PROFILE_B : PROFILE_A;
    expect(target.snapshot()).toEqual(sorted(expected));
    expect(recovered?.phase ?? null).toBe(point === 'before-journal' ? null : point === 'committed' ? 'committed' : 'prepared');
    expect(exists(journalPath)).toBe(false);
  });

  it('rolls back when storage runs out of space mid-import', async () => {
    await exportTo(createStorage(PROFILE_B));
    const quota = Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
    const target = createStorage(PROFILE_A, { failSet: (_key, n) => (n === 2 ? quota : null) });
    await expectCode(importFrom(target, 'backup.json', { overwrite: true }), EXIT.FAILED, /quota.*restored and verified/s);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath)).toBe(false);
  });

  it('keeps the journal when the rollback itself fails, and the next launch restores', async () => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A, { failSet: (_key, n) => (n >= 2 ? fsError('EIO') : null) });
    await expectCode(importFrom(target, 'backup.json', { overwrite: true }), EXIT.RECOVERY, /next time Steeped in Trouble starts/);
    expect(exists(journalPath)).toBe(true);
    const healthy = createStorage(Object.fromEntries(target.data));
    await transfer.recoverJournal({ storage: healthy, rules, journalPath });
    expect(healthy.snapshot()).toEqual(sorted(PROFILE_A));
  });

  it.each(['ENOSPC', 'EACCES'])('changes nothing when the journal cannot be written (%s)', async (code) => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    const { fs: broken } = faultyFs((op, args) => (op === 'openSync' && String(args[0]).includes('journal') ? fsError(code) : null));
    await expectCode(importFrom(target, 'backup.json', { overwrite: true, fs: broken }), EXIT.FAILED, /Nothing was changed/);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath)).toBe(false);
  });

  it('rolls back when the commit cannot be recorded', async () => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    let renames = 0;
    const { fs: broken } = faultyFs((op, args) => (op === 'renameSync' && String(args[1]) === journalPath && ++renames === 2
      ? fsError('ENOSPC') : null));
    await expectCode(importFrom(target, 'backup.json', { overwrite: true, fs: broken }), EXIT.FAILED, /could not be committed.*restored/s);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath)).toBe(false);
  });

  it('changes nothing when the previous saves cannot be backed up', async () => {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    const { fs: broken } = faultyFs((op, args) => (op === 'mkdirSync' && String(args[0]) === backupDir ? fsError('EACCES') : null));
    await expectCode(importFrom(target, 'backup.json', { overwrite: true, fs: broken }), EXIT.FAILED, /Nothing was changed/);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath)).toBe(false);
  });

  it('will not start while an earlier import is unfinished', async () => {
    await exportTo(createStorage(PROFILE_B));
    fs.writeFileSync(journalPath, '{}');
    const target = createStorage(PROFILE_A);
    await expectCode(importFrom(target, 'backup.json', { overwrite: true }), EXIT.RECOVERY, /has not been finished/);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
  });
});

describe('journal recovery', () => {
  async function preparedJournal() {
    await exportTo(createStorage(PROFILE_B));
    const target = createStorage(PROFILE_A);
    const hooks = { at(name) { if (name === 'applied-2') { target.dead = true; throw new Error('stop'); } } };
    await importFrom(target, 'backup.json', { overwrite: true, hooks }).catch(() => {});
    target.dead = false;
    return target;
  }

  it('retries cleanup when the journal cannot be removed', async () => {
    const target = await preparedJournal();
    const { fs: stuck } = faultyFs((op, args) => (op === 'unlinkSync' && String(args[0]) === journalPath ? fsError('EACCES') : null));
    const first = await transfer.recoverJournal({ storage: target, rules, journalPath, fs: stuck });
    expect(first.cleanupError).toMatch(/permission/);
    expect(target.snapshot()).toEqual(sorted(PROFILE_A));
    expect(exists(journalPath)).toBe(true);
    const second = await transfer.recoverJournal({ storage: target, rules, journalPath });
    expect(second.cleanupError).toBeNull();
    expect(exists(journalPath)).toBe(false);
  });

  it.each([
    ['damaged', (text) => text.slice(0, 30)],
    ['tampered', (text) => text.replace('"prepared"', '"committed"').replace(/"sha256":"[0-9a-f]+"/, '"sha256":"' + '0'.repeat(64) + '"')],
    ['an unknown phase', (text) => text.replace('"prepared"', '"applied"')],
  ])('refuses a %s journal and changes nothing', async (_label, edit) => {
    const target = await preparedJournal();
    const partial = target.snapshot();
    fs.writeFileSync(journalPath, edit(fs.readFileSync(journalPath, 'utf8')));
    await expectCode(
      transfer.recoverJournal({ storage: target, rules, journalPath }),
      EXIT.RECOVERY,
      /Move the damaged journal aside first.*mv -- .*--import-saves=FILE --overwrite/s,
    );
    expect(target.snapshot()).toEqual(partial);
    expect(exists(journalPath)).toBe(true);
  });

  it('refuses a symbolic-link journal', async () => {
    fs.writeFileSync(file('elsewhere.json'), '{}');
    linkAt(journalPath, file('elsewhere.json'));
    await expectCode(transfer.recoverJournal({ storage: createStorage(PROFILE_A), rules, journalPath }), EXIT.INVALID, /symbolic link/);
  });
});
