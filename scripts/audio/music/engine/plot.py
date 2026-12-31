"""Piano-roll and spectrogram pictures for proof-reading a composition."""
import struct
import zlib
import numpy as np
from . import fx

COLS = np.array([(230, 60, 60), (60, 140, 240), (40, 180, 100), (240, 160, 20), (160, 80, 220), (20, 180, 190), (220, 80, 160), (120, 120, 120), (150, 110, 60), (90, 90, 200), (200, 200, 60), (60, 60, 60)])


def png(path, img):
    h, w, _ = img.shape
    raw = b''.join(b'\0' + img[y].tobytes() for y in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))


def roll(song, path, bar0=0, bars=None, only=None, px=5, row=7):
    """One line of music per 8 bars; chord tones shaded, a colour per part."""
    bars = bars or song.bars
    bs = song.bar_steps
    parts = [p for p in song.parts if not hasattr(p, 'hits') and p.notes and (not only or p.name in only)]
    lo = min(x.pitch for p in parts for x in p.notes) - 2
    hi = max(x.pitch for p in parts for x in p.notes) + 2
    per = 8
    rows = int(np.ceil(bars / per))
    H = (hi - lo + 1) * row
    img = np.full((rows * (H + 10), per * bs * px + 1, 3), 255, np.uint8)
    for r in range(rows):
        y0 = r * (H + 10)
        for st in range(per * bs):
            b = bar0 + r * per + st // bs
            if b >= bar0 + bars:
                break
            c = song.chord_at((bar0 + r * per) * bs + st)
            for p in range(lo, hi + 1):
                if p % 12 in c.pcs:
                    y = y0 + (hi - p) * row
                    img[y:y + row, st * px:(st + 1) * px] = (224, 232, 224) if p % 12 != c.root else (200, 214, 236)
            if st % bs == 0:
                img[y0:y0 + H, st * px] = 60
            elif st % 4 == 0:
                img[y0:y0 + H, st * px] = 190
        for k, p in enumerate(parts):
            for x in p.notes:
                t = x.t - (bar0 + r * per) * bs
                if 0 <= t < per * bs and x.t < (bar0 + bars) * bs:
                    y = y0 + (hi - x.pitch) * row
                    a, b = int(t * px) + 1, max(int(t * px) + 3, int((t + x.dur * 0.9) * px))
                    img[y + 1:y + row - 1, a:b] = COLS[k % len(COLS)]
        img[y0 + H:y0 + H + 10] = 30
    png(path, img)
    names = 'red blue green orange violet teal pink grey brown indigo yellow black'.split()
    return ', '.join(f'{p.name}={names[i % len(names)]}' for i, p in enumerate(parts)) + f'; pitches {hi} (top) to {lo}'
