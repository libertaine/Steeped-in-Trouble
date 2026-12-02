/* global process, console */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const releaseTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const { GITHUB_REF: ref, GITHUB_SHA: eventSha } = process.env;
const tag = ref?.replace(/^refs\/tags\//, '');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!ref?.startsWith('refs/tags/') || !releaseTag.test(tag) || tag !== `v${version}`) {
  throw new Error('Pages requires a stable release tag matching package.json');
}

const head = git('rev-parse', 'HEAD');
if (head !== eventSha || git('cat-file', '-t', ref) !== 'tag'
  || git('rev-parse', `${ref}^{commit}`) !== head) {
  throw new Error('Pages requires the annotated event tag to point at the exact qualified commit');
}
if (git('rev-parse', 'refs/remotes/origin/main') !== head) {
  throw new Error('Pages requires the release to be the current main commit');
}

const newestTag = git('tag', '--merged', head, '--list', 'v*', '--sort=-version:refname')
  .split('\n').map((name) => name.trim()).find((name) => releaseTag.test(name));
if (newestTag !== tag) throw new Error(`Pages cannot deploy ${tag} with ${newestTag} already in main history`);

console.log(`Pages release source: ${tag} at ${head}`);
