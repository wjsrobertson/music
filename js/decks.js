// The decks the practice loop, Progress and the set dialog work on: one per section with cards.
// A deck says how its cards are drawn, asked, answered and heard; js/practice.js does the rest.
//
// Each deck's day counts are kept apart in the day log (`prefix`: Notes' are n, ok, ms, fresh, moreNew
// as they always were; Rhythm's are rhythm_n …), so learning new notes doesn't use up Rhythm's new
// cards for the day. The day log merges field by field (backup.js), so new fields need no new version.
import { SETS, ALL_CARDS, CARD_BY_KEY, LETTERS, CLEFS, parseNote, posOn, describePos } from './notes.js';
import { staffSvg } from './staff.js';
import { RHYTHM_SETS, ANSWERS, beatsText, beatsWords, rhythmSvg } from './rhythm.js';
import { playNote, playRhythm } from './audio.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);

const pitchDeck = {
  id: 'notes',
  prefix: '',
  groups: Object.entries(CLEFS).map(([clef, c]) => ({ name: c.name, sets: SETS.filter((s) => s.clef === clef) })),
  sets: SETS.map((s) => ({ ...s, cards: s.notes.map((n) => CARD_BY_KEY[`${s.clef}:${n}`]) })),
  cards: ALL_CARDS,
  byKey: CARD_BY_KEY,
  answer: (c) => parseNote(c.note).letter,
  ask: (c) => staffSvg(c.clef, { notes: [{ note: c.note }], title: `A note on the ${c.clef} staff. Which is it?` }),
  show: (c, cls) => staffSvg(c.clef, { notes: [{ note: c.note, cls, label: parseNote(c.note).letter }] }),
  question: 'Which note is it?',
  introText(c) {
    const l = parseNote(c.note).letter;
    return `<b>New note: ${l}</b>, ${describePos(posOn(c.clef, c.note))}. Tap ${l} to go on.`;
  },
  rightText: (c) => parseNote(c.note).letter,
  wrongText(c) {
    const l = parseNote(c.note).letter;
    return `It's ${l}, ${describePos(posOn(c.clef, c.note))}. Tap ${l} to go on.`;
  },
  pad(mode) {
    if (mode === 'piano') {
      // One octave, C to B. The black keys are drawn but not answers: no sharps or flats in the sets yet.
      const blacks = [1, 2, 4, 5, 6];  // after C, D, F, G, A
      return { cls: 'piano', html: `<div class="keys">${LETTERS.map((l) => `<button type="button" class="white" data-answer="${l}" aria-label="${l}"></button>`).join('')}${blacks.map((i) => `<span class="black" style="--i:${i}" aria-hidden="true"></span>`).join('')}</div>` };
    }
    return { cls: 'letters', html: LETTERS.map((l) => `<button type="button" class="letter" data-answer="${l}">${l}</button>`).join('') };
  },
  keyAnswer: (key) => (LETTERS.includes(key.toUpperCase()) ? key.toUpperCase() : null),
  play: (c) => playNote(c.note),
  chip: (c) => c.note,       // what a card shows in Progress
  chipName: (c) => c.note,   // … and what a screen reader hears
  setDetail: (s) => s.notes.map((n) => parseNote(n).letter).join(' '),
  setPreview: (s) => staffSvg(s.clef, { notes: s.notes.map((note) => ({ note })), width: 120 }),
};

// Keyboard keys for Rhythm's answers: 1 2 3 4 as themselves; q, w, e for ¼ ½ ¾ (the row above 1 2 3),
// and h for 1½.
const RHYTHM_KEYS = { 1: 1, 2: 2, 3: 3, 4: 4, q: 0.25, w: 0.5, e: 0.75, h: 1.5 };
const rhythmCards = RHYTHM_SETS.flatMap((s) => s.cards);

const lengthsDeck = {
  id: 'rhythm',
  prefix: 'rhythm_',
  groups: [{ name: 'Note lengths in 4/4', sets: RHYTHM_SETS }],
  sets: RHYTHM_SETS,
  cards: rhythmCards,
  byKey: Object.fromEntries(rhythmCards.map((c) => [c.key, c])),
  answer: (c) => String(c.beats),
  ask: (c) => rhythmSvg(c.rhythm, { title: 'How many beats does it last?' }),
  show: (c, cls) => rhythmSvg(c.rhythm, { cls, title: c.name }),
  question: 'How many beats does it last?',
  introText: (c) => `<b>New: ${c.name.toLowerCase()}</b> (${c.uk}), ${beatsWords(c.beats)}. Tap ${beatsText(c.beats)} to go on.`,
  rightText: (c) => `${c.name}, ${beatsWords(c.beats)}`,
  wrongText: (c) => `${c.name} (${c.uk}): ${beatsWords(c.beats)}. Tap ${beatsText(c.beats)} to go on.`,
  pad: () => ({ cls: 'beats', html: ANSWERS.map((b) => `<button type="button" class="letter" data-answer="${b}" aria-label="${beatsWords(b)}">${beatsText(b)}</button>`).join('') }),
  keyAnswer: (key) => (key.toLowerCase() in RHYTHM_KEYS ? String(RHYTHM_KEYS[key.toLowerCase()]) : null),
  play: (c) => playRhythm(c.rhythm),
  chip: (c) => rhythmSvg(c.rhythm),
  chipName: (c) => c.name,
  setDetail: (s) => s.cards.map((c) => beatsText(c.beats)).join(' · ') + ' beats',
  setPreview: (s) => rhythmSvg(s.cards.slice(0, 3).map((c) => c.rhythm).join(' ')),
};

import { keysDeck } from './keys.js';
import { intervalsDeck } from './intervals.js';
import { symbolsDeck } from './symbols.js';

// One section's deck from several (2026-12-17, the user: "getting a bit unwieldy already... perhaps we
// can combine some", then "merge them"): Notes is note names, Keys and Intervals, all of them which
// note it is; Rhythm is lengths and Symbols, how the notes are played. A card is drawn, asked, answered
// and heard by the deck it came from, so a round can mix them, each with its own answers. Its day
// counts are the first part's (Notes' n …, Rhythm's rhythm_n …): Keys', Intervals' and Symbols' own
// prefixes (keys_, int_, sym_) were only used on the day they were built, and stay in the day log.
function combine(id, parts) {
  const owner = new Map();
  for (const d of parts) for (const c of d.cards) owner.set(c.key, d);
  const setOwner = new Map();
  for (const d of parts) for (const s of d.sets) setOwner.set(s.id, d);
  const of = (c) => owner.get(c.key);
  const byCard = (name) => (c, ...a) => of(c)[name](c, ...a);
  const cards = parts.flatMap((d) => d.cards);
  return {
    id,
    prefix: parts[0].prefix,
    groups: parts.flatMap((d) => d.groups),
    sets: parts.flatMap((d) => d.sets),
    cards,
    byKey: Object.fromEntries(cards.map((c) => [c.key, c])),
    answer: byCard('answer'),
    isRight: (c, v) => (of(c).isRight ? of(c).isRight(c, v) : v === of(c).answer(c)),
    ask: byCard('ask'),
    show: byCard('show'),
    question: parts[0].question,
    questionFor: (c) => of(c).questionFor?.(c) ?? of(c).question,
    introText: byCard('introText'),
    rightText: byCard('rightText'),
    wrongText: byCard('wrongText'),
    // The pad before a round's first card is the first part's.
    pad: (mode, c) => (c ? of(c) : parts[0]).pad(mode, c),
    keyAnswer: (k, c) => (c ? of(c) : parts[0]).keyAnswer(k, c),
    play: byCard('play'),
    chip: byCard('chip'),
    chipName: byCard('chipName'),
    setDetail: (s) => setOwner.get(s.id).setDetail(s),
    setPreview: (s) => setOwner.get(s.id).setPreview(s),
  };
}

export const notesDeck = combine('notes', [pitchDeck, keysDeck, intervalsDeck]);
export const rhythmDeck = combine('rhythm', [lengthsDeck, symbolsDeck]);
export const DECKS = { notes: notesDeck, rhythm: rhythmDeck };
// Every day-log prefix ever used, for days in a row (Progress, Home).
export const ALL_PREFIXES = ['', 'rhythm_', 'keys_', 'int_', 'sym_', 'read_'];
