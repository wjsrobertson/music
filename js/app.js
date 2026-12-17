// Read Music: the sections, their pages, Settings, backups and updates. See docs/implementation-notes.md.
// The practice loop is js/practice.js, for any deck (js/decks.js); Home, all of Progress, js/home.js.
import { parseNote } from './notes.js';
import { staffSvg } from './staff.js';
import { rhythmSvg } from './rhythm.js';
import { dayKey } from './srs.js';
import { loadStore, saveStore, settings, setSetting, resetProgress } from './store.js';
import { exportBackup, loadBackup } from './backup.js';
import { playNote, playRhythm, playPhrase } from './audio.js';
import { DECKS } from './decks.js';
import { Practice } from './practice.js';
import { scoreSvg } from './score.js';
import { sounding } from './keys.js';
import { Reader } from './read.js';
import { SYMBOL_SETS, symbolsDeck } from './symbols.js';
import { renderHome } from './home.js';
import { APP_VERSION } from '../version.js';

const $ = (sel) => document.querySelector(sel);

// ---- Sections and pages ------------------------------------------------------------------------
// Sections are the tab bar; a section's pages are the switch at the top (2026-12-17, the user's call,
// as learnthai's). Each section comes back to the page it was last on, kept in the store's `nav`
// (this device's own: not backed up). A page's element is #page-<section>-<page>.
// A section new to its subject opens on Learn the first time; Notes, on Practise. The app opens on
// Home (2026-12-17, as learnthai's), which is all of Progress: the sections' own Progress pages went
// the same day (the user's call).
const LPP = ['learn', 'practise'];
const SECTIONS = {
  home: { pages: ['home'], first: 'home' },
  notes: { pages: LPP, first: 'practise' },
  rhythm: { pages: LPP, first: 'learn' },
  read: { pages: LPP, first: 'learn' },
  settings: { pages: ['settings'], first: 'settings' },
};
let reader = null;
const practices = {};
let shown = { section: 'home', page: 'home' };

function showSection(sec) {
  const p = loadStore().nav?.pages?.[sec];
  showPage(sec, SECTIONS[sec].pages.includes(p) ? p : SECTIONS[sec].first);
}

function showPage(sec, p) {
  shown = { section: sec, page: p };
  document.querySelectorAll('main > .page').forEach((el) => { el.hidden = el.id !== `page-${sec}-${p}`; });
  document.querySelectorAll('.section-bar > [data-section]').forEach((el) => { el.hidden = el.dataset.section !== sec; });
  document.querySelectorAll(`.page-switch[data-section="${sec}"] [data-page]`).forEach((b) => b.setAttribute('aria-checked', b.dataset.page === p));
  document.querySelectorAll('.tabbar [data-section]').forEach((b) => {
    if (b.dataset.section === sec) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const s = loadStore();
  s.nav = { ...(s.nav || {}), section: sec, pages: { ...(s.nav?.pages || {}), [sec]: p } };  // homeOpen kept
  saveStore(s);
  if (p === 'practise') (sec === 'read' ? readerNow() : practiceFor(sec)).resume();
  if (p === 'settings') renderSettings();
  if (p === 'home') renderHome($('#page-home-home .home'), (k) => practiceFor(k).counts());
  window.scrollTo(0, 0);
}

function readerNow() {
  return (reader ||= new Reader($('#page-read-practise'), { onOptions: () => { readChanged = false; $('#read-dialog').showModal(); } }));
}
let readChanged = false;
$('#read-dialog').addEventListener('click', (e) => { if (e.target.closest('.seg button')) readChanged = true; });
$('#read-dialog').addEventListener('close', () => { if (readChanged) readerNow().fresh(); readChanged = false; });

// Home's buttons (data-act): practise:<sec> opens its Practise; only:<sec>:<keys> practises those cards;
// set:<sec>:<id> chooses that set and starts a round. A card (data-play) is heard.
$('#page-home-home').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act], [data-play]');
  if (!b) return;
  if (b.dataset.play) {
    const [sec, key] = b.dataset.play.split('|');
    DECKS[sec].play(DECKS[sec].byKey[key]);
    return;
  }
  // Card keys have colons of their own (treble:E4): the rest after the section is one argument.
  const [act, sec, ...rest] = b.dataset.act.split(':');
  const arg = rest.join(':');
  if (act === 'set') {
    const s = loadStore();
    if (!s.sets.includes(arg)) s.sets.push(arg);
    saveStore(s);
    practiceFor(sec).restart();
  }
  showPage(sec, 'practise');
  if (act === 'only') practiceFor(sec).start({ only: arg.split(',') });
});

function practiceFor(sec) {
  return (practices[sec] ||= new Practice($(`#page-${sec}-practise`), DECKS[sec], { onSets: openSets }));
}

$('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-section]');
  if (b) showSection(b.dataset.section);
});

$('.section-bar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-page]');
  if (b) showPage(b.closest('[data-section]').dataset.section, b.dataset.page);
});

// Keys answer on a Practise page: A to G for notes; 1 2 3 4, q w e and h for beats.
document.addEventListener('keydown', (e) => {
  if (shown.page !== 'practise' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (shown.section === 'read') { if (e.key === ' ') e.preventDefault(); readerNow().key(e.key); return; }
  practiceFor(shown.section).key(e.key);
});

// ---- The set dialog, for any deck -----------------------------------------------------------------

let setsDeck = null;
let setsChanged = false;

function openSets(deck) {
  setsDeck = deck;
  setsChanged = false;
  const s = loadStore();
  const on = new Set(s.sets);
  $('#sets-list').innerHTML = deck.groups.map((g) => `
    <h3>${g.name}</h3>
    ${g.sets.map((set) => {
      const cards = deck.sets.find((x) => x.id === set.id).cards;
      const met = cards.filter((c) => s.items[c.key]).length;
      return `<label class="set-row">
        <input type="checkbox" value="${set.id}" ${on.has(set.id) ? 'checked' : ''}>
        <span class="set-text"><span class="set-name">${set.name}</span>
          <span class="muted small">${deck.setDetail(set)} · ${met ? `${met} of ${cards.length} met` : 'not started'}</span></span>
        <span class="set-staff" aria-hidden="true">${deck.setPreview(set)}</span>
      </label>`;
    }).join('')}`).join('');
  $('#sets-dialog').showModal();
}

$('#sets-list').addEventListener('change', () => {
  setsChanged = true;
  const s = loadStore();
  // This deck's sets as ticked; other decks' kept as they are.
  const mine = new Set(setsDeck.sets.map((x) => x.id));
  s.sets = [...s.sets.filter((id) => !mine.has(id)), ...[...document.querySelectorAll('#sets-list input:checked')].map((i) => i.value)];
  saveStore(s);
});

$('#sets-dialog').addEventListener('close', () => {
  // A changed choice changes what's due: a new round. Unchanged, the card on screen stays.
  if (setsChanged) practiceFor(setsDeck.id).restart();
  setsChanged = false;
});

// Every way out of a dialog: ✕ and its buttons (data-close), Escape (the browser's), the backdrop.
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
});

// ---- Learn pages' examples ------------------------------------------------------------------------
// Notes: a staff of notes (data-staff, data-notes). Rhythm: a rhythm (data-rhythm, in rhythm.js's
// notation; data-labels, words under each note, split on |). Tap either to hear it.

document.querySelectorAll('.learn-staff').forEach((el) => {
  const notes = el.dataset.notes.split(',');
  el.innerHTML = staffSvg(el.dataset.staff, {
    notes: notes.map((note) => ({ note, label: el.dataset.labels ? parseNote(note).letter : '' })),
    width: Math.max(150, 70 + notes.length * 26),
    title: `${el.dataset.staff} staff: ${notes.map((n) => parseNote(n).letter).join(' ')}`,
  });
  el.addEventListener('click', () => notes.forEach((n, i) => playNote(n, { dur: 0.9, at: i * 0.38 })));
});

document.querySelectorAll('.learn-rhythm').forEach((el) => {
  el.innerHTML = rhythmSvg(el.dataset.rhythm, { labels: el.dataset.labels ? el.dataset.labels.split('|') : [], title: el.dataset.title || '' });
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', `Play: ${el.dataset.title || 'this rhythm'}`);
  const play = () => playRhythm(el.dataset.rhythm, { bpm: Number(el.dataset.bpm) || 80 });
  el.addEventListener('click', play);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } });
});
// Keys and Intervals: a short score (data-score: NOTE:LENGTH=label, chords with +, | a barline;
// data-key, data-ts, data-clef). Tap it to hear it, in its key.
const LEN = { w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25 };
function parseScore(str) {
  return str.trim() ? str.trim().split(/\s+/).map((t) => {
    if (t === '|' || t === '||' || t === 'end') return { bar: t };
    const [body, label] = t.split('=');
    const [notes, len] = body.split(':');
    const dot = len.endsWith('.');
    return { notes: notes.split('+'), n: dot ? len.slice(0, -1) : len, dot, label: label?.replace(/_/g, ' ') };
  }) : [];
}
document.querySelectorAll('.learn-score').forEach((el) => {
  const events = parseScore(el.dataset.score);
  const key = el.dataset.key || '';
  el.innerHTML = scoreSvg({ clef: el.dataset.clef || 'treble', key, ts: el.dataset.ts || '', events, minWidth: 110, bottom: 40 });
  if (!events.some((e) => e.notes)) return;
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', 'Play this example');
  const play = () => {
    // A bar's accidentals hold to its end, as the page says.
    let held = {};
    const items = [];
    for (const e of events) {
      if (e.bar) { held = {}; continue; }
      const notes = e.notes.map((n) => {
        const m = /^([A-G])(#|b|n)?(-?\d)$/.exec(n);
        if (m[2]) held[m[1] + m[3]] = m[2];
        const a = held[m[1] + m[3]];
        return sounding(a ? `${m[1]}${a}${m[3]}` : n, key);
      });
      items.push({ notes, beats: LEN[e.n] * (e.dot ? 1.5 : 1) });
    }
    playPhrase(items, { bpm: 96 });
  };
  el.addEventListener('click', play);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } });
});

// Symbols' Learn: each set, its marks as Practise draws them, with their meanings.
$('.symbol-learn').innerHTML = SYMBOL_SETS.map((set) => `
  <details class="learn">
    <summary>${set.name}: ${set.hint.toLowerCase()}</summary>
    ${set.cards.map((c) => `<button type="button" class="symbol-row" data-key="${c.key}">
      <span class="symbol-art" aria-hidden="true">${symbolsDeck.show(c, '')}</span>
      <span class="symbol-text"><b>${c.short}</b><span>${c.meaning}</span></span></button>`).join('')}
  </details>`).join('');
$('.symbol-learn').addEventListener('click', (e) => {
  const b = e.target.closest('[data-key]');
  if (b) symbolsDeck.play(symbolsDeck.byKey[b.dataset.key]);
});

document.querySelectorAll('.good-sec').forEach((el) => { el.textContent = settings().goodSec; });

// ---- Settings ---------------------------------------------------------------------------------

function renderSettings() {
  const st = settings();
  document.querySelectorAll('.seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(st[seg.dataset.setting]) === b.dataset.value);
    });
  });
  $('#version').textContent = APP_VERSION;
}

document.querySelectorAll('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const k = seg.dataset.setting;
  const raw = b.dataset.value;
  const v = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw) ? Number(raw) : raw;
  setSetting(k, v);
  if (k === 'theme') applyTheme();
  if (k === 'goodSec') document.querySelectorAll('.good-sec').forEach((el) => { el.textContent = v; });
  renderSettings();
}));

function applyTheme() {
  document.documentElement.dataset.theme = settings().theme;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]').content = bg;
}

$('#export-btn').addEventListener('click', () => {
  const file = exportBackup(loadStore(), { app: APP_VERSION });
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `readmusic-backup-${dayKey(Date.now())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('#backup-msg').textContent = 'Exported.';
});

$('#load-btn').addEventListener('click', () => $('#load-file').click());
$('#load-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const { store, report } = loadBackup(loadStore(), JSON.parse(await f.text()));
    saveStore(store);
    const n = Object.keys(store.items).length;
    $('#backup-msg').textContent = `Loaded and merged: ${n} card${n === 1 ? '' : 's'} with progress.${report.held.length ? ' Some parts are from a newer version: kept for it.' : ''}`;
    for (const p of Object.values(practices)) p.restart();
    applyTheme();
    renderSettings();
  } catch (err) {
    $('#backup-msg').textContent = err instanceof SyntaxError ? 'That file isn’t a backup (it isn’t JSON).' : err.message;
  }
});

$('#reset-btn').addEventListener('click', () => {
  $('#confirm-title').textContent = 'Reset progress?';
  $('#confirm-text').textContent = 'Everything goes back to new, in every section, and the day counts are cleared. Settings stay. Export a backup first if you might want it back.';
  $('#confirm-dialog').showModal();
});
$('#confirm-yes').addEventListener('click', () => {
  resetProgress();
  for (const p of Object.values(practices)) p.restart();
  $('#confirm-dialog').close();
  $('#backup-msg').textContent = 'Progress reset.';
});

// ---- Offline and updates (sw.js) -----------------------------------------------------------

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'updated' && e.data.version !== APP_VERSION) $('#update-bar').hidden = false;
  });
  const check = () => navigator.serviceWorker.controller?.postMessage({ type: 'refresh' });
  navigator.serviceWorker.ready.then(check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
$('#update-btn').addEventListener('click', () => location.reload());

// tools/phone_shots.py plays rounds through this (?test): it needs to know the right answers.
if (new URLSearchParams(location.search).has('test')) window.__readmusic = { practices, practiceFor, DECKS, readerNow, showPage };

applyTheme();
// Opens on Home, as learnthai's; each section still comes back to the page it was last on.
showSection('home');
