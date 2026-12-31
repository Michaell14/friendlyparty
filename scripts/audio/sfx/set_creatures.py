"""The studio audience and assorted livestock."""
import numpy as np
from dsp import *
from registry import sfx
from throat import voice, formants, glottis, crowd, tts, VOWELS
import sf


def claps(d, seed, people, rate=(3.6, 5.2), env=None, start=0.12):
    """Applause made the honest way: every person claps at their own tempo, with their own hands, at their own distance."""
    r = rng(('claps', seed))
    out = np.zeros(n(d))
    env = env if env is not None else np.ones(n(d))
    for p in range(people):
        f = r.uniform(850, 2300)
        far = r.uniform(0, 1)
        g = 0.25 + 0.75 * (1 - far)
        hand = []
        for v in range(3):
            c = bp(noise(0.05, (seed, p, v)), f * r.uniform(0.92, 1.08), r.uniform(1.1, 2.4)) * decay(0.05, r.uniform(0.004, 0.0085), 0.0004) * 4
            c += bp(noise(0.05, (seed, p, v, 'x')), f * 2.3, 1.2) * decay(0.05, 0.003, 0.0003) * (1.4 - far)
            hand.append(c)
        t = r.uniform(0, start) + r.uniform(0, 0.2)
        step = 1 / r.uniform(*rate)
        while t < d - 0.05:
            c = hand[r.integers(3)]
            i = n(t)
            out[i:i + len(c)] += c[:len(out) - i] * g * r.uniform(0.7, 1.0) * env[i]
            t += step * r.uniform(0.9, 1.1)
    return out / np.sqrt(people)


def hall(x, wet=0.2, size=0.45):
    return room(x, wet, size, 3800, 'hall')


@sfx('applause', 'crowd', vary=0.03, db=-1)
def applause():
    d = 2.1
    env = curve(d, [(0, 0.35), (0.25, 1), (1.2, 0.95), (d, 0.12)])
    y = norm(claps(d, 'ap', 46, env=env)) + 0.35 * norm(claps(d, 'ap2', 5, env=env))
    murmur = crowd(d, YAY, 7, 'apm', 0.5, (0.9, 1.1), far=1.0)
    return hall(mix(d, (y, 0.9), (norm(murmur) * env, 0.1)), 0.3, 0.4) [:n(d + 0.15)] * ar(d + 0.15, 0.01, 0.6)


YAY = [('jˈeɪːːː', True, 0.6), ('wˈuːːːː', True, 0.55), ('jˈɛːːæ', True, 0.62), ('wˈoʊːːː!', True, 0.6), ('jˈeɪːːːː!', True, 0.5), ('hˈeɪːː', True, 0.7)]
AWW = [('ˈɔːːːː', True, 0.5), ('ˈɔːːː…', True, 0.55), ('ˈɑːːːː', True, 0.55), ('əˈɔːːːː', True, 0.5)]
OOH = [('ˈuːːːː', True, 0.5), ('ˈuːːː!', True, 0.55), ('ˈuːːːːː', True, 0.5)]
BOO = [('bˈuːːːː', True, 0.5), ('bˈuːːːːː!', True, 0.5), ('bˈuːːː', True, 0.55)]
HAHA = [('hˈa hˈa hˈa hˈa', True, 1.15), ('hˈɑ hˈɑ hˈɑ hˈɑ hˈɑ', True, 1.25), ('hˈe hˈe hˈe hˈe', True, 1.2), ('hˈæ hˈæ hˈæ hˈæ', True, 1.1), ('ˈɑ hˈɑ hˈɑ hˈɑ', True, 1.1)]


def whistler(d, at, f=1900, seed='wst'):
    """Two fingers in the mouth, somewhere at the back."""
    g = curve(0.42, [(0, f * 0.75), (0.12, f * 1.35), (0.24, f * 0.95), (0.42, f * 1.5)], True)
    return mix(d, ((sine(g) + 0.4 * bp(noise(0.42, seed), g, 9)) * ar(0.42, 0.03, 0.12), 1.0, at))


@sfx('cheer', 'crowd', vary=0.03, takes=2)
def cheer(k):
    d = 1.5
    env = curve(d, [(0, 0.5), (0.12, 1), (0.7, 0.85), (d, 0.1)])
    y = norm(crowd(d, YAY, 26, f'ch{k}', 0.13, (0.95, 1.5), contour=[0.92, 1.05, 1.04, 0.96]))
    return hall(mix(d, (y * env, 1.0), (norm(claps(d, f'ch{k}', 16, env=env)), 0.3)), 0.18, 0.35)[:n(d + 0.15)] * ar(d + 0.15, 0.004, 0.55)


@sfx('cheer_big', 'crowd', vary=0.02, db=2)
def cheer_big():
    d = 2.35
    env = curve(d, [(0, 0.4), (0.18, 1), (1.3, 0.9), (d, 0.08)])
    y = norm(crowd(d, YAY, 44, 'cb', 0.16, (0.92, 1.55), contour=[0.9, 1.06, 1.08, 1.0]) + 0.85 * crowd(d, YAY, 34, 'cb2', 0.35, (0.92, 1.5), 0.5, contour=[0.95, 1.08, 1.02, 0.96]))
    roar = lp(noise(d, 'cbr', 'pink'), 1100, 0.8)
    return hall(mix(d, (y * env, 1.0), (norm(claps(d, 'cb', 34, env=env)), 0.32), (norm(roar) * env, 0.16), (whistler(d, 0.35), 0.1), (whistler(d, 1.05, 2150, 'w2'), 0.08)), 0.2, 0.5)[:n(d + 0.2)] * ar(d + 0.2, 0.004, 0.9)


@sfx('aww', 'crowd', vary=0.03, db=-1.5)
def aww():
    d = 1.2
    y = crowd(d, AWW, 22, 'aw', 0.07, (0.86, 1.2), contour=[1.02, 1.08, 0.98, 0.84, 0.76])
    return hall(y * curve(d, [(0, 0.8), (0.2, 1), (d, 0.15)]), 0.17, 0.32)[:n(d + 0.1)] * ar(d + 0.1, 0.01, 0.4)


@sfx('ooh', 'crowd', vary=0.03, db=-1)
def ooh():
    d = 1.15
    y = crowd(d, OOH, 22, 'oo', 0.07, (0.86, 1.22), contour=[0.88, 1.0, 1.16, 1.12, 0.92])
    return hall(y * curve(d, [(0, 0.6), (0.3, 1), (d, 0.15)]), 0.17, 0.32)[:n(d + 0.1)] * ar(d + 0.1, 0.01, 0.4)


@sfx('boo', 'crowd', vary=0.03, db=-1.5)
def boo():
    d = 1.35
    y = crowd(d, BOO, 22, 'bo', 0.13, (0.74, 1.0), contour=[1.05, 1.0, 0.95, 0.85])
    return hall(y * curve(d, [(0, 0.8), (0.2, 1), (d, 0.15)]), 0.17, 0.32)[:n(d + 0.1)] * ar(d + 0.1, 0.01, 0.4)


def chuckle(seed):
    """One person near the front: breathy 'ha's that slow down and sink."""
    r = rng(('chuckle', seed))
    size = r.uniform(0.95, 1.25)
    f = (150 if size < 1.08 else 270) * r.uniform(0.9, 1.15)
    y = np.zeros(n(1.5))
    t, step = 0.0, r.uniform(0.14, 0.18)
    for i in range(int(r.integers(5, 8))):
        L = step * 0.92
        v = voice(L, [(0, f * 1.16), (L * 0.4, f * 1.1), (L, f * 0.84)], [(0, 'uh'), (L * 0.3, 'ae' if seed % 2 else 'a'), (L, 'uh')], size, (seed, i), breath=0.3, bw=(130, 150, 220))
        h = formants(noise(L, ('hh', seed, i)), [(0, 'a'), (L, 'uh')], size, bw=(200, 200, 260)) * bump(L, 0.16, 1.4)
        y += mix(1.5, (norm(v) * bump(L, 0.4, 0.9), 1.0 - i * 0.09, t), (norm(h), 0.4, t))
        t += step; step *= 1.045; f *= 0.955
    return y


@sfx('laugh', 'crowd', vary=0.03, takes=2)
def laugh(k):
    d = 1.6
    far = crowd(d, HAHA, 16, f'la{k}', 0.14, (0.9, 1.35), contour=[1.12, 1.04, 0.95, 0.88])
    near = mix(d, *[(chuckle(k * 10 + i), g, at) for i, (g, at) in enumerate(((1.0, 0.0), (0.85, 0.05), (0.7, 0.13), (0.7, 0.03), (0.5, 0.22), (0.5, 0.09)))])
    env = curve(d, [(0, 0.9), (0.15, 1), (0.9, 0.85), (d, 0.1)])
    return hall(mix(d, (norm(far) * env, 0.6), (norm(near) * env, 1.0)), 0.16, 0.26)[:n(d + 0.05)] * ar(d + 0.05, 0.006, 0.45)


@sfx('gasp', 'crowd', vary=0.03)
def gasp():
    """Thirty people breathing in at once: unvoiced, so it is all moving formants on noise, with a few voiced squeaks."""
    d = 0.75
    r = rng('gasp')
    y = np.zeros(n(d))
    for i in range(18):
        L = r.uniform(0.34, 0.48)
        size = r.uniform(0.92, 1.25)
        breath = noise(L, ('gs', i)) * curve(L, [(0, 0.05), (L * 0.62, 1), (L * 0.8, 0.8), (L, 0)]) * 2
        v = formants(breath, [(0, 'uh'), (L * 0.5, 'a'), (L, 'ae')], size, bw=(160, 180, 260), gains=(0.7, 1.0, 0.9), extra=((4300, 0.5),))
        if i % 3 == 0:
            v = v + 0.10 * voice(L, [(0, 260 * size), (L * 0.6, 420 * size), (L, 470 * size)], [(0, 'uh'), (L, 'a')], size, ('gv', i), breath=0.3) * bump(L, 0.6, 1.5)
        y += mix(d, (v, r.uniform(0.4, 1.0), abs(r.normal(0, 0.035))))
    return hall(y, 0.22, 0.26)[:n(d)] * ar(d, 0.004, 0.25)


# ---------------------------------------------------------------- creatures

@sfx('sheep', 'creature', vary=0.08, db=-1)
def sheep():
    d = 0.85
    x = tt(d)
    trem = np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 7.5), (d, 9)])) / SR)
    f = curve(d, [(0, 270), (0.08, 345), (0.5, 320), (d, 255)], True) * (1 + 0.045 * trem)
    y = formants(glottis(f, 0.55, 0.012, 'sheep', 0.07), [(0, 'm'), (0.07, 'm'), (0.14, 'ae'), (d, 'E')], 1.05, bw=(150, 170, 220), gains=(0.9, 1.0, 0.55))
    return room(norm(y) * (0.68 + 0.32 * trem) * curve(d, [(0, 0), (0.05, 0.35), (0.14, 1), (0.55, 0.8), (d, 0)]), 0.08, 0.12)


@sfx('dog', 'creature', vary=0.08, db=0.5, takes=2)
def dog(k):
    def bark(L, f, s):
        f0 = [(0, f * 0.75), (0.025, f * 1.5), (L * 0.6, f * 1.1), (L, f * 0.55)]
        v = voice(L, f0, [(0, 'uh'), (0.03, 'a'), (L, 'o')], 0.98, s, breath=0.3, jitter=0.05)
        growl = 0.7 + 0.3 * np.sign(np.sin(2 * np.pi * f * 0.5 * tt(L)))
        return mix(L + 0.02, (norm(v) * growl * curve(L, [(0, 0), (0.012, 1), (L * 0.5, 0.8), (L, 0)]), 1.0), (thump(0.1, (200, 95), 0.03), 0.5), (puff(0.05, 1400, 0.01, s), 0.4))
    a = (285, 330)[k]
    return room(mix(0.46, (bark(0.13, a, f'dg{k}'), 0.9), (bark(0.15, a * 0.95, f'dh{k}'), 1.0, 0.24)), 0.12, 0.16)


@sfx('duck', 'creature', vary=0.08, takes=2)
def duck(k):
    def quack(L, f, s):
        f0 = curve(L, [(0, f), (0.03, f * 1.18), (L, f * 0.82)], True)
        src = glottis(f0, 0.35, 0.03, s, 0.05) + 0.4 * glottis(f0 * 0.5, 0.35, 0.03, s, 0)
        y = bp(src, curve(L, [(0, 900), (0.04, 1350), (L, 1050)], True), 5) * 1.3 + bp(src, 2600, 5) * 0.9 + bp(src, 3700, 7) * 0.35 + 0.15 * src
        return norm(y) * ar(L, 0.008, 0.05)
    f = (232, 262)[k]
    return mix(0.4, (quack(0.17, f, f'dk{k}'), 1.0), (quack(0.12, f * 0.96, f'dl{k}'), 0.75, 0.215))


@sfx('cat', 'creature', vary=0.08)
def cat():
    d = 0.72
    y = voice(d, [(0, 470), (0.12, 690), (0.34, 760), (0.55, 620), (d, 430)], [(0, 'm'), (0.07, 'i'), (0.24, 'a'), (0.45, 'a'), (0.62, 'u'), (d, 'm')], 1.32, 'cat', breath=0.06, vib=(0.012, 6), bw=(200, 220, 280), jitter=0.01)
    return room(norm(y) * curve(d, [(0, 0), (0.06, 0.45), (0.2, 1), (0.45, 0.85), (d, 0)]), 0.1, 0.14)


@sfx('cow', 'creature', vary=0.06)
def cow():
    d = 1.15
    y = voice(d, [(0, 102), (0.25, 142), (0.75, 148), (d, 96)], [(0, 'm'), (0.2, 'm'), (0.4, 'u'), (0.8, 'o'), (d, 'u')], 0.84, 'cow', breath=0.09, vib=(0.008, 4.5), jitter=0.02)
    return room(sat(norm(y), 1.4) * curve(d, [(0, 0), (0.12, 0.5), (0.4, 1), (0.85, 0.8), (d, 0)]), 0.1, 0.18)


@sfx('ghost', 'creature', vary=0.05, db=-1.5)
def ghost():
    d = 1.35
    f = curve(d, [(0, 300), (0.4, 560), (0.75, 520), (d, 290)], True) * (1 + 0.028 * np.sin(2 * np.pi * 5.8 * tt(d)))
    y = sine(f) + 0.22 * sine(2 * f) + 0.08 * sine(3 * f)
    second = sine(f * 1.007, ph=0.2)
    air = bp(noise(d, 'gh'), f * 2, 7) * 1.6
    return room(((y + 0.5 * second) * 0.6 + air * 0.5) * bump(d, 0.45, 0.9), 0.35, 0.5, seed='crypt')[:n(d + 0.15)] * ar(d + 0.15, 0.05, 0.3)


def growl(d, f0, path, size, seed, rasp=0.5):
    r = rng(seed)
    f = curve(d, f0, exp=True)
    src = glottis(f, 0.5, 0.05, seed, 0.25) + 0.8 * glottis(f * 0.5, 0.4, 0.05, (seed, 2), 0.1)
    y = formants(src, path, size, bw=(110, 140, 220), gains=(1.0, 0.8, 0.45))
    flut = 1 - rasp + rasp * np.clip(lp(r.standard_normal(n(d)), 34) * 12, -1, 1)
    return sat(norm(y) * flut * 1.3, 2.2)


@sfx('monster', 'creature', vary=0.06)
def monster():
    d = 0.95
    y = growl(d, [(0, 82), (0.2, 118), (0.6, 96), (d, 66)], [(0, 'u'), (0.2, 'A'), (0.6, 'er'), (d, 'uh')], 0.78, 'mon')
    return room(y * curve(d, [(0, 0), (0.08, 0.8), (0.35, 1), (d, 0)]), 0.14, 0.22)


@sfx('monster_big', 'boom', vary=0.04, db=-1)
def monster_big():
    d = 1.65
    a = growl(d, [(0, 58), (0.3, 132), (0.9, 104), (d, 44)], [(0, 'o'), (0.3, 'a'), (0.95, 'A'), (d, 'uh')], 0.62, 'mb1', 0.45)
    b = growl(d, [(0, 90), (0.3, 236), (0.9, 170), (d, 70)], [(0, 'u'), (0.3, 'ae'), (0.95, 'a'), (d, 'o')], 0.85, 'mb2', 0.6)
    air = lp(noise(d, 'mb'), curve(d, [(0, 300), (0.35, 2600), (d, 300)], True), 0.9)
    env = curve(d, [(0, 0), (0.1, 0.5), (0.3, 1), (0.95, 0.85), (d, 0)])
    return room(sat(mix(d, (a, 0.9), (b, 0.4), (air, 0.7), (thump(0.8, (90, 40), 0.3), 0.6, 0.12)) * env, 1.3), 0.2, 0.42, seed='cave')[:n(d + 0.15)] * ar(d + 0.15, 0.01, 0.35)


@sfx('robot', 'creature', vary=0.03, db=-2)
def robot():
    """Beep, boop, and a vowel that never passed quality control."""
    def syl(L, f, a, b, s):
        x = square(f, L, 0.3) + 0.5 * saw(f, L)
        y = formants(x, [(0, a), (L, b)], 1.0, bw=(60, 70, 90), gains=(1, 0.8, 0.5))
        return norm(y * (0.6 + 0.4 * sine(f * 0.5, L))) * ar(L, 0.004, 0.015)
    return mix(0.62, (syl(0.09, 330, 'i', 'i', 1), 0.7), (syl(0.09, 247, 'o', 'o', 2), 0.8, 0.11), (syl(0.09, 392, 'e', 'e', 3), 0.7, 0.22), (syl(0.24, 196, 'u', 'a', 4), 0.9, 0.34), (sine(1568, 0.05) * ar(0.05, 0.003, 0.02), 0.25, 0.57))


@sfx('magic', 'creature', vary=0.02, db=-3)
def magic():
    d = 0.95
    r = rng('magic')
    y = np.zeros(n(d))
    scale = [0, 2, 4, 7, 9]
    for i in range(20):
        m = 79 + 12 * (i // 8) + scale[i % 5]
        y += mix(d, (bell(0.3, midi(m) * r.uniform(0.997, 1.003), 0.09, 0.7, i), r.uniform(0.35, 0.8), 0.028 * i))
    return mix(d, (y, 0.8), (woosh(0.6, 900, 5200, 7000, 1.3, 0.7, 1.7, 'mg'), 0.3), (fm(0.6, sweep(0.6, 520, 1560), 2.0, 1.4 * decay(0.6, 0.25)) * bump(0.6, 0.4, 1.2), 0.12))


@sfx('sparkle', 'item', vary=0.05, db=-1.5)
def sparkle():
    d = 0.5
    r = rng('sparkle')
    y = np.zeros(n(d))
    for i in range(10):
        y += mix(d, (bell(0.2, midi(r.choice([96, 98, 100, 103, 105, 108, 110])), 0.055, 0.5, i), r.uniform(0.3, 0.9), i * 0.028 + r.uniform(0, 0.02)))
    return mix(d, (y, 1.0), (hp(noise(0.3, 'spk'), 7000) * bump(0.3, 0.4, 1.5), 0.1))


@sfx('heartbeat', 'creature', vary=0, db=-1)
def heartbeat():
    def beat(f, s):
        b = thump(0.17, (f * 1.9, f), 0.042, 0.02)
        return mix(0.18, (b, 1.2), (bp(sat(b * 2, 6), f * 4.2, 0.8), 1.6), (puff(0.05, 260, 0.014, s, 0.8), 0.6))
    return mix(0.46, (beat(58, 'h1'), 1.0), (beat(68, 'h2'), 0.75, 0.215))


@sfx('whisper', 'creature', vary=0.05, db=-5)
def whisper():
    """Gossip: syllables with no voice in them."""
    d = 0.95
    r = rng('whisper')
    y = np.zeros(n(d))
    seq = [('i', 0.09), ('uh', 0.07), ('a', 0.1), ('u', 0.08), ('E', 0.09), ('o', 0.08), ('i', 0.12)]
    t = 0.0
    for i, (v, L) in enumerate(seq):
        s = bp(noise(0.05, ('wss', i)), r.uniform(4200, 6400), 1.6) * bump(0.05, 0.5, 1.0) * 1.7
        b = formants(noise(L, ('wh', i)) * bump(L, 0.35, 0.8) * 2.2, [(0, v), (L, 'uh')], 1.12, bw=(150, 150, 220), gains=(0.5, 1.0, 0.8), extra=((4000, 0.4),))
        y += mix(d, (s, r.uniform(0.3, 0.8), t), (b, 1.0, t + 0.035))
        t += L + 0.042
    return y


@sfx('snore', 'creature', vary=0.04, db=-1)
def snore():
    d = 1.5
    r = rng('snore')
    L = 0.75
    f = curve(L, [(0, 34), (0.4, 52), (L, 44)], True) * (1 + 0.12 * lp(r.standard_normal(n(L)), 18) * 9)
    p = np.cumsum(f) / SR % 1
    rasp = np.exp(-p * 5) * noise(L, 'sno') * 3 + 0.35 * glottis(f * 2, 0.4, 0.05, 'sno', 0.2)
    inn = formants(rasp, [(0, 'uh'), (L, 'A')], 0.82, bw=(130, 160, 240), gains=(1, 0.8, 0.5)) * curve(L, [(0, 0), (0.35, 0.8), (0.6, 1), (L, 0)])
    w = curve(0.55, [(0, 900), (0.15, 1350), (0.55, 760)], True)
    out = (sine(w * (1 + 0.01 * sine(7, 0.55))) * 0.5 + bp(noise(0.55, 'sn2'), w, 6) * 1.2) * ar(0.55, 0.08, 0.3)
    return mix(d, (norm(inn), 1.0), (norm(out), 0.28, 0.9))
