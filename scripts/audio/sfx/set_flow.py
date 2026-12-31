"""Show flow: countdowns, stings, fanfares and answers. Tuned to C so they sit on top of any cue without a clash that lasts."""
import numpy as np
from dsp import *
from registry import sfx
import sf


def orch(parts, d, rel=0.35, **k):
    return norm(sf.play(parts, d, **k)) * ar(d, 0.001, rel)


@sfx('count_tick', 'flow', vary=0, db=-1)
def count_tick():
    block = modal(0.12, ratios(1046, [1, 1.52, 2.6], [1, 0.45, 0.25], [0.026, 0.016, 0.008]), 'ct')
    return room(mix(0.32, (block, 0.9), (mallet(0.3, midi(67), 0.1, 1.0, 'ct'), 0.9), (thump(0.14, (170, 98), 0.035), 0.6), (click(2800, 0.008, 'ct'), 0.4)), 0.1, 0.12)


@sfx('count_go', 'big', vary=0, db=-0.5)
def count_go():
    v = orch([{'prog': sf.TRUMPET, 'notes': sf.notes([(0, 0.55, [72, 76, 79, 84])], 118)}, {'prog': sf.TROMBONE, 'notes': sf.notes([(0, 0.55, [48, 55, 60])], 118)},
              {'prog': None, 'notes': [(0, 0.5, 49, 105), (0, 0.3, 36, 127), (0, 0.3, 38, 110)]}], 0.95, 0.45)
    return mix(0.95, (v, 1.0), (woosh(0.4, 700, 4200, 1500, 1.0, 0.2, 1.6, 'go'), 0.35), (sine(sweep(0.25, 520, 1050, 0.5)) * decay(0.25, 0.08), 0.18))


@sfx('time_low', 'flow', vary=0, db=-3)
def time_low():
    """Two dry clock strokes with a warning tone behind them; plays once a second when time runs out."""
    tick = mix(0.1, (modal(0.08, ratios(2350, [1, 1.47, 2.1], [1, 0.6, 0.4], [0.014, 0.01, 0.006]), 'tl'), 1.0), (click(5200, 0.006, 'tl'), 0.5))
    tone = lp(square(midi(81), 0.09, 0.5), 2600) * ar(0.09, 0.004, 0.04)
    return mix(0.24, (tick, 0.8), (tone, 0.32), (tick * 0.8, 0.6, 0.11), (lp(square(midi(81), 0.06, 0.5), 2600) * ar(0.06, 0.004, 0.03), 0.2, 0.11))


@sfx('buzzer', 'big', vary=0, db=-1)
def buzzer():
    """The game-show klaxon that ends the round."""
    d = 0.85
    f = curve(d, [(0, 104), (0.03, 116), (d, 114)], True)
    x = saw(f) + 0.8 * saw(f * 1.013, ph=0.3) + 0.6 * square(f * 2.004, duty=0.3)
    x = bp(x, 900, 0.6) + 0.7 * bp(x, 2300, 1.2) + 0.5 * lp(x, 300)
    return room(sat(x * ar(d, 0.004, 0.05), 1.6), 0.12, 0.2)


@sfx('whistle', 'flow', vary=0.01, db=0)
def whistle():
    """Referee's pea whistle: two close tones chopped by the rattling pea. Two blasts, short and long."""
    def blast(d, seed):
        r = rng(seed)
        pea = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 28), (0.1, 41), (d, 38)]) * (1 + 0.06 * r.standard_normal(n(d)))) / SR)
        lift = curve(d, [(0, 0.86), (0.025, 1), (d - 0.03, 1), (d, 0.93)])
        x = sine(2870 * lift * (1 + 0.012 * pea)) + 0.7 * sine(3120 * lift * (1 - 0.01 * pea)) + 0.18 * sine(5900 * lift)
        return (x * (0.35 + 0.65 * pea) + bp(noise(d, seed), 3200, 1.5) * 0.35) * ar(d, 0.008, 0.03)
    return room(mix(0.62, (blast(0.12, 'wh1'), 0.8), (blast(0.38, 'wh2'), 1.0, 0.17)), 0.14, 0.2)


@sfx('gong', 'big', vary=0, db=0)
def gong():
    """Tam-tam: dense inharmonic partials; the upper ones bloom after the strike instead of starting with it."""
    d = 2.3
    r = rng('gong')
    x = tt(d)
    y = np.zeros(n(d))
    for i in range(64):
        f = 74 * (1 + i * 0.41) ** 1.2 * r.uniform(0.985, 1.015)
        rise = 0.002 + 0.12 * (i / 64) ** 0.7
        tau = 1.1 / (1 + i * 0.055)
        y += (0.945 ** (i * 0.55)) * (1 - np.exp(-x / rise)) * np.exp(-x / tau) * np.sin(2 * np.pi * f * x + r.uniform(0, 6.28)) * (1 + 0.25 * np.sin(2 * np.pi * r.uniform(1.5, 5) * x + r.uniform(0, 6)))
    return mix(d, (norm(y) * ar(d, 0.001, 0.9), 1.0), (thump(0.3, (120, 62), 0.09), 0.5), (puff(0.2, 700, 0.04, 'gg'), 0.25))


@sfx('drumroll', 'flow', vary=0, db=1)
def drumroll():
    hits, p, i = [], 0.0, 0
    r = rng('roll')
    while p < 1.75:
        g = p / 1.75
        hits.append((p, 0.1, 38 if i % 2 else 40, 34 + 74 * g ** 1.3 + r.uniform(-7, 7)))
        if i % 4 == 0:
            hits.append((p, 0.1, 41, 30 + 60 * g))
        p += (0.043 - 0.008 * g) * r.uniform(0.93, 1.07); i += 1
    return norm(sf.play([{'prog': None, 'kit': 48, 'notes': hits}], 1.95)) * ar(1.95, 0.02, 0.18)


@sfx('cymbal', 'flow', vary=0.02, db=1)
def cymbal():
    return norm(sf.play([{'prog': None, 'notes': [(0, 1.0, 49, 112), (0, 1.0, 57, 84), (0, 0.2, 36, 90)]}], 1.6)) * decay(1.6, 0.6) * ar(1.6, 0.0005, 0.5)


@sfx('fanfare_small', 'big', vary=0, db=-1.5)
def fanfare_small():
    b = 0.115
    tune = [(0, b, [67, 72]), (b, b, [67, 72]), (2 * b, b, [67, 72]), (3 * b, 0.62, [72, 76, 79, 84])]
    return orch([{'prog': sf.TRUMPET, 'notes': sf.notes(tune, 112, 0.75)}, {'prog': sf.TROMBONE, 'notes': sf.notes([(0, b, 48), (3 * b, 0.6, [48, 55])], 108)},
                 {'prog': None, 'notes': [(i * b, 0.1, 38, 74) for i in range(3)] + [(3 * b, 0.6, 49, 88), (3 * b, 0.2, 36, 112)]},
                 {'prog': sf.GLOCK, 'notes': sf.notes([(3 * b, 0.6, [84, 88, 91])], 78)}], 1.3, 0.5)


@sfx('fanfare_big', 'big', vary=0, db=0.5)
def fanfare_big():
    """I - IV - bVII - V - I, the shape every awards show uses to say 'look over there'."""
    q = 0.15
    top = [(0, q, [67, 72, 76]), (q * 1.5, q * .5, [67, 72, 76]), (2 * q, 2 * q, [72, 77, 81]), (4 * q, q, [70, 74, 77]), (5 * q, q, [70, 74, 77]), (6 * q, 2 * q, [74, 79, 83]), (8 * q, 1.0, [76, 79, 84, 88])]
    low = [(0, 2 * q, [36, 48, 55]), (2 * q, 2 * q, [41, 53, 57]), (4 * q, 2 * q, [46, 50, 58]), (6 * q, 2 * q, [43, 50, 55]), (8 * q, 1.0, [36, 48, 55, 60])]
    roll = [(6 * q + i * 0.03, 0.05, 38, 40 + i * 7) for i in range(10)]
    return orch([{'prog': sf.TRUMPET, 'notes': sf.notes(top, 120, 0.86)}, {'prog': sf.HORN, 'notes': sf.notes(low, 116, 0.95)}, {'prog': sf.TROMBONE, 'notes': sf.notes(low, 112, 0.9)},
                 {'prog': sf.TUBA, 'notes': sf.notes([(s, l, p[0]) for s, l, p in low], 115)},
                 {'prog': sf.TIMPANI, 'notes': sf.notes([(0, .3, 48), (2 * q, .3, 41), (6 * q, .15, 43), (7 * q, .15, 43), (8 * q, 0.8, 48)], 118)},
                 {'prog': None, 'kit': 48, 'notes': roll + [(0, 0.6, 49, 88), (8 * q, 1.2, 49, 118), (8 * q, 1.2, 57, 100), (8 * q, 0.3, 36, 120)]},
                 {'prog': sf.GLOCK, 'notes': sf.notes([(8 * q + i * 0.05, 0.6, m) for i, m in enumerate((84, 88, 91, 96))], 82)}], 2.5, 0.75, reverb=0.25)


@sfx('fanfare_lose', 'big', vary=0, db=-2)
def fanfare_lose():
    """The sad trombone, with a wobbling last note."""
    s = 0.27
    fall = [(t, -0.0) for t in (0,)] + [(3 * s + 0.14 + i * 0.02, -0.75 * (1 - np.cos(2 * np.pi * 5.6 * i * 0.02)) / 2 - 1.1 * (i / 36)) for i in range(37)]
    seq = [(0, s, 58), (s, s, 57), (2 * s, s, 56), (3 * s, 0.85, 55)]
    y = orch([{'prog': sf.TROMBONE, 'notes': sf.notes(seq, 104, 0.92), 'bend': fall}, {'prog': sf.MUTED, 'notes': sf.notes([(a, b, p + 12) for a, b, p in seq], 84, 0.92), 'bend': fall},
              {'prog': sf.TUBA, 'notes': sf.notes([(3 * s, 0.7, 43)], 88)}], 1.85, 0.3)
    wah = 700 + 900 * (0.5 - 0.5 * np.cos(2 * np.pi * np.clip(tt(1.85) / s, 0, 3.0))) + np.where(tt(1.85) > 3 * s, 450 * (1 + np.sin(2 * np.pi * 5.6 * tt(1.85))), 0)
    return mix(1.85, (bp(y, wah, 1.1), 0.9), (y, 0.5))


@sfx('rank_up', 'flow', vary=0, db=0)
def rank_up():
    run = [67, 69, 71, 72, 74, 76, 79, 84]
    v = orch([{'prog': sf.XYLO, 'notes': sf.notes([(i * 0.045, 0.2, m + 5) for i, m in enumerate(run)], 100)}, {'prog': sf.TRUMPET, 'notes': sf.notes([(0.36, 0.3, [77, 81, 84])], 98)}], 0.85, 0.3)
    return mix(0.85, (v, 1.0), (sine(sweep(0.4, 260, 1000, 1.3)) * ar(0.4, 0.05, 0.05), 0.16), (woosh(0.4, 500, 3600, 4200, 1.2, 0.88, 1.8, 'ru'), 0.3))


@sfx('score_tick', 'ui', vary=0, db=2)
def score_tick():
    return mix(0.09, (mallet(0.09, midi(91), 0.026, 0.7, 'sc'), 1.0), (click(4600, 0.006, 'sc'), 0.25))


@sfx('score_done', 'flow', vary=0, db=-2)
def score_done():
    v = orch([{'prog': sf.VIBES, 'notes': sf.notes([(0, 0.6, [79, 84, 88])], 112)}, {'prog': sf.GLOCK, 'notes': sf.notes([(0, 0.5, 96)], 82)}], 0.75, 0.45)
    return mix(0.75, (v, 1.0), (thump(0.12, (190, 95), 0.03), 0.5), (click(3000, 0.01, 'sd'), 0.25))


@sfx('sting_suspense', 'flow', vary=0, db=1.5)
def sting_suspense():
    """Dun, dun, duuun."""
    a = [(0, 0.2, [36, 48, 51]), (0.26, 0.2, [36, 48, 51]), (0.52, 1.05, [35, 47, 50, 53, 56])]
    return orch([{'prog': sf.STRINGS, 'notes': sf.notes([(s, l, [p + 12 for p in c[1:]]) for s, l, c in a], 122)}, {'prog': sf.TROMBONE, 'notes': sf.notes(a, 118)}, {'prog': sf.TUBA, 'notes': sf.notes([(s, l, c[0]) for s, l, c in a], 118)},
                 {'prog': sf.TREMOLO, 'notes': sf.notes([(0.52, 1.0, [71, 74, 77, 80])], 100)}, {'prog': sf.TIMPANI, 'notes': sf.notes([(0, .2, 48), (0.26, .2, 48), (0.52, .6, 47)], 122)}], 1.75, 0.55, reverb=0.25)


@sfx('sting_reveal', 'big', vary=0, db=-0.5)
def sting_reveal():
    v = orch([{'prog': sf.ORCHHIT, 'notes': sf.notes([(0, 0.4, [60, 72])], 112)}, {'prog': sf.TRUMPET, 'notes': sf.notes([(0, 0.62, [76, 79, 84])], 110)}, {'prog': sf.HORN, 'notes': sf.notes([(0, 0.62, [48, 55, 60, 64])], 112)},
              {'prog': None, 'kit': 48, 'notes': [(0, 0.9, 49, 110), (0, 0.2, 36, 118)]}, {'prog': sf.TIMPANI, 'notes': sf.notes([(0, 0.5, 48)], 118)}], 1.25, 0.6, reverb=0.25)
    return mix(1.25, (v, 1.0))


@sfx('sting_bad', 'big', vary=0, db=-1.5)
def sting_bad():
    c = [(0, 0.16, [41, 53, 56, 59]), (0.2, 0.75, [38, 50, 53, 56, 59])]
    v = orch([{'prog': sf.TROMBONE, 'notes': sf.notes(c, 120)}, {'prog': sf.MUTED, 'notes': sf.notes([(s, l, [p + 12 for p in q[1:]]) for s, l, q in c], 104)}, {'prog': sf.TUBA, 'notes': sf.notes([(s, l, q[0] - 12) for s, l, q in c], 120)},
              {'prog': sf.TIMPANI, 'notes': sf.notes([(0, .15, 41), (0.2, .5, 38)], 120)}], 1.2, 0.45, reverb=0.2)
    return mix(1.2, (v, 1.0), (thump(0.6, (95, 36), 0.18, 0.08), 0.4, 0.2))


@sfx('record_scratch', 'flow', vary=0.03, db=0)
def record_scratch():
    """A real groove dragged back and forth under the needle, then lifted."""
    groove = sf.play([{'prog': None, 'notes': [(i * 0.12, 0.1, k, 110) for i, k in enumerate((36, 42, 38, 42, 36, 36, 38, 46))]}, {'prog': sf.BRASS, 'notes': sf.notes([(0, 0.25, [60, 64, 67, 70]), (0.36, 0.5, [60, 65, 69, 72])], 110)}], 1.1)
    vel = curve(0.5, [(0, 1), (0.05, 0.6), (0.075, -5.5), (0.13, -3.2), (0.17, 0), (0.2, 4.2), (0.27, 5.4), (0.33, 0.2), (0.36, -2.8), (0.44, -1.2), (0.5, 0)])
    pos = np.clip(np.cumsum(vel) + n(0.55), 0, len(groove) - 2)
    x = np.interp(pos, np.arange(len(groove)), groove)
    rub = bp(noise(0.5, 'rs'), 600 + 700 * np.abs(vel), 1.0) * np.minimum(np.abs(vel) / 4, 1) ** 1.3
    return mix(0.52, (sat(norm(x), 1.5), 0.8), (rub, 1.1), (click(1200, 0.012, 'rs'), 0.4, 0.47)) * ar(0.52, 0.001, 0.03)


# ---------------------------------------------------------------- answers

@sfx('correct', 'answer', vary=0)
def correct():
    v = orch([{'prog': sf.GLOCK, 'notes': sf.notes([(0, 0.3, 88), (0.085, 0.6, 93)], 106)}, {'prog': sf.VIBES, 'notes': sf.notes([(0, 0.2, 76), (0.085, 0.6, [81, 88])], 112)}], 0.72, 0.42)
    return mix(0.72, (v, 1.0), (mallet(0.1, midi(76), 0.04, 0.8), 0.3), (mallet(0.16, midi(81), 0.06, 0.8), 0.35, 0.085))


@sfx('wrong', 'answer', vary=0, db=-0.5)
def wrong():
    """Two falling reed notes: clearly a no, but a shrug rather than a slap."""
    def reed(d, f):
        g = sweep(d, f, f * 0.95, 1.5)
        x = square(g, duty=0.28) + 0.7 * saw(g * 1.008)
        return (lp(x, sweep(d, 1700, 700), 1.0) + 0.5 * bp(x, 950, 2)) * ar(d, 0.006, 0.06)
    return room(mix(0.5, (reed(0.15, midi(51)), 0.8), (reed(0.27, midi(46)), 1.0, 0.17), (thump(0.1, (140, 80), 0.03), 0.4), (thump(0.14, (120, 60), 0.04), 0.5, 0.17)), 0.1, 0.13)


@sfx('answer_lock', 'answer', vary=0, db=0.5)
def answer_lock():
    """Studio lights going down on a final answer: bolt, sub, held fifth."""
    bolt = mix(0.12, (click(2200, 0.012, 'al'), 0.8), (modal(0.1, ratios(760, [1, 1.58, 2.44, 3.9], [1, 0.7, 0.5, 0.3], [0.028, 0.02, 0.013, 0.008]), 'al'), 0.9))
    pad = lp(saw(midi(48), 0.4) + saw(midi(55) * 1.004, 0.4) + saw(midi(48) * 0.996, 0.4), sweep(0.4, 1800, 240), 1.2) * decay(0.4, 0.13, 0.004)
    return mix(0.42, (bolt, 0.9), (thump(0.3, (150, 52), 0.075), 1.1, 0.012), (pad, 0.4, 0.012))


@sfx('steal', 'answer', vary=0)
def steal():
    v = orch([{'prog': sf.PIZZ, 'notes': sf.notes([(i * 0.04, 0.1, m) for i, m in enumerate((84, 81, 78, 75, 72, 69))] + [(0.27, 0.2, [57, 63, 69])], 118)}], 0.55, 0.2)
    return mix(0.55, (v, 1.0), (woosh(0.24, 900, 5200, 900, 1.2, 0.4, 1.8, 'sl'), 0.6), (woosh(0.16, 1200, 3000, 700, 1.2, 0.3, 1.8, 'sl2'), 0.35, 0.24))


@sfx('bonus', 'answer', vary=0, db=0.5)
def bonus():
    arp = [72, 76, 79, 84, 88, 91, 96]
    v = orch([{'prog': sf.GLOCK, 'notes': sf.notes([(i * 0.055, 0.5, m) for i, m in enumerate(arp)], 100)}, {'prog': sf.VIBES, 'notes': sf.notes([(i * 0.055, 0.5, m) for i, m in enumerate(arp[:5])] + [(0.385, 0.5, [84, 88, 91])], 106)}], 1.0, 0.5)
    r = rng('bonus')
    dust = sum((mix(1.0, (bell(0.18, r.uniform(5000, 9000), 0.04, 0.2, i), 0.09, 0.3 + r.uniform(0, 0.45))) for i in range(9)), np.zeros(n(1.0)))
    return mix(1.0, (v, 1.0), (dust, 1.0))


def combo(k):
    """Five rungs of one ladder: each adds pitch, a voice and some air."""
    root = (72, 74, 76, 79, 84)[k]
    ch = [root] + [root + 7] * (k >= 1) + [root + 12] * (k >= 2) + [root + 4] * (k >= 4)
    parts = [{'prog': sf.VIBES, 'notes': sf.notes([(0, 0.3, ch)], 110)}, {'prog': sf.XYLO, 'notes': sf.notes([(0, 0.2, root + 12)], 90)}]
    if k >= 3:
        parts.append({'prog': sf.TRUMPET, 'notes': sf.notes([(0, 0.16, ch)], 100)})
    d = 0.36 + 0.06 * k
    v = orch(parts, d, 0.2)
    lay = [(v, 1.0), (thump(0.1, (180, 90), 0.028), 0.35 + 0.08 * k), (click(3000, 0.008, f'cb{k}'), 0.3)]
    if k >= 2:
        lay.append((woosh(0.22, 1200, 5200, 2400, 1.1, 0.3, 1.8, f'cb{k}'), 0.12 * k))
    if k == 4:
        lay.append((norm(sf.play([{'prog': None, 'notes': [(0, 0.3, 49, 80)]}], 0.6)) * decay(0.6, 0.18), 0.35))
    return mix(d, *lay)


sfx('combo1', 'answer', vary=0, db=-2)(lambda: combo(0))
sfx('combo2', 'answer', vary=0, db=-1.5)(lambda: combo(1))
sfx('combo3', 'answer', vary=0, db=-1)(lambda: combo(2))
sfx('combo4', 'answer', vary=0, db=-0.5)(lambda: combo(3))
sfx('combo5', 'answer', vary=0, db=0.5)(lambda: combo(4))
