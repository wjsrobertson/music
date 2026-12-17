// Read: sight-reading, where the other sections come together (2026-12-17, the user: "add it all", of
// the next sections suggested, sight-reading among them). Two bars of 4/4 are made up each time from
// the choices in Options (clef, rhythm, keys, speed), and read in one of two ways:
//  - Name the notes: tap each note's answer in order. A wrong one is marked and you go on: sight-reading
//    means keeping going.
//  - In time: after a count-in of four ticks, tap each note on its beat. Graded for the right note and for
//    timing, within a quarter of a beat.
// There are no cards: each bar is new. The day log keeps the counts (read_n …) for Progress.
import { LETTERS, CLEFS, stepOf, noteOfStep, parseNote, midiOf } from './notes.js';
import { scoreSvg } from './score.js';
import { sounding, keyAcc, show } from './keys.js';
import { playPhrase, tapNote, audioNow } from './audio.js';
import { loadStore, saveStore, settings } from './store.js';
import { dayKey } from './srs.js';

const TOLERANCE = 0.25;   // beats either side that count as in time
const BEATS = { w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25 };

// Rhythm units, each a whole number of beats so every bar lines up with its beats. A unit is a list of
// [length, dotted, rest]; units of eighths and sixteenths are beamed as one group (one beat).
const UNITS = {
  simple: [[[['q']], 8], [[['h']], 3], [[['w']], 0.4]],
  eighths: [[[['q']], 5], [[['h']], 2], [[['8'], ['8']], 4]],
  mixed: [[[['q']], 4], [[['h']], 1], [[['8'], ['8']], 4], [[['16'], ['16'], ['16'], ['16']], 1], [[['8'], ['16'], ['16']], 1],
    [[['16'], ['16'], ['8']], 1], [[['8', true], ['16']], 1], [[['q', false, true]], 1], [[['h', true]], 1]],
};
const unitBeats = (u) => u.reduce((s, [n, dot]) => s + BEATS[n] * (dot ? 1.5 : 1), 0);

function pickWeighted(list) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [x, w] of list) { if ((r -= w) < 0) return x; }
  return list[list.length - 1][0];
}

// Two bars: events for scoreSvg, and the notes to read, in order, with when each starts (in beats).
export function makeExercise({ clef = 'treble', level = 'simple', keys = 'c' } = {}) {
  const key = keys === 'c' ? 'C' : ['C', 'G', 'D', 'F', 'Bb'][Math.floor(Math.random() * 5)];
  const base = stepOf(CLEFS[clef].bottom);
  let pos = 2 + Math.floor(Math.random() * 5);  // start near the middle of the staff
  const nextPos = () => {
    const move = pickWeighted([[0, 1], [1, 4], [-1, 4], [2, 2], [-2, 2], [3, 1], [-3, 1], [4, 0.5], [-4, 0.5]]);
    pos = Math.max(0, Math.min(8, pos + move));
    return pos;
  };
  const events = [], notes = [];
  let beam = 0, at = 0;
  for (let bar = 0; bar < 2; bar++) {
    let left = 4;
    while (left > 0) {
      const fits = UNITS[level].filter(([u]) => unitBeats(u) <= left);
      const unit = pickWeighted(fits);
      const beamed = unit.length > 1;
      if (beamed) beam++;
      for (const [n, dot, rest] of unit) {
        const len = BEATS[n] * (dot ? 1.5 : 1);
        if (rest) events.push({ rest: true, n, dot: !!dot });
        else {
          const written = noteOfStep(base + nextPos());
          notes.push({ i: events.length, written, sounding: sounding(written, key), onset: at, beats: len });
          events.push({ notes: [written], n, dot: !!dot, beam: beamed ? beam : 0 });
        }
        at += len;
      }
      left -= unitBeats(unit);
    }
    events.push({ bar: bar === 1 ? 'end' : '|' });
  }
  // The last note of a bar of all quarters looks like a beginner's book; that's fine. The first note's
  // stems and beams are scoreSvg's to choose.
  return { clef, key, events, notes, length: 8 };
}

const TEMPLATE = `
  <div class="practise-head">
    <button class="chip read-options-btn" type="button" aria-haspopup="dialog"><span class="read-summary"></span><span aria-hidden="true"> ▾</span></button>
    <span class="counts muted"></span>
  </div>
  <div class="card practise-card read-card">
    <div class="staff-wrap"></div>
    <p class="prompt" aria-live="polite"></p>
  </div>
  <div class="pad"></div>
  <div class="row read-actions">
    <button class="btn primary go-btn" type="button">Start</button>
    <button class="btn hear-btn" type="button">Hear it</button>
    <button class="btn next-btn" type="button">New bars</button>
  </div>`;

export class Reader {
  constructor(root, { onOptions }) {
    this.root = root;
    root.innerHTML = TEMPLATE;
    this.q = (s) => root.querySelector(s);
    this.ex = null;
    this.q('.read-options-btn').addEventListener('click', onOptions);
    this.q('.hear-btn').addEventListener('click', () => this.hear());
    this.q('.next-btn').addEventListener('click', () => this.fresh());
    this.q('.go-btn').addEventListener('click', () => this.go());
    // A tap counts when the finger lands (pointerdown): In time can't wait for the click. A keyboard's
    // Enter or Space on a focused key comes as a click with no pointer (detail 0).
    this.q('.pad').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-answer]');
      if (!b) return;
      e.preventDefault();
      this.tap(b.dataset.answer, b);
    });
    this.q('.pad').addEventListener('click', (e) => {
      const b = e.target.closest('[data-answer]');
      if (b && e.detail === 0) this.tap(b.dataset.answer, b);
    });
  }

  get opts() {
    const s = settings();
    return { clef: s.readClef, level: s.readLevel, keys: s.readKeys, mode: s.readMode, bpm: s.readBpm };
  }

  summary() {
    const o = this.opts;
    // Short, to fit the chip at 390: the clef only when it isn't treble.
    const words = [...(o.clef === 'bass' ? ['Bass'] : []), { simple: 'Simple', eighths: 'Eighths', mixed: 'Mixed' }[o.level],
      o.keys === 'c' ? 'C' : 'Keys', o.mode === 'time' ? `In time ${o.bpm}` : 'Names'];
    this.q('.read-summary').textContent = words.join(' · ');
  }

  resume() { if (!this.ex) this.fresh(); else { this.summary(); this.renderPad(); } }

  fresh() {
    this.stop();
    this.summary();
    const o = this.opts;
    this.ex = makeExercise(o);
    this.k = 0;          // the next note to answer
    this.results = [];   // per note: { ok, err }
    this.running = false;
    this.done = false;
    this.started = 0;
    this.draw();
    this.renderPad();
    const keyWords = this.ex.key === 'C' ? '' : ` Key: ${show(this.ex.key)} major.`;
    this.say(o.mode === 'time'
      ? `Look it over, then Start: four ticks, then tap each note on its beat.${keyWords}`
      : `Tap each note's name in order. Keep going if you slip.${keyWords}`);
    this.q('.go-btn').hidden = o.mode !== 'time';
    this.q('.go-btn').textContent = 'Start';
    this.q('.counts').textContent = `${this.ex.notes.length} notes`;
    if (o.mode !== 'time') this.started = performance.now();
  }

  draw() {
    const ex = this.ex;
    const events = ex.events.map((e, i) => {
      if (e.bar) return e;
      const k = ex.notes.findIndex((n) => n.i === i);
      const r = this.results[k];
      return { ...e, cls: r ? (r.ok && r.timed !== false ? 'good' : r.ok ? 'hard' : 'again') : k === this.k && !this.done && this.opts.mode !== 'time' ? 'current' : '' };
    });
    this.q('.staff-wrap').innerHTML = scoreSvg({ clef: ex.clef, key: ex.key, ts: '4/4', events, title: `Two bars to read, ${ex.notes.length} notes` });
  }

  say(html, cls = '') {
    const el = this.q('.prompt');
    el.innerHTML = html;
    el.className = `prompt ${cls}`;
  }

  renderPad() {
    const pad = this.q('.pad');
    if (settings().answer === 'piano') {
      const whites = [['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11]];
      const blacks = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
      pad.className = 'pad piano';
      pad.innerHTML = `<div class="keys">${whites.map(([l, p]) => `<button type="button" class="white" data-answer="pc:${p}" aria-label="${l}"></button>`).join('')}${blacks.map(([p, i]) => `<button type="button" class="black" style="--i:${i}" data-answer="pc:${p}" aria-label="black key"></button>`).join('')}</div>`;
    } else {
      pad.className = 'pad letters';
      pad.innerHTML = LETTERS.map((l) => `<button type="button" class="letter" data-answer="${l}">${l}</button>`).join('');
    }
  }

  // The note an answer stands for, in the octave of the note expected, to hear.
  heardAs(answer, expected) {
    const { octave } = parseNote(expected.sounding);
    if (answer.startsWith('pc:')) {
      const pc = Number(answer.slice(3));
      const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      // The octave whose note is nearest the one expected.
      const cand = [octave - 1, octave, octave + 1].map((o) => `${names[pc]}${o}`);
      return cand.sort((a, b) => Math.abs(midiOf(a) - midiOf(expected.sounding)) - Math.abs(midiOf(b) - midiOf(expected.sounding)))[0];
    }
    return `${answer}${keyAcc(this.ex.key, answer)}${octave}`;
  }

  // Letters: the letter is enough (a key's sharps and flats are Keys' to test). Piano: the right key.
  isRight(answer, note) {
    if (answer.startsWith('pc:')) return Number(answer.slice(3)) === ((midiOf(note.sounding) % 12) + 12) % 12;
    return answer === note.written[0];
  }

  tap(answer, btn) {
    if (!this.ex || this.done) return;
    const notes = this.ex.notes;
    if (this.opts.mode === 'time') {
      if (!this.running) return;
      const beat = (audioNow() - this.clock.start) / this.clock.beat;
      // The tap belongs to the next note unless it's nearer the one after (that note was missed).
      while (this.k + 1 < notes.length && Math.abs(beat - notes[this.k + 1].onset) < Math.abs(beat - notes[this.k].onset)) {
        this.results[this.k] = { ok: false, missed: true };
        this.k++;
      }
      if (this.k >= notes.length) return;
      const n = notes[this.k];
      const err = beat - n.onset;
      const ok = this.isRight(answer, n);
      this.results[this.k] = { ok, err, timed: Math.abs(err) <= TOLERANCE };
      tapNote(this.heardAs(answer, n));
      flash(btn, ok ? 'good' : 'again');
      this.k++;
      this.draw();
      return;
    }
    const n = notes[this.k];
    const ok = this.isRight(answer, n);
    this.results[this.k] = { ok };
    if (settings().sound) tapNote(this.heardAs(answer, n));
    flash(btn, ok ? 'good' : 'again');
    this.k++;
    this.draw();
    if (this.k >= notes.length) this.finish();
  }

  go() {
    if (this.running) return;
    if (this.done) this.fresh();
    const o = this.opts;
    // Ticks only: the notes are yours to play.
    const silent = this.ex.notes.length ? [{ rest: true, beats: this.ex.length }] : [];
    this.clock = playPhrase(silent, { bpm: o.bpm, ticks: true, countIn: 4 });
    this.running = true;
    this.q('.go-btn').textContent = 'Playing…';
    this.say('Four ticks, then go.');
    const endMs = ((this.clock.start - audioNow()) + (this.ex.length + 0.6) * this.clock.beat) * 1000;
    this.timer = setTimeout(() => this.finish(), endMs);
  }

  stop() {
    clearTimeout(this.timer);
    this.running = false;
  }

  finish() {
    this.stop();
    this.done = true;
    const notes = this.ex.notes;
    for (let k = 0; k < notes.length; k++) if (!this.results[k]) this.results[k] = { ok: false, missed: true };
    const right = this.results.filter((r) => r.ok).length;
    const t = (loadStore().daily[dayKey(Date.now())] ||= {});
    t.read_n = (t.read_n || 0) + 1;
    t.read_notes = (t.read_notes || 0) + notes.length;
    t.read_ok = (t.read_ok || 0) + right;
    let line;
    if (this.opts.mode === 'time') {
      const onTime = this.results.filter((r) => r.ok && r.timed).length;
      const missed = this.results.filter((r) => r.missed).length;
      t.read_timed = (t.read_timed || 0) + notes.length;
      t.read_ontime = (t.read_ontime || 0) + onTime;
      line = `${right} of ${notes.length} right, ${onTime} of them in time${missed ? `, ${missed} missed` : ''}.`;
    } else {
      const secs = (performance.now() - this.started) / 1000;
      line = `${right} of ${notes.length} right, in ${secs.toFixed(1)} s.`;
    }
    saveStore();
    this.draw();
    this.say(`${line} Green: right${this.opts.mode === 'time' ? '; amber: right note, off the beat' : ''}; red: wrong.`, right === notes.length ? 'good' : '');
    this.q('.go-btn').textContent = 'Again';
    this.q('.go-btn').hidden = this.opts.mode !== 'time';
  }

  hear() {
    const ex = this.ex;
    const items = [];
    for (const e of ex.events) {
      if (e.bar) continue;
      const len = BEATS[e.n] * (e.dot ? 1.5 : 1);
      items.push(e.rest ? { rest: true, beats: len } : { notes: [sounding(e.notes[0], ex.key)], beats: len });
    }
    playPhrase(items, { bpm: this.opts.bpm, ticks: true, countIn: 4 });
  }

  key(k) {
    const l = k.toUpperCase();
    if (LETTERS.includes(l) && settings().answer !== 'piano') this.tap(l, this.root.querySelector(`.pad [data-answer="${l}"]`));
    else if ((k === ' ' || k === 'Enter') && this.opts.mode === 'time') this.go();
  }
}

function flash(btn, cls) {
  if (!btn) return;
  btn.classList.remove('good', 'again');
  void btn.offsetWidth;
  btn.classList.add(cls);
  setTimeout(() => btn.classList.remove(cls), 350);
}

export function renderReadProgress(el) {
  const s = loadStore();
  const DAY = 86400000;
  const now = Date.now();
  const t = s.daily[dayKey(now)] || {};
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = s.daily[dayKey(now - i * DAY)] || {};
    days.push({ n: d.read_n || 0, label: new Date(now - i * DAY).toLocaleDateString(undefined, { weekday: 'narrow' }) });
  }
  const max = Math.max(5, ...days.map((d) => d.n));
  let notes = 0, ok = 0, timed = 0, ontime = 0;
  for (const d of Object.values(s.daily)) { notes += d.read_notes || 0; ok += d.read_ok || 0; timed += d.read_timed || 0; ontime += d.read_ontime || 0; }
  el.innerHTML = `
    <div class="tiles">
      <div class="tile"><span class="tile-num">${t.read_n || 0}</span><span class="tile-label">bars read today${t.read_notes ? `, ${pct(t.read_ok, t.read_notes)} right` : ''}</span></div>
      <div class="tile"><span class="tile-num">${pct(ok, notes)}</span><span class="tile-label">notes right, ever (${notes})</span></div>
      <div class="tile"><span class="tile-num">${pct(ontime, timed)}</span><span class="tile-label">in time, of notes played in time</span></div>
    </div>
    <div class="card">
      <h2>Bars read, the last two weeks</h2>
      <div class="bars" role="img" aria-label="Bars read each day for the last 14 days: ${days.map((d) => d.n).join(', ')}">
        ${days.map((d) => `<div class="bar"><div class="bar-fill" style="height:${(100 * d.n) / max}%"></div><span>${d.label}</span></div>`).join('')}
      </div>
    </div>
    <p class="muted small">Each Read is two bars. Name the notes for accuracy; In time for accuracy and timing together.</p>`;
}
