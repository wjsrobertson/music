#!/usr/bin/env node
// version.json: the app's version, its date and each app file's hash, for the service worker's update
// check (from learnthai, 2026-12-03: check one file rather than every file, with "some kind of
// repeatable build"). sw.js reads it alone on each look, and fetches only the files whose hash changed,
// checking each against it before storing any, so a phone never stores a mix while GitHub Pages' CDN
// is switching over. See docs/implementation-notes.md, "version.json".
//
//   node tools/version_manifest.mjs --write          from the index (what's being committed), then
//                                                    git add; tools/hooks/pre-commit runs it
//   node tools/version_manifest.mjs --check [REV]    REV's version.json matches REV's files (default
//                                                    HEAD); tools/hooks/pre-push runs it
//   node tools/version_manifest.mjs --dir DIR        from the files in DIR (a test copy of the site),
//                                                    written to DIR/version.json
//
// The files are sw.js's SHELL, read by running sw.js's top level with the worker's globals stubbed,
// so the list lives in one place. '' (the site's root) is index.html. A hash is the first 16 hex
// digits of the file's SHA-256: GitHub Pages serves the files as committed (.nojekyll).
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

function shellOf(swSource) {
  const ctx = { self: { registration: { scope: 'https://example.invalid/' }, location: { hostname: 'example.invalid' }, addEventListener() {} }, importScripts() {}, URL };
  vm.createContext(ctx);
  vm.runInContext(swSource, ctx);
  return vm.runInContext('SHELL', ctx);
}

// Several blobs from git at once: `spec`s as `git cat-file` takes them (":path" for the index,
// "REV:path" for a commit).
function blobs(specs) {
  const out = spawnSync('git', ['cat-file', '--batch'], { input: specs.join('\n') + '\n', maxBuffer: 1 << 30 }).stdout;
  const found = new Map();
  let at = 0;
  for (const spec of specs) {
    const nl = out.indexOf(10, at);
    const head = out.subarray(at, nl).toString();
    if (head.endsWith(' missing')) throw new Error(`not in git: ${spec} (a SHELL file must be committed)`);
    const size = Number(head.split(' ')[2]);
    found.set(spec, out.subarray(nl + 1, nl + 1 + size));
    at = nl + 1 + size + 1;
  }
  return found;
}

function versionOf(versionJs) {
  const v = versionJs.toString().match(/APP_VERSION\s*=\s*'([^']+)'/)?.[1];
  if (!v) throw new Error("version.js has no APP_VERSION = '…'");
  return v;
}

// The manifest from a reader of file bytes by path.
function build(read, date) {
  const files = {};
  for (const path of shellOf(read('sw.js').toString())) files[path] = hash(read(path || 'index.html'));
  return { version: versionOf(read('version.js')), date, files };
}

const text = (m) => JSON.stringify(m, null, 2) + '\n';
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

function fromGit(prefix) {
  const sw = blobs([`${prefix}sw.js`]).get(`${prefix}sw.js`);
  const paths = ['sw.js', 'version.js', ...shellOf(sw.toString()).map((p) => p || 'index.html')];
  const got = blobs([...new Set(paths)].map((p) => prefix + p));
  return (path) => got.get(prefix + path);
}

const [mode, arg] = process.argv.slice(2);
if (mode === '--write') {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel']).toString().trim();
  writeFileSync(join(root, 'version.json'), text(build(fromGit(':'), now())));
  execFileSync('git', ['add', 'version.json'], { cwd: root });
} else if (mode === '--check') {
  const rev = arg || 'HEAD';
  const read = fromGit(`${rev}:`);
  let committed;
  try {
    committed = JSON.parse(blobs([`${rev}:version.json`]).get(`${rev}:version.json`).toString());
  } catch {
    console.error(`version.json: missing or unreadable in ${rev}`);
    process.exit(1);
  }
  const want = build(read, committed.date);
  const wrong = Object.keys({ ...want.files, ...committed.files }).filter((p) => want.files[p] !== committed.files[p]);
  if (committed.version !== want.version) wrong.unshift(`version (${committed.version}, version.js says ${want.version})`);
  if (wrong.length) {
    console.error(`version.json in ${rev} doesn't match its files: ${wrong.map((p) => p || "'' (index.html)").join(', ')}.`);
    console.error('A commit made without the hook? Commit again normally (the pre-commit hook rewrites it).');
    process.exit(1);
  }
  console.log(`version.json matches ${rev}: ${want.version}, ${Object.keys(want.files).length} files.`);
} else if (mode === '--dir' && arg) {
  writeFileSync(join(arg, 'version.json'), text(build((path) => readFileSync(join(arg, path)), now())));
} else {
  console.error('usage: version_manifest.mjs --write | --check [REV] | --dir DIR');
  process.exit(2);
}
