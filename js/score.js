// Music on a five-line staff, as SVG: clef, key signature, time signature, notes with stems up or down,
// beams, flags, chords, accidentals, dots, ties, rests, barlines (plain, double, final, repeats), and
// markings (articulation, fermatas, dynamics, hairpins, slurs, words, endings). For Keys, Intervals,
// Read and Symbols (2026-12-17). Notes' own cards still use the simpler staff.js; Rhythm's one-line
// staff is rhythm.js.
//
// Units: a staff space is 10 (one step, a line to the next space, is 5), as staff.js. Glyphs are Noto
// Music's (glyphs.js), placed on their baselines: a notehead's is 134 font units below its centre.
//
// scoreSvg({ clef, key, ts, events, … }):
//   clef     'treble' | 'bass'
//   key      a major key's name ('G', 'Bb', 'F#'), or '' for none
//   ts       '4/4', or none
//   events   [{ notes: ['F#4', 'A4'], n: 'q', dot, rest, beam, tie, cls, label, art, above, below },
//             { bar: '|' | '||' | 'end' | 'repL' | 'repR' }]
//            notes are written notes: a letter, an accidental to draw (# b n) or none, an octave.
//            art: 'staccato' | 'accent' | 'tenuto'. above / below: words or a glyph name (fermata …).
//   spans    [{ type: 'slur' | 'cresc' | 'decresc' | 'volta', from, to, label }] over event indexes
import * as G from './glyphs.js';
import { stepOf, CLEFS } from './notes.js';

const S = 10 / 250;
const SP = 10, STEP = 5;
const HEAD_BASE = 134 * S;
const STEM = 34;
const HEAD_W = 297 * S;      // a black or open notehead
const WHOLE_W = 414 * S;
const BEAM = 4.4, BEAM_GAP = 7.2;
const ROOM = { w: 36, h: 28, q: 22, 8: 18, 16: 16 };

// Where a key signature's sharps and flats sit on the treble staff, in steps from the bottom line;
// the bass staff's are two steps lower.
const SHARP_POS = [8, 5, 9, 6, 3, 7, 4];   // F C G D A E B
const FLAT_POS = [4, 7, 3, 6, 2, 5, 1];    // B E A D G C F
export const KEY_SIGS = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7,
  F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7,
};

// Noto Music's ♯ ♭ ♮ are text-sized: drawn at 0.7 they're staff-sized (a sharp 1.3 spaces wide). Each
// is centred on its note by its own middle: the sharp's and natural's centre, the flat's bowl.
const ACC_GLYPH = { '#': G.sharp, b: G.flat, n: G.natural };
const ACC_K = 0.7;
const ACC_MID = { '#': 178, b: 112, n: 95 };
const accW = (a) => (ACC_GLYPH[a].bounds[2] - ACC_GLYPH[a].bounds[0]) * S * ACC_K;
const accAt = (a, x, centreY) => `<path class="acc" transform="translate(${x.toFixed(2)} ${(centreY + ACC_MID[a] * S * ACC_K).toFixed(2)}) scale(${S * ACC_K})" d="${ACC_GLYPH[a].d}"/>`;
const g = (glyph, x, y, cls = '', flipY = false) =>
  `<path class="${cls}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${S} ${flipY ? -S : S})" d="${glyph.d}"/>`;

function parse(note) {
  const m = /^([A-G])(#|b|n)?(-?\d)$/.exec(note);
  return { letter: m[1], acc: m[2] || '', octave: Number(m[3]), step: stepOf(m[1] + m[3]) };
}

export function scoreSvg({ clef = 'treble', key = '', ts = '', events = [], spans = [], minWidth = 0, title = '', top = 34, bottom = 34 } = {}) {
  const bottomY = top + 4 * SP;
  const base = stepOf(CLEFS[clef].bottom);
  const posOf = (note) => parse(note).step - base;
  const yOf = (pos) => bottomY - pos * STEP;
  const out = [];
  const ink = [];   // what takes the notes' colours
  let x = 4;

  const clefGlyph = clef === 'bass' ? G.fClef : G.gClef;
  out.push(g(clefGlyph, x, bottomY, 'clef'));
  x += clefGlyph.advance * S + 4;

  // Key signature.
  const count = KEY_SIGS[key] || 0;
  if (count) {
    const list = count > 0 ? SHARP_POS.slice(0, count) : FLAT_POS.slice(0, -count);
    for (const p of list) {
      const pos = p - (clef === 'bass' ? 2 : 0);
      out.push(accAt(count > 0 ? '#' : 'b', x, yOf(pos)));
      x += count > 0 ? 9 : 7.5;
    }
    x += 7;
  }
  if (ts) {
    const [a, b] = ts.split('/');
    out.push(`<text class="ts5" x="${x + 7}" y="${yOf(4) + 0.5}" text-anchor="middle">${a}</text><text class="ts5" x="${x + 7}" y="${yOf(0) + 0.5}" text-anchor="middle">${b}</text>`);
    x += 18;
  }
  x += 6;

  // Place the events.
  const placed = events.map((e, i) => {
    if (e.bar) {
      const at = x;
      x += e.bar === 'repL' ? 16 : 10;
      return { ...e, x: at };
    }
    const heads = (e.notes || []).map((n) => ({ note: n, ...parse(n), pos: posOf(n) })).sort((p, q) => p.pos - q.pos);
    const accs = heads.filter((h) => h.acc);
    x += accs.length ? Math.max(...accs.map((h) => accW(h.acc))) + 4 + (accs.length - 1) * 9 : 0;
    const at = x;
    x += ROOM[e.n] + (e.dot ? 6 : 0);
    if (e.beam && events[i + 1]?.beam !== e.beam) x += 6;
    return { ...e, heads, x: at };
  });
  const width = Math.max(minWidth, x + 6);

  // Stem directions: a beamed group's by its average place, a note's by its farthest head from the middle line.
  const groups = {};
  placed.forEach((e) => { if (e.beam) (groups[e.beam] ||= []).push(e); });
  for (const grp of Object.values(groups)) {
    const all = grp.flatMap((e) => e.heads.map((h) => h.pos));
    const down = all.reduce((s, p) => s + p, 0) / all.length >= 4;
    grp.forEach((e) => { e.down = down; });
  }
  placed.forEach((e) => {
    if (e.bar || e.rest || e.down != null || !e.heads.length) return;
    const lo = e.heads[0].pos, hi = e.heads[e.heads.length - 1].pos;
    e.down = Math.abs(hi - 4) > Math.abs(lo - 4) ? hi >= 4 : lo >= 4;
  });

  placed.forEach((e, i) => {
    const parts = [];
    if (e.bar) { out.push(barline(e.bar, e.x, top, bottomY)); return; }
    if (e.rest) {
      const R = { w: [G.restWhole, yOf(6) + 512 * S], h: [G.restHalf, yOf(4) + 244 * S], q: [G.restQuarter, yOf(4) + 500 * S], 8: [G.rest8, yOf(4) + 500 * S], 16: [G.rest16, yOf(4) + 500 * S] }[e.n];
      parts.push(g(R[0], e.x, R[1]));
      if (e.dot) parts.push(g(G.dot, e.x + 16, yOf(5) + 278 * S));
    } else {
      const whole = e.n === 'w';
      const headW = whole ? WHOLE_W : HEAD_W;
      // Heads a step apart in a chord go either side of the stem.
      let prev = null;
      for (const h of e.heads) {
        h.shift = prev && h.pos - prev.pos === 1 && !prev.shift ? (e.down ? -headW + 0.6 : headW - 0.6) : 0;
        prev = h;
      }
      for (const h of e.heads) {
        const hx = e.x + h.shift;
        // Ledger lines.
        for (let p = -2; p >= h.pos; p -= 2) parts.push(`<line class="ledger" x1="${hx - 2}" x2="${hx + headW + 6}" y1="${yOf(p)}" y2="${yOf(p)}"/>`);
        for (let p = 10; p <= h.pos; p += 2) parts.push(`<line class="ledger" x1="${hx - 2}" x2="${hx + headW + 6}" y1="${yOf(p)}" y2="${yOf(p)}"/>`);
        const glyph = whole ? G.noteWhole : e.n === 'h' ? G.noteheadVoid : G.noteheadBlack;
        parts.push(g(glyph, hx, yOf(h.pos) + HEAD_BASE));
        if (e.dot) parts.push(g(G.dot, e.x + headW + 6, yOf(h.pos % 2 === 0 ? h.pos + 1 : h.pos) + 278 * S));
      }
      // Accidentals, left of the heads, staggered when they'd touch.
      let ax = e.x;
      e.heads.filter((h) => h.acc).reverse().forEach((h, k, arr) => {
        ax = (k && arr[k - 1].pos - h.pos < 6 ? ax : e.x) - accW(h.acc) - 2.5;
        parts.push(accAt(h.acc, ax - 50 * S * ACC_K, yOf(h.pos)));
      });
      if (!whole) {
        const lo = e.heads[0], hi = e.heads[e.heads.length - 1];
        e.stemX = e.down ? e.x + 2 + 0.55 : e.x + 2 + HEAD_W - 0.55;
        e.stemFrom = e.down ? yOf(hi.pos) : yOf(lo.pos);
        e.stemTo = e.down ? yOf(lo.pos) + STEM : yOf(hi.pos) - STEM;
        if (!e.beam) {
          parts.push(`<line class="stem" x1="${e.stemX}" x2="${e.stemX}" y1="${e.stemFrom}" y2="${e.stemTo}"/>`);
          if (e.n === '8' || e.n === '16') {
            const fl = e.n === '8' ? FLAG8 : FLAG16;
            parts.push(e.down ? g(fl, e.stemX - 0.55, e.stemTo - 1009 * S, '', true) : g(fl, e.stemX - 0.55, e.stemTo + 1009 * S));
          }
        }
      }
      // Articulation: by the head, away from the stem.
      if (e.art) {
        const end = e.down ? e.heads[e.heads.length - 1] : e.heads[0];
        const ay = e.down ? yOf(end.pos) - 10 : yOf(end.pos) + 10;
        const glyph = { staccato: G.staccato, accent: G.accent, tenuto: G.tenuto }[e.art];
        const gb = glyph.bounds;  // centre it on the head
        const cx = e.x + 2 + headW / 2 - ((gb[0] + gb[2]) / 2) * S;
        const cy = ay - ((gb[1] + gb[3]) / 2) * S;
        parts.push(g(glyph, cx, cy));
      }
    }
    if (e.label != null) parts.push(`<text class="note-label" x="${e.x + 8}" y="${bottomY + 26}" text-anchor="middle">${e.label}</text>`);
    ink.push(`<g class="note ${e.cls || ''}" data-i="${i}">${parts.join('')}</g>`);
    // Marks above and below the staff.
    for (const [where, mark] of [['above', e.above], ['below', e.below]]) {
      if (!mark) continue;
      const my = where === 'above' ? Math.min(top - 8, ...(e.heads || []).map((h) => yOf(h.pos) - 12), e.down === false ? e.stemTo - 6 : 999)
        : Math.max(bottomY + 16, ...(e.heads || []).map((h) => yOf(h.pos) + 16), e.down ? e.stemTo + 12 : 0);
      out.push(markSvg(mark, e.x + 7, my, where));
    }
  });

  // Beams.
  for (const grp of Object.values(groups)) {
    const down = grp[0].down;
    const tip = down ? Math.max(...grp.map((e) => e.stemTo)) : Math.min(...grp.map((e) => e.stemTo));
    const parts = [];
    grp.forEach((e) => parts.push(`<line class="stem" x1="${e.stemX}" x2="${e.stemX}" y1="${e.stemFrom}" y2="${tip}"/>`));
    const y1 = down ? tip - BEAM : tip;
    const y2 = down ? tip - BEAM - BEAM_GAP : tip + BEAM_GAP;
    parts.push(rect(grp[0].stemX - 0.55, grp[grp.length - 1].stemX + 0.55, y1));
    grp.forEach((e, i) => {
      if (e.n !== '16') return;
      const next16 = grp[i + 1]?.n === '16', prev16 = grp[i - 1]?.n === '16';
      if (next16) parts.push(rect(e.stemX - 0.55, grp[i + 1].stemX + 0.55, y2));
      else if (!prev16) {
        const left = i === grp.length - 1;
        parts.push(rect(left ? e.stemX - 7 : e.stemX - 0.55, left ? e.stemX + 0.55 : e.stemX + 7, y2));
      }
    });
    ink.push(`<g class="note ${grp.every((e) => e.cls === grp[0].cls) ? grp[0].cls || '' : ''}">${parts.join('')}</g>`);
  }

  // Ties: to the next event's head of the same pitch, on the side away from the stem.
  placed.forEach((e, i) => {
    if (!e.tie || e.bar) return;
    const next = placed.slice(i + 1).find((p) => !p.bar);
    if (!next) return;
    for (const h of e.heads) {
      const below = !e.down;
      const y0 = yOf(h.pos) + (below ? 6 : -6);
      const x1 = e.x + 12, x2 = next.x + 2;
      const bend = below ? 7 : -7;
      ink.push(`<path class="tie" d="M${x1} ${y0}Q${(x1 + x2) / 2} ${y0 + bend} ${x2} ${y0}Q${(x1 + x2) / 2} ${y0 + bend * 0.7} ${x1} ${y0}Z"/>`);
    }
  });

  // Spans: slurs, hairpins, endings.
  for (const sp of spans) {
    const a = placed[sp.from], b = placed[sp.to];
    if (sp.type === 'slur') {
      const ya = Math.min(...a.heads.map((h) => yOf(h.pos)), a.down ? 999 : a.stemTo) - 7;
      const yb = Math.min(...b.heads.map((h) => yOf(h.pos)), b.down ? 999 : b.stemTo) - 7;
      const peak = Math.min(ya, yb, ...placed.slice(sp.from, sp.to + 1).flatMap((e) => (e.heads || []).map((h) => yOf(h.pos) - 9))) - 6;
      const x1 = a.x + 7, x2 = b.x + 7;
      out.push(`<path class="tie" d="M${x1} ${ya}C${x1 + 8} ${peak} ${x2 - 8} ${peak} ${x2} ${yb}C${x2 - 8} ${peak + 2.2} ${x1 + 8} ${peak + 2.2} ${x1} ${ya}Z"/>`);
    } else if (sp.type === 'cresc' || sp.type === 'decresc') {
      const y = bottomY + 22, x1 = a.x, x2 = b.x + 14;
      const [open, shut] = sp.type === 'cresc' ? [x2, x1] : [x1, x2];
      out.push(`<path class="hairpin" d="M${open} ${y - 4.5}L${shut} ${y}L${open} ${y + 4.5}"/>`);
    } else if (sp.type === 'volta') {
      const x1 = a.x - 4, x2 = b.x + (b.bar ? 0 : 18), y = top - 12;
      out.push(`<path class="volta" d="M${x1} ${top - 2}V${y}H${x2}${sp.open ? '' : `V${top - 2}`}"/><text class="volta-label" x="${x1 + 3}" y="${y + 9}">${sp.label}</text>`);
    }
  }

  const height = bottomY + bottom;
  return `<svg class="staff score" viewBox="0 0 ${width} ${height}" style="--w:${width}" role="img" aria-label="${title}">${title ? `<title>${title}</title>` : ''}`
    + `${[0, 1, 2, 3, 4].map((i) => `<line class="staff-line" x1="2" x2="${width - 2}" y1="${top + i * SP}" y2="${top + i * SP}"/>`).join('')}`
    + `${out.join('')}${ink.join('')}</svg>`;
}

const rect = (x1, x2, y) => `<rect class="beam" x="${x1.toFixed(2)}" y="${y.toFixed(2)}" width="${(x2 - x1).toFixed(2)}" height="${BEAM}"/>`;

const FLAG8 = G.flag8, FLAG16 = G.flag16;

function barline(type, x, top, bottomY) {
  const thin = (bx) => `<line class="barline" x1="${bx}" x2="${bx}" y1="${top}" y2="${bottomY}"/>`;
  const thick = (bx) => `<rect class="beam" x="${bx}" y="${top}" width="3.2" height="${bottomY - top}"/>`;
  const dots = (bx) => `<circle class="rdot" cx="${bx}" cy="${top + 15}" r="1.7"/><circle class="rdot" cx="${bx}" cy="${top + 25}" r="1.7"/>`;
  switch (type) {
    case '||': return thin(x) + thin(x + 3.5);
    case 'end': return thin(x) + thick(x + 3);
    case 'repL': return thick(x) + thin(x + 5.5) + dots(x + 9.5);
    case 'repR': return dots(x - 4) + thin(x) + thick(x + 2.5);
    default: return thin(x);
  }
}

// A mark above or below the staff: a dynamic (pp … ff, in Noto Music's letters), a glyph (fermata,
// segno, coda), or words (italic for directions like rit., upright bold for tempo words: `!Allegro`).
const DYN = { p: G.dynP, m: G.dynM, f: G.dynF };
function markSvg(mark, x, y, where) {
  if (/^[pmf]+$/.test(mark)) {
    // Noto Music's dynamic letters are text-sized too: at 0.65 an f is 1.5 spaces tall, as engraved.
    const k = S * 0.65;
    const glyphs = [...mark].map((c) => DYN[c]);
    const w = glyphs.reduce((sum, gl) => sum + gl.advance * k, 0);
    let gx = x - w / 2;
    return glyphs.map((gl) => {
      const p = `<path class="dyn" transform="translate(${gx.toFixed(2)} ${(y + 10).toFixed(2)}) scale(${k})" d="${gl.d}"/>`;  // the letters sit 5 to 20 above their baseline
      gx += gl.advance * k;
      return p;
    }).join('');
  }
  if (mark === 'fermata') return g(G.fermata, x - ((G.fermata.bounds[0] + G.fermata.bounds[2]) / 2) * S, y + 2 - G.fermata.bounds[3] * S);
  if (mark === 'segno' || mark === 'coda') {
    const gl = G[mark];
    return g(gl, x - (gl.bounds[2] * S) / 2, y - ((gl.bounds[1] + gl.bounds[3]) / 2) * S - 2);
  }
  const bold = mark.startsWith('!');
  const text = bold ? mark.slice(1) : mark;
  return `<text class="${bold ? 'tempo' : 'direction'}" x="${x - (bold ? 7 : 0)}" y="${y}" text-anchor="${bold ? 'start' : 'middle'}">${text}</text>`;
}
