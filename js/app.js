// Read Music: the pages and the practice loop. See docs/implementation-notes.md.
import { SETS, ALL_CARDS, CARD_BY_KEY, LETTERS, parseNote, posOn, describePos, CLEFS } from './notes.js';
import { staffSvg } from './staff.js';
import { schedule, stateOf, dayKey, DAY } from './srs.js';
import { loadStore, saveStore, settings, setSetting, resetProgress } from './store.js';
import { exportBackup, loadBackup } from './backup.js';
import { playNote } from './audio.js';
import { APP_VERSION } from '../version.js';

const $ = (sel) => document.querySelector(sel);
const ROUND = 20;          // cards in a round, at most
const RETRY_GAP = 3;       // a missed card comes back this many cards later in the round
const NEXT_DELAY = 650;    // ms after a right answer before the next card

const state = {
  queue: [],               // [{ key, intro }]
  current: null,
  shownAt: 0,
  awaiting: false,         // a wrong answer: waiting for the right one before moving on
  locked: false,           // between a right answer and the next card
  round: { n: 0, ok: 0, ms: 0 },
  extra: false,            // "Practise anyway": a round beyond what's due
};

// ---- Practice ---------------------------------------------------------------------------------

const enabledCards = () => {
  const on = new Set(loadStore().sets);
  return ALL_CARDS.filter((c) => on.has(c.set));
};

function today() {
  const s = loadStore();
  return (s.daily[dayKey(Date.now())] ||= { n: 0, ok: 0, fresh: 0, ms: 0, moreNew: 0 });
}

const newLeft = () => Math.max(0, settings().newPerDay + (today().moreNew || 0) - (today().fresh || 0));

function counts(now = Date.now()) {
  const items = loadStore().items;
  const cards = enabledCards();
  const due = cards.filter((c) => items[c.key] && items[c.key].due <= now).length;
  const unseen = cards.filter((c) => !items[c.key]).length;
  return { due, unseen, fresh: Math.min(unseen, newLeft()) };
}

function buildRound() {
  const now = Date.now();
  const items = loadStore().items;
  const cards = enabledCards();
  let queue;
  if (state.extra) {
    // Practise anyway: cards already met, the least sure first, shuffled a little.
    queue = cards.filter((c) => items[c.key])
      .sort((a, b) => (items[a.key].s + Math.random() * 2) - (items[b.key].s + Math.random() * 2))
      .slice(0, ROUND).map((c) => ({ key: c.key }));
  } else {
    const due = cards.filter((c) => items[c.key] && items[c.key].due <= now)
      .sort((a, b) => items[a.key].due - items[b.key].due);
    const fresh = cards.filter((c) => !items[c.key]).slice(0, newLeft());
    queue = due.slice(0, Math.max(ROUND - fresh.length * 2, 4)).map((c) => ({ key: c.key }));
    shuffle(queue);
    // Each new note: shown with its name first, then asked a few cards later.
    fresh.slice(0, Math.floor(ROUND / 2)).forEach((c, i) => {
      const at = Math.min(queue.length, i * 3);
      queue.splice(at, 0, { key: c.key, intro: true });
      queue.splice(Math.min(queue.length, at + 3), 0, { key: c.key });
    });
  }
  state.queue = queue;
  state.round = { n: 0, ok: 0, ms: 0 };
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startRound({ extra = false } = {}) {
  state.extra = extra;
  buildRound();
  $('#done').hidden = true;
  $('#card').hidden = false;
  $('#pad').hidden = false;
  nextCard();
}

function nextCard() {
  state.awaiting = false;
  state.locked = false;
  // Don't show the same note twice running when there's another to show.
  let i = 0;
  if (state.current && state.queue.length > 1 && state.queue[0].key === state.current.key && !state.queue[0].intro) i = 1;
  const [card] = state.queue.splice(i, 1);
  state.current = card || null;
  updateCounts();
  if (!card) return showDone();
  const { clef, note } = CARD_BY_KEY[card.key];
  const pos = posOn(clef, note);
  if (card.intro) {
    const { letter } = parseNote(note);
    $('#staff-wrap').innerHTML = staffSvg(clef, { notes: [{ note, label: letter, cls: 'intro' }], title: `${letter}, ${describePos(pos)} of the ${clef} staff` });
    say(`<b>New note: ${letter}</b>, ${describePos(pos)}. Tap ${letter} to go on.`, 'intro');
    if (settings().sound) playNote(note);
  } else {
    $('#staff-wrap').innerHTML = staffSvg(clef, { notes: [{ note }], title: `A note on the ${clef} staff. Which is it?` });
    say('Which note is it?');
  }
  renderPad();
  state.shownAt = performance.now();
}

function answer(letter, btn) {
  const card = state.current;
  if (!card || state.locked) return;
  const { clef, note } = CARD_BY_KEY[card.key];
  const right = parseNote(note).letter;
  const ok = letter === right;

  if (card.intro || state.awaiting) {
    // Only the right letter moves on from a new note, or from a miss.
    if (!ok) { flash(btn, 'again'); return; }
    if (card.intro) {
      const t = today();
      t.fresh = (t.fresh || 0) + 1;
      saveStore();
    }
    if (settings().sound) playNote(note);
    flash(btn, 'good');
    state.locked = true;
    setTimeout(nextCard, 350);
    return;
  }

  const ms = Math.round(performance.now() - state.shownAt);
  const g = !ok ? 1 : ms <= settings().goodSec * 1000 ? 3 : 2;
  const store = loadStore();
  const prev = store.items[card.key];
  const it = schedule(prev, g, Date.now());
  if (ok) it.ms = Math.round(prev?.ms ? prev.ms * 0.7 + ms * 0.3 : ms);  // a running average of right answers' times
  store.items[card.key] = it;
  const t = today();
  t.n++; if (ok) { t.ok++; t.ms += ms; }
  saveStore(store);
  state.round.n++; if (ok) { state.round.ok++; state.round.ms += ms; }
  if (settings().sound) playNote(note);

  const secs = (ms / 1000).toFixed(1);
  if (ok) {
    flash(btn, 'good');
    say(g === 3 ? `${right}: right, ${secs} s` : `${right}: right, but slow (${secs} s), so it'll come back sooner`, g === 3 ? 'good' : 'hard');
    $('#staff-wrap').innerHTML = staffSvg(clef, { notes: [{ note, cls: 'good', label: right }] });
    state.locked = true;
    setTimeout(nextCard, g === 3 ? NEXT_DELAY : NEXT_DELAY * 2.5);
  } else {
    flash(btn, 'again', true);
    say(`It's ${right}, ${describePos(posOn(clef, note))}. Tap ${right} to go on.`, 'again');
    $('#staff-wrap').innerHTML = staffSvg(clef, { notes: [{ note, cls: 'again', label: right }] });
    markRight(right);
    state.awaiting = true;
    state.queue.splice(Math.min(state.queue.length, RETRY_GAP - 1), 0, { key: card.key });
  }
}

// The line under the staff: what to do, then how the answer went. One line (two when it wraps), so
// nothing below it moves as it changes. Screen readers hear it (aria-live).
function say(html, cls = '') {
  const el = $('#prompt');
  el.innerHTML = html;
  el.className = `prompt ${cls}`;
}

function flash(btn, cls, keep = false) {
  if (!btn) return;
  btn.classList.remove('good', 'again');
  void btn.offsetWidth;  // restart the animation
  btn.classList.add(cls);
  if (!keep) setTimeout(() => btn.classList.remove(cls), 500);
}

function markRight(letter) {
  document.querySelectorAll('#pad [data-letter]').forEach((b) => b.classList.toggle('show-right', b.dataset.letter === letter));
}

function renderPad() {
  const pad = $('#pad');
  const mode = settings().answer;
  pad.className = `pad ${mode}`;
  if (mode === 'piano') {
    // One octave, C to B. The black keys are drawn but not answers yet: no sharps or flats in the sets.
    const blacks = [1, 2, 4, 5, 6];  // after C, D, F, G, A
    pad.innerHTML = `<div class="keys">${LETTERS.map((l) => `<button type="button" class="white" data-letter="${l}" aria-label="${l}"></button>`).join('')}${blacks.map((i) => `<span class="black" style="--i:${i}" aria-hidden="true"></span>`).join('')}</div>`;
  } else {
    pad.innerHTML = LETTERS.map((l) => `<button type="button" class="letter" data-letter="${l}">${l}</button>`).join('');
  }
}

function updateCounts() {
  const c = counts();
  const left = state.queue.filter((q) => !q.intro).length + (state.current && !state.current.intro ? 1 : 0);
  $('#counts').textContent = state.current ? `${left} to go` : `${c.due} due · ${c.fresh} new`;
  const names = SETS.filter((s) => loadStore().sets.includes(s.id)).map((s) => s.name);
  $('#sets-summary').textContent = names.length === 0 ? 'Choose notes' : names.length <= 2 ? names.join(', ') : `${names.length} note sets`;
}

function showDone() {
  $('#card').hidden = true;
  $('#pad').hidden = true;
  $('#done').hidden = false;
  const c = counts();
  const r = state.round;
  const lines = [];
  if (loadStore().sets.length === 0) {
    $('#done-title').textContent = 'No notes chosen';
    lines.push('Choose some notes to practise with the button above.');
  } else if (r.n) {
    $('#done-title').textContent = 'Round done';
    lines.push(`${r.n} answered, ${Math.round((100 * r.ok) / r.n)}% right${r.ok ? `, ${(r.ms / r.ok / 1000).toFixed(1)} s on average` : ''}.`);
  } else {
    $('#done-title').textContent = c.due || c.fresh ? 'Ready' : 'All caught up';
  }
  if (!c.due && !c.fresh && loadStore().sets.length) {
    const next = nextDue();
    lines.push(next ? `Nothing due. The next note comes back ${whenText(next)}.` : 'Nothing due.');
    if (c.unseen) lines.push(`${c.unseen} new note${c.unseen > 1 ? 's' : ''} still to learn in these sets.`);
  } else if (c.due || c.fresh) {
    lines.push(`${c.due} due, ${c.fresh} new.`);
  }
  $('#done-text').innerHTML = lines.map((l) => `<span>${l}</span>`).join(' ');
  $('#again-btn').hidden = !(c.due || c.fresh);
  $('#again-btn').textContent = r.n ? 'Another round' : 'Start';
  $('#more-new-btn').hidden = !!(c.due || c.fresh) || !c.unseen;
  $('#extra-btn').hidden = !!(c.due || c.fresh) || !enabledCards().some((x) => loadStore().items[x.key]);
}

function nextDue() {
  const items = loadStore().items;
  const dues = enabledCards().map((c) => items[c.key]?.due).filter(Boolean);
  return dues.length ? Math.min(...dues) : null;
}

function whenText(t) {
  const mins = Math.round((t - Date.now()) / 60000);
  if (mins < 60) return `in ${Math.max(1, mins)} minute${mins === 1 ? '' : 's'}`;
  if (mins < 60 * 20) return `in ${Math.round(mins / 60)} hour${Math.round(mins / 60) === 1 ? '' : 's'}`;
  const days = Math.round((t - Date.now()) / DAY);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}

// ---- The note-set dialog ------------------------------------------------------------------------

function renderSets() {
  const s = loadStore();
  const on = new Set(s.sets);
  $('#sets-list').innerHTML = Object.entries(CLEFS).map(([clef, c]) => `
    <h3>${c.name}</h3>
    ${SETS.filter((x) => x.clef === clef).map((x) => {
      const learnt = x.notes.filter((n) => s.items[`${clef}:${n}`]).length;
      return `<label class="set-row">
        <input type="checkbox" value="${x.id}" ${on.has(x.id) ? 'checked' : ''}>
        <span class="set-text"><span class="set-name">${x.name}</span>
          <span class="muted small">${x.notes.map((n) => parseNote(n).letter).join(' ')} · ${learnt ? `${learnt} of ${x.notes.length} met` : 'not started'}</span></span>
        <span class="set-staff" aria-hidden="true">${staffSvg(clef, { notes: x.notes.map((note) => ({ note })), width: 120 })}</span>
      </label>`;
    }).join('')}`).join('');
}

function openSets() {
  renderSets();
  openDialog($('#sets-dialog'));
}

let setsChanged = false;
$('#sets-list').addEventListener('change', () => {
  setsChanged = true;
  const s = loadStore();
  s.sets = [...document.querySelectorAll('#sets-list input:checked')].map((i) => i.value);
  saveStore(s);
});

$('#sets-dialog').addEventListener('close', () => {
  // A changed choice changes what's due: start a new round. Unchanged, the card on screen stays.
  if (!setsChanged) return;
  setsChanged = false;
  state.current = null;
  state.queue = [];
  state.round = { n: 0, ok: 0, ms: 0 };
  updateCounts();
  startRound();
});

// Every way out of a dialog: ✕ and its buttons (data-close), Escape (the browser's), the backdrop.
function openDialog(d) {
  d.showModal();
}
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
});

// ---- Progress --------------------------------------------------------------------------------

function renderProgress() {
  const s = loadStore();
  const now = Date.now();
  const t = s.daily[dayKey(now)] || {};
  // Days in a row with practice; today not done yet doesn't break it.
  let streak = 0;
  for (let d = t.n ? now : now - DAY; (s.daily[dayKey(d)]?.n || 0) > 0; d -= DAY) streak++;
  const states = ALL_CARDS.map((c) => stateOf(s.items[c.key]));
  const solid = states.filter((x) => x === 'solid').length;
  const learning = states.filter((x) => x === 'learning').length;

  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = s.daily[dayKey(now - i * DAY)] || {};
    days.push({ n: d.n || 0, label: new Date(now - i * DAY).toLocaleDateString(undefined, { weekday: 'narrow' }) });
  }
  const max = Math.max(10, ...days.map((d) => d.n));

  $('#progress').innerHTML = `
    <div class="tiles">
      <div class="tile"><span class="tile-num">${t.n || 0}</span><span class="tile-label">answered today${t.n ? `, ${Math.round((100 * t.ok) / t.n)}% right` : ''}</span></div>
      <div class="tile"><span class="tile-num">${streak}</span><span class="tile-label">day${streak === 1 ? '' : 's'} in a row</span></div>
      <div class="tile"><span class="tile-num">${solid}</span><span class="tile-label">notes solid, ${learning} learning</span></div>
    </div>
    <div class="card">
      <h2>The last two weeks</h2>
      <div class="bars" role="img" aria-label="Notes answered each day for the last 14 days: ${days.map((d) => d.n).join(', ')}">
        ${days.map((d) => `<div class="bar"><div class="bar-fill" style="height:${(100 * d.n) / max}%"></div><span>${d.label}</span></div>`).join('')}
      </div>
    </div>
    ${SETS.map((x) => `
      <div class="card set-progress">
        <h2>${x.name}</h2>
        <div class="chips">${x.notes.map((n) => {
          const it = s.items[`${x.clef}:${n}`];
          const st = stateOf(it);
          const sec = it?.ms ? `${(it.ms / 1000).toFixed(1)} s` : '';
          return `<button type="button" class="note-chip ${st}" data-play="${n}" aria-label="${n}, ${st}${sec ? `, ${sec}` : ''}">${n}<small>${sec || st}</small></button>`;
        }).join('')}</div>
      </div>`).join('')}
    <p class="muted small legend"><span class="dot learning"></span> learning <span class="dot solid"></span> solid: comes back in three weeks or more. Times are each note's usual answer time.</p>`;
}

$('#progress').addEventListener('click', (e) => {
  const b = e.target.closest('[data-play]');
  if (b) playNote(b.dataset.play);
});

// ---- Settings --------------------------------------------------------------------------------

function renderSettings() {
  const st = settings();
  document.querySelectorAll('.seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => {
      const on = String(st[seg.dataset.setting]) === b.dataset.value;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', on);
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
    $('#backup-msg').textContent = `Loaded and merged: ${n} note${n === 1 ? '' : 's'} with progress.${report.held.length ? ' Some parts are from a newer version: kept for it.' : ''}`;
    applyTheme();
    renderSettings();
  } catch (err) {
    $('#backup-msg').textContent = err instanceof SyntaxError ? 'That file isn’t a backup (it isn’t JSON).' : err.message;
  }
});

$('#reset-btn').addEventListener('click', () => {
  $('#confirm-title').textContent = 'Reset progress?';
  $('#confirm-text').textContent = 'Every note goes back to new, and the day counts are cleared. Settings stay. Export a backup first if you might want it back.';
  openDialog($('#confirm-dialog'));
});
$('#confirm-yes').addEventListener('click', () => {
  resetProgress();
  $('#confirm-dialog').close();
  $('#backup-msg').textContent = 'Progress reset.';
});

// ---- Pages -----------------------------------------------------------------------------------

// Sections (the tab bar) and their pages (the switch at the top). Each section comes back to the page
// it was last on, as learnthai's do; remembered in the store's `nav` (this device's own: not backed up).
const SECTIONS_PAGES = { notes: ['learn', 'practise', 'progress'], settings: ['settings'] };
const DEFAULT_PAGE = { notes: 'practise', settings: 'settings' };
const ALL_PAGES = Object.values(SECTIONS_PAGES).flat();
let page = 'practise';

const sectionOf = (p) => Object.keys(SECTIONS_PAGES).find((s) => SECTIONS_PAGES[s].includes(p));

function showSection(sec) {
  const nav = loadStore().nav || {};
  const p = nav.pages?.[sec];
  showPage(SECTIONS_PAGES[sec].includes(p) ? p : DEFAULT_PAGE[sec]);
}

function showPage(p) {
  page = p;
  const sec = sectionOf(p);
  for (const k of ALL_PAGES) $(`#page-${k}`).hidden = k !== p;
  document.querySelectorAll('.section-bar [data-section]').forEach((el) => { el.hidden = el.dataset.section !== sec; });
  document.querySelectorAll('.page-switch [data-page]').forEach((b) => b.setAttribute('aria-checked', b.dataset.page === p));
  document.querySelectorAll('.tabbar [data-section]').forEach((b) => {
    if (b.dataset.section === sec) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const s = loadStore();
  s.nav = { section: sec, pages: { ...(s.nav?.pages || {}), [sec]: p } };
  saveStore(s);
  if (p === 'progress') renderProgress();
  if (p === 'settings') renderSettings();
  if (p === 'practise') {
    if (!state.current) startRound({ extra: state.extra });
    else renderPad();  // the answer mode may have changed
  }
  window.scrollTo(0, 0);
}

$('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-section]');
  if (b) showSection(b.dataset.section);
});

$('.section-bar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-page]');
  if (b) showPage(b.dataset.page);
});

$('#pad').addEventListener('click', (e) => {
  const b = e.target.closest('[data-letter]');
  if (b) answer(b.dataset.letter, b);
});

// A to G on a keyboard answers too.
document.addEventListener('keydown', (e) => {
  if (page !== 'practise' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  const l = e.key.toUpperCase();
  if (LETTERS.includes(l)) answer(l, document.querySelector(`#pad [data-letter="${l}"]`));
});

$('#sets-btn').addEventListener('click', openSets);
$('#again-btn').addEventListener('click', () => startRound());
$('#extra-btn').addEventListener('click', () => startRound({ extra: true }));
$('#more-new-btn').addEventListener('click', () => {
  today().moreNew = (today().moreNew || 0) + settings().newPerDay;
  saveStore();
  startRound();
});

document.querySelectorAll('.learn-staff').forEach((el) => {
  const notes = el.dataset.notes.split(',');
  el.innerHTML = staffSvg(el.dataset.staff, {
    notes: notes.map((note) => ({ note, label: el.dataset.labels ? parseNote(note).letter : '' })),
    width: Math.max(150, 70 + notes.length * 26),
    title: `${el.dataset.staff} staff: ${notes.map((n) => parseNote(n).letter).join(' ')}`,
  });
  el.addEventListener('click', () => notes.forEach((n, i) => setTimeout(() => playNote(n, { dur: 0.9 }), i * 380)));
});
document.querySelectorAll('.good-sec').forEach((el) => { el.textContent = settings().goodSec; });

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

// tools/phone_shots.py plays a round through this (?test): it needs to know the right answer.
if (new URLSearchParams(location.search).has('test')) window.__readmusic = { state, CARD_BY_KEY };

applyTheme();
showSection(loadStore().nav?.section in SECTIONS_PAGES ? loadStore().nav.section : 'notes');
