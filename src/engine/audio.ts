/**
 * Sound engine on WebAudio. Nothing is created or downloaded before unlock(), effects come from one sprite, and music
 * and announcer lines are fetched one at a time when they are needed. See docs/AUDIO.md.
 *
 *   effects ─ sfx ─┐
 *   music ── duck ─┼─ master ─ limiter ─ speakers
 *   voice ─────────┘
 */
import { TRACK_BPM, type SfxName, type TrackName } from '@/shared/sounds';
import { syllable } from './audio/babble';

export interface Levels { master: number; music: number; sfx: number; voice: number }

export interface AudioEngine {
  /** Must be called from a user gesture once. Safe to call repeatedly. */
  unlock(): void;
  readonly unlocked: boolean;
  /** Plays an effect. vol 1 is the mix level, pan -1..1, rate changes pitch and speed. */
  sfx(name: SfxName, o?: { vol?: number; rate?: number; pan?: number }): void;
  /** Crossfades. null fades out. Restarting the playing track is a no-op. Called before unlock, it starts then. */
  music(track: TrackName | null, o?: { fade?: number; vol?: number }): void;
  /** Speed the music up slightly for the last seconds. 1 = normal; every new track starts at 1. */
  musicRate(rate: number): void;
  /** Announcer line by id (public/audio/voice/<id>.mp3); music ducks while it plays. A new line cuts off the previous one. Resolves when finished; unknown ids resolve at once. */
  say(line: string): Promise<void>;
  /** Short gibberish syllable for speech bubbles. */
  babble(hz: number, tone: 'round' | 'buzzy' | 'airy' | 'metal'): void;
  volume(v: Partial<Levels>): void;
  readonly levels: Levels;
  /** Seconds into the current track (wraps at the loop), corrected for output latency, or null when silent. */
  position(): number | null;
}

/* ------------------------------------------------------------------ tuning */

const DEFAULTS: Levels = { master: 1, music: 0.6, sfx: 1, voice: 1 };
const STORE = 'fp:levels';
const SAME_MAX = 4;
const RETRIGGER = 0.03;
/** More than this at once is only noise. The sounds that tell the story (everything in DUCK) are never the ones to go. */
const VOICES_MAX = 12;
/** A sound asked for before we are ready still plays if it is not older than this (ms): usually the very tap that unlocked us. */
const LATE = 700;
/** A phone is silent most of the evening, and even silence keeps its sound hardware awake. After this long without a sound it is switched off (ms). */
const NAP = 2000;
/** An announcer line that arrives later than this has missed its moment (ms). */
const STALE = 1800;
/** How far the music steps back behind the sounds that carry the show. */
const DUCK: Partial<Record<SfxName, number>> = {
  fanfare_big: 0.3, fanfare_small: 0.45, fanfare_lose: 0.35, sting_suspense: 0.35, sting_reveal: 0.4, sting_bad: 0.4, gong: 0.45, drumroll: 0.5,
  reveal: 0.6, count_go: 0.6, buzzer: 0.5, bell: 0.6, cheer_big: 0.65, record_scratch: 0.25, monster_big: 0.6, tv_on: 0.6,
};
const VOICE_DUCK = 0.36;
/** Balance of the buses with every slider at its default. */
const TRIM: Levels = { master: 1, music: 1.18, sfx: 1, voice: 0.86 };
/** Gibberish on the shared screen, and on a phone's small speaker. */
const MOUTH = [0.6, 1.1];
/** Samples LAME puts in front of the music; most decoders drop them, some do not. */
const ENCODER_DELAY = 1105 / 44100;

/* ------------------------------------------------------------------ assets */

type Slice = [start: number, duration: number, gain: number, spread?: number];
interface Sprite { buffer: AudioBuffer; takes: Map<string, Slice[]> }
interface TrackInfo { file: string; bpm: number; loopStart: number; loopEnd: number; beats: number; firstBeatAt: number; gain: number; seconds?: number; v?: string }
interface LineInfo { t: string; d: number; h: string }
interface Playing {
  name: TrackName; info: TrackInfo; src: AudioBufferSourceNode; gain: GainNode; shift: number; vol: number;
  /** Track time `pos` was reached at context time `at` and advances at `rate`. */
  pos: number; at: number; rate: number;
}

interface Duck { depth: number; end: number }

const BASE = `${import.meta.env.BASE_URL}audio/`;

async function grab(url: string, init?: RequestInit): Promise<Response | null> {
  for (let go = 0; ; go++) {
    try {
      const r = await fetch(url, init);
      if (r.ok) return r;
      if (r.status < 500) return null;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return null;
    }
    if (go === 2) return null;
    await new Promise((f) => setTimeout(f, 600 * (go + 1)));
  }
}

const missing = new Map<string, number>();

/** Manifests are revalidated every time (a few bytes); the MP3s they name carry a version and may be cached forever. */
async function manifest<T>(path: string): Promise<T | null> {
  // Without a network, every tap and every line would ask again; once in 15 s is enough.
  if (performance.now() - (missing.get(path) ?? -Infinity) < 15_000) return null;
  try {
    const r = await grab(BASE + path, { cache: 'no-cache' });
    if (r) return await r.json() as T;
  } catch { /* not JSON: a server that answers everything with the app page */ }
  missing.set(path, performance.now());
  return null;
}

async function audioFile(c: BaseAudioContext, path: string, v: string | number, signal?: AbortSignal): Promise<AudioBuffer | null> {
  const r = await grab(`${BASE}${path}?v=${v}`, { signal });
  try { return r && await c.decodeAudioData(await r.arrayBuffer()); } catch { return null; }
}

/* ------------------------------------------------------------------ engine */

class Engine implements AudioEngine {
  unlocked = false;
  levels: Levels = { ...DEFAULTS };
  phone = false;

  private ctx: AudioContext | null = null;
  private bus!: { master: GainNode; music: GainNode; duck: GainNode; sfx: GainNode; voice: GainNode; meter: AnalyserNode };
  private sprite: Sprite | null = null;
  private spriteOf: 'phone' | 'sprite' | null = null;
  /** Asked for while we were not ready: the latest effect, and the latest syllable. */
  private pending: Partial<Record<'sfx' | 'babble', { play: () => void; at: number }>> = {};
  private nap = 0;
  private live: { name: string; src: AudioBufferSourceNode; gain: GainNode }[] = [];
  private lastAt = new Map<string, number>();
  private lastTake = new Map<string, number>();
  private ducks: Duck[] = [];
  private mouth: GainNode | null = null;

  private wanted: { name: TrackName; vol: number; fade: number } | null = null;
  private playing: Playing | null = null;
  private tracks: Promise<Record<string, TrackInfo> | null> | null = null;
  /** Decoded tracks, most recently used last. Two is enough for a crossfade or a preload. */
  private decoded = new Map<TrackName, AudioBuffer>();
  private loading = new Map<TrackName, { promise: Promise<AudioBuffer | null>; abort: AbortController }>();
  private wave = new Float32Array(256);

  private lines: Promise<Record<string, LineInfo> | null> | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private talk: { stop(): void } | null = null;
  private talkId = 0;
  private listeners = new Set<(line: { id: string; text: string; seconds: number } | null) => void>();

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
      for (const k of Object.keys(DEFAULTS) as (keyof Levels)[]) if (typeof saved[k] === 'number') this.levels[k] = Math.min(1, Math.max(0, saved[k]));
    } catch { /* private mode or no DOM: defaults */ }
  }

  /* ---------------------------------------------------------------- life */

  unlock() {
    if (!this.ctx && !this.create()) return;
    if (this.ctx!.state !== 'running') this.wake();
    void this.loadSprite();
  }

  /** iOS: the shared screen should be heard with the ringer switch off; a phone should not stop somebody's own music. */
  private manners() { try { (navigator as any).audioSession.type = this.phone ? 'ambient' : 'playback'; } catch { /* only Safari has this */ } }

  private create() {
    const Ctx = globalThis.AudioContext ?? (globalThis as any).webkitAudioContext as typeof AudioContext | undefined;
    if (!Ctx) return false;
    let c: AudioContext;
    try { c = new Ctx({ latencyHint: 'interactive' }); } catch { return false; }
    this.ctx = c;
    this.manners();

    const g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -7; limiter.knee.value = 5; limiter.ratio.value = 14; limiter.attack.value = 0.002; limiter.release.value = 0.16;
    // The node adds make-up gain by itself; taking most of it back keeps quiet scenes at the level they were mixed at.
    const after = g(0.72);
    limiter.connect(after).connect(c.destination);
    const master = g(), music = g(), duck = g(), sfx = g(), voice = g(), meter = c.createAnalyser();
    meter.fftSize = 256;
    music.connect(duck).connect(master);
    sfx.connect(master);
    voice.connect(master); voice.connect(meter);
    master.connect(limiter);
    this.bus = { master, music, duck, sfx, voice, meter };
    this.applyLevels(0);

    c.addEventListener('statechange', () => {
      if (c.state !== 'running') return;
      if (!this.unlocked) { this.unlocked = true; this.startWanted(); }
      this.flush();
      this.rest();
    });
    // Phone calls, Siri and tab switches leave the context suspended or 'interrupted'; the next sign of life brings it back.
    const nudge = () => { if (c.state !== 'running' && !document.hidden) this.wake(); };
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(e, nudge, { capture: true, passive: true });
    for (const e of ['focus', 'pageshow']) addEventListener(e, nudge);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend().catch(() => {}); else this.wake(); });
    return true;
  }

  /** Puts a phone's sound to sleep once it has been quiet for a while. A finger on the glass wakes it, and so does the next sound (see hold). */
  private rest() {
    clearTimeout(this.nap);
    if (!this.phone) return;
    this.nap = window.setTimeout(() => { if (this.live.length) this.rest(); else if (this.phone && this.on) void this.ctx!.suspend().catch(() => {}); }, NAP);
  }

  /** Remembers a sound until we are awake. If we only took a nap, that is a few hundredths of a second away. */
  private hold(kind: 'sfx' | 'babble', play: () => void) {
    if (!this.ctx || document.hidden) return;
    this.pending[kind] = { play, at: performance.now() };
    if (this.unlocked && !this.on) void this.ctx.resume().catch(() => {});
  }

  private wake() {
    const c = this.ctx!;
    void c.resume().catch(() => {});
    if (this.unlocked) return;
    // Older iOS only believes a gesture that actually starts a sound.
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, c.sampleRate);
    s.connect(c.destination);
    s.start();
  }

  private get on() { return this.ctx?.state === 'running'; }

  /* ---------------------------------------------------------------- levels */

  volume(v: Partial<Levels>) {
    for (const k of Object.keys(DEFAULTS) as (keyof Levels)[]) if (typeof v[k] === 'number' && Number.isFinite(v[k])) this.levels[k] = Math.min(1, Math.max(0, v[k]!));
    this.applyLevels(0.03);
    // Mute is a master of 0 and lasts for the visit only: a TV that comes back silent looks broken.
    try {
      const old = JSON.parse(localStorage.getItem(STORE) ?? '{}');
      localStorage.setItem(STORE, JSON.stringify({ ...this.levels, master: this.levels.master || old.master || 1 }));
    } catch { /* not remembered, then */ }
  }

  private applyLevels(tc: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const k of ['master', 'music', 'sfx', 'voice'] as const) {
      // Loudness is felt roughly as the square of the slider.
      const p = this.bus[k].gain, v = this.levels[k] ** 1.5 * TRIM[k];
      p.cancelScheduledValues(now);
      if (tc) p.setTargetAtTime(v, now, tc); else p.value = v;
    }
  }

  /** Pulls the music back to `depth` for a while. Overlapping requests add up to the deepest one still running. */
  private duck(depth: number, seconds: number): Duck {
    const d = { depth, end: this.ctx!.currentTime + seconds };
    this.ducks.push(d);
    this.planDucks();
    return d;
  }

  private planDucks() {
    const now = this.ctx!.currentTime, p = this.bus.duck.gain;
    this.ducks = this.ducks.filter((d) => d.end > now).sort((x, y) => x.end - y.end);
    p.cancelScheduledValues(now);
    let at = now;
    for (let i = 0; i <= this.ducks.length; i++) {
      const target = this.ducks.slice(i).reduce((m, d) => Math.min(m, d.depth), 1);
      p.setTargetAtTime(target, at, target < 1 && !i ? 0.045 : 0.28);
      at = this.ducks[i]?.end ?? at;
    }
  }

  /* ---------------------------------------------------------------- effects */

  async loadSprite() {
    const which = this.phone ? 'phone' : 'sprite';
    if (!this.ctx || this.spriteOf === which || this.spriteOf === 'sprite') return;
    this.spriteOf = which;
    const table = await manifest<Record<string, Slice> & { mark: number; v: string }>(`sfx/${which}.json`);
    const buffer = table && await audioFile(this.ctx, `sfx/${which}.mp3`, table.v);
    if (!buffer) { if (this.spriteOf === which) this.spriteOf = null; return; }
    if (this.spriteOf !== which) return; // switched to the full set meanwhile
    // The file starts with a tick at a known time: where it really is tells how much encoder padding this browser left in.
    const head = buffer.getChannelData(0).subarray(0, Math.round((table.mark + 0.06) * buffer.sampleRate));
    let peak = 0;
    for (let i = 1; i < head.length; i++) if (head[i]! > head[peak]!) peak = i;
    const off = Math.max(-0.02, peak / buffer.sampleRate - table.mark);
    const takes = new Map<string, Slice[]>();
    for (const [key, s] of Object.entries(table)) {
      if (!Array.isArray(s)) continue;
      const name = key.split('~')[0]!;
      takes.set(name, [...(takes.get(name) ?? []), [s[0] + off, s[1], s[2], s[3]]]);
    }
    this.sprite = { buffer, takes };
    this.flush();
  }

  /** Plays what was asked for just before we were able to. */
  private flush() {
    if (!this.sprite || !this.on) return;
    const all = Object.values(this.pending);
    this.pending = {};
    for (const p of all) if (performance.now() - p.at < LATE) p.play();
  }

  sfx(name: SfxName, o?: { vol?: number; rate?: number; pan?: number }) {
    const c = this.ctx;
    // Sounds started on a sleeping context would all go off together when it wakes, so only the latest one is kept, briefly.
    if (!this.sprite || !this.on) { this.hold('sfx', () => this.sfx(name, o)); return; }
    const takes = this.sprite.takes.get(name);
    const vol = o?.vol ?? 1;
    if (!takes || vol <= 0 || !this.levels.sfx || !this.levels.master) return;
    const now = c!.currentTime;
    if (now - (this.lastAt.get(name) ?? -1) < RETRIGGER) return;

    const same = this.live.filter((l) => l.name === name);
    if (same.length >= SAME_MAX) this.fade(same[0]!);
    if (this.live.length >= VOICES_MAX) {
      const old = this.live.find((l) => !(l.name in DUCK));
      if (old) this.fade(old); else if (!(name in DUCK)) return;
    }
    this.lastAt.set(name, now);
    const take = takes.length > 1 ? ((this.lastTake.get(name) ?? Math.floor(Math.random() * takes.length)) + 1) % takes.length : 0;
    this.lastTake.set(name, take);
    const [start, dur, level, spread = 0.03] = takes[take]!;

    const src = c!.createBufferSource(), gain = c!.createGain();
    src.buffer = this.sprite.buffer;
    const rate = Math.min(4, Math.max(0.25, (o?.rate ?? 1) * (1 + (Math.random() * 2 - 1) * spread)));
    src.playbackRate.value = rate;
    gain.gain.value = level * Math.min(2, vol);
    src.connect(gain);
    if (o?.pan) {
      const p = c!.createStereoPanner();
      p.pan.value = Math.min(1, Math.max(-1, o.pan)) * 0.8; // hard left is unpleasant and lost on whoever sits on the right
      gain.connect(p).connect(this.bus.sfx);
    } else gain.connect(this.bus.sfx);
    const voice = { name, src, gain };
    this.live.push(voice);
    src.onended = () => { const i = this.live.indexOf(voice); if (i >= 0) this.live.splice(i, 1); gain.disconnect(); };
    this.rest();
    src.start(0, start, dur);
    const d = DUCK[name];
    if (d && vol > 0.3) this.duck(d, (dur / rate) * 0.85);
  }

  private fade(v: { src: AudioBufferSourceNode; gain: GainNode }) {
    const now = this.ctx!.currentTime;
    v.gain.gain.setTargetAtTime(0, now, 0.008);
    v.src.stop(now + 0.05);
    this.live = this.live.filter((l) => l.src !== v.src);
  }

  babble(hz: number, tone: 'round' | 'buzzy' | 'airy' | 'metal') {
    if (!this.levels.voice) return;
    if (!this.on) { this.hold('babble', () => this.babble(hz, tone)); return; }
    this.rest();
    if (!this.mouth) { this.mouth = this.ctx!.createGain(); this.mouth.gain.value = MOUTH[+this.phone]!; this.mouth.connect(this.bus.voice); }
    syllable(this.ctx!, this.mouth, Math.min(900, Math.max(60, hz)), tone);
  }

  /* ---------------------------------------------------------------- music */

  music(name: TrackName | null, o: { fade?: number; vol?: number } = {}) {
    const vol = o.vol ?? 1, fade = o.fade ?? (name ? 0.9 : 0.7);
    if (name && this.wanted?.name === name) {
      this.wanted.vol = vol;
      const p = this.playing;
      if (p?.name === name && p.vol !== vol) { p.vol = vol; p.gain.gain.setTargetAtTime(vol * p.info.gain, this.ctx!.currentTime, 0.15); }
      return;
    }
    this.wanted = name ? { name, vol, fade } : null;
    // A download nobody waits for any more only steals bandwidth from the one that is needed.
    for (const [k, l] of this.loading) if (k !== name) { l.abort.abort(); this.loading.delete(k); }
    if (name && this.playing?.name === name) return; // back to what never stopped playing
    if (!name) this.stopMusic(fade); else if (this.unlocked && !this.phone) void this.play(this.wanted!);
  }

  private startWanted() { if (this.wanted && !this.phone && this.playing?.name !== this.wanted.name) void this.play(this.wanted); }

  private info() { return (this.tracks ??= manifest<Record<string, TrackInfo>>('music/tracks.json').then((t) => { if (!t) this.tracks = null; return t; })); }

  private decode(name: TrackName): Promise<AudioBuffer | null> {
    const have = this.decoded.get(name);
    if (have) { this.decoded.delete(name); this.decoded.set(name, have); return Promise.resolve(have); }
    const busy = this.loading.get(name);
    if (busy) return busy.promise;
    const abort = new AbortController();
    const promise = (async () => {
      const t = (await this.info())?.[name];
      const b = t ? await audioFile(this.ctx!, `music/${t.file}`, t.v ?? t.loopEnd, abort.signal) : null;
      if (abort.signal.aborted) return null;
      this.loading.delete(name);
      if (!b) return null;
      this.decoded.set(name, b);
      for (const k of this.decoded.keys()) { if (this.decoded.size <= 2) break; if (k !== this.wanted?.name && k !== name) this.decoded.delete(k); }
      return b;
    })();
    this.loading.set(name, { promise, abort });
    return promise;
  }

  private async play(w: { name: TrackName; vol: number; fade: number }) {
    const buffer = await this.decode(w.name);
    if (this.wanted !== w) return; // changed its mind while loading
    const info = (await this.info())?.[w.name];
    if (this.wanted !== w) return;
    this.stopMusic(w.fade);
    if (!buffer || !info) { this.wanted = null; return; } // silence beats the wrong tune; the next music() call tries again
    // Decoders that keep the encoder's padding return a longer buffer than the file's real length.
    const shift = info.seconds && buffer.duration > info.seconds + 0.02 ? ENCODER_DELAY : 0;
    this.playing = this.begin(w.name, info, buffer, shift, w.vol, info.firstBeatAt || 0, 1, this.ctx!.currentTime + 0.03, Math.min(0.25, w.fade * 0.4));
  }

  private begin(name: TrackName, info: TrackInfo, buffer: AudioBuffer, shift: number, vol: number, pos: number, rate: number, at: number, fadeIn: number): Playing {
    const c = this.ctx!, src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = info.loopStart + shift;
    src.loopEnd = Math.min(buffer.duration, info.loopEnd + shift);
    src.playbackRate.value = rate;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol * (info.gain ?? 1), at + Math.max(0.012, fadeIn));
    src.connect(gain).connect(this.bus.music);
    src.start(at, pos + shift);
    return { name, info, src, gain, shift, vol, pos, at, rate };
  }

  private stopMusic(fade: number) {
    const p = this.playing;
    this.playing = null;
    if (!p) return;
    const now = this.ctx!.currentTime, g = p.gain.gain;
    const v = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.linearRampToValueAtTime(0, now + Math.max(0.015, fade));
    p.src.stop(now + fade + 0.05);
    p.src.onended = () => p.gain.disconnect();
  }

  musicRate(rate: number) {
    const p = this.playing;
    if (!p) return;
    this.setRate(p, Math.min(1.5, Math.max(0.5, rate)));
  }

  private setRate(p: Playing, rate: number) {
    if (Math.abs(rate - p.rate) < 1e-4) return;
    const now = Math.max(p.at, this.ctx!.currentTime);
    p.pos += (now - p.at) * p.rate;
    p.at = now;
    p.rate = rate;
    p.src.playbackRate.setValueAtTime(rate, now);
  }

  /** Context time of the sample leaving the speakers right now. */
  private heard() {
    const c = this.ctx!;
    let t = c.currentTime - (c.outputLatency || c.baseLatency || 0);
    const s = c.getOutputTimestamp?.();
    if (s?.contextTime && s.performanceTime) {
      // Smoother than currentTime, which advances in steps of a whole buffer on some systems.
      const u = s.contextTime + (performance.now() - s.performanceTime) / 1000;
      if (u <= c.currentTime + 0.03 && u > c.currentTime - 0.6) t = u;
    }
    return t - 0.006; // look-ahead of the limiter
  }

  /** Seconds since the track began, not wrapped. */
  elapsed(): number | null {
    const p = this.playing;
    if (!p || !this.ctx) return null;
    return Math.max(0, p.pos + (this.heard() - p.at) * p.rate);
  }

  position(): number | null {
    const t = this.elapsed(), p = this.playing;
    return t === null ? null : t % (p!.info.loopEnd - p!.info.loopStart);
  }

  beat(): number | null {
    const t = this.elapsed(), p = this.playing;
    return t === null ? null : ((t - (p!.info.firstBeatAt || 0)) * (p!.info.bpm || TRACK_BPM[p!.name])) / 60;
  }

  sync(seconds: number) {
    const p = this.playing, t = this.elapsed();
    if (!p || t === null || !this.on || seconds < 0) return;
    const len = p.info.loopEnd - p.info.loopStart;
    let err = (t - seconds) % len;
    if (err > len / 2) err -= len; else if (err < -len / 2) err += len;
    if (Math.abs(err) > 0.09) {
      const c = this.ctx!, at = c.currentTime + 0.02;
      const pos = (seconds + (at - this.heard())) % len;
      const buffer = p.src.buffer!;
      this.stopMusic(0.03);
      this.playing = this.begin(p.name, p.info, buffer, p.shift, p.vol, pos, 1, at, 0.03);
    } else {
      // Under one percent of tempo is inaudible and closes a 50 ms gap in a few seconds.
      const want = Math.abs(err) < 0.006 ? 1 : 1 - Math.min(0.009, Math.max(-0.009, err * 0.25));
      if (Math.abs(want - p.rate) > 0.0012 || want === 1) this.setRate(p, want);
    }
  }

  /* ---------------------------------------------------------------- announcer */

  private script() { return (this.lines ??= manifest<Record<string, LineInfo>>('voice/lines.json').then((l) => { if (!l) this.lines = null; return l; })); }

  private clip(id: string, h: string) {
    let b = this.clips.get(id);
    if (b) this.clips.delete(id); else b = audioFile(this.ctx!, `voice/${id}.mp3`, h);
    this.clips.set(id, b);
    if (this.clips.size > 24) this.clips.delete(this.clips.keys().next().value!);
    return b;
  }

  async say(id: string): Promise<void> {
    if (!this.on || this.phone || !this.levels.voice || !this.levels.master) return;
    const me = ++this.talkId, asked = performance.now();
    const line = (await this.script())?.[id];
    if (!line) return;
    const buffer = await this.clip(id, line.h);
    if (!buffer || me !== this.talkId || !this.on || performance.now() - asked > STALE) return;
    this.talk?.stop();
    const c = this.ctx!, src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer;
    src.connect(gain).connect(this.bus.voice);
    const duck = this.duck(VOICE_DUCK, buffer.duration);
    for (const f of this.listeners) f({ id, text: line.t, seconds: buffer.duration });
    await new Promise<void>((done) => {
      const end = () => {
        clearTimeout(guard);
        if (this.talk === talk) { this.talk = null; for (const f of this.listeners) f(null); }
        done();
      };
      // A context that is put to sleep mid-sentence never fires 'ended'; the show must go on.
      const guard = setTimeout(end, buffer.duration * 1000 + 700);
      const talk = {
        stop: () => {
          gain.gain.setTargetAtTime(0, c.currentTime, 0.015);
          src.stop(c.currentTime + 0.08);
          duck.end = 0;
          this.planDucks();
          clearTimeout(guard);
          this.talk = null;
          for (const f of this.listeners) f(null);
          done();
        },
      };
      this.talk = talk;
      src.onended = () => { gain.disconnect(); end(); };
      src.start();
    });
  }

  hush() { this.talkId++; this.talk?.stop(); }

  listen(fn: (line: { id: string; text: string; seconds: number } | null) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  /** 0..1, how open the presenter's mouth should be. */
  loudness() {
    if (!this.on) return 0;
    this.bus.meter.getFloatTimeDomainData(this.wave);
    let sum = 0;
    for (const v of this.wave) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.wave.length) * 3.2);
  }

  /** Has a track or lines ready before they are needed. Downloads one thing after the other so it never competes with the game. */
  async preload(what: { music?: TrackName; lines?: string[] }) {
    if (!this.unlocked || this.phone) return;
    if (what.music) await this.decode(what.music);
    if (what.lines?.length) {
      const s = await this.script();
      for (const id of what.lines) if (s?.[id]) await this.clip(id, s[id]!.h);
    }
  }

  setPhone(on: boolean) {
    if (this.phone === on) return;
    this.phone = on;
    if (this.mouth) this.mouth.gain.value = MOUTH[+on]!;
    if (!this.ctx) return;
    this.manners();
    if (on) { this.stopMusic(0.3); this.hush(); this.rest(); } else { clearTimeout(this.nap); if (!document.hidden) this.wake(); void this.loadSprite(); if (this.unlocked) this.startWanted(); }
  }

  get debug() {
    return { state: this.ctx?.state ?? 'none', rate: this.ctx?.sampleRate, latency: this.ctx?.outputLatency, sprite: this.sprite ? this.spriteOf : null, voices: this.live.length,
      playing: this.playing?.name ?? null, decoded: [...this.decoded.keys()], clips: this.clips.size, duck: this.ctx ? this.bus.duck.gain.value : 1 };
  }
}

const engine = new Engine();
export const audio: AudioEngine = engine;

/* ------------------------------------------------------------------ extras */

/** This device is only a remote: load the small interface set, no music and no announcer. Call before the first unlock(). */
export function usePhoneAudio() { engine.setPhone(true); }

/** This device shows the big picture (again): everything on. The default. */
export function useFullAudio() { engine.setPhone(false); }

/** Beats since the track began, counting on through loops; null when silent. floor() is the beat number, the fraction the phase. */
export const musicBeat = () => engine.beat();

/**
 * Rhythm games: call every frame with the song time that should be audible right now (e.g. view.time). Drift is pulled in
 * with tiny tempo changes, big gaps jump. Does nothing until the track plays.
 */
export const syncMusic = (seconds: number) => engine.sync(seconds);

/** Fetch ahead, e.g. the next game's track and title while its intro card is up. */
export const preloadAudio = (what: { music?: TrackName; lines?: string[] }) => engine.preload(what);

/** Loudness of the announcer right now, 0..1, for mouth movement. */
export const voiceLevel = () => engine.loudness();

/** Told about every announcer line that starts (text for captions) and null when it ends. Returns the unsubscribe function. */
export const onSpeech = (fn: (line: { id: string; text: string; seconds: number } | null) => void) => engine.listen(fn);

/** Cuts the announcer off mid-sentence. */
export const hush = () => engine.hush();

/** For dev/audio.html and tests. */
export const audioDebug = () => engine.debug;
