import { audio, onSpeech } from '@/engine/audio';
import { clamp, lerp } from '@/shared/math';

/** The buzz is half the game: everybody hears where the fly is and, when it stops, that it sits on somebody. */
export interface Buzz {
  /** `on` 0..1 how loud, `speed` 0..1 how hard it is flying, `pan` -1..1. Call every frame. */
  tick(on: number, speed: number, pan: number): void;
  close(): void;
}
export function createBuzz(): Buzz {
  let c: AudioContext | null = null, off = false, talking = false, a!: OscillatorNode, b!: OscillatorNode, out!: GainNode, side!: StereoPannerNode, band!: BiquadFilterNode;
  const quiet = onSpeech((line) => { talking = !!line; }), hide = () => { if (c) void (document.hidden ? c.suspend() : c.resume()).catch(() => {}); };
  document.addEventListener('visibilitychange', hide);
  function open() {
    if (c || off || !audio.unlocked) return;
    try { c = new AudioContext(); } catch { off = true; return; }
    a = c.createOscillator(); b = c.createOscillator(); a.type = 'sawtooth'; b.type = 'square'; b.detune.value = 17; out = c.createGain(); out.gain.value = 0; side = c.createStereoPanner(); band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.8;
    // Two wings that never quite agree.
    const wing = c.createOscillator(), deep = c.createGain(), half = c.createGain(); wing.frequency.value = 23; deep.gain.value = 9; half.gain.value = 0.4; wing.connect(deep); deep.connect(a.frequency); deep.connect(b.frequency);
    a.connect(band); b.connect(half).connect(band); band.connect(out).connect(side).connect(c.destination); a.start(); b.start(); wing.start(); void c.resume().catch(() => {});
  }
  return {
    tick(on, speed, pan) {
      open(); if (!c || c.state !== 'running') return;
      const t = c.currentTime, { master, sfx } = audio.levels;
      out.gain.setTargetAtTime(0.075 * on * master * sfx * (talking ? 0.5 : 1), t, on ? 0.05 : 0.02); side.pan.setTargetAtTime(clamp(pan, -1, 1) * 0.7, t, 0.06);
      const f = lerp(150, 232, speed); a.frequency.setTargetAtTime(f, t, 0.07); b.frequency.setTargetAtTime(f * 1.006, t, 0.07); band.frequency.setTargetAtTime(lerp(620, 1300, speed), t, 0.08);
    },
    close() { off = true; quiet(); document.removeEventListener('visibilitychange', hide); void c?.close().catch(() => {}); c = null; },
  };
}
