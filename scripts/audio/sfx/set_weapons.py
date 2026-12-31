"""Weapons and hazards. Toy-sized: plenty of punch, nothing that sounds like the real article."""
import numpy as np
from dsp import *
from registry import sfx
from set_impacts import shards
import sf


def boom(d, seed, size=1.0):
    """Explosion: crack, a body whose filter closes, a sub drop, and rubble."""
    crack = sat(noise(0.09, (seed, 'c')) * decay(0.09, 0.018, 0.0004) * 5, 2)
    f = curve(d, [(0, 6500), (0.06, 2400), (d * 0.4, 700), (d, 180)], True)
    body = lp(noise(d, (seed, 'b')) + noise(d, (seed, 'p'), 'pink') * 0.6, f, 0.8) * decay(d, 0.24 * size, 0.004) * 3
    body = body * (1 + 0.35 * lp(noise(d, (seed, 'm')), 14) * 12)
    sub = sine(curve(d, [(0, 135 / size), (0.09, 62 / size), (d, 34)], True)) * decay(d, 0.2 * size, 0.003)
    return sat(mix(d, (crack, 0.9), (body, 1.5), (sub, 0.75), (shards(d, seed, int(26 * size), 260, 1800, 0.5, 0.01, 1.1), 0.22, 0.08)), 1.5)


@sfx('shoot', 'weapon', vary=0.06, db=-3)
def shoot():
    """Popgun."""
    return mix(0.2, (puff(0.05, 2300, 0.01, 'sh', 0.5), 1.1), (sine(sweep(0.14, 900, 170, 0.6)) * decay(0.14, 0.035, 0.0008), 0.9), (thump(0.1, (260, 95), 0.022), 0.8), (puff(0.12, 900, 0.03, 'sh2', 0.8), 0.35, 0.01))


@sfx('shoot_big', 'weapon', vary=0.05, db=0.5)
def shoot_big():
    y = mix(0.42, (sat(puff(0.1, 1500, 0.02, 'sb', 0.4) * 1.5, 2), 1.0), (sine(sweep(0.3, 460, 60, 0.45)) * decay(0.3, 0.06, 0.0008), 0.9), (lp(noise(0.35, 'sb2'), sweep(0.35, 4200, 380), 0.9) * decay(0.35, 0.075) * 2.2, 1.3))
    return room(sat(y, 1.4), 0.14, 0.22)


@sfx('laser', 'weapon', vary=0.05, db=-3)
def laser():
    d = 0.26
    f = curve(d, [(0, 2700), (0.05, 1300), (d, 260)], True)
    y = fm(d, f, 1.5, 1.6 * decay(d, 0.1)) + 0.4 * lp(saw(f * 0.5), 3500)
    return mix(d, (y * decay(d, 0.075, 0.001), 0.9), (click(4200, 0.008, 'lz'), 0.5))


@sfx('laser_charge', 'weapon', vary=0.02, db=-3)
def laser_charge():
    """Rises for about a second, so it doubles as the warning."""
    d = 1.0
    f = curve(d, [(0, 130), (d, 980)], True)
    trem = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 9), (d, 34)])) / SR)
    y = lp(saw(f) + saw(f * 1.007) + 0.5 * saw(f * 2.01), curve(d, [(0, 500), (d, 5200)], True), 1.6) * trem
    return mix(d, (y * curve(d, [(0, 0.15), (d * 0.85, 1), (d, 0.9)]) * ar(d, 0.03, 0.03), 0.5), (sine(f * 4) * bump(d, 0.9, 1.5), 0.12), (woosh(d, 400, 4800, 5200, 1.4, 0.95, 1.8, 'lc'), 0.3))


@sfx('zap', 'weapon', vary=0.06, db=-1.5)
def zap():
    """Electric shock: a mains buzz torn up by arcing."""
    d = 0.4
    r = rng('zap')
    arcs = np.repeat(r.choice([0.15, 0.5, 1.0], 52, p=[0.3, 0.3, 0.4]), n(d) // 52 + 1)[:n(d)]
    arcs = lp(arcs, 900)
    buzz = saw(118 * (1 + 0.03 * lp(r.standard_normal(n(d)), 40) * 12)) * 0.8
    x = np.zeros(n(d)); i = r.integers(0, n(d), 130); x[i] = r.uniform(-1, 1, 130) * 5
    y = (bp(buzz, 2100, 0.7) * 1.4 + hp(noise(d, 'zp'), 3000) * 0.55 + bp(x, 4200, 0.8)) * arcs
    return mix(d, (y * ar(d, 0.001, 0.1), 0.9), (sine(sweep(0.09, 3600, 700)) * decay(0.09, 0.025), 0.5), (thump(0.1, (200, 90), 0.02), 0.5))


@sfx('explosion', 'boom', vary=0.05)
def explosion():
    return boom(1.25, 'ex', 1.15)


@sfx('explosion_small', 'boom', vary=0.07, db=-3, takes=2)
def explosion_small(k):
    return boom(0.55, f'es{k}', 0.55)


@sfx('fuse', 'weapon', vary=0.04, db=-6)
def fuse():
    d = 0.85
    r = rng('fuse')
    x = np.zeros(n(d)); i = r.integers(0, n(d), 340); x[i] = r.uniform(-1, 1, 340) ** 3 * 6
    y = bp(x, 5200, 0.8) + bp(noise(d, 'fu'), 6800, 1.2) * (0.6 + 0.4 * lp(noise(d, 'fum'), 12) * 14)
    return y * ar(d, 0.03, 0.12)


@sfx('bomb_drop', 'weapon', vary=0.02, db=-3)
def bomb_drop():
    """The falling whistle. Ends where the bang belongs."""
    d = 0.95
    f = curve(d, [(0, 2250), (d * 0.3, 1950), (d, 560)], True) * (1 + 0.006 * np.sin(2 * np.pi * 7 * tt(d)))
    return mix(d, ((sine(f) + 0.12 * sine(f * 2)) * curve(d, [(0, 0.35), (d * 0.8, 1), (d, 0.85)]) * ar(d, 0.03, 0.03), 0.9), (bp(noise(d, 'bd'), f, 5) * curve(d, [(0, 0.2), (d, 1)]) * ar(d, 0.05, 0.03), 0.9))


@sfx('swing', 'weapon', vary=0.07, db=-4, takes=2)
def swing(k):
    return mix(0.26, (woosh(0.24, 420, 1900 + 350 * k, 560, 1.5, 0.45, 2.2, f'sw{k}'), 1.0), (woosh(0.2, 1500, 4700, 1800, 1.5, 0.5, 2.6, f'sx{k}', 'white'), 0.2, 0.02))


@sfx('arrow', 'weapon', vary=0.05, db=-2)
def arrow():
    """Bowstring and flight. What it hits makes its own sound."""
    tw = pluck(0.24, 172, 'aw', 0.8, 0.985) * decay(0.24, 0.05) + 0.4 * sine(172 * (1 + 0.03 * sine(27, 0.24))) * decay(0.24, 0.07)
    return mix(0.36, (tw, 0.9), (click(1900, 0.009, 'aw'), 0.6), (woosh(0.32, 3300, 4300, 1700, 2.2, 0.25, 1.4, 'aw'), 0.75, 0.012))


@sfx('cannon', 'boom', vary=0.05, db=-1)
def cannon():
    d = 0.8
    tube = modal(0.4, ratios(84, [1, 2.1, 3.3, 4.7], [1, 0.6, 0.4, 0.2], [0.13, 0.08, 0.05, 0.03]), 'cn')
    y = mix(d, (sat(noise(0.05, 'cn') * decay(0.05, 0.01) * 5, 2), 0.7), (sine(sweep(0.5, 180, 46, 0.4)) * decay(0.5, 0.11, 0.001), 0.95), (tube, 0.7), (lp(noise(0.7, 'cn2'), curve(0.7, [(0, 4200), (0.1, 1300), (0.7, 240)], True)) * decay(0.7, 0.14) * 2.6, 1.4))
    return room(sat(y, 1.4), 0.15, 0.32)


@sfx('reload', 'weapon', vary=0.03, db=-4)
def reload():
    def clack(f, s):
        return mix(0.09, (click(f * 2.6, 0.009, s), 0.8), (modal(0.08, ratios(f, [1, 1.52, 2.37, 3.8], [1, 0.8, 0.5, 0.3], [0.016, 0.012, 0.009, 0.005]), s), 0.9))
    return mix(0.36, (clack(1050, 'r1'), 0.7), (woosh(0.13, 1400, 2700, 1700, 1.8, 0.6, 1.4, 'rl'), 0.45, 0.06), (clack(820, 'r2'), 1.0, 0.2), (thump(0.1, (220, 110), 0.022), 0.7, 0.2))


@sfx('missile', 'weapon', vary=0.04, db=-1)
def missile():
    d = 0.95
    y = lp(noise(d, 'ms'), curve(d, [(0, 600), (0.1, 3800), (d, 900)], True), 1.0) * curve(d, [(0, 0.2), (0.07, 1), (d, 0.05)]) * 1.6
    hiss = bp(noise(d, 'ms2'), curve(d, [(0, 1800), (d, 4200)], True), 2.2) * bump(d, 0.3, 1.2) * 1.2
    return mix(d, (thump(0.25, (180, 60), 0.06), 0.9), (y, 0.9), (hiss, 0.45), (lp(saw(sweep(d, 92, 150)), 500) * decay(d, 0.3, 0.02), 0.3))


@sfx('shield', 'weapon', vary=0.03, db=-3)
def shield():
    d = 0.6
    ping = modal(d, ratios(523, [1, 1.5, 2.02, 3.01, 4.53], [1, 0.8, 0.6, 0.4, 0.2], [0.17, 0.15, 0.12, 0.08, 0.05]), 'sd', 0.004)
    return mix(d, (ping * (1 + 0.25 * sine(11, d)), 0.7), (woosh(0.22, 400, 2600, 1800, 1.4, 0.7, 1.6, 'sd'), 0.45), (thump(0.12, (210, 120), 0.03), 0.5))


@sfx('freeze', 'weapon', vary=0.03, db=-2)
def freeze():
    """Frost racing over glass, then a solid clunk of ice."""
    d = 0.75
    r = rng('fz')
    ice = np.zeros(n(d))
    for i in range(34):
        at = 0.4 * (i / 34) ** 0.7
        f = 1500 * 2 ** (i / 34 * 2.1) * r.uniform(0.9, 1.1)
        ice += mix(d, (bell(0.14, f, 0.03, 0.9, i), r.uniform(0.2, 0.5), at))
    lock = mix(0.3, (modal(0.28, ratios(1180, [1, 1.34, 1.87, 2.71], [1, 0.8, 0.6, 0.4], [0.09, 0.07, 0.05, 0.03]), 'fz'), 0.6), (thump(0.1, (260, 130), 0.025), 0.8), (click(3600, 0.012, 'fz'), 0.7))
    return mix(d, (ice, 0.55), (hp(noise(0.42, 'fz'), 5200) * bump(0.42, 0.8, 1.5), 0.35), (lock, 0.9, 0.4))


@sfx('burn', 'weapon', vary=0.05, db=-2)
def burn():
    d = 0.8
    r = rng('burn')
    x = np.zeros(n(d)); i = (r.uniform(0.05, 1, 46) * n(d) * 0.98).astype(int); x[i] = r.uniform(-1, 1, 46) * 5
    roar = lp(noise(d, 'bu', 'pink') * 2.4, curve(d, [(0, 300), (0.12, 1900), (d, 420)], True), 0.9) * (1 + 0.5 * lp(noise(d, 'bum'), 22) * 9)
    return mix(d, (roar * curve(d, [(0, 0), (0.09, 1), (0.3, 0.6), (d, 0)]), 1.1), (bp(x, 2700, 1.4), 0.5), (woosh(0.25, 300, 1500, 900, 1.0, 0.4, 1.5, 'bu'), 0.6))


@sfx('alarm', 'weapon', vary=0, db=-3)
def alarm():
    d = 0.84
    f = np.where((tt(d) % 0.28) < 0.14, 988.0, 740.0)
    f = signal_smooth(f)
    y = lp(square(f, duty=0.5) + 0.4 * square(f * 1.006, duty=0.3), 3600)
    gate = 1 - 0.75 * ((tt(d) % 0.14) > 0.115)
    return room(y * lp(gate, 200) * ar(d, 0.004, 0.04), 0.12, 0.16)


def signal_smooth(f, hz=120):
    """Rounds off stepped pitch so that jumps glide instead of clicking."""
    return lp(f - f[0], hz) + f[0]


@sfx('siren', 'weapon', vary=0, db=-3)
def siren():
    """Hand-cranked: winds up, hangs, winds down."""
    d = 1.5
    f = curve(d, [(0, 260), (0.55, 780), (0.8, 800), (d, 330)], True)
    y = saw(f) + 0.6 * square(f * 1.5, duty=0.4)
    y = bp(y, 1300, 0.7) + 0.5 * lp(y, 500)
    return room(y * ar(d, 0.12, 0.3), 0.18, 0.3)


@sfx('rumble', 'weapon', vary=0.04, db=-1)
def rumble():
    d = 1.15
    r = rng('rumble')
    y = lp(noise(d, 'ru', 'brown') * 2.5 + noise(d, 'ru2') * 0.4, 190, 0.9) * (1 + 0.7 * lp(r.standard_normal(n(d)), 11) * 9)
    # Small speakers cannot play the bottom octave, so a saturated copy supplies harmonics that imply it.
    grit = bp(sat(y * 2, 6), 420, 0.7)
    return mix(d, (y * ar(d, 0.12, 0.45), 1.2), (grit * ar(d, 0.12, 0.45), 1.5), (shards(d, 'ru', 26, 200, 900, 0.9, 0.012, 0.9), 0.2))


@sfx('spike', 'weapon', vary=0.04, db=-1.5)
def spike():
    """Blades out of the floor: spring release, steel on steel."""
    ring = modal(0.4, ratios(2150, [1, 1.41, 1.93, 2.77], [1, 0.8, 0.6, 0.4], [0.07, 0.06, 0.04, 0.03]), 'sk')
    scrape = bp(noise(0.1, 'skp'), sweep(0.1, 2100, 6800), 2.4) * bump(0.1, 0.8, 1.4) * 3
    return mix(0.42, (thump(0.12, (260, 90), 0.028), 0.9), (scrape, 0.8), (ring, 0.5, 0.07), (click(4800, 0.008, 'sk'), 0.7, 0.07))
