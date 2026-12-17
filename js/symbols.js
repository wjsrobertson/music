// Symbols: what the other marks in music mean (2026-12-17): dynamics, articulation, repeats and
// navigation, tempo words. Each card is a short excerpt with the mark in it; the answer is its meaning,
// picked from four: the right one and three others from the same set, so they're the ones it's
// confused with. Each can be heard: louder or softer, shorter, slower, as the mark says.
import { scoreSvg } from './score.js';
import { playPhrase } from './audio.js';

const q = (n, extra = {}) => ({ notes: [n], n: 'q', ...extra });
const tune = ['E4', 'G4', 'A4', 'G4'];
const phrase = (marks = {}) => tune.map((n, i) => q(n, marks[i] || {}));
const toPlay = (notes, opts = {}) => notes.map((n) => ({ notes: [n], beats: opts.beats || 1, gain: opts.gain, short: opts.short }));

// [id, short name, meaning, the excerpt, how it sounds]
const DYNAMICS = [
  ['pp', 'pp', 'Very soft (pianissimo)', () => ({ events: phrase({ 0: { below: 'pp' } }) }), { gain: 0.25 }],
  ['p', 'p', 'Soft (piano)', () => ({ events: phrase({ 0: { below: 'p' } }) }), { gain: 0.45 }],
  ['mp', 'mp', 'Moderately soft (mezzo piano)', () => ({ events: phrase({ 0: { below: 'mp' } }) }), { gain: 0.65 }],
  ['mf', 'mf', 'Moderately loud (mezzo forte)', () => ({ events: phrase({ 0: { below: 'mf' } }) }), { gain: 0.85 }],
  ['f', 'f', 'Loud (forte)', () => ({ events: phrase({ 0: { below: 'f' } }) }), { gain: 1.15 }],
  ['ff', 'ff', 'Very loud (fortissimo)', () => ({ events: phrase({ 0: { below: 'ff' } }) }), { gain: 1.5 }],
  ['cresc', 'crescendo', 'Getting gradually louder (crescendo)', () => ({ events: phrase(), spans: [{ type: 'cresc', from: 0, to: 3 }] }), { ramp: [0.3, 1.4] }],
  ['dim', 'diminuendo', 'Getting gradually softer (diminuendo)', () => ({ events: phrase(), spans: [{ type: 'decresc', from: 0, to: 3 }] }), { ramp: [1.4, 0.3] }],
];
const ARTICULATION = [
  ['staccato', 'staccato', 'Short and detached (staccato)', () => ({ events: tune.map((n) => q(n, { art: 'staccato' })) }), { short: true }],
  ['accent', 'accent', 'Stressed: played with extra force', () => ({ events: phrase({ 0: { art: 'accent' }, 2: { art: 'accent' } }) }), { accents: [0, 2] }],
  ['tenuto', 'tenuto', 'Held for its full length, slightly leaned on (tenuto)', () => ({ events: tune.map((n) => q(n, { art: 'tenuto' })) }), {}],
  ['slur', 'slur', 'Played smoothly, joined together (legato)', () => ({ events: phrase(), spans: [{ type: 'slur', from: 0, to: 3 }] }), {}],
  ['fermata', 'fermata', 'Held longer than its length: a pause (fermata)', () => ({ events: [q('E4'), q('G4'), { notes: ['C5'], n: 'h', above: 'fermata' }] }), { hold: true }],
];
const NAVIGATION = [
  ['repeat', 'repeat signs', 'Play the music between the signs twice', () => ({ events: [{ bar: 'repL' }, ...phrase(), { bar: 'repR' }] }), { repeat: true }],
  ['volta', '1st and 2nd endings', 'First time play ending 1; after the repeat, skip to ending 2',
    () => ({ events: [q('E4'), q('G4'), { notes: ['A4'], n: 'h' }, { bar: 'repR' }, { notes: ['C5'], n: 'h' }, { notes: ['C5'], n: 'h' }, { bar: 'end' }],
      spans: [{ type: 'volta', from: 2, to: 3, label: '1.' }, { type: 'volta', from: 4, to: 5, label: '2.', open: true }] }), {}],
  ['dc', 'D.C. al Fine', 'Go back to the start, and stop at Fine',
    () => ({ events: [q('E4'), q('G4'), { notes: ['C5'], n: 'h', above: 'Fine' }, { bar: '||' }, q('A4'), q('G4'), { notes: ['E4'], n: 'h', above: 'D.C. al Fine' }, { bar: 'end' }] }), {}],
  ['ds', 'D.S. (dal segno)', 'Go back to the sign (𝄋) and play on from there',
    () => ({ events: [q('E4', { above: 'segno' }), q('G4'), { notes: ['A4'], n: 'h' }, { bar: '|' }, q('G4'), q('E4'), { notes: ['D4'], n: 'h', above: 'D.S.' }, { bar: '||' }] }), {}],
  ['coda', 'coda', 'The coda (𝄌): jump here when the music says "to Coda"',
    () => ({ events: [q('E4'), q('G4'), { notes: ['A4'], n: 'h', above: 'To Coda' }, { bar: '||' }, q('C5', { above: 'coda' }), q('B4'), { notes: ['C5'], n: 'h' }, { bar: 'end' }] }), {}],
  ['fine', 'Fine', 'The end, after a D.C. or D.S. sends you back',
    () => ({ events: [q('G4'), q('E4'), { notes: ['C4'], n: 'h', above: 'Fine' }, { bar: 'end' }] }), {}],
];
const TEMPO = [
  ['largo', 'Largo', 'Very slow and broad', () => ({ events: phrase({ 0: { above: '!Largo' } }) }), { bpm: 48 }],
  ['adagio', 'Adagio', 'Slow', () => ({ events: phrase({ 0: { above: '!Adagio' } }) }), { bpm: 66 }],
  ['andante', 'Andante', 'At a walking pace', () => ({ events: phrase({ 0: { above: '!Andante' } }) }), { bpm: 84 }],
  ['moderato', 'Moderato', 'At a moderate speed', () => ({ events: phrase({ 0: { above: '!Moderato' } }) }), { bpm: 104 }],
  ['allegro', 'Allegro', 'Fast and bright', () => ({ events: phrase({ 0: { above: '!Allegro' } }) }), { bpm: 132 }],
  ['presto', 'Presto', 'Very fast', () => ({ events: phrase({ 0: { above: '!Presto' } }) }), { bpm: 176 }],
  ['rit', 'rit.', 'Gradually slowing down (ritardando)', () => ({ events: phrase({ 1: { below: 'rit.' } }) }), { slowing: true }],
  ['atempo', 'a tempo', 'Back to the speed from before', () => ({ events: phrase({ 0: { above: 'a tempo' } }) }), {}],
];

export const SYMBOL_SETS = [
  ['sym-dynamics', 'Dynamics', 'How loud', DYNAMICS],
  ['sym-articulation', 'Articulation', 'How each note is played', ARTICULATION],
  ['sym-navigation', 'Repeats and jumps', 'Where to go next', NAVIGATION],
  ['sym-tempo', 'Tempo', 'How fast', TEMPO],
].map(([id, name, hint, list]) => ({
  id, name, hint,
  cards: list.map(([cid, short, meaning, score, sound]) => ({ key: `symbols:${cid}`, set: id, id: cid, short, meaning, score, sound })),
}));
export const SYMBOL_DEFAULT_SETS = ['sym-dynamics'];

const cards = SYMBOL_SETS.flatMap((s) => s.cards);
const byKey = Object.fromEntries(cards.map((c) => [c.key, c]));
const draw = (c, cls) => {
  const spec = c.score();
  spec.events = spec.events.map((e) => (e.bar ? e : { ...e, cls }));
  return scoreSvg({ clef: 'treble', minWidth: 150, title: cls ? c.meaning : 'What does the mark mean?', top: 40, bottom: 36, ...spec });
};

function play(c) {
  const s = c.sound;
  let items = tune.map((n) => ({ notes: [n], beats: 1 }));
  if (c.id === 'fermata') items = [{ notes: ['E4'], beats: 1 }, { notes: ['G4'], beats: 1 }, { notes: ['C5'], beats: 4 }];
  if (s.gain) items = items.map((it) => ({ ...it, gain: s.gain }));
  if (s.ramp) items = items.map((it, i) => ({ ...it, gain: s.ramp[0] + ((s.ramp[1] - s.ramp[0]) * i) / (items.length - 1) }));
  if (s.short) items = items.map((it) => ({ ...it, short: true }));
  if (s.accents) items = items.map((it, i) => ({ ...it, gain: s.accents.includes(i) ? 1.6 : 0.6 }));
  if (s.repeat) items = [...items, ...items];
  if (s.slowing) items = items.map((it, i) => ({ ...it, beats: 1 + i * 0.35 }));
  playPhrase(items, { bpm: s.bpm || 96 });
}

// Four choices: the right meaning and three from the same set, in a random order each time it's shown.
function choices(c) {
  const others = SYMBOL_SETS.find((s) => s.id === c.set).cards.filter((x) => x !== c);
  const picks = [c, ...others.sort(() => Math.random() - 0.5).slice(0, 3)];
  return picks.sort(() => Math.random() - 0.5);
}

export const symbolsDeck = {
  id: 'symbols',
  prefix: 'sym_',
  groups: [{ name: 'Marks in music', sets: SYMBOL_SETS }],
  sets: SYMBOL_SETS,
  cards,
  byKey,
  answer: (c) => c.id,
  ask: (c) => draw(c),
  show: (c, cls) => draw(c, cls),
  question: 'What does the mark mean?',
  introText: (c) => `<b>New: ${c.short}</b>. ${c.meaning}. Tap it to go on.`,
  rightText: (c) => `${c.short}: ${c.meaning.toLowerCase()}`,
  wrongText: (c) => `${c.short}: ${c.meaning.toLowerCase()}. Tap it to go on.`,
  pad: (mode, c) => ({ cls: 'choices', html: (c ? choices(c) : []).map((x, i) => `<button type="button" class="choice" data-answer="${x.id}"><span class="choice-n" aria-hidden="true">${i + 1}</span>${x.meaning}</button>`).join('') }),
  keyAnswer: (k) => (/^[1-4]$/.test(k) ? document.querySelectorAll('#page-symbols-practise .pad [data-answer]')[Number(k) - 1]?.dataset.answer ?? null : null),
  play,
  chip: (c) => c.short,
  chipName: (c) => `${c.short}: ${c.meaning}`,
  setDetail: (s) => s.cards.map((c) => c.short).slice(0, 4).join(', ') + (s.cards.length > 4 ? '…' : ''),
  setPreview: (s) => draw(s.cards[Math.min(3, s.cards.length - 1)]),
};
