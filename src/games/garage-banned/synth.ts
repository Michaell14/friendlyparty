import { audio, onSpeech } from '@/engine/audio';
import type { SfxName } from '@/shared/sounds';
import type { Role } from './song';

/**
 * The two bands' instruments. Every note is started on the audio clock a moment ahead, so the groove stays tight
 * whatever the picture is doing. Where the browser will not let us have a clock of our own, samples stand in.
 */
export type Voice = Role | 'hat' | 'openhat' | 'stick' | 'clap' | 'roll';
interface Synth {
  /** Call every frame with the song time that should be audible now. */
  tick(song: number): void;
  /** `at` in song seconds, `len` in seconds, `pitch` as MIDI (drums: 0 kick, 1 snare, 2 and 3 toms). */
  play(voice: Voice, band: 0 | 1 | 2, at: number, pitch: number, len: number, vol: number): void;
  close(): void;
}

/** Desk settings per band, set by measuring every voice on its own. */
const MIX: Record<Voice, [number, number]> = {
  drums: [2.2, 2.2], bass: [0.55, 0.46], keys: [1.15, 1.75], lead: [1.7, 2.2], hat: [4.6, 4.6], openhat: [4, 4], clap: [6, 6], stick: [3.4, 3.4], roll: [2.4, 2.4],
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Into the limiter, and how far the band steps back while somebody talks. */
const LEVEL = 0.36, SPOKEN = 0.4;

export function createSynth(sfx: (name: SfxName, o?: { vol?: number; rate?: number; pan?: number }) => void): Synth {
  let c: AudioContext | null = null, out!: GainNode, sides: AudioNode[] = [], noise!: AudioBuffer, fuzz!: WaveShaperNode[], offset = 0, synced = false, talking = false;
  const quiet = onSpeech((line) => { talking = !!line; });

  function open() {
    if (c || !audio.unlocked) return;
    try { c = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -12; limit.ratio.value = 6; limit.attack.value = 0.003; limit.release.value = 0.12;
    const after = c.createGain(); after.gain.value = 0.62;
    out = c.createGain(); out.gain.value = 0; out.connect(limit).connect(after).connect(c.destination);
    // The first band stands on the left, the second on the right, and each has the garage as an echo.
    sides = [-0.45, 0.45, 0].map((p) => {
      const pan = c!.createStereoPanner(), room = c!.createDelay(0.5), wet = c!.createGain(), tail = c!.createGain(), dull = c!.createBiquadFilter();
      pan.pan.value = p; room.delayTime.value = 0.093; wet.gain.value = 0.16; tail.gain.value = 0.32; dull.type = 'lowpass'; dull.frequency.value = 2400;
      pan.connect(out); pan.connect(room); room.connect(dull).connect(wet).connect(out); dull.connect(tail).connect(room);
      return pan;
    });
    const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.2); }
    fuzz = [0, 1].map((b) => { const w = c!.createWaveShaper(), f = c!.createBiquadFilter(), g = c!.createGain(); w.curve = curve; f.type = 'lowpass'; f.frequency.value = b ? 3600 : 2700; g.gain.value = 0.55; w.connect(f).connect(g).connect(sides[b]!); return w; });
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void c.resume();
  }

  /** A gain that opens at t, holds and lets go. */
  function env(t: number, peak: number, attack: number, hold: number, release: number, to: AudioNode) {
    const g = c!.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setValueAtTime(peak, t + Math.max(attack, hold)); g.gain.setTargetAtTime(0, t + Math.max(attack, hold), release / 3);
    g.connect(to);
    return g;
  }
  function osc(type: OscillatorType, f: number, t: number, len: number, to: AudioNode, cents = 0, slide = 0) {
    const o = c!.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + Math.min(0.12, len)); o.detune.value = cents;
    o.connect(to); o.start(t); o.stop(t + len);
    return o;
  }
  function hiss(t: number, len: number, type: BiquadFilterType, f: number, q: number, vol: number, to: AudioNode) {
    const s = c!.createBufferSource(), b = c!.createBiquadFilter();
    s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
    s.connect(b).connect(env(t, vol, 0.001, 0.001, len, to)); s.start(t, Math.random() * 0.5, len * 1.6);
  }
  const drum = (kind: number, electric: boolean, t: number, vol: number, to: AudioNode) => {
    if (kind === 0) { osc('sine', electric ? 190 : 160, t, 0.34, env(t, vol * 1.05, 0.002, 0.05, 0.24, to), 0, electric ? 42 : 50); hiss(t, 0.02, 'highpass', 2500, 0.7, vol * 0.25, to); } else if (kind === 1) {
      osc('triangle', 210, t, 0.16, env(t, vol * 0.42, 0.001, 0.01, 0.12, to), 0, 150); hiss(t, electric ? 0.24 : 0.17, 'bandpass', electric ? 2300 : 3300, 0.6, vol * 0.95, to);
    } else { osc('sine', kind === 2 ? 170 : 290, t, 0.42, env(t, vol * 0.62, 0.002, 0.04, 0.3, to), 0, kind === 2 ? 82 : 150); hiss(t, 0.03, 'bandpass', 1800, 0.8, vol * 0.3, to); }
  };

  function sound(voice: Voice, band: 0 | 1 | 2, t: number, pitch: number, len: number, level: number) {
    const vol = level * MIX[voice][band === 1 ? 1 : 0];
    const to = sides[band]!, second = band === 1, f = hz(pitch);
    switch (voice) {
      case 'drums': drum(pitch, second, t, vol * 0.8, to); break;
      case 'hat': hiss(t, 0.045, 'highpass', second ? 9500 : 7600, 0.7, vol * 0.34, to); break;
      case 'openhat': hiss(t, 0.24, 'highpass', 7200, 0.7, vol * 0.3, to); break;
      case 'stick': hiss(t, 0.035, 'bandpass', 2100, 5, vol * 1.5, to); osc('triangle', 1250, t, 0.05, env(t, vol * 0.22, 0.001, 0.004, 0.04, to)); break;
      case 'clap': for (const d of [0, 0.011, 0.024]) hiss(t + d, d ? 0.05 : 0.02, 'bandpass', 1250, 1.4, vol * 0.75, to); break;
      case 'roll': drum(1, false, t, vol * 0.5, to); break;
      case 'bass': {
        const low = c!.createBiquadFilter(); low.type = 'lowpass'; low.Q.value = second ? 5 : 1.5;
        low.frequency.setValueAtTime(second ? 1500 : 950, t); low.frequency.exponentialRampToValueAtTime(second ? 330 : 420, t + 0.16);
        low.connect(env(t, vol * 0.5, 0.004, len * 0.8, 0.09, to));
        osc(second ? 'square' : 'sawtooth', f, t, len + 0.12, low); osc('triangle', f, t, len + 0.12, low, 4); osc('sine', f / 2, t, len + 0.12, low);
        break;
      }
      case 'keys': {
        const e = env(t, vol * 0.13, second ? 0.005 : 0.012, len * 0.75, second ? 0.2 : 0.08, to);
        if (second) { const cut = c!.createBiquadFilter(); cut.type = 'lowpass'; cut.frequency.setValueAtTime(4200, t); cut.frequency.exponentialRampToValueAtTime(900, t + 0.3); cut.connect(e); osc('sawtooth', f, t, len + 0.3, cut, -8); osc('sawtooth', f, t, len + 0.3, cut, 8); }
        // A small organ: the note, its octave and the fifth above that.
        else { osc('sine', f, t, len + 0.15, e); osc('triangle', f * 2, t, len + 0.15, e, 3); osc('sine', f * 3, t, len + 0.15, e, -3); }
        break;
      }
      case 'lead': {
        const e = env(t, vol * (second ? 0.2 : 0.3), 0.006, len * 0.85, 0.12, second ? to : fuzz[0]!);
        const a = osc(second ? 'square' : 'sawtooth', f, t, len + 0.16, e, -5, 0), b = osc('sawtooth', f, t, len + 0.16, e, 6);
        // Long notes start to sing.
        if (len > 0.4) { const v = c!.createOscillator(), d = c!.createGain(); v.frequency.value = 5.6; d.gain.setValueAtTime(0, t + 0.16); d.gain.linearRampToValueAtTime(22, t + 0.4); v.connect(d); d.connect(a.detune); d.connect(b.detune); v.start(t); v.stop(t + len + 0.16); }
      }
    }
  }
  /** Close enough for a browser without a clock: drums as they are, everything else on bells and toms. */
  function sample(voice: Voice, band: 0 | 1 | 2, pitch: number, vol: number) {
    const pan = [-0.5, 0.5, 0][band];
    if (voice === 'drums') sfx((['kick', 'snare', 'tom', 'tom'] as const)[pitch]!, { vol: vol * 0.7, rate: pitch === 3 ? 1.5 : 1, pan });
    else if (voice === 'hat' || voice === 'openhat') sfx('hat', { vol: vol * 0.4, pan });
    else if (voice === 'clap') sfx('clap', { vol: vol * 0.6, pan });
    else if (voice === 'stick') sfx('cowbell', { vol: vol * 0.3 });
    else if (voice === 'roll') sfx('snare', { vol: vol * 0.4 });
    else sfx(voice === 'bass' ? 'tom' : 'ding', { vol: vol * 0.35, rate: 2 ** ((pitch - (voice === 'bass' ? 50 : 69)) / 12), pan });
  }

  return {
    tick(song) {
      open();
      if (!c) return;
      const { master, music } = audio.levels, off = c.currentTime - song;
      if (!synced || Math.abs(off - offset) > 0.08) { offset = off; synced = c.state === 'running'; } else offset += (off - offset) * 0.04;
      out.gain.setTargetAtTime(LEVEL * master * Math.min(1, music * 1.35) * (talking ? SPOKEN : 1), c.currentTime, 0.06);
    },
    play(voice, band, at, pitch, len, vol) {
      if (!audio.unlocked) return;
      if (c?.state === 'running' && synced) sound(voice, band, Math.max(c.currentTime + 0.002, at + offset), pitch, len, vol); else sample(voice, band, pitch, vol);
    },
    close() { quiet(); void c?.close(); c = null; },
  };
}
