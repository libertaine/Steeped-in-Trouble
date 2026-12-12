const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SCHEME = 'steeped';
const BASE = '/Steeped-in-Trouble/';
const ENTRY = `${SCHEME}://game${BASE}`;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};
const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Permissions-Policy': 'gamepad=(self), geolocation=(), camera=(), microphone=(), usb=(), serial=(), hid=()',
};

function safeFile(root, relative) {
  if (!/^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/i.test(relative)) throw new Error('Invalid asset path');
  let filename = root;
  const parts = relative.split('/');
  for (const [index, segment] of parts.entries()) {
    if (segment === '.' || segment === '..') throw new Error('Invalid asset segment');
    filename = path.join(filename, segment);
    const stat = fs.lstatSync(filename);
    if (index === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`Unexpected filesystem entry: ${relative}`);
    }
  }
  return filename;
}

function readVerified(root, asset) {
  if (!fs.lstatSync(root).isDirectory()) throw new Error('Invalid game directory');
  const filename = safeFile(root, asset.path);
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size !== asset.bytes) throw new Error(`Asset size mismatch: ${asset.path}`);
    const body = fs.readFileSync(fd);
    if (crypto.createHash('sha256').update(body).digest('hex') !== asset.sha256) {
      throw new Error(`Asset digest mismatch: ${asset.path}`);
    }
    return body;
  } finally {
    fs.closeSync(fd);
  }
}

function readManifest(appRoot) {
  const manifest = JSON.parse(fs.readFileSync(safeFile(appRoot, 'manifest.json'), 'utf8'));
  if (manifest.edition !== 'standalone-linux-x64' || manifest.manifestSchemaVersion !== 1
    || !Array.isArray(manifest.files) || manifest.fileCount !== manifest.files.length) {
    throw new Error('Invalid game manifest');
  }
  return manifest;
}

/** Return the path of a packaged application file after checking its size and SHA-256. */
function verifyPackagedFile(appRoot, relative, expected) {
  if (!expected || !Number.isSafeInteger(expected.bytes) || !/^[a-f0-9]{64}$/.test(expected.sha256 ?? '')) {
    throw new Error(`The manifest does not describe ${relative}`);
  }
  readVerified(appRoot, { path: relative, bytes: expected.bytes, sha256: expected.sha256 });
  return safeFile(appRoot, relative);
}

function createAssetPolicy(appRoot) {
  const root = path.join(appRoot, 'game');
  const manifest = readManifest(appRoot);
  const assets = new Map();
  let totalBytes = 0;
  for (const asset of manifest.files) {
    if (typeof asset.path !== 'string' || !Object.hasOwn(MIME, path.extname(asset.path))
      || !Number.isSafeInteger(asset.bytes) || asset.bytes < 0 || !/^[a-f0-9]{64}$/.test(asset.sha256)
      || assets.has(asset.path)) {
      throw new Error('Invalid or duplicate asset description');
    }
    readVerified(root, asset);
    assets.set(asset.path, asset);
    totalBytes += asset.bytes;
  }
  if (!assets.has('index.html') || totalBytes !== manifest.totalBytes) throw new Error('Incomplete game manifest');

  function match(url) {
    // No decoding or normalization is needed because the packaging inventory uses ASCII filenames.
    if (!url.startsWith(ENTRY)) return null;
    const suffix = url.slice(ENTRY.length);
    const [relative, query] = suffix.split('?');
    if (suffix.includes('#') || (query !== undefined && suffix !== '?multishot=r1')) return null;
    if (!relative) return assets.get('index.html');
    if (relative === 'index.html') return null; // The game has one document URL.
    return assets.get(relative) ?? null;
  }

  return {
    manifest, match,
    serve(request) {
      const asset = match(request.url);
      if (request.method !== 'GET' || !asset) {
        return new Response(null, { status: 404, headers: HEADERS });
      }
      try {
        const body = readVerified(root, asset);
        return new Response(body, {
          headers: { ...HEADERS, 'Content-Type': MIME[path.extname(asset.path)] },
        });
      } catch (error) {
        console.error(error.message);
        return new Response(null, { status: 403, headers: HEADERS });
      }
    },
  };
}

module.exports = { createAssetPolicy, readManifest, verifyPackagedFile, HEADERS, SCHEME, ENTRY };
