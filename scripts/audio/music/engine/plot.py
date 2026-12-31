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


def spectrogram(x, song, path, width=1200, height=230, level=50):
    """Log-frequency picture (30 Hz bottom to 16 kHz top, line every four bars) with the peak level underneath."""
    w = 8192
    m = x.mean(0)
    n = len(m)
    c = (np.arange(width) + 0.5) / width * n
    idx = (c[:, None] + np.arange(-w // 2, w // 2)).astype(int) % n
    S = np.abs(np.fft.rfft(m[idx] * np.hanning(w), axis=1))
    f = np.fft.rfftfreq(w, 1 / fx.SR)
    edges = 30 * (16000 / 30) ** (np.arange(height + 1) / height)
    img = np.zeros((height, width))
    for k in range(height):
        a, b = np.searchsorted(f, edges[k]), np.searchsorted(f, edges[k + 1])
        img[height - 1 - k] = 20 * np.log10(S[:, a:max(b, a + 1)].max(1) + 1e-6)
        img[height - 1 - k] += 3.0 * np.log2(edges[k] / 1000)  # flatten the natural slope so the treble is visible
    v = np.clip((img - img.max() + 66) / 66, 0, 1)
    rgb = np.stack([np.clip(v * 2.2 - 0.5, 0, 1), np.clip(v * 2 - 0.95, 0, 1), np.clip(np.sin(v * np.pi) * 0.75 + (v > 0.92) * 0.5, 0, 1)], -1)
    low = np.zeros((level, width, 3))
    pk = np.abs(x).max(0)
    for i in range(width):
        p = pk[int(i / width * n):int((i + 1) / width * n)]
        a, r = p.max(), np.sqrt((p ** 2).mean())
        low[level - int(min(a, 1) * level):, i] = (0.25, 0.45, 0.55)
        low[level - int(min(r, 1) * level):, i] = (0.6, 0.9, 1.0)
    out = np.concatenate([rgb, low])
    for b in range(0, song.bars, 4):
        out[:, int(b / song.bars * width)] = 1.0
    png(path, (out * 255).astype(np.uint8))
