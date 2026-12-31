"""
Mixing tools. A loop is a periodic signal, so filters, reverb and delays are applied as circular operations:
whatever rings past the end arrives at the start, and there is no seam to hide.
Signals are float arrays shaped (2, n).
"""
from functools import lru_cache
import numpy as np
from scipy import fft as sfft
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import sosfilt, resample_poly, lfilter

SR = 44100
db = lambda x: 10 ** (x / 20)
F = np.float32  # single precision halves the cost of the long transforms and keeps the noise below -120 dB


# -- linear filters, as frequency responses ---------------------------------
def biquad(kind, f, gain=0.0, q=0.707, sr=SR):
    """RBJ cookbook coefficients (b, a)."""
    w = 2 * np.pi * min(f, sr * 0.49) / sr
    c, s = np.cos(w), np.sin(w)
    al = s / (2 * q)
    A = 10 ** (gain / 40)
    if kind == 'lp':
        b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'hp':
        b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'bp':
        b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == 'notch':
        b, a = [1, -2 * c, 1], [1 + al, -2 * c, 1 - al]
    elif kind == 'pk':
        b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    elif kind in ('ls', 'hs'):
        r = 2 * np.sqrt(A) * al
        k = 1 if kind == 'ls' else -1
        b = [A * ((A + 1) - k * (A - 1) * c + r), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - r)]
        a = [(A + 1) + k * (A - 1) * c + r, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - r]
    else:
        raise ValueError(kind)
    b, a = np.array(b, float), np.array(a, float)
    return b / a[0], a / a[0]


def response(specs, n, sr=SR):
    return _response(tuple(tuple(s) for s in specs), n, sr)


@lru_cache(8)
def _response(specs, n, sr):
    """Combined complex response of EQ specs (kind, freq, gain/None, q) on the rfft grid of length n."""
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    h = np.ones(len(z), complex)
    for sp in specs:
        kind, f = sp[0], sp[1]
        if kind in ('lp4', 'hp4'):  # 24 dB/oct Butterworth
            for q in (0.541, 1.307):
                b, a = biquad(kind[:2], f, 0, q, sr)
                h *= (b[0] + b[1] * z + b[2] * z * z) / (1 + a[1] * z + a[2] * z * z)
            continue
        g = sp[2] if len(sp) > 2 else 0.0
        q = sp[3] if len(sp) > 3 else 0.707
        b, a = biquad(kind, f, g, q, sr)
        h *= (b[0] + b[1] * z + b[2] * z * z) / (1 + a[1] * z + a[2] * z * z)
    return h


def eq(x, specs, sr=SR):
    if not specs:
        return x
    n = x.shape[-1]
    return sfft.irfft(sfft.rfft(x.astype(F), axis=-1) * response(specs, n, sr).astype(np.complex64), n, axis=-1).astype(float)


def resample(x, n):
    """Circular resampling to n samples (exact for periodic signals)."""
    m = x.shape[-1]
    X = sfft.rfft(x.astype(F), axis=-1)
    k = n // 2 + 1
    Y = np.zeros(x.shape[:-1] + (k,), np.complex64)
    j = min(k, X.shape[-1])
    Y[..., :j] = X[..., :j]
    return sfft.irfft(Y, n, axis=-1).astype(float) * (n / m)


# -- block-rate time-varying filter -----------------------------------------
try:  # the bare kernel: the public wrapper costs more than the filtering when blocks are this short
    from scipy.signal._sosfilt import _sosfilt as _kernel
except ImportError:
    _kernel = None


def _sections(kind, f, q, sr):
    """Low-pass or band-pass coefficients for an array of cutoffs, one row per block."""
    w = 2 * np.pi * np.clip(f, 20.0, sr * 0.45) / sr
    c, al = np.cos(w), np.sin(w) / (2 * q)
    if kind == 'lp':
        b0, b1, b2 = (1 - c) / 2, 1 - c, (1 - c) / 2
    elif kind == 'bp':
        b0, b1, b2 = al, 0 * al, -al
    else:
        raise ValueError(kind)
    a0 = 1 + al
    return np.stack([b0 / a0, b1 / a0, b2 / a0, np.ones_like(a0), -2 * c / a0, (1 - al) / a0], 1)


def sweep(x, cutoff, q=0.9, kind='lp', block=64, sr=SR, stages=1, pre=0):
    """Biquad whose cutoff follows an array (one value per block). pre = samples of circular pre-roll."""
    one = x.ndim == 1
    x = np.atleast_2d(x)
    cutoff = np.asarray(cutoff, float)
    if pre:
        pre = pre // block * block
        x = np.concatenate([x[:, -pre:], x], 1)
        cutoff = np.concatenate([cutoff[-(pre // block):], cutoff])
    n = x.shape[1]
    out = np.array(x, float, order='C')
    nb = int(np.ceil(n / block))
    rows = _sections(kind, np.pad(cutoff, (0, max(0, nb - len(cutoff))), 'edge')[:nb], q, sr)
    if _kernel is not None:
        zi = np.zeros((x.shape[0], stages, 2))
        for i in range(nb):
            seg = out[:, i * block:(i + 1) * block].copy()
            _kernel(np.repeat(rows[i:i + 1], stages, 0), seg, zi)
            out[:, i * block:(i + 1) * block] = seg
    else:
        zi = np.zeros((stages, x.shape[0], 2))
        for i in range(nb):
            out[:, i * block:(i + 1) * block], zi = sosfilt(np.repeat(rows[i:i + 1], stages, 0), out[:, i * block:(i + 1) * block], axis=1, zi=zi)
    out = out[:, pre:] if pre else out
    return out[0] if one else out


# -- nonlinear --------------------------------------------------------------
def drive(x, amount, over=2, asym=0.0, pct=99.5):
    """Tape-style saturation at a level relative to the signal's own loud parts; amount in dB of push."""
    n = x.shape[-1]
    ref = np.percentile(np.abs(x), pct) + 1e-9
    k = db(amount)
    y = resample(x, n * over) / ref * k
    y = np.tanh(y + asym) - np.tanh(asym)
    return resample(y, n) * ref / k


def amp(x, gain=24, tone=4500, body=110):
    """Guitar amp: shaped drive into a speaker cabinet curve."""
    x = eq(x, [('hp', body, 0, 0.7), ('pk', 750, 5, 0.6)])
    x = drive(x, gain, over=4, asym=0.15)
    return eq(x, [('hp', 85), ('pk', 120, 2.5, 1.0), ('pk', 420, -3, 0.9), ('pk', 2600, 3, 1.0), ('lp4', tone)])


# -- modulation -------------------------------------------------------------
def _frac(x, idx):
    n = x.shape[-1]
    i = np.floor(idx).astype(np.int64)
    f = idx - i
    a, b, c, d = (x[(i + k) % n] for k in (-1, 0, 1, 2))
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def _lfo(n, hz, phase=0.0):
    """Sine LFO rounded to a whole number of cycles per loop, so it does not jump at the seam."""
    cycles = max(1, round(hz * n / SR))
    return np.sin(2 * np.pi * (np.arange(n) / n * cycles + phase))


def chorus(x, rate=0.6, depth=2.2, delay=9.0, mix=0.45):
    """Three-phase stereo chorus (milliseconds)."""
    n = x.shape[-1]
    t = np.arange(n)
    mono = x.mean(0)
    out = x * (1 - mix * 0.5)
    for ph, g in ((0.0, (1.0, 0.2)), (0.33, (0.5, 0.5)), (0.66, (0.2, 1.0))):
        d = (delay + depth * _lfo(n, rate, ph)) * SR / 1000
        w = _frac(mono, t - d)
        out[0] += mix * g[0] * w
        out[1] += mix * g[1] * w
    return out


def tremolo(x, hz, depth=0.5, stereo=0.0):
    n = x.shape[-1]
    return np.stack([x[0] * (1 - depth / 2 + depth / 2 * _lfo(n, hz)), x[1] * (1 - depth / 2 + depth / 2 * _lfo(n, hz, stereo / 2))])


def wah(x, lo=420, hi=1900, q=3.5, sens=1.0, attack=0.012, release=0.12, mix=0.85):
    """Envelope-following band-pass: the quack of funk guitar and clavinet."""
    b = 64
    m = np.abs(x.mean(0))
    n = len(m)
    nb = n // b + 1
    e = np.array([m[i * b:(i + 1) * b].max(initial=0) for i in range(nb)])
    e = follow(e, attack * SR / b, release * SR / b)
    e = np.clip(e / (np.percentile(e, 97) + 1e-9) * sens, 0, 1.15)
    y = sweep(x, lo * (hi / lo) ** e, q=q, kind='bp', pre=8192) * 1.9
    return x * (1 - mix) + y * mix


def phaser(x, rate=0.3, lo=350, hi=2400, stages=4, mix=0.5):
    b = 64
    n = x.shape[-1]
    nb = n // b + 1
    f = lo * (hi / lo) ** (0.5 + 0.5 * _lfo(n, rate)[np.minimum(np.arange(nb) * b, n - 1)])
    pre = 4096
    y = np.concatenate([x[:, -pre:], x], 1)
    f = np.concatenate([f[-(pre // b):], f])
    out = np.empty_like(y)
    zi = np.zeros((stages, 2, 1))
    for i in range(int(np.ceil(y.shape[1] / b))):
        t = np.tan(np.pi * f[min(i, len(f) - 1)] / SR)
        c = (t - 1) / (t + 1)
        s = y[:, i * b:(i + 1) * b]
        for k in range(stages):
            s, zi[k] = lfilter([c, 1], [1, c], s, axis=1, zi=zi[k])
        out[:, i * b:(i + 1) * b] = s
    return x * (1 - mix) + out[:, pre:] * mix


# -- dynamics ---------------------------------------------------------------
def follow(e, attack, release):
    """Peak follower on a control-rate array; twice around so the state at the seam is the steady one."""
    ca, cr = np.exp(-1 / max(attack, 1e-3)), np.exp(-1 / max(release, 1e-3))
    out = np.empty(len(e))
    v = 0.0
    vals = e.tolist()
    for _ in range(2):
        for i, x in enumerate(vals):
            v = x + (v - x) * (ca if x > v else cr)
            out[i] = v
    return out


def compress(x, thresh, ratio=2.0, attack=0.02, release=0.18, knee=6.0, makeup=0.0, key=None):
    b = 32
    k = np.abs(x if key is None else key).max(0)
    n = len(k)
    nb = int(np.ceil(n / b))
    e = np.maximum.reduceat(k, np.arange(nb) * b)
    lv = 20 * np.log10(follow(e, attack * SR / b, release * SR / b) + 1e-9)
    over = lv - thresh
    s = 1 - 1 / ratio
    gr = np.where(over <= -knee / 2, 0, np.where(over >= knee / 2, over * s, s * (over + knee / 2) ** 2 / (2 * knee)))
    g = np.interp(np.arange(n), np.arange(nb) * b + b / 2, db(-gr), period=n)
    return x * g * db(makeup), float(gr.max()), float(gr.mean())


def true_peak(x):
    return float(np.abs(resample_poly(np.concatenate([x[:, -64:], x, x[:, :64]], 1), 4, 1, axis=1)).max())


def limit(x, ceiling, window=0.004):
    """Look-ahead limiter on the 4x oversampled peak; circular."""
    n = x.shape[1]
    up = np.abs(resample(x, n * 4)).reshape(2, n, 4).max((0, 2))
    need = np.minimum(1.0, ceiling / (up + 1e-12))
    w = int(window * SR) | 1
    g = minimum_filter1d(need, w, mode='wrap')
    # Slow release: the gain recovers over ~80 ms so that bass is not modulated.
    slow = follow(1 - minimum_filter1d(g, 32, mode='wrap')[::32], 0.01, 0.08 * SR / 32)
    g = np.minimum(g, 1 - np.interp(np.arange(n), np.arange(len(slow)) * 32, slow, period=n))
    g = minimum_filter1d(g, w, mode='wrap')
    g = uniform_filter1d(g, w, mode='wrap')
    return x * g, float(-20 * np.log10(g.min()))


# -- loudness ---------------------------------------------------------------
@lru_cache(2)
def _kcurve(n):
    """ITU-R BS.1770 pre-filter, coefficients derived for this sample rate."""
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    K, Q, vh = np.tan(np.pi * 1681.974450955533 / SR), 0.7071752369554196, 10 ** (3.999843853973347 / 20)
    vb = vh ** 0.4996667741545416
    h = ((vh + vb * K / Q + K * K) + 2 * (K * K - vh) * z + (vh - vb * K / Q + K * K) * z * z) / ((1 + K / Q + K * K) + 2 * (K * K - 1) * z + (1 - K / Q + K * K) * z * z)
    K, Q = np.tan(np.pi * 38.13547087602444 / SR), 0.5003270373238773
    d = 1 + K / Q + K * K
    h *= (1 - 2 * z + z * z) / (1 + 2 * (K * K - 1) / d * z + (1 - K / Q + K * K) / d * z * z)
    return h.astype(np.complex64)


def _kweight(x):
    n = x.shape[-1]
    return sfft.irfft(sfft.rfft(x.astype(F), axis=-1) * _kcurve(n), n, axis=-1).astype(float)


def loudness(x, rel_gate=-10.0, blocks=False):
    """Integrated loudness (BS.1770 gating)."""
    y = _kweight(x)
    p = (y ** 2).sum(0)
    w, hop = int(0.4 * SR), int(0.1 * SR)
    c = np.concatenate([[0], np.cumsum(np.concatenate([p, p[:w]]))])
    i = np.arange(0, len(p), hop)
    z = (c[i + w] - c[i]) / w + 1e-12
    l = -0.691 + 10 * np.log10(z)
    if blocks:
        return l
    k = l > -70
    if not k.any():
        return -120.0
    g = -0.691 + 10 * np.log10(z[k].mean()) + rel_gate
    k &= l > g
    return float(-0.691 + 10 * np.log10(z[k].mean()))


# -- space ------------------------------------------------------------------
_ir = {}


def reverb_ir(kind):
    if kind in _ir:
        return _ir[kind]
    rng = np.random.default_rng(7)
    if kind == 'spring':
        ir = _spring(rng)
    else:
        # time (s) at low, mid, high; pre-delay ms; build-up ms
        lo, mid, hi, pre, build = {'room': (0.45, 0.42, 0.25, 4, 3), 'plate': (1.5, 1.5, 0.75, 14, 6), 'hall': (2.7, 2.4, 1.0, 26, 28),
                                   'big': (4.2, 3.8, 1.8, 34, 60)}[kind]
        n = int(SR * lo * 1.35)
        t = np.arange(n) / SR
        ir = np.zeros((2, n))
        noise = rng.standard_normal((2, n))
        N = sfft.rfft(noise, axis=1)
        f = np.fft.rfftfreq(n, 1 / SR)
        edges = [0, 200, 500, 1200, 2600, 5000, 9000, 22051]
        rts = np.interp(range(7), [0, 2.5, 6], [lo, mid, hi])
        for a, b, rt in zip(edges, edges[1:], rts):
            band = sfft.irfft(N * ((f >= a) & (f < b)), n, axis=1)
            ir += band * 10 ** (-3 * t / rt)
        ir *= 1 - np.exp(-t / (build / 1000))
        ir = np.concatenate([np.zeros((2, int(pre * SR / 1000))), ir], 1)
        if kind != 'plate':
            for ms, g, p in ((7, .5, .2), (11, .42, .8), (17, .36, .35), (23, .3, .7), (31, .24, .45), (43, .18, .6)):
                i = int(ms * SR / 1000)
                peak = np.sqrt((ir ** 2).mean()) * 14
                ir[0, i] += g * peak * (1 - p)
                ir[1, i] += g * peak * p
    ir = eq(np.pad(ir, ((0, 0), (0, 4096))), [('hp', 260, 0, 0.6), ('hp', 160), ('hs', 6500, -5 if kind != 'spring' else 0), ('lp', 11000)])
    ir /= np.sqrt((ir ** 2).sum() / 2)
    _ir[kind] = ir
    return ir


def _spring(rng):
    """Two springs: dispersive chirps bouncing back and forth, the drip of a surf amp."""
    n = int(2.2 * SR)
    out = np.zeros((2, n))
    for ch, (trip, ap, seed) in enumerate(((0.037, 0.62, 1), (0.043, 0.58, 2))):
        for k in range(26):
            pos = int((k + 1) * trip * SR)
            if pos + 6000 > n:
                break
            y = np.zeros(6000)
            y[0] = 1
            for _ in range(min(18 + 16 * k, 150)):
                y = lfilter([ap, 0, 1], [1, 0, ap], y)
            out[ch, pos:pos + 6000] += y * 0.80 ** k * (-1) ** k
    m = out.copy()
    out[0] += 0.35 * m[1]
    out[1] += 0.35 * m[0]
    tail = rng.standard_normal((2, n)) * 10 ** (-3 * np.arange(n) / SR / 1.6) * 0.012
    return eq(out + tail, [('hp', 180), ('lp4', 4600), ('pk', 1800, 3, 0.8)])


def convolve(x, ir):
    n = x.shape[1]
    m = ir.shape[1]
    if m > n:
        raise ValueError('impulse longer than loop')
    return sfft.irfft(sfft.rfft(x.astype(F), axis=1) * sfft.rfft(ir.astype(F), n, axis=1), n, axis=1).astype(float)


def echo(x, samples, feedback=0.4, tone=3200, ping=True, low=300):
    """Feedback delay with darkening repeats; ping-pong when ping."""
    out = np.zeros_like(x)
    y = np.stack([x.mean(0), x.mean(0) * 0]) if ping else x
    g = 1.0
    f = [('lp', tone), ('hp', low)]
    for _ in range(9):
        y = eq(np.roll(y, int(samples), axis=1), f)
        if ping:
            y = y[::-1]
        out += y * g
        g *= feedback
        if g < 0.02:
            break
    return out


def pan(x, p, width=1.0):
    """p in -1..1, constant power on the mid signal; width scales the sides."""
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2 * width
    a = (p + 1) * np.pi / 4
    return np.stack([m * np.cos(a) * np.sqrt(2) + s, m * np.sin(a) * np.sqrt(2) - s])


def fade_ends(ir, n=64):
    ir[..., -n:] *= np.linspace(1, 0, n)
    return ir
