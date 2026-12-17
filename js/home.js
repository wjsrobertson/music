// Home: where the app opens, a compact Progress for each section with the way into it (2026-12-17, the
// user: "learnthai keeps progress on the home page (progress page) - perhaps we can do the same thing.
// compact versions of progress with links into the sections"). Each section's own Progress page has the
// detail (the last two weeks, every card); Home has, for each: what's due, how much of what's chosen is
// solid or learning, this week by day, and buttons to Practise and to its Progress. Over them, the week:
// days practised and answers, and days in a row as a quiet line (as learnthai's Home since 2026-12-01).
import { stateOf, dayKey, DAY } from './srs.js';
import { loadStore } from './store.js';
import { DECKS, ALL_PREFIXES } from './decks.js';
import { streakOf } from './progress.js';

const ICONS = {
  notes: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  rhythm: '<path d="M9 3h6l3.5 18h-13z"/><path d="M12 16l5-11"/><path d="M7.5 13h9"/>',
  read: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const NAMES = { notes: 'Notes', rhythm: 'Rhythm', read: 'Read' };
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;

// The last seven days of one day-log field, oldest first.
function week(s, field, now) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const t = now - i * DAY;
    out.push({ n: s.daily[dayKey(t)]?.[field] || 0, label: new Date(t).toLocaleDateString(undefined, { weekday: 'narrow' }) });
  }
  return out;
}

// This week as seven small bars, today's last; the detail is on the section's Progress.
const spark = (days, what) => {
  const max = Math.max(1, ...days.map((d) => d.n));
  return `<div class="spark" role="img" aria-label="${what} each day this week, today last: ${days.map((d) => d.n).join(', ')}">${days.map((d) =>
    `<div class="bar-fill" style="height:${Math.max(8, (100 * d.n) / max)}%"></div>`).join('')}</div>`;
};
const stats = (lines, sparkHtml) => `<div class="home-stats"><div>${lines.map((l) => `<p class="small home-line">${l}</p>`).join('')}</div>${sparkHtml}</div>`;

const head = (sec, aside) => `<div class="home-head">
  <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[sec]}</svg><h2>${NAMES[sec]}</h2><span class="muted small">${aside}</span></div>`;

const buttons = (sec, go) => `<div class="row home-go">
  <button class="btn primary" type="button" data-go="${sec}:practise">${go}</button>
  <button class="btn" type="button" data-go="${sec}:progress">Progress</button></div>`;

function deckCard(sec, s, counts, now) {
  const deck = DECKS[sec];
  const on = new Set(s.sets);
  const chosen = deck.cards.filter((c) => on.has(c.set));
  const st = chosen.map((c) => stateOf(s.items[c.key]));
  const solid = st.filter((x) => x === 'solid').length;
  const learning = st.filter((x) => x === 'learning').length;
  const total = chosen.length || 1;
  const t = s.daily[dayKey(now)] || {};
  const n = t[deck.prefix + 'n'] || 0;
  const today = n ? `${n} today, ${pct(t[deck.prefix + 'ok'] || 0, n)} right` : 'Not yet today';
  const aside = counts.due || counts.fresh ? `${counts.due} due · ${counts.fresh} new` : 'All caught up';
  return `<div class="card home-card">
    ${head(sec, aside)}
    <div class="meter" role="img" aria-label="${solid} solid, ${learning} learning, of ${chosen.length} cards chosen">
      <div class="meter-solid" style="width:${(100 * solid) / total}%"></div><div class="meter-learning" style="width:${(100 * learning) / total}%"></div></div>
    ${stats([`<b class="solid-ink">${solid} solid</b> · <b class="learning-ink">${learning} learning</b> of ${chosen.length}`,
      `<span class="muted">${today}</span>`], spark(week(s, deck.prefix + 'n', now), 'Answered'))}
    ${buttons(sec, counts.due || counts.fresh ? 'Practise' : 'Practise more')}
  </div>`;
}

function readCard(s, now) {
  let notes = 0, ok = 0, timed = 0, ontime = 0, bars = 0;
  for (let i = 0; i < 7; i++) {
    const d = s.daily[dayKey(now - i * DAY)] || {};
    bars += d.read_n || 0; notes += d.read_notes || 0; ok += d.read_ok || 0; timed += d.read_timed || 0; ontime += d.read_ontime || 0;
  }
  const line = bars ? `${notes ? pct(ok, notes) : '–'} of notes right${timed ? `, ${pct(ontime, timed)} in time` : ''}` : 'Two new bars to read each time';
  return `<div class="card home-card">
    ${head('read', bars ? `${bars} read this week` : '')}
    ${stats([`<span class="muted">${line}</span>`], spark(week(s, 'read_n', now), 'Bars read'))}
    ${buttons('read', 'Read')}
  </div>`;
}

// countsFor(sec): { due, fresh } for a section's chosen sets (the practice loop's own counts).
export function renderHome(el, countsFor) {
  const s = loadStore();
  const now = Date.now();
  let days = 0, answers = 0;
  for (let i = 0; i < 7; i++) {
    const d = s.daily[dayKey(now - i * DAY)] || {};
    // Read's day count is bars; its notes are its answers.
    const n = ALL_PREFIXES.filter((p) => p !== 'read_').reduce((sum, p) => sum + (d[p + 'n'] || 0), 0) + (d.read_notes || 0);
    if (n) days++;
    answers += n;
  }
  const streak = streakOf(s, now);
  el.innerHTML = `
    <div class="home-week">
      <p><b>This week:</b> ${days} day${days === 1 ? '' : 's'}, ${answers} answer${answers === 1 ? '' : 's'}</p>
      ${streak > 1 ? `<p class="muted small">${streak} days in a row</p>` : ''}
    </div>
    ${deckCard('notes', s, countsFor('notes'), now)}
    ${deckCard('rhythm', s, countsFor('rhythm'), now)}
    ${readCard(s, now)}`;
}
