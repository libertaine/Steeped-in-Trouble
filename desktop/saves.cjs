'use strict';
// Steeped in Trouble offline edition: save backup format, validation and planning.
//
// Export and import cover the seven `steeped-in-trouble:*` Local Storage entries
// of the steeped://game origin, which hold every setting, record and checkpoint
// the game keeps. Stored values are copied byte for byte. Every value is checked
// with the game's own validators (save-validators.cjs, built from src/), so an
// import is refused before anything changes if the game could not use it.
//
// The pre-image journal, compensating rollback and verification design is
// adapted from Mini Drifters DECK-R3D (d127e2d2ad37ff734573387e8514ad2abc1658cd)
// desktop/policy.cjs. See LICENSE.mini-drifters.

const crypto = require('node:crypto');

const BUNDLE_FORMAT = 'steeped-in-trouble-saves';
const BUNDLE_FORMAT_VERSION = 1;
const JOURNAL_FORMAT = 'steeped-in-trouble-save-journal';
const JOURNAL_FORMAT_VERSION = 1;
const MAX_BUNDLE_BYTES = 1024 * 1024;
const MAX_JOURNAL_BYTES = 4 * 1024 * 1024;
const MAX_VALUE_BYTES = 256 * 1024;
const MAX_TEXT_FIELD = 200;
// src/main.js keeps this key private (QUALITY_KEY); tests/unit/standaloneSaves.test.js
// checks that the two stay identical.
const GRAPHICS_KEY = 'steeped-in-trouble:graphics';

const BUNDLE_REQUIRED = ['format', 'formatVersion', 'keyCount', 'keys', 'sha256'];
const BUNDLE_OPTIONAL = ['game', 'gameVersion', 'edition', 'exportedAt', 'schemas', 'excluded'];
const JOURNAL_FIELDS = ['format', 'formatVersion', 'phase', 'startedAt', 'preImage', 'postImage', 'sha256'];
const JOURNAL_PHASES = ['prepared', 'committed'];

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const bytes = (text) => Buffer.byteLength(text, 'utf8');
const shortText = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_TEXT_FIELD;

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Canonical form: keys in code-point order, values unchanged. */
function canonical(entries) {
  const ordered = {};
  for (const key of Object.keys(entries).sort()) ordered[key] = entries[key];
  return JSON.stringify(ordered);
}

function digestEntries(entries) {
  return sha256(canonical(entries));
}

function parseJson(raw) {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

/**
 * Bind the save rules to the game's validators.
 * @param {object} game the exports of save-validators.cjs (or the same src/ modules)
 */
function createSaveRules(game) {
  for (const name of ['SOUND_KEY', 'MODE_KEY', 'ONSCREEN_KEY', 'SETTINGS_KEY', 'MODE_RECORDS_KEY', 'POT_KEY']) {
    if (typeof game?.[name] !== 'string' || !game[name].startsWith('steeped-in-trouble:')) {
      throw new Error(`Save validators are missing ${name}`);
    }
  }
  if (typeof game.migrateCheckpoint !== 'function' || typeof game.validateModeRecords !== 'function'
    || !Number.isSafeInteger(game.POT_SCHEMA_VERSION) || !Number.isSafeInteger(game.MODE_RECORD_SCHEMA_VERSION)) {
    throw new Error('Save validators are incomplete');
  }
  const scalar = {
    [game.SOUND_KEY]: ['on', 'off'],
    [game.MODE_KEY]: ['chill', 'arcade'],
    [GRAPHICS_KEY]: ['low', 'high'],
    [game.ONSCREEN_KEY]: ['auto', 'show', 'hide'],
  };

  function controls(value) {
    if (!isPlainObject(value)) return 'is not a control settings object';
    for (const key of Object.keys(value)) {
      if (key !== 'touch' && key !== 'autoSteam') return `has an unknown control setting (${key.slice(0, 40)})`;
    }
    if (own(value, 'touch') && value.touch !== 'easy' && value.touch !== 'classic') return 'has an unknown touch layout';
    if (own(value, 'autoSteam') && typeof value.autoSteam !== 'boolean') return 'has an invalid Auto Steam setting';
    return null;
  }

  function records(value) {
    if (isPlainObject(value) && Number.isSafeInteger(value.schemaVersion)
      && value.schemaVersion > game.MODE_RECORD_SCHEMA_VERSION) {
      return `uses mode record schema ${value.schemaVersion}, newer than this version supports (${game.MODE_RECORD_SCHEMA_VERSION})`;
    }
    return game.validateModeRecords(value) ? null : 'is damaged or incomplete (mode records)';
  }

  function checkpoint(value) {
    if (!isPlainObject(value)) return 'is not a checkpoint';
    const schema = value.schemaVersion;
    if (!Number.isSafeInteger(schema) || schema < 1) return 'has no recognised checkpoint schema';
    if (schema > game.POT_SCHEMA_VERSION) {
      return `uses checkpoint schema ${schema}, newer than this version supports (${game.POT_SCHEMA_VERSION})`;
    }
    return game.migrateCheckpoint(value) ? null : `is damaged or incomplete (checkpoint schema ${schema})`;
  }

  const structured = {
    [game.SETTINGS_KEY]: controls,
    [game.MODE_RECORDS_KEY]: records,
    [game.POT_KEY]: checkpoint,
  };
  const keys = Object.freeze([...Object.keys(scalar), ...Object.keys(structured)].sort());

  /** @returns {string|null} why the stored value is unusable, or null */
  function problem(key, raw) {
    if (!keys.includes(key)) return 'is not a Steeped in Trouble save entry';
    if (typeof raw !== 'string') return 'is not a stored text value';
    if (bytes(raw) > MAX_VALUE_BYTES) return `is larger than ${MAX_VALUE_BYTES} bytes`;
    if (own(scalar, key)) return scalar[key].includes(raw) ? null : 'has an unknown value';
    const parsed = parseJson(raw);
    if (!parsed.ok) return 'is not valid JSON';
    return structured[key](parsed.value);
  }

  return Object.freeze({
    keys,
    problem,
    schemas: Object.freeze({ checkpoint: game.POT_SCHEMA_VERSION, modeRecords: game.MODE_RECORD_SCHEMA_VERSION }),
  });
}

function describe(key, reason) {
  return `${key} ${reason}`;
}

/** Keep only allow-listed string values. */
function pickStored(rules, stored) {
  const out = {};
  for (const key of rules.keys) {
    if (stored && own(stored, key) && typeof stored[key] === 'string') out[key] = stored[key];
  }
  return out;
}

/**
 * Build a backup of the current saves. Unusable stored values are left out and
 * listed in `excluded`, because the game ignores them too.
 */
function createBundle(rules, stored, { gameVersion, edition, exportedAt }) {
  const keys = {};
  const excluded = {};
  for (const [key, value] of Object.entries(pickStored(rules, stored))) {
    const reason = rules.problem(key, value);
    if (reason) excluded[key] = reason;
    else keys[key] = value;
  }
  const bundle = {
    format: BUNDLE_FORMAT,
    formatVersion: BUNDLE_FORMAT_VERSION,
    game: 'Steeped in Trouble',
    gameVersion,
    edition,
    exportedAt,
    schemas: { ...rules.schemas },
    keyCount: Object.keys(keys).length,
    keys,
  };
  if (Object.keys(excluded).length) bundle.excluded = excluded;
  bundle.sha256 = digestEntries(keys);
  return bundle;
}

/**
 * Validate a complete parsed backup. Nothing is partially accepted.
 * @returns {{ ok: boolean, errors: string[], future: boolean }}
 */
function validateBundle(rules, bundle) {
  const errors = [];
  let future = false;
  if (!isPlainObject(bundle)) return { ok: false, errors: ['The file is not a save backup (expected a JSON object).'], future };
  if (bundle.format !== BUNDLE_FORMAT) {
    return { ok: false, errors: ['The file is not a Steeped in Trouble save backup.'], future };
  }
  for (const field of BUNDLE_REQUIRED) {
    if (!own(bundle, field)) errors.push(`The backup is missing its "${field}" field.`);
  }
  for (const field of Object.keys(bundle)) {
    if (!BUNDLE_REQUIRED.includes(field) && !BUNDLE_OPTIONAL.includes(field)) {
      errors.push(`The backup has an unexpected field (${String(field).slice(0, 40)}).`);
    }
  }
  if (own(bundle, 'formatVersion')) {
    if (!Number.isSafeInteger(bundle.formatVersion) || bundle.formatVersion < 1) {
      errors.push('The backup has an invalid format version.');
    } else if (bundle.formatVersion > BUNDLE_FORMAT_VERSION) {
      future = true;
      errors.push(`The backup uses format version ${bundle.formatVersion}, created by a newer version of Steeped in Trouble. Update the game before importing it.`);
    }
  }
  for (const field of ['game', 'gameVersion', 'edition', 'exportedAt']) {
    if (own(bundle, field) && !shortText(bundle[field])) errors.push(`The backup's "${field}" field is invalid.`);
  }
  if (own(bundle, 'schemas')) {
    const s = bundle.schemas;
    if (!isPlainObject(s) || Object.keys(s).some((k) => !['checkpoint', 'modeRecords'].includes(k))
      || Object.values(s).some((v) => !Number.isSafeInteger(v) || v < 1)) {
      errors.push('The backup\'s "schemas" field is invalid.');
    } else if ((s.checkpoint ?? 0) > rules.schemas.checkpoint || (s.modeRecords ?? 0) > rules.schemas.modeRecords) {
      future = true;
      errors.push('The backup was written with save schemas newer than this version supports. Update the game before importing it.');
    }
  }
  if (own(bundle, 'excluded')) {
    const x = bundle.excluded;
    if (!isPlainObject(x) || Object.entries(x).some(([k, v]) => !rules.keys.includes(k) || !shortText(v))) {
      errors.push('The backup\'s "excluded" field is invalid.');
    }
  }
  const entries = bundle.keys;
  if (own(bundle, 'keys')) {
    if (!isPlainObject(entries)) {
      errors.push('The backup\'s "keys" field is not an object.');
    } else {
      const names = Object.keys(entries);
      if (names.length === 0) errors.push('The backup contains no saved data.');
      let total = 0;
      for (const key of names) {
        if (!rules.keys.includes(key)) {
          errors.push(`The backup contains an unexpected entry (${key.slice(0, 60)}).`);
          continue;
        }
        if (typeof entries[key] === 'string') total += bytes(entries[key]);
        const reason = rules.problem(key, entries[key]);
        if (reason) {
          if (reason.includes('newer than this version')) future = true;
          errors.push(`${describe(key, reason)}.`);
        }
      }
      if (total > MAX_BUNDLE_BYTES) errors.push('The backup holds more data than a Steeped in Trouble save can contain.');
      if (own(bundle, 'keyCount') && bundle.keyCount !== names.length) {
        errors.push('The backup\'s entry count does not match its contents. The file may be damaged.');
      }
      if (own(bundle, 'sha256')) {
        if (typeof bundle.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(bundle.sha256)) {
          errors.push('The backup\'s checksum is missing or malformed.');
        } else if (errors.length === 0 && digestEntries(entries) !== bundle.sha256) {
          errors.push('The backup\'s checksum does not match its contents. The file is damaged or was edited.');
        }
      }
    }
  }
  return { ok: errors.length === 0, errors, future };
}

/**
 * Plan a full replacement of the saves with a backup's entries.
 * `replaced` lists existing entries the import would change or remove.
 */
function planImport(rules, stored, incoming, { overwrite = false } = {}) {
  const current = pickStored(rules, stored);
  const preImage = {};
  const postImage = {};
  for (const key of rules.keys) {
    preImage[key] = own(current, key) ? current[key] : null;
    postImage[key] = own(incoming, key) ? incoming[key] : null;
  }
  const changes = rules.keys.filter((key) => preImage[key] !== postImage[key]);
  const replaced = changes.filter((key) => preImage[key] !== null);
  if (changes.length === 0) return { status: 'unchanged', preImage, postImage, changes, replaced };
  if (replaced.length && !overwrite) return { status: 'conflict', preImage, postImage, changes, replaced };
  // Removals first, as in the Mini Drifters design, so storage space is freed before writes.
  changes.sort((a, b) => Number(postImage[a] !== null) - Number(postImage[b] !== null) || (a < b ? -1 : 1));
  return { status: 'ready', preImage, postImage, changes, replaced };
}

function journalDigest(preImage, postImage) {
  return sha256(`${canonical(preImage)}\n${canonical(postImage)}`);
}

function createJournal(preImage, postImage, startedAt, phase = 'prepared') {
  return {
    format: JOURNAL_FORMAT,
    formatVersion: JOURNAL_FORMAT_VERSION,
    phase,
    startedAt,
    preImage,
    postImage,
    sha256: journalDigest(preImage, postImage),
  };
}

/**
 * The pre-image is restored byte for byte, including values the game ignores,
 * so only its shape is checked. The post-image came from a validated backup.
 */
function validateJournal(rules, journal) {
  const errors = [];
  if (!isPlainObject(journal)) return { ok: false, errors: ['The import journal is not a JSON object.'] };
  for (const field of JOURNAL_FIELDS) if (!own(journal, field)) errors.push(`The import journal is missing "${field}".`);
  for (const field of Object.keys(journal)) {
    if (!JOURNAL_FIELDS.includes(field)) errors.push(`The import journal has an unexpected field (${field.slice(0, 40)}).`);
  }
  if (journal.format !== JOURNAL_FORMAT) errors.push('The import journal has an unknown format.');
  if (journal.formatVersion !== JOURNAL_FORMAT_VERSION) errors.push('The import journal has an unsupported format version.');
  if (!JOURNAL_PHASES.includes(journal.phase)) errors.push('The import journal has an unknown phase.');
  if (!shortText(journal.startedAt)) errors.push('The import journal has an invalid start time.');
  for (const side of ['preImage', 'postImage']) {
    const image = journal[side];
    if (!isPlainObject(image) || Object.keys(image).length !== rules.keys.length
      || !rules.keys.every((key) => own(image, key))) {
      errors.push(`The import journal's ${side} does not list exactly the save entries.`);
      continue;
    }
    for (const key of rules.keys) {
      const value = image[key];
      if (value !== null && (typeof value !== 'string' || bytes(value) > MAX_VALUE_BYTES)) {
        errors.push(`The import journal's ${side} value for ${key} is invalid.`);
      } else if (side === 'postImage' && value !== null && rules.problem(key, value)) {
        errors.push(`The import journal's postImage value for ${key} is not a usable save.`);
      }
    }
  }
  if (errors.length === 0 && journal.sha256 !== journalDigest(journal.preImage, journal.postImage)) {
    errors.push('The import journal\'s checksum does not match its contents.');
  }
  return { ok: errors.length === 0, errors };
}

module.exports = {
  BUNDLE_FORMAT,
  BUNDLE_FORMAT_VERSION,
  JOURNAL_FORMAT,
  JOURNAL_FORMAT_VERSION,
  GRAPHICS_KEY,
  MAX_BUNDLE_BYTES,
  MAX_JOURNAL_BYTES,
  MAX_VALUE_BYTES,
  canonical,
  createBundle,
  createJournal,
  createSaveRules,
  digestEntries,
  pickStored,
  planImport,
  validateBundle,
  validateJournal,
};
