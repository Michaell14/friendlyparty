"""Real instruments: short phrases rendered with fluidsynth from the MIT-licensed General MIDI soundfonts."""
import hashlib
import json
import os
import subprocess
import tempfile
import mido
import numpy as np
import soundfile
from dsp import SR, n

FLUID = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
MUSE = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
CACHE = os.path.join(os.path.dirname(__file__), '..', '..', '..', '.shots', 'audio', 'cache')

# General MIDI programs used below
GLOCK, MUSICBOX, VIBES, MARIMBA, XYLO, TUBULAR = 9, 10, 11, 12, 13, 14
TREMOLO, PIZZ, HARP, TIMPANI, STRINGS, ORCHHIT = 44, 45, 46, 47, 48, 55
TRUMPET, TROMBONE, TUBA, MUTED, HORN, BRASS, BARI, BASSOON, CLARINET, PICCOLO, WHISTLE = 56, 57, 58, 59, 60, 61, 67, 70, 71, 72, 78
BANJO = 105


def play(parts, d, font=FLUID, reverb=0.12, gain=0.7):
    """
    parts: [{'prog': int | None (drums), 'notes': [(start, length, pitch, velocity), ...], 'bend': [(t, semitones)], 'vol': 0..127, 'mod': 0..127}]
    Returns d seconds of mono audio.
    """
    key = hashlib.sha1(json.dumps([parts, d, font, reverb, gain, 3], default=float).encode()).hexdigest()[:16]
    path = os.path.join(CACHE, f'sf_{key}.npy')
    if os.path.exists(path):
        return np.load(path)
    os.makedirs(CACHE, exist_ok=True)
    mid = mido.MidiFile(ticks_per_beat=1000)  # 60 bpm below, so one tick is one millisecond
    tr = mido.MidiTrack()
    mid.tracks.append(tr)
    ev = [(0, 0, mido.MetaMessage('set_tempo', tempo=1_000_000))]
    ch = 0
    for p in parts:
        drums = p.get('prog') is None
        c = 9 if drums else ch
        if not drums:
            ch += 1
            if ch == 9:
                ch = 10
        ev.append((0, 1, mido.Message('program_change', channel=c, program=p.get('kit', 0) if drums else p['prog'])))
        ev.append((0, 1, mido.Message('control_change', channel=c, control=7, value=int(p.get('vol', 100)))))
        ev.append((0, 1, mido.Message('control_change', channel=c, control=10, value=64)))
        if 'mod' in p:
            ev.append((0, 1, mido.Message('control_change', channel=c, control=1, value=int(p['mod']))))
        if 'bend' in p:
            for ctl, val in ((101, 0), (100, 0), (6, 12), (38, 0)):  # bend range +-12 semitones
                ev.append((0, 1, mido.Message('control_change', channel=c, control=ctl, value=val)))
            for t, semi in p['bend']:
                ev.append((0.02 + t, 2, mido.Message('pitchwheel', channel=c, pitch=int(max(-8192, min(8191, semi / 12 * 8191))))))
        for s, l, k, v in p['notes']:
            ev.append((0.02 + s, 4, mido.Message('note_on', channel=c, note=int(k), velocity=int(max(1, min(127, v))))))
            ev.append((0.02 + s + l, 3, mido.Message('note_off', channel=c, note=int(k), velocity=0)))
    ev.append((d + 0.3, 9, mido.Message('control_change', channel=0, control=64, value=0)))
    ev.sort(key=lambda e: (e[0], e[1]))
    now = 0
    for t, _, m in ev:
        tick = int(round(t * 1000))
        tr.append(m.copy(time=max(0, tick - now)))
        now = max(now, tick)
    with tempfile.TemporaryDirectory() as tmp:
        mp, wp = os.path.join(tmp, 'a.mid'), os.path.join(tmp, 'a.wav')
        mid.save(mp)
        subprocess.run(['fluidsynth', '-ni', '-F', wp, '-r', str(SR), '-g', str(gain), '-C', '0', '-R', '1' if reverb else '0',
                        '-o', f'synth.reverb.level={reverb}', '-o', 'synth.reverb.room-size=0.35', '-o', 'synth.reverb.damp=0.4', font, mp],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x, sr = soundfile.read(wp)
    assert sr == SR
    x = x.mean(axis=1)[n(0.02):]
    y = np.zeros(n(d))
    k = min(len(x), len(y))
    y[:k] = x[:k]
    np.save(path, y)
    return y


def notes(seq, vel=100, gate=0.9):
    """[(start, length, pitch or [pitches]), ...] -> note tuples."""
    out = []
    for s, l, p in seq:
        for q in (p if isinstance(p, (list, tuple)) else [p]):
            out.append((s, l * gate, q, vel))
    return out
