// A section's Progress page, for any deck: today, days in a row, what's solid, the last two weeks, and
// every card's state and usual answer time. Tap a card to hear it.
import { stateOf, dayKey, DAY } from './srs.js';
import { loadStore } from './store.js';
import { ALL_PREFIXES } from './decks.js';

// Days in a row with any practice, in any section; today not done yet doesn't break it.
export function streakOf(s, now = Date.now()) {
  const practised = (d) => ALL_PREFIXES.some((p) => (s.daily[dayKey(d)]?.[p + 'n'] || 0) > 0);
  let streak = 0;
  for (let d = practised(now) ? now : now - DAY; practised(d); d -= DAY) streak++;
  return streak;
}

export function renderProgress(deck, el) {
  const s = loadStore();
  const now = Date.now();
  const f = (day, name) => day?.[deck.prefix + name] || 0;
  const t = s.daily[dayKey(now)];
  const streak = streakOf(s, now);
  const states = deck.cards.map((c) => stateOf(s.items[c.key]));
  const solid = states.filter((x) => x === 'solid').length;
  const learning = states.filter((x) => x === 'learning').length;

  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = s.daily[dayKey(now - i * DAY)];
    days.push({ n: f(d, 'n'), label: new Date(now - i * DAY).toLocaleDateString(undefined, { weekday: 'narrow' }) });
  }
  const max = Math.max(10, ...days.map((d) => d.n));
  const n = f(t, 'n'), ok = f(t, 'ok');

  el.innerHTML = `
    <div class="tiles">
      <div class="tile"><span class="tile-num">${n}</span><span class="tile-label">answered today${n ? `, ${Math.round((100 * ok) / n)}% right` : ''}</span></div>
      <div class="tile"><span class="tile-num">${streak}</span><span class="tile-label">day${streak === 1 ? '' : 's'} in a row</span></div>
      <div class="tile"><span class="tile-num">${solid}</span><span class="tile-label">solid, ${learning} learning</span></div>
    </div>
    <div class="card">
      <h2>The last two weeks</h2>
      <div class="bars" role="img" aria-label="Answered each day for the last 14 days: ${days.map((d) => d.n).join(', ')}">
        ${days.map((d) => `<div class="bar"><div class="bar-fill" style="height:${(100 * d.n) / max}%"></div><span>${d.label}</span></div>`).join('')}
      </div>
    </div>
    ${deck.sets.filter((set) => loadStore().sets.includes(set.id) || set.cards.some((c) => s.items[c.key])).map((set) => `
      <div class="card set-progress">
        <h2>${set.name}</h2>
        <div class="chips">${set.cards.map((c) => {
          const it = s.items[c.key];
          const st = stateOf(it);
          const sec = it?.ms ? `${(it.ms / 1000).toFixed(1)} s` : '';
          return `<button type="button" class="note-chip ${st}" data-key="${c.key}" aria-label="${deck.chipName(c)}, ${st}${sec ? `, ${sec}` : ''}"><span class="chip-face">${deck.chip(c)}</span><small>${sec || st}</small></button>`;
        }).join('')}</div>
      </div>`).join('')}
    <p class="muted small legend"><span class="dot learning"></span> learning <span class="dot solid"></span> solid: comes back in three weeks or more. Times are each one's usual answer time.</p>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-key]');
    if (b) deck.play(deck.byKey[b.dataset.key]);
  };
}
