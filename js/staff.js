// A staff drawn as SVG: five lines, a clef, and whole notes with their ledger lines.
//
// Units: a staff space is 10, so the staff is 40 tall, and one step (a line to the next space) is 5.
// Colours come from the theme (currentColor and CSS classes), never hard-coded (CLAUDE.md).
import { gClef, fClef } from './glyphs.js';
import { posOn } from './notes.js';

const SP = 10;                 // a staff space
const STEP = SP / 2;
const TOP_ROOM = 32;           // room above the top line: three ledger lines and the clef's top
const BOTTOM_ROOM = 32;
const GLYPH_SCALE = SP / 250;  // Noto Music's staff space is 250 font units

const CLEF_GLYPH = { treble: gClef, bass: fClef };

// opts.notes: [{ note: 'E4', cls: 'good' | 'again' | …, label: 'E' }]
// opts.width: in staff units (the viewBox), default 150; notes are spread across what's after the clef.
export function staffSvg(clef, { notes = [], width = 150, title = '' } = {}) {
  const height = TOP_ROOM + 4 * SP + BOTTOM_ROOM;
  const bottomY = TOP_ROOM + 4 * SP;
  const yOf = (pos) => bottomY - pos * STEP;
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const y = TOP_ROOM + i * SP;
    parts.push(`<line class="staff-line" x1="2" x2="${width - 2}" y1="${y}" y2="${y}"/>`);
  }
  const glyph = CLEF_GLYPH[clef];
  parts.push(`<path class="clef" transform="translate(4 ${bottomY}) scale(${GLYPH_SCALE})" d="${glyph.d}"/>`);

  const startX = 4 + glyph.advance * GLYPH_SCALE + 18;
  const span = width - startX - 14;
  notes.forEach((n, i) => {
    const x = notes.length === 1 ? startX + span / 2 : startX + (span * i) / (notes.length - 1);
    const pos = posOn(clef, n.note);
    const g = [];
    // Ledger lines: one for each line between the staff and the note, and through the note if it's on one.
    for (let p = -2; p >= pos; p -= 2) g.push(ledger(x, yOf(p)));
    for (let p = 10; p <= pos; p += 2) g.push(ledger(x, yOf(p)));
    g.push(wholeNote(x, yOf(pos)));
    if (n.label) {
      // A label goes under the staff for a note in its top half and over it for one in the bottom
      // half, so it never sits on the lines or the note's own ledgers.
      const labelY = pos >= 4 ? Math.max(yOf(pos) + 16, bottomY + 14) : Math.min(yOf(pos) - 10, TOP_ROOM - 8);
      g.push(`<text class="note-label" x="${x}" y="${labelY}" text-anchor="middle">${n.label}</text>`);
    }
    parts.push(`<g class="note ${n.cls || ''}">${g.join('')}</g>`);
  });
  const t = title ? `<title>${title}</title>` : '';
  return `<svg class="staff" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">${t}${parts.join('')}</svg>`;
}

const ledger = (x, y) => `<line class="ledger" x1="${x - 11}" x2="${x + 11}" y1="${y}" y2="${y}"/>`;

// A whole note: an oval tilted a little, with a hole tilted the other way, as engraved ones are.
function wholeNote(x, y) {
  return `<path class="notehead" fill-rule="evenodd" d="${ellipse(x, y, 7.2, 4.9, -18)} ${ellipse(x, y, 3.1, 4.3, 52)}"/>`;
}

function ellipse(cx, cy, rx, ry, deg) {
  // Two arcs make an ellipse; rotated by deg about its centre.
  const a = (deg * Math.PI) / 180;
  const dx = rx * Math.cos(a), dy = rx * Math.sin(a);
  return `M${(cx - dx).toFixed(2)} ${(cy - dy).toFixed(2)}A${rx} ${ry} ${deg} 1 0 ${(cx + dx).toFixed(2)} ${(cy + dy).toFixed(2)}A${rx} ${ry} ${deg} 1 0 ${(cx - dx).toFixed(2)} ${(cy - dy).toFixed(2)}Z`;
}
