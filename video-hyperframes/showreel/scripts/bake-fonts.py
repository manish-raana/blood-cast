"""Turns the two open fonts into outlines the film can draw as geometry, so type stays sharp at any zoom.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli skia-pathops uharfbuzz
    .venv/bin/python scripts/bake-fonts.py

Writes src/data/glyphs.json. Inter and JetBrains Mono are under the SIL Open Font License 1.1
(assets/fonts/OFL-*.txt), and so are the outlines in that file.
"""
import io, json, pathlib
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen

HERE = pathlib.Path(__file__).resolve().parent.parent
PKG = HERE / "node_modules/@fontsource-variable"
INTER = PKG / "inter/files/inter-latin-opsz-normal.woff2"
MONO = PKG / "jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2"
CHARS = "".join(chr(c) for c in range(33, 127)) + "…•·×—’“”©"

FACES = {
    "black": (INTER, {"opsz": 32, "wght": 900}),
    "bold": (INTER, {"opsz": 32, "wght": 780}),
    "semi": (INTER, {"opsz": 32, "wght": 600}),
    "ui": (INTER, {"opsz": 14, "wght": 440}),
    "uim": (INTER, {"opsz": 14, "wght": 540}),
    "uis": (INTER, {"opsz": 14, "wght": 640}),
    "mono": (MONO, {"wght": 480}),
    "monob": (MONO, {"wght": 720}),
}


class Path(BasePen):
    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.out = []

    def n(self, p):
        return "%g %g" % (round(p[0], 1), round(p[1], 1))

    def _moveTo(self, p):
        self.out.append("M" + self.n(p))

    def _lineTo(self, p):
        self.out.append("L" + self.n(p))

    def _qCurveToOne(self, c, p):
        self.out.append("Q" + self.n(c) + " " + self.n(p))

    def _curveToOne(self, a, b, p):
        self.out.append("C" + self.n(a) + " " + self.n(b) + " " + self.n(p))

    def _closePath(self):
        self.out.append("Z")


def bake(src, axes, kern):
    font = instantiateVariableFont(TTFont(src), axes, overlap=False)
    font.flavor = None
    cmap = font.getBestCmap()
    names = [cmap[ord(c)] for c in CHARS if ord(c) in cmap]
    removeOverlaps(font, names)
    glyphs = font.getGlyphSet()
    out = {}
    for c in CHARS + " ":
        if ord(c) not in cmap:
            print("missing", c)
            continue
        pen = Path(glyphs)
        glyphs[cmap[ord(c)]].draw(pen)
        out[c] = [round(glyphs[cmap[ord(c)]].width, 1), "".join(pen.out)]
    pairs = {}
    if kern:
        raw = io.BytesIO()
        font.save(raw)
        hbfont = hb.Font(hb.Face(raw.getvalue()))

        def adv(text):
            buf = hb.Buffer()
            buf.add_str(text)
            buf.guess_segment_properties()
            hb.shape(hbfont, buf, {"kern": True, "liga": False, "calt": False, "ccmp": False})
            return buf.glyph_positions[0].x_advance

        plain = [c for c in CHARS if ord(c) < 127] + [" "]
        solo = {c: adv(c) for c in plain}
        for a in plain:
            for b in plain:
                k = adv(a + b) - solo[a]
                if k:
                    pairs[a + b] = k
    os2 = font["OS/2"]
    return {"upm": font["head"].unitsPerEm, "cap": os2.sCapHeight, "xh": os2.sxHeight, "asc": font["hhea"].ascent, "desc": font["hhea"].descent, "g": out, "k": pairs}


data = {name: bake(src, axes, src == INTER) for name, (src, axes) in FACES.items()}
dest = HERE / "src/data/glyphs.json"
dest.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(dest, dest.stat().st_size // 1024, "KB", {k: (v["cap"], len(v["k"])) for k, v in data.items()})
