"""Things hitting things. Each is transient + body + debris, with the material carried by the mode ratios."""
import numpy as np
from dsp import *
from registry import sfx
import sf


def shards(d, seed, count, lo, hi, tau, mode_tau=0.012, late=1.7, mat=(1, 1.83, 2.9)):
    """Debris: many little struck pieces, dense at the start."""
    r = rng(('shards', seed))
    y = np.zeros(n(d))
    for i in range(count):
        at = d * 0.8 * r.uniform(0, 1) ** late
        f = np.exp(r.uniform(np.log(lo), np.log(hi)))
        t = mode_tau * r.uniform(0.5, 1.7)
        b = modal(min(0.18, t * 7), ratios(f, mat, [1, 0.5, 0.25], [t, t * 0.6, t * 0.4]), f'{seed}{i}') * r.uniform(0.2, 1) * np.exp(-at / tau)
        k0 = n(at); k = min(len(b), len(y) - k0)
        if k > 0:
            y[k0:k0 + k] += b[:k]
    return y


@sfx('hit_soft', 'impact', vary=0.07, db=-2.5, takes=3)
def hit_soft(k):
    return mix(0.15, (thump(0.12, (220 + 15 * k, 92), 0.022), 0.8), (puff(0.08, 780 + 130 * k, 0.015, f'hs{k}', 0.7), 1.35), (puff(0.05, 2700, 0.009, f'ht{k}', 0.7), 0.4))


@sfx('hit_hard', 'impact', vary=0.06, db=1, takes=2)
def hit_hard(k):
    crack = sat(puff(0.09, 1700 + 300 * k, 0.018, f'hh{k}', 0.5) * 1.6, 2)
    y = mix(0.32, (thump(0.24, (240, 54), 0.05, 0.02), 1.05), (crack, 0.95), (puff(0.16, 560, 0.036, f'hi{k}', 0.6), 1.3), (modal(0.12, [(310, 1, 0.03), (520, 0.6, 0.02), (930, 0.4, 0.012)], f'hh{k}'), 0.4))
    return room(sat(y, 1.3), 0.12, 0.16)


@sfx('punch', 'impact', vary=0.07, takes=2)
def punch(k):
    """Kung-fu film: sleeve, then slap and gut."""
    at = 0.022  # any later and the hit would trail behind the picture
    return mix(0.28, (woosh(0.05, 900, 2600, 1500, 1.1, 0.6, 1.4, f'pu{k}'), 0.45), (puff(0.06, 2100 - 250 * k, 0.011, f'pv{k}', 0.55), 1.2, at), (thump(0.18, (270, 68), 0.036, 0.016), 0.95, at), (puff(0.1, 640, 0.026, f'pw{k}', 0.7), 1.4, at))


@sfx('bonk', 'impact', vary=0.05)
def bonk():
    """Coconut on a hollow head."""
    y = modal(0.24, ratios(395, [1, 1.51, 2.32, 3.9], [1, 0.55, 0.3, 0.14], [0.05, 0.03, 0.016, 0.008]), 'bk')
    glide = sine(sweep(0.18, 470, 360, 0.5)) * decay(0.18, 0.045, 0.001)
    return room(mix(0.27, (y, 0.9), (glide, 0.6), (click(1700, 0.01, 'bk'), 0.6), (thump(0.1, (190, 110), 0.022), 0.5)), 0.12, 0.12)


@sfx('squash', 'impact', vary=0.06, db=-1)
def squash():
    """Something soft made flat: a wet squeeze that ends lower than it began."""
    d = 0.32
    f = curve(d, [(0, 900), (0.05, 420), (0.18, 700), (d, 240)], True)
    wet = bp(noise(d, 'sq'), f, 3.5) * curve(d, [(0, 0.3), (0.03, 1), (0.1, 0.45), (0.17, 0.85), (d, 0)]) * 4
    sq = tri(curve(d, [(0, 480), (0.06, 210), (0.16, 330), (d, 120)], True)) * decay(d, 0.1, 0.004)
    return mix(d, (wet, 0.9), (sq, 0.55), (thump(0.18, (150, 55), 0.045), 0.9))


@sfx('clank', 'impact', vary=0.05, db=-0.5)
def clank():
    y = modal(0.5, ratios(742, [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.6], [1, 0.8, 0.7, 0.5, 0.5, 0.3, 0.25], [0.12, 0.1, 0.08, 0.07, 0.05, 0.04, 0.02]), 'cl')
    return mix(0.5, (y, 0.7), (click(3600, 0.01, 'cl'), 0.8), (thump(0.08, (300, 150), 0.02), 0.5))


@sfx('wood', 'impact', vary=0.06, db=-2, takes=2)
def wood(k):
    f = (430, 505)[k]
    return mix(0.18, (modal(0.16, ratios(f, [1, 1.78, 2.71, 4.6], [1, 0.6, 0.35, 0.15], [0.034, 0.022, 0.013, 0.006]), f'wd{k}'), 1.0), (click(2100, 0.008, f'wd{k}'), 0.5), (thump(0.08, (200, 120), 0.018), 0.45))


@sfx('glass_break', 'impact', vary=0.04, db=0.5)
def glass_break():
    d = 0.85
    crack = mix(0.08, (hp(noise(0.05, 'gb'), 2600) * decay(0.05, 0.009, 0.0004), 1.4), (thump(0.06, (400, 190), 0.012), 0.5))
    big = shards(0.5, 'gb1', 26, 1500, 5200, 0.2, 0.03, 2.0, (1, 2.32, 4.25))
    tinkle = shards(d, 'gb2', 44, 3000, 9500, 0.42, 0.022, 1.2, (1, 2.32, 3.6))
    return mix(d, (crack, 1.0), (big, 0.5, 0.004), (tinkle, 0.42, 0.03), (hp(noise(0.3, 'gb3'), 5000) * decay(0.3, 0.06, 0.002), 0.35))


@sfx('rock', 'impact', vary=0.06)
def rock():
    y = modal(0.2, ratios(268, [1, 1.62, 2.41, 3.3, 5.1], [1, 0.8, 0.6, 0.35, 0.2], [0.028, 0.02, 0.014, 0.009, 0.005]), 'rk')
    return mix(0.34, (y, 0.9), (thump(0.18, (190, 62), 0.04), 1.0), (puff(0.08, 1500, 0.014, 'rk', 0.6), 0.9), (shards(0.3, 'rk', 9, 700, 2400, 0.12, 0.008), 0.35, 0.05))


@sfx('crumble', 'impact', vary=0.05, db=-0.5)
def crumble():
    d = 0.9
    low = lp(noise(d, 'cr', 'brown'), 320) * curve(d, [(0, 0.2), (0.06, 1), (0.4, 0.7), (d, 0)]) * 2.2
    return mix(d, (shards(d, 'cr1', 60, 240, 1300, 0.6, 0.014, 1.1), 0.55), (shards(d, 'cr2', 70, 1200, 4200, 0.5, 0.006, 1.2), 0.28), (low, 0.8), (puff(d, 1800, 0.25, 'cr', 0.5, 0.03), 0.22))


@sfx('thud', 'impact', vary=0.05, db=0.5)
def thud():
    return room(mix(0.34, (thump(0.3, (140, 46), 0.065, 0.028), 1.1), (puff(0.14, 380, 0.036, 'td', 0.6), 1.9), (puff(0.05, 1300, 0.012, 'td2', 0.6), 0.75), (thump(0.08, (340, 170), 0.016), 0.6)), 0.1, 0.18)


@sfx('bump_car', 'impact', vary=0.05)
def bump_car():
    """Dodgem bumper: fat rubber, a rattle of bodywork."""
    rub = sine(curve(0.3, [(0, 165), (0.04, 105), (0.12, 135), (0.3, 80)], True)) * decay(0.3, 0.075, 0.002)
    rattle = modal(0.3, ratios(360, [1, 1.39, 2.2, 3.1, 4.7], [1, 0.8, 0.6, 0.5, 0.3], [0.05, 0.06, 0.04, 0.03, 0.02]), 'bc') * (1 + 0.5 * sine(43, 0.3))
    return mix(0.38, (rub, 1.2), (rattle, 0.45, 0.004), (puff(0.08, 850, 0.02, 'bc', 0.7), 1.0), (shards(0.2, 'bc', 5, 1500, 3000, 0.1, 0.012), 0.25, 0.05))


@sfx('ball_kick', 'impact', vary=0.05)
def ball_kick():
    return mix(0.24, (thump(0.17, (330, 96), 0.031, 0.014), 0.95), (puff(0.06, 1150, 0.011, 'bkk', 0.6), 1.5), (sine(sweep(0.16, 250, 175)) * decay(0.16, 0.04), 0.55), (puff(0.1, 3000, 0.022, 'bk2', 0.6), 0.14, 0.01))


@sfx('ball_wall', 'impact', vary=0.05, db=-1)
def ball_wall():
    y = mix(0.22, (thump(0.18, (240, 122), 0.036, 0.012), 1.1), (puff(0.04, 1100, 0.008, 'bw', 0.7), 0.9), (modal(0.16, [(172, 1, 0.04), (415, 0.4, 0.02)], 'bw'), 0.5))
    return room(y, 0.2, 0.2)


@sfx('ball_net', 'impact', vary=0.04, db=-2)
def ball_net():
    """The swish: cord dragging over leather."""
    d = 0.42
    f = curve(d, [(0, 1700), (0.12, 3900), (d, 2100)], True)
    r = rng('net')
    y = bp(noise(d, 'bn'), f, 0.9) * bump(d, 0.3, 1.5) * (0.75 + 0.25 * np.sign(lp(r.standard_normal(n(d)), 150))) * 2.4
    return mix(d, (y, 1.0), (thump(0.12, (150, 90), 0.03), 0.45, 0.02))


@sfx('pin_hit', 'impact', vary=0.05, db=1)
def pin_hit():
    """Bowling pins: one solid clack, then the rest tumbling."""
    r = rng('pins')
    y = np.zeros(n(0.75))
    for i in range(24):
        at = 0 if i < 2 else 0.6 * r.uniform(0, 1) ** 2.4
        f = r.uniform(620, 1250)
        c = mix(0.14, (modal(0.13, ratios(f, [1, 1.61, 2.58, 3.7], [1, 0.7, 0.4, 0.2], [0.022, 0.016, 0.01, 0.006]), i), 1.0), (click(2600, 0.007, i), 0.6))
        y += mix(0.75, (c, r.uniform(0.35, 1.0) * np.exp(-at / 0.45), at))
    return room(mix(0.8, (y, 0.7), (thump(0.24, (160, 58), 0.05), 0.9), (puff(0.12, 1100, 0.025, 'pn'), 0.4)), 0.18, 0.3)


@sfx('snow_hit', 'impact', vary=0.07, db=-2, takes=2)
def snow_hit(k):
    """Packed powder: a dull whump and a crunch of crystals."""
    r = rng(('snow', k))
    x = np.zeros(n(0.2)); i = (r.uniform(0, 1, 60) ** 1.8 * n(0.16)).astype(int); x[i] = r.uniform(-1, 1, 60)
    crunch = bp(x, 3400, 0.8) * 9 * decay(0.2, 0.06)
    return mix(0.24, (thump(0.1, (185, 84), 0.022), 0.6), (puff(0.12, 1100 + 200 * k, 0.026, f'sn{k}', 0.5, 0.002), 1.2), (crunch, 0.7))


@sfx('pop', 'item', vary=0.08, takes=3)
def pop(k):
    a = (420, 480, 370)[k]
    return mix(0.1, (sine(sweep(0.07, a, a * 2.9, 0.9)) * decay(0.07, 0.016, 0.0012), 1.0), (click(1900, 0.007, f'pp{k}'), 0.55))


@sfx('balloon_pop', 'impact', vary=0.05, db=1)
def balloon_pop():
    snap = sat(noise(0.05, 'bp') * decay(0.05, 0.007, 0.0002) * 5, 2)
    return room(mix(0.2, (snap, 1.0), (thump(0.1, (420, 120), 0.018, 0.008), 1.0), (bp(noise(0.12, 'bp2'), 1300, 0.6) * decay(0.12, 0.022), 1.3)), 0.2, 0.18)


@sfx('splat', 'impact', vary=0.06, takes=2)
def splat(k):
    d = 0.34
    r = rng(('splat', k))
    wet = lp(noise(d, f'st{k}'), curve(d, [(0, 5200), (0.05, 1300), (d, 380)], True), 1.8) * decay(d, 0.06, 0.001) * 2.6
    drops = sum((mix(d, (bubble(r.uniform(380, 1000), 0.06, 0.55, 0.016), r.uniform(0.15, 0.5), r.uniform(0.05, 0.24))) for _ in range(9)), np.zeros(n(d)))
    return mix(d, (wet, 1.0), (thump(0.14, (200, 72), 0.035), 1.0), (drops, 0.8), (puff(0.05, 2400, 0.008, f'sp{k}', 0.6), 0.5))
