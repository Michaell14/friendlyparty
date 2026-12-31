#!/usr/bin/env python3
"""
Renders the soundtrack:  /opt/audio/venv/bin/python scripts/audio/music/render.py [track...]

  --check       compose and run the harmony checks only
  --solo a,b    render only some parts of one track to a WAV next to the check output
  --wav DIR     also keep the masters as WAV
  --jobs N      parallel processes (default 2)

Writes public/audio/music/<track>.mp3 and tracks.json (entries of tracks that were not rendered are kept).
"""
import argparse
import importlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'audio', 'music')
sys.path.insert(0, HERE)
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'):
    os.environ.setdefault(v, '1')

PAD = 0.25       # the engine loops from here ...
REPEAT = 0.5     # ... and this much of the start is repeated after the end


def contract():
    """Track names and tempi from the shared contract, so the two cannot drift apart."""
    src = open(os.path.join(ROOT, 'src', 'shared', 'sounds.ts')).read()
    block = src[src.index('TRACK_BPM'):]
    return {m[1]: int(m[2]) for m in re.finditer(r'(\w+): (\d+)', block[block.index('{'):block.index('};')])}


def compose(name):
    song = importlib.import_module(f'songs.{name}').compose()
    want = contract()[name]
    if song.name != name or song.bpm != want:
        raise SystemExit(f'{name}: tempo {song.bpm} but the contract says {want}')
    return song


def encode(x, path, kbps):
    import numpy as np
    import soundfile as sf
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 'x.wav')
        sf.write(wav, x.T.astype(np.float32), 44100, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-abr', '1', '-b:a', f'{kbps}k',
                        '-joint_stereo', '1', '-compression_level', '0', '-ar', '44100', path], check=True)


def decode(path):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(float)


def one(job):
    try:
        return render(job)
    except Exception:  # one broken song must not lose the others
        return job[0], None, [f'== {job[0]}: FAILED', traceback.format_exc()]


def render(job):
    name, opt = job
    import numpy as np
    import soundfile as sf
    from engine import check, fx, mixer
    t = time.time()
    try:
        song = compose(name)
    except ValueError as e:  # a typo in the notation: say where, without a stack trace
        return name, None, [f'== {name}: ERROR {e}']
    issues = check.harmony(song)
    if opt['check']:
        return name, None, [f'== {name}: {song.bars} bars, {song.seconds:.1f} s; {check.bass_range(song)}'] + ['   ' + i for i in issues]
    log = {}
    x, stems = mixer.mix(song, solo=opt['solo'], log=log)
    if opt['solo']:
        sf.write(os.path.join(opt['wav'] or '.', f'{name}.solo.wav'), x.T, 44100)
        return name, None, [f'{name}: solo written']
    n = x.shape[1]
    rep = int(REPEAT * 44100)
    out = np.concatenate([x, x[:, :rep]], 1)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.mp3')
    encode(out, path, song.kbps)
    if opt['wav']:
        sf.write(os.path.join(opt['wav'], f'{name}.wav'), out.T.astype(np.float32), 44100, subtype='FLOAT')
    y = decode(path)
    peak = 20 * np.log10(fx.true_peak(y[:, :n]))
    # The decoded file has to line up with the master, otherwise the loop points would be off.
    a, b = x.mean(0)[:44100 * 8], y.mean(0)[:44100 * 8]
    m = len(a) * 2
    cc = np.fft.irfft(np.fft.rfft(b, m) * np.conj(np.fft.rfft(a, m)), m)
    lag = int(np.argmax(cc))
    lag = lag - m if lag > m // 2 else lag
    size = os.path.getsize(path)
    loop = [int(PAD * 44100), int(PAD * 44100) + n]
    entry = dict(file=f'{name}.mp3', bpm=song.bpm, loopStart=PAD, loopEnd=round(loop[1] / 44100, 6), beats=song.beats, beatsPerBar=song.meter,
                 firstBeatAt=0, gain=song.master.get('gain', 1), seconds=round(out.shape[1] / 44100, 6))
    seam = float(np.abs(y[:, loop[0] - 2000:loop[0] + 2000] - y[:, loop[1] - 2000:loop[1] + 2000]).max()) if y.shape[1] > loop[1] + 2000 else 9
    lines = [f'== {name}: {song.seconds:.2f} s, {size / 1024:.0f} kB, {log["lufs"]} LUFS, decoded peak {peak:.2f} dBTP, glue {log["glue_mean"]}/{log["glue_max"]} dB, limiter {log["limit_max"]} dB, '
             f'gap {check.gaps(x):.2f} s, seam {check.seam(x)}, mp3 lag {lag}, loop mismatch {seam:.3f} ({time.time() - t:.0f} s)',
             '   octaves ' + ' '.join(f'{c:g}:{v}' for c, v in zip(check.BANDS, check.bands(x))) + f' (matched {log["eq"]})',
             '   per 4 bars ' + ' '.join(map(str, check.by_section(x, song))),
             '   stands out ' + ' '.join(f'{k}:{v}' for k, v in check.audibility(stems).items()),
             '   ' + check.bass_range(song)] + ['   ! ' + i for i in issues]
    return name, entry, lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tracks', nargs='*')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--solo')
    ap.add_argument('--wav')
    ap.add_argument('--jobs', type=int, default=2)
    a = ap.parse_args()
    names = list(contract())
    todo = a.tracks or names
    for t in todo:
        if t not in names:
            raise SystemExit(f'unknown track {t}; one of {", ".join(names)}')
    opt = dict(check=a.check, solo=a.solo.split(',') if a.solo else None, wav=a.wav)
    failed = False
    with ProcessPoolExecutor(max_workers=max(1, min(a.jobs, len(todo)))) as pool:
        for name, entry, lines in pool.map(one, [(t, opt) for t in todo]):
            print('\n'.join(lines), flush=True)
            failed |= entry is None and not (a.check or a.solo)
            if entry:
                store(names, name, entry)
    sys.exit(1 if failed else 0)


def store(names, name, entry):
    path = os.path.join(OUT, 'tracks.json')
    table = json.load(open(path)) if os.path.exists(path) else {}
    table[name] = entry
    body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(table[k])}' for k in names if k in table)
    with open(path, 'w') as f:
        f.write('{\n' + body + '\n}\n')
    total = sum(os.path.getsize(os.path.join(OUT, e['file'])) for e in table.values())
    print(f'   {len(table)}/{len(names)} tracks, {total / 1e6:.2f} MB', flush=True)


if __name__ == '__main__':
    main()
