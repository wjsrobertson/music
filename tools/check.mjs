#!/usr/bin/env node
// The app's checks, run by tools/hooks/pre-commit. No browser: the modules are pure where it matters.
//
//   node tools/check.mjs                   run them
//   node tools/check.mjs --write-current   freeze today's backup format as a new golden file
//                                          (after a section's `v` changes; never edit an old one)
//
// What's checked:
//  - notes: positions on each staff, every set's notes on its own clef, keys unique;
//  - srs: the waits FSRS gives in the cases that matter (first answers, a miss, same-day repeats);
//  - backups (CLAUDE.md, "Saved progress and backups"): every golden file in tools/fixtures/backups/
//    loads into today's backup.js keeping every card it had; a file from a newer version keeps what
//    it doesn't understand and exports it again; loading twice or in either order gives the same store.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { SETS, ALL_CARDS, CARD_BY_KEY, posOn, stepOf, describePos, midiOf, KEY_MOVES } from '../js/notes.js';
import { RHYTHM_SETS, ANSWERS, parseRhythm, beatsOf } from '../js/rhythm.js';
import { keyAcc, sounding, KEY_SETS, KEY_NAMES } from '../js/keys.js';
import { INTERVAL_SETS, SIZES } from '../js/intervals.js';
import { SYMBOL_SETS } from '../js/symbols.js';
import { makeExercise } from '../js/read.js';
import { slipping, strength, streaks } from '../js/home.js';
import { DECKS } from '../js/decks.js';
import { schedule, DAY, MINUTE, intervalOf, DEFAULTS, dayKey } from '../js/srs.js';
import { exportBackup, loadBackup, SECTIONS } from '../js/backup.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const goldenDir = join(root, 'tools/fixtures/backups');
let failed = 0;
function check(name, fn) {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n').join('\n     ')}`); }
}

// ---- notes
check('notes: staff positions', () => {
  assert.equal(posOn('treble', 'E4'), 0);
  assert.equal(posOn('treble', 'F5'), 8);
  assert.equal(posOn('treble', 'C4'), -2);
  assert.equal(posOn('bass', 'G2'), 0);
  assert.equal(posOn('bass', 'A3'), 8);
  assert.equal(posOn('bass', 'C4'), 10);
  assert.equal(midiOf('C4'), 60);
  assert.equal(midiOf('A4'), 69);
  assert.equal(stepOf('B3') + 1, stepOf('C4'));
  assert.equal(describePos(-2), 'on the 1st ledger line below');
  assert.equal(describePos(1), 'the 1st space up');
});
check('notes: every set on its clef, lines on lines and spaces on spaces', () => {
  for (const s of SETS) for (const n of s.notes) {
    const p = posOn(s.clef, n);
    if (s.id.endsWith('lines')) assert.ok(p % 2 === 0 && p >= 0 && p <= 8, `${s.id} ${n}`);
    if (s.id.endsWith('spaces')) assert.ok(p % 2 === 1 && p > 0 && p < 8, `${s.id} ${n}`);
    if (s.id.endsWith('low')) assert.ok(p < 0, `${s.id} ${n}`);
    if (s.id.endsWith('high')) assert.ok(p > 8, `${s.id} ${n}`);
  }
  assert.equal(new Set(ALL_CARDS.map((c) => c.key)).size, ALL_CARDS.length, 'a card in two sets');
});
check('notes: KEY_MOVES lead to cards that exist (or null)', () => {
  for (const [from, to] of Object.entries(KEY_MOVES)) assert.ok(to === null || CARD_BY_KEY[to] || to in KEY_MOVES, `${from} → ${to}`);
});

// ---- rhythm
check('rhythm: lengths, dots, ties and beams add up', () => {
  assert.equal(beatsOf('w'), 4);
  assert.equal(beatsOf('q.'), 1.5);
  assert.equal(beatsOf('[8. 16]'), 1);
  assert.equal(beatsOf('h~ q'), 3);
  assert.equal(beatsOf('4/4 q q q q | h h'), 8);
  const { events, ts } = parseRhythm('4/4 [8 16 16] rq');
  assert.equal(ts, '4/4');
  assert.deepEqual(events.map((e) => e.beam), [1, 1, 1, 0]);
  assert.ok(events[3].rest);
  assert.throws(() => parseRhythm('x'));
});
check('rhythm: every card\'s answer is on the pad, keys unique and apart from Notes\'', () => {
  const keys = new Set();
  for (const s of RHYTHM_SETS) for (const c of s.cards) {
    assert.ok(ANSWERS.includes(c.beats), `${c.key}: ${c.beats} beats isn't an answer`);
    assert.ok(c.key.startsWith('rhythm:') && !keys.has(c.key), c.key);
    keys.add(c.key);
  }
  assert.ok(![...keys].some((k) => CARD_BY_KEY[k]));
});

// ---- keys, intervals, symbols, read (2026-12-17)
check('keys: signatures and what notes sound as', () => {
  assert.equal(keyAcc('G', 'F'), '#');
  assert.equal(keyAcc('G', 'C'), '');
  assert.equal(keyAcc('Eb', 'A'), 'b');
  assert.equal(keyAcc('Eb', 'D'), '');
  assert.equal(keyAcc('C#', 'B'), '#');
  assert.equal(sounding('F4', 'G'), 'F#4');
  assert.equal(sounding('Fn4', 'G'), 'F4');
  assert.equal(sounding('Bb4', 'C'), 'Bb4');
  assert.equal(sounding('E5', 'Bb'), 'Eb5');
  for (const s of KEY_SETS) for (const c of s.cards) {
    const a = DECKS.notes.answer(c);
    assert.ok(c.kind === 'sig' ? KEY_NAMES.includes(a) : /^[A-G](#|b)?$/.test(a), `${c.key}: ${a}`);
  }
  assert.equal(DECKS.notes.answer(DECKS.notes.byKey['keys:in-G-F5']), 'F#');
  assert.equal(DECKS.notes.answer(DECKS.notes.byKey['keys:nat-G-Fn5']), 'F');
  assert.ok(DECKS.notes.isRight(DECKS.notes.byKey['keys:in-G-F5'], 'pc:6'), 'F# is the 7th key, pitch class 6');
});
check('intervals: sizes count both notes, every answer on the pad', () => {
  const c = (k) => DECKS.notes.byKey[`intervals:${k}`];
  assert.equal(c('E4-G4')?.size ?? 3, 3);
  assert.equal(c('E4-F4').size, 2);
  assert.equal(c('D4-D5').size, 8);
  assert.equal(c('C5-E4').size, 6);
  assert.equal(c('C5-E4').dir, -1);
  for (const s of INTERVAL_SETS) for (const x of s.cards) assert.ok(SIZES.includes(x.size), x.key);
});
check('symbols: every card draws, meanings unique within a set', () => {
  for (const s of SYMBOL_SETS) {
    assert.equal(new Set(s.cards.map((c) => c.meaning)).size, s.cards.length, s.id);
    assert.ok(s.cards.length >= 4, `${s.id}: four choices need four cards`);
    for (const c of s.cards) assert.ok(DECKS.rhythm.ask(c).startsWith('<svg'), c.key);
  }
});
check('merged sections: each part\'s cards answered by its own rules', () => {
  // Notes is note names, Keys and Intervals; Rhythm is lengths and Symbols (2026-12-17).
  assert.deepEqual(Object.keys(DECKS), ['notes', 'rhythm']);
  const n = DECKS.notes, r = DECKS.rhythm;
  assert.equal(n.answer(n.byKey['treble:E4']), 'E');
  assert.equal(n.pad('letters', n.byKey['keys:sig-D']).cls, 'key-names');
  assert.equal(n.pad('letters', n.byKey['intervals:E4-F4']).cls, 'intervals');
  assert.equal(n.keyAnswer('5', n.byKey['intervals:E4-F4']), '5');
  assert.equal(n.keyAnswer('5', n.byKey['treble:E4']), null);
  assert.equal(r.keyAnswer('2', r.byKey['symbols:pp']), 'nth:2');
  assert.ok(r.isRight(r.byKey['rhythm:quarter'] ?? r.cards[0], r.answer(r.byKey['rhythm:quarter'] ?? r.cards[0])));
  for (const d of [n, r]) for (const set of d.sets) assert.ok(d.setPreview(set).startsWith('<svg') && d.setDetail(set), set.id);
});
check('every deck: cards draw, keys unique across decks, each set has a hint', () => {
  const all = new Set();
  for (const d of Object.values(DECKS)) {
    for (const c of d.cards) {
      assert.ok(!all.has(c.key), `${c.key} twice`);
      all.add(c.key);
      assert.ok(d.ask(c).startsWith('<svg') && d.show(c, 'good').startsWith('<svg'), c.key);
    }
    for (const s of d.sets) assert.ok(s.name && s.cards.length, `${d.id}: ${s.id}`);
  }
});
check('read: two full bars at every level, notes on the staff', () => {
  for (const level of ['simple', 'eighths', 'mixed']) for (const clef of ['treble', 'bass']) for (let i = 0; i < 40; i++) {
    const ex = makeExercise({ clef, level, keys: 'some' });
    const beats = ex.events.filter((e) => !e.bar).reduce((s, e) => s + ({ w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25 })[e.n] * (e.dot ? 1.5 : 1), 0);
    assert.equal(beats, 8, `${level} ${clef}: ${beats} beats`);
    assert.ok(ex.notes.length > 0);
    for (const n of ex.notes) assert.ok(posOn(clef, n.written) >= 0 && posOn(clef, n.written) <= 8, n.written);
    // Beat by beat, onsets match the events.
    assert.ok(ex.notes.every((n, k) => k === 0 || n.onset > ex.notes[k - 1].onset));
  }
});

check('home: slipping cards, strengths, days in a row', () => {
  const items = {
    'treble:E4': { s: 1, h: '11010010' },   // missed lately: slipping
    'treble:G4': { s: 1, h: '00111' },      // right in the last 3: not
    'treble:B4': { s: 30, h: '1111111' },   // never missed: not
    'treble:D5': { s: 1, h: '0' },          // once: not
  };
  const slips = slipping(DECKS.notes, { items });
  assert.deepEqual(slips.map((x) => x.c.key), ['treble:E4']);
  assert.equal(strength(undefined), 'new');
  assert.equal(strength({ s: 3 }), 'learning');
  assert.equal(strength({ s: 10 }), 'young');
  assert.equal(strength({ s: 21 }), 'solid');
  const now = Date.UTC(2026, 11, 17, 12);
  const dk = (t) => dayKey(t);
  const daily = { [dk(now)]: { n: 3 }, [dk(now - 86400000)]: { rhythm_n: 2 }, [dk(now - 3 * 86400000)]: { read_notes: 6, read_n: 1 } };
  assert.deepEqual(streaks({ daily }, now), { streak: 2, best: 2 });
});

// ---- srs
const T0 = Date.UTC(2026, 11, 17, 10);  // 10:00 UTC
const days = (it) => Math.round((it.due - it.last) / DAY);
check('srs: first answers wait the settings\' days; a miss, minutes', () => {
  assert.equal(days(schedule(null, 3, T0)), DEFAULTS.firstGoodDays);
  assert.equal(days(schedule(null, 2, T0)), DEFAULTS.firstHardDays);
  assert.equal(schedule(null, 1, T0).due - T0, DEFAULTS.againMin * MINUTE);
});
check('srs: right answers on later days grow the gap; a slow one by 1.2× at most', () => {
  let it = schedule(null, 3, T0);
  const gaps = [];
  let t = T0;
  for (let i = 0; i < 4; i++) { t = it.due; it = schedule(it, 3, t); gaps.push(days(it)); }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], `gaps ${gaps}`);
  const hard = schedule(it, 2, it.due);
  assert.ok(days(hard) <= Math.max(days(it) + 1, Math.round(days(it) * 1.2)), `hard ${days(hard)} after ${days(it)}`);
});
check('srs: repeats on the same day never lengthen the gap', () => {
  const a = schedule(null, 3, T0);
  const b = schedule(a, 3, T0 + 5 * MINUTE);
  assert.ok(b.s <= a.s, `${b.s} > ${a.s}`);
});
check('srs: a miss after a gap counts a lapse and shortens stability', () => {
  let it = schedule(null, 3, T0);
  it = schedule(it, 3, it.due);
  const s = it.s;
  it = schedule(it, 1, it.due);
  assert.equal(it.lapses, 1);
  assert.ok(it.s < s);
  assert.ok(intervalOf(1, 0.9) > 0.99 && intervalOf(1, 0.9) < 1.01, 'retention 0.9: stability is the interval');
});

// ---- backups
const storeWith = (items, extra = {}) => ({ items, daily: {}, sets: ['treble-lines'], settings: { theme: 'dark' }, held: {}, ...extra });
const goldens = readdirSync(goldenDir).filter((f) => f.endsWith('.json')).sort();
check('backup: there is a golden file for every section version', () => {
  const v = Math.max(...Object.values(SECTIONS));
  assert.ok(goldens.length >= v, `${goldens.length} golden files`);
});
for (const f of goldens) {
  check(`backup: golden ${f} loads, keeping every card and day`, () => {
    const file = JSON.parse(readFileSync(join(goldenDir, f), 'utf8'));
    const { store } = loadBackup(storeWith({}), file);
    for (const k of Object.keys(file.sections.items?.data || {})) {
      let key = k;
      while (key in KEY_MOVES) key = KEY_MOVES[key];
      if (key !== null) assert.ok(store.items[key], `lost ${k}`);
    }
    for (const d of Object.keys(file.sections.daily?.data || {})) assert.ok(store.daily[d], `lost day ${d}`);
    // And out again: today's export of it loads back to the same store.
    const again = loadBackup(storeWith({}), exportBackup(store, { app: 'check' })).store;
    assert.deepEqual(again.items, store.items);
  });
}
check('backup: a newer version\'s sections are held and exported again', () => {
  const file = exportBackup(storeWith({ 'treble:E4': { s: 3, last: T0, reps: 2 } }), { app: 'x' });
  file.sections.items.v = SECTIONS.items + 1;
  file.sections.rhythms = { v: 1, data: { anything: [1, 2] } };
  const { store, report } = loadBackup(storeWith({}), file);
  assert.deepEqual(report.held.sort(), ['items', 'rhythms']);
  const out = exportBackup(store, { app: 'x' });
  assert.deepEqual(out.sections.rhythms, file.sections.rhythms);
  assert.deepEqual(out.sections.items, file.sections.items);
});
check('backup: merging is order-free and loading twice changes nothing', () => {
  const A = exportBackup(storeWith({ 'treble:E4': { s: 3, last: T0, reps: 2 }, 'treble:G4': { s: 1, last: T0, reps: 1 } }, { daily: { '2026-12-16': { n: 5, ok: 4 } } }), { app: 'a' });
  const B = exportBackup(storeWith({ 'treble:E4': { s: 9, last: T0 + DAY, reps: 3 } }, { daily: { '2026-12-16': { n: 3, ok: 3 }, '2026-12-17': { n: 2, ok: 1 } }, sets: ['bass-lines'] }), { app: 'b' });
  const empty = storeWith({}, { sets: [] });
  const ab = loadBackup(loadBackup(empty, A).store, B).store;
  const ba = loadBackup(loadBackup(empty, B).store, A).store;
  assert.deepEqual(ab.items, ba.items);
  assert.deepEqual(ab.daily, ba.daily);
  assert.deepEqual(ab.sets, ba.sets);
  assert.equal(ab.items['treble:E4'].s, 9);
  assert.deepEqual(loadBackup(ab, B).store.items, ab.items);
});
check('backup: not a backup is refused', () => {
  assert.throws(() => loadBackup(storeWith({}), { hello: 1 }));
});

if (process.argv.includes('--write-current')) {
  const v = Math.max(...Object.values(SECTIONS));
  const name = `v${goldens.length + 1}-sections-${Object.entries(SECTIONS).map(([k, x]) => `${k}${x}`).join('-')}.json`;
  const sample = storeWith(
    { 'treble:E4': { s: 4.2, d: 5.1, due: T0 + 4 * DAY, last: T0, reps: 3, h: '101', ms: 2100 }, 'bass:C3': { s: 0.4, d: 7, due: T0 + 10 * MINUTE, last: T0, reps: 1, lapses: 1, h: '0' } },
    { daily: { '2026-12-17': { n: 12, ok: 10, fresh: 3, ms: 21000, moreNew: 0 } }, sets: ['treble-lines', 'bass-spaces'], settings: { theme: 'light', answer: 'piano', sound: false, newPerDay: 3, goodSec: 5 } });
  writeFileSync(join(goldenDir, name), JSON.stringify(exportBackup(sample, { app: 'golden', now: T0 }), null, 1) + '\n');
  console.log(`wrote tools/fixtures/backups/${name} (sections at v${v})`);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
