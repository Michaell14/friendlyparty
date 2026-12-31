"""Splits the two house fonts, so that a phone first downloads only the letters it is sure to need.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli && .venv/bin/python scripts/fonts.py

Writes src/styles/fonts/<face>-core.woff2 (English letters, digits, the usual punctuation) and <face>-more.woff2 (accents,
currency signs and so on, fetched only when somebody is called Zoë). The ranges must match src/styles/fonts.css.
Both fonts are under the SIL Open Font License, which allows this.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FACES = {
    'bagel': 'node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2',
    'gabarito': 'node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2',
}
CORE = {*range(0x20, 0x7f), 0xa0, 0xb7, 0xd7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026}

def cut(src: Path, out: Path, codes: set[int]):
    o = subset.Options()
    o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl', 'calt', 'tnum']; o.hinting = False; o.notdef_outline = True
    font = subset.load_font(str(src), o)
    s = subset.Subsetter(o); s.populate(unicodes=codes); s.subset(font)
    subset.save_font(font, str(out), o)
    print(f'{out.relative_to(ROOT)}  {len(codes)} characters, {out.stat().st_size / 1024:.1f} KB')

for name, file in FACES.items():
    src = ROOT / file
    have = set(TTFont(src).getBestCmap())
    out = ROOT / 'src/styles/fonts'; out.mkdir(parents=True, exist_ok=True)
    cut(src, out / f'{name}-core.woff2', have & CORE)
    cut(src, out / f'{name}-more.woff2', have - CORE)
