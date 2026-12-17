// Keys: sharps, flats and naturals, key signatures, and reading notes under one (2026-12-17, the user:
// "add it all", of Keys, sight-reading, intervals and symbols).
//
// Cards come in three kinds, each with its own answers:
//  - a note with an accidental:              name it, F♯ (21 names: every letter flat, plain or sharp)
//  - a plain note under a key signature:     name what it really is, F♯ in G major (the same 21)
//  - a key signature alone:                  name the major key (15 keys)
// On the piano (Settings → Answer with), a note's answer is its key, black keys included, so F♯ and G♭
// are the same answer there: the piano can't tell them apart.
import { LETTERS, parseNote, midiOf } from './notes.js';
import { scoreSvg, KEY_SIGS } from './score.js';
import { playNote, playPhrase } from './audio.js';

const SHARP_ORDER = 'FCGDAEB';
const FLAT_ORDER = 'BEADGCF';
export const KEY_NAMES = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
// "Bb" → "B♭", "F#" → "F♯"; a bare "b" after a letter is a flat.
export const show = (name) => name.replace('#', '♯').replace(/^([A-G])b/, '$1♭');

// The accidental a key gives a letter: '#', 'b' or ''.
export function keyAcc(key, letter) {
  const n = KEY_SIGS[key] || 0;
  if (n > 0) return SHARP_ORDER.slice(0, n).includes(letter) ? '#' : '';
  if (n < 0) return FLAT_ORDER.slice(0, -n).includes(letter) ? 'b' : '';
  return '';
}

// What a written note really is in a key: its own accidental if it has one (a natural cancels the
// key's), else the key's. 'F4' in G → 'F#4'; 'Fn4' in G → 'F4'.
export function sounding(written, key) {
  const { letter, acc, octave } = parseNote(written);
  const a = acc === 'n' ? '' : acc || keyAcc(key, letter);
  return `${letter}${a}${octave}`;
}

const nameOf = (note) => { const { letter, acc } = parseNote(note); return letter + (acc === 'n' ? '' : acc); };
const pc = (note) => ((midiOf(note) % 12) + 12) % 12;

const keyLabel = (k) => `${show(k)} major`;
const SIG_WORDS = (k) => {
  const n = KEY_SIGS[k];
  if (!n) return 'no sharps or flats';
  const list = (n > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.abs(n)).split('').map((l) => show(l + (n > 0 ? '#' : 'b')));
  return `${Math.abs(n)} ${n > 0 ? 'sharp' : 'flat'}${Math.abs(n) > 1 ? 's' : ''}: ${list.join(' ')}`;
};

// ---- Cards ------------------------------------------------------------------------------------

const acc = (id, clef, note) => ({ key: `keys:${id}`, kind: 'note', clef, note, keySig: '' });
const inKey = (id, keySig, note, clef = 'treble') => ({ key: `keys:${id}`, kind: 'note', clef, note, keySig });
const sig = (k, clef = 'treble') => ({ key: `keys:sig-${k}`, kind: 'sig', clef, keySig: k });

export const KEY_SETS = [
  { id: 'keys-accidentals', name: 'Sharps and flats', hint: 'A sharp raises a note a half step, a flat lowers it',
    cards: ['F#4', 'C#5', 'G#4', 'D#5', 'Bb4', 'Eb5', 'Ab4', 'Db5'].map((n) => acc(`acc-${n}`, 'treble', n)) },
  { id: 'keys-accidentals-bass', name: 'Sharps and flats, bass clef', hint: 'The same signs on the bass staff',
    cards: ['F#3', 'C#3', 'G#2', 'Bb2', 'Eb3', 'Ab2'].map((n) => acc(`acc-bass-${n}`, 'bass', n)) },
  { id: 'keys-naturals', name: 'Naturals', hint: 'A natural cancels a sharp or flat',
    cards: [inKey('nat-G-Fn5', 'G', 'Fn5'), inKey('nat-F-Bn4', 'F', 'Bn4'), inKey('nat-D-Cn5', 'D', 'Cn5'), inKey('nat-Eb-An4', 'Eb', 'An4')] },
  { id: 'keys-sig-sharps', name: 'Key signatures with sharps', hint: 'The last sharp is a half step below the key',
    cards: ['G', 'D', 'A', 'E', 'B', 'F#', 'C#'].map((k) => sig(k)) },
  { id: 'keys-sig-flats', name: 'Key signatures with flats', hint: 'The second-last flat names the key',
    cards: ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'].map((k) => sig(k)) },
  { id: 'keys-in-key', name: 'Notes in a key', hint: 'The key signature holds for every note of its letter',
    cards: [
      inKey('in-G-F5', 'G', 'F5'), inKey('in-D-C5', 'D', 'C5'), inKey('in-F-B4', 'F', 'B4'), inKey('in-Bb-E5', 'Bb', 'E5'),
      inKey('in-A-G4', 'A', 'G4'), inKey('in-Eb-A4', 'Eb', 'A4'), inKey('in-D-F4', 'D', 'F4'), inKey('in-G-E5', 'G', 'E5'),
      inKey('in-F-A4', 'F', 'A4'), inKey('in-E-D5', 'E', 'D5'),
    ] },
].map((s) => ({ ...s, cards: s.cards.map((c) => ({ ...c, set: s.id })) }));

export const KEY_DEFAULT_SETS = ['keys-accidentals'];

const answerOf = (c) => (c.kind === 'sig' ? c.keySig : nameOf(sounding(c.note, c.keySig)));

// Keys' notes all sit on the staff, so it has less room above and below than other scores: three rows of
// answers have to fit under it at 664 tall.
function draw(c, cls, label) {
  if (c.kind === 'sig') return scoreSvg({ clef: c.clef, key: c.keySig, events: [], minWidth: 110, top: 22, bottom: 32, title: label ? keyLabel(c.keySig) : 'A key signature. Which major key is it?' });
  return scoreSvg({ clef: c.clef, key: c.keySig, events: [{ notes: [c.note], n: 'w', cls, label }], minWidth: 110, top: 22, bottom: 32,
    title: label ? `${show(answerOf(c))}` : `A note${c.keySig ? ' in a key' : ''}. What is it?` });
}

function explain(c) {
  if (c.kind === 'sig') return `${keyLabel(c.keySig)}: ${SIG_WORDS(c.keySig)}.`;
  const { acc: written } = parseNote(c.note);
  const ans = show(answerOf(c));
  if (written === '#') return `${ans}: the sharp raises ${c.note[0]} a half step.`;
  if (written === 'b') return `${ans}: the flat lowers ${c.note[0]} a half step.`;
  if (written === 'n') return `${ans}: the natural cancels the key's ${keyAcc(c.keySig, c.note[0]) === '#' ? 'sharp' : 'flat'}.`;
  const ka = keyAcc(c.keySig, c.note[0]);
  return ka ? `${ans}: in ${keyLabel(c.keySig)}, every ${c.note[0]} is ${ka === '#' ? 'sharp' : 'flat'}.`
    : `${ans}: ${keyLabel(c.keySig)} doesn't change ${c.note[0]}.`;
}

// ---- Answer pads -------------------------------------------------------------------------------

const ROWS = [['#', 'Sharps'], ['', 'Plain'], ['b', 'Flats']];
function notePad(mode) {
  if (mode === 'piano') {
    const whites = [['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11]];
    const blacks = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];  // [pitch class, after the nth white key]
    return { cls: 'piano', html: `<div class="keys">${whites.map(([l, p]) => `<button type="button" class="white" data-answer="pc:${p}" aria-label="${l}"></button>`).join('')}${blacks.map(([p, i]) => `<button type="button" class="black" style="--i:${i}" data-answer="pc:${p}" aria-label="${['', 'C♯', '', 'D♯', '', '', 'F♯', '', 'G♯', '', 'A♯'][p]}"></button>`).join('')}</div>` };
  }
  return { cls: 'spelled', html: ROWS.map(([a]) => LETTERS.map((l) => `<button type="button" class="letter" data-answer="${l}${a}">${show(l + a)}</button>`).join('')).join('') };
}
const sigPad = () => ({ cls: 'key-names', html: KEY_NAMES.map((k) => `<button type="button" class="letter" data-answer="${k}">${show(k)}</button>`).join('') });

function play(c) {
  if (c.kind === 'sig') {
    // The key's scale, up an octave from its keynote.
    const order = 'CDEFGAB';
    const start = order.indexOf(c.keySig[0]);
    const octave = start >= 5 ? 3 : 4;
    const notes = [];
    for (let i = 0; i <= 7; i++) {
      const l = order[(start + i) % 7];
      const o = octave + Math.floor((start + i) / 7);
      notes.push({ notes: [`${l}${keyAcc(c.keySig, l)}${o}`], beats: 0.5 });
    }
    playPhrase(notes, { bpm: 100 });
  } else playNote(sounding(c.note, c.keySig));
}

const cards = KEY_SETS.flatMap((s) => s.cards);
export const keysDeck = {
  id: 'keys',
  prefix: 'keys_',
  groups: [{ name: 'Sharps, flats and keys', sets: KEY_SETS }],
  sets: KEY_SETS,
  cards,
  byKey: Object.fromEntries(cards.map((c) => [c.key, c])),
  answer: answerOf,
  // On the piano, any spelling of the same key is right (F♯ = G♭).
  isRight: (c, v) => (v.startsWith('pc:') ? Number(v.slice(3)) === pc(sounding(c.note, c.keySig)) : v === answerOf(c)),
  ask: (c) => draw(c),
  show: (c, cls) => draw(c, cls, c.kind === 'sig' ? undefined : show(answerOf(c))),
  question: 'What is it?',
  questionFor: (c) => (c.kind === 'sig' ? 'Which major key is it?' : c.keySig ? 'What is this note in this key?' : 'Which note is it?'),
  introText: (c) => `<b>New: ${c.kind === 'sig' ? keyLabel(c.keySig) : show(answerOf(c))}</b>. ${explain(c)} Tap ${show(answerOf(c))} to go on.`,
  rightText: (c) => (c.kind === 'sig' ? keyLabel(c.keySig) : show(answerOf(c))),
  wrongText: (c) => `${explain(c)} Tap ${show(answerOf(c))} to go on.`,
  pad: (mode, c) => (c?.kind === 'sig' ? sigPad() : notePad(mode)),
  // A letter for a plain note; on a key signature's pad, none (C, G … would be ambiguous with ♯ and ♭).
  keyAnswer: (k, c) => (c?.kind !== 'sig' && /^[a-g]$/i.test(k) ? k.toUpperCase() : null),
  play,
  chip: (c) => (c.kind === 'sig' ? `${show(c.keySig)}` : c.keySig ? `${c.note[0]}${c.note[1] === 'n' ? '♮' : ''} in ${show(c.keySig)}` : show(nameOf(c.note))),
  chipName: (c) => (c.kind === 'sig' ? `${keyLabel(c.keySig)} key signature` : c.keySig ? `${c.note} in ${keyLabel(c.keySig)}` : show(nameOf(c.note))),
  setDetail: (s) => `${s.cards.length} cards`,
  setPreview: (s) => (s.cards[0].kind === 'sig'
    ? scoreSvg({ clef: 'treble', key: s.cards[s.cards.length - 1].keySig, events: [], minWidth: 80 })
    : scoreSvg({ clef: s.cards[0].clef, key: s.cards[0].keySig, events: s.cards.slice(0, 3).map((c) => ({ notes: [c.note], n: 'w' })) })),
};
