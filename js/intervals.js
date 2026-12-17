// Intervals: the distance between two notes, read by its shape on the staff rather than by naming both
// notes (2026-12-17). The answer is the interval's number, 2nd to octave, counting both notes; its
// quality (major, minor, perfect) is left to Learn. Cards are melodic (one note then the other, up or
// down) or harmonic (stacked, played together).
import { stepOf, parseNote } from './notes.js';
import { scoreSvg } from './score.js';
import { playPhrase } from './audio.js';

export const SIZES = [2, 3, 4, 5, 6, 7, 8];
export const ORDINAL = { 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', 8: 'octave' };
const SHORT = { 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', 8: '8ve' };

// How each looks: odd numbers join line to line or space to space; even ones line to space.
export const SHAPE = {
  2: 'a step: line to the next space, or space to the next line',
  3: 'a skip: line to the next line, or space to the next space',
  4: 'line to space, with a line and a space between',
  5: 'line to line, or space to space, skipping one',
  6: 'line to space, with two lines and two spaces between',
  7: 'line to line, or space to space, skipping two',
  8: 'the same letter: line to space',
};

const sizeOf = (a, b) => Math.abs(stepOf(b) - stepOf(a)) + 1;

// 'E4-G4' melodic (first to second), 'E4+G4' harmonic.
const card = (spec, set) => {
  const harmonic = spec.includes('+');
  const [a, b] = spec.split(/[-+]/);
  return { key: `intervals:${spec}`, set, a, b, harmonic, size: sizeOf(a, b), dir: harmonic ? 0 : Math.sign(stepOf(b) - stepOf(a)) };
};

export const INTERVAL_SETS = [
  { id: 'int-steps-skips', name: '2nds and 3rds', hint: 'Steps and skips: the shapes everything else is made of',
    specs: ['E4-F4', 'A4-G4', 'C5-D5', 'G4-B4', 'F4-A4', 'D5-B4', 'E4+G4', 'G4+A4'] },
  { id: 'int-4-5', name: '4ths and 5ths', hint: 'A 5th joins line to line, skipping one',
    specs: ['E4-A4', 'B4-E5', 'D5-A4', 'F4-C5', 'G4-D5', 'E5-A4', 'G4+C5', 'E4+B4'] },
  { id: 'int-6-8', name: '6ths, 7ths and octaves', hint: 'An octave is the same letter again',
    specs: ['E4-C5', 'F4-D5', 'C5-E4', 'G4-F5', 'E4-D5', 'D4-D5', 'A4-A5', 'E4+E5', 'F4+D5'] },
].map((s) => ({ id: s.id, name: s.name, hint: s.hint, cards: s.specs.map((x) => card(x, s.id)) }));

export const INTERVAL_DEFAULT_SETS = ['int-steps-skips'];

const letter = (n) => parseNote(n).letter;
function draw(c, cls, labels) {
  const events = c.harmonic
    ? [{ notes: [c.a, c.b], n: 'w', cls, label: labels ? `${letter(c.a)} ${letter(c.b)}` : undefined }]
    : [{ notes: [c.a], n: 'w', cls, label: labels ? letter(c.a) : undefined }, { notes: [c.b], n: 'w', cls, label: labels ? letter(c.b) : undefined }];
  return scoreSvg({ clef: 'treble', events, minWidth: 130, title: labels ? `A ${ORDINAL[c.size]}` : 'Two notes. What interval is it?' });
}

const an = (n) => (n === 8 ? 'an' : 'a');
const way = (c) => (c.harmonic ? 'together' : c.dir > 0 ? 'up' : 'down');
const describe = (c) => `${an(c.size)[0].toUpperCase()}${an(c.size).slice(1)} ${ORDINAL[c.size]} ${way(c)}: ${SHAPE[c.size]}`;
const cards = INTERVAL_SETS.flatMap((s) => s.cards);

export const intervalsDeck = {
  id: 'intervals',
  prefix: 'int_',
  groups: [{ name: 'Intervals, on the treble staff', sets: INTERVAL_SETS }],
  sets: INTERVAL_SETS,
  cards,
  byKey: Object.fromEntries(cards.map((c) => [c.key, c])),
  answer: (c) => String(c.size),
  ask: (c) => draw(c),
  show: (c, cls) => draw(c, cls, true),
  question: 'What interval is it?',
  introText: (c) => `<b>New: ${an(c.size)} ${ORDINAL[c.size]}</b> ${way(c)}: ${SHAPE[c.size]}. Tap ${SHORT[c.size]} to go on.`,
  rightText: (c) => `${an(c.size)[0].toUpperCase()}${an(c.size).slice(1)} ${ORDINAL[c.size]}`,
  wrongText: (c) => `${describe(c)}. Tap ${SHORT[c.size]} to go on.`,
  pad: () => ({ cls: 'intervals', html: SIZES.map((n) => `<button type="button" class="letter" data-answer="${n}" aria-label="${ORDINAL[n]}">${SHORT[n]}</button>`).join('') }),
  keyAnswer: (k) => (/^[2-8]$/.test(k) ? k : null),
  play: (c) => playPhrase(c.harmonic ? [{ notes: [c.a, c.b], beats: 2 }] : [{ notes: [c.a], beats: 1 }, { notes: [c.b], beats: 1.5 }], { bpm: 90 }),
  chip: (c) => `${letter(c.a)}${c.harmonic ? '+' : c.dir > 0 ? '↗' : '↘'}${letter(c.b)}`,
  chipName: (c) => `${letter(c.a)} to ${letter(c.b)}, ${c.harmonic ? 'together' : c.dir > 0 ? 'up' : 'down'}`,
  setDetail: (s) => [...new Set(s.cards.map((c) => ORDINAL[c.size]))].join(', '),
  setPreview: (s) => draw(s.cards[s.cards.length - 1]),
};
