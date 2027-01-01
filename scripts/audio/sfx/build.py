"""
Renders every sound effect, levels it, and packs the sprites.

  /opt/audio/venv/bin/python scripts/audio/sfx/build.py                 render what changed, pack, check
  ... build.py --only jump,land                                         render just these (no packing)
  ... build.py --sheet jump,land                                        spectrogram sheet in .shots/audio/sheet.png
  ... build.py --report                                                 print the measurements of every sound

Loudness: each sound is stored near full scale (so the codec has something to work with) together with the playback gain
that puts it at its category's level. "Level" is the loudest moment of the K-weighted signal seen through a 60 ms window,
which matches how loud short sounds are perceived far better than their peak does.
"""
import argparse
import glob
import hashlib
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'audio', 'sfx')
WAVS = os.path.join(ROOT, '.shots', 'audio', 'sfx')

from dsp import SR, n, tail, norm  # noqa: E402
from registry import SOUNDS  # noqa: E402
import set_interface, set_flow, set_movement, set_impacts, set_weapons, set_items, set_creatures, set_retro_drums  # noqa: E402,F401

# Target level per category in dB (K-weighted, 60 ms window). At the default volumes the music peaks around -18 on this scale.
LEVEL = {
    'ui': -24.5, 'ui_loud': -20, 'flow': -16.5, 'big': -14, 'answer': -17.5, 'move': -21.5, 'step': -28, 'impact': -18,
    'weapon': -17.5, 'boom': -13.5, 'item': -20.5, 'crowd': -17, 'creature': -18, 'retro': -21, 'drum': -16,
}
# What the screens and controllers on a phone use (tests/firstload.test.ts compares). Everything else plays on the shared screen.
PHONE = ['ui_tap', 'ui_move', 'ui_confirm', 'ui_back', 'ui_error', 'ui_open', 'ui_close', 'ui_toggle', 'ui_type', 'ui_lock',
         'join', 'ready', 'vote', 'answer_lock', 'correct', 'wrong', 'count_tick', 'pop', 'place', 'crank', 'peel', 'slice', 'throw', 'eraser',
         'pencil', 'card', 'catch', 'ding', 'whoosh', 'sparkle', 'coin_many', 'sting_reveal']
GAP = 0.05
# A tick at a known place at the head of each sprite. The engine looks for it after decoding, which tells it exactly how many
# samples of encoder delay the browser left in, so slices are cut in the right place everywhere.
MARK_AT, MARK_LEN, HEAD = 0.05, 0.002, 0.12


def kweight(x):
    """ITU-R BS.1770 pre-filter, for 44.1 kHz."""
    x = signal.lfilter([1.5308412300498355, -2.6509799951536985, 1.1690790799210682], [1, -1.6636551132560202, 0.7125954280732254], x)
    return signal.lfilter([1, -2, 1], [1, -1.9891696736297957, 0.9891990357870394], x)


def level(x):
    k = kweight(np.concatenate([np.zeros(n(0.03)), x, np.zeros(n(0.06))])) ** 2
    w = n(0.06)
    c = np.cumsum(np.concatenate([[0], k]))
    return 10 * np.log10(max(1e-12, np.max(c[w:] - c[:-w]) / w)) - 0.691


def soft_limit(x, target_crest):
    """Shaves peaks that would otherwise keep a clicky sound from reaching its level."""
    for _ in range(6):
        x = norm(x, 0.92)
        if level(x) >= target_crest:
            break
        x = np.tanh(x * 1.35) / np.tanh(1.35)
    return norm(x, 0.89)


def fingerprint(name):
    """Changes when the sound's own source or the toolbox does, so rebuilds only touch what was edited."""
    import inspect
    s = SOUNDS[name]
    src = inspect.getsource(s['fn']) + repr((s['cat'], s['takes'], s['db']))
    mod = sys.modules[s['fn'].__module__]
    # helpers of the module that the function calls
    for w in sorted(set(re.findall(r'\b([A-Za-z_]\w*)\b', src))):
        o = getattr(mod, w, None)
        if inspect.isfunction(o) and o.__module__ == mod.__name__:
            src += inspect.getsource(o)
    for f in ('dsp.py', 'sf.py', 'throat.py', 'build.py'):
        with open(os.path.join(HERE, f)) as h:
            body = h.read()
        if f == 'build.py':
            body = body[body.index('def level'):body.index('def fingerprint')]
        src += body
    return hashlib.sha1(src.encode()).hexdigest()[:12]


def render(job):
    name, take = job
    s = SOUNDS[name]
    x = s['fn'](take) if s['takes'] > 1 else s['fn']()
    if not np.all(np.isfinite(x)):
        raise ValueError(f'{name}: not finite')
    x = signal.sosfilt(signal.butter(2, 28, 'high', fs=SR, output='sos'), np.concatenate([x, np.zeros(n(0.02))]))
    # The encoder drops everything above 16 kHz anyway; doing it here means the levels below are measured on what will be heard.
    x = signal.sosfilt(signal.butter(6, 15500, 'low', fs=SR, output='sos'), x)
    x = tail(x, -46, 0.02)
    x = soft_limit(x, LEVEL[s['cat']] + s['db'] + 1)
    key = name if take == 0 else f'{name}~{take + 1}'
    np.save(os.path.join(WAVS, f'{key}.npy'), x.astype(np.float32))
    return key


def keys(name):
    return [name if t == 0 else f'{name}~{t + 1}' for t in range(SOUNDS[name]['takes'])]


def load(key):
    return np.load(os.path.join(WAVS, f'{key}.npy')).astype(float)


def build(names, force=False):
    os.makedirs(WAVS, exist_ok=True)
    stamp = os.path.join(WAVS, 'stamps.json')
    old = json.load(open(stamp)) if os.path.exists(stamp) else {}
    now = {k: fingerprint(k) for k in names}
    todo = [k for k in names if force or old.get(k) != now[k] or not all(os.path.exists(os.path.join(WAVS, f'{q}.npy')) for q in keys(k))]
    jobs = [(k, t) for k in todo for t in range(SOUNDS[k]['takes'])]
    failed = []
    if jobs:
        with ProcessPoolExecutor(3) as ex:
            running = [(k, ex.submit(render, (k, t))) for k, t in jobs]
            for k, f in running:
                try:
                    f.result()
                except Exception as err:  # keep going, so one bad sound does not cost the whole batch
                    failed.append(k)
                    print(f'{k}: {type(err).__name__}: {err}', file=sys.stderr)
    old.update({k: v for k, v in now.items() if k not in failed})
    with open(stamp, 'w') as f:
        json.dump(old, f)
    if failed:
        sys.exit(f'failed: {sorted(set(failed))}')
    return todo


def measure(x):
    e = x ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    p = np.abs(np.fft.rfft(x)) ** 2
    cs = np.cumsum(e) / max(1e-12, e.sum())
    w = n(0.004)
    env = np.sqrt(np.convolve(e, np.ones(w) / w, 'same'))
    return dict(dur=len(x) / SR, peak=float(np.max(np.abs(x))), level=level(x), centroid=float((f * p).sum() / p.sum()),
                attack=float(np.argmax(env > env.max() * 0.7) / SR), t90=float(np.searchsorted(cs, 0.9) / SR),
                low=float(p[f < 120].sum() / p.sum()), high=float(p[f > 7000].sum() / p.sum()), ends=float(max(abs(x[0]), abs(x[-1]))))


def on_laptop(x):
    """How much of the level survives small speakers, which roll off steeply below 220 Hz. dB, 0 = everything."""
    return level(signal.sosfilt(signal.butter(4, 220, 'high', fs=SR, output='sos'), x)) - level(x)


def gain_for(name, x):
    s = SOUNDS[name]
    g = 10 ** ((LEVEL[s['cat']] + s['db'] - level(x)) / 20)
    return min(1.0, g)


def pack(names, stem, rate, boost=1.0, takes=9):
    """
    One mono MP3 with everything back to back; the gaps absorb the codec's pre- and post-echo.
    The JSON maps name -> [start, duration, gain, pitch spread if not 0.03]. 'mark' is where the sync tick peaks and 'v' the version of the MP3.
    """
    parts = [np.zeros(n(HEAD))]
    m = n(MARK_LEN)
    parts[0][n(MARK_AT):n(MARK_AT) + m] = 0.9 * np.sin(2 * np.pi * np.arange(m) / m)
    pos = n(HEAD)
    table = {}
    for name in names:
        for key in keys(name)[:takes]:
            x = load(key)
            v = SOUNDS[name]['vary']
            row = [round(pos / SR, 4), round(len(x) / SR, 3), round(min(1.0, gain_for(name, x) * boost), 3)]
            table[key] = row + ([v] if v != 0.03 else [])
            gap = n(GAP)
            parts += [x, np.zeros(gap)]
            pos += len(x) + gap
    y = np.concatenate(parts)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{stem}.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-abr', '1', '-b:a', rate,
                    '-compression_level', '0', '-map_metadata', '-1', path], input=y.astype(np.float32).tobytes(), check=True)
    with open(os.path.join(OUT, f'{stem}.json'), 'w') as f:
        with open(path, 'rb') as m:
            version = hashlib.sha1(m.read()).hexdigest()[:8]
        f.write(json.dumps({'mark': MARK_AT + MARK_LEN / 4, 'v': version, **table}, separators=(',', ':')))
    return y, os.path.getsize(path)


def verify(y, stem, names):
    """Decodes the finished file and compares every slice with what went in."""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(OUT, f'{stem}.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    z = np.frombuffer(raw, np.float32).astype(float)
    table = json.load(open(os.path.join(OUT, f'{stem}.json')))
    off = int(np.argmax(z[:n(HEAD)])) - (n(MARK_AT) + n(MARK_LEN) // 4)
    bad = []
    for key, row in table.items():
        if key in ('mark', 'v'):
            continue
        a, b = n(row[0]), n(row[0]) + n(row[1])
        s, q = y[a:b], z[a + off:b + off]
        k = min(len(s), len(q))
        err = np.sqrt(np.mean((s[:k] - q[:k]) ** 2)) / max(1e-9, np.sqrt(np.mean(s ** 2)))
        # Noise never survives a perceptual codec sample for sample, so the level is the real test and the error a coarse one.
        if err > 0.75 or abs(level(q) - level(s)) > 1.6:
            bad.append((key, round(err, 2), round(level(q) - level(s), 1)))
    return off, bad


# ---------------------------------------------------------------- spectrogram sheets

def cell(x, w=300, h=190, dur=None):
    """Log-frequency spectrogram (60 Hz to 16 kHz, bottom to top) with the waveform underneath."""
    dur = dur or len(x) / SR
    m = max(n(dur), 2048)
    y = np.zeros(m); y[:min(m, len(x))] = x[:m]
    N = 1024
    pad = np.concatenate([np.zeros(N // 2), y, np.zeros(N)])
    cols = np.linspace(0, m - 1, w).astype(int)
    win = np.hanning(N)
    fr = np.stack([pad[c:c + N] * win for c in cols])
    S = np.abs(np.fft.rfft(fr, 4 * N, axis=1))
    f = np.geomspace(60, 16000, h)
    idx = np.clip((f / SR * 4 * N), 0, S.shape[1] - 2)
    i0 = idx.astype(int)
    P = S[:, i0] * (1 - (idx - i0)) + S[:, i0 + 1] * (idx - i0)
    db = 20 * np.log10(P / max(1e-9, P.max()) + 1e-6)
    v = np.clip((db + 72) / 72, 0, 1).T[::-1]
    img = np.stack([np.clip(v * 2.2 - 0.6, 0, 1), np.clip(v * 1.9 - 0.95, 0, 1) + 0.12 * v, np.clip(np.where(v < 0.5, v * 1.4, 1.4 - v * 1.4), 0, 1)], -1)
    for mark in (100, 1000, 10000):
        r = h - 1 - int(np.argmin(np.abs(f - mark)))
        img[r, ::6] = 0.6
    wh = 46
    wave = np.zeros((wh, w, 3)) + 0.1
    seg = np.array_split(y, w)
    for i, s in enumerate(seg):
        a, b = int((1 - s.max()) * (wh - 1) / 2), int((1 - s.min()) * (wh - 1) / 2)
        wave[a:b + 1, i] = (0.3, 0.9, 0.6)
    return np.concatenate([img, wave])


def sheet(ks, path, across=5):
    cw, gap = 300, 8
    cells = [cell(load(k)) for k in ks]
    h = cells[0].shape[0]
    rows = (len(ks) + across - 1) // across
    W, H = across * (cw + gap), rows * (h + 26)
    img = np.zeros((H, W, 3)) + 0.05
    text = []
    for i, (k, c) in enumerate(zip(ks, cells)):
        x, y = (i % across) * (cw + gap), (i // across) * (h + 26) + 22
        img[y:y + h, x:x + cw] = c
        m = measure(load(k))
        text.append(f"drawtext=text='{k} {m['dur']:.2f}s {m['centroid']:.0f}Hz':x={x + 2}:y={y - 18}:fontsize=15:fontcolor=white")
    raw = (np.clip(img, 0, 1) * 255).astype(np.uint8).tobytes()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-i', '-', '-vf', ','.join(text), '-frames:v', '1', path], input=raw, check=True)


def expand(arg):
    out = []
    for a in arg.split(','):
        out += [k for k in SOUNDS if re.fullmatch(a.replace('*', '.*'), k)]
    return out


def official():
    with open(os.path.join(ROOT, 'src', 'shared', 'sounds.ts')) as f:
        s = f.read()
    return re.findall(r"'(\w+)'", s[s.index('SFX = ['):s.index('] as const')])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only')
    ap.add_argument('--sheet')
    ap.add_argument('--out', default=os.path.join(ROOT, '.shots', 'audio', 'sheet.png'))
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    if a.only or a.sheet:
        ks = expand(a.only or a.sheet)
        build(ks, a.force)
        if a.sheet:
            sheet([q for k in ks for q in keys(k)], a.out)
        for k in ks:
            for q in keys(k):
                m = measure(load(q))
                print(f"{q:16s} {m['dur']:.2f}s  level {m['level']:6.1f} gain {gain_for(k, load(q)):.2f}  centroid {m['centroid']:6.0f}  laptop {on_laptop(load(q)):5.1f}  attack {m['attack'] * 1000:4.0f}ms  t90 {m['t90']:.2f}  low {m['low']:.2f} high {m['high']:.2f}")
        return
    want = official()
    missing = [k for k in want if k not in SOUNDS]
    extra = [k for k in SOUNDS if k not in want]
    if missing or extra:
        sys.exit(f'missing: {missing}\nunknown: {extra}')
    done = build(want, a.force)
    print(f'rendered {len(done)} of {len(want)}')
    total = 0
    for k in want:
        for q in keys(k):
            x = load(q)
            m = measure(x)
            total += m['dur']
            short = LEVEL[SOUNDS[k]['cat']] + SOUNDS[k]['db'] - m['level']
            flags = [w for w, on in (('TOO QUIET', short > 0.5), ('CLICK', m['ends'] > 0.01), ('LONG', m['dur'] > 2.6), ('BASS ONLY', on_laptop(x) < -9), ('DC', abs(x.mean()) > 0.01), ('SLOW', m['attack'] > 0.25 and SOUNDS[k]['cat'] in ('ui', 'step', 'impact'))) if on]
            if flags or a.report:
                print(f"{q:16s} {m['dur']:.2f}s level {m['level']:6.1f} gain {gain_for(k, x):.2f} centroid {m['centroid']:6.0f} attack {m['attack'] * 1000:4.0f}ms low {m['low']:.2f} high {m['high']:.2f}  {' '.join(flags)}")
    y, size = pack(want, 'sprite', '72k')
    off, bad = verify(y, 'sprite', want)
    print(f'sprite: {len(want)} sounds, {total:.0f} s of sound, {size / 1024:.0f} KB, decode offset {off}, mismatches {bad}')
    y, size = pack(PHONE, 'phone', '48k', boost=1.9, takes=1)  # small speakers, and nothing else playing
    off, bad = verify(y, 'phone', PHONE)
    print(f'phone: {len(PHONE)} sounds, {len(y) / SR:.1f} s, {size / 1024:.0f} KB, decode offset {off}, mismatches {bad}')


if __name__ == '__main__':
    main()
