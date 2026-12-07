import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, 'tmp/deck-r1-evidence/portable');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const modified = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--',
  'index.html', 'src', 'styles', 'public', 'package.json', 'package-lock.json', 'vite.config.js',
  'research/v0.29.0-deck-r1/build-portable.mjs'], { cwd: root, encoding: 'utf8' });
if (modified) throw new Error(`Commit the portable build inputs before recording a candidate SHA.\n${modified}`);

await mkdir(output, { recursive: true });
const buildDir = await mkdtemp(join(output, `${head.slice(0, 12)}-build-`));
await build({ root, base: './', build: {
  outDir: buildDir, modulePreload: false, rolldownOptions: { output: { codeSplitting: false } },
} });
let html = await readFile(join(buildDir, 'index.html'), 'utf8');
const script = html.match(/<script type="module"[^>]* src="(\.\/assets\/[^"/]+\.js)"><\/script>/);
const style = html.match(/<link rel="stylesheet"[^>]* href="(\.\/assets\/[^"/]+\.css)">/);
if (!script || !style) throw new Error('The portable build requires one bundled script and stylesheet.');
const js = await readFile(join(buildDir, script[1]), 'utf8');
const css = await readFile(join(buildDir, style[1]), 'utf8');
html = html.replace(script[0], () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(style[0], () => `<style>${css}</style>`)
  .replace('<head>', `<head>\n  <meta name="deck-r1-source" content="${head}">`);
for (const name of ['favicon.svg', 'title-hero.svg']) {
  const asset = await readFile(join(buildDir, name));
  const path = `./${name}`;
  if (!html.includes(`"${path}"`)) throw new Error(`Missing local asset ${path}.`);
  html = html.replace(`"${path}"`, `"data:image/svg+xml;base64,${asset.toString('base64')}"`);
}
// Match HTML resource attributes before the inline bundles, which contain app-generated SVG markup.
const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
if (/\b(?:href|src)="(?!data:|#)[^"]+"/.test(documentMarkup)) throw new Error('A portable HTML resource still references a separate file.');

const filename = `Steeped-in-Trouble-DECK-R1-${head.slice(0, 12)}.html`;
const sha256 = createHash('sha256').update(html).digest('hex');
async function retain(name, content) {
  const path = join(output, name);
  try { await writeFile(path, content, { flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST' || await readFile(path, 'utf8') !== content) throw error;
  }
}
await retain(filename, html);
await retain(`${filename}.sha256`, `${sha256}  ${filename}\n`);
console.log(JSON.stringify({ filename, commit: head, bytes: Buffer.byteLength(html), sha256 }, null, 2));
