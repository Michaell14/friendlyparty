"""
Renders the announcer. Cathy Ray is a television set in a sequinned blazer, so she gets a broadcast chain rather than a dry booth.

  /opt/audio/venv/bin/python scripts/audio/voice.py                      render new or changed lines from lines.json
  ... voice.py --titles titles.json                                      also render game titles as title_<game id>
  ... voice.py --only win_1,go_2                                         just these
  ... voice.py --limit 40                                                stop after 40 renders (run again to continue)
  ... voice.py --report                                                  measurements of every line

A line is {"id", "text", "speed"?, "voice"?, "ipa"?}. ipa overrides the pronunciation (names, mostly); text stays the caption.

Titles may be {"game-id": "Title", ...}, [{"id": ..., "title" | "text": ...}, ...], or docs/GAMES.md itself.
Titles stay in the manifest until the next run with --titles; lines that disappear from lines.json are deleted.
public/audio/voice/lines.json maps id -> {t: text (for captions), d: seconds, h: hash of everything that shaped the file}.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'audio', 'voice')
MODEL, VOICES = '/opt/audio/kokoro-v1.0.onnx', '/opt/audio/voices-v1.0.bin'
SR = 24000
CHAIN = 'broadcast-6'  # bump when treat() changes, so every line is rendered again
BITRATE = '48k'

# bf_lily has by far the widest pitch range of the British voices (4 semitones of spread against 2), which is what makes a
# presenter sound awake; bf_emma steadies the articulation and af_bella adds a little transatlantic warmth.
CATHY = {'bf_lily': 0.55, 'bf_emma': 0.25, 'af_bella': 0.20}
SPEED = 1.1
MAX_SECONDS = 2.7


def load_model():
    import onnxruntime
    from kokoro_onnx import Kokoro
    o = onnxruntime.SessionOptions()
    o.intra_op_num_threads = 3
    return Kokoro.from_session(onnxruntime.InferenceSession(MODEL, o, providers=['CPUExecutionProvider']), VOICES)


def voice_for(kok, spec):
    """spec: a voice name, or a blend like {'bf_emma': 0.6, 'af_bella': 0.4}."""
    if isinstance(spec, str):
        return kok.get_voice_style(spec)
    total = sum(spec.values())
    return sum(kok.get_voice_style(k) * (w / total) for k, w in spec.items())


def kweight(x):
    """BS.1770 loudness weighting, designed for 24 kHz from its analogue prototypes."""
    def shelf(f0, q, db):
        a = 10 ** (db / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
        b = [a * ((a + 1) + (a - 1) * c + 2 * np.sqrt(a) * al), -2 * a * ((a - 1) + (a + 1) * c), a * ((a + 1) + (a - 1) * c - 2 * np.sqrt(a) * al)]
        d = [(a + 1) - (a - 1) * c + 2 * np.sqrt(a) * al, 2 * ((a - 1) - (a + 1) * c), (a + 1) - (a - 1) * c - 2 * np.sqrt(a) * al]
        return np.array(b) / d[0], np.array(d) / d[0]
    b, a = shelf(1681.97, 0.7072, 4.0)
    return signal.sosfilt(signal.butter(2, 38, 'high', fs=SR, output='sos'), signal.lfilter(b, a, x))


def loudness(x):
    """Gated loudness of a short line: mean power of the 100 ms frames within 12 dB of the loudest."""
    w = SR // 10
    k = np.concatenate([kweight(x), np.zeros(w)]) ** 2
    p = np.convolve(k, np.ones(w) / w, 'valid')[::w // 4]
    return 10 * np.log10(np.mean(p[p > p.max() * 0.063])) - 0.691


def peaking(f0, q, db):
    a = 10 ** (db / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    d = 1 + al / a
    return [(1 + al * a) / d, -2 * c / d, (1 - al * a) / d, 1.0, -2 * c / d, (1 - al / a) / d]


def follow(x, attack, release):
    """Envelope in 1 ms steps, fast up and slow down."""
    hop = SR // 1000
    m = len(x) // hop + 1
    e = np.sqrt(np.array([np.mean(x[i * hop:(i + 1) * hop] ** 2) if i * hop < len(x) else 0.0 for i in range(m)]) + 1e-12)
    up, dn = np.exp(-1 / attack), np.exp(-1 / release)
    out = np.empty(m); s = e[0]
    for i, v in enumerate(e):
        k = up if v > s else dn
        s = k * s + (1 - k) * v
        out[i] = s
    return np.interp(np.arange(len(x)), np.arange(m) * hop, out)


def trim(x):
    w = SR // 100
    e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same'))
    hot = np.flatnonzero(e > e.max() * 0.018)
    return x[max(0, hot[0] - int(0.012 * SR)):min(len(x), hot[-1] + int(0.05 * SR))]


def treat(x):
    x = trim(np.asarray(x, float))
    x = x / np.max(np.abs(x)) * 0.7
    sos = np.vstack([signal.butter(2, 95, 'high', fs=SR, output='sos'), [peaking(310, 1.0, -2.5)], [peaking(3300, 0.8, 3.5)], [peaking(8200, 0.7, 3.0)]])
    x = signal.sosfilt(sos, x)
    # 3:1 above -24 dB, then the gain comes back: every word reaches the back of the living room.
    env = 20 * np.log10(follow(x, 4, 90) + 1e-6)
    x = x * 10 ** (np.minimum(0, -(env + 24) * (1 - 1 / 3)) / 20)
    x = x / np.max(np.abs(x))
    # A trace of her own loudspeaker: the mid-band, overdriven, tucked underneath.
    horn = np.tanh(signal.sosfilt(signal.butter(2, [650, 3400], 'band', fs=SR, output='sos'), x) * 4) * 0.075
    x = x + horn
    # Studio slapback, dark and quiet.
    d = int(0.083 * SR)
    wet = signal.sosfilt(signal.butter(1, [350, 2600], 'band', fs=SR, output='sos'), x)
    y = np.concatenate([x, np.zeros(int(0.16 * SR))])
    y[d:d + len(wet)] += wet[:len(y) - d] * 0.085
    y *= 10 ** ((-15.5 - loudness(y)) / 20)
    y = np.tanh(y * 1.0 / 0.94) * 0.94 if np.max(np.abs(y)) > 0.85 else y
    f = int(0.05 * SR)
    y[-f:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(f) / f)
    y[:48] *= np.linspace(0, 1, 48)
    return y


def encode(x, path):
    # Constant bitrate, so that every decoder agrees about the duration.
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', BITRATE, '-compression_level', '0', '-map_metadata', '-1', path],
                   input=x.astype(np.float32).tobytes(), check=True)


def read_titles(path):
    with open(path) as f:
        text = f.read()
    if path.endswith('.md'):
        rows = re.findall(r'^###\s+\d+\s+·\s+([\w-]+)\s+—\s+"(.+?)"', text, re.M)
    else:
        data = json.loads(text)
        rows = list(data.items()) if isinstance(data, dict) else [(e['id'], e.get('title') or e['text']) for e in data]
    return [{'id': f'title_{k}', 'text': t if t[-1] in '!?.' else t + '!', 'speed': 1.02} for k, t in rows]


def stamp(line):
    v = line.get('voice') or CATHY
    return hashlib.sha1(json.dumps([line['text'], v, line.get('speed', SPEED), CHAIN, BITRATE, line.get('ipa')], sort_keys=True).encode()).hexdigest()[:8]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', default=os.path.join(HERE, 'lines.json'))
    ap.add_argument('--titles')
    ap.add_argument('--only')
    ap.add_argument('--limit', type=int, default=10 ** 9)
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    man_path = os.path.join(OUT, 'lines.json')
    man = json.load(open(man_path)) if os.path.exists(man_path) else {}
    with open(a.lines) as f:
        lines = json.load(f)
    if a.titles:
        lines += read_titles(a.titles)
    ids = [e['id'] for e in lines]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f'duplicate ids: {sorted(dup)}')

    def save():
        with open(man_path, 'w') as f:
            f.write(json.dumps({k: man[k] for k in sorted(man)}, ensure_ascii=False, separators=(',', ':')))

    gone = [k for k in man if k not in ids and (a.titles or not k.startswith('title_'))]
    for k in gone:
        man.pop(k)
        p = os.path.join(OUT, f'{k}.mp3')
        if os.path.exists(p):
            os.remove(p)
    todo = [e for e in lines if man.get(e['id'], {}).get('h') != stamp(e) or not os.path.exists(os.path.join(OUT, f"{e['id']}.mp3"))]
    if a.only:
        want = set(a.only.split(','))
        todo = [e for e in lines if e['id'] in want]
    kok = load_model() if todo else None
    for e in todo[:a.limit]:
        x, sr = kok.create(e.get('ipa') or e['text'], is_phonemes='ipa' in e, voice=voice_for(kok, e.get('voice') or CATHY), speed=e.get('speed', SPEED), lang='en-gb',
                           sentence_pause=0.16, clause_pause=0.05)
        assert sr == SR
        y = treat(x)
        encode(y, os.path.join(OUT, f"{e['id']}.mp3"))
        d = round(len(y) / SR, 2)
        man[e['id']] = {'t': e['text'], 'd': d, 'h': stamp(e)}
        if d > MAX_SECONDS:
            print(f"too long: {e['id']} {d}s  {e['text']}")
        save()
    save()
    left = max(0, len(todo) - a.limit)
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(todo) - left} rendered, {left} left, {len(man)} lines, {sum(v["d"] for v in man.values()):.0f} s, {size / 1024:.0f} KB')
    if a.report:
        for k in sorted(man):
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(OUT, f'{k}.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
            z = np.frombuffer(raw, np.float32).astype(float)
            chars = len(re.sub(r'\W', '', man[k]['t']))
            print(f"{k:16s} {man[k]['d']:.2f}s  loud {loudness(z):6.1f}  peak {np.max(np.abs(z)):.2f}  {chars / man[k]['d']:4.1f} letters/s  {man[k]['t']}")


if __name__ == '__main__':
    main()
