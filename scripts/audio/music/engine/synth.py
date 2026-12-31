"""
Our own voices for the electronic tracks: band-limited oscillators, chip sounds, synth drums, theremin, whistle.
Everything runs at twice the final rate and is brought down once per part, so the oscillators stay free of audible aliasing.
"""
import numpy as np
from scipy.signal import lfilter, sosfilt
from .fx import SR, biquad, sweep

OS = 2
R = SR * OS
hz = lambda p: 440.0 * 2 ** ((p - 69) / 12)


# -- oscillators ------------------------------------------------------------
def _blep(ph, inc):
    """PolyBLEP residual for a falling step at phase 0."""
    y = np.zeros_like(ph)
    a = ph < inc
    t = ph[a] / inc[a]
    y[a] = t + t - t * t - 1
    b = ph > 1 - inc
    t = (ph[b] - 1) / inc[b]
    y[b] = t * t + t + t + 1
    return y


def phase(f, n, start=0.0):
    """Phase (0..1) and increment arrays for a frequency (scalar or array)."""
    inc = np.broadcast_to(np.asarray(f, float) / R, (n,)).copy()
    return (start + np.cumsum(inc) - inc) % 1.0, inc


def saw(f, n, start=0.0):
    ph, inc = phase(f, n, start)
    return 2 * ph - 1 - _blep(ph, inc)


def pulse(f, n, duty=0.5, start=0.0):
    ph, inc = phase(f, n, start)
    d = np.broadcast_to(np.asarray(duty, float), (n,))
    p2 = (ph + 1 - d) % 1.0
    return np.where(ph < d, 1.0, -1.0) + _blep(ph, inc) - _blep(p2, inc) - (2 * d - 1)


def sine(f, n, start=0.0):
    return np.sin(2 * np.pi * phase(f, n, start)[0])


def tri(f, n, start=0.0):
    ph, _ = phase(f, n, start)
    return 1 - 4 * np.abs(ph - 0.5)


def chip_tri(f, n):
    """The 32-step, 4-bit triangle of early consoles."""
    ph, _ = phase(f, n)
    v = np.floor(ph * 32)
    return np.where(v < 16, 15 - v, v - 16) / 7.5 - 1


# -- envelopes --------------------------------------------------------------
def adsr(dur, a, d, s, r, curve=4.0):
    """Exponential-ish ADSR; returns an array of dur + r seconds at the oversampled rate."""
    n, nr = int(dur * R), int(r * R)
    t = np.arange(n) / R
    env = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-np.maximum(t - a, 0) / max(d / curve * 2, 1e-4)))
    last = env[-1] if n else 1.0
    tail = last * np.exp(-np.arange(nr) / max(nr, 1) * curve) * np.linspace(1, 0, nr) if nr else np.zeros(0)
    return np.concatenate([env, tail])


def steps(env, levels=15, rate=60):
    """Quantise an envelope in level and time, as sound chips did once per video frame."""
    k = int(R / rate)
    i = np.arange(len(env)) // k * k
    return np.round(env[i] * levels) / levels


def lp_env(x, cut, q=0.8, stages=1, block=96):
    """Low-pass one note with a moving cutoff (array at the oversampled rate)."""
    return sweep(x, np.asarray(cut)[::block], q=q, block=block, sr=R, stages=stages)


def vib(n, rate=5.5, cents=18, delay=0.18, rise=0.25):
    t = np.arange(n) / R
    return 2 ** (np.sin(2 * np.pi * rate * t) * cents / 1200 * np.clip((t - delay) / rise, 0, 1))


# -- note voices: f(freq, dur, vel, rng, **options) -> mono array or (2, n) -----------------
def v_chip(f, dur, vel, rng, duty=0.25, a=0.002, d=0.25, s=0.55, r=0.03, vibrato=14, sweep=0, arp=None, slide=0, vdelay=0.16):
    env = steps(adsr(dur, a, d, s, r) * (0.35 + 0.65 * vel))
    n = len(env)
    fr = np.full(n, f)
    if vibrato:
        fr = fr * vib(n, 6, vibrato, vdelay, 0.1)
    if arp:
        fr = fr * 2 ** (np.array(arp)[(np.arange(n) // int(R / 60)) % len(arp)] / 12)
    if slide:
        fr = fr * 2 ** (slide / 12 * np.clip(1 - np.arange(n) / (0.05 * R), 0, 1))
    if isinstance(duty, (list, tuple)):  # duty steps through a list, one entry per frame, holding the last
        duty = np.array(duty)[np.minimum(np.arange(n) // int(R / 60), len(duty) - 1)]
    return pulse(fr, n, duty) * env


def v_chiptri(f, dur, vel, rng, r=0.01, slide=0, stime=0.04):
    n = int((dur + r) * R)
    fr = np.full(n, f)
    if slide:
        fr = fr * 2 ** (slide / 12 * np.clip(1 - np.arange(n) / (stime * R), 0, 1))
    y = chip_tri(fr, n)
    e = np.minimum(1, np.minimum(np.arange(n) / 60, (n - np.arange(n)) / (r * R)))
    return y * e * (0.6 + 0.4 * vel)


def v_bass(f, dur, vel, rng, cut=900, env=2400, d=0.22, q=1.6, sub=0.5, r=0.06, wave='saw', stages=2, a=0.003, sus=0.7, detune=6):
    n = int((dur + r) * R)
    osc = (saw(f * 2 ** (detune / 1200), n, 0.1) + saw(f * 2 ** (-detune / 1200), n, 0.6)) * 0.6 if wave == 'saw' else pulse(f, n, 0.42)
    y = osc + sub * pulse(f, n, 0.5) * 0.6 + sub * sine(f, n)
    t = np.arange(n) / R
    y = lp_env(y, cut * 0.5 + (cut * 0.5 + env * vel) * np.exp(-t / d), q, stages)
    e = adsr(dur, a, 0.3, sus, r)
    n = min(n, len(e))
    return y[:n] * e[:n] * (0.45 + 0.55 * vel)


def v_super(f, dur, vel, rng, voices=7, detune=16, a=0.01, d=0.4, s=0.8, r=0.25, cut=6000, env=0, fd=0.4, q=0.7, width=0.8, wave='saw', stages=1):
    """Detuned stack, voices spread over the stereo field."""
    e = adsr(dur, a, d, s, r)
    n = len(e)
    L, Rr = np.zeros(n), np.zeros(n)
    for i in range(voices):
        x = (i / (voices - 1) * 2 - 1) if voices > 1 else 0
        fi = f * 2 ** ((x * detune + rng.uniform(-1.5, 1.5)) / 1200)
        o = saw(fi, n, rng.random()) if wave == 'saw' else pulse(fi, n, 0.5, rng.random())
        p = (1 if i % 2 else -1) * abs(x) * width
        L += o * np.cos((p + 1) * np.pi / 4)
        Rr += o * np.sin((p + 1) * np.pi / 4)
    out = np.stack([L, Rr]) / np.sqrt(voices)
    c = cut + env * vel * np.exp(-np.arange(n) / R / fd)
    out = lp_env(out, c, q, stages)
    return out * e * (0.4 + 0.6 * vel)


def v_pluck(f, dur, vel, rng, wave='pulse', duty=0.3, cut=500, env=5200, fd=0.11, q=1.4, a=0.002, d=0.3, s=0.15, r=0.18, detune=5):
    e = adsr(dur, a, d, s, r)
    n = len(e)
    mk = (lambda c, p: pulse(f * 2 ** (c / 1200), n, duty, p)) if wave == 'pulse' else (lambda c, p: saw(f * 2 ** (c / 1200), n, p))
    y = mk(detune, 0.0) + mk(-detune, 0.37)
    c = cut + env * (0.3 + 0.7 * vel) * np.exp(-np.arange(n) / R / fd)
    return lp_env(y, c, q, 2) * e * (0.35 + 0.65 * vel) * 0.7


def v_fm(f, dur, vel, rng, ratio=2.0, index=2.2, idecay=0.35, a=0.003, d=1.2, s=0.0, r=0.5, ratio2=None, index2=0.6):
    """Two-operator FM: bells, glassy keys, soft mallets."""
    e = adsr(dur, a, d, s, r)
    n = len(e)
    t = np.arange(n) / R
    m = np.sin(2 * np.pi * f * ratio * t) * index * (0.4 + 0.6 * vel) * np.exp(-t / idecay)
    if ratio2:
        m = m + np.sin(2 * np.pi * f * ratio2 * t) * index2 * np.exp(-t / (idecay * 0.4))
    return np.sin(2 * np.pi * f * t + m) * e * (0.35 + 0.65 * vel)


def v_stab(f, dur, vel, rng, **k):
    """Rave / house chord stab."""
    return v_super(f, dur, vel, rng, **{**dict(voices=5, detune=10, a=0.002, d=0.16, s=0.25, r=0.1, cut=900, env=5200, fd=0.09, q=1.2), **k})


VOICES = {k[2:]: v for k, v in list(globals().items()) if k.startswith('v_')}


# -- gliding monophonic lines ----------------------------------------------
def line(notes, seconds, glide=0.05, attack=0.03, release=0.08, vibrato=(5.5, 25, 0.2), osc='sine', drift=0.0, seed=3, scoop=0.0, sustain=1.0, decay=0.5):
    """
    Render a monophonic part as one continuous oscillator.
    notes: (start s, end s, midi pitch, vel, marks), ascending. Overlapping or touching notes are slurred.
    Returns (signal, frequency contour, amplitude contour) at the oversampled rate.
    """
    n = int(seconds * R)
    f = np.zeros(n)
    amp = np.zeros(n)
    rate, cents, delay = vibrato
    vibr = np.zeros(n)
    prev_end, prev_pitch = -1.0, None
    ca, cr = 1 / max(attack * R, 1), 1 / max(release * R, 1)
    for k, (t0, t1, p, v, marks) in enumerate(notes):
        i, j = int(t0 * R), min(n, int(t1 * R))
        if j <= i:
            continue
        nxt = notes[k + 1][0] if k + 1 < len(notes) else seconds
        j2 = min(n, int(nxt * R)) if nxt - t1 < 1.0 else min(n, int((t1 + 1.0) * R))
        if j2 <= i:
            continue
        j = min(j, j2)
        t = np.arange(j2 - i) / R
        start = prev_pitch if prev_pitch is not None and t0 - prev_end < 0.03 else p - scoop
        if '^' in marks:
            start = p - 2.0
        bend = (start - p) * np.exp(-t / max(glide / 3, 1e-3))
        if '\\' in marks:
            bend = bend - 7.0 * np.clip((t - (t1 - t0) * 0.72) / ((t1 - t0) * 0.28 + 1e-3), 0, 1.6) ** 1.6
        f[i:j2] = p + bend
        depth = cents * (1.7 if 'v' in marks else 1.0)
        vibr[i:j2] = depth / 100 * np.clip((t - delay) / 0.3, 0, 1) * np.sin(2 * np.pi * rate * t)
        amp[i:j] = v * (sustain + (1 - sustain) * np.exp(-t[:j - i] / decay))
        prev_end, prev_pitch = t1, p
    first = np.argmax(f > 0) if (f > 0).any() else 0
    f[:first] = f[first] if len(f) else 0
    idx = np.where(f > 0, np.arange(n), 0)
    f = f[np.maximum.accumulate(idx)]
    if drift:
        w = np.random.default_rng(seed).standard_normal(int(seconds * 7) + 2)
        f = f + drift * np.interp(np.arange(n) / R * 7, np.arange(len(w)), w)
    freq = hz(f + vibr)
    # One-pole slew in both directions gives the attack and release.
    up = lfilter([1 - np.exp(-3 * ca)], [1, -np.exp(-3 * ca)], amp)
    dn = lfilter([1 - np.exp(-3 * cr)], [1, -np.exp(-3 * cr)], amp)
    a = np.where(amp > 0, np.minimum(up, amp), np.minimum(dn, 1))
    a = np.maximum(a, np.where(amp > 0, 0, dn * 0.999)) if release > attack else a
    a = lfilter([1 - 0.995], [1, -0.995], a)
    ph = np.cumsum(freq / R)
    if osc == 'sine':
        y = np.sin(2 * np.pi * ph)
    elif osc == 'theremin':
        y = np.sin(2 * np.pi * ph) + 0.34 * np.sin(4 * np.pi * ph + 0.6) + 0.16 * np.sin(6 * np.pi * ph + 1.1) + 0.05 * np.sin(8 * np.pi * ph)
    elif osc == 'whistle':
        rng = np.random.default_rng(seed)
        breath = rng.standard_normal(n)
        breath = sosfilt(np.concatenate(biquad('bp', 2400, 0, 0.7, R))[None], breath)
        y = np.sin(2 * np.pi * ph) + 0.045 * np.sin(4 * np.pi * ph) + 0.05 * breath
    elif osc == 'saw':
        y = saw(freq * 1.004, n) + saw(freq * 0.996, n, 0.4) + 0.5 * pulse(freq * 0.5, n, 0.5)
        y *= 0.5
    elif osc == 'square':
        y = pulse(freq, n, 0.5) * 0.7 + pulse(freq * 1.005, n, 0.3) * 0.4
    elif osc == 'reese':
        y = (saw(freq * 1.006, n) + saw(freq * 0.994, n, 0.3) + saw(freq * 1.0005, n, 0.7)) * 0.5
    else:
        raise ValueError(osc)
    return y * a, freq, a


# -- synth drums: one hit at the final rate ---------------------------------
def _n(rng, n):
    return rng.standard_normal(n)


def _bp(x, kind, f, q=0.7, g=0):
    return sosfilt(np.concatenate(biquad(kind, f, g, q, SR))[None], x)


def d_kick(rng, f0=48, sweep=190, dec=0.32, click=0.35, sdec=0.035, push=1.6):
    n = int(SR * dec * 1.6)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * np.cumsum(f0 + sweep * np.exp(-t / sdec) + 500 * np.exp(-t / 0.004)) / SR)
    y = np.tanh(y * push * np.exp(-t / (dec * 0.42))) / np.tanh(push)
    y += click * _bp(_n(rng, n), 'bp', 3200, 0.8) * np.exp(-t / 0.004)
    return y * np.minimum(1, (n - np.arange(n)) / 800)


def d_thump(rng):
    """Low punch layered under sampled bass drums."""
    return d_kick(rng, 54, 110, 0.17, 0.25, 0.025, 1.3)


def d_snare(rng, f0=190, dec=0.17, noise=1.0, tone=0.7, bright=5200):
    n = int(SR * dec * 2.6)
    t = np.arange(n) / SR
    body = (np.sin(2 * np.pi * np.cumsum(f0 + 90 * np.exp(-t / 0.012)) / SR) + 0.6 * np.sin(2 * np.pi * np.cumsum(f0 * 1.52 + 120 * np.exp(-t / 0.012)) / SR)) * np.exp(-t / 0.06)
    nz = _n(rng, n)
    nz = _bp(_bp(nz, 'hp', 1100), 'pk', bright, 0.7, 5) * np.exp(-t / (dec * 0.5)) * 0.42
    return np.tanh((tone * body + noise * nz) * 1.5) * np.minimum(1, (n - np.arange(n)) / 800)


def d_gated(rng):
    """Eighties gated snare: a roomy burst cut off after a sixteenth or so."""
    n = int(SR * 0.30)
    t = np.arange(n) / SR
    x = np.pad(d_snare(rng, 178, 0.2, 1.0, 0.8, 4200), (0, n))[:n]
    room = _bp(_bp(_n(rng, n), 'hp', 450), 'lp', 5600) * 0.20 * np.exp(-t / 0.45)
    gate = np.clip((0.24 - t) / 0.03, 0, 1)
    return np.tanh((x + room * np.minimum(1, t / 0.006)) * 1.2) * gate


def d_clap(rng):
    n = int(SR * 0.28)
    t = np.arange(n) / SR
    e = sum(np.where(t >= o, np.exp(-(t - o) / 0.007), 0) for o in (0, 0.011, 0.021)) + np.where(t >= 0.030, np.exp(-(t - 0.03) / 0.06), 0) * 0.8
    return _bp(_bp(_n(rng, n), 'bp', 1500, 0.9), 'hp', 700) * e * 1.4


def d_snap(rng):
    """Finger snap: a dry click, the palm hit just behind it, a hint of room."""
    n = int(SR * 0.22)
    t = np.arange(n) / SR
    x = _n(rng, n)
    y = _bp(x, 'bp', 2300, 2.2) * np.exp(-t / 0.010) + np.where(t > 0.009, np.exp(-(t - 0.009) / 0.016), 0) * _bp(x, 'bp', 1450, 1.6) * 0.8
    return y + _bp(x, 'bp', 1900, 0.8) * np.exp(-t / 0.05) * 0.08


def d_whip(rng):
    n = int(SR * 0.32)
    t = np.arange(n) / SR
    x = _n(rng, n)
    return _bp(x, 'bp', 1200, 0.6) * np.exp(-((t - 0.05) / 0.03) ** 2) * 0.12 + np.where(t > 0.07, np.exp(-(t - 0.07) / 0.02), 0) * _bp(x, 'hp', 900) * 0.7


def _metal(n, base=1.0):
    t = np.arange(n) / SR
    return sum(np.sign(np.sin(2 * np.pi * f * base * t)) for f in (205.3, 304.4, 369.6, 522.7, 800.0, 1183.7)) / 6


def d_hat(rng, dec=0.032, tone=7600):
    n = int(SR * dec * 7)
    t = np.arange(n) / SR
    x = _metal(n, 1.7) * 0.7 + _n(rng, n) * 0.35
    return _bp(_bp(_bp(x, 'hp', tone, 0.8), 'hp', tone * 0.85), 'lp', 13500) * np.exp(-t / dec) * 1.6


def d_ohat(rng):
    n = int(SR * 0.42)
    t = np.arange(n) / SR
    x = _metal(n, 1.7) * 0.7 + _n(rng, n) * 0.35
    return _bp(_bp(_bp(x, 'hp', 7000, 0.8), 'hp', 6200), 'lp', 13000) * np.exp(-t / 0.13) * np.clip((0.40 - t) / 0.04, 0, 1) * 1.4


def d_shaker(rng):
    n = int(SR * 0.10)
    t = np.arange(n) / SR
    return _bp(_bp(_n(rng, n), 'bp', 7000, 0.8), 'hp', 4000) * np.minimum(1, t / 0.014) * np.exp(-np.maximum(t - 0.014, 0) / 0.022)


def d_tom(rng, f0=110):
    n = int(SR * 0.5)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.55 * np.exp(-t / 0.05))) / SR) * np.exp(-t / 0.15)
    return np.tanh(1.5 * (y + 0.12 * _bp(_n(rng, n), 'bp', 1800) * np.exp(-t / 0.02))) * np.minimum(1, (n - np.arange(n)) / 2000)


def d_crash(rng):
    n = int(SR * 1.9)
    t = np.arange(n) / SR
    x = _bp(_n(rng, n) * 0.8 + _metal(n, 2.31) * 0.5, 'hp', 3200)
    return _bp(x, 'lp', 11000) * np.exp(-t / 0.5) * np.clip((1.9 - t) / 0.4, 0, 1) * np.minimum(1, t / 0.002)


def d_rise(rng, sec=1.0, lo=400, hi=7000):
    """Noise riser that ends on the beat; the renderer aligns its end, not its start."""
    n = int(SR * sec)
    x = _n(rng, n)
    out = np.empty(n)
    zi = np.zeros((1, 2))
    for i in range(0, n, 128):
        f = lo * (hi / lo) ** (i / n)
        out[i:i + 128], zi = sosfilt(np.concatenate(biquad('bp', f, 0, 1.6, SR))[None], x[i:i + 128], zi=zi)
    return out * np.linspace(0, 1, n) ** 2


def d_chipnoise(rng, dec=0.10, rate=22050, bits=15):
    """Pitched sample-and-hold noise with a stepped volume envelope."""
    n = int(SR * dec * 3)
    held = np.repeat(rng.choice([-1.0, 1.0], int(n * rate / SR) + 2), int(np.ceil(SR / rate)))[:n] if rate < SR else rng.choice([-1.0, 1.0], n)
    held = np.pad(held, (0, n - len(held)))
    k = int(SR / 60)
    e = np.exp(-(np.arange(n) // k * k) / SR / (dec * 0.55))
    return held * np.round(e * bits) / bits * 0.6


def d_chipkick(rng):
    n = int(SR * 0.15)
    t = np.arange(n) / SR
    f = 46 + 260 * np.exp(-t / 0.022)
    ph = np.cumsum(f) / SR % 1
    y = np.round((1 - 4 * np.abs(ph - 0.5)) * 7.5) / 7.5
    return y * np.clip((0.14 - t) / 0.09, 0, 1)


def d_chiptom(rng, f0=150):
    n = int(SR * 0.17)
    t = np.arange(n) / SR
    ph = np.cumsum(f0 * (0.55 + 0.9 * np.exp(-t / 0.06))) / SR % 1
    return np.round((1 - 4 * np.abs(ph - 0.5)) * 7.5) / 7.5 * np.clip((0.16 - t) / 0.08, 0, 1)


DRUMS = {k[2:]: v for k, v in list(globals().items()) if k.startswith('d_')}
