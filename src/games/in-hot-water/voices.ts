import { audio, musicBeat, onSpeech } from '@/engine/audio';
import { clamp } from '@/shared/math';
import { TRACK_BPM, type SfxName } from '@/shared/sounds';

/**
 * People who sing in the shower. They follow the chords of the kitchen swing, each in the register of their own voice, so
 * whoever sings at the same time makes harmony by accident. One verse is a hum, two are la la la, three are opera.
 */
export interface Singer { key: number; hz: number; tone: 'round' | 'buzzy' | 'airy' | 'metal'; pan: number; lv: 0 | 1 | 2 | 3 }
export interface Voices {
  /** Call every frame with everybody who is singing, the most important first. */
  tick(singers: readonly Singer[], most: number): void;
  /** Too hot goes up, too cold trembles. `wait` in seconds. */
  yelp(who: Omit<Singer, 'lv'>, hot: boolean, wait: number): void;
  close(): void;
}

const LEVEL = 0.8, SPOKEN = 0.4, BEAT = 60 / TRACK_BPM.kitchen, LOOP = 128;
/** Chords of the kitchen song, two per bar, as the three notes that are nicest to sing. */
const CHORDS = (() => {
  const Dm = [2, 5, 9], A = [1, 4, 9], A7 = [1, 4, 7, 9], Gm = [7, 10, 2], E0 = [4, 7, 10], D7 = [2, 6, 9, 0], C = [0, 4, 7, 10], F = [0, 5, 9], E7 = [4, 8, 11, 2], Bb = [2, 5, 10];
  const head = [Dm, Dm, Dm, Dm, A, A, A7, A7, Gm, Gm, Dm, Dm, E0, A];
  return [...head, Dm, A7, ...head, Dm, D7, Gm, Gm, C, C, F, F, D7, D7, Gm, Gm, E7, E7, A, A, A7, A7, Dm, Dm, Bb, Bb, A, A, A7, A7, Gm, Gm, Dm, Dm, Bb, A, Dm, Dm];
})();
/** Start and length in beats, and the step away from the home note, for each bar of four. */
const TUNES: [number, number, number][][][] = [
  [],
  [[[0, 1.7, 0], [2, 1.7, 1]], [[0, 1.7, 1], [2, 1.7, 0]]],
  [[[0, 0.8, 0], [1, 0.8, 1], [2, 1.7, 2]], [[0, 0.8, 2], [1, 0.8, 1], [2, 0.8, 0], [3, 0.8, 1]]],
  [[[0, 2.6, 2], [3, 0.9, 1]], [[0, 3.7, 3]], [[0, 1.6, 1], [2, 1.8, 3]]],
];
const VOWEL = { oo: [340, 800], la: [720, 1180], ah: [800, 1250], ee: [340, 2200] } as const;
const LOUD = { round: 1.9, buzzy: 1, airy: 1.5, metal: 1.15 };
const pitch = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function createVoices(sfx: (name: SfxName, o?: { vol?: number; rate?: number; pan?: number }) => void): Voices {
  let c: AudioContext | null = null, out!: GainNode, talking = false, until = -1, clock = 0, loops = 0, was = 0, cries: number[] = [];
  const throats = new Map<number, { gain: GainNode; on: boolean }>(), quiet = onSpeech((line) => { talking = !!line; });

  function open() {
    if (c || !audio.unlocked) return;
    try { c = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const limit = c.createDynamicsCompressor(), room = c.createDelay(0.5), wet = c.createGain(), tail = c.createGain();
    limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = 0.004; limit.release.value = 0.16;
    out = c.createGain(); out.gain.value = 0; out.connect(limit); limit.connect(c.destination);
    // Everybody sings better with an echo.
    room.delayTime.value = 0.071; wet.gain.value = 0.3; tail.gain.value = 0.46; limit.connect(room); room.connect(wet).connect(c.destination); room.connect(tail).connect(room);
    void c.resume();
  }
  function throat(s: Omit<Singer, 'lv'>) {
    let t = throats.get(s.key);
    if (!t) { const gain = c!.createGain(), pan = c!.createStereoPanner(); pan.pan.value = s.pan; gain.connect(pan).connect(out); throats.set(s.key, (t = { gain, on: true })); }
    return t;
  }

  /** One note: an oscillator for the throat, two resonances for the mouth. `to` is where the pitch ends. */
  function voice(s: Omit<Singer, 'lv'>, dest: AudioNode, at: number, len: number, f: number, vol: number, o: { from: keyof typeof VOWEL; to: keyof typeof VOWEL; scoop?: number; fall?: number; vibrato?: number; shake?: number }) {
    const end = at + len + 0.09, osc = c!.createOscillator(), env = c!.createGain(), size = clamp((s.hz / 210) ** 0.3, 0.85, 1.45), body = c!.createBiquadFilter();
    osc.type = s.tone === 'metal' ? 'square' : s.tone === 'round' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(f * (o.scoop ?? 0.94), at); osc.frequency.exponentialRampToValueAtTime(f, at + 0.07);
    if (o.fall) osc.frequency.exponentialRampToValueAtTime(f * o.fall, at + len);
    if (o.vibrato) { const v = c!.createOscillator(), d = c!.createGain(); v.frequency.value = 5.4 + (s.key % 3) * 0.3; d.gain.setValueAtTime(0, at + 0.12); d.gain.linearRampToValueAtTime(o.vibrato, at + 0.4); v.connect(d).connect(osc.detune); v.start(at); v.stop(end); }
    const peak = vol * LOUD[s.tone];
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(peak, at + 0.05); env.gain.setValueAtTime(peak, at + len * 0.75); env.gain.linearRampToValueAtTime(0, end);
    let last: AudioNode = env;
    if (o.shake) { const trem = c!.createGain(), v = c!.createOscillator(), d = c!.createGain(); trem.gain.value = 0.55; v.type = 'triangle'; v.frequency.value = o.shake; d.gain.value = 0.45; v.connect(d).connect(trem.gain); v.start(at); v.stop(end); env.connect(trem); last = trem; }
    for (const k of [0, 1] as const) { const b = c!.createBiquadFilter(), g = c!.createGain(); b.type = 'bandpass'; b.Q.value = k ? 7 : 5; b.frequency.setValueAtTime(VOWEL[o.from][k] * size, at); b.frequency.exponentialRampToValueAtTime(VOWEL[o.to][k] * size, at + 0.09); g.gain.value = k ? 0.75 : 1; osc.connect(b).connect(g).connect(env); }
    body.type = 'lowpass'; body.frequency.value = 520; const low = c!.createGain(); low.gain.value = 0.2; osc.connect(body).connect(low).connect(env);
    last.connect(dest); osc.start(at); osc.stop(end);
  }

  /** The chord note `step` above the one nearest to this voice's home. */
  function note(beat: number, hz: number, step: number) {
    const chord = CHORDS[Math.floor(beat / 2) % CHORDS.length]!, home = clamp(Math.round(69 + 12 * Math.log2(hz / 440)), 47, 64), list: number[] = [];
    for (let m = 36; m < 88; m++) if (chord.includes(m % 12)) list.push(m);
    const near = list.reduce((b, m, i) => (Math.abs(m - home) < Math.abs(list[b]! - home) ? i : b), 0);
    return list[Math.min(list.length - 1, near + step)]!;
  }

  return {
    tick(singers, most) {
      open();
      if (!c) return;
      const { master, sfx: level } = audio.levels, now = c.currentTime, heard = musicBeat();
      out.gain.setTargetAtTime(LEVEL * master * level * audio.usual * (talking ? SPOKEN : 1) * (most > 4 ? 0.7 : 1), now, 0.08);
      // Count on across the seam of the loop, and by ourselves while the music is off.
      if (heard !== null) { if (heard < was - 8) loops++; was = heard; clock = loops * LOOP + heard; } else clock = was + loops * LOOP + (now % 1e6) / BEAT;
      if (until < clock - 1 || until > clock + 4) until = clock;
      const upto = clock + 0.45, active = new Set<number>();
      singers.slice(0, most).forEach((s) => {
        active.add(s.key);
        const t = throat(s);
        if (!t.on) { t.on = true; t.gain.gain.cancelScheduledValues(now); t.gain.gain.setTargetAtTime(1, now, 0.03); }
        const bar = Math.floor(until / 4);
        for (const b of [bar, bar + 1]) for (const [at, len, step] of TUNES[s.lv]![(b + s.key) % TUNES[s.lv]!.length] ?? []) {
          const beat = b * 4 + at;
          if (beat < until || beat >= upto) continue;
          const f = pitch(note(beat, s.hz, step)), when = now + Math.max(0.005, (beat - clock) * BEAT), grand = s.lv === 3;
          voice(s, t.gain, when, len * BEAT, f, grand ? 0.34 : s.lv === 2 ? 0.25 : 0.2, { from: s.lv === 1 ? 'oo' : grand ? 'oo' : 'ee', to: s.lv === 1 ? 'oo' : grand ? 'ah' : 'la', vibrato: grand ? 48 : 0, scoop: grand ? 0.86 : 0.95 });
        }
      });
      until = upto;
      for (const [key, t] of throats) if (t.on && !active.has(key)) { t.on = false; t.gain.gain.cancelScheduledValues(now); t.gain.gain.setTargetAtTime(0, now, 0.025); }
    },
    yelp(s, hot, wait) {
      if (c?.state !== 'running') { if (audio.unlocked) sfx(hot ? 'fall_scream' : 'freeze', { vol: 0.35, rate: clamp(s.hz / 200, 0.7, 1.8), pan: s.pan }); return; }
      const at = c.currentTime + 0.01 + wait;
      // A flush catches everybody at once. Four shrieks are funny, eight are noise.
      cries = cries.filter((end) => end > c!.currentTime);
      if (cries.filter((end) => end > at).length >= 4) return;
      cries.push(at + (hot ? 0.42 : 0.6));
      const pan = c.createStereoPanner(), f = clamp(s.hz * 1.7, 260, 640); pan.pan.value = s.pan; pan.connect(out);
      if (hot) voice(s, pan, at, 0.42, f * 1.25, 0.28, { from: 'ah', to: 'ee', scoop: 0.55, fall: 0.62 }); else voice(s, pan, at, 0.6, f * 0.62, 0.26, { from: 'oo', to: 'oo', scoop: 1.15, fall: 0.86, shake: 15 });
    },
    close() { quiet(); void c?.close(); c = null; },
  };
}
