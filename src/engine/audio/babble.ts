/** Gibberish syllables for speech bubbles: an oscillator for the throat, two resonances for the mouth. No files involved. */
export type Tone = 'round' | 'buzzy' | 'airy' | 'metal';

/** First two formants of the vowels ah, eh, ee, oh, oo. */
const VOWELS = [[760, 1220], [560, 1780], [330, 2150], [500, 900], [360, 820]] as const;
/** Evens out the four timbres, measured at the speakers. */
const LOUD: Record<Tone, number> = { round: 1.05, buzzy: 0.74, airy: 2.2, metal: 1.6 };
let last = 0;
let hiss: AudioBuffer | null = null;

/** Half a second of noise, made once per context; breath for the airy voices. */
function breath(c: BaseAudioContext) {
  if (hiss?.sampleRate === c.sampleRate) return hiss;
  hiss = c.createBuffer(1, c.sampleRate >> 1, c.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hiss;
}

export function syllable(c: BaseAudioContext, out: AudioNode, hz: number, tone: Tone) {
  const t = c.currentTime + 0.002;
  const len = 0.07 + Math.random() * 0.04;
  let v = Math.floor(Math.random() * (VOWELS.length - 1));
  if (v >= last) v++; // never the same vowel twice running
  last = v;
  const from = hz * (0.9 + Math.random() * 0.32), to = from * (0.86 + Math.random() * 0.26);
  // Small characters have small heads: higher voices get higher resonances.
  const size = Math.min(1.5, Math.max(0.85, (hz / 210) ** 0.3));

  const env = c.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(LOUD[tone], t + 0.012);
  env.gain.setValueAtTime(LOUD[tone], t + len * 0.55);
  env.gain.linearRampToValueAtTime(0, t + len);
  env.connect(out);

  const osc = c.createOscillator();
  osc.type = tone === 'round' ? 'triangle' : tone === 'metal' ? 'square' : 'sawtooth';
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.linearRampToValueAtTime(to, t + len);
  const src = c.createGain();
  src.gain.value = tone === 'airy' ? 0.16 : tone === 'buzzy' ? 0.42 : tone === 'metal' ? 0.3 : 0.85;
  osc.connect(src);
  const sources: AudioScheduledSourceNode[] = [osc];

  if (tone === 'airy') {
    const n = c.createBufferSource();
    n.buffer = breath(c);
    const g = c.createGain();
    g.gain.value = 0.3;
    n.connect(g).connect(src);
    src.gain.value = 0.8;
    osc.disconnect();
    const o = c.createGain();
    o.gain.value = 0.28;
    osc.connect(o).connect(src);
    sources.push(n);
  } else if (tone === 'metal') {
    // Ring modulation at an unrelated pitch gives the tin.
    const ring = c.createGain(), mod = c.createOscillator();
    ring.gain.value = 0.55;
    const depth = c.createGain();
    depth.gain.value = 0.45;
    mod.frequency.value = from * 2.73;
    mod.connect(depth).connect(ring.gain);
    osc.disconnect();
    osc.connect(ring).connect(src);
    sources.push(mod);
  }

  for (const [i, f] of VOWELS[v]!.entries()) {
    const b = c.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f * size;
    b.Q.value = i ? 7 : 4;
    const g = c.createGain();
    g.gain.value = i ? 0.9 : 1.5;
    src.connect(b).connect(g).connect(env);
  }
  const body = c.createGain();
  body.gain.value = 0.18;
  src.connect(body).connect(env);

  for (const s of sources) { s.start(t); s.stop(t + len + 0.02); }
  osc.onended = () => env.disconnect();
}
