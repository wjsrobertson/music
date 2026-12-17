// Home: where the app opens, and all of Progress (2026-12-17, the user: "learnthai keeps progress on the
// home page… compact versions of progress with links into the sections", then "Rather than deep linking
// into Progress from the home/progress page - it should have all the details there (expandable is fine).
// Again, please take a look at learnthai for ideas"). The sections' own Progress pages went.
//
// From learnthai's Home (its notes, 2026-12-01 and 2026-12-13):
//  - Try next first: one suggestion large, two more as rows, each button saying what it starts.
//  - The habit: this week against the last (answers, right, days), days in a row as a quiet line with
//    the best, and 12 weeks of days, a column a week, Monday at the top, today outlined.
//  - Cards by how well they're held: learning (under 7 days), young (7–21), solid (21 or more).
//  - Cards that keep slipping, each with its last answers as dots, and Practise these.
//  - Detail folds (amber Show … ▾, kept open per device); a button that leaves Home says where it goes.
//  - Periods in weeks: this week; how often you're right, the last 4 weeks; the calendar, 12.
import { dayKey, DAY, SOLID_DAYS } from './srs.js';
import { loadStore, saveStore } from './store.js';
import { DECKS, ALL_PREFIXES } from './decks.js';

const RATE_DAYS = 28;
const YOUNG_DAYS = 7;
const NAMES = { notes: 'Notes', rhythm: 'Rhythm', read: 'Read' };
const NOUN = { notes: ['note', 'notes'], rhythm: ['card', 'cards'] };
const ICONS = {
  notes: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  rhythm: '<path d="M9 3h6l3.5 18h-13z"/><path d="M12 16l5-11"/><path d="M7.5 13h9"/>',
  read: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (s, t) => s.daily[dayKey(t)] || {};

// A day's answers, every section (Read's are its notes; its read_n counts reads).
const CARD_PREFIXES = ALL_PREFIXES.filter((p) => p !== 'read_');
const answersOn = (d) => CARD_PREFIXES.reduce((n, p) => n + (d[p + 'n'] || 0), 0) + (d.read_notes || 0);
const rightOn = (d) => CARD_PREFIXES.reduce((n, p) => n + (d[p + 'ok'] || 0), 0) + (d.read_ok || 0);

// A sum over `days` days, ending `endsAgo` days ago.
function span(s, now, days, endsAgo, f) {
  let n = 0;
  for (let i = endsAgo; i < endsAgo + days; i++) n += f(day(s, now - i * DAY));
  return n;
}

export function streaks(s, now = Date.now()) {
  const did = (t) => answersOn(day(s, t)) > 0;
  let streak = 0;
  for (let t = did(now) ? now : now - DAY; did(t); t -= DAY) streak++;
  let best = 0, run = 0;
  for (let i = 400; i >= 0; i--) { run = did(now - i * DAY) ? run + 1 : 0; best = Math.max(best, run); }
  return { streak, best };
}

export const strength = (it) => (!it || it.s == null ? 'new' : it.s >= SOLID_DAYS ? 'solid' : it.s >= YOUNG_DAYS ? 'young' : 'learning');

// Cards missed twice or more in their last 8 answers and not right in each of their last 3; the most
// missed lately first.
export function slipping(deck, s) {
  const misses = (h) => (h.match(/0/g) || []).length;
  return deck.cards.map((c) => ({ c, h: s.items[c.key]?.h || '' }))
    .filter(({ h }) => misses(h) >= 2 && h.slice(-3) !== '111')
    .sort((a, b) => misses(b.h.slice(-4)) - misses(a.h.slice(-4)))
    .slice(0, 6);
}

const dots = (h) => `<span class="dots" role="img" aria-label="Last answers, oldest first: ${[...h].map((x) => (x === '1' ? 'right' : 'wrong')).join(', ')}">${[...h].map((x) => `<i class="${x === '1' ? 'ok' : 'miss'}"></i>`).join('')}</span>`;

// ---- Try next ------------------------------------------------------------------------------------

function suggestions(s, now, countsFor) {
  const out = [];
  for (const sec of ['notes', 'rhythm']) {
    const deck = DECKS[sec];
    const c = countsFor(sec);
    const [one, many] = NOUN[sec];
    const slips = slipping(deck, s);
    if (c.due) out.push({ score: 80 + Math.min(c.due, 15), title: `Review ${plural(c.due, one, many)} in ${NAMES[sec]}`, why: 'Due now: each comes back just before you\'d forget it.', act: `practise:${sec}`, go: 'Review them' });
    if (slips.length >= 3) out.push({ score: 75, title: `Practise ${slips.length} slipping ${many}`, why: `Missed more than once lately: ${slips.slice(0, 3).map(({ c: x }) => deck.chip(x)).join(', ')}${slips.length > 3 ? '…' : ''}`, act: `only:${sec}:${slips.map(({ c: x }) => x.key).join(',')}`, go: 'Practise these' });
    if (c.fresh) {
      const on = new Set(s.sets);
      const next = deck.cards.find((x) => on.has(x.set) && !s.items[x.key]);
      const set = deck.sets.find((x) => x.id === next?.set);
      out.push({ score: 60, title: `Learn ${c.fresh} new in ${NAMES[sec]}`, why: set ? `Next: ${set.name}. ${set.hint}.` : '', act: `practise:${sec}`, go: 'Learn them' });
    } else if (!c.due) {
      // Every card chosen met: the next set not chosen, in the deck's order.
      const allMet = deck.cards.filter((x) => s.sets.includes(x.set)).every((x) => s.items[x.key]);
      const set = deck.sets.find((x) => !s.sets.includes(x.id) && x.cards.some((y) => !s.items[y.key]));
      if (set && allMet) out.push({ score: 45, title: `Start ${set.name}`, why: `${set.hint}. In ${NAMES[sec]}.`, act: `set:${sec}:${set.id}`, go: 'Start it' });
    }
  }
  if (!day(s, now).read_n) out.push({ score: 55, title: 'Read two bars', why: 'Sight-reading puts notes and rhythm together.', act: 'practise:read', go: 'Read' });
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

function tryNext(s, now, countsFor) {
  const list = suggestions(s, now, countsFor);
  if (!list.length) return '';
  const [top, ...rest] = list;
  return `<section class="card pg try" aria-labelledby="try-h">
    <h2 id="try-h" class="pg-label">Try next</h2>
    <p class="try-title">${top.title}</p>
    ${top.why ? `<p class="muted small try-why">${top.why}</p>` : ''}
    <button class="btn primary try-go" type="button" data-act="${top.act}">${top.go}</button>
    ${rest.map((x) => `<button class="try-row" type="button" data-act="${x.act}"><span class="try-text"><b>${x.title}</b>${x.why ? `<span class="muted small">${x.why}</span>` : ''}</span><span class="btn-like">${x.go}</span></button>`).join('')}
  </section>`;
}

// ---- The habit -----------------------------------------------------------------------------------

function habit(s, now) {
  const week = (ago) => ({
    n: span(s, now, 7, ago, answersOn), ok: span(s, now, 7, ago, rightOn), days: span(s, now, 7, ago, (d) => (answersOn(d) ? 1 : 0)),
  });
  const a = week(0), b = week(7);
  const { streak, best } = streaks(s, now);
  const vs = (text) => `<span class="muted small vs">${text}</span>`;

  // 12 weeks, a column a week, Monday at the top; shaded in quarters of the busiest day.
  const dow = (new Date(now).getDay() + 6) % 7;  // Monday 0
  const monday = now - dow * DAY;
  const cells = [];
  let max = 1;
  for (let w = 11; w >= 0; w--) for (let r = 0; r < 7; r++) {
    const t = monday - w * 7 * DAY + r * DAY;
    const n = w === 0 && r > dow ? null : answersOn(day(s, t));
    if (n) max = Math.max(max, n);
    cells.push({ t, n, today: w === 0 && r === dow });
  }
  const label = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const cal = cells.map(({ t, n, today }) => (n == null ? '<i class="cal-day future"></i>'
    : `<i class="cal-day lv${n ? Math.ceil((4 * n) / max) : 0}${today ? ' today' : ''}" title="${label(t)}: ${plural(n, 'answer')}"></i>`)).join('');

  return `<section class="card pg" aria-labelledby="habit-h">
    <h2 id="habit-h">This week: ${plural(a.days, 'day')}, ${plural(a.n, 'answer')}</h2>
    <p class="muted small pg-quiet">${streak ? `${plural(streak, 'day')} in a row` : 'No days in a row yet'}${best > 1 ? ` · your best is ${best}` : ''}</p>
    <div class="figures">
      <div><b>${a.n}</b><span>answers</span>${b.n ? vs(`${b.n} the week before`) : ''}</div>
      <div><b>${pct(a.ok, a.n)}</b><span>right</span>${b.n ? vs(`${pct(b.ok, b.n)} the week before`) : ''}</div>
      <div><b>${a.days}</b><span>days</span>${b.days ? vs(`${b.days} the week before`) : ''}</div>
    </div>
    <div class="cal" role="img" aria-label="Answers each day for 12 weeks, a column a week, Monday at the top">${cal}</div>
    <p class="muted small cal-key">The last 12 weeks <i class="cal-day lv0"></i> none <i class="cal-day lv2"></i> some <i class="cal-day lv4"></i> most</p>
  </section>`;
}

// ---- A section's cards -----------------------------------------------------------------------------

function fold(id, open, label, body) {
  return `<details class="fold" data-fold="${id}"${open ? ' open' : ''}>
    <summary><span class="show">Show ${label}</span><span class="hide">Hide ${label}</span> <span aria-hidden="true" class="caret">▾</span></summary>
    ${body}</details>`;
}

const meter = (st, cls = '') => {
  const w = (k) => (100 * st.filter((v) => v === k).length) / (st.length || 1);
  return `<span class="meter ${cls}"><span class="m-solid" style="width:${w('solid')}%"></span><span class="m-young" style="width:${w('young')}%"></span><span class="m-learning" style="width:${w('learning')}%"></span></span>`;
};

function deckPanel(sec, s, now, counts, open) {
  const deck = DECKS[sec];
  const [one, many] = NOUN[sec];
  const on = new Set(s.sets);
  const chosen = deck.cards.filter((c) => on.has(c.set));
  const st = chosen.map((c) => strength(s.items[c.key]));
  const by = (k) => st.filter((v) => v === k).length;
  const p = deck.prefix;
  const sum = (f, days = RATE_DAYS) => span(s, now, days, 0, (d) => d[p + f] || 0);
  const n4 = sum('n'), ok4 = sum('ok'), ms4 = sum('ms');
  const slips = slipping(deck, s);
  const aside = counts.due || counts.fresh ? `${counts.due} due · ${counts.fresh} new today` : 'All caught up';

  // The sets chosen or started, each with how well its cards are held.
  const sets = deck.sets.filter((x) => on.has(x.id) || x.cards.some((c) => s.items[c.key]));
  const setRows = sets.map((x) => {
    const xs = x.cards.map((c) => strength(s.items[c.key]));
    const met = xs.filter((v) => v !== 'new').length;
    const solid = xs.filter((v) => v === 'solid').length;
    return `<div class="set-line">
      <span class="set-line-name">${x.name}${on.has(x.id) ? '' : ' <span class="muted small">· not chosen</span>'}</span>
      <span class="muted small">${met < x.cards.length ? `${met} of ${x.cards.length} met` : `${solid} of ${x.cards.length} solid`}</span>
      ${meter(xs, 'thin')}
    </div>`;
  }).join('');

  const chips = sets.map((x) => `<h3 class="chips-h">${x.name}</h3><div class="chips">${x.cards.map((c) => {
    const it = s.items[c.key];
    const k = strength(it);
    const t = it?.ms ? `${(it.ms / 1000).toFixed(1)} s` : '';
    return `<button type="button" class="note-chip ${k}" data-play="${sec}|${c.key}" aria-label="${deck.chipName(c)}, ${k}${t ? `, ${t}` : ''}"><span class="chip-face">${deck.chip(c)}</span><small>${t || k}</small></button>`;
  }).join('')}</div>`).join('');

  return `<section class="card pg" aria-labelledby="${sec}-h">
    <div class="pg-head"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[sec]}</svg><h2 id="${sec}-h">${NAMES[sec]}</h2>
      <button class="btn small-btn" type="button" data-act="practise:${sec}">Practise</button></div>
    <p class="muted small pg-quiet">${aside}</p>
    ${chosen.length ? `${meter(st)}
    <p class="small key-line"><span><i class="k solid"></i>${by('solid')} solid</span><span><i class="k young"></i>${by('young')} young</span><span><i class="k learning"></i>${by('learning')} learning</span><span class="muted">${by('new')} new · ${chosen.length} chosen</span></p>` : ''}
    <div class="figures">
      <div><b>${pct(ok4, n4)}</b><span>right</span></div>
      <div><b>${ok4 ? `${(ms4 / ok4 / 1000).toFixed(1)} s` : '–'}</b><span>usual answer</span></div>
      <div><b>${n4}</b><span>answers</span></div>
    </div>
    <p class="muted small pg-quiet">The last 4 weeks. Solid: held 3 weeks or more; young, 1 to 3.</p>
    ${slips.length ? `<h3 class="pg-sub">Keep slipping</h3>
      <div class="slips">${slips.map(({ c, h }) => `<button type="button" class="slip" data-play="${sec}|${c.key}" aria-label="${deck.chipName(c)}: hear it"><span class="chip-face">${deck.chip(c)}</span><span class="slip-name small muted">${deck.chipName(c) === deck.chip(c) ? '' : deck.chipName(c)}</span>${dots(h)}</button>`).join('')}</div>
      <button class="btn slips-go" type="button" data-act="only:${sec}:${slips.map(({ c }) => c.key).join(',')}">Practise these ${slips.length}</button>` : ''}
    <h3 class="pg-sub">Sets</h3>
    <div class="set-lines">${setRows || '<p class="muted small">None chosen yet: choose some on Practise.</p>'}</div>
    ${sets.length ? fold(`${sec}-cards`, open[`${sec}-cards`], `every ${one}`, `${chips}<p class="muted small legend">Under each, its usual answer time. Tap one to hear it.</p>`) : ''}
  </section>`;
}

function readPanel(s, now) {
  const f = (k, days = RATE_DAYS) => span(s, now, days, 0, (d) => d[k] || 0);
  const days = [];
  for (let i = 27; i >= 0; i--) days.push(day(s, now - i * DAY).read_n || 0);
  const max = Math.max(1, ...days);
  return `<section class="card pg" aria-labelledby="read-h">
    <div class="pg-head"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.read}</svg><h2 id="read-h">Read</h2>
      <button class="btn small-btn" type="button" data-act="practise:read">Read</button></div>
    <p class="muted small pg-quiet">${plural(f('read_n', 7), 'read')} this week, two bars each</p>
    <div class="figures">
      <div><b>${f('read_n')}</b><span>reads</span></div>
      <div><b>${pct(f('read_ok'), f('read_notes'))}</b><span>notes right</span></div>
      <div><b>${pct(f('read_ontime'), f('read_timed'))}</b><span>in time</span></div>
    </div>
    <div class="spark" role="img" aria-label="Reads each day for 4 weeks: ${days.join(', ')}">${days.map((n) => `<i class="bar-fill" style="height:${n ? Math.max(8, (100 * n) / max) : 0}%"></i>`).join('')}</div>
    <p class="muted small pg-quiet">The last 4 weeks. In time: notes played on the beat, within a quarter beat.</p>
  </section>`;
}

// countsFor(sec): { due, fresh } for a section's chosen sets (the practice loop's own counts).
export function renderHome(el, countsFor) {
  const s = loadStore();
  const now = Date.now();
  const open = s.nav?.homeOpen || {};
  el.innerHTML = `
    ${tryNext(s, now, countsFor)}
    ${habit(s, now)}
    ${deckPanel('notes', s, now, countsFor('notes'), open)}
    ${deckPanel('rhythm', s, now, countsFor('rhythm'), open)}
    ${readPanel(s, now)}`;
  // A fold opened stays open on this device (the store's nav: not backed up).
  el.querySelectorAll('details.fold').forEach((d) => d.addEventListener('toggle', () => {
    const st = loadStore();
    st.nav = { ...(st.nav || {}), homeOpen: { ...(st.nav?.homeOpen || {}), [d.dataset.fold]: d.open } };
    saveStore(st);
  }));
}
