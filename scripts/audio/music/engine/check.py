"""Sanity checks for people (and build machines) who cannot listen: harmony, levels, spectrum, timing."""
import numpy as np
from scipy import fft as sfft
from . import fx, synth
from .harmony import NAMES

SR = fx.SR
BANDS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]


def harmony(song):
    """Strong-beat melody notes a semitone off the chord, and sustained semitone clashes between parts."""
    out = []
    melodic = [p for p in song.parts if not hasattr(p, 'hits') and not p.cfg.get('nocheck')]
    for p in melodic:
        starts = {}
        for x in p.notes:
            starts.setdefault(round(x.t, 2), []).append(x.pitch)
        for x in p.notes:
            half = x.t % 8 < 0.01
            if x.t % 4 > 0.01 or x.dur < 2 or (p.name.startswith('bass') and not half):
                continue
            # Passing and neighbour notes on the weaker beats are fine when they move on by step.
            if not half and x.dur <= 4 and any(0 < abs(q - x.pitch) <= 2 for q in starts.get(round(x.t + x.dur, 2), [])):
                continue
            c = song.chord_at(x.t)
            pc = x.pitch % 12
            if pc not in c.pcs and ({(pc + 1) % 12, (pc - 1) % 12} & c.pcs):
                near = [NAMES[q] for q in ((pc + 1) % 12, (pc - 1) % 12) if q in c.pcs]
                out.append(f'bar {int(x.t // song.bar_steps)} beat {x.t % song.bar_steps / 4 + 1:g}: {p.name} {NAMES[pc]}{x.pitch // 12 - 1} ({x.dur:g}) against {c.name} [{"/".join(near)}]')
    notes = sorted(((x.t, x.t + x.dur * 0.9, x.pitch, p.name) for p in melodic for x in p.notes), key=lambda a: a[0])
    seen = set()
    for i, (a0, a1, p, n) in enumerate(notes):
        for b0, b1, q, m in notes[i + 1:]:
            if b0 >= a1:
                break
            if m == n and abs(p - q) < 3:
                continue
            d = abs(p - q)
            if d % 12 in (1, 11) and d < 14 and min(a1, b1) - max(a0, b0) >= 2.5:
                c = song.chord_at(max(a0, b0))
                if p % 12 in c.pcs and q % 12 in c.pcs:
                    continue
                k = (int(max(a0, b0) // song.bar_steps), n, m)
                if k not in seen:
                    seen.add(k)
                    out.append(f'bar {k[0]}: {n} {NAMES[p % 12]}{p // 12 - 1} rubs {m} {NAMES[q % 12]}{q // 12 - 1} over {c.name}')
    return out


def bass_range(song):
    out = []
    for p in song.parts:
        if hasattr(p, 'hits') or not p.name.startswith('bass'):
            continue
        ps = [x.pitch for x in p.notes]
        out.append(f'{p.name}: {min(ps)}..{max(ps)}')
        roots = sum(1 for x in p.notes if x.t % song.bar_steps == 0 and x.pitch % 12 == song.chord_at(x.t).bass)
        firsts = sum(1 for x in p.notes if x.t % song.bar_steps == 0)
        out.append(f'{roots}/{firsts} downbeats on the chord bass')
    return '; '.join(out)


def bands(x):
    """Octave-band levels in dB relative to the total."""
    X = np.abs(sfft.rfft(x.mean(0))) ** 2
    f = np.fft.rfftfreq(x.shape[1], 1 / SR)
    tot = X.sum()
    return [round(float(10 * np.log10(X[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum() / tot + 1e-9)), 1) for c in BANDS]


def audibility(stems, song=None):
    """
    How far each stem stands out while it plays: its level against everything else, weighted towards the bands where it is strongest.
    Leads want about -3 dB or better, accompaniment -14 to -6.
    """
    edges = 60 * 2 ** (np.arange(0, 25) / 3)
    w = 8192
    idx = np.searchsorted(edges, np.fft.rfftfreq(w, 1 / SR))
    P = {}
    for k, y in stems.items():
        m = fx._kweight(y).mean(0)
        fr = m[:len(m) // w * w].reshape(-1, w) * np.hanning(w)
        S = np.abs(sfft.rfft(fr.astype(np.float32), axis=1)) ** 2
        P[k] = np.stack([np.bincount(idx, row, minlength=len(edges) + 1) for row in S])
    tot = sum(P.values())
    out = {}
    for k, p in P.items():
        e = p.sum(1)
        on = e > np.partition(e, -3)[-3] * 0.03
        r = 10 * np.log10((p[on] + 1e-9) / (tot[on] - p[on] + 1e-9))
        ww = p[on] / p[on].sum(1, keepdims=True)
        out[k] = round(float((ww * np.clip(r, -30, 20)).sum(1).mean()), 1)
    return out


def gaps(x, limit=-45.0):
    """Longest stretch below the limit (seconds), measured in 50 ms windows."""
    w = int(0.05 * SR)
    m = x.shape[1] // w
    e = 20 * np.log10(np.sqrt((x[:, :m * w] ** 2).mean(0).reshape(m, w).mean(1)) + 1e-9)
    run = best = 0
    for v in e:
        run = run + 1 if v < limit else 0
        best = max(best, run)
    return best * 0.05


def kick_grid(y, song, search=0.012):
    """
    Beat check on the decoded file: a matched filter with the song's own bass drum around every beat.
    Returns the median offset, the 90th percentile of its size and the drift over the loop, in milliseconds.
    """
    kick = synth.d_kick(np.random.default_rng(1), **song.kick, click=0)[:int(0.06 * SR)]
    band = [('hp', 120), ('lp', 700)]
    edge = SR // 10
    ref = fx.eq(np.stack([np.pad(kick, (edge, edge))] * 2), band)[0]
    sig = fx.eq(y, band).mean(0)
    r = int(search * SR)
    off = []
    for i in range(song.beats):
        c = int(round(i * 60 / song.bpm * SR)) - edge
        cc = np.correlate(sig[np.arange(c - r, c + len(ref) + r) % len(sig)], ref, 'valid')
        off.append((int(cc.argmax()) - r) / SR * 1000)
    off = np.array(off)
    return float(np.median(off)), float(np.percentile(np.abs(off), 90)), float(np.polyfit(np.arange(len(off)), off, 1)[0] * len(off))


def seam(x):
    """Jump at the loop point relative to typical sample-to-sample movement (about 1 or below is inaudible)."""
    d = np.abs(np.diff(x, axis=1))
    j = np.abs(x[:, 0] - x[:, -1])
    return round(float((j / (np.percentile(d, 99) + 1e-9)).max()), 2)


def by_section(x, song, bars=4):
    """Loudness of every few bars: shows whether the arrangement breathes and nothing drops out."""
    y = fx._kweight(x)
    n = int(round(bars * song.bar_steps * 15 / song.bpm * SR))
    return [round(float(-0.691 + 10 * np.log10((y[:, i:i + n] ** 2).sum(0).mean())), 1) for i in range(0, x.shape[1] - n // 2, n)]
