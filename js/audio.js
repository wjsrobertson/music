// A note played with Web Audio: a soft piano-like tone made here, so there are no recordings to
// download or cache. iPhones mute Web Audio when the ring/silent switch is on silent.
import { midiOf } from './notes.js';

let ctx = null;

function context() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();  // Safari starts it suspended until a tap
  return ctx;
}

export function playNote(name, { dur = 1.4 } = {}) {
  const ac = context();
  const f = 440 * Math.pow(2, (midiOf(name) - 69) / 12);
  const t = ac.currentTime + 0.01;
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.32, t + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(ac.destination);
  // A few partials, the higher ones quieter and dying faster, as a struck string's do.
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
  });
}
