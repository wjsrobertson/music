// Note lengths: the cards of the Rhythm section, and rhythms drawn on a one-line staff.
//
// The user's request (2026-12-17): "we need to add note length to this somewhere … Also, why are some
// notes joined together - cover that too". A note's length is a different skill from its name, so it
// has its own section. A card is a note, a rest or a group, and the answer is how many beats it lasts
// in 4/4 time (a quarter note is one beat). Beamed groups are cards too: seeing that a beamed group
// is (usually) one beat is the point of beams.
//
// Rhythms are written as short strings, the same in cards and in Learn's examples:
//   w h q 8 16   whole, half, quarter, eighth, sixteenth note
//   r…           a rest of that length (rq, r8)
//   ….           dotted (h., q., 8.)
//   …~           tied to the next note (h~ q)
//   [ … ]        a beamed group ([8 8], [8. 16])
//   |            a barline          4/4 at the start: a time signature
import * as G from './glyphs.js';

const S = 10 / 250;  // font units to staff units (a staff space is 10)
export const BEATS = { w: 4, h: 2, q: 1, 8: 0.5, 16: 0.25 };
export const NAMES = {
  w: ['whole', 'semibreve'], h: ['half', 'minim'], q: ['quarter', 'crotchet'],
  8: ['eighth', 'quaver'], 16: ['sixteenth', 'semiquaver'],
};

export function parseRhythm(str) {
  const events = [];
  let beam = 0, inBeam = false, ts = null;
  for (const raw of str.trim().split(/\s+/)) {
    let t = raw;
    if (/^\d+\/\d+$/.test(t)) { ts = t; continue; }
    if (t === '|') { events.push({ bar: true }); continue; }
    if (t.startsWith('[')) { inBeam = true; beam++; t = t.slice(1); }
    const closes = t.endsWith(']');
    if (closes) t = t.slice(0, -1);
    const m = /^(r?)(w|h|q|8|16)(\.?)(~?)$/.exec(t);
    if (!m) throw new Error(`not a rhythm: ${raw}`);
    events.push({ rest: !!m[1], n: m[2], dot: !!m[3], tie: !!m[4], beam: inBeam ? beam : 0 });
    if (closes) inBeam = false;
  }
  return { events, ts };
}

export const beatsOf = (str) => parseRhythm(str).events.reduce((sum, e) => sum + (e.bar ? 0 : BEATS[e.n] * (e.dot ? 1.5 : 1)), 0);

const FRACTIONS = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½' };
export const beatsText = (b) => FRACTIONS[b] || String(b);
export const beatsWords = (b) => `${beatsText(b)} beat${b === 1 ? '' : 's'}`;
// The answers on the pad, shortest first.
export const ANSWERS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

// The cards. Names are American then British (both are common; the user writes British English).
export const RHYTHM_SETS = [
  { id: 'rhythm-notes', name: 'Notes', hint: 'Each is half as long as the one before', cards: [
    ['whole', 'w', 'Whole note', 'semibreve'],
    ['half', 'h', 'Half note', 'minim'],
    ['quarter', 'q', 'Quarter note', 'crotchet'],
    ['eighth', '8', 'Eighth note', 'quaver'],
    ['sixteenth', '16', 'Sixteenth note', 'semiquaver'],
  ] },
  { id: 'rhythm-rests', name: 'Rests', hint: 'A silence as long as the note of the same name', cards: [
    ['rest-whole', 'rw', 'Whole rest', 'semibreve rest'],
    ['rest-half', 'rh', 'Half rest', 'minim rest'],
    ['rest-quarter', 'rq', 'Quarter rest', 'crotchet rest'],
    ['rest-eighth', 'r8', 'Eighth rest', 'quaver rest'],
    ['rest-sixteenth', 'r16', 'Sixteenth rest', 'semiquaver rest'],
  ] },
  { id: 'rhythm-dotted', name: 'Dotted notes', hint: 'A dot adds half the note\'s length again', cards: [
    ['dotted-half', 'h.', 'Dotted half note', 'dotted minim'],
    ['dotted-quarter', 'q.', 'Dotted quarter note', 'dotted crotchet'],
    ['dotted-eighth', '8.', 'Dotted eighth note', 'dotted quaver'],
  ] },
  { id: 'rhythm-beamed', name: 'Beamed groups', hint: 'Beams join short notes into beats', cards: [
    ['beam-8-8', '[8 8]', 'Two eighths, beamed', 'two quavers'],
    ['beam-8x4', '[8 8 8 8]', 'Four eighths, beamed', 'four quavers'],
    ['beam-16-16', '[16 16]', 'Two sixteenths, beamed', 'two semiquavers'],
    ['beam-16x4', '[16 16 16 16]', 'Four sixteenths, beamed', 'four semiquavers'],
    ['beam-8-16-16', '[8 16 16]', 'An eighth and two sixteenths', 'a quaver and two semiquavers'],
    ['beam-16-16-8', '[16 16 8]', 'Two sixteenths and an eighth', 'two semiquavers and a quaver'],
    ['beam-d8-16', '[8. 16]', 'A dotted eighth and a sixteenth', 'a dotted quaver and a semiquaver'],
  ] },
  { id: 'rhythm-ties', name: 'Tied notes', hint: 'A tie joins two notes into one longer one', cards: [
    ['tie-q-q', 'q~ q', 'Two quarters, tied', 'two crotchets'],
    ['tie-h-q', 'h~ q', 'A half tied to a quarter', 'a minim and a crotchet'],
    ['tie-q-8', 'q~ 8', 'A quarter tied to an eighth', 'a crotchet and a quaver'],
    ['tie-h-h', 'h~ h', 'Two halves, tied', 'two minims'],
  ] },
].map((s) => ({
  ...s,
  cards: s.cards.map(([id, rhythm, name, uk]) => ({ key: `rhythm:${id}`, set: s.id, rhythm, name, uk, beats: beatsOf(rhythm) })),
}));

export const RHYTHM_DEFAULT_SETS = ['rhythm-notes'];

// ---- Drawing ---------------------------------------------------------------------------------

// The room each event takes, by length, so longer notes have more space after them, as engraved music does.
const ROOM = { w: 34, h: 28, q: 23, 8: 19, 16: 16 };
const LINE_Y = 46;           // the staff's one line
const HEAD_BASE = 134 * S;   // a notehead's baseline is 134 units below its centre
const STEM_TOP = LINE_Y - (1009 - 134) * S;  // where an up-stem ends (the font's stems are 1009 high)
const HEAD_W = 297 * S;      // the black notehead's width (50 to 347)
const BEAM = 4.4, BEAM_GAP = 7.2;

const NOTE_GLYPH = { w: G.noteWhole, h: G.noteHalf, q: G.noteQuarter, 8: G.note8, 16: G.note16 };
const REST_GLYPH = { w: G.restWhole, h: G.restHalf, q: G.restQuarter, 8: G.rest8, 16: G.rest16 };
// A rest's baseline below the line: the whole rest hangs from it, the half rest sits on it, the rest centred.
const REST_Y = { w: 512 * S, h: 244 * S, q: 500 * S, 8: 500 * S, 16: 500 * S };

const glyph = (g, x, y, cls = '') => `<path class="${cls}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${S})" d="${g.d}"/>`;

// opts.labels: text under each event (an array, by event, bars skipped); opts.cls: a class on the notes.
export function rhythmSvg(str, { labels = [], cls = '', title = '', minWidth = 0 } = {}) {
  const { events, ts } = parseRhythm(str);
  const parts = [];
  let x = 10;
  if (ts) {
    const [top, bottom] = ts.split('/');
    parts.push(`<text class="ts" x="${x + 7}" y="${LINE_Y - 2}" text-anchor="middle">${top}</text><text class="ts" x="${x + 7}" y="${LINE_Y + 17}" text-anchor="middle">${bottom}</text>`);
    x += 22;
  }
  // Place every event first: beams and ties need their neighbours' x.
  const placed = [];
  let li = 0;
  events.forEach((e, i) => {
    if (e.bar) { placed.push({ ...e, x: x - 4 }); x += 6; return; }
    placed.push({ ...e, x, label: labels[li++] });
    x += ROOM[e.n] + (e.dot ? 6 : 0) + (e.tie ? 4 : 0);
    // A little more room after a beamed group, so each group (a beat) stands apart from the next.
    if (e.beam && events[i + 1]?.beam !== e.beam) x += 7;
  });
  const width = Math.max(minWidth, x + 4);
  parts.unshift(`<line class="staff-line" x1="2" x2="${width - 2}" y1="${LINE_Y}" y2="${LINE_Y}"/>`);

  const notes = [];
  placed.forEach((e, i) => {
    if (e.bar) { parts.push(`<line class="barline" x1="${e.x}" x2="${e.x}" y1="${LINE_Y - 14}" y2="${LINE_Y + 14}"/>`); return; }
    if (e.rest) notes.push(glyph(REST_GLYPH[e.n], e.x, LINE_Y + REST_Y[e.n]));
    else if (e.beam) {
      // A beamed note: a head and a stem; the beams are drawn for the group below.
      notes.push(glyph(G.noteheadBlack, e.x, LINE_Y + HEAD_BASE));
      notes.push(`<line class="stem" x1="${stemX(e)}" x2="${stemX(e)}" y1="${LINE_Y - 1}" y2="${STEM_TOP}"/>`);
    } else notes.push(glyph(NOTE_GLYPH[e.n], e.x, LINE_Y + HEAD_BASE));
    if (e.dot) notes.push(glyph(G.dot, e.x + (e.n === 'w' ? 23 : 16), LINE_Y - 5 + 278 * S));
    if (e.tie) {
      const next = placed.slice(i + 1).find((p) => !p.bar);
      if (next) {
        const x1 = e.x + HEAD_W / 2 + 4, x2 = next.x + HEAD_W / 2;
        notes.push(`<path class="tie" d="M${x1} ${LINE_Y + 7}Q${(x1 + x2) / 2} ${LINE_Y + 15} ${x2} ${LINE_Y + 7}Q${(x1 + x2) / 2} ${LINE_Y + 12.5} ${x1} ${LINE_Y + 7}Z"/>`);
      }
    }
    if (e.label != null) parts.push(`<text class="rhythm-label" x="${e.x + HEAD_W / 2 + 1}" y="${LINE_Y + 30}" text-anchor="middle">${e.label}</text>`);
  });

  // Beams: one across the whole group (eighths); a second across each run of sixteenths, or a short
  // stub on a sixteenth with no sixteenth beside it, pointing into the group.
  const groups = {};
  placed.forEach((e) => { if (e.beam) (groups[e.beam] ||= []).push(e); });
  for (const g of Object.values(groups)) {
    const x1 = stemX(g[0]) - 0.55, x2 = stemX(g[g.length - 1]) + 0.55;
    notes.push(beamRect(x1, x2, STEM_TOP));
    g.forEach((e, i) => {
      if (e.n !== '16') return;
      const prev16 = g[i - 1]?.n === '16', next16 = g[i + 1]?.n === '16';
      if (next16) notes.push(beamRect(stemX(e) - 0.55, stemX(g[i + 1]) + 0.55, STEM_TOP + BEAM_GAP));
      else if (!prev16) {
        const toLeft = i === g.length - 1;
        notes.push(beamRect(toLeft ? stemX(e) - 7 : stemX(e) - 0.55, toLeft ? stemX(e) + 0.55 : stemX(e) + 7, STEM_TOP + BEAM_GAP));
      }
    });
  }
  parts.push(`<g class="note ${cls}">${notes.join('')}</g>`);
  const height = LINE_Y + (labels.length ? 36 : 22);
  return `<svg class="staff rhythm" viewBox="0 0 ${width} ${height}" style="--w:${width}" role="img" aria-label="${title}">${title ? `<title>${title}</title>` : ''}${parts.join('')}</svg>`;
}

const stemX = (e) => e.x + 50 * S + HEAD_W - 0.6;
const beamRect = (x1, x2, y) => `<rect class="beam" x="${x1.toFixed(2)}" y="${y.toFixed(2)}" width="${(x2 - x1).toFixed(2)}" height="${BEAM}"/>`;
