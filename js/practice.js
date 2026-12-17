// The practice loop, for any deck (js/decks.js): a round of due cards and a few new ones, each asked,
// answered and graded by speed. One per section's Practise page; each keeps its own round.
//
// Grading (2026-12-17): wrong is Again; right within Settings' time is Good, slower is Hard (srs.js).
// A new card is shown with its answer first and asked a few cards later. A miss shows the answer and
// needs it tapped to go on, and comes back RETRY_GAP cards later.
import { schedule, dayKey, DAY } from './srs.js';
import { loadStore, saveStore, settings } from './store.js';

const ROUND = 20;          // cards in a round, at most
const RETRY_GAP = 3;       // a missed card comes back this many cards later in the round
const NEXT_DELAY = 650;    // ms after a right answer before the next card

const TEMPLATE = `
  <div class="practise-head">
    <button class="chip sets-btn" type="button" aria-haspopup="dialog"><span class="sets-summary"></span><span aria-hidden="true"> ▾</span></button>
    <span class="counts muted"></span>
  </div>
  <div class="card practise-card">
    <div class="staff-wrap"></div>
    <p class="prompt" aria-live="polite"></p>
  </div>
  <div class="pad"></div>
  <div class="card done" hidden>
    <h2 class="done-title">Round done</h2>
    <p class="done-text muted"></p>
    <div class="row">
      <button class="btn primary again-btn" type="button">Another round</button>
      <button class="btn more-new-btn" type="button">Learn more today</button>
      <button class="btn extra-btn" type="button">Practise anyway</button>
    </div>
  </div>`;

export class Practice {
  constructor(root, deck, { onSets }) {
    this.root = root;
    this.deck = deck;
    root.innerHTML = TEMPLATE;
    this.q = (sel) => root.querySelector(sel);
    this.queue = [];
    this.current = null;
    this.shownAt = 0;
    this.awaiting = false;  // a miss: waiting for the right answer before moving on
    this.locked = false;    // between a right answer and the next card
    this.round = { n: 0, ok: 0, ms: 0 };
    this.extra = false;     // "Practise anyway": a round beyond what's due
    this.q('.sets-btn').addEventListener('click', () => onSets(deck));
    this.q('.again-btn').addEventListener('click', () => this.start());
    this.q('.extra-btn').addEventListener('click', () => this.start({ extra: true }));
    this.q('.more-new-btn').addEventListener('click', () => {
      const t = this.today();
      t[this.f('moreNew')] = (t[this.f('moreNew')] || 0) + settings().newPerDay;
      saveStore();
      this.start();
    });
    this.q('.pad').addEventListener('click', (e) => {
      const b = e.target.closest('[data-answer]');
      if (b) this.answer(b.dataset.answer, b);
    });
  }

  // This deck's name for a day-log field.
  f(name) { return this.deck.prefix + name; }

  today() {
    return (loadStore().daily[dayKey(Date.now())] ||= {});
  }

  enabledCards() {
    const on = new Set(loadStore().sets);
    return this.deck.cards.filter((c) => on.has(c.set));
  }

  newLeft() {
    const t = this.today();
    return Math.max(0, settings().newPerDay + (t[this.f('moreNew')] || 0) - (t[this.f('fresh')] || 0));
  }

  counts(now = Date.now()) {
    const items = loadStore().items;
    const cards = this.enabledCards();
    const due = cards.filter((c) => items[c.key] && items[c.key].due <= now).length;
    const unseen = cards.filter((c) => !items[c.key]).length;
    return { due, unseen, fresh: Math.min(unseen, this.newLeft()) };
  }

  build() {
    const now = Date.now();
    const items = loadStore().items;
    const cards = this.enabledCards();
    let queue;
    if (this.only) {
      // These cards, from Home (Try next, or a panel's slipping cards): each asked once, in a shuffle.
      queue = shuffle(this.only.filter((k) => this.deck.byKey[k] && items[k]).map((key) => ({ key })));
      this.only = null;
    } else if (this.extra) {
      // Practise anyway: cards already met, the least sure first, shuffled a little.
      queue = cards.filter((c) => items[c.key])
        .sort((a, b) => (items[a.key].s + Math.random() * 2) - (items[b.key].s + Math.random() * 2))
        .slice(0, ROUND).map((c) => ({ key: c.key }));
    } else {
      const due = cards.filter((c) => items[c.key] && items[c.key].due <= now)
        .sort((a, b) => items[a.key].due - items[b.key].due);
      const fresh = cards.filter((c) => !items[c.key]).slice(0, this.newLeft());
      queue = shuffle(due.slice(0, Math.max(ROUND - fresh.length * 2, 4)).map((c) => ({ key: c.key })));
      // Each new card: shown with its answer first, then asked a few cards later.
      fresh.slice(0, Math.floor(ROUND / 2)).forEach((c, i) => {
        const at = Math.min(queue.length, i * 3);
        queue.splice(at, 0, { key: c.key, intro: true });
        queue.splice(Math.min(queue.length, at + 3), 0, { key: c.key });
      });
    }
    this.queue = queue;
    this.round = { n: 0, ok: 0, ms: 0 };
  }

  start({ extra = false, only = null } = {}) {
    this.extra = extra;
    this.only = only;
    this.build();
    this.q('.done').hidden = true;
    this.q('.practise-card').hidden = false;
    this.q('.pad').hidden = false;
    this.next();
  }

  // Shown again (its page opened): carry on with the card on screen, or start a round.
  resume() {
    if (this.current) this.renderPad();  // the answer mode may have changed
    else this.start({ extra: this.extra });
  }

  // The chosen sets changed: what's due did too.
  restart() {
    this.current = null;
    this.start();
  }

  say(html, cls = '') {
    const el = this.q('.prompt');
    el.innerHTML = html;
    el.className = `prompt ${cls}`;
  }

  next() {
    this.awaiting = false;
    this.locked = false;
    // Not the same card twice running when there's another to show.
    let i = 0;
    if (this.current && this.queue.length > 1 && this.queue[0].key === this.current.key && !this.queue[0].intro) i = 1;
    const [item] = this.queue.splice(i, 1);
    this.current = item || null;
    this.updateCounts();
    if (!item) return this.showDone();
    const card = this.deck.byKey[item.key];
    if (item.intro) {
      this.q('.staff-wrap').innerHTML = this.deck.show(card, 'intro');
      this.say(this.deck.introText(card), 'intro');
      if (settings().sound) this.deck.play(card);
    } else {
      this.q('.staff-wrap').innerHTML = this.deck.ask(card);
      this.say(this.deck.questionFor?.(card) ?? this.deck.question);
    }
    this.renderPad();
    this.shownAt = performance.now();
  }

  answer(value, btn) {
    const item = this.current;
    if (!item || this.locked) return;
    const card = this.deck.byKey[item.key];
    const ok = this.deck.isRight ? this.deck.isRight(card, value) : value === this.deck.answer(card);

    if (item.intro || this.awaiting) {
      // Only the right answer moves on from a new card, or from a miss.
      if (!ok) { flash(btn, 'again'); return; }
      if (item.intro) {
        const t = this.today();
        t[this.f('fresh')] = (t[this.f('fresh')] || 0) + 1;
        saveStore();
      }
      if (settings().sound && !this.awaiting) this.deck.play(card);
      flash(btn, 'good');
      this.locked = true;
      setTimeout(() => this.next(), 350);
      return;
    }

    const ms = Math.round(performance.now() - this.shownAt);
    const g = !ok ? 1 : ms <= settings().goodSec * 1000 ? 3 : 2;
    const store = loadStore();
    const prev = store.items[card.key];
    const it = schedule(prev, g, Date.now());
    if (ok) it.ms = Math.round(prev?.ms ? prev.ms * 0.7 + ms * 0.3 : ms);  // a running average of right answers' times
    store.items[card.key] = it;
    const t = this.today();
    t[this.f('n')] = (t[this.f('n')] || 0) + 1;
    if (ok) { t[this.f('ok')] = (t[this.f('ok')] || 0) + 1; t[this.f('ms')] = (t[this.f('ms')] || 0) + ms; }
    saveStore(store);
    this.round.n++;
    if (ok) { this.round.ok++; this.round.ms += ms; }
    if (settings().sound) this.deck.play(card);

    const secs = (ms / 1000).toFixed(1);
    if (ok) {
      flash(btn, 'good');
      const right = this.deck.rightText(card);
      this.say(g === 3 ? `${right}: right, ${secs} s` : `${right}: right, but slow (${secs} s), so it'll come back sooner`, g === 3 ? 'good' : 'hard');
      this.q('.staff-wrap').innerHTML = this.deck.show(card, 'good');
      this.locked = true;
      setTimeout(() => this.next(), g === 3 ? NEXT_DELAY : NEXT_DELAY * 2.5);
    } else {
      flash(btn, 'again', true);
      this.say(this.deck.wrongText(card), 'again');
      this.q('.staff-wrap').innerHTML = this.deck.show(card, 'again');
      this.root.querySelectorAll('.pad [data-answer]').forEach((b) => b.classList.toggle('show-right',
        this.deck.isRight ? this.deck.isRight(card, b.dataset.answer) : b.dataset.answer === this.deck.answer(card)));
      this.awaiting = true;
      this.queue.splice(Math.min(this.queue.length, RETRY_GAP - 1), 0, { key: card.key });
    }
  }

  // A key on a keyboard (app.js passes it on while this page is shown).
  key(k) {
    const card = this.current && this.deck.byKey[this.current.key];
    let a = this.deck.keyAnswer(k, card);
    if (a?.startsWith('nth:')) a = this.root.querySelectorAll('.pad [data-answer]')[Number(a.slice(4)) - 1]?.dataset.answer;
    if (a) this.answer(a, this.root.querySelector(`.pad [data-answer="${a}"]`));
  }

  renderPad() {
    const card = this.current && this.deck.byKey[this.current.key];
    const { cls, html } = this.deck.pad(settings().answer, card);
    const pad = this.q('.pad');
    pad.className = `pad ${cls}`;
    pad.innerHTML = html;
  }

  updateCounts() {
    const c = this.counts();
    const left = this.queue.filter((x) => !x.intro).length + (this.current && !this.current.intro ? 1 : 0);
    this.q('.counts').textContent = this.current ? `${left} to go` : `${c.due} due · ${c.fresh} new`;
    const on = loadStore().sets;
    const names = this.deck.sets.filter((s) => on.includes(s.id)).map((s) => s.name);
    this.q('.sets-summary').textContent = names.length === 0 ? 'Choose what to practise' : names.length <= 2 ? names.join(', ') : `${names.length} sets`;
  }

  showDone() {
    this.q('.practise-card').hidden = true;
    this.q('.pad').hidden = true;
    this.q('.done').hidden = false;
    const c = this.counts();
    const r = this.round;
    const anySets = this.deck.sets.some((s) => loadStore().sets.includes(s.id));
    const lines = [];
    const title = this.q('.done-title');
    if (!anySets) {
      title.textContent = 'Nothing chosen';
      lines.push('Choose what to practise with the button above.');
    } else if (r.n) {
      title.textContent = 'Round done';
      lines.push(`${r.n} answered, ${Math.round((100 * r.ok) / r.n)}% right${r.ok ? `, ${(r.ms / r.ok / 1000).toFixed(1)} s on average` : ''}.`);
    } else {
      title.textContent = c.due || c.fresh ? 'Ready' : 'All caught up';
    }
    if (anySets && !c.due && !c.fresh) {
      const next = this.nextDue();
      lines.push(next ? `Nothing due. The next one comes back ${whenText(next)}.` : 'Nothing due.');
      if (c.unseen) lines.push(`${c.unseen} new still to learn in these sets.`);
    } else if (c.due || c.fresh) {
      lines.push(`${c.due} due, ${c.fresh} new.`);
    }
    this.q('.done-text').innerHTML = lines.map((l) => `<span>${l}</span>`).join(' ');
    const ready = !!(c.due || c.fresh);
    this.q('.again-btn').hidden = !ready;
    this.q('.again-btn').textContent = r.n ? 'Another round' : 'Start';
    this.q('.more-new-btn').hidden = ready || !c.unseen;
    this.q('.extra-btn').hidden = ready || !this.enabledCards().some((x) => loadStore().items[x.key]);
  }

  nextDue() {
    const items = loadStore().items;
    const dues = this.enabledCards().map((c) => items[c.key]?.due).filter(Boolean);
    return dues.length ? Math.min(...dues) : null;
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function flash(btn, cls, keep = false) {
  if (!btn) return;
  btn.classList.remove('good', 'again');
  void btn.offsetWidth;  // restart the animation
  btn.classList.add(cls);
  if (!keep) setTimeout(() => btn.classList.remove(cls), 500);
}

function whenText(t) {
  const mins = Math.round((t - Date.now()) / 60000);
  if (mins < 60) return `in ${Math.max(1, mins)} minute${mins === 1 ? '' : 's'}`;
  if (mins < 60 * 20) return `in ${Math.round(mins / 60)} hour${Math.round(mins / 60) === 1 ? '' : 's'}`;
  const days = Math.round((t - Date.now()) / DAY);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}
