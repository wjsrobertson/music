// Notes, clefs and the sets they're practised in.
//
// A note is written as a letter and an octave in scientific pitch notation ("C4" is middle C). A card
// is a note on a clef, keyed "treble:E4": the same pitch on the treble and the bass staff are
// different things to read, so they're different cards. Keys come from musical facts that don't
// change, so unlike learnthai's (Thai plus English, edited often) they should never need moving. If
// one ever does, record it in KEY_MOVES so saved progress and backups follow it (CLAUDE.md).

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

// Old card key → new key, or null for a card removed. Read by store.js on load and by backup.js.
export const KEY_MOVES = {};

// A note: a letter, an accidental or none ('#' sharp, 'b' flat, 'n' natural: Keys, 2026-12-17), an octave.
export function parseNote(name) {
  const m = /^([A-G])(#|b|n)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`not a note: ${name}`);
  return { letter: m[1], acc: m[2] || '', octave: Number(m[3]) };
}

// Diatonic steps from C0: one per line or space on a staff (an accidental doesn't move a note's place).
export function stepOf(name) {
  const { letter, octave } = parseNote(name);
  return octave * 7 + LETTERS.indexOf(letter);
}

export function noteOfStep(step) {
  return LETTERS[((step % 7) + 7) % 7] + Math.floor(step / 7);
}

export function midiOf(name) {
  const { letter, acc, octave } = parseNote(name);
  return (octave + 1) * 12 + SEMITONES[LETTERS.indexOf(letter)] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
}

export const CLEFS = {
  treble: { name: 'Treble clef', bottom: 'E4' },  // the G clef: its curl wraps the G4 line
  bass: { name: 'Bass clef', bottom: 'G2' },      // the F clef: its dots sit either side of the F3 line
};

// A note's place on a clef's staff, in steps from the bottom line: 0 the bottom line, 1 the first
// space, … 8 the top line. Below 0 and above 8 need ledger lines.
export const posOn = (clef, name) => stepOf(name) - stepOf(CLEFS[clef].bottom);

export function describePos(pos) {
  if (pos >= 0 && pos <= 8) {
    const n = Math.floor(pos / 2) + 1;
    const nth = ['', '1st', '2nd', '3rd', '4th', '5th'][n];
    return pos % 2 === 0 ? `the ${nth} line up` : `the ${nth} space up`;
  }
  if (pos === -1) return 'just below the staff';
  if (pos === 9) return 'just above the staff';
  const ledgers = pos < 0 ? Math.floor(-pos / 2) : Math.floor((pos - 8) / 2);
  const where = pos < 0 ? 'below' : 'above';
  const nth = ['', '1st', '2nd', '3rd'][ledgers];
  if (pos % 2 === 0) return `on the ${nth} ledger line ${where}`;
  return `${pos < 0 ? 'under' : 'over'} the ${nth} ledger line ${where}`;
}

// The sets, in the order they're met. Treble first: most beginners start there (the user's question,
// 2026-12-17, was about learning to read music in general). Each set is small enough to learn in a
// few days; the mnemonics are the usual English ones.
export const SETS = [
  { id: 'treble-lines', clef: 'treble', name: 'Treble lines', notes: ['E4', 'G4', 'B4', 'D5', 'F5'],
    hint: 'Every Good Boy Deserves Fudge, bottom to top' },
  { id: 'treble-spaces', clef: 'treble', name: 'Treble spaces', notes: ['F4', 'A4', 'C5', 'E5'],
    hint: 'The spaces spell FACE, bottom to top' },
  { id: 'treble-low', clef: 'treble', name: 'Treble, below the staff', notes: ['D4', 'C4', 'B3', 'A3'],
    hint: 'Middle C sits on one ledger line below' },
  { id: 'treble-high', clef: 'treble', name: 'Treble, above the staff', notes: ['G5', 'A5', 'B5', 'C6'],
    hint: 'High C sits on two ledger lines above' },
  { id: 'bass-lines', clef: 'bass', name: 'Bass lines', notes: ['G2', 'B2', 'D3', 'F3', 'A3'],
    hint: 'Good Boys Do Fine Always, bottom to top' },
  { id: 'bass-spaces', clef: 'bass', name: 'Bass spaces', notes: ['A2', 'C3', 'E3', 'G3'],
    hint: 'All Cows Eat Grass, bottom to top' },
  { id: 'bass-high', clef: 'bass', name: 'Bass, above the staff', notes: ['B3', 'C4', 'D4', 'E4'],
    hint: 'Middle C sits on one ledger line above' },
  { id: 'bass-low', clef: 'bass', name: 'Bass, below the staff', notes: ['F2', 'E2', 'D2', 'C2'],
    hint: 'Low C sits on two ledger lines below' },
];

export const DEFAULT_SETS = ['treble-lines', 'treble-spaces'];

export const cardKey = (clef, note) => `${clef}:${note}`;
export function splitKey(key) {
  const [clef, note] = key.split(':');
  return { clef, note };
}

// Every card, in the order the sets introduce them.
export const ALL_CARDS = SETS.flatMap((s) => s.notes.map((n) => ({ key: cardKey(s.clef, n), clef: s.clef, note: n, set: s.id })));
export const CARD_BY_KEY = Object.fromEntries(ALL_CARDS.map((c) => [c.key, c]));
