// Unit verification of the isolated DECK-R0 Electron policy prototype
// for Steeped in Trouble (Vite subpath, SVG MIME, CSP, traversal, 7 save keys).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const policy = require('./policy-prototype.cjs');

describe('DECK-R0 Electron policy prototype (Steeped in Trouble)', () => {
  const allowlist = new Set([
    'index.html',
    'favicon.svg',
    'title-hero.svg',
    'assets/index-Dpvrt5Mm.js',
    'assets/index-DyqiBcpE.css',
    'assets/tracker-BfWdC59s.js',
  ]);

  it('serves verbatim Vite base /Steeped-in-Trouble/ assets including .svg and rejects traversal', () => {
    const html = policy.resolveGameRequest('app://steeped-in-trouble/Steeped-in-Trouble/index.html', allowlist);
    assert.equal(html.ok, true);
    assert.equal(html.relativePath, 'index.html');
    assert.equal(html.isDocument, true);

    const svg = policy.resolveGameRequest('app://steeped-in-trouble/Steeped-in-Trouble/title-hero.svg', allowlist);
    assert.equal(svg.ok, true);
    assert.equal(svg.contentType, 'image/svg+xml');

    const js = policy.resolveGameRequest('app://steeped-in-trouble/Steeped-in-Trouble/assets/index-Dpvrt5Mm.js', allowlist);
    assert.equal(js.ok, true);
    assert.equal(js.contentType, 'text/javascript; charset=utf-8');

    // Reject path traversal, encoded dots, external origins, and non-allowlisted files
    assert.equal(policy.resolveGameRequest('app://steeped-in-trouble/Steeped-in-Trouble/../package.json', allowlist).ok, false);
    assert.equal(policy.resolveGameRequest('app://steeped-in-trouble/Steeped-in-Trouble/%2e%2e/main.cjs', allowlist).ok, false);
    assert.equal(policy.resolveGameRequest('app://steeped-in-trouble/package.json', allowlist).ok, false);
    assert.equal(policy.resolveGameRequest('https://cloud.umami.is/script.js', allowlist).ok, false);
  });

  it('enforces default-deny external network firewall and strict offline CSP', () => {
    assert.equal(policy.isAllowedNetworkUrl('app://steeped-in-trouble/Steeped-in-Trouble/index.html'), true);
    assert.equal(policy.isAllowedNetworkUrl('https://cloud.umami.is/script.js'), false);
    assert.equal(policy.isAllowedNetworkUrl('https://gateway.umami.is/api/send'), false);
    assert.equal(policy.isAllowedNetworkUrl('http://127.0.0.1:4173/'), false);
    assert.equal(policy.isAllowedNetworkUrl('file:///etc/passwd'), false);

    const headers = policy.responseHeaders('text/html; charset=utf-8', true);
    assert.ok(headers['Content-Security-Policy'].includes("default-src 'none'"));
    assert.ok(headers['Content-Security-Policy'].includes("img-src 'self'"));
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  });

  it('blocks browser-interference shortcuts while allowing gameplay keys, fullscreen, and quit', () => {
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: ' ' }), 'allow');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'ArrowLeft' }), 'allow');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'p' }), 'allow');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'm' }), 'allow');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F11' }), 'toggle-fullscreen');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'Enter', alt: true }), 'toggle-fullscreen');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F4', alt: true }), 'quit');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'q', control: true }), 'quit');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F5' }), 'block');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'r', control: true }), 'block');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'w', control: true }), 'block');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'ArrowLeft', alt: true }), 'block');
    assert.equal(policy.classifyInputEvent({ type: 'keyDown', key: 'F12' }), 'block');
  });

  it('validates Steeped in Trouble 7-key save bundles and rejects disallowed keys', () => {
    assert.equal(policy.SAVE_KEY_ALLOWLIST.length, 7);
    const valid = policy.validateSaveBundle({
      format: 'steeped-in-trouble-saves-v1',
      keys: {
        'steeped-in-trouble:sound': 'on',
        'steeped-in-trouble:mode': 'arcade',
        'steeped-in-trouble:graphics': 'high',
        'steeped-in-trouble:onscreen-controls': 'auto',
        'steeped-in-trouble:controls': JSON.stringify({ touch: 'classic', autoSteam: false }),
        'steeped-in-trouble:mode-records': JSON.stringify({ schemaVersion: 1, modes: {} }),
        'steeped-in-trouble:pot-save': JSON.stringify({ schemaVersion: 8, state: {} }),
      },
    });
    assert.equal(valid.ok, true);

    const bad = policy.validateSaveBundle({
      format: 'steeped-in-trouble-saves-v1',
      keys: {
        'steeped-in-trouble:sound': 'loud',
        'evil-key': '1',
      },
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.errors.length, 2);
  });
});
