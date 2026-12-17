"""Clef outlines from Noto Music (SIL OFL 1.1) as SVG path data, for js/glyphs.js.

    ~/miniconda3/envs/aligner/bin/python tools/extract_glyphs.py [font.ttf]

Why: the clefs are drawn as SVG paths, not text, so they look and sit the same on every device
whatever fonts it has (2026-12-17). Paths are in font units with y flipped to point down, so a
path's origin is the glyph's baseline; the bounds printed help place it on the staff.
"""
import json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

font_path = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/truetype/noto/NotoMusic-Regular.ttf'
font = TTFont(font_path)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
out = {'unitsPerEm': font['head'].unitsPerEm}
for name, cp in {'gClef': 0x1D11E, 'fClef': 0x1D122}.items():
    g = gs[cmap[cp]]
    pen = SVGPathPen(gs)
    g.draw(TransformPen(pen, (1, 0, 0, -1, 0, 0)))
    b = BoundsPen(gs); g.draw(b)
    x0, y0, x1, y1 = b.bounds
    out[name] = {'d': pen.getCommands(), 'advance': g.width, 'bounds': [x0, -y1, x1, -y0]}
    print(name, 'advance', g.width, 'bounds (y down)', out[name]['bounds'], file=sys.stderr)
print(json.dumps(out))
