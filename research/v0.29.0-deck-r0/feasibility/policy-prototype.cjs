'use strict';
/* global URL, Buffer */

// Isolated DECK-R0 Electron security, custom-protocol, input, manifest, and
// save-transfer policy prototype adapted from Mini Drifters v0.12.0 DECK-R3A
// for Steeped in Trouble's Vite production bundle (`base: '/Steeped-in-Trouble/'`).

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'steeped-in-trouble';
const APP_BASE_PATH = '/Steeped-in-Trouble/';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const APP_ENTRY_URL = `${APP_ORIGIN}${APP_BASE_PATH}index.html`;
const MANIFEST_SCHEMA_VERSION = 1;

// Steeped in Trouble dist/ emits .html, .css, .js, and .svg (zero audio files;
// all audio is procedural Web Audio synthesis).
const MIME_TYPES = Object.freeze({
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
});

// Strict offline CSP. Inline styles are allowed because the app sets inline
// CSS custom properties (--title-steam-y, --press) and gesture ring coordinates.
const DOCUMENT_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

// Exact 7 localStorage keys audited across Steeped in Trouble v0.28.0.
const SAVE_KEY_ALLOWLIST = Object.freeze([
  'steeped-in-trouble:pot-save',
  'steeped-in-trouble:mode-records',
  'steeped-in-trouble:controls',
  'steeped-in-trouble:onscreen-controls',
  'steeped-in-trouble:sound',
  'steeped-in-trouble:mode',
  'steeped-in-trouble:graphics',
]);

const SCALAR_SAVE_KEYS = Object.freeze({
  'steeped-in-trouble:onscreen-controls': Object.freeze(['auto', 'show', 'hide']),
  'steeped-in-trouble:sound': Object.freeze(['on', 'off']),
  'steeped-in-trouble:mode': Object.freeze(['chill', 'arcade']),
  'steeped-in-trouble:graphics': Object.freeze(['high', 'low']),
});

const SAVE_KEY_SET = new Set(SAVE_KEY_ALLOWLIST);
const SAVE_BUNDLE_FORMAT = 'steeped-in-trouble-saves-v1';
const MAX_SAVE_BUNDLE_BYTES = 4 * 1024 * 1024;
const MAX_SAVE_VALUE_BYTES = 1 * 1024 * 1024;

function isAllowedNetworkUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === `${APP_SCHEME}:`
      && parsed.hostname === APP_HOST
      && parsed.port === ''
      && parsed.username === ''
      && parsed.password === '';
  } catch {
    return false;
  }
}

function isAllowedNavigation(rawUrl) {
  if (!isAllowedNetworkUrl(rawUrl)) return false;
  const parsed = new URL(rawUrl);
  return parsed.pathname === APP_BASE_PATH
    || parsed.pathname === `${APP_BASE_PATH}index.html`
    || parsed.pathname === '/'
    || parsed.pathname === '/index.html';
}

function resolveGameRequest(rawUrl, allowlistSet, method = 'GET') {
  const upperMethod = String(method || 'GET').toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return { ok: false, status: 405, reason: 'method-not-allowed' };
  }
  if (typeof rawUrl !== 'string') {
    return { ok: false, status: 400, reason: 'invalid-url' };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, reason: 'invalid-url' };
  }
  if (
    parsed.protocol !== `${APP_SCHEME}:`
    || parsed.hostname !== APP_HOST
    || parsed.port !== ''
    || parsed.username !== ''
    || parsed.password !== ''
  ) {
    return { ok: false, status: 403, reason: 'disallowed-origin' };
  }
  if (/(?:%2e|%2f|%5c|%00|\\)/i.test(rawUrl) || /(?:%2e|%2f|%5c|%00|\\)/i.test(parsed.pathname)) {
    return { ok: false, status: 403, reason: 'unsafe-path' };
  }
  // Map /Steeped-in-Trouble/<asset> directly onto verbatim Vite dist/<asset>.
  let pathname = parsed.pathname;
  if (pathname === '/' || pathname === '/index.html' || pathname === APP_BASE_PATH) {
    pathname = `${APP_BASE_PATH}index.html`;
  }
  if (!pathname.startsWith(APP_BASE_PATH)) {
    return { ok: false, status: 404, reason: 'outside-base-path' };
  }
  const normalized = pathname.slice(APP_BASE_PATH.length);
  if (!normalized || normalized.includes('..') || normalized.includes('\\') || normalized.includes('\0')) {
    return { ok: false, status: 403, reason: 'unsafe-path' };
  }
  if (!allowlistSet.has(normalized)) {
    return { ok: false, status: 404, reason: 'not-allowlisted' };
  }
  const ext = path.posix.extname(normalized).slice(1).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) {
    return { ok: false, status: 403, reason: 'unsupported-mime' };
  }
  return { ok: true, status: 200, relativePath: normalized, contentType, isDocument: ext === 'html' };
}

function resolveSafeFilePath(gameRoot, relativePath) {
  const resolvedRoot = path.resolve(gameRoot);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  const target = path.resolve(resolvedRoot, relativePath);
  if (!target.startsWith(rootPrefix)) return null;
  return target;
}

function responseHeaders(contentType, isDocument) {
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (isDocument) headers['Content-Security-Policy'] = DOCUMENT_CSP;
  return headers;
}

const BLOCKED_BROWSER_KEYS = new Set([
  'BrowserBack', 'BrowserForward', 'BrowserRefresh', 'BrowserHome',
  'BrowserSearch', 'GoBack', 'GoForward', 'F5',
]);
const BLOCKED_CTRL_KEYS = new Set([
  'r', 'w', 't', 'n', 'l', 'u', 'p', 's', 'o', 'f', 'h', 'j',
  '+', '=', '-', '_', '0', 'tab', 'pageup', 'pagedown',
]);
const DEVTOOLS_CTRL_SHIFT_KEYS = new Set(['i', 'j', 'c']);

function classifyInputEvent(input, { devMode = false } = {}) {
  if (!input || input.type !== 'keyDown') return 'allow';
  const key = String(input.key || '');
  const lower = key.toLowerCase();
  const ctrlOrMeta = Boolean(input.control || input.meta);
  const alt = Boolean(input.alt);
  const shift = Boolean(input.shift);

  if ((alt && !ctrlOrMeta && key === 'F4') || (ctrlOrMeta && !alt && !shift && lower === 'q')) {
    return 'quit';
  }
  if ((!ctrlOrMeta && !alt && !shift && key === 'F11') || (alt && !ctrlOrMeta && !shift && key === 'Enter')) {
    return 'toggle-fullscreen';
  }
  if (BLOCKED_BROWSER_KEYS.has(key)) return 'block';
  if (alt && !ctrlOrMeta && (key === 'ArrowLeft' || key === 'ArrowRight')) return 'block';
  if (key === 'F12') return devMode ? 'allow' : 'block';
  if (ctrlOrMeta && shift && DEVTOOLS_CTRL_SHIFT_KEYS.has(lower)) return devMode ? 'allow' : 'block';
  if (ctrlOrMeta && BLOCKED_CTRL_KEYS.has(lower)) return 'block';
  return 'allow';
}

function verifyAssetManifest(gameRoot, manifest, { checkHashes = false } = {}) {
  const result = {
    ok: false,
    checked: 0,
    expectedCount: Array.isArray(manifest?.files) ? manifest.files.length : 0,
    missing: [],
    escaped: [],
    sizeMismatches: [],
    hashMismatches: [],
  };
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) return result;
  const resolvedRoot = path.resolve(gameRoot);
  for (const entry of manifest.files) {
    result.checked += 1;
    const rel = entry?.path;
    if (typeof rel !== 'string' || !rel || rel.includes('\\') || rel.includes('\0')) {
      result.escaped.push(String(rel));
      continue;
    }
    const full = resolveSafeFilePath(resolvedRoot, rel);
    if (!full) {
      result.escaped.push(rel);
      continue;
    }
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      result.missing.push(rel);
      continue;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) {
      result.escaped.push(rel);
      continue;
    }
    if (typeof entry.bytes === 'number' && stat.size !== entry.bytes) {
      result.sizeMismatches.push({ path: rel, expected: entry.bytes, actual: stat.size });
    }
    if (checkHashes && typeof entry.sha256 === 'string') {
      const actual = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      if (actual !== entry.sha256) {
        result.hashMismatches.push({ path: rel, expected: entry.sha256, actual });
      }
    }
  }
  result.ok = result.missing.length === 0
    && result.escaped.length === 0
    && result.sizeMismatches.length === 0
    && result.hashMismatches.length === 0;
  return result;
}

function validateSaveBundle(bundle) {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    return { ok: false, errors: ['Save bundle must be a JSON object'] };
  }
  if (bundle.format !== SAVE_BUNDLE_FORMAT) {
    errors.push(`Unsupported save bundle format: ${String(bundle.format)} (expected ${SAVE_BUNDLE_FORMAT})`);
  }
  if (!bundle.keys || typeof bundle.keys !== 'object' || Array.isArray(bundle.keys)) {
    errors.push('Save bundle must contain a "keys" object');
    return { ok: false, errors };
  }
  let totalBytes = 0;
  for (const k of Object.keys(bundle.keys)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype' || !SAVE_KEY_SET.has(k)) {
      errors.push(`Disallowed save key: ${k}`);
      continue;
    }
    const v = bundle.keys[k];
    if (typeof v !== 'string') {
      errors.push(`Save value for ${k} must be a string`);
      continue;
    }
    const bytes = Buffer.byteLength(v, 'utf8');
    totalBytes += bytes;
    if (bytes > MAX_SAVE_VALUE_BYTES) {
      errors.push(`Save value for ${k} exceeds maximum size`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(SCALAR_SAVE_KEYS, k)) {
      if (!SCALAR_SAVE_KEYS[k].includes(v)) errors.push(`Invalid scalar value for ${k}`);
    } else {
      try {
        const parsed = JSON.parse(v);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          errors.push(`Structured save key ${k} must contain a JSON object`);
        }
      } catch {
        errors.push(`Structured save key ${k} contains malformed JSON`);
      }
    }
  }
  if (totalBytes > MAX_SAVE_BUNDLE_BYTES) errors.push('Total save payload exceeds maximum size');
  return { ok: errors.length === 0, errors };
}

module.exports = {
  APP_SCHEME,
  APP_HOST,
  APP_BASE_PATH,
  APP_ORIGIN,
  APP_ENTRY_URL,
  MANIFEST_SCHEMA_VERSION,
  MIME_TYPES,
  DOCUMENT_CSP,
  SAVE_KEY_ALLOWLIST,
  SCALAR_SAVE_KEYS,
  SAVE_BUNDLE_FORMAT,
  isAllowedNetworkUrl,
  isAllowedNavigation,
  resolveGameRequest,
  resolveSafeFilePath,
  responseHeaders,
  classifyInputEvent,
  verifyAssetManifest,
  validateSaveBundle,
};
