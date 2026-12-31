"""Interface sounds: the knobs, latches and cardboard props of a sixties television studio. Everything here sits in C major."""
import numpy as np
from dsp import *
from registry import sfx
import sf


def key_tick(f, seed, body=0.5):
    """A small Bakelite key: contact, then the hollow of the cap."""
    return mix(0.09, (click(f * 2.1, 0.008, seed), 0.8), (modal(0.07, ratios(f, [1, 2.3, 3.9], [1, 0.5, 0.25], [0.012, 0.007, 0.004]), seed), body), (thump(0.05, (260, 170), 0.012, 0.006), 0.5))


@sfx('ui_tap', 'ui')
def ui_tap():
    return mix(0.1, (key_tick(1350, 'tap'), 1.0), (sine(sweep(0.06, 780, 640)) * decay(0.06, 0.014), 0.45))


@sfx('ui_move', 'ui', db=-3)
def ui_move():
    return mix(0.06, (modal(0.05, ratios(1900, [1, 2.4], [1, 0.4], [0.008, 0.004]), 'mv'), 0.8), (click(4200, 0.006, 'mv'), 0.35))


@sfx('ui_confirm', 'ui_loud', vary=0)
def ui_confirm():
    a, b = mallet(0.3, midi(79), 0.09, 0.9, 'c1'), mallet(0.4, midi(84), 0.14, 0.9, 'c2')
    return room(mix(0.42, (key_tick(1500, 'cf'), 0.4), (a, 0.75), (b, 1.0, 0.075), (bell(0.3, midi(96), 0.1, 0.4), 0.16, 0.075)), 0.1, 0.12)


@sfx('ui_back', 'ui', vary=0, db=1)
def ui_back():
    return mix(0.26, (key_tick(1000, 'bk'), 0.5), (mallet(0.2, midi(79), 0.05, 0.6, 'b1'), 0.8), (mallet(0.24, midi(72), 0.08, 0.5, 'b2'), 0.9, 0.06))


@sfx('ui_error', 'ui_loud', vary=0, db=-1)
def ui_error():
    def bup(f):
        return lp(square(sweep(0.09, f, f * 0.94), duty=0.35) + square(f * 1.012, 0.09, 0.4), sweep(0.09, 1500, 500), 1.1) * ar(0.09, 0.003, 0.03)
    return mix(0.24, (bup(196), 0.6), (bup(175), 0.6, 0.115), (thump(0.08, (190, 90), 0.02), 0.5), (thump(0.08, (170, 80), 0.02), 0.5, 0.115))


@sfx('ui_open', 'ui', db=1.5)
def ui_open():
    return mix(0.28, (woosh(0.2, 500, 2600, 3200, 1.3, 0.7, 1.6, 'op'), 0.7), (sine(sweep(0.1, 360, 760, 0.6)) * decay(0.1, 0.028), 0.55, 0.11), (click(2400, 0.01, 'op'), 0.4, 0.11))


@sfx('ui_close', 'ui', db=1)
def ui_close():
    return mix(0.24, (woosh(0.17, 2600, 1500, 420, 1.3, 0.25, 1.6, 'cl'), 0.7), (sine(sweep(0.09, 620, 300, 0.6)) * decay(0.09, 0.024), 0.55, 0.09), (thump(0.08, (220, 110), 0.018), 0.5, 0.11))


@sfx('ui_toggle', 'ui', db=2)
def ui_toggle():
    a = mix(0.05, (click(3100, 0.006, 'ta'), 0.7), (modal(0.04, ratios(1700, [1, 1.7, 3.1], [1, 0.6, 0.3], [0.007, 0.005, 0.003]), 'ta'), 0.8))
    b = mix(0.09, (click(2100, 0.008, 'tb'), 0.7), (modal(0.07, ratios(980, [1, 1.9, 3.4], [1, 0.5, 0.3], [0.014, 0.008, 0.004]), 'tb'), 1.0), (thump(0.05, (300, 160), 0.012), 0.7))
    return mix(0.13, (a, 0.55), (b, 1.0, 0.03))


@sfx('ui_type', 'ui', db=-2, vary=0.06, takes=3)
def ui_type(k):
    f = (1550, 1710, 1420)[k]
    return mix(0.09, (key_tick(f, f'ty{k}', 0.7), 1.0), (puff(0.05, 5200, 0.007, f'ty{k}'), 0.2, 0.002), (key_tick(f * 0.7, f'tu{k}', 0.4), 0.22, 0.042))


@sfx('ui_lock', 'ui_loud', vary=0.01)
def ui_lock():
    latch = mix(0.12, (click(2600, 0.01, 'lk'), 0.6), (modal(0.1, ratios(1250, [1, 1.62, 2.7, 4.2], [1, 0.7, 0.45, 0.3], [0.018, 0.013, 0.009, 0.006]), 'lk'), 0.7))
    return mix(0.32, (latch, 0.6), (latch[::1] * 1.0, 1.0, 0.055), (thump(0.16, (210, 82), 0.04), 1.1, 0.055), (mallet(0.24, midi(72), 0.09, 0.4), 0.45, 0.06))


@sfx('join', 'ui_loud', vary=0, db=2.5)
def join():
    pop = mix(0.1, (sine(sweep(0.06, 320, 980, 0.8)) * decay(0.06, 0.018), 1.0), (click(1800, 0.008, 'jn'), 0.6))
    v = sf.play([{'prog': sf.VIBES, 'notes': sf.notes([(0, 0.5, 72), (0.075, 0.5, 76), (0.15, 0.5, 79), (0.225, 0.6, 84)], 112)},
                 {'prog': sf.GLOCK, 'notes': sf.notes([(0.225, 0.5, 96)], 70)}], 0.85)
    return mix(0.8, (pop, 0.75), (norm(v) * ar(0.85, 0.001, 0.35), 0.9, 0.035))


@sfx('leave', 'ui_loud', vary=0, db=-1)
def leave():
    v = sf.play([{'prog': sf.VIBES, 'notes': sf.notes([(0, 0.4, 79), (0.1, 0.5, 72)], 100)}], 0.6)
    return mix(0.55, (norm(v) * ar(0.6, 0.001, 0.3), 0.8), (woosh(0.3, 1700, 900, 300, 1.2, 0.2, 1.5, 'lv'), 0.35, 0.08), (thump(0.1, (260, 110), 0.025), 0.4, 0.1))


@sfx('ready', 'ui_loud', vary=0, db=3)
def ready():
    v = sf.play([{'prog': sf.VIBES, 'notes': sf.notes([(0, 0.6, [79, 84, 88])], 118)}, {'prog': sf.GLOCK, 'notes': sf.notes([(0, 0.5, 91)], 74)}], 0.7)
    slap = mix(0.18, (thump(0.18, (230, 88), 0.04), 1.0), (puff(0.05, 1500, 0.012, 'rd'), 0.8))
    return mix(0.62, (slap, 0.85), (norm(v) * ar(0.7, 0.001, 0.4), 0.8, 0.018))


@sfx('vote', 'ui_loud', vary=0.02, db=1)
def vote():
    paper = hp(noise(0.1, 'vt'), 2600) * bump(0.1, 0.75, 1.5) * 1.1
    return mix(0.36, (paper, 0.45), (thump(0.14, (240, 120), 0.03), 0.9, 0.085), (modal(0.1, ratios(640, [1, 1.7, 2.6], [1, 0.6, 0.3], [0.022, 0.014, 0.008]), 'vt'), 0.6, 0.085), (bell(0.26, midi(88), 0.1, 0.5), 0.4, 0.1))


@sfx('channel_flip', 'flow', vary=0.02, db=-3)
def channel_flip():
    """Tuner knob: clunk, a slice of static with a station whistling past, clunk."""
    knob = mix(0.08, (click(1900, 0.01, 'cf'), 0.8), (modal(0.07, ratios(820, [1, 1.51, 2.35, 3.6], [1, 0.8, 0.5, 0.3], [0.014, 0.011, 0.008, 0.005]), 'cf'), 0.9), (thump(0.08, (240, 105), 0.02), 0.9))
    r = rng('flip')
    gate = np.repeat(r.uniform(0.35, 1.0, 60), n(0.19) // 60 + 1)[:n(0.19)]
    hiss = (hp(noise(0.19, 'cf1'), 1400) * 0.9 + bp(noise(0.19, 'cf2'), 3600, 1.2)) * gate * ar(0.19, 0.004, 0.02)
    whistle = sine(curve(0.19, [(0, 3400), (0.08, 900), (0.13, 1900), (0.19, 700)], True)) * ar(0.19, 0.02, 0.05)
    return mix(0.34, (knob, 0.9), (hiss, 0.5, 0.045), (whistle, 0.16, 0.05), (knob, 1.0, 0.225))


@sfx('static_burst', 'flow', vary=0.05, db=-5)
def static_burst():
    d = 0.38
    r = rng('static')
    steps = np.repeat(r.uniform(0.25, 1.0, 120), n(d) // 120 + 1)[:n(d)]
    crack = np.zeros(n(d)); crack[r.integers(0, n(d), 50)] = r.uniform(-1, 1, 50) * 3
    hum = lp(square(60, d, 0.2), 900) * 0.25
    return ((hp(noise(d, 'st'), 1100) + 0.5 * bp(noise(d, 'st2'), 2600, 0.8)) * steps + bp(crack, 2800, 1.2) + hum * 0.3) * ar(d, 0.004, 0.09)


@sfx('tv_on', 'flow', vary=0, db=-2)
def tv_on():
    """Mains switch, degaussing coil, then the tube warming up into a chord."""
    d = 0.95
    clunk = mix(0.2, (click(1500, 0.012, 'on'), 0.7), (thump(0.2, (170, 60), 0.05), 1.2), (modal(0.12, ratios(540, [1, 1.7, 2.9], [1, 0.6, 0.4], [0.03, 0.02, 0.01]), 'on'), 0.6))
    gauss = lp(saw(curve(0.5, [(0, 98), (0.5, 60)], True)), sweep(0.5, 1400, 160), 1.6) * decay(0.5, 0.14, 0.006) * (1 + 0.5 * sine(27, 0.5))
    whine = sine(curve(0.55, [(0, 1800), (0.35, 9400), (0.55, 11000)], True)) * ar(0.55, 0.1, 0.3) * 0.12
    glow = sum(sine(midi(m), 0.65, 0.1 * m) for m in (60, 67, 72, 76, 79)) * bump(0.65, 0.45, 1.4) * 0.16
    zip_ = woosh(0.32, 300, 3800, 5200, 1.4, 0.8, 2, 'on')
    return mix(d, (clunk, 0.9), (gauss, 0.55, 0.03), (whine, 0.8, 0.1), (zip_, 0.35, 0.08), (glow, 0.9, 0.24), (bell(0.4, midi(96), 0.16, 0.5), 0.16, 0.42))


@sfx('tv_off', 'flow', vary=0, db=-3)
def tv_off():
    d = 0.62
    drop = sine(curve(0.4, [(0, 2600), (0.1, 900), (0.4, 70)], True)) * decay(0.4, 0.13, 0.004)
    crunch = hp(noise(0.1, 'of'), 1200) * decay(0.1, 0.022, 0.001)
    return mix(d, (click(1700, 0.012, 'of'), 0.8), (thump(0.2, (200, 70), 0.045), 0.9), (crunch, 0.5, 0.01), (drop, 0.75, 0.02), (sine(sweep(0.25, 9000, 12000)) * ar(0.25, 0.01, 0.2), 0.05, 0.02), (thump(0.12, (120, 60), 0.03), 0.6, 0.36))


@sfx('whoosh', 'flow', vary=0.06, db=-5)
def whoosh():
    return mix(0.36, (woosh(0.34, 350, 2100, 500, 1.0, 0.45, 2.0, 'w1'), 1.0), (woosh(0.3, 1500, 6200, 2200, 1.0, 0.5, 2.4, 'w2', 'white'), 0.22, 0.02))


@sfx('whoosh_big', 'flow', vary=0.04, db=-2)
def whoosh_big():
    d = 0.8
    low = lp(noise(d, 'wb', 'brown'), curve(d, [(0, 120), (0.4, 700), (d, 110)], True), 1.2) * bump(d, 0.5, 1.8) * 2.2
    return mix(d, (low, 0.9), (woosh(d, 220, 1500, 260, 0.9, 0.5, 2.0, 'wb1'), 1.0), (woosh(0.6, 1200, 5200, 1500, 0.9, 0.5, 2.6, 'wb2', 'white'), 0.25, 0.12))


@sfx('reveal', 'flow', vary=0, db=-1)
def reveal():
    """Curtain up: a short harp run into a bright open chord."""
    run = [60, 64, 67, 72, 76, 79, 84, 88]
    v = sf.play([{'prog': sf.HARP, 'notes': sf.notes([(i * 0.035, 0.5, m) for i, m in enumerate(run)], 100), 'vol': 110},
                 {'prog': sf.GLOCK, 'notes': sf.notes([(0.3, 0.8, [84, 91, 96])], 84)},
                 {'prog': sf.TREMOLO, 'notes': sf.notes([(0.28, 0.6, [60, 67, 76])], 80), 'vol': 90}], 1.15)
    return mix(1.1, (norm(v) * ar(1.15, 0.001, 0.5), 1.0), (woosh(0.34, 700, 4200, 5200, 1.1, 0.85, 2, 'rv'), 0.3), (thump(0.2, (160, 66), 0.05), 0.5, 0.3))


@sfx('stamp', 'impact', vary=0.03)
def stamp():
    """Rubber stamp on a desk: ink slap over a wooden knock."""
    desk = modal(0.2, [(165, 1, 0.04), (290, 0.7, 0.03), (515, 0.5, 0.02), (880, 0.3, 0.012)], 'sp')
    return mix(0.26, (puff(0.05, 1900, 0.01, 'sp', 0.6), 1.0), (thump(0.2, (200, 62), 0.045), 1.3), (desk, 0.8), (puff(0.08, 3800, 0.02, 'sp2'), 0.25, 0.012), (click(900, 0.01, 'spu'), 0.18, 0.15))


@sfx('peel', 'flow', vary=0.05, db=-5)
def peel():
    """Sticker coming off: stick-slip ticks that speed up, tearing noise, little pop at the end."""
    d = 0.42
    r = rng('peel')
    x = np.zeros(n(d)); p = 0.0
    while p < 0.33:
        x[n(p)] = r.uniform(0.5, 1.0) * r.choice([-1, 1])
        p += (0.0085 - 0.0165 * p) * r.uniform(0.6, 1.4) + 0.0008
    f = sweep(d, 1100, 3800)
    rip = bp(x, f, 1.4) * 9 + bp(noise(d, 'pl'), f * 1.3, 1.2) * curve(d, [(0, 0.15), (0.3, 1), (0.34, 0), (d, 0)]) * 1.1
    return mix(d, (rip * ar(d, 0.01, 0.06), 0.8), (sine(sweep(0.06, 500, 1200)) * decay(0.06, 0.016), 0.7, 0.34))
