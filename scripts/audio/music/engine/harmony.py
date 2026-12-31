"""Chord symbols, chord-tone lookup and voice-led voicings."""
import re
from functools import lru_cache
from itertools import product

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

# Semitones above the root, in order of the chord degrees.
QUALITIES = {
    '': (0, 4, 7), '6': (0, 4, 7, 9), '69': (0, 4, 7, 9, 14), 'add9': (0, 4, 7, 14),
    'maj7': (0, 4, 7, 11), 'maj9': (0, 4, 7, 11, 14), 'maj7#11': (0, 4, 7, 11, 18), 'maj13': (0, 4, 7, 11, 14, 21),
    '7': (0, 4, 7, 10), '9': (0, 4, 7, 10, 14), '13': (0, 4, 7, 10, 14, 21), '7b9': (0, 4, 7, 10, 13), '7#9': (0, 4, 7, 10, 15),
    '7#5': (0, 4, 8, 10), '9#5': (0, 4, 8, 10, 14), '7b13': (0, 4, 7, 10, 20), '7#5#9': (0, 4, 8, 10, 15), '7b5': (0, 4, 6, 10),
    '9#11': (0, 4, 7, 10, 14, 18), '7#11': (0, 4, 7, 10, 18), '13b9': (0, 4, 7, 10, 13, 21),
    '7sus4': (0, 5, 7, 10), '9sus4': (0, 5, 7, 10, 14), '13sus4': (0, 5, 7, 10, 14, 21), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7),
    'm': (0, 3, 7), 'm6': (0, 3, 7, 9), 'm69': (0, 3, 7, 9, 14), 'm7': (0, 3, 7, 10), 'm9': (0, 3, 7, 10, 14), 'm11': (0, 3, 7, 10, 14, 17),
    'madd9': (0, 3, 7, 14), 'mM7': (0, 3, 7, 11), 'mM9': (0, 3, 7, 11, 14), 'mb6': (0, 3, 7, 8),
    'm7b5': (0, 3, 6, 10), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'aug': (0, 4, 8), 'maj7#5': (0, 4, 8, 11), '5': (0, 7),
}


class Chord:
    __slots__ = ('name', 'root', 'bass', 'tones', 'pcs', 'quality')

    def __init__(self, name):
        m = re.fullmatch(r'([A-G])([b#]?)([^/]*)(?:/([A-G])([b#]?))?', name)
        if not m:
            raise ValueError(f'bad chord {name!r}')
        self.name = name
        acc = {'b': -1, '#': 1, '': 0}
        self.root = (PC[m[1]] + acc[m[2]]) % 12
        self.quality = m[3]
        if self.quality not in QUALITIES:
            raise ValueError(f'unknown quality in {name!r}')
        self.tones = QUALITIES[self.quality]
        self.bass = (PC[m[4]] + acc[m[5]]) % 12 if m[4] else self.root
        self.pcs = {(self.root + t) % 12 for t in self.tones} | {self.bass}

    def degree(self, n):
        """Semitones above the root for scale degree n (1 = root, 8 = octave, 10 = tenth)."""
        octave, d = divmod(n - 1, 7)
        ts = {t % 12 for t in self.tones}
        minor = 3 in ts and 4 not in ts
        third = 3 if minor else (4 if 4 in ts else 5 if 5 in ts else 4)
        fifth = 7 if 7 in ts else (6 if 6 in ts else 8 if 8 in ts else 7)
        seventh = 11 if 11 in ts else (9 if self.quality == 'dim7' else 10)
        second = 1 if 1 in ts else 2
        sixth = 8 if (8 in ts and fifth != 8) else 9
        return 12 * octave + (0, second, third, 5, fifth, sixth, seventh)[d]


@lru_cache(None)
def chord(name):
    return Chord(name)


def select_tones(c, n, rootless):
    """Pick the n most characteristic pitch classes: guide tones first, then colour, fifth and root last."""
    order = []
    ts = list(c.tones)
    third = [t for t in ts if t in (2, 3, 4, 5)][:1]
    seventh = [t for t in ts if t in (9, 10, 11) and len(ts) > 3]
    altered = [t for t in ts if t in (6, 8) or t > 12]
    rest = [t for t in ts if t == 7]
    order = third + seventh + altered[::-1] + rest
    if rootless and len(ts) >= 4:
        order = order + [0]
    else:
        order = order[:1] + [0] + order[1:]
    out = []
    for t in order:
        pc = (c.root + t) % 12
        if pc not in out:
            out.append(pc)
    return out[:n]


def voice(c, n, lo, hi, prev=None, rootless=True, spread=False):
    """Close (or drop-2 when spread) voicing inside [lo, hi] that moves least from prev."""
    pcs = select_tones(c, n, rootless)
    best = None
    k = len(pcs)
    ordered = sorted(pcs)
    for base in range(lo - 12, hi + 1):
        for rot in range(k):
            notes, last = [], base - 1
            for i in range(k):
                pc = ordered[(rot + i) % k]
                p = last + 1 + (pc - last - 1) % 12
                notes.append(p)
                last = p
            if notes[0] != base:
                continue
            if spread and k >= 3:
                notes = sorted(notes[:-2] + [notes[-2] - 12] + notes[-1:])
            if notes[0] < lo or notes[-1] > hi:
                continue
            cost = 0.25 * abs(sum(notes) / k - (lo + hi) / 2)
            if prev:
                a, b = sorted(prev), sorted(notes)
                if len(a) == len(b):
                    cost += sum(abs(x - y) for x, y in zip(a, b)) / k
                    cost += 0.5 * abs(a[-1] - b[-1])
            if k > 1 and notes[-1] - notes[-2] == 1:
                cost += 3
            if best is None or cost < best[0]:
                best = (cost, notes)
    if best is None:
        raise ValueError(f'no voicing for {c.name} in {lo}-{hi}')
    return best[1]
