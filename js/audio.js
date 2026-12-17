// Sound made with Web Audio, so there are no recordings to download or cache. iPhones mute Web Audio
// when the ring/silent switch is on silent.
//  - playNote: a pitch, as a soft piano-like tone (Notes).
//  - playRhythm: a rhythm on one pitch, each note held for its length and cut at its end, over a quiet
//    tick on every beat, so the lengths can be heard against the beat (Rhythm, 2026-12-17).
import { midiOf } from './notes.js';
import { parseRhythm, BEATS } from './rhythm.js';

let ctx = null;
let playing = [];  // the sources of what's sounding, so a new sound stops the last one

function context() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();  // Safari starts it suspended until a tap
  return ctx;
}

function stopAll() {
  for (const s of playing) { try { s.stop(); } catch {} }
  playing = [];
}

const freqOf = (name) => 440 * Math.pow(2, (midiOf(name) - 69) / 12);

// A piano-like note: a few partials, the higher ones quieter and dying faster, as a struck string's do.
function struck(ac, f, t, dur, level = 0.32) {
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(level, t + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(ac.destination);
  [[1, 1, 1], [2, 0.45, 0.6], [3, 0.18, 0.4], [4, 0.08, 0.3]].forEach(([mult, amp, life]) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = mult === 1 ? 'triangle' : 'sine';
    o.frequency.value = f * mult;
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * life);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    playing.push(o);
  });
}

// A held note: steady until its end, then a quick release, so how long it lasts is what's heard.
function held(ac, f, t, dur, gain = 1) {
  const out = ac.createGain();
  const end = t + Math.max(0.06, dur - 0.04);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.22 * gain, t + 0.01);
  out.gain.setValueAtTime(0.18 * gain, t + 0.08);
  out.gain.exponentialRampToValueAtTime(0.0001, end + 0.03);
  out.connect(ac.destination);
  [[1, 1, 'triangle'], [2, 0.25, 'sine']].forEach(([mult, amp, type]) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = f * mult;
    g.gain.value = amp;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(end + 0.05);
    playing.push(o);
  });
}

function tick(ac, t, accent) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'square';
  o.frequency.value = accent ? 1760 : 1320;
  g.gain.setValueAtTime(accent ? 0.05 : 0.03, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.04);
  playing.push(o);
}

export function playNote(name, { dur = 1.4, at = 0 } = {}) {
  const ac = context();
  if (!at) stopAll();
  struck(ac, freqOf(name), ac.currentTime + 0.01 + at, dur);
}

export function playRhythm(str, { bpm = 80, pitch = 'A4' } = {}) {
  const ac = context();
  stopAll();
  const beat = 60 / bpm;
  const t0 = ac.currentTime + 0.05;
  let at = 0;      // in beats
  let tiedFrom = null;
  for (const e of parseRhythm(str).events) {
    if (e.bar) continue;
    const len = BEATS[e.n] * (e.dot ? 1.5 : 1);
    if (!e.rest) {
      // A tied note sounds once, for both lengths together.
      if (tiedFrom) tiedFrom.len += len;
      else tiedFrom = { at, len };
      if (!e.tie) { held(ac, freqOf(pitch), t0 + tiedFrom.at * beat, tiedFrom.len * beat); tiedFrom = null; }
    }
    at += len;
  }
  for (let b = 0; b < Math.ceil(at - 1e-9); b++) tick(ac, t0 + b * beat, b === 0);
}

// A phrase: [{ notes: ['F#4', 'A4'], beats, rest, gain, short }], each held for its length (staccato:
// a third of it), at `bpm`, optionally over a tick on each beat. For Keys, Intervals, Read and Symbols
// (2026-12-17). Returns when it starts, in the context's time, so Read can line taps up with it.
export function playPhrase(items, { bpm = 80, ticks = false, countIn = 0, gain = 1 } = {}) {
  const ac = context();
  stopAll();
  const beat = 60 / bpm;
  const t0 = ac.currentTime + 0.08;
  for (let b = 0; b < countIn; b++) tick(ac, t0 + b * beat, b === 0);
  const start = t0 + countIn * beat;
  let at = 0;
  for (const it of items) {
    if (!it.rest) {
      for (const n of it.notes) {
        const dur = it.beats * beat * (it.short ? 0.33 : 1);
        held(ac, freqOf(n), start + at * beat, dur, (it.gain ?? 1) * gain);
      }
    }
    at += it.beats;
  }
  if (ticks) for (let b = 0; b < Math.ceil(at - 1e-9); b++) tick(ac, start + b * beat, b % 4 === 0);
  return { start, beat, ac };
}

// A short note for a tap, at once (Read's "In time").
export function tapNote(name) {
  const ac = context();
  struck(ac, freqOf(name), ac.currentTime + 0.005, 0.8, 0.28);
}

export const audioNow = () => context().currentTime;
