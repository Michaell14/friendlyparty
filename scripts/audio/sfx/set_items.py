"""Pickups, props and tools."""
import numpy as np
from dsp import *
from registry import sfx
from throat import voice
import sf


def coin_ring(f1, f2, gap=0.055, tau=0.12, seed='coin'):
    rs, am = [1, 1.51, 2.77, 4.1], [1, 0.35, 0.3, 0.14]
    a = modal(0.1, ratios(f1, rs, am, [0.05, 0.03, 0.02, 0.01]), seed)
    b = modal(tau * 3.2, ratios(f2, rs, am, [tau, tau * 0.6, tau * 0.4, tau * 0.2]), seed + 'b')
    return mix(gap + tau * 3.2, (a, 0.7), (b, 1.0, gap), (click(6000, 0.006, seed), 0.4), (click(6500, 0.006, seed), 0.35, gap))


@sfx('coin', 'item', vary=0.015)
def coin():
    return coin_ring(midi(95), midi(100))


@sfx('coin_many', 'item', vary=0.02, db=2)
def coin_many():
    r = rng('coins')
    y = np.zeros(n(0.95))
    for i in range(15):
        f = midi(r.choice([93, 95, 98, 100, 102, 105])) * r.uniform(0.985, 1.015)
        y += mix(0.95, (coin_ring(f * 0.8, f, 0.02, r.uniform(0.04, 0.09), f'c{i}'), r.uniform(0.3, 0.8), 0.6 * (i / 15) ** 0.85 + r.uniform(0, 0.03)))
    return y


@sfx('gem', 'item', vary=0.015)
def gem():
    y = sum((mix(0.65, (bell(0.45, midi(m), 0.13, 1.1, m), 0.8 - i * 0.1, i * 0.045)) for i, m in enumerate((88, 95, 100))), np.zeros(n(0.65)))
    return mix(0.65, (y, 1.0), (fm(0.3, midi(107), 1.5, 1.2 * decay(0.3, 0.1)) * decay(0.3, 0.07), 0.18, 0.09))


@sfx('pickup', 'item', vary=0.03)
def pickup():
    return mix(0.24, (mallet(0.12, midi(76), 0.04, 0.8), 0.8), (mallet(0.18, midi(83), 0.06, 0.8), 1.0, 0.05), (sine(sweep(0.08, 420, 900)) * decay(0.08, 0.02), 0.45))


@sfx('powerup', 'item', vary=0, db=2.5)
def powerup():
    d = 0.8
    f = curve(d, [(0, 220), (0.5, 880), (d, 890)], True)
    saws = lp(saw(f) + saw(f * 1.006) + 0.5 * square(f * 2), curve(d, [(0, 700), (0.5, 5000), (d, 1500)], True), 1.4) * curve(d, [(0, 0.3), (0.45, 1), (d, 0)])
    trem = 0.7 + 0.3 * np.sign(np.sin(2 * np.pi * 21 * tt(d)))
    v = norm(sf.play([{'prog': sf.GLOCK, 'notes': sf.notes([(0.05 * i, 0.3, m) for i, m in enumerate((69, 73, 76, 81, 85, 88, 93))], 90)}], 0.8))
    return mix(d, (saws * lp(trem, 300), 0.35), (v, 0.7), (woosh(0.5, 500, 4000, 5000, 1.2, 0.9, 1.8, 'pw'), 0.3))


@sfx('powerdown', 'item', vary=0, db=2)
def powerdown():
    d = 0.65
    f = curve(d, [(0, 760), (d, 95)], True) * (1 + 0.05 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 16), (d, 7)])) / SR))
    y = lp(saw(f) + square(f * 0.502, duty=0.4), curve(d, [(0, 3600), (d, 300)], True), 1.5)
    return mix(d, (y * decay(d, 0.3, 0.004) * ar(d, 0.003, 0.12), 0.8), (thump(0.16, (110, 55), 0.045), 0.6, 0.47))


@sfx('heal', 'item', vary=0, db=1)
def heal():
    v = norm(sf.play([{'prog': sf.HARP, 'notes': sf.notes([(i * 0.05, 0.6, m) for i, m in enumerate((65, 69, 72, 77, 81))], 96)}, {'prog': sf.VIBES, 'notes': sf.notes([(0.2, 0.5, [77, 84])], 84)}], 0.9)) * ar(0.9, 0.001, 0.45)
    return mix(0.9, (v, 1.0), (woosh(0.4, 900, 2600, 3200, 1.4, 0.6, 1.8, 'hl'), 0.16))


@sfx('key', 'item', vary=0.04)
def key():
    r = rng('key')
    y = np.zeros(n(0.42))
    for at, g in ((0, 0.7), (0.045, 0.5), (0.1, 0.9), (0.15, 0.4), (0.21, 0.6)):
        f = r.uniform(2700, 4600)
        y += mix(0.42, (modal(0.2, ratios(f, [1, 1.43, 2.13], [1, 0.7, 0.4], [0.045, 0.035, 0.02]), at), g, at), (click(6500, 0.005, at), 0.3 * g, at))
    return y


@sfx('chest', 'item', vary=0.02, db=2)
def chest():
    """Old hinge, lid against its stop, a glow from inside."""
    r = rng('chest')
    f = curve(0.34, [(0, 105), (0.2, 165), (0.34, 215)]) * (1 + 0.08 * lp(r.standard_normal(n(0.34)), 45) * 10)
    hinge = bp(saw(f), curve(0.34, [(0, 900), (0.34, 1700)], True), 5) + 0.5 * bp(saw(f), 2600, 6)
    v = norm(sf.play([{'prog': sf.HARP, 'notes': sf.notes([(i * 0.04, 0.5, m) for i, m in enumerate((74, 78, 81, 86, 90))], 100)}, {'prog': sf.GLOCK, 'notes': sf.notes([(0.16, 0.5, 98)], 70)}], 0.75)) * ar(0.75, 0.001, 0.4)
    return mix(1.1, (click(1800, 0.01, 'chl'), 0.5), (hinge * ar(0.34, 0.05, 0.08), 0.55, 0.02), (thump(0.16, (190, 78), 0.04), 0.9, 0.35), (modal(0.12, [(340, 1, 0.03), (560, 0.6, 0.02)], 'ch'), 0.5, 0.35), (v, 0.8, 0.37))


@sfx('crown', 'item', vary=0, db=3)
def crown():
    v = norm(sf.play([{'prog': sf.TRUMPET, 'notes': sf.notes([(0, 0.1, [72, 76]), (0.11, 0.6, [79, 84])], 100)}, {'prog': sf.GLOCK, 'notes': sf.notes([(0.11, 0.5, 96), (0.17, 0.5, 100), (0.23, 0.5, 103)], 88)}], 0.95)) * ar(0.95, 0.001, 0.45)
    return mix(0.95, (v, 1.0), (bell(0.5, midi(108), 0.15, 0.6), 0.14, 0.11))


@sfx('drop', 'item', vary=0.05, db=-1)
def drop():
    return mix(0.26, (sine(sweep(0.11, 620, 210)) * decay(0.11, 0.05, 0.004), 0.55), (thump(0.12, (190, 88), 0.024), 0.8, 0.09), (puff(0.07, 850, 0.014, 'dr', 0.7), 1.2, 0.09))


@sfx('throw', 'item', vary=0.06)
def throw():
    return mix(0.26, (woosh(0.22, 480, 2200, 900, 1.3, 0.35, 1.8, 'th'), 1.0), (sine(sweep(0.16, 330, 700)) * bump(0.16, 0.3, 1.2), 0.3))


@sfx('catch', 'item', vary=0.05)
def catch():
    return mix(0.17, (puff(0.07, 1000, 0.013, 'ca', 0.6), 1.7), (thump(0.1, (250, 125), 0.02), 0.8), (puff(0.07, 2900, 0.014, 'ca2', 0.8), 0.25, 0.014))


@sfx('eat', 'item', vary=0.06, db=1, takes=2)
def eat(k):
    """Two crunchy bites."""
    r = rng(('eat', k))
    def bite(s, g):
        x = np.zeros(n(0.11)); i = (r.uniform(0, 1, 34) ** 1.4 * n(0.09)).astype(int); x[i] = r.uniform(-1, 1, 34)
        return mix(0.12, (bp(x, 2300, 0.8) * 8, 0.9 * g), (bp(x, 950, 1.5) * 8, 0.6 * g), (thump(0.07, (210, 130), 0.016), 0.6 * g), (bp(noise(0.08, (s, k)), 700, 3) * decay(0.08, 0.02) * 3, 0.5 * g))
    return mix(0.32, (bite('a', 1.0), 1.0), (bite('b', 0.8), 1.0, 0.15 + 0.012 * k))


@sfx('gulp', 'item', vary=0.05, db=1)
def gulp():
    f = curve(0.17, [(0, 210), (0.05, 150), (0.1, 330), (0.17, 480)], True)
    return mix(0.28, (sine(f) * curve(0.17, [(0, 0), (0.02, 0.9), (0.06, 0.5), (0.1, 1), (0.17, 0)]), 1.0), (bp(noise(0.12, 'gu'), sweep(0.12, 500, 1100), 4) * decay(0.12, 0.03) * 3, 0.45), (bubble(300, 0.08, 1.8, 0.02), 0.5, 0.14))


@sfx('slurp', 'item', vary=0.05, db=0.5)
def slurp():
    d = 0.5
    r = rng('slurp')
    f = curve(d, [(0, 700), (0.35, 1700), (d, 2900)], True)
    gurgle = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 24), (d, 46)]) * (1 + 0.3 * lp(r.standard_normal(n(d)), 20) * 8)) / SR)
    y = (bp(noise(d, 'su'), f, 5) + 0.6 * bp(noise(d, 'su2'), f * 1.9, 6)) * gurgle * curve(d, [(0, 0.1), (0.1, 0.8), (0.42, 1), (d, 0)]) * 3
    return mix(d, (y, 1.0), (sine(sweep(0.07, 500, 1300)) * decay(0.07, 0.016), 0.5, 0.43))


@sfx('burp', 'item', vary=0.08, db=2)
def burp():
    d = 0.5
    r = rng('burp')
    y = voice(d, [(0, 78), (0.08, 118), (0.3, 96), (d, 62)], [(0, 'o'), (0.12, 'A'), (0.35, 'A'), (d, 'uh')], 0.86, 'burp', breath=0.12, jitter=0.09)
    flut = 0.55 + 0.45 * np.clip(lp(r.standard_normal(n(d)), 55) * 10, -1, 1)
    return mix(d, (norm(y) * flut * curve(d, [(0, 0), (0.05, 0.9), (0.3, 1), (d, 0)]), 1.0), (bubble(170, 0.08, 1.5, 0.025), 0.4))


@sfx('paint', 'item', vary=0.06)
def paint():
    """A loaded brush: wet drag with bristles in it."""
    d = 0.34
    f = curve(d, [(0, 900), (0.12, 1900), (d, 1100)], True)
    bristle = 0.75 + 0.25 * np.sign(lp(rng('pt').standard_normal(n(d)), 210))
    return mix(d, (bp(noise(d, 'pt'), f, 1.1) * bristle * bump(d, 0.35, 1.2) * 2.2, 0.9), (bp(noise(d, 'pt2'), f * 0.42, 5) * bump(d, 0.3, 1.2) * 3, 0.4), (bubble(420, 0.05, 1.5, 0.012), 0.25, 0.02))


@sfx('place', 'item', vary=0.05, db=-1)
def place():
    return mix(0.14, (modal(0.12, ratios(560, [1, 1.7, 2.8], [1, 0.5, 0.3], [0.024, 0.015, 0.008]), 'pl'), 0.8), (thump(0.1, (230, 120), 0.022), 0.9), (click(2300, 0.008, 'pl'), 0.55))


@sfx('slice', 'item', vary=0.05, db=1)
def slice_():
    ring = modal(0.3, ratios(3300, [1, 1.37, 2.1], [1, 0.6, 0.3], [0.06, 0.05, 0.03]), 'sc')
    return mix(0.32, (bp(noise(0.12, 'sc'), sweep(0.12, 2600, 8200), 1.6) * bump(0.12, 0.6, 1.6) * 3, 1.0), (ring, 0.22, 0.05), (puff(0.05, 1400, 0.01, 'sc2'), 0.7, 0.09))


@sfx('zip', 'item', vary=0.04)
def zip_():
    d = 0.3
    rate = curve(d, [(0, 70), (d, 260)], True)
    p = np.cumsum(rate) / SR
    teeth = np.diff(np.floor(p), prepend=0)
    return mix(d + 0.03, (bp(teeth, sweep(d, 1700, 4600), 2.2) * 6 * ar(d, 0.02, 0.02), 1.0), (bp(noise(d, 'zi'), sweep(d, 2400, 5200), 1.6) * bump(d, 0.8, 1.0), 0.5), (click(2700, 0.01, 'zi'), 0.8, d - 0.012))


def ratchet(d, times, f, seed):
    y = np.zeros(n(d))
    for i, at in enumerate(times):
        y += mix(d, (modal(0.05, ratios(f * (1 + 0.03 * (i % 2)), [1, 1.62, 2.7], [1, 0.7, 0.4], [0.009, 0.006, 0.004]), (seed, i)), 0.9, at), (click(f * 2.2, 0.006, (seed, i)), 0.5, at))
    return y


@sfx('crank', 'item', vary=0.05, db=-1)
def crank():
    """One heave on a handle: loopable at any pace."""
    d = 0.3
    creak = bp(saw(curve(0.2, [(0, 120), (0.2, 170)])), 1100, 5) * ar(0.2, 0.05, 0.08)
    return mix(d, (ratchet(d, (0, 0.06, 0.12, 0.18), 1250, 'ck'), 0.9), (creak, 0.4, 0.02), (thump(0.09, (190, 110), 0.02), 0.5, 0.18))


@sfx('reel', 'item', vary=0.05, db=-2)
def reel():
    d = 0.42
    return mix(d, (ratchet(d, [i * 0.03 for i in range(13)], 2300, 'rl'), 0.8), (bp(noise(d, 'rl'), 3000, 2) * ar(d, 0.03, 0.1), 0.18))


@sfx('reel_catch', 'item', vary=0.02, db=2)
def reel_catch():
    d = 0.62
    bend = pluck(0.3, 150, 'rc', 0.5, 0.99) * decay(0.3, 0.09)
    v = norm(sf.play([{'prog': sf.BANJO, 'notes': sf.notes([(0, 0.1, 74), (0.07, 0.1, 78), (0.14, 0.3, 81)], 110)}], 0.42)) * ar(0.42, 0.001, 0.2)
    return mix(d, (puff(0.14, 2000, 0.035, 'rc', 0.6, 0.003), 0.8), (bend, 0.5), (bubble(500, 0.07, 2.0), 0.5, 0.05), (bubble(720, 0.06, 1.8), 0.4, 0.1), (v, 0.8, 0.17))


@sfx('dice', 'item', vary=0.06, db=1)
def dice():
    """Shaken in cupped hands."""
    r = rng('dice')
    d = 0.5
    y = np.zeros(n(d))
    for i in range(16):
        at = i * 0.029 + r.uniform(0, 0.01)
        f = r.uniform(1500, 2700)
        y += mix(d, (modal(0.05, ratios(f, [1, 1.7, 2.6], [1, 0.5, 0.3], [0.008, 0.005, 0.003]), ('dc', i)), r.uniform(0.4, 1.0) * (0.7 + 0.3 * np.sin(i * 1.6)), at), (click(3800, 0.005, i), 0.3, at))
    return y


@sfx('dice_land', 'item', vary=0.05, db=2)
def dice_land():
    y = np.zeros(n(0.5))
    for i, (at, g) in enumerate(((0, 1.0), (0.012, 0.6), (0.13, 0.65), (0.2, 0.4), (0.25, 0.28), (0.285, 0.18), (0.31, 0.12))):
        y += mix(0.5, (modal(0.07, ratios(1500 + 130 * (i % 3), [1, 1.7, 2.6], [1, 0.5, 0.3], [0.011, 0.007, 0.004]), ('dl', i)), g, at), (modal(0.12, [(230, 1, 0.026), (410, 0.5, 0.016)], i), 0.6 * g, at), (click(3300, 0.006, i), 0.4 * g, at))
    return y


@sfx('card', 'item', vary=0.06, db=-1)
def card():
    """Dealt across felt."""
    return mix(0.17, (bp(noise(0.12, 'cd'), curve(0.12, [(0, 3300), (0.12, 1900)], True), 0.9) * bump(0.12, 0.35, 1.3) * 2.2, 0.9), (click(1900, 0.008, 'cd'), 0.5, 0.1), (thump(0.05, (230, 140), 0.012), 0.45, 0.1))


@sfx('card_flip', 'item', vary=0.05, db=-0.5)
def card_flip():
    return mix(0.2, (bp(noise(0.05, 'cf'), 2700, 1.0) * bump(0.05, 0.6, 1) * 2, 0.6), (click(3500, 0.008, 'cf'), 0.9, 0.045), (sine(sweep(0.06, 900, 1500)) * decay(0.06, 0.014), 0.25, 0.045), (click(1700, 0.01, 'cg'), 0.8, 0.115), (thump(0.06, (260, 150), 0.013), 0.6, 0.115))


@sfx('engine', 'item', vary=0.04, db=0)
def engine():
    """A cheerful little two-stroke blip."""
    d = 0.62
    f = curve(d, [(0, 42), (0.16, 96), (0.3, 88), (d, 48)], True)
    p = np.cumsum(f) / SR % 1
    bang = np.exp(-p * 7) - 0.12
    y = lp(bang, 1500) * 1.2 + bp(bang, 520, 2.2) * 0.9 + bp(noise(d, 'en') * np.exp(-p * 5), 1700, 1) * 0.7
    return sat(y, 1.4) * ar(d, 0.02, 0.16) * curve(d, [(0, 0.6), (0.14, 1), (d, 0.4)])


@sfx('boost', 'item', vary=0.04, db=3)
def boost():
    d = 0.7
    jet = lp(noise(d, 'bs') * 1.4, curve(d, [(0, 500), (0.08, 5200), (d, 700)], True), 0.9) * curve(d, [(0, 0), (0.05, 1), (0.3, 0.65), (d, 0)])
    tone = lp(saw(curve(d, [(0, 90), (0.25, 260), (d, 190)], True)), 1400) * curve(d, [(0, 0), (0.05, 1), (d, 0)])
    return mix(d, (thump(0.16, (210, 62), 0.045), 1.1), (jet, 0.9), (tone, 0.45), (sine(sweep(0.35, 500, 2200)) * bump(0.35, 0.5, 1.5), 0.14))


@sfx('horn', 'item', vary=0.03, db=3)
def horn():
    """Clown car: ah-OO-gah would be too long, so two honks on a rubber bulb."""
    def honk(d, f, s):
        g = curve(d, [(0, f * 0.8), (0.03, f), (d - 0.03, f * 1.01), (d, f * 0.88)], True)
        x = saw(g) + 0.7 * square(g * 1.005, duty=0.3)
        return (bp(x, 950, 1.6) + 0.7 * bp(x, 2100, 2.2) + 0.35 * lp(x, 500)) * ar(d, 0.008, 0.03)
    return room(mix(0.4, (honk(0.11, 330, 'a'), 0.85), (honk(0.2, 330, 'b'), 1.0, 0.15)), 0.12, 0.14)


@sfx('bell', 'item', vary=0, db=3)
def bell_():
    """Ringside bell."""
    y = modal(1.3, [(1046, 1, 0.42), (1052, 0.6, 0.4), (2098, 0.7, 0.26), (2790, 0.6, 0.2), (3140, 0.4, 0.15), (4405, 0.35, 0.1), (5680, 0.2, 0.06)], 'bl')
    return mix(1.3, (y, 0.9), (click(4200, 0.01, 'bl'), 0.9), (thump(0.06, (420, 240), 0.012), 0.4)) * ar(1.3, 0.0005, 0.6)


@sfx('ding', 'item', vary=0.01)
def ding():
    """Counter bell."""
    y = modal(0.8, [(2093, 1, 0.22), (2099, 0.5, 0.2), (4310, 0.4, 0.09), (6480, 0.25, 0.05)], 'dg')
    return mix(0.8, (y, 0.9), (click(5200, 0.007, 'dg'), 0.6)) * ar(0.8, 0.0005, 0.4)


@sfx('camera', 'item', vary=0.03, db=1.5)
def camera():
    """Shutter, then the motor winding on."""
    def clack(f, s):
        return mix(0.05, (click(f, 0.009, s), 1.0), (modal(0.04, ratios(f * 0.45, [1, 1.6, 2.5], [1, 0.6, 0.4], [0.008, 0.006, 0.004]), s), 0.6))
    wind = bp(saw(curve(0.16, [(0, 210), (0.16, 290)])), 1900, 1.8) * ar(0.16, 0.02, 0.03)
    return mix(0.36, (clack(3600, 'c1'), 0.9), (clack(2700, 'c2'), 1.0, 0.055), (wind, 0.35, 0.12), (ratchet(0.2, (0, 0.03, 0.06, 0.09, 0.12, 0.15), 2600, 'cw'), 0.22, 0.12))


@sfx('pencil', 'item', vary=0.08, db=-4, takes=3)
def pencil(k):
    d = 0.17
    f = (3100, 2700, 3500)[k]
    paper = 0.6 + 0.4 * np.clip(lp(rng(('pc', k)).standard_normal(n(d)), 260) * 6, -1, 1)
    return mix(d, (bp(noise(d, f'pc{k}'), curve(d, [(0, f), (d * 0.5, f * 1.3), (d, f * 0.9)], True), 1.3) * paper * bump(d, 0.4, 0.8) * 2, 1.0), (bp(noise(d, f'pd{k}'), 640, 2.5) * bump(d, 0.4, 0.8), 0.5))


@sfx('eraser', 'item', vary=0.06, db=-3)
def eraser():
    d = 0.4
    rub = np.abs(np.sin(2 * np.pi * 5.0 * tt(d))) ** 0.7
    return (bp(noise(d, 'er'), 900 + 500 * rub, 1.4) * 2 + bp(noise(d, 'er2'), 2600, 1.2) * 0.4) * rub * ar(d, 0.01, 0.05)


@sfx('page', 'item', vary=0.06, db=-1)
def page():
    """Paper turned over."""
    d = 0.36
    f = curve(d, [(0, 1700), (0.16, 4300), (0.25, 2600), (d, 1800)], True)
    crinkle = np.clip(1 + lp(rng('pg').standard_normal(n(d)), 120) * 9, 0.1, 2.2)
    return mix(d, (bp(noise(d, 'pg'), f, 0.8) * crinkle * curve(d, [(0, 0), (0.05, 0.5), (0.16, 1), (0.24, 0.5), (0.27, 0.8), (d, 0)]) * 1.6, 1.0), (puff(0.05, 900, 0.012, 'pg2'), 0.4, 0.25))


@sfx('clock', 'item', vary=0.02, db=-2)
def clock():
    """Tick, tock."""
    def t(f, s):
        return mix(0.07, (modal(0.06, ratios(f, [1, 1.49, 2.3, 3.4], [1, 0.7, 0.5, 0.3], [0.013, 0.01, 0.007, 0.004]), s), 0.9), (click(f * 2.3, 0.006, s), 0.6))
    return room(mix(0.62, (t(1900, 'tk'), 0.8), (t(1420, 'to'), 1.0, 0.5)), 0.12, 0.12)
