// Backups that last: the store as independent, versioned sections, merged on load rather than
// replacing. The same rule as learnthai (its docs/backup.md, the user's call 2026-12-03), from day one:
//
//  - Backward: a file from any version loads into every later one, losing nothing it still has a
//    place for. Each section has a version `v`; an older one is brought up by UPGRADERS, step by step.
//  - Forward: a newer version's file loads into an older one. A section it doesn't know, or one at a
//    newer `v` than it understands, is kept as it came (store.held) and exported again, never dropped.
//  - Loading twice, or two files in either order, gives the same result: every merge is order-free.
//
// Released upgraders and the golden files in tools/fixtures/backups/ are never edited or removed;
// `node tools/backup_check.mjs` loads every golden file. Pure: no DOM, no localStorage, so the check
// runs in node.
import { KEY_MOVES } from './notes.js';

export const FORMAT = 'readmusic-backup';
export const FILE_VERSION = 1;

// The sections and their current versions. A change to a section's shape: bump its v here, add
// UPGRADERS[name][old v] (data at v → data at v+1), and freeze a new golden file.
export const SECTIONS = {
  items: 1,     // progress per card: { 'treble:E4': { s, d, due, last, reps, lapses, h, ms } }
  daily: 1,     // per study day: { '2026-12-17': { n, ok, fresh, ms } }
  sets: 1,      // the sets chosen for practice: ['treble-lines', …]
  settings: 1,  // { theme, answer, sound, newPerDay, goodSec }
};

export const UPGRADERS = { items: {}, daily: {}, sets: {}, settings: {} };

export function exportBackup(store, { app, now = Date.now() } = {}) {
  const sections = {};
  for (const [name, v] of Object.entries(SECTIONS)) sections[name] = { v, data: store[name] ?? null };
  // Sections this version couldn't read come back out as they arrived.
  for (const [name, sec] of Object.entries(store.held || {})) if (!(name in sections) || sec.v > SECTIONS[name]) sections[name] = sec;
  return { format: FORMAT, version: FILE_VERSION, app, exported: new Date(now).toISOString(), sections };
}

// The store with `file` merged in, and what happened, for the Load dialog. Throws on a file that
// isn't a backup at all.
export function loadBackup(store, file) {
  if (!file || file.format !== FORMAT || typeof file.sections !== 'object') throw new Error('Not a readmusic backup file.');
  const out = structuredClone(store);
  out.held ||= {};
  const report = { merged: [], held: [] };
  for (const [name, sec] of Object.entries(file.sections)) {
    if (!(name in SECTIONS) || !(sec?.v <= SECTIONS[name])) {
      // Unknown here, or newer than this version reads: keep it whole; the newer of two copies wins.
      const mine = out.held[name];
      // (Ties on v go to the larger JSON, an arbitrary but fixed choice, so the order of loads doesn't matter.)
      const later = !mine || (sec?.v ?? 0) > (mine.v ?? 0) || ((sec?.v ?? 0) === (mine.v ?? 0) && JSON.stringify(sec) > JSON.stringify(mine));
      if (later) out.held[name] = sec;
      report.held.push(name);
      continue;
    }
    let { v, data } = sec;
    while (v < SECTIONS[name]) data = UPGRADERS[name][v++](data);
    out[name] = MERGE[name](out[name], data);
    report.merged.push(name);
  }
  return { store: out, report };
}

// Card keys moved since the file was written (notes.js KEY_MOVES). A key moved to null is dropped.
export function moveKeys(items) {
  const out = {};
  for (const [k, it] of Object.entries(items || {})) {
    let key = k;
    const seen = new Set();
    while (key in KEY_MOVES && !seen.has(key)) { seen.add(key); key = KEY_MOVES[key]; }
    if (key != null) out[key] = newer(out[key], it);
  }
  return out;
}

const newer = (a, b) => (!a ? b : !b ? a : (b.last || 0) > (a.last || 0) || ((b.last || 0) === (a.last || 0) && (b.reps || 0) > (a.reps || 0)) ? b : a);

const MERGE = {
  // Each card: the copy answered last (ties: more answers), so merging is order-free.
  items(mine, theirs) {
    const a = moveKeys(mine), b = moveKeys(theirs);
    for (const [k, it] of Object.entries(b)) a[k] = newer(a[k], it);
    return a;
  },
  // Each day: the larger count of each figure (the same day on two devices can't be added without
  // counting one twice when a file is loaded again).
  daily(mine = {}, theirs = {}) {
    const out = { ...(mine || {}) };
    for (const [day, t] of Object.entries(theirs || {})) {
      const m = out[day] || {};
      const keys = new Set([...Object.keys(m), ...Object.keys(t)]);
      out[day] = Object.fromEntries([...keys].map((k) => [k, Math.max(m[k] || 0, t[k] || 0)]));
    }
    return out;
  },
  sets(mine = [], theirs = []) {
    return [...new Set([...(mine || []), ...(theirs || [])])].sort();
  },
  // Settings: this device's own stand, filling in only what it hasn't set.
  settings(mine = {}, theirs = {}) {
    return { ...(theirs || {}), ...(mine || {}) };
  },
};
