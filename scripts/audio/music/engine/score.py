"""
The score: songs, parts and the compact text notation the compositions are written in.

Time is counted in sixteenth-note steps. Tokens are "<pitch>.<steps><marks>", separated by spaces:

  E5.4      quarter note E5            [C4 E4 G4].8   chord
  Bb4.2'    staccato eighth            r.4            rest
  F5.4/3    fraction (eighth triplet)  |              bar line, checked: a wrong bar length is an error
  {...}     not swung                  the step count sticks until it changes

  marks: ' staccato   ~ legato   ! accent   , soft   ^ scooped in from below   \\ falls off   v vibrato
         g grace note a semitone below   G grace a tone below   % tremolo / roll   / slides up into the next note

Bass lines use chord degrees instead of pitches, so one line follows the harmony:
  1.3 5.1 8.2 _5.2 <.2   (_ octave down, b/# alter, < semitone below the next root, > semitone above it, N next root)

Drum grids are strings per lane, one character per step:
  X accent  x normal  o medium  g ghost  f flam  d drag  r roll  . rest
"""
import re
from fractions import Fraction
from .harmony import PC, chord, voice

_TOK = re.compile(r"^(r|\[[^\]]+\]|[_^]*[b#]*\d+|<|>|N|[A-G][b#]*-?\d)(?:\.(\d+(?:/\d+)?))?([^\s\d]*)$")
MARKS = "'~!,^\\vgG%/"


def pitch(s):
    m = re.fullmatch(r'([A-G])([b#]*)(-?\d)', s)
    if not m:
        raise ValueError(f'bad pitch {s!r}')
    return PC[m[1]] + m[2].count('#') - m[2].count('b') + 12 * (int(m[3]) + 1)


class Note:
    __slots__ = ('t', 'dur', 'pitch', 'vel', 'marks', 'straight', 'gate')

    def __init__(self, t, dur, p, vel=0.8, marks='', straight=False, gate=None):
        self.t, self.dur, self.pitch, self.vel, self.marks, self.straight, self.gate = float(t), float(dur), p, vel, marks, straight, gate


class Hit:
    __slots__ = ('t', 'lane', 'vel', 'kind', 'straight')

    def __init__(self, t, lane, vel, kind='', straight=False):
        self.t, self.lane, self.vel, self.kind, self.straight = float(t), lane, vel, kind, straight


class Song:
    def __init__(self, name, bpm, bars, meter=4, swing8=0.5, swing16=0.5, seed=1):
        self.name, self.bpm, self.bars, self.meter = name, bpm, bars, meter
        self.bar_steps = meter * 4
        self.steps = bars * self.bar_steps
        self.beats = bars * meter
        self.swing8, self.swing16 = swing8, swing16
        self.seconds = self.beats * 60.0 / bpm
        self.seed = seed
        self.harmony = []  # (step, Chord), ascending
        self.parts = []
        self.master = {}
        self.loudness = -16.0
        self.kbps = 96
        self.kick = None

    # -- harmony -----------------------------------------------------------
    def chords(self, bar, text):
        """'Fm7 | Bb9 Eb:1' - bars separated by |, chords share the bar equally unless given ':beats'."""
        for i, cell in enumerate(b for b in text.replace('\n', ' ').split('|')):
            toks = cell.split()
            if not toks:
                raise ValueError(f'{self.name}: empty chord bar {bar + i}')
            fixed = [float(t.split(':')[1]) if ':' in t else None for t in toks]
            left = self.meter - sum(f for f in fixed if f)
            free = sum(f is None for f in fixed)
            pos = 0.0
            for t, f in zip(toks, fixed):
                self._set_chord((bar + i) * self.bar_steps + pos * 4, chord(t.split(':')[0]))
                pos += f if f is not None else left / free
            if abs(pos - self.meter) > 1e-6:
                raise ValueError(f'{self.name}: chord bar {bar + i} has {pos} beats')
        return self

    def _set_chord(self, step, c):
        self.harmony = sorted([h for h in self.harmony if h[0] != step] + [(step, c)], key=lambda h: h[0])

    def chord_at(self, step):
        step = step % self.steps
        cur = self.harmony[-1][1]
        for s, c in self.harmony:
            if s <= step + 1e-6:
                cur = c
            else:
                break
        return cur

    def next_chord(self, step):
        step = step % self.steps
        for s, c in self.harmony:
            if s > step + 1e-6:
                return c
        return self.harmony[0][1]

    # -- timing ------------------------------------------------------------
    def warp(self, step):
        """Swing: move off-beats later. Eighth and sixteenth swing are independent."""
        if self.swing8 != 0.5:
            base, p = divmod(step, 4)
            r = self.swing8
            step = base * 4 + (p * 2 * r if p < 2 else 4 * r + (p - 2) * 2 * (1 - r))
        if self.swing16 != 0.5:
            base, p = divmod(step, 2)
            r = self.swing16
            step = base * 2 + (p * 2 * r if p < 1 else 2 * r + (p - 1) * 2 * (1 - r))
        return step

    def sec(self, step, straight=False):
        return (step if straight else self.warp(step)) * 15.0 / self.bpm

    # -- parts -------------------------------------------------------------
    def part(self, name, **cfg):
        p = Part(self, name, cfg)
        self.parts.append(p)
        return p

    def drums(self, name='kit', **cfg):
        p = Drums(self, name, cfg)
        self.parts.append(p)
        return p


class Part:
    def __init__(self, song, name, cfg):
        self.song, self.name, self.cfg = song, name, cfg
        self.notes = []
        self.dynamics = []  # (step0, step1, gain0, gain1)
        self._prev = None

    # -- melodies ----------------------------------------------------------
    def play(self, bar, text, vel=0.8, transpose=0, times=1, gate=None, at=0):
        """Write notes starting at a bar (plus 'at' steps). Returns the bar where it ends."""
        start = pos = Fraction(bar * self.song.bar_steps) + Fraction(at)
        for _ in range(times):
            pos = self._write(pos, start, text, vel, transpose, gate)
        return float((pos - start) / self.song.bar_steps + bar)

    def _write(self, pos, start, text, vel, transpose, gate):
        dur, straight = Fraction(4), False
        text = text.replace('{', ' { ').replace('}', ' } ').replace('|', ' | ')
        text = re.sub(r'\[([^\]]+)\]', lambda m: '[' + '_'.join(m[1].split()) + ']', text)
        bs = self.song.bar_steps
        for tok in text.split():
            if tok == '|':
                if pos % bs:
                    raise ValueError(f'{self.song.name}/{self.name}: bar line at bar {pos // bs}, {float(pos % bs)} steps in: ...{text[:60]}')
                continue
            if tok in '{}':
                straight = tok == '{'
                continue
            m = _TOK.match(tok)
            if not m or any(ch not in MARKS for ch in m[3]):
                raise ValueError(f'{self.song.name}/{self.name}: bad token {tok!r}')
            if m[2]:
                dur = Fraction(m[2])
            if m[1] != 'r':
                v = vel * (1.2 if '!' in m[3] else 1) * (0.7 if ',' in m[3] else 1)
                for p in self._pitches(m[1], float(pos)):
                    self.notes.append(Note(pos, dur, p + transpose, min(v, 1.0), m[3], straight, gate))
            pos += dur
        return pos

    def _pitches(self, s, pos):
        if s[0] == '[':
            return [pitch(x) for x in s[1:-1].split('_')]
        if s[0] in 'ABCDEFG':
            return [pitch(s)]
        lo = self.cfg.get('lo', 31)
        place = lambda pc: lo + (pc - lo) % 12
        if s in '<>N':
            root = place(self.song.next_chord(pos).bass)
            return [root + {'<': -1, '>': 1, 'N': 0}[s]]
        m = re.fullmatch(r'([_^]*)([b#]*)(\d+)', s)
        c = self.song.chord_at(pos)
        base = place(c.bass) if m[3] == '1' and not m[2] else place(c.root)
        # With a slash bass the octave must follow the bass note as well, or the line leaps.
        if m[3] == '8' and c.bass != c.root:
            base = place(c.bass)
        p = base + c.degree(int(m[3])) + m[2].count('#') - m[2].count('b') + 12 * (m[1].count('^') - m[1].count('_'))
        return [p + 12 if p < 27 else p]  # below low E flat small speakers only rattle

    # -- accompaniment -----------------------------------------------------
    def comp(self, bar, bars, pattern, n=4, lo=53, hi=74, rootless=True, spread=False, vel=0.75, strum=0, gate=None, top=None):
        """Voice-led chords in a rhythm. x/X/o/g hits, '-' holds, 'a'/'A' anticipate the next chord, 'd'/'u' down and up strums."""
        pat = pattern.replace(' ', '').replace('|', '')
        bs = self.song.bar_steps
        if len(pat) % bs:
            raise ValueError(f'{self.song.name}/{self.name}: comp pattern length {len(pat)}')
        levels = {'x': 1, 'X': 1.22, 'o': 0.78, 'g': 0.45, 'a': 1, 'A': 1.22, 'd': 1, 'D': 1.22, 'u': 0.8}
        i, total = 0, bars * bs
        while i < total:
            ch = pat[i % len(pat)]
            if ch in levels:
                j = i + 1
                while j < total and pat[j % len(pat)] == '-':
                    j += 1
                step = bar * bs + i
                c = self.song.next_chord(step) if ch in 'aA' else self.song.chord_at(step)
                notes = voice(c, n, lo, hi, self._prev, rootless, spread)
                self._prev = notes
                seq = notes if ch != 'u' else notes[::-1]
                for k, p in enumerate(seq):
                    self.notes.append(Note(step + k * strum, j - i - k * strum, p, min(1, vel * levels[ch]), '', False, gate))
                i = j
            else:
                i += 1

    def pad(self, bar, bars, n=4, lo=53, hi=74, vel=0.6, rootless=False, spread=False, gate=1.02):
        """One held voicing per chord change."""
        bs = self.song.bar_steps
        a, b = bar * bs, (bar + bars) * bs
        marks = sorted({a, *[s for s, _ in self.song.harmony if a < s < b]}) + [b]
        for s, e in zip(marks, marks[1:]):
            notes = voice(self.song.chord_at(s), n, lo, hi, self._prev, rootless, spread)
            self._prev = notes
            for p in notes:
                self.notes.append(Note(s, e - s, p, vel, '~', False, gate))

    def arp(self, bar, bars, order, step=1, n=4, lo=60, hi=84, vel=0.7, accents=None, gate=0.9, rootless=False):
        """Broken chords: order is a list of voicing indices (n = first note an octave up, None = rest)."""
        bs = self.song.bar_steps
        for i in range(int(bars * bs / step)):
            s = bar * bs + i * step
            k = order[i % len(order)]
            if k is None:
                continue
            c = self.song.chord_at(s)
            key = (id(c), s // bs)
            if getattr(self, '_arpkey', None) != key:
                self._prev = voice(c, n, lo, hi, self._prev, rootless)
                self._arpkey = key
            v = self._prev
            p = v[k % len(v)] + 12 * (k // len(v))
            a = accents[i % len(accents)] if accents else 1
            self.notes.append(Note(s, step, p, min(1, vel * a), '', False, gate))

    def double(self, other, interval=0, bars=None, vel=1.0, diatonic=None):
        """Copy another part's notes, transposed by a fixed interval."""
        bs = self.song.bar_steps
        for x in other.notes:
            if bars and not (bars[0] * bs <= x.t < bars[1] * bs):
                continue
            self.notes.append(Note(x.t, x.dur, x.pitch + interval, min(1, x.vel * vel), x.marks, x.straight, x.gate))

    def harmonise(self, other, bars, below=True, vel=0.85, min_gap=3, max_gap=9):
        """Second voice: the nearest chord tone a third to a sixth under (or over) each note."""
        bs = self.song.bar_steps
        for x in list(other.notes):
            if not (bars[0] * bs <= x.t < bars[1] * bs):
                continue
            pcs = self.song.chord_at(x.t).pcs
            for gap in range(min_gap, max_gap + 1):
                p = x.pitch - gap if below else x.pitch + gap
                if p % 12 in pcs:
                    self.notes.append(Note(x.t, x.dur, p, min(1, x.vel * vel), x.marks.replace('g', '').replace('G', ''), x.straight, x.gate))
                    break

    # -- editing -----------------------------------------------------------
    def clear(self, bar, bars=1, at=0):
        bs = self.song.bar_steps
        a, b = bar * bs + at, (bar + bars) * bs
        self.notes = [x for x in self.notes if not (a <= x.t < b)]

    def dyn(self, bar0, bar1, g0, g1=None):
        bs = self.song.bar_steps
        self.dynamics.append((bar0 * bs, bar1 * bs, g0, g0 if g1 is None else g1))
        return self

    def gain_at(self, step):
        g = 1.0
        for a, b, x, y in self.dynamics:
            if a <= step < b:
                g *= x + (y - x) * (step - a) / (b - a)
        return g


class Drums(Part):
    LEVEL = {'X': 1.0, 'x': 0.8, 'o': 0.58, 'g': 0.28, 'f': 0.95, 'd': 0.9, 'r': 0.6}

    def __init__(self, song, name, cfg):
        super().__init__(song, name, cfg)
        self.hits = []

    def grid(self, bar, bars, lanes=None, res=16, at=0, vel=1.0, **kw):
        """Repeat lane patterns over a range of bars. res = characters per four beats (12 for triplets, 24, 32)."""
        lanes = {**(lanes or {}), **kw}
        bs = self.song.bar_steps
        unit = 16 / res
        per_bar = bs / unit
        for lane, pat in lanes.items():
            pat = pat.replace(' ', '').replace('|', '')
            if len(pat) % per_bar and at == 0:
                raise ValueError(f'{self.song.name}/{self.name}: {lane} pattern has {len(pat)} characters')
            n = int((bars * bs - at) / unit)
            for i in range(n):
                ch = pat[i % len(pat)]
                if ch in self.LEVEL:
                    self.hits.append(Hit(bar * bs + at + i * unit, lane, min(1.0, self.LEVEL[ch] * vel), ch if ch in 'fdr' else '', res % 16 != 0))

    def fill(self, bar, lanes=None, at=0, res=16, keep=(), vel=1.0, **kw):
        """Replace everything from step 'at' of a bar to its end (except the lanes in keep)."""
        bs = self.song.bar_steps
        a, b = bar * bs + at, (bar + 1) * bs
        self.hits = [h for h in self.hits if not (a - 1e-6 <= h.t < b - 1e-6) or h.lane in keep]
        full = int((bs - at) * res / 16)
        lanes = {k: v.replace(' ', '').ljust(full, '.') for k, v in {**(lanes or {}), **kw}.items()}  # trailing rests may be left out
        self.grid(bar, 1, lanes, res=res, at=at, vel=vel)

    def mute(self, bar, bars=1, lanes=None, at=0):
        bs = self.song.bar_steps
        a, b = bar * bs + at, (bar + bars) * bs
        self.hits = [h for h in self.hits if not (a <= h.t < b) or (lanes and h.lane not in lanes)]
