#!/usr/bin/env python3
"""
Renders the soundtrack:  /opt/audio/venv/bin/python scripts/audio/music/render.py [track...]

  --check       compose and run the harmony checks only
  --solo a,b    render only some parts of one track to a WAV next to the check output
  --wav DIR     also keep the masters as WAV
  --encode DIR  skip the mixing and encode the masters kept there again, for example at another bitrate
  --kbps N      bitrate for all tracks (each song has its own default)
  --plot DIR    write a spectrogram and a piano roll per track
  --jobs N      parallel processes (default 2)

Writes public/audio/music/<track>.mp3 and tracks.json (entries of tracks that were not rendered are kept).
"""
import argparse
import hashlib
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

REPEAT = 0.5            # seconds of the start that are repeated after the end
SPLICE = (0.2, 0.3)     # the engine jumps back somewhere in here, see splice()
LAME_SCALE = 0.95       # the encoder turns its input down by this much without saying so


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
        sf.write(wav, x.T.astype(np.float32) / np.float32(LAME_SCALE), 44100, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-abr', '1', '-b:a', f'{kbps}k',
                        '-joint_stereo', '1', '-compression_level', '0', '-ar', '44100', path], check=True)


def decode(path):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(float)


def splice(y, n):
    """
    Where to jump back, in samples. MP3 noise differs between the two copies of the loop start, so a fixed point can
    leave a small step, audible as a tick in quiet music. Takes the point where value and slope agree best.
    Returns (sample, step there relative to the loudest movement around it).
    """
    import numpy as np
    a, b = (int(t * 44100) for t in SPLICE)
    d = np.abs(y[:, a - 2 + n:b + 2 + n] - y[:, a - 2:b + 2]).max(0)
    cost = np.max([d[k:len(d) - 4 + k] for k in range(5)], axis=0)
    k = a + int(cost.argmin())
    played = np.concatenate([y[:, k + n - 2205:k + n], y[:, k:k + 2205]], 1)
    move = np.abs(np.diff(played, 2)).max(0)
    return k, float(move[2205 - 3:2205 + 1].max() / np.delete(move, slice(2205 - 8, 2205 + 8)).max())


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
    if opt['encode']:
        x, stems = sf.read(os.path.join(opt['encode'], f'{name}.wav'))[0].T[:, :-int(REPEAT * 44100)], {}
    else:
        x, stems = mixer.mix(song, solo=opt['solo'], log=log)
    if opt['solo']:
        sf.write(os.path.join(opt['wav'] or '.', f'{name}.solo.wav'), x.T, 44100)
        return name, None, [f'{name}: solo written']
    n = x.shape[1]
    rep = int(REPEAT * 44100)
    out = np.concatenate([x, x[:, :rep]], 1)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.mp3')
    encode(out, path, opt['kbps'] or song.kbps)
    if opt['wav']:
        sf.write(os.path.join(opt['wav'], f'{name}.wav'), out.T.astype(np.float32), 44100, subtype='FLOAT')
    y = decode(path)
    if opt['plot']:
        from engine import plot
        plot.spectrogram(y[:, :n], song, os.path.join(opt['plot'], f'{name}.spec.png'))
        plot.roll(song, os.path.join(opt['plot'], f'{name}.roll.png'))
    peak = 20 * np.log10(fx.true_peak(y[:, :n]))
    # The decoded file has to line up with the master, otherwise the loop points would be off.
    a, b = x.mean(0)[:44100 * 8], y.mean(0)[:44100 * 8]
    m = len(a) * 2
    cc = np.fft.irfft(np.fft.rfft(b, m) * np.conj(np.fft.rfft(a, m)), m)
    lag = int(np.argmax(cc))
    lag = lag - m if lag > m // 2 else lag
    size = os.path.getsize(path)
    start, step = splice(y, n)
    entry = dict(file=f'{name}.mp3', bpm=song.bpm, loopStart=round(start / 44100, 6), loopEnd=round((start + n) / 44100, 6), beats=song.beats, beatsPerBar=song.meter,
                 firstBeatAt=0, gain=song.master.get('gain', 1), seconds=round(out.shape[1] / 44100, 6),
                 v=hashlib.sha1(open(path, 'rb').read()).hexdigest()[:8])  # part of the URL, so the files can be cached for good
    lines = [f'== {name}: {song.seconds:.2f} s, {size / 1024:.0f} kB, {fx.loudness(y[:, :n]):.1f} LUFS, peak {peak:.2f} dBTP, '
             f'gap {check.gaps(x):.2f} s, seam {check.seam(x)}, mp3 lag {lag}, splice {step:.2f} ({time.time() - t:.0f} s)']
    if stems:
        lines += [f'   glue {log["glue_mean"]}/{log["glue_max"]} dB, limiter {log["limit_max"]} dB',
                  '   octaves ' + ' '.join(f'{c:g}:{v}' for c, v in zip(check.BANDS, check.bands(x))) + f' (matched {log["eq"]})',
                  '   per 4 bars ' + ' '.join(map(str, check.by_section(x, song))),
                  '   stands out ' + ' '.join(f'{k}:{v}' for k, v in check.audibility(stems).items()),
                  '   ' + check.bass_range(song)] + ['   ! ' + i for i in issues]
    if song.kick:
        lines.append('   kick against the grid: median %+.2f ms, 90%% within %.2f ms, drift %+.2f ms' % check.kick_grid(y[:, :n], song))
    return name, entry, lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tracks', nargs='*')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--solo')
    ap.add_argument('--wav')
    ap.add_argument('--plot')
    ap.add_argument('--encode')
    ap.add_argument('--kbps', type=int)
    ap.add_argument('--jobs', type=int, default=2)
    a = ap.parse_args()
    names = list(contract())
    todo = a.tracks or names
    for t in todo:
        if t not in names:
            raise SystemExit(f'unknown track {t}; one of {", ".join(names)}')
    opt = dict(check=a.check, solo=a.solo.split(',') if a.solo else None, wav=a.wav, plot=a.plot, encode=a.encode, kbps=a.kbps)
    failed = False
    # A fresh process per track: the sampler keeps some state, and a file must not depend on what was rendered before it.
    with ProcessPoolExecutor(max_workers=max(1, min(a.jobs, len(todo))), max_tasks_per_child=1) as pool:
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
