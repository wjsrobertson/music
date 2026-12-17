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

export const notesDeck = {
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

export const rhythmDeck = {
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

// Keys, Intervals and Symbols (2026-12-17) define their decks beside their cards.
export const DECKS = { notes: notesDeck, rhythm: rhythmDeck, keys: keysDeck, intervals: intervalsDeck, symbols: symbolsDeck };
