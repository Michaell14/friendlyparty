/** The sound of a phone goes to sleep in the quiet and wakes without losing the sound that woke it. A pretend sound card and a pretend clock. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Audio = typeof import('@/engine/audio');
let sound: Audio, card: Card, played: string[] = [];
const param = () => ({ value: 1, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const node = (more = {}) => { const n: any = { gain: param(), pan: param(), playbackRate: param(), frequency: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect: (to: any) => to, disconnect() {}, ...more }; return n; };

class Card extends EventTarget {
  state = 'suspended'; sampleRate = 44100; destination = node(); outputLatency = 0; naps = 0;
  constructor() { super(); card = this; }
  get currentTime() { return performance.now() / 1000; }
  private turn(to: string) { return new Promise<void>((done) => setTimeout(() => { this.state = to; this.dispatchEvent(new Event('statechange')); done(); }, 30)); }
  resume() { return this.turn('running'); }
  suspend() { this.naps++; return this.turn('suspended'); }
  createGain = () => node(); createDynamicsCompressor = () => node(); createAnalyser = () => node(); createStereoPanner = () => node();
  createBuffer = () => ({ length: 1 });
  decodeAudioData = async () => ({ length: 9, sampleRate: 44100, getChannelData: () => new Float32Array(9000) });
  createBufferSource = () => {
    const n = node({ start: (_at: number, from = -1, sec = 0) => { if (n.buffer.length < 2) return; played.push(`${from.toFixed(0)} ${this.state}`); setTimeout(() => n.onended?.(), sec * 1000); }, stop() {} });
    return n;
  };
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  played = [];
  vi.stubGlobal('window', globalThis); vi.stubGlobal('AudioContext', Card);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => ({ mark: 0, v: 'x', pop: [1, 0.1, 1], ding: [2, 5, 1] }), arrayBuffer: async () => new ArrayBuffer(8), url }));
  vi.resetModules();
  sound = await import('@/engine/audio');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const start = async () => { sound.audio.unlock(); await pass(200); };

it('a silent phone sleeps after two seconds, and the next sound wakes it and is heard', async () => {
  sound.usePhoneAudio(); await start();
  expect(card.state).toBe('running');
  await pass(2500);
  expect(card.state).toBe('suspended');
  sound.audio.sfx('pop'); await pass(100);
  expect(played).toEqual(['1 running']);
  await pass(1500); expect(card.state).toBe('running');
  await pass(1500); expect(card.state).toBe('suspended');
});
it('stays awake while sounds keep coming, and until a long one has ended', async () => {
  sound.usePhoneAudio(); await start();
  for (let i = 0; i < 6; i++) { sound.audio.sfx('pop'); await pass(1000); }
  sound.audio.sfx('ding'); await pass(4500);
  expect(card.naps).toBe(0); expect(played).toHaveLength(7);
  await pass(4000); expect(card.state).toBe('suspended');
});
it('the screen with the picture never sleeps, and a phone that becomes one wakes up', async () => {
  await start(); await pass(10_000);
  expect(card.state).toBe('running');
  sound.usePhoneAudio(); await pass(3000); expect(card.state).toBe('suspended');
  sound.useFullAudio(); await pass(10_000); expect(card.state).toBe('running');
});
