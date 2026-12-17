"""Music symbols from Noto Music (SIL OFL 1.1) as SVG path data: writes js/glyphs.js.

    ~/miniconda3/envs/aligner/bin/python tools/extract_glyphs.py [font.ttf]

Why: the clefs, notes and rests are drawn as SVG paths, not text, so they look and sit the same on
every device whatever fonts it has (2026-12-17). Paths are in font units (1000 per em; a staff space
is 250) with y flipped to point down, so a path's origin is the glyph's baseline. For the clefs the
baseline is the staff's bottom line; for a notehead or a whole note, the bottom of the head (its
centre is 134 up); for a note with a stem, the same, the stem going up to 1009.
"""
import json, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

GLYPHS = {
    'gClef': 0x1D11E, 'fClef': 0x1D122,
    'noteWhole': 0x1D15D, 'noteHalf': 0x1D15E, 'noteQuarter': 0x1D15F, 'note8': 0x1D160, 'note16': 0x1D161,
    'noteheadBlack': 0x1D158,
    'restWhole': 0x1D13B, 'restHalf': 0x1D13C, 'restQuarter': 0x1D13D, 'rest8': 0x1D13E, 'rest16': 0x1D13F,
    'dot': 0x1D16D,
    # Keys, Read and Symbols (2026-12-17)
    'noteheadVoid': 0x1D157,
    'sharp': 0x266F, 'flat': 0x266D, 'natural': 0x266E,
    'fermata': 0x1D110, 'segno': 0x1D10B, 'coda': 0x1D10C, 'repeatLeft': 0x1D106, 'repeatRight': 0x1D107,
    'dynP': 0x1D18F, 'dynM': 0x1D190, 'dynF': 0x1D191, 'cresc': 0x1D192, 'decresc': 0x1D193,
    'accent': 0x1D17B, 'staccato': 0x1D17C, 'tenuto': 0x1D17D,
    # Flags on their own (their top-left corner, 0..26 wide, is the stem's left edge at its tip).
    'flag8': 0x1D16E, 'flag16': 0x1D16F,
}

font_path = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/truetype/noto/NotoMusic-Regular.ttf'
font = TTFont(font_path)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
lines = [
    '// Music symbols from Noto Music (SIL Open Font License 1.1, see docs/licensing.md), made by',
    '// tools/extract_glyphs.py: do not edit by hand. Font units (1000 per em; a staff space is 250), y down,',
    '// origin on the glyph\'s baseline (see the tool). Paths, not text, so they look the same on every device.',
]
for name, cp in GLYPHS.items():
    g = gs[cmap[cp]]
    pen = SVGPathPen(gs)
    g.draw(TransformPen(pen, (1, 0, 0, -1, 0, 0)))
    b = BoundsPen(gs); g.draw(b)
    x0, y0, x1, y1 = b.bounds
    d = re.sub(r'-?\d+\.\d+', lambda m: str(round(float(m.group()))), pen.getCommands())
    lines.append(f'export const {name} = ' + json.dumps({'d': d, 'advance': g.width, 'bounds': [x0, -y1, x1, -y0]}) + ';')
open('js/glyphs.js', 'w').write('\n'.join(lines) + '\n')
print(f'wrote js/glyphs.js: {len(GLYPHS)} glyphs', file=sys.stderr)
