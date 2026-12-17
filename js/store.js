// The saved state, in localStorage under one key. Its parts are backup.js's SECTIONS, plus `held`
// (sections from a newer version, kept to export again) and `migrations` (one-off changes done here).
//
// A change to the store's shape gets a migration below that runs once per browser, and a matching
// backup upgrader (CLAUDE.md, "Saved progress and backups").
import { DEFAULT_SETS } from './notes.js';
import { RHYTHM_DEFAULT_SETS, RHYTHM_SETS } from './rhythm.js';
import { moveKeys } from './backup.js';

const KEY = 'readmusic:v1';

export const SETTING_DEFAULTS = {
  theme: 'dark',
  answer: 'letters',   // 'letters' | 'piano'
  sound: true,
  newPerDay: 5,        // new notes a day
  goodSec: 3,          // a right answer within this many seconds is Good, slower is Hard
};

// Run once each, in order, by id. Never edit or remove a released one.
const MIGRATIONS = [
  // Rhythm (2026-12-17): its first set chosen, for a browser that had chosen Notes' sets before it came.
  { id: '2026-12-17-rhythm-sets', run(s) {
    if (!RHYTHM_SETS.some((x) => s.sets.includes(x.id))) s.sets.push(...RHYTHM_DEFAULT_SETS);
  } },
];

let cache = null;

export function loadStore() {
  if (cache) return cache;
  let s;
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { s = {}; }
  s.items ||= {};
  s.daily ||= {};
  s.sets ||= [...DEFAULT_SETS];
  s.settings = { ...SETTING_DEFAULTS, ...(s.settings || {}) };
  s.held ||= {};
  s.migrations ||= [];
  for (const m of MIGRATIONS) if (!s.migrations.includes(m.id)) { m.run(s); s.migrations.push(m.id); }
  s.nav ||= {};  // the section and page last shown, per section: this device's own, not backed up
  s.items = moveKeys(s.items);  // card keys moved since this browser last ran (notes.js KEY_MOVES)
  cache = s;
  return s;
}

export function saveStore(s = cache) {
  cache = s;
  localStorage.setItem(KEY, JSON.stringify(s));
}

export const settings = () => loadStore().settings;

export function setSetting(k, v) {
  const s = loadStore();
  s.settings[k] = v;
  saveStore(s);
}

export function resetProgress() {
  const s = loadStore();
  s.items = {};
  s.daily = {};
  saveStore(s);
}
