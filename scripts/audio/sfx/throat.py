"""Mouths: a formant voice for creatures and cartoon yelps, and small text-to-speech samples stacked up into crowds."""
import hashlib
import os
import numpy as np
from scipy import signal
from dsp import SR, n, tt, rng, noise, bp, lp, hp, curve, resample, shelf, norm, tail
from sf import CACHE

# First three formants (Hz) of an average adult; scale them for size.
VOWELS = {
    'a': (800, 1250, 2700), 'A': (700, 1100, 2600), 'e': (520, 1850, 2550), 'i': (300, 2250, 3000), 'o': (470, 850, 2500),
    'u': (330, 780, 2400), 'E': (610, 1700, 2500), 'uh': (620, 1200, 2450), 'ae': (740, 1720, 2500), 'er': (490, 1350, 1700), 'm': (260, 1000, 2200),
}


def glottis(f0, open_q=0.62, jitter=0.008, seed='g', breath=0.05, edge=1.0):
    """Vocal-fold pulses: a skewed sine arch per cycle, differentiated so that the closing snap carries the brightness."""
    m = len(f0)
    r = rng(('glottis', seed))
    j = signal.lfilter([0.02], [1, -0.98], r.standard_normal(m)) * 7
    p = np.cumsum(f0 * (1 + jitter * j)) / SR % 1
    x = np.where(p < open_q, np.sin(np.pi * (p / open_q) ** 1.6) ** 2, 0.0)
    y = np.diff(x, prepend=0) * SR / np.maximum(f0, 40) * 0.12
    y = signal.lfilter([edge], [1, edge - 1], y) if edge < 1 else y
    air = noise(m / SR, ('air', seed))[:m] * (0.35 + 0.65 * x)
    return y + air * breath * 3


def formants(x, path, size=1.0, bw=(80, 100, 140), gains=(1.0, 0.65, 0.32), extra=((3600, 0.12),)):
    """path: [(time, vowel), ...]; the mouth moves smoothly between them. size < 1 is a bigger head."""
    d = len(x) / SR
    y = np.zeros(len(x))
    for i in range(3):
        f = curve(d, [(t, VOWELS[v][i] * size) for t, v in path], exp=True)[:len(x)]
        y += bp(x, f, f / bw[i]) * gains[i]
    for f, g in extra:
        y += bp(x, f * size, 6) * g
    return y


def voice(d, f0, path, size=1.0, seed='v', breath=0.05, vib=(0, 5.5), bw=(80, 100, 140), **k):
    """f0: Hz breakpoints [(t, hz), ...]. High voices need wide bandwidths (bw), or single harmonics jump out as they cross a formant."""
    f = curve(d, f0, exp=True)
    if vib[0]:
        f = f * (1 + vib[0] * np.sin(2 * np.pi * vib[1] * tt(d)))
    return formants(glottis(f, seed=seed, breath=breath, **k), path, size, bw)


_kokoro = None


def tts(text, who, speed=1.0, phonemes=False):
    """One spoken sample at 44.1 kHz, trimmed. Cached, because the model is slow to start."""
    global _kokoro
    key = hashlib.sha1(f'{text}|{who}|{speed}|{phonemes}|2'.encode()).hexdigest()[:16]
    path = os.path.join(CACHE, f'tts_{key}.npy')
    if os.path.exists(path):
        return np.load(path)
    if _kokoro is None:
        import onnxruntime
        from kokoro_onnx import Kokoro
        o = onnxruntime.SessionOptions()
        o.intra_op_num_threads = 2
        _kokoro = Kokoro.from_session(onnxruntime.InferenceSession('/opt/audio/kokoro-v1.0.onnx', o, providers=['CPUExecutionProvider']), '/opt/audio/voices-v1.0.bin')
    x, sr = _kokoro.create(text, voice=who, speed=speed, lang='en-us', is_phonemes=phonemes)
    y = tail(signal.resample_poly(np.asarray(x, float), 147, 80), -40, 0.03, 0.004)
    y = norm(y)
    os.makedirs(CACHE, exist_ok=True)
    np.save(path, y)
    return y


PEOPLE = ['af_bella', 'am_puck', 'af_sarah', 'am_michael', 'bf_emma', 'bm_george', 'af_nova', 'am_fenrir', 'bf_lily', 'am_eric', 'af_sky', 'bm_lewis']


def crowd(d, lines, count, seed, spread=0.18, pitch=(0.86, 1.22), start=0.0, contour=None, far=0.35):
    """
    Stacks `count` people, each a random line at a random pitch and moment.
    lines: [(text, phonemes?, speed), ...]. far: share of voices pushed back and dulled, which is what makes it sound like a room full.
    """
    r = rng(('crowd', seed))
    out = np.zeros(n(d))
    for i in range(count):
        text, ph, sp = lines[i % len(lines)]
        x = tts(text, PEOPLE[(i * 5 + int(r.integers(3))) % len(PEOPLE)], sp, ph)
        rate = r.uniform(*pitch)
        if contour is not None:
            c = np.interp(np.linspace(0, 1, int(len(x) / rate)), np.linspace(0, 1, len(contour)), contour)
            x = resample(x, rate * c)
        else:
            x = resample(x, rate)
        g = r.uniform(0.5, 1.0)
        if r.random() < far:
            x = lp(x, r.uniform(2400, 4200)); g *= 0.6
        at = start + abs(r.normal(0, spread))
        k = n(at)
        if k < len(out):
            m = min(len(x), len(out) - k)
            out[k:k + m] += x[:m] * g
    # People shouting put far more energy between 1 and 4 kHz than a calm voice reading a vowel does.
    return shelf(hp(out, 170), 1300, 9) / np.sqrt(count)
