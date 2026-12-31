"""Console-era blips and the drum kit for the rhythm games."""
import numpy as np
from dsp import *
from registry import sfx
import sf

FRAME = SR // 60


def chip(d, pitch, duty=0.5, vol=None, slide=None):
    """Pulse channel as an 8-bit console plays it: pitch and a 16-step volume change only once per 60 Hz frame."""
    k = n(d)
    fr = np.arange(k) // FRAME
    f = np.array([pitch(i / 60) for i in range(fr[-1] + 1)], float)[fr]
    v = np.array([(vol(i / 60) if vol else 1 - i / 60 / d) for i in range(fr[-1] + 1)])
    v = np.round(np.clip(v, 0, 1) * 15)[fr] / 15
    y = square(f, duty=duty) * lp(v, 900)
    return lp(y, 11000) * ar(d, 0.001, 0.004)


def lfsr(d, rate, vol, short=False, seed=1):
    """Noise channel: a shift register clocked at rate(t)."""
    k = n(d)
    out = np.empty(k)
    reg, ph, bit = seed, 0.0, 1.0
    for i in range(k):
        if i % FRAME == 0:
            r = rate(i / SR) / SR; v = round(max(0.0, min(1.0, vol(i / SR))) * 15) / 15
        ph += r
        while ph >= 1:
            ph -= 1
            fb = (reg ^ (reg >> (6 if short else 1))) & 1
            reg = (reg >> 1) | (fb << 14)
            bit = 1.0 if reg & 1 else -1.0
        out[i] = bit * v
    return lp(out, 11000)


@sfx('retro_jump', 'retro', vary=0)
def retro_jump():
    return chip(0.24, lambda t: 230 * 2 ** (t * 7.2) if t > 0.03 else 300, 0.5, lambda t: 1 - t / 0.26)


@sfx('retro_coin', 'retro', vary=0)
def retro_coin():
    return chip(0.42, lambda t: midi(83) if t < 0.066 else midi(88), 0.5, lambda t: 1 if t < 0.07 else 1 - (t - 0.07) / 0.36)


@sfx('retro_hit', 'retro', vary=0.03, db=1)
def retro_hit():
    return mix(0.17, (lfsr(0.16, lambda t: 5200 - 24000 * t, lambda t: 1 - t / 0.16), 0.6), (chip(0.15, lambda t: 330 * 2 ** (-t * 11), 0.25), 0.55))


@sfx('retro_shoot', 'retro', vary=0.02, db=-1)
def retro_shoot():
    return chip(0.17, lambda t: 1500 * 2 ** (-t * 15), 0.25, lambda t: 1 - t / 0.18)


@sfx('retro_boom', 'retro', vary=0.03, db=4)
def retro_boom():
    return mix(0.62, (lfsr(0.6, lambda t: max(500, 4200 * 2 ** (-t * 6)), lambda t: (1 - t / 0.6) ** 1.4), 0.9), (chip(0.2, lambda t: 160 * 2 ** (-t * 9), 0.5), 0.5))


@sfx('retro_up', 'retro', vary=0, db=1)
def retro_up():
    seq = [midi(m) for m in (67, 71, 74, 79, 83, 86, 91)]
    return chip(0.56, lambda t: seq[min(6, int(t / 0.05))], 0.25, lambda t: 1 if t < 0.35 else 1 - (t - 0.35) / 0.21)


@sfx('retro_down', 'retro', vary=0, db=1)
def retro_down():
    seq = [midi(m) for m in (72, 71, 70, 69, 65, 62, 58)]
    return chip(0.62, lambda t: seq[min(6, int(t / 0.07))] * (1 + 0.012 * (int(t * 30) % 2)), 0.5, lambda t: 1 if t < 0.42 else 1 - (t - 0.42) / 0.2)


@sfx('retro_blip', 'retro', vary=0, db=-3)
def retro_blip():
    return chip(0.05, lambda t: 1046, 0.25, lambda t: 1 - t / 0.06)


# ---------------------------------------------------------------- drums

@sfx('kick', 'drum', vary=0)
def kick():
    return mix(0.3, (sat(thump(0.28, (210, 52), 0.08, 0.02), 1.6), 1.0), (click(2600, 0.008, 'kk'), 0.9), (puff(0.05, 520, 0.012, 'kk', 0.8), 1.0))


@sfx('snare', 'drum', vary=0, db=-1)
def snare():
    body = modal(0.16, [(186, 1, 0.04), (331, 0.7, 0.028), (512, 0.3, 0.015)], 'sn')
    wires = hp(noise(0.24, 'sn'), 1500) * decay(0.24, 0.055, 0.0008)
    return room(mix(0.26, (body, 0.8), (wires, 1.5), (thump(0.08, (300, 170), 0.02), 0.6), (click(3500, 0.006, 'sn'), 0.6)), 0.12, 0.14)


def metal(d, tau, seed, lo=6500):
    """Six detuned squares through a high-pass, the classic analogue recipe for cymbals."""
    y = sum(square(f, d, 0.5, i * 0.17) for i, f in enumerate((2050, 3070, 3690, 4270, 5270, 8000))) / 6
    return hp(hp(y + noise(d, seed) * 0.9, lo), lo) * decay(d, tau, 0.0005)


@sfx('hat', 'drum', vary=0, db=-8)
def hat():
    return metal(0.09, 0.018, 'ht')


@sfx('clap', 'drum', vary=0, db=-1.5)
def clap():
    y = np.zeros(n(0.24))
    for at, g in ((0, 0.6), (0.0105, 0.7), (0.0215, 1.0)):
        y += mix(0.24, (bp(noise(0.03, ('cp', at)), 1250, 1.3) * decay(0.03, 0.005, 0.0003), 3 * g, at))
    return mix(0.24, (y, 1.0), (bp(noise(0.21, 'cpt'), 1150, 0.9) * decay(0.21, 0.042, 0.001), 1.5, 0.022))


@sfx('tom', 'drum', vary=0)
def tom():
    return mix(0.36, (sine(curve(0.36, [(0, 190), (0.05, 128), (0.36, 104)], True)) * decay(0.36, 0.1, 0.001), 1.2), (sine(curve(0.2, [(0, 330), (0.2, 205)], True)) * decay(0.2, 0.04), 0.35), (puff(0.05, 1200, 0.01, 'tm', 0.6), 0.6))


@sfx('cowbell', 'drum', vary=0, db=-3)
def cowbell():
    y = bp(square(562, 0.26, 0.5) + 0.9 * square(845, 0.26, 0.5), 2000, 0.8)
    return mix(0.26, (y * (0.6 * decay(0.26, 0.016, 0.0006) + 0.5 * decay(0.26, 0.075, 0.0006)), 1.0), (click(3200, 0.006, 'cw'), 0.5))
