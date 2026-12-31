"""Small synthesis toolbox used by every sound definition. Mono float arrays at 44.1 kHz."""
import zlib
import numpy as np
from scipy import signal

SR = 44100


def n(d):
    return max(1, int(round(d * SR)))


def tt(d):
    return np.arange(n(d)) / SR


def rng(seed):
    """Named seeds keep every sound reproducible whatever order the sounds are built in."""
    return np.random.default_rng(zlib.crc32(str(seed).encode()))


# ---------------------------------------------------------------- envelopes

def curve(d, pts, exp=False):
    """Breakpoint curve [(time, value), ...]; exp interpolates in the log domain (right for pitch)."""
    x = tt(d)
    ts = [p[0] for p in pts]
    vs = np.array([p[1] for p in pts], float)
    return np.exp(np.interp(x, ts, np.log(vs))) if exp else np.interp(x, ts, vs)


def sweep(d, a, b, bend=1.0):
    """Pitch glide a -> b over d. bend > 1 moves late, < 1 moves early."""
    p = np.linspace(0, 1, n(d)) ** bend
    return a * (b / a) ** p


def decay(d, tau, a=0.0015):
    x = tt(d)
    e = np.exp(-x / tau)
    k = n(a)
    e[:k] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
    return e


def ar(d, a, r, power=1.0):
    """Rise over a, hold, fall over r, both raised-cosine."""
    m = n(d)
    e = np.ones(m)
    ka, kr = min(n(a), m), min(n(r), m)
    e[:ka] = 0.5 - 0.5 * np.cos(np.pi * np.arange(ka) / ka)
    e[m - kr:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(kr) / kr)
    return e ** power


def bump(d, peak=0.5, sharp=2.0):
    """Swell and fall, for whooshes. peak is where the top sits (0..1)."""
    x = np.linspace(0, 1, n(d))
    up = np.clip(x / peak, 0, 1)
    dn = np.clip((1 - x) / (1 - peak), 0, 1)
    return np.minimum(up, dn) ** sharp


# ---------------------------------------------------------------- sources

def _phase(f, d=None, ph=0.0):
    f = np.asarray(f, float)
    if f.ndim == 0:
        f = np.full(n(d), float(f))
    return ph + np.cumsum(f) / SR, f / SR


def sine(f, d=None, ph=0.0):
    p, _ = _phase(f, d, ph)
    return np.sin(2 * np.pi * p)


def _blep(p, dt):
    dt = np.maximum(dt, 1e-9)
    out = np.zeros_like(p)
    a = p < dt
    x = p[a] / dt[a]
    out[a] = x + x - x * x - 1
    b = p > 1 - dt
    x = (p[b] - 1) / dt[b]
    out[b] = x * x + x + x + 1
    return out


def saw(f, d=None, ph=0.0):
    p, dt = _phase(f, d, ph)
    p = p % 1
    return 2 * p - 1 - _blep(p, dt)


def square(f, d=None, duty=0.5, ph=0.0):
    p, dt = _phase(f, d, ph)
    a, b = p % 1, (p + duty) % 1
    return (2 * a - 1 - _blep(a, dt)) - (2 * b - 1 - _blep(b, dt))


def tri(f, d=None, ph=0.0):
    p, _ = _phase(f, d, ph)
    return 1 - 4 * np.abs((p + 0.25) % 1 - 0.5)


def noise(d, seed, color='white'):
    m = n(d)
    x = rng(seed).standard_normal(m + 2048)
    if color == 'pink':
        x = signal.lfilter([0.049922035, -0.095993537, 0.050612699, -0.004408786], [1, -2.494956002, 2.017265875, -0.522189400], x) * 6
    elif color == 'brown':
        x = signal.lfilter([0.06], [1, -0.995], x)
    return x[2048:] * 0.33


def fm(d, fc, ratio, index, ph=0.0):
    """Two-operator FM; fc may glide and index is usually an envelope."""
    p, _ = _phase(fc, d)
    return np.sin(2 * np.pi * p + index * np.sin(2 * np.pi * p * ratio + ph))


def modal(d, modes, seed=0, attack=0.0008):
    """Struck object: modes = [(hz, amp, tau), ...]. Random phases keep the onset from spiking."""
    r = rng(('modal', seed))
    x = tt(d)
    y = sum(a * np.exp(-x / tau) * np.sin(2 * np.pi * f * x + r.uniform(0, 0.6)) for f, a, tau in modes if f < SR * 0.45)
    k = n(attack)
    y[:k] *= np.linspace(0, 1, k)
    return y


def ratios(f0, rs, amps, taus):
    return [(f0 * r, a, t) for r, a, t in zip(rs, amps, taus)]


def pluck(d, f, seed=0, bright=0.6, damp=0.996):
    """Karplus-Strong string."""
    p = SR / f - 0.5
    k = int(p)
    ex = np.zeros(n(d))
    burst = rng(('pluck', seed)).uniform(-1, 1, k)
    ex[:k] = signal.lfilter([bright], [1, bright - 1], burst)
    frac = p - k
    a = np.zeros(k + 3)
    a[0] = 1
    # Linear interpolation of the fractional delay, combined with the two-point average that gives the string its decay.
    a[k] -= damp * 0.5 * (1 - frac)
    a[k + 1] -= damp * 0.5
    a[k + 2] -= damp * 0.5 * frac
    return signal.lfilter([1], a, ex)


# ---------------------------------------------------------------- filters

def svf(x, fc, q=0.707, mode='lp', block=16):
    """
    State-variable filter with a moving cutoff. The coefficients are constant over 16-sample blocks, so everything but
    the block-to-block state can be vectorised; that makes sweeps ~100x faster than a per-sample Python loop.
    """
    m = len(x)
    fc = np.broadcast_to(np.asarray(fc, float), (m,))
    q = np.broadcast_to(np.asarray(q, float), (m,))
    K = (m + block - 1) // block
    u = np.zeros(K * block)
    u[:m] = x
    u = u.reshape(K, block)
    f = np.clip(fc[::block][:K], 15, SR * 0.45)
    kq = 1 / q[::block][:K]
    g = np.tan(np.pi * f / SR)
    a1 = 1 / (1 + g * (g + kq))
    a2 = g * a1
    a3 = g * a2
    A11, A12, A21, A22, B1, B2 = 2 * a1 - 1, -2 * a2, 2 * a2, 1 - 2 * a3, 2 * a2, 2 * a3
    z1 = np.zeros((K, block + 1)); z2 = np.zeros((K, block + 1))
    h11 = np.zeros((K, block + 1)); h21 = np.zeros((K, block + 1)); h12 = np.zeros((K, block + 1)); h22 = np.zeros((K, block + 1))
    h11[:, 0] = 1; h22[:, 0] = 1
    for j in range(block):
        z1[:, j + 1] = A11 * z1[:, j] + A12 * z2[:, j] + B1 * u[:, j]
        z2[:, j + 1] = A21 * z1[:, j] + A22 * z2[:, j] + B2 * u[:, j]
        h11[:, j + 1] = A11 * h11[:, j] + A12 * h21[:, j]
        h21[:, j + 1] = A21 * h11[:, j] + A22 * h21[:, j]
        h12[:, j + 1] = A11 * h12[:, j] + A12 * h22[:, j]
        h22[:, j + 1] = A21 * h12[:, j] + A22 * h22[:, j]
    s1 = np.zeros(K); s2 = np.zeros(K)
    p1 = p2 = 0.0
    e = block
    Z1, Z2, H11, H12, H21, H22 = (v[:, e].tolist() for v in (z1, z2, h11, h12, h21, h22))
    for k in range(K):
        s1[k] = p1; s2[k] = p2
        p1, p2 = Z1[k] + H11[k] * p1 + H12[k] * p2, Z2[k] + H21[k] * p1 + H22[k] * p2
    i1 = z1[:, :block] + h11[:, :block] * s1[:, None] + h12[:, :block] * s2[:, None]
    i2 = z2[:, :block] + h21[:, :block] * s1[:, None] + h22[:, :block] * s2[:, None]
    bp = a1[:, None] * i1 - a2[:, None] * i2 + a2[:, None] * u
    lp = a2[:, None] * i1 + (1 - a3[:, None]) * i2 + a3[:, None] * u
    if mode == 'lp':
        y = lp
    elif mode == 'bp':
        y = bp * kq[:, None]
    else:
        y = u - kq[:, None] * bp - lp
    return y.reshape(-1)[:m]


def lp(x, f, q=0.707):
    return svf(x, f, q, 'lp')


def hp(x, f, q=0.707):
    return svf(x, f, q, 'hp')


def bp(x, f, q=1.0):
    return svf(x, f, q, 'bp')


def shelf(x, f, db, high=True):
    """First-order shelf, for tone shaping."""
    g = 10 ** (db / 20)
    low = signal.sosfiltfilt(signal.butter(1, f, 'low', fs=SR, output='sos'), x) if len(x) > 64 else x
    return low + (x - low) * g if high else low * g + (x - low)


# ---------------------------------------------------------------- shaping

def sat(x, drive=2.0):
    return np.tanh(x * drive) / np.tanh(drive)


def norm(x, peak=1.0):
    m = np.max(np.abs(x))
    return x * (peak / m) if m > 0 else x


def mix(d, *layers):
    """layers: array | (array, gain) | (array, gain, start seconds). Anything past d is cut with a short fade."""
    out = np.zeros(n(d))
    for la in layers:
        x, g, at = (la, 1.0, 0.0) if isinstance(la, np.ndarray) else (tuple(la) + (0.0,))[:3]
        i = int(at * SR)
        if i >= len(out):
            continue
        k = min(len(x), len(out) - i)
        seg = x[:k] * g
        if k < len(x):
            f = min(k, n(0.006))
            seg[-f:] *= np.linspace(1, 0, f)
        out[i:i + k] += seg
    return out


def room(x, wet=0.12, size=0.18, tone=4500, seed='room'):
    """A small neutral studio: a few early taps and a short diffuse tail, just enough to stop sounds feeling glued to the speaker."""
    r = rng(seed)
    d = size * 2.2
    ir = noise(d, seed) * np.exp(-tt(d) / (size / 3))
    ir[:n(0.004)] = 0
    for _ in range(7):
        ir[n(r.uniform(0.005, 0.035))] += r.uniform(-1, 1) * 1.4
    ir = signal.sosfilt(signal.butter(1, [180, tone], 'band', fs=SR, output='sos'), ir)
    ir /= np.sqrt(np.sum(ir ** 2))
    y = signal.fftconvolve(x, ir)
    y[:len(x)] += x / wet
    return y * wet


def resample(x, rate):
    """Play faster (rate > 1, higher) or slower. rate may be an array: position moves by rate[i] per output sample."""
    if np.ndim(rate) == 0:
        pos = np.arange(0, len(x) - 1, float(rate))
    else:
        pos = np.cumsum(rate)
        pos = pos[(pos < len(x) - 1) & (pos >= 0)]
    return np.interp(pos, np.arange(len(x)), x)


def tail(x, db=-52, fade=0.012, head=0.0008):
    """Trims silence at both ends and fades, so a sprite slice can never click."""
    p = np.max(np.abs(x))
    if p <= 0:
        return x
    hot = np.flatnonzero(np.abs(x) > p * 10 ** (db / 20))
    a, b = max(0, hot[0] - n(0.001)), min(len(x), hot[-1] + n(fade))
    y = x[a:b].copy()
    f, h = min(len(y), n(fade)), min(len(y), n(head))
    y[-f:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(f) / f)
    y[:h] *= np.linspace(0, 1, h)
    return y


# ---------------------------------------------------------------- building blocks shared by many sounds

def click(f=2600, d=0.012, seed='click', q=1.2):
    """The contact transient: a few milliseconds of band-passed noise."""
    return bp(noise(d, seed), f, q) * decay(d, d / 5, 0.0003) * 3


def thump(d=0.2, f=(150, 55), tau=0.05, drop=0.03):
    """
    Body of an impact: a tone whose pitch falls quickly. The second and third harmonic die sooner; without them the
    sound would be a bare sine that hums on headphones and vanishes on laptop speakers.
    """
    x = tt(d)
    fr = f[1] + (f[0] - f[1]) * np.exp(-x / drop)
    y = sine(fr) + 0.45 * sine(2 * fr, ph=0.1) * np.exp(-x / tau) + 0.22 * sine(3 * fr, ph=0.2) * np.exp(-x / (tau * 0.6))
    return np.tanh(y * 1.3) * decay(d, tau * 0.85, 0.0008)


def puff(d=0.12, f=900, tau=0.03, seed='puff', q=0.7, a=0.001):
    return bp(noise(d, seed), f, q) * decay(d, tau, a) * 3


def bubble(f=600, d=0.07, rise=1.9, tau=0.02):
    """A single water bubble: a sine that rises as it shrinks."""
    return sine(sweep(d, f, f * rise, 1.6)) * decay(d, tau, 0.002)


def bell(d, f, tau=0.35, bright=1.0, seed='bell'):
    """Clean struck bar (glockenspiel family)."""
    return modal(d, ratios(f, [1, 2.76, 5.4, 8.93], [1, 0.42 * bright, 0.2 * bright, 0.08 * bright], [tau, tau * 0.45, tau * 0.2, tau * 0.1]), seed)


def mallet(d, f, tau=0.16, hard=1.0, seed='mallet'):
    """Marimba bar: strong fourth harmonic, very short upper partial, soft knock."""
    y = modal(d, ratios(f, [1, 3.93, 9.2], [1, 0.32 * hard, 0.1 * hard], [tau, tau * 0.28, tau * 0.1]), seed)
    return mix(d, y, (click(min(f * 3.2, 5000), 0.01, seed), 0.22 * hard))


def woosh(d, f0, f1, f2, q=1.1, peak=0.5, sharp=2.0, seed='woosh', color='pink'):
    """Air movement: noise through a band that rises to f1 as it passes, then falls to f2."""
    f = curve(d, [(0, f0), (d * peak, f1), (d, f2)], exp=True)
    x = noise(d, seed, color)
    return (bp(x, f, q) + 0.35 * bp(x, f * 2.1, q * 1.4)) * bump(d, peak, sharp) * 2.4


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)
