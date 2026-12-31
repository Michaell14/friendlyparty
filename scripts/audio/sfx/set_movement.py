"""Characters getting about. Frequent sounds, so they are short, soft-edged and mostly mid-range."""
import numpy as np
from dsp import *
from registry import sfx
from throat import voice, tts


def water(d, seed, count, lo, hi, tau, size=0.02, late=1.6):
    """Droplets: a cloud of rising sines, dense at first."""
    r = rng(('water', seed))
    y = np.zeros(n(d))
    for _ in range(count):
        at = d * 0.85 * r.uniform(0, 1) ** late
        f = np.exp(r.uniform(np.log(lo), np.log(hi)))
        b = bubble(f, r.uniform(0.03, 0.09), r.uniform(1.3, 2.3), size * (700 / f) ** 0.4) * r.uniform(0.25, 1) * np.exp(-at / tau)
        i = n(at); k = min(len(b), len(y) - i)
        if k > 0:
            y[i:i + k] += b[:k]
    return y


@sfx('jump', 'move', vary=0.05, takes=2)
def jump(k):
    a, b = ((290, 720), (315, 770))[k]
    f = curve(0.17, [(0, a), (0.05, a * 1.35), (0.17, b)], True)
    y = (tri(f) + 0.25 * square(f, duty=0.25)) * decay(0.17, 0.07, 0.004)
    return mix(0.2, (lp(y, 3200), 0.8), (woosh(0.13, 700, 2100, 1400, 1.1, 0.35, 1.5, f'j{k}'), 0.45), (thump(0.06, (190, 110), 0.015), 0.5))


@sfx('double_jump', 'move', vary=0.05)
def double_jump():
    f = curve(0.17, [(0, 470), (0.045, 640), (0.06, 560), (0.17, 1180)], True)
    y = (tri(f) + 0.25 * square(f, duty=0.25)) * decay(0.17, 0.075, 0.003)
    return mix(0.24, (lp(y, 4200), 0.8), (woosh(0.2, 900, 3300, 1900, 1.2, 0.4, 1.5, 'dj'), 0.5), (sine(sweep(0.1, 1500, 2500)) * decay(0.1, 0.03), 0.16, 0.05))


@sfx('land', 'move', vary=0.06, takes=2)
def land(k):
    return mix(0.17, (thump(0.12, (175 - 14 * k, 72), 0.026), 0.8), (puff(0.09, 620 + 120 * k, 0.017, f'ld{k}', 0.7), 1.25), (puff(0.11, 2300, 0.026, f'le{k}', 0.6), 0.32, 0.008))


@sfx('step', 'step', vary=0.08, takes=4)
def step(k):
    """Heel, then the scuff of the toe."""
    f = (640, 760, 570, 700)[k]
    return mix(0.08, (puff(0.05, f, 0.009, f'sa{k}', 1.1), 1.0), (thump(0.04, (200 + 12 * k, 120), 0.009), 0.3), (puff(0.05, 2100 + 150 * k, 0.011, f'sb{k}', 0.8), 0.42, 0.019))


@sfx('dash', 'move', vary=0.05, db=2)
def dash():
    return mix(0.34, (thump(0.14, (230, 80), 0.032), 0.8), (woosh(0.32, 2600, 1700, 380, 0.9, 0.1, 1.4, 'ds'), 1.1), (woosh(0.22, 5600, 4400, 2200, 0.9, 0.12, 1.7, 'ds2', 'white'), 0.2), (sine(sweep(0.16, 520, 190)) * decay(0.16, 0.05), 0.3))


@sfx('slide', 'move', vary=0.05)
def slide():
    d = 0.48
    f = curve(d, [(0, 2100), (0.1, 1500), (d, 620)], True)
    grain = 0.7 + 0.3 * lp(noise(d, 'slg'), 60) * 8
    return (bp(noise(d, 'sli'), f, 1.0) + 0.3 * bp(noise(d, 'sli2'), f * 2.4, 1.5)) * grain * ar(d, 0.02, 0.26) * 2


@sfx('skid', 'move', vary=0.05, db=2)
def skid():
    """Rubber on a polished floor: a stick-slip squeal that breaks up as it stops."""
    d = 0.42
    r = rng('skid')
    wob = lp(r.standard_normal(n(d)), 38) * 12
    f = curve(d, [(0, 980), (0.06, 1240), (0.3, 1090), (d, 820)], True) * (1 + 0.035 * wob)
    sq = saw(f) + 0.5 * saw(f * 1.503)
    y = bp(sq, 2400, 1.1) + 0.6 * bp(sq, 1200, 2)
    am = 0.55 + 0.45 * np.clip(lp(r.standard_normal(n(d)), 70) * 14, -1, 1)
    return mix(d, (y * am * ar(d, 0.012, 0.13), 0.7), (puff(d, 1300, 0.18, 'sk', 0.8, 0.01), 0.45))


@sfx('bounce', 'move', vary=0.05, db=1)
def bounce():
    f = curve(0.17, [(0, 210), (0.03, 330), (0.17, 215)], True)
    return mix(0.2, (sine(f) * decay(0.17, 0.05, 0.002), 1.0), (sine(f * 2.02) * decay(0.17, 0.022, 0.001), 0.4), (click(1500, 0.01, 'bo'), 0.5))


@sfx('boing', 'move', vary=0.04, db=3)
def boing():
    """Jaw harp: one held low string while the mouth sweeps its overtones."""
    d = 0.62
    x = tt(d)
    f = 118 * (1 + 0.09 * np.exp(-x / 0.05)) * (1 + 0.012 * np.sin(2 * np.pi * 8 * x))
    s = square(f, duty=0.12) + 0.6 * saw(f)
    sweepf = 900 + 850 * np.exp(-x / 0.35) * np.cos(2 * np.pi * (3.2 * x + 6.5 * x * x)) + 350 * np.exp(-x / 0.2)
    y = bp(s, sweepf, 7) * 1.4 + 0.35 * bp(s, sweepf * 2.2, 8) + 0.3 * lp(s, 260)
    return mix(d, (y * decay(d, 0.2, 0.002), 1.0), (click(2300, 0.008, 'bg'), 0.35))


@sfx('spring', 'move', vary=0.04, db=2)
def spring():
    """Coil let go: a wave running back and forth through the metal, each lap lower and later."""
    d = 0.6
    x = tt(d)
    wob = np.cumsum(curve(d, [(0, 34), (d, 13)])) / SR
    f = curve(d, [(0, 340), (0.07, 620), (d, 430)], True) * (1 + 0.2 * np.exp(-x / 0.25) * np.sin(2 * np.pi * wob))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR + 1.7 * np.exp(-x / 0.18) * np.sin(2 * np.pi * np.cumsum(f * 2.76) / SR))
    return mix(d, (y * decay(d, 0.17, 0.002), 0.9), (modal(0.25, ratios(1380, [1, 1.9, 3.1], [1, 0.6, 0.3], [0.05, 0.03, 0.02]), 'spr'), 0.3), (thump(0.08, (240, 120), 0.02), 0.5))


@sfx('flap', 'move', vary=0.07, takes=2)
def flap(k):
    def beat(s, g):
        return mix(0.12, (lp(noise(0.11, s), curve(0.11, [(0, 500), (0.03, 1500), (0.11, 350)], True), 1.1) * bump(0.11, 0.28, 1.3) * 2.6, g), (thump(0.08, (150, 85), 0.022), 0.6 * g))
    return mix(0.24, (beat(f'f{k}a', 0.7), 0.8), (beat(f'f{k}b', 1.0), 1.0, 0.085 + 0.01 * k))


@sfx('splash', 'impact', vary=0.05, db=0.5)
def splash():
    d = 0.95
    slap = mix(0.2, (thump(0.2, (150, 58), 0.05), 1.1), (puff(0.12, 1200, 0.028, 'spl', 0.5), 1.0))
    sheet = bp(noise(d, 'spl2'), curve(d, [(0, 900), (0.08, 3000), (d, 1300)], True), 0.6) * decay(d, 0.16, 0.03) * 2.2
    fizz = hp(noise(d, 'spl3'), 4200) * decay(d, 0.2, 0.06) * 0.7
    return mix(d, (slap, 1.0), (sheet, 0.85, 0.01), (fizz, 0.35, 0.03), (water(d, 'sp', 46, 380, 1900, 0.4), 0.5, 0.06))


@sfx('splash_small', 'move', vary=0.07, db=1, takes=2)
def splash_small(k):
    d = 0.36
    return mix(d, (puff(0.16, 1900 + 300 * k, 0.034, f'ss{k}', 0.6, 0.004), 0.8), (thump(0.1, (230, 120), 0.025), 0.5), (water(d, f'ss{k}', 12, 600, 2100, 0.16), 0.75, 0.02))


@sfx('dive', 'move', vary=0.04, db=3)
def dive():
    d = 0.75
    air = woosh(0.13, 1900, 1200, 600, 1.1, 0.6, 1.4, 'dv')
    under = lp(noise(0.55, 'dv2', 'pink'), curve(0.55, [(0, 2600), (0.12, 500), (0.55, 260)], True), 1.4) * decay(0.55, 0.16, 0.004) * 2.4
    return mix(d, (air, 0.7), (thump(0.24, (170, 52), 0.07), 1.2, 0.09), (under, 1.0, 0.09), (water(0.55, 'dv', 20, 190, 700, 0.3, 0.035, 1.1), 0.8, 0.15))


@sfx('climb', 'move', vary=0.07, db=-2, takes=2)
def climb(k):
    grip = mix(0.1, (puff(0.07, 1100 + 200 * k, 0.014, f'cg{k}', 0.9, 0.004), 0.8), (modal(0.09, ratios(330 + 40 * k, [1, 2.1, 3.7], [1, 0.5, 0.3], [0.022, 0.014, 0.008]), f'cg{k}'), 0.7))
    creak = bp(saw(curve(0.09, [(0, 160), (0.09, 230)])), 1300, 4) * ar(0.09, 0.02, 0.04)
    return mix(0.23, (grip, 0.7), (creak, 0.3, 0.05), (grip[::1] * 1.0, 0.9, 0.12))


@sfx('teleport', 'move', vary=0.03, db=3)
def teleport():
    d = 0.55
    up = curve(0.26, [(0, 180), (0.26, 2300)], True)
    ring = sine(up) * sine(up * 1.41) * bump(0.26, 0.85, 1.2)
    dn = curve(0.26, [(0, 2500), (0.26, 420)], True)
    out = fm(0.26, dn, 0.5, 2.5 * decay(0.26, 0.1)) * decay(0.26, 0.08, 0.001)
    glit = sum((mix(d, (bell(0.16, midi(m), 0.05, 0.4, m), 0.22, 0.25 + i * 0.03)) for i, m in enumerate((96, 103, 91, 108))), np.zeros(n(d)))
    return mix(d, (ring, 0.7), (woosh(0.27, 400, 5000, 6000, 1.3, 0.92, 2, 'tp'), 0.4), (out, 0.6, 0.255), (thump(0.1, (260, 120), 0.03), 0.4, 0.255), (glit, 1.0))


@sfx('fall_scream', 'creature', vary=0.06, db=-1, takes=3)
def fall_scream(k):
    """Comic exit: a yelp that shrinks into the distance."""
    d = (1.15, 1.0, 1.2)[k]
    base = (520, 390, 640)[k]
    f0 = [(0, base * 0.8), (0.07, base * 1.3), (d * 0.35, base * 1.18), (d, base * 0.42)]
    y = voice(d, f0, [(0, 'E'), (0.08, 'a'), (d * 0.6, 'a'), (d, 'o')], size=(1.18, 1.02, 1.3)[k], bw=(220, 240, 300), seed=f'fs{k}', breath=0.07, vib=(0.022, 7.5), jitter=0.012)
    y = norm(y) * curve(d, [(0, 0.7), (0.06, 1), (d * 0.45, 0.75), (d, 0.06)]) * ar(d, 0.008, 0.12)
    return room(lp(y, curve(d, [(0, 7000), (d * 0.4, 5000), (d, 1100)], True)), 0.16, 0.24, seed='pit')


@sfx('respawn', 'move', vary=0.02, db=3)
def respawn():
    d = 0.62
    notes = (67, 72, 76, 79, 84)
    arp = sum((mix(d, (tri(midi(m), 0.12) * decay(0.12, 0.04, 0.003), 0.5, i * 0.05), (bell(0.2, midi(m + 12), 0.06, 0.4, m), 0.3, i * 0.05)) for i, m in enumerate(notes)), np.zeros(n(d)))
    pop = mix(0.12, (sine(sweep(0.08, 380, 1150, 0.7)) * decay(0.08, 0.024), 1.0), (click(2200, 0.008, 'rp'), 0.5))
    return mix(d, (arp, 0.8), (woosh(0.3, 500, 3400, 4500, 1.3, 0.9, 1.8, 'rs'), 0.35), (pop, 0.8, 0.27))
