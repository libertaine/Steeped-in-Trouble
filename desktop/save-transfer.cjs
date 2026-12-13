'use strict';
// Steeped in Trouble offline edition: save export, transactional import and
// journal recovery.
//
// `storage` is the game origin's Local Storage, reached through a hidden window
// (desktop/main.cjs) or a test double: readAll(keys), setItem, removeItem, flush.
// `fs` is node:fs or a fault-injecting wrapper used by the tests.
//
// Import sequence (adapted from Mini Drifters DECK-R3D d127e2d, LICENSE.mini-drifters):
//   1. Read and validate the complete backup. Nothing changes if any part is invalid.
//   2. Compare with the current saves; existing saves are replaced only with --overwrite.
//   3. Write a pre-import backup of the current saves.
//   4. Durably write a journal holding the full pre-image and post-image ("prepared").
//   5. Apply the changes, flush, read back and verify.
//      Any failure restores the pre-image and verifies it.
//   6. Durably mark the journal "committed".
// On the next launch, recoverJournal() finishes the transaction from the journal:
// "prepared" restores the pre-image and "committed" re-applies the post-image,
// so a process interruption (such as SIGKILL or crash) at any point leaves either
// the old or the new saves, never a mixture. Writes use temp-file + fsync + rename
// for crash consistency; storage-device power-loss durability depends on OS/filesystem
// and Chromium LevelDB flush semantics beyond process-level testing.

const crypto = require('node:crypto');
const nodeFs = require('node:fs');
const path = require('node:path');
const saves = require('./saves.cjs');

const EXIT = Object.freeze({
  OK: 0,
  FAILED: 1,
  REFUSED: 2,
  BUSY: 3,
  INVALID: 4,
  RECOVERY: 5,
  EMPTY: 6,
});

class TransferError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'TransferError';
    this.exitCode = code;
  }
}

const NO_HARD_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'EXDEV', 'ENOSYS', 'EMLINK']);
const DIRECTORY_SYNC_UNSUPPORTED = new Set(['EISDIR', 'EPERM', 'EINVAL', 'ENOTSUP', 'EOPNOTSUPP', 'EBADF', 'EACCES']);

function explainFsError(error) {
  switch (error?.code) {
    case 'ENOSPC': case 'EDQUOT': return 'there is not enough free storage space';
    case 'EACCES': case 'EPERM': return 'permission was denied';
    case 'EROFS': return 'the location is read-only';
    case 'ENOENT': return 'the folder does not exist';
    case 'EEXIST': return 'the file already exists';
    case 'ELOOP': return 'the path is a symbolic link';
    default: return error?.code ? `${error.code}` : (error?.message ?? String(error));
  }
}

function syncDirectory(fs, dir) {
  let fd;
  try {
    fd = fs.openSync(dir, 'r');
    fs.fsyncSync(fd);
  } catch (error) {
    if (!DIRECTORY_SYNC_UNSUPPORTED.has(error.code)) throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function writeAll(fs, fd, text) {
  const data = Buffer.from(text, 'utf8');
  let offset = 0;
  while (offset < data.length) offset += fs.writeSync(fd, data, offset, data.length - offset);
  fs.fsyncSync(fd);
}

function writeExclusiveInPlace(fs, file, text) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    writeAll(fs, fd, text);
  } catch (error) {
    fs.closeSync(fd);
    try { fs.unlinkSync(file); } catch { /* the partial file is removed when possible */ }
    throw error;
  }
  fs.closeSync(fd);
}

/**
 * Write through a synced temporary sibling. `exclusive` never replaces an
 * existing file (hard link, or exclusive creation where links are unsupported).
 */
function writeFileDurable(fs, file, text, { exclusive = false } = {}) {
  const dir = path.dirname(file);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  let fd;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
    writeAll(fs, fd, text);
    fs.closeSync(fd);
    fd = undefined;
    if (exclusive) {
      try {
        fs.linkSync(tmp, file);
      } catch (error) {
        if (!NO_HARD_LINKS.has(error.code)) throw error;
        writeExclusiveInPlace(fs, file, text);
      }
      fs.unlinkSync(tmp);
    } else {
      fs.renameSync(tmp, file);
    }
    syncDirectory(fs, dir);
  } catch (error) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* already failing */ }
    }
    try { fs.unlinkSync(tmp); } catch { /* absent after rename or never created */ }
    throw error;
  }
}

function removeDurable(fs, file) {
  fs.unlinkSync(file);
  syncDirectory(fs, path.dirname(file));
}

/** Read a regular, non-symlinked, size-limited UTF-8 file. */
function readLimitedFile(fs, file, limit, label) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') throw new TransferError(EXIT.INVALID, `${label} not found: ${file}`);
    throw new TransferError(EXIT.FAILED, `Cannot read ${label.toLowerCase()} ${file}: ${explainFsError(error)}.`);
  }
  if (stat.isSymbolicLink()) throw new TransferError(EXIT.INVALID, `${label} ${file} is a symbolic link; refusing to follow it.`);
  if (!stat.isFile()) throw new TransferError(EXIT.INVALID, `${label} ${file} is not a regular file.`);
  if (stat.size === 0) throw new TransferError(EXIT.INVALID, `${label} ${file} is empty.`);
  if (stat.size > limit) throw new TransferError(EXIT.INVALID, `${label} ${file} is larger than the ${limit}-byte limit.`);
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
  let fd;
  try {
    fd = fs.openSync(file, flags);
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.size > limit) {
      throw new TransferError(EXIT.INVALID, `${label} ${file} changed while it was being read.`);
    }
    const buffer = Buffer.alloc(limit + 1);
    let length = 0;
    for (let n; (n = fs.readSync(fd, buffer, length, buffer.length - length, null)) > 0;) {
      length += n;
      if (length > limit) throw new TransferError(EXIT.INVALID, `${label} ${file} is larger than the ${limit}-byte limit.`);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length));
    } catch {
      throw new TransferError(EXIT.INVALID, `${label} ${file} is not UTF-8 text. The file is damaged or is not a save backup.`);
    }
  } catch (error) {
    if (error instanceof TransferError) throw error;
    if (error.code === 'ELOOP') throw new TransferError(EXIT.INVALID, `${label} ${file} is a symbolic link; refusing to follow it.`);
    throw new TransferError(EXIT.FAILED, `Cannot read ${label.toLowerCase()} ${file}: ${explainFsError(error)}.`);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function compactStamp(iso) {
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

async function verifyImage(storage, rules, image) {
  const after = saves.pickStored(rules, await storage.readAll(rules.keys));
  return rules.keys.filter((key) => (Object.prototype.hasOwnProperty.call(after, key) ? after[key] : null) !== image[key]);
}

async function applyImage(storage, rules, image) {
  const current = saves.pickStored(rules, await storage.readAll(rules.keys));
  const pending = rules.keys.filter((key) => (current[key] ?? null) !== image[key]);
  // Removals first so space is freed before values are written.
  pending.sort((a, b) => Number(image[a] !== null) - Number(image[b] !== null));
  for (const key of pending) {
    if (image[key] === null) await storage.removeItem(key);
    else await storage.setItem(key, image[key]);
  }
  await storage.flush();
  return verifyImage(storage, rules, image);
}

/**
 * Export the current saves to a new file. Never replaces an existing file and
 * never changes the saves.
 */
async function exportSaves({ storage, rules, destination, meta, now = () => new Date().toISOString(), fs = nodeFs }) {
  const file = path.resolve(destination);
  let parent;
  try {
    parent = fs.statSync(path.dirname(file));
  } catch (error) {
    throw new TransferError(EXIT.REFUSED, `Cannot export to ${file}: ${explainFsError(error)}.`);
  }
  if (!parent.isDirectory()) throw new TransferError(EXIT.REFUSED, `Cannot export to ${file}: its folder is not a directory.`);
  let exists = true;
  try { fs.lstatSync(file); } catch (error) { if (error.code === 'ENOENT') exists = false; else throw error; }
  if (exists) throw new TransferError(EXIT.REFUSED, `${file} already exists. Choose a new file name; existing backups are never replaced.`);

  const bundle = saves.createBundle(rules, await storage.readAll(rules.keys), { ...meta, exportedAt: now() });
  if (bundle.keyCount === 0) {
    throw new TransferError(EXIT.EMPTY, 'There are no Steeped in Trouble saves to export in this profile yet.');
  }
  const text = `${JSON.stringify(bundle, null, 2)}\n`;
  const check = saves.validateBundle(rules, JSON.parse(text));
  if (!check.ok) throw new TransferError(EXIT.FAILED, `Export self-check failed: ${check.errors.join(' ')}`);
  try {
    writeFileDurable(fs, file, text, { exclusive: true });
  } catch (error) {
    const code = error.code === 'EEXIST' ? EXIT.REFUSED : EXIT.FAILED;
    throw new TransferError(code, `Could not write ${file}: ${explainFsError(error)}. Your saves were not changed.`);
  }
  if (readLimitedFile(fs, file, saves.MAX_BUNDLE_BYTES, 'Backup') !== text) {
    throw new TransferError(EXIT.FAILED, `${file} did not read back identically. Do not rely on it; export again.`);
  }
  return { file, keyCount: bundle.keyCount, keys: Object.keys(bundle.keys), excluded: bundle.excluded ?? {}, sha256: bundle.sha256 };
}

/** Read and validate a backup without touching the saves. */
function readBundle(fs, rules, source) {
  const file = path.resolve(source);
  const text = readLimitedFile(fs, file, saves.MAX_BUNDLE_BYTES, 'Backup');
  let bundle;
  try {
    bundle = JSON.parse(text);
  } catch {
    throw new TransferError(EXIT.INVALID, `${file} is not valid JSON. The backup may be truncated or damaged.`);
  }
  const check = saves.validateBundle(rules, bundle);
  if (!check.ok) {
    const shown = check.errors.slice(0, 6).join(' ');
    const more = check.errors.length > 6 ? ` (${check.errors.length - 6} more problems)` : '';
    throw new TransferError(EXIT.INVALID, `${file} cannot be imported: ${shown}${more}`);
  }
  return { file, bundle };
}

/**
 * Replace the saves with a validated backup, transactionally.
 * @param {object} options
 * @param {boolean} [options.overwrite] allow existing saves to be replaced
 * @param {{ at(name: string): unknown }} [options.hooks] qualification checkpoints
 */
async function importSaves({
  storage, rules, source, overwrite = false, journalPath, backupDir, meta,
  now = () => new Date().toISOString(), fs = nodeFs, hooks = { at() {} },
}) {
  const { file, bundle } = readBundle(fs, rules, source);
  let journalExists = true;
  try { fs.lstatSync(journalPath); } catch (error) { if (error.code === 'ENOENT') journalExists = false; else throw error; }
  if (journalExists) {
    throw new TransferError(EXIT.RECOVERY, `An earlier import has not been finished (${journalPath}). Launch Steeped in Trouble once to complete it, then try again.`);
  }

  const plan = saves.planImport(rules, await storage.readAll(rules.keys), bundle.keys, { overwrite });
  if (plan.status === 'unchanged') {
    return { file, status: 'unchanged', keyCount: bundle.keyCount, backupFile: null, replaced: [] };
  }
  if (plan.status === 'conflict') {
    throw new TransferError(EXIT.REFUSED, `Importing ${file} would replace your existing saves (${plan.replaced.join(', ')}). Nothing was changed. Export a backup first if you want to keep them, then run the import again with --overwrite.`);
  }

  let backupFile = null;
  if (rules.keys.some((key) => plan.preImage[key] !== null)) {
    const stamp = now();
    const preBundle = saves.createBundle(rules, plan.preImage, { ...meta, exportedAt: stamp });
    if (preBundle.keyCount > 0) {
      try {
        fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
        backupFile = path.join(backupDir, `pre-import-${compactStamp(stamp)}-${crypto.randomBytes(3).toString('hex')}.json`);
        writeFileDurable(fs, backupFile, `${JSON.stringify(preBundle, null, 2)}\n`, { exclusive: true });
      } catch (error) {
        throw new TransferError(EXIT.FAILED, `Could not write a backup of the current saves to ${backupDir}: ${explainFsError(error)}. Nothing was changed.`);
      }
    }
  }

  const prepared = saves.createJournal(plan.preImage, plan.postImage, now());
  try {
    await hooks.at('before-journal');
    writeFileDurable(fs, journalPath, `${JSON.stringify(prepared)}\n`);
  } catch (error) {
    throw new TransferError(EXIT.FAILED, `Could not start the import (${explainFsError(error)}). Nothing was changed.`);
  }

  async function rollback(reason) {
    let mismatched;
    try {
      mismatched = await applyImage(storage, rules, plan.preImage);
    } catch (error) {
      mismatched = [`restore failed: ${error?.message ?? error}`];
    }
    if (mismatched.length === 0) {
      try {
        removeDurable(fs, journalPath);
      } catch {
        // The prepared journal restores the same pre-image again on next launch.
      }
      return new TransferError(EXIT.FAILED, `The import failed (${reason}). Your previous saves were restored and verified.`);
    }
    return new TransferError(EXIT.RECOVERY, `The import failed (${reason}) and the previous saves could not be restored yet. They are kept in ${journalPath} and will be restored the next time Steeped in Trouble starts.`);
  }

  try {
    await hooks.at('journal-written');
    let step = 0;
    for (const key of plan.changes) {
      if (plan.postImage[key] === null) await storage.removeItem(key);
      else await storage.setItem(key, plan.postImage[key]);
      await hooks.at(`applied-${++step}`);
    }
    await storage.flush();
    const mismatched = await verifyImage(storage, rules, plan.postImage);
    if (mismatched.length) throw new Error(`verification found different values for ${mismatched.join(', ')}`);
    await hooks.at('verified');
  } catch (error) {
    throw await rollback(error?.message ?? String(error));
  }

  try {
    writeFileDurable(fs, journalPath, `${JSON.stringify({ ...prepared, phase: 'committed' })}\n`);
  } catch (error) {
    throw await rollback(`the import could not be committed: ${explainFsError(error)}`);
  }
  await hooks.at('committed');
  return { file, status: 'imported', keyCount: bundle.keyCount, backupFile, replaced: plan.replaced };
}

/**
 * Finish an interrupted or committed import before the game or a transfer uses
 * the saves. Returns null when there is no journal.
 */
async function recoverJournal({ storage, rules, journalPath, fs = nodeFs, hooks = { at() {} } }) {
  let present = true;
  try { fs.lstatSync(journalPath); } catch (error) { if (error.code === 'ENOENT') present = false; else throw error; }
  if (!present) return null;
  const text = readLimitedFile(fs, journalPath, saves.MAX_JOURNAL_BYTES, 'Import journal');
  let journal;
  try {
    journal = JSON.parse(text);
  } catch {
    throw new TransferError(EXIT.RECOVERY, `The save import journal ${journalPath} is damaged. Your saves were not changed by this launch. Move the damaged journal aside first (for example: mv -- "${journalPath}" "${journalPath}.damaged"), then launch the game or restore a backup with --import-saves=FILE --overwrite.`);
  }
  const check = saves.validateJournal(rules, journal);
  if (!check.ok) {
    throw new TransferError(EXIT.RECOVERY, `The save import journal ${journalPath} cannot be used (${check.errors.slice(0, 3).join(' ')}). Your saves were not changed by this launch. Move the damaged journal aside first (for example: mv -- "${journalPath}" "${journalPath}.damaged"), then launch the game or restore a backup with --import-saves=FILE --overwrite.`);
  }
  const image = journal.phase === 'committed' ? journal.postImage : journal.preImage;
  await hooks.at('recovery-start');
  const mismatched = await applyImage(storage, rules, image);
  if (mismatched.length) {
    throw new TransferError(EXIT.RECOVERY, `The interrupted save import could not be ${journal.phase === 'committed' ? 'completed' : 'rolled back'} (${mismatched.join(', ')}). The journal is kept at ${journalPath}.`);
  }
  await hooks.at('recovery-applied');
  let cleanupError = null;
  try {
    removeDurable(fs, journalPath);
  } catch (error) {
    cleanupError = explainFsError(error);
  }
  return { phase: journal.phase, restored: journal.phase === 'committed' ? 'imported saves' : 'previous saves', cleanupError };
}

module.exports = {
  EXIT,
  TransferError,
  exportSaves,
  importSaves,
  readBundle,
  recoverJournal,
  writeFileDurable,
};
