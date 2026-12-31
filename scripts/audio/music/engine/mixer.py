"""Turns a Song into audio: renders each part on its own, treats and balances it, then masters the sum."""
import zlib
import numpy as np
from . import fx, synth as Y
from .sampler import DRUM_KEYS, SR, calibrate, synth

TAIL = 6.0
CHANNELS = [c for c in range(16) if c != 9]
GROUPS = {'k': 'k', 'K': 'k', 's': 's', 'S': 's', 'rim': 's', 'clap': 's', 'brush': 's', 'h': 'h', 'p': 'h', 'o': 'h', 'shk': 'h', 'cab': 'h', 'mar': 'h', 'tamb': 'h',
          'cr': 'cy', 'cr2': 'cy', 'splash': 'cy', 'china': 'cy', 'ride': 'cy', 'ride2': 'cy', 'bell': 'cy', 'chk': 'ck', 't1': 't', 't2': 't', 't3': 't', 't4': 't', 't5': 't', 't6': 't'}
GROUP_LEVEL = {'k': -21.0, 's': -21.0, 'h': -31.0, 'cy': -30.0, 'ck': -26.0, 't': -25.0, 'pc': -28.0}
GROUP_REV = {'k': -34.0, 's': -17.0, 'h': -24.0, 'cy': -20.0, 'ck': -18.0, 't': -17.0, 'pc': -17.0}
GROUP_EQ = {'k': [('pk', 320, -3, 0.9), ('lp', 9000)], 's': [('hp', 110)], 'h': [('hp', 380), ('hs', 10500, -3)], 'cy': [('hp', 320), ('hs', 9500, -4)],
            'ck': [('hp', 300), ('hs', 9500, -3)], 't': [('hp', 60), ('pk', 380, -3, 0.8)], 'pc': [('hp', 160)]}
# Seen from the audience: hats a little right, toms sweeping across.
LANE_PAN = {'h': 0.18, 'p': 0.18, 'o': 0.18, 'cr': -0.3, 'cr2': 0.4, 'ride': 0.35, 'bell': 0.35, 'splash': -0.1, 'china': 0.4,
            't1': -0.3, 't2': -0.15, 't3': 0.0, 't4': 0.12, 't5': 0.25, 't6': 0.35,
            'bo1': -0.35, 'bo2': -0.2, 'cg1': 0.3, 'cg2': 0.35, 'cg3': 0.22, 'tim1': -0.4, 'tim2': -0.25, 'ago1': 0.45, 'ago2': 0.3,
            'shk': -0.3, 'cab': -0.35, 'mar': -0.3, 'tamb': 0.3, 'cow': 0.25, 'clv': -0.4, 'wb1': -0.25, 'wb2': 0.05, 'guiro': 0.4, 'guiro2': 0.4, 'tri1': 0.4, 'tri2': 0.4}


def _rng(song, name):
    return np.random.default_rng(zlib.crc32(f'{song.name}/{name}/{song.seed}'.encode()))


def wrap(x, n):
    out = np.zeros((2, n))
    for a in range(0, x.shape[1], n):
        s = x[:, a:a + n]
        out[:, :s.shape[1]] += s
    return out


def timed(song, part):
    """Notes in seconds with humanised start and velocity: (start, end, pitch, vel, marks, note)."""
    cfg = part.cfg
    ms, dv = cfg.get('human', (5.0, 0.06))
    rng = _rng(song, part.name + '/human')
    gate = cfg.get('gate', 0.92)
    shift = cfg.get('shift', 0.0) / 1000
    out, last = [], {}
    drift = 0.0
    for x in sorted(part.notes, key=lambda n: (n.t, n.pitch)):
        # Notes of one chord share most of their timing error; a player drifts slowly rather than jumping around.
        key = round(x.t, 3)
        if key not in last:
            drift = 0.6 * drift + 0.8 * rng.normal(0, ms / 1000)
            last = {key: (drift, rng.normal(0, dv))}
        d, v = last[key]
        g = x.gate if x.gate is not None else gate
        if "'" in x.marks:
            g = min(g, 0.45)
        if '~' in x.marks:
            g = 1.02
        t0 = song.sec(x.t, x.straight)
        t1 = song.sec(x.t + x.dur * g, x.straight)
        vel = x.vel * part.gain_at(x.t) * (1 + v + rng.normal(0, dv / 2))
        t0h = t0 + float(np.clip(d + rng.normal(0, ms / 4000), -0.02, 0.02)) + shift
        out.append((t0h, max(t0h + 0.03, t1 + shift + min(0, d)), x.pitch, float(np.clip(vel, 0.03, 1.0)), x.marks, x))
    return out


def render_sampled(song, part, inst, notes):
    cfg = part.cfg
    font, bank, prog = inst.split(':')
    BR = 12
    setups = {c: (font, int(bank), int(prog), cfg.get('gens', {}), cfg.get('cc', {}), BR) for c in CHANNELS}
    ev, k = [], 0
    vibmax, vibdelay = cfg.get('vib', (0, 0.2))
    lead_in = 0.05
    order = sorted(notes)
    cal = calibrate(inst, cfg.get('gens', {}), [o[2] for o in order])
    for i, (t0, t1, p, v, marks, x) in enumerate(order):
        c = CHANNELS[k % len(CHANNELS)]
        k += 1
        t0, t1 = t0 + lead_in, t1 + lead_in
        written = p
        p, base, gain = cal[p]
        bend = lambda semis, base=base: 8192 + float(np.clip((base + semis) / BR, -1, 1)) * 8191
        m = int(np.clip(round(127 * v ** 0.8 * 10 ** (gain / 40)), 1, 127))  # level follows velocity squared
        ev += [(t0 - 0.004, 'bend', c, bend(0), 0), (t0 - 0.004, 'cc', c, 1, 0)]
        if '%' in marks:
            per = song.sec(cfg.get('roll', 0.5))
            n = max(1, int(round((t1 - t0) / per)))
            for j in range(n):
                a = t0 + j * per
                ev += [(a, 'on', c, p, int(m * (0.94 if j % 2 else 0.8) * (0.8 + 0.2 * j / n))), (a + per * 0.92, 'off', c, p, 0)]
            continue
        if 'g' in marks or 'G' in marks:
            q = p - (1 if 'g' in marks else 2)
            ev += [(max(0, t0 - 0.03), 'on', c, q, int(m * 0.8)), (t0 + 0.012, 'off', c, q, 0)]
            t0 += 0.022
        if '^' in marks:
            depth = cfg.get('scoop', 1.6)
            for j in range(9):
                ev.append((t0 - 0.002 + j * 0.01, 'bend', c, bend(-depth * (1 - j / 8) ** 1.5), 0))
        if '\\' in marks:
            a = t0 + (t1 - t0) * 0.6
            t1 = max(t1, a + 0.24)
            for j in range(1, 15):
                ev.append((a + (t1 - a) * j / 14, 'bend', c, bend(-cfg.get('fall', 7) * (j / 14) ** 1.5), 0))
        if '/' in marks and i + 1 < len(order):
            up = float(np.clip(order[i + 1][2] - written, -11, 11))
            a = t1 - min(0.11, (t1 - t0) * 0.45)
            for j in range(1, 9):
                ev.append((a + (t1 - a) * j / 8, 'bend', c, bend(up * (j / 8) ** 1.3), 0))
        amt = max(vibmax, 72 if 'v' in marks else 0)
        if amt and t1 - t0 > vibdelay + 0.12:
            for j in range(1, 7):
                ev.append((t0 + vibdelay + j * 0.045, 'cc', c, 1, int(amt * j / 6)))
        shape = cfg.get('expr')
        if shape and t1 - t0 > 0.3:
            a, b = shape
            for j in range(12):
                ev.append((t0 + (t1 - t0) * j / 12, 'cc', c, 11, int(np.clip(a + (b - a) * j / 11, 1, 127))))
        elif shape:
            ev.append((t0 - 0.003, 'cc', c, 11, int(max(shape))))
        ev += [(t0, 'on', c, p, m), (t1, 'off', c, p, 0)]
    y = synth().render(ev, song.seconds + TAIL, setups)
    return np.roll(wrap(y, song.n), -int(lead_in * SR), axis=1)


def render_voice(song, part, name, opts, notes):
    rng = _rng(song, part.name + '/voice')
    fn = Y.VOICES[name]
    n2 = song.n * Y.OS
    buf = np.zeros((2, n2))
    for t0, t1, p, v, marks, x in sorted(notes):
        o = dict(opts)
        if '^' in marks and name in ('chip', 'chiptri'):
            o['slide'] = -3
        y = fn(Y.hz(p), t1 - t0, v, rng, **o)
        if y.ndim == 1:
            y = np.stack([y, y])
        i = int(round(t0 * Y.R)) % n2
        while y.shape[1]:
            m = min(y.shape[1], n2 - i)
            buf[:, i:i + m] += y[:, :m]
            y, i = y[:, m:], 0
    return fx.resample(buf, song.n)


def render_line(song, part, opts, notes):
    """Gliding voices run through the loop point: the last bars are played again in front so the seam is continuous."""
    lead = min(2.0, song.seconds / 4)
    shifted = [(a + lead - song.seconds, b + lead - song.seconds, p, v, m) for a, b, p, v, m, _ in notes if b > song.seconds - lead]
    seq = [(max(0, a), b, p, v, m) for a, b, p, v, m in shifted] + [(a + lead, b + lead, p, v, m) for a, b, p, v, m, _ in notes]
    seq.sort()
    o = dict(opts)
    filt = o.pop('filter', None)
    y, f, a = Y.line(seq, song.seconds + lead + 1.0, **o)
    if filt:
        lo, hi = filt[:2]
        q = filt[2] if len(filt) > 2 else 0.9
        cut = lo + (hi - lo) * a[::96]
        y = fx.sweep(y, cut, q=q, block=96, sr=Y.R, stages=2)
    # Anything sounding past the end is already present in the replayed lead-in.
    y = y[int(lead * Y.R):int(lead * Y.R) + song.n * Y.OS]
    y = fx.resample(y[None], song.n)
    return np.concatenate([y, y])


def _place(buf, y, t, g, p):
    n = buf.shape[1]
    y = fx.pan(np.stack([y, y]) if y.ndim == 1 else y, p) * g
    i = int(round(t * SR)) % n
    while y.shape[1]:
        m = min(y.shape[1], n - i)
        buf[:, i:i + m] += y[:, :m]
        y, i = y[:, m:], 0


def drum_hits(song, part):
    """Expand flams, drags and rolls; humanise. Returns {lane: [(time, vel)]}."""
    ms, dv = part.cfg.get('human', (3.0, 0.07))
    lay = part.cfg.get('lay', {})
    rng = _rng(song, part.name + '/human')
    out = {}
    for h in sorted(part.hits, key=lambda h: (h.t, h.lane)):
        t = song.sec(h.t, h.straight) + float(np.clip(rng.normal(0, ms / 1000), -0.009, 0.009)) + lay.get(h.lane, 0) / 1000
        v = float(np.clip(h.vel * part.gain_at(h.t) * (1 + rng.normal(0, dv)), 0.04, 1))
        dst = out.setdefault(h.lane, [])
        six = song.sec(1, True)
        if h.kind == 'f':
            dst.append((t - 0.026, v * 0.4))
        elif h.kind == 'd':
            dst += [(t - six * 0.5, v * 0.28), (t - six * 0.25, v * 0.34)]
        elif h.kind == 'r':
            for j in range(1, 4):
                dst.append((t + six * j / 4, v * (0.7 if j % 2 else 0.85)))
        dst.append((t, v))
    return out


def render_drums(song, part):
    """Returns {group: stereo stem}."""
    cfg = part.cfg
    font, prog = cfg.get('kit', 'M:0').split(':')
    voices = cfg.get('voices', {})
    lanes = drum_hits(song, part)
    rng = _rng(song, part.name + '/drums')
    stems = {}
    for lane, hits in lanes.items():
        g = GROUPS.get(lane, 'pc')
        srcs = voices.get(lane, ['sf'])
        srcs = [srcs] if isinstance(srcs, (str, tuple)) else srcs
        stem = np.zeros((2, song.n))
        p = {**LANE_PAN, **cfg.get('pans', {})}.get(lane, 0.0)
        for src in srcs:
            name, opts = (src, {}) if isinstance(src, str) else (src[0], src[1])
            opts = dict(opts)
            gain = opts.pop('gain', 1.0)
            if name == 'sf':
                key = opts.get('key', DRUM_KEYS.get({'chk': 'cr'}.get(lane, lane)))
                chans = [0] if g in ('h', 'cy') else [0, 1, 2]
                setups = {c: (font, 128, int(prog), {'fine': (0, 7, -7)[c], **cfg.get('gens', {}).get(lane, {})}, {}, 2) for c in chans}
                ev = []
                for i, (t, v) in enumerate(hits):
                    c = chans[i % len(chans)]
                    m = int(np.clip(round(127 * v ** 0.75), 1, 127))
                    ev += [(t + 0.05, 'on', c, key, m), (t + 0.05 + opts.get('len', 1.8), 'off', c, key, 0)]
                y = np.roll(wrap(synth().render(ev, song.seconds + TAIL, setups), song.n), -int(0.05 * SR), axis=1)
                y = fx.pan(y, p, 0.8) * gain
                stem += y / (np.abs(y).max() + 1e-9)
            else:
                b = np.zeros((2, song.n))
                variants = [Y.DRUMS[name](rng, **opts) for _ in range(3 if name not in ('rise', 'crash') else 1)]
                for i, (t, v) in enumerate(hits):
                    y = variants[i % len(variants)]
                    _place(b, y, t - (len(y) / SR if name == 'rise' else 0), v ** 1.4, p)
                stem += b / (np.abs(b).max() + 1e-9) * gain
        if lane == 'chk':
            env = np.zeros(song.n)
            e = np.concatenate([np.ones(int(0.10 * SR)), np.linspace(1, 0, int(0.09 * SR))])
            for t, v in hits:
                _place2(env, e, t)
            stem *= env
        if lane == 'o' or lane == 'h':
            stems.setdefault('_hat', []).append((lane, stem, hits))
            continue
        stems[g] = stems.get(g, 0) + stem * cfg.get('mix', {}).get(lane, 1.0)
    for lane, stem, hits in stems.pop('_hat', []):
        closes = [t for t, _ in lanes.get('h', []) + lanes.get('p', [])]
        if lane == 'o' and closes:
            stem = stem * _choke(song.n, [t for t, _ in hits], closes)
        stems['h'] = stems.get('h', 0) + stem * cfg.get('mix', {}).get(lane, 1.0)
    return stems


def _place2(env, e, t):
    i = (np.arange(len(e)) + int(round(t * SR))) % len(env)
    env[i] = np.maximum(env[i], e)


def _choke(n, opens, closes):
    """An open hi-hat rings only until the next closed or pedal stroke."""
    env = np.zeros(n)
    length = n / SR
    for o in opens:
        nxt = min(((c - o) % length for c in closes if (c - o) % length > 0.03), default=length)
        i = np.arange(int((o - 0.004) * SR), int((o + min(nxt, 2.0)) * SR)) % n
        env[i] = 1
    return fx.uniform_filter1d(env, 160, mode='wrap')


FX = {
    'drive': fx.drive, 'amp': fx.amp, 'chorus': fx.chorus, 'tremolo': fx.tremolo, 'wah': fx.wah, 'phaser': fx.phaser,
}


def inserts(x, chain):
    run = []
    for sp in chain:
        if sp[0] in FX or sp[0] == 'comp':
            if run:
                x = fx.eq(x, run)
                run = []
            if sp[0] == 'comp':
                level = fx.loudness(x)
                x = fx.compress(x, level + sp[1], *sp[2:])[0]
            else:
                a = [s for s in sp[1:] if not isinstance(s, dict)]
                k = next((s for s in sp[1:] if isinstance(s, dict)), {})
                x = FX[sp[0]](x, *a, **k)
        else:
            run.append(sp)
    return fx.eq(x, run)


def duck_curve(song, depth, release_steps):
    """Side-chain dip after every bass drum hit."""
    kicks = [t for p in song.parts if hasattr(p, 'hits') and p.cfg.get('duck_source', True) for l, hs in drum_hits(song, p).items() if l == 'k' for t, v in hs if v > 0.5]
    n = song.n
    g = np.zeros(n)
    rel = int(song.sec(release_steps, True) * SR)
    k = np.arange(rel) / rel
    shape = np.minimum(1, np.arange(rel) / 90) * (1 - k ** 1.4) ** 1.2
    for t in kicks:
        i = (np.arange(rel) + int(t * SR)) % n
        g[i] = np.maximum(g[i], shape)
    return fx.db(-depth * g)


def dust(song, n):
    """Record surface: hiss, fine crackle and the odd louder tick."""
    rng = _rng(song, 'dust')
    out = np.zeros((2, n))
    for rate, lo, hi in ((26, 0.02, 0.12), (1.6, 0.25, 0.7)):
        k = int(rate * n / SR)
        at = rng.integers(0, n - 64, k)
        for i in at:
            c = np.exp(-np.arange(48) / rng.uniform(2, 9)) * rng.uniform(lo, hi) * rng.choice([-1, 1])
            p = rng.uniform(0.2, 0.8)
            out[0, i:i + 48] += c * p
            out[1, i:i + 48] += c * (1 - p)
    return fx.eq(out + rng.standard_normal((2, n)) * 0.0035, [('hp', 500), ('pk', 2500, 4, 0.7), ('lp', 7000)])


def mix(song, solo=None, log=None):
    """Returns (master, stems)."""
    song.n = int(round(song.seconds * SR))
    n = song.n
    stems, sends = {}, {}
    dry = np.zeros((2, n))
    for part in song.parts:
        cfg = part.cfg
        if hasattr(part, 'hits'):
            if not part.hits:
                continue
            for g, y in render_drums(song, part).items():
                chain = cfg.get('eq', {}).get(g, GROUP_EQ[g])
                y = inserts(y, chain)
                lv = cfg.get('levels', {}).get(g, GROUP_LEVEL[g])
                stems[f'{part.name}.{g}'] = (y, lv, cfg.get('rev', {}).get(g, GROUP_REV[g]), None, cfg.get('duck') if g in ('h', 'cy') else None, cfg.get('space'))
            continue
        if not part.notes:
            continue
        notes = timed(song, part)
        if 'inst' in cfg:
            insts = cfg['inst'] if isinstance(cfg['inst'], (list, tuple)) else [cfg['inst']]
            y = 0
            for it in insts:
                it, g = it if isinstance(it, tuple) else (it, 1.0)
                s = render_sampled(song, part, it, notes)
                y = y + s / (np.sqrt((s ** 2).mean()) + 1e-9) * g
        elif 'voice' in cfg:
            y = render_voice(song, part, cfg['voice'], cfg.get('opts', {}), notes)
        elif 'line' in cfg:
            y = render_line(song, part, cfg['line'], notes)
        else:
            raise ValueError(f'{part.name}: no sound')
        if cfg.get('mono'):
            y = np.stack([y.mean(0)] * 2)
        y = inserts(y, cfg.get('fx', [('hp', 90)]))
        y = fx.pan(y, cfg.get('pan', 0.0), cfg.get('width', 1.0))
        stems[part.name] = (y, cfg.get('level', -22.0), cfg.get('rev', -18.0), cfg.get('delay'), cfg.get('duck'), cfg.get('space'))
    out = {}
    ducks = {}
    for name, (y, lv, rev, delay, duck, space) in stems.items():
        if solo and not any(name.startswith(s) for s in solo):
            continue
        if np.abs(y).max() < 1e-6:
            raise ValueError(f'{song.name}: {name} is silent')
        y = y * fx.db(lv - fx.loudness(y))
        if duck:
            if duck not in ducks:
                ducks[duck] = duck_curve(song, *duck)
            y = y * ducks[duck]
        out[name] = y
        dry += y
        if rev is not None:
            sends.setdefault(space or song.master.get('space', 'plate'), np.zeros((2, n)))
            sends[space or song.master.get('space', 'plate')] += y * fx.db(rev)
        if delay:
            st, fb, dbs = delay[:3]
            d = fx.echo(y, song.sec(st, True) * SR, fb, *delay[3:]) * fx.db(dbs)
            if duck:
                d = d * ducks[duck]
            dry += d
            sends.setdefault(song.master.get('space', 'plate'), np.zeros((2, n)))
            sends[song.master.get('space', 'plate')] += d * fx.db(-14)
    if song.master.get('wow'):
        cents, rate = song.master['wow']  # slow tape speed drift; the shift in time stays below a millisecond
        depth = (2 ** (cents / 1200) - 1) / (2 * np.pi * rate) * SR
        t = np.arange(n) - depth * (fx._lfo(n, rate) + 0.35 * fx._lfo(n, rate * 7.3, 0.2) / 7.3)
        dry = np.stack([fx._frac(c, t) for c in dry])
    if song.master.get('dust'):
        y = dust(song, n)
        dry += y * fx.db(song.master['dust'] - fx.loudness(y))
    for kind, s in sends.items():
        w = fx.convolve(s, fx.reverb_ir(kind))
        if song.master.get('duck_verb') and ducks:
            w = w * next(iter(ducks.values()))
        dry += w * fx.db(song.master.get('wet', 0.0))
    return master(song, dry, log), out


# Octave-band balance of a warm, modern mix (dB relative to the total), a little scooped where effects and voices sit.
CENTRES = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
TARGET = [-19.0, -8.5, -5.5, -7.0, -9.0, -11.5, -14.5, -17.0, -20.5, -28.0]


def balance(x, strength=0.6, limit=4.0, tilt=None):
    """Nudge the long-term spectrum towards the house curve with a smooth zero-phase EQ. Returns the audio and the correction used."""
    from .check import bands
    have = np.array(bands(x))
    want = np.array(TARGET) + (np.array(tilt) if tilt is not None else 0)
    g = np.clip((want - have) * strength, -limit, limit)
    g[0], g[-1] = min(g[0], 0), min(g[-1], 1.5)
    g = np.convolve(np.pad(g, 1, 'edge'), [0.2, 0.6, 0.2], 'valid')
    n = x.shape[1]
    f = np.fft.rfftfreq(n, 1 / SR)
    curve = np.interp(np.log2(np.maximum(f, 10)), np.log2(CENTRES), g)
    X = fx.sfft.rfft(x.astype(np.float32), axis=1) * fx.db(curve).astype(np.float32)
    return fx.sfft.irfft(X, n, axis=1).astype(float), g


def master(song, x, log=None):
    m = song.master
    # Clean up rumble, open a shallow window for effects and the announcer, keep the bottom in the middle.
    x = fx.eq(x, [('hp', 32, 0, 0.7), ('pk', 2400, m.get('dip', -1.0), 0.55), *m.get('eq', [])])
    x, corr = balance(x, m.get('match', 0.6), m.get('match_limit', 4.0), m.get('tilt'))
    low = fx.eq(x, [('lp4', 130)])
    side = (low[0] - low[1]) / 2
    x = x - np.stack([side, -side])
    x = x * fx.db(-16 - fx.loudness(x))
    x, gmax, gmean = fx.compress(x, m.get('thresh', -15.0), m.get('ratio', 2.0), m.get('attack', 0.025), m.get('release', 0.2), makeup=0)
    # Saturation only rounds the very tops of the drums; more push here would flatten the groove.
    x = fx.drive(x, m.get('drive', -2.0), pct=99.97)
    target = song.loudness
    ceiling = fx.db(-2.0)
    lim = 0.0
    for _ in range(4):
        x = x * fx.db(target - fx.loudness(x))
        y, lim = fx.limit(x, ceiling)
        if abs(fx.loudness(y) - target) < 0.1:
            break
        x = y
    if log is not None:
        log.update(eq=' '.join(f'{v:+.1f}' for v in corr), glue_max=round(gmax, 1), glue_mean=round(gmean, 1), limit_max=round(lim, 1), lufs=round(fx.loudness(y), 2), peak=round(20 * np.log10(fx.true_peak(y)), 2))
    return y
