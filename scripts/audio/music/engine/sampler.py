"""Soundfont playback through libfluidsynth. One synth per process; every part is rendered dry and on its own."""
import ctypes as C
import numpy as np

SR = 44100
FONTS = {'F': '/usr/share/sounds/sf2/FluidR3_GM.sf2', 'M': '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'}
GEN = {'start': 0, 'cutoff': 8, 'q': 9, 'vib_to_pitch': 6, 'attack': 34, 'hold': 35, 'decay': 36, 'sustain': 37, 'release': 38, 'attenuation': 48,
       'coarse': 51, 'fine': 52, 'vib_rate': 24, 'mod_to_cutoff': 11}
BLOCK = 64

DRUM_KEYS = dict(k=36, K=35, s=38, S=40, rim=37, clap=39, h=42, p=44, o=46, cr=49, cr2=57, splash=55, china=52, ride=51, bell=53, ride2=59,
                 t1=50, t2=48, t3=47, t4=45, t5=43, t6=41, tamb=54, cow=56, vibra=58, bo1=60, bo2=61, cg1=62, cg2=63, cg3=64, tim1=65, tim2=66,
                 ago1=67, ago2=68, cab=69, mar=70, whi=71, guiro=73, guiro2=74, clv=75, wb1=76, wb2=77, tri1=80, tri2=81, shk=82, jing=83, cast=85,
                 surdo1=86, surdo2=87, brush=38)

_L = None


def _lib():
    global _L
    if _L is None:
        L = C.CDLL('libfluidsynth.so.3')
        L.new_fluid_settings.restype = L.new_fluid_synth.restype = C.c_void_p
        L.fluid_settings_setnum.argtypes = [C.c_void_p, C.c_char_p, C.c_double]
        L.fluid_settings_setint.argtypes = [C.c_void_p, C.c_char_p, C.c_int]
        L.new_fluid_synth.argtypes = [C.c_void_p]
        L.fluid_synth_sfload.argtypes = [C.c_void_p, C.c_char_p, C.c_int]
        L.fluid_synth_set_gen.argtypes = [C.c_void_p, C.c_int, C.c_int, C.c_float]
        for f in ('noteon', 'cc'):
            getattr(L, 'fluid_synth_' + f).argtypes = [C.c_void_p, C.c_int, C.c_int, C.c_int]
        for f in ('noteoff', 'pitch_bend', 'pitch_wheel_sens', 'set_interp_method', 'all_sounds_off'):
            getattr(L, 'fluid_synth_' + f).argtypes = [C.c_void_p, C.c_int, C.c_int]
        L.fluid_synth_all_sounds_off.argtypes = [C.c_void_p, C.c_int]
        L.fluid_synth_program_select.argtypes = [C.c_void_p, C.c_int, C.c_int, C.c_int, C.c_int]
        L.fluid_synth_pin_preset.argtypes = [C.c_void_p, C.c_int, C.c_int, C.c_int]
        L.fluid_synth_write_float.argtypes = [C.c_void_p, C.c_int, C.c_void_p, C.c_int, C.c_int, C.c_void_p, C.c_int, C.c_int]
        _L = L
    return _L


class Synth:
    def __init__(self):
        L = _lib()
        s = L.new_fluid_settings()
        for k, v in ((b'synth.dynamic-sample-loading', 1), (b'synth.reverb.active', 0), (b'synth.chorus.active', 0), (b'synth.polyphony', 512), (b'synth.midi-channels', 16)):
            L.fluid_settings_setint(s, k, v)
        L.fluid_settings_setnum(s, b'synth.sample-rate', float(SR))
        L.fluid_settings_setnum(s, b'synth.gain', 0.5)
        self.s = L.new_fluid_synth(s)
        self.fonts = {}
        self.pinned = set()

    def font(self, k):
        if k not in self.fonts:
            self.fonts[k] = _lib().fluid_synth_sfload(self.s, FONTS[k].encode(), 0)
        return self.fonts[k]

    def _silence(self):
        skip = np.zeros((2, BLOCK * 16), np.float32)
        _lib().fluid_synth_write_float(self.s, skip.shape[1], skip[0].ctypes.data, 0, 1, skip[1].ctypes.data, 0, 1)

    def preset(self, font, bank, prog):
        key = (font, bank, prog)
        if key not in self.pinned:
            _lib().fluid_synth_pin_preset(self.s, self.font(font), bank, prog)  # keeps the decoded samples in memory
            self.pinned.add(key)

    def render(self, events, seconds, setups):
        """
        events: (time s, kind, channel, a, b) with kind on/off/bend/cc; setups: {channel: (font, bank, prog, gens, ccs, bend range)}.
        Returns a (2, n) float array.
        """
        L, s = _lib(), self.s
        # A full system reset would reload the default presets every time; silence and controller resets are enough.
        for ch in range(16):
            L.fluid_synth_all_sounds_off(s, ch)
            L.fluid_synth_cc(s, ch, 121, 0)
        self._silence()
        for ch, (font, bank, prog, gens, ccs, rng) in setups.items():
            self.preset(font, bank, prog)
            if L.fluid_synth_program_select(s, ch, self.font(font), bank, prog) != 0:
                raise RuntimeError(f'no preset {font} {bank}:{prog}')
            L.fluid_synth_set_interp_method(s, ch, 4)
            L.fluid_synth_pitch_wheel_sens(s, ch, rng)
            for g in GEN.values():
                L.fluid_synth_set_gen(s, ch, g, 0.0)
            for g, v in gens.items():
                L.fluid_synth_set_gen(s, ch, GEN[g], float(v))
            L.fluid_synth_cc(s, ch, 7, 110)
            L.fluid_synth_cc(s, ch, 11, 127)
            L.fluid_synth_cc(s, ch, 10, 64)
            for c, v in ccs.items():
                L.fluid_synth_cc(s, ch, c, int(v))
        n = int(np.ceil(seconds * SR / BLOCK)) * BLOCK
        out = np.zeros((2, n), np.float32)
        lp, rp = out[0].ctypes.data, out[1].ctypes.data
        # Offs before ons at the same instant, so a repeated note retriggers cleanly.
        rank = {'off': 0, 'cc': 1, 'bend': 1, 'on': 2}
        evs = sorted(events, key=lambda e: (round(e[0] * SR / BLOCK), rank[e[1]]))
        pos = 0

        def run(to):
            nonlocal pos
            if to > pos:
                L.fluid_synth_write_float(s, to - pos, lp + 4 * pos, 0, 1, rp + 4 * pos, 0, 1)
                pos = to
        for t, kind, ch, a, b in evs:
            run(min(n, max(0, int(round(t * SR / BLOCK))) * BLOCK))
            if kind == 'on':
                L.fluid_synth_noteon(s, ch, a, b)
            elif kind == 'off':
                L.fluid_synth_noteoff(s, ch, a)
            elif kind == 'bend':
                L.fluid_synth_pitch_bend(s, ch, int(max(0, min(16383, a))))
            else:
                L.fluid_synth_cc(s, ch, a, b)
        run(n)
        return out.astype(np.float64)


_synth = None


def synth():
    global _synth
    if _synth is None:
        _synth = Synth()
    return _synth


_cal = {}
BARS = {8, 9, 10, 11, 12, 13, 14, 47, 108, 114}  # struck bars, bells and drums: their partials say nothing about the tuning


def _measure(inst, gens, key):
    """(level dB, tuning error in cents) of one sample, or None where the patch has no sample."""
    font, bank, prog = inst.split(':')
    x = synth().render([(0, 'on', 0, key, 95), (0.75, 'off', 0, key, 0)], 0.8, {0: (font, int(bank), int(prog), gens, {}, 2)}).mean(0)
    level = 20 * np.log10(np.sqrt((x[:int(0.4 * SR)] ** 2).mean()) + 1e-9)
    if level < -90:
        return None
    seg = x[int(0.05 * SR):int(0.75 * SR)]
    n = 2 ** 18
    spec = np.sqrt(np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)))
    f0 = 440 * 2 ** ((key - 69) / 12)
    cents = np.arange(-60, 61)
    comb = sum(np.interp(f0 * h * 2 ** (cents / 1200), np.arange(len(spec)) * SR / n, spec) for h in (1, 2, 3))
    return level, int(cents[comb.argmax()])


def calibrate(inst, gens, pitches):
    """
    {pitch: (key to play, bend in semitones, gain in dB)}. Three faults of the free soundfonts are put right here:
    patches that stop below the top of the written part (the highest sample is bent up), neighbouring samples
    recorded at very different levels, and single samples that are audibly out of tune.
    """
    tag = (inst, tuple(sorted(gens.items())))
    got = _cal.setdefault(tag, {})

    def at(k):
        if k not in got:
            got[k] = _measure(inst, gens, k)
        return got[k]
    out = {}
    for p in sorted(set(pitches)):
        key = next((k for d in range(9) for k in (p - d, p + d) if at(k)), None)
        if key is None:
            raise ValueError(f'{inst} cannot play {p}')
        out[p] = key
    tuned = int(inst.split(':')[2]) not in BARS
    ps = np.array(sorted(out))
    lv = np.array([at(out[p])[0] for p in ps])
    gain = np.zeros(len(ps))
    if np.ptp(lv) > 7:
        slope = np.polyfit(ps, lv, 1)[0] if len(ps) > 2 else 0.0
        gain = np.clip(np.median(lv) + 0.35 * slope * (ps - np.median(ps)) - lv, -12, 12)
        gain -= max(0.0, gain.max() - 4)  # corrections go through velocity, which has little headroom
    res = {}
    for p, g in zip(ps, gain):
        cents = at(out[p])[1]
        res[int(p)] = (out[p], int(p) - out[p] - (cents / 100 if tuned and abs(cents) > 14 else 0.0), float(g))
    return res
