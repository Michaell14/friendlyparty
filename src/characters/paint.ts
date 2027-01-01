/**
 * 2D character painter: every cast member and the host, in every CharStyle2D.
 *
 * The art is drawn once per animation step into an offscreen bitmap and then stamped with drawImage, so a character
 * costs a few microseconds per frame however rich the style is. See paint/ for the drawings, poses and styles.
 */
import type { CharStyle2D } from '@/shared/types';
import { CAST, figure } from './paint/figure';
import type { HostOpts } from './paint/host';
import { faceFor, LOOPS, poseRig } from './paint/rig';
import { canvas, ctx, PAD, render, sprite, type Env } from './paint/styles';
import { charById } from './roster';

export type Pose =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'duck' | 'slide' | 'push' | 'carry' | 'throw' | 'punch' | 'hit' | 'dizzy' | 'ko'
  | 'cheer' | 'sad' | 'dance' | 'sit' | 'drive' | 'fly' | 'swim' | 'climb' | 'aim' | 'sleep' | 'think' | 'point' | 'shrug';
export type Mood = 'normal' | 'happy' | 'angry' | 'shock' | 'sad' | 'smug' | 'focus' | 'dead' | 'love' | 'sleepy';

export interface PaintOpts {
  /** Feet position (bottom centre). */
  x: number;
  y: number;
  /** Total height in canvas units, hat and ears included. */
  h: number;
  style?: CharStyle2D;
  /** Player colour; tints the scarf / tie / cape. */
  color?: string;
  /** 1 faces right, -1 faces left. */
  face?: 1 | -1;
  /** 'front' looks at the camera with a slight turn toward `face`; 'side' is a profile; 'back' shows the back. */
  view?: 'front' | 'side' | 'back';
  pose?: Pose;
  /** Seconds; drives the animation cycle. Pass a per-player offset so they do not move in lockstep. */
  t?: number;
  /** Left out, the pose picks a fitting expression; 'normal' forces the character's resting face. */
  mood?: Mood;
  /** Whole-body lean in radians. */
  lean?: number;
  /** 1 = normal; <1 squashed, >1 stretched (volume preserving). */
  squash?: number;
  alpha?: number;
  /** Extra rotation around the body centre, radians (for tumbling). */
  spin?: number;
  /** Where the eyes look, -1..1 each. */
  look?: { x: number; y: number };
  /** Walk or run with the legs while the upper body holds `pose` (carry, aim, throw, cheer …). */
  legs?: 'walk' | 'run';
}

/** Length of each pose's loop in seconds. Pass `t = time since the punch` to see 'punch' or 'throw' start from the wind-up. */
export const POSE_SEC = Object.fromEntries(Object.entries(LOOPS).map(([k, v]) => [k, v.sec])) as Record<Pose, number>;

/* ---------------------------------------------------------------- frame cache */

interface Frame {
  img: CanvasImageSource & { close?: () => void };
  /** Placement relative to the feet, for a character of height 100. */
  x: number; y: number; w: number; h: number;
  bytes: number; used: number;
  grip: { A?: [number, number, number]; B?: [number, number, number] };
  home: (Frame | undefined)[]; slot: number;
}
/**
 * Bitmap budget. Eight figures of 300 to 400 pixels use up to 118 MB within four seconds (perfect-toast, undercover and garage-banned at
 * 1920 x 1080 and 60 pictures a second). With 64 or 96 MB the cache throws out what it needs again a moment later and turns to coarser
 * steps, which is right for small machines and wrong for the others. Phones keep little: they only show portraits.
 */
const CAP = capMB() * 1024 * 1024;
function capMB() {
  if (typeof matchMedia === 'undefined') return 64;
  if (matchMedia('(pointer: coarse)').matches) return Math.min(screen.width, screen.height) < 600 ? 24 : 64;
  return ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4 ? 64 : 128;
}
/** What may stay for the next game. The rest goes when nobody has seen it for a few minutes: a 3D game has better uses for the memory. */
const KEEP = Math.min(CAP, 40 * 1024 * 1024);
const SIZES = [16, 22, 30, 40, 52, 68, 88, 114, 148, 190, 244, 312, 400, 500, 640];
/** The steps of one animation loop at one size. */
type Home = (Frame | undefined)[] & { n: number; size: number; view: string; pose: Pose; mood?: Mood };
const sets = new Map<string, Home>();
/** The same by character, style and colour, to find a stand-in for the split second a new drawing is not ready. */
const kin = new Map<string, Home[]>();
let bytes = 0, count = 0, clock = 0, winAt = -1e9, winMs = 0, winN = 0, strain = 0, strainAt = -1e9, baked = 0;

/** What the draw counter said at the last seconds, so that "on screen just now" means the same for two figures and for twenty. */
const beats: number[] = [];
let beatAt = 0, nextBeat = 0;
function beat(now: number) { nextBeat = clock + 50; if (now - beatAt >= 1000) { beatAt = now; beats.push(clock); if (beats.length > 4) beats.shift(); } }
/** Drawings used after this count were on screen within the last three to four seconds: the longest loop takes 2.8, so it may come round again. */
const lately = () => (beats.length > 3 ? beats[0]! : 0);

/** The largest drawing that had to wait: a big winner goes before the crowd in the next frame. */
let eager = 0, eagerAt = -1e9;
let free = false;
/** For screenshots, where hours of game time pass without a display frame: every drawing is made at once. */
export const bakeFreely = (on: boolean) => { free = on; };
/** A few milliseconds of drawing per display frame; everything beyond that waits its turn. `ms` is how long that may take in all. */
function mayBake(limit: number, size = 0, ms = 6) {
  if (free) return limit > 1;
  const now = performance.now();
  if (now - winAt > 14) { winAt = now; winMs = 0; winN = 0; }
  const first = eager > size * 1.5 && now - eagerAt < 150;
  const ok = !first && (winN === 0 || (winMs < 4 && winN < 12) || (winMs < ms && winN < limit));
  if (ok) { if (size >= eager) eager = 0; } else if (size > eager || now - eagerAt > 150) { eager = size; eagerAt = now; }
  return ok;
}
function store(home: Home, slot: number, make: () => Omit<Frame, 'home' | 'slot' | 'used' | 'bytes'>): Frame {
  const t0 = performance.now(), m = make(), i = m.img as HTMLCanvasElement, f: Frame = { ...m, home, slot, used: ++clock, bytes: i.width * i.height * 4 };
  if (t0 - winAt > 14) { winAt = t0; winMs = 0; winN = 0; }
  winMs += performance.now() - t0; winN++; baked++;
  home[slot] = f; bytes += f.bytes; count++;
  minder ??= setTimeout(mind, 60_000);
  if (bytes > CAP) evict(t0);
  return f;
}
/** Every drawing, the longest unused first. */
function byAge(): Frame[] {
  const all: Frame[] = [];
  for (const s of sets.values()) for (const f of s) if (f) all.push(f);
  return all.sort((a, b) => a.used - b.used);
}
function evict(now: number) {
  const all = byAge();
  // Throwing out drawings that were on screen a moment ago means the scene does not fit: use coarser steps for a while. Not twice in a row:
  // at first the finer drawings of a moment ago still count, although nobody will ask for them again.
  if (all.length && all[0]!.used > lately() && now - strainAt > 8000) { strain = Math.min(2, strain + 1); strainAt = now; }
  for (const f of all) { if (bytes < CAP * 0.72) break; if (f.used < clock) drop(f); }
  sweep();
}
function sweep() {
  for (const [k, s] of sets) if (!s.some(Boolean)) sets.delete(k);
  for (const [k, l] of kin) { const left = l.filter((s) => s.some(Boolean)); if (left.length) kin.set(k, left); else kin.delete(k); }
}
/** Room for drawings made ahead of time, at the cost of what has not been on screen for a while (the last game). False: everything is in use. */
function makeRoom(): boolean {
  if (bytes < CAP * 0.9) return true;
  const live = lately();
  for (const f of byAge()) { if (bytes < CAP * 0.6 || f.used > live) break; drop(f); }
  sweep();
  return bytes < CAP * 0.9;
}
/** Once a minute: forget what was last drawn more than four rounds ago. No game is that long, so nothing warmed for an ending is lost. */
let minder: ReturnType<typeof setTimeout> | undefined;
const rounds: number[] = [];
function mind() {
  rounds.push(clock);
  if (rounds.length > 4) {
    const old = rounds.shift()!;
    if (bytes > KEEP) { for (const f of byAge()) { if (bytes < KEEP || f.used > old) break; drop(f); } sweep(); }
  }
  minder = count ? setTimeout(mind, 60_000) : undefined;
}
/** Back to finer steps once what is on screen would fit three times over: one level down saves between half and two thirds. */
function relax(now: number) {
  strainAt = now;
  const since = lately(); let live = 0;
  for (const s of sets.values()) for (const f of s) if (f && f.used > since) live += f.bytes;
  if (live < CAP * 0.3) strain--;
}
function drop(f: Frame) { if (f.home[f.slot] === f) { f.home[f.slot] = undefined; bytes -= f.bytes; count--; f.img.close?.(); } }

/** Turn a finished canvas into the cheapest thing to draw from. */
const freeze = (c: OffscreenCanvas | HTMLCanvasElement): Frame['img'] => ('transferToImageBitmap' in c ? c.transferToImageBitmap() : c);

const VIEW = { front: 0, side: 1, back: 2 } as const;
const isPixel = (s: CharStyle2D) => s === 'pixel' || s === 'gameboy';
const sizeFor = (px: number) => { const want = Math.min(640, px * 0.94 * (strain ? 1 - strain * 0.16 : 1)); for (const s of SIZES) if (s >= want) return s; return 640; };
/** Art pixels per character height. Very small targets (low-resolution canvases) are matched one to one. */
const rowsFor = (px: number) => (px < 62 ? Math.max(14, Math.round(px)) : 48);

interface Spec { id: string; style: CharStyle2D; color: string; v: 0 | 1 | 2; pose: Pose; mood?: Mood; legs?: 'walk' | 'run'; lx: number; ly: number; px: number; u: number; blink: boolean; seed: number; bust: boolean }

function bake(s: Spec): Omit<Frame, 'home' | 'slot' | 'used' | 'bytes'> {
  const cast = CAST[s.id] ?? CAST.axl!, pix = isPixel(s.style), r = poseRig(s.pose, s.u, s.v, s.legs);
  if (s.pose === 'idle' && !s.bust) cast.idle?.(r);
  r.ghost = s.style === 'ghost';
  if (s.bust) { r.y = 0; r.sy = 1; r.sx = 1; r.hr = 0.03 * r.s + 0.02; if (s.id === 'crabonara') { r.A = { ...r.A, a: -150, r: 0.72, b: 1 }; r.B = { ...r.B, a: 150, r: 0.72, b: -1 }; } }
  const f = faceFor(cast.face, s.pose, s.mood);
  if (s.lx || s.ly) { f.lx = s.lx; f.ly = s.ly; }
  if (s.blink && !f.sp) f.lid = 1;
  const pad = PAD[s.style], rows = pix ? (s.bust ? 40 : rowsFor(s.px)) : 0, fig = figure(s.id, r, f, s.color, !pix && s.px >= 74);
  let k = pix ? rows / 100 : s.px / 100, [x0, y0, x1, y1] = fig.box as [number, number, number, number];
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  if (s.style === 'blueprint' && !s.bust) y0 = Math.min(y0, -109);
  if (s.bust) {
    // Portraits are a square window on the head; styles with borders get a little more air.
    const [cx, cy, size] = cast.bust, q = size + Math.min(8, pad * 1.1);
    k = (pix ? 40 : s.px) / q; x0 = cx - q / 2; x1 = cx + q / 2; y0 = cy - q / 2; y1 = cy + q / 2;
  }
  const w = Math.ceil((x1 - x0) * k), h = Math.ceil((y1 - y0) * k), ox = pix ? Math.round(-x0 * k) : -x0 * k, oy = pix ? Math.round(-y0 * k) : -y0 * k;
  if (pix) {
    const low = sprite(fig.shapes, w, h, ox, oy, k * 100, s.style === 'gameboy', { c: s.color });
    // Enlarged in whole steps here; the final scaling to an odd size then only softens pixel edges by a hair.
    const n = Math.max(1, Math.ceil((s.bust ? s.px / 40 : s.px / rows) - 0.06)), c = canvas(w * n, h * n), g = ctx(c);
    g.imageSmoothingEnabled = false; g.drawImage(low as CanvasImageSource, 0, 0, w * n, h * n);
    return { img: freeze(c), x: -ox / k, y: -oy / k, w: w / k, h: h / k, grip: fig.grip };
  }
  const c = canvas(w, h), env: Env = { c: s.color, main: charById(s.id).palette.main, k, w, h, ox, oy, seed: s.seed, bust: s.bust };
  render(ctx(c), s.style, fig.shapes, env);
  return { img: freeze(c), x: x0, y: y0, w: w / k, h: h / k, grip: fig.grip };
}

const q5 = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 2) / 2;
const TAU = Math.PI * 2;
/** Eyes shut for a moment every three seconds or so, sometimes twice. */
const blinks = (t: number, id: string) => { const p = 3.1 + (id.charCodeAt(1) % 7) * 0.13, k = (t + 1.4) % p; return (k < 0.12 && k >= 0) || (k > 0.24 && k < 0.34 && Math.floor((t + 1.4) / p) % 3 === 0); };

type Look = Pick<PaintOpts, 'style' | 'color' | 'view' | 'pose' | 't' | 'mood' | 'look' | 'legs'>;
/** Which step of the loop is due: step `i` of `n`, and where in the loop that is. `n` can be given for portraits. */
function stepOf(o: Look, style: CharStyle2D, few?: number) {
  const pose = o.pose ?? 'idle', t = Math.max(0, o.t ?? 0), legs = o.legs && pose !== 'walk' && pose !== 'run' ? o.legs : undefined, L = legs ? LOOPS[legs] : LOOPS[pose], swing = !!L.mirror && !legs;
  // Hand-drawn styles animate on threes; a strained cache halves the steps.
  let n = L.n; if (style === 'sketch' && n > 6) n = Math.max(4, Math.round(L.sec * 8)); if (strain && n > 5) n = Math.ceil(n / (strain + 1)); if (few) n = few;
  if (swing) { const s = Math.sin((t / L.sec) * TAU), i = n > 1 ? Math.round(((s + 1) / 2) * (n - 1)) : 0; return { legs, swing, n, i, u: n > 1 ? Math.asin((i / (n - 1)) * 2 - 1) / TAU : 0 }; }
  const i = Math.floor(((t / L.sec) % 1) * n) % n;
  return { legs, swing, n, i, u: i / n };
}

/**
 * The most similar drawing there is of this character. A small one blown up is worse than a pose that is a moment old, and the wrong side of
 * somebody is worst. `ok`: nobody will notice for a frame or two.
 */
function standIn(who: string, size: number, view: string, pose: Pose, mood: Mood | undefined, at: number): { f: Frame; ok: boolean } | undefined {
  let best: Frame | undefined, cost = 1e9;
  for (const h of kin.get(who) ?? []) {
    const grow = size / h.size, c = (grow > 1 ? (grow - 1) * 3 : (1 - grow) * 0.5) + (h.view === view ? 0 : 3) + (h.pose === pose ? 0 : 1) + (h.mood === mood ? 0 : 0.4);
    if (c > cost) continue;
    let pick: Frame | undefined, off = 1e9;
    for (const f of h) {
      if (!f) continue;
      // The same loop: the step next to the one that is due. Another pose: the one last seen.
      const d = h.pose === pose ? Math.abs((((f.slot % 32) / h.n - at + 1.5) % 1) - 0.5) : clock - f.used;
      if (d < off) { off = d; pick = f; }
    }
    if (pick && (c < cost || pick.used > best!.used)) { best = pick; cost = c; }
  }
  return best && { f: best, ok: cost < 1.5 };
}

/** Find (or draw) the bitmap for these options. `px` is the height on the real screen. `ahead`: only if there is time to draw it now. */
function frameFor(charId: string, o: Look, px: number, bust: boolean): Frame;
function frameFor(charId: string, o: Look, px: number, bust: boolean, ahead: true): Frame | undefined;
function frameFor(charId: string, o: Look, px: number, bust: boolean, ahead = false): Frame | undefined {
  const style = o.style ?? 'toon', color = o.color ?? '#f92b41', pose = o.pose ?? 'idle', view = o.view ?? 'front', t = Math.max(0, o.t ?? 0), pix = isPixel(style);
  const size = pix ? (bust ? 40 : rowsFor(px)) * Math.min(8, Math.max(1, Math.ceil(px / (bust ? 40 : rowsFor(px)) - 0.06))) : sizeFor(px);
  const lx = o.look ? q5(o.look.x) : 0, ly = o.look ? q5(o.look.y) : 0, { legs, swing, n, i, u } = stepOf(o, style, bust ? (size < 90 ? 1 : 5) : 0);
  const blink = !ahead && size >= 44 && blinks(t, charId), who = charId + style + color + (bust ? 'b' : ''), key = who + view + pose + (o.mood ?? '') + (legs ?? '') + lx + ly + '/' + size + '/' + n;
  let home = sets.get(key);
  if (!home) {
    sets.set(key, (home = Object.assign([], { n, size, view, pose, mood: o.mood })));
    const l = kin.get(who); if (l) l.push(home); else kin.set(who, [home]);
  }
  const slot = blink ? i + 32 : i;
  let f = home[slot];
  const spec = (k: number, uu: number, b: boolean): Spec => ({ id: charId, style, color, v: VIEW[view], pose, mood: o.mood, legs, lx, ly, px: size, u: uu, blink: b, seed: k + 1, bust });
  if (ahead) return f ?? (free || spare() ? store(home, slot, () => bake(spec(i, u, blink))) : undefined);
  if (!f) {
    let near: Frame | undefined; for (let d = 0; d < n && !near; d++) near = home[(i + n - d) % n] ?? home[(i + d) % n];
    // With nothing similar to show, this frame may take a little longer. That is less of a jolt than a blurred portrait.
    const s = near ? { f: near, ok: true } : standIn(who, size, view, pose, o.mood, i / n);
    f = s && !(s.ok ? mayBake(2, size) : mayBake(8, size, 12)) ? s.f : store(home, slot, () => bake(spec(i, u, blink)));
  } else if (n > 1 && !swing) {
    // Marked as in use first: making room for the next step must not throw out the one about to be drawn.
    f.used = ++clock;
    // Draw the next step ahead of time while there is slack, so loops never catch up with the cache.
    const j = (i + 1) % n;
    if (!home[j] && mayBake(1)) store(home, j, () => bake(spec(j, j / n, false)));
  }
  f.used = ++clock;
  if (clock > nextBeat) beat(performance.now());
  if (strain) { const now = performance.now(); if (now - strainAt > 30_000) relax(now); }
  return f;
}
/** Is anything left of this display frame's drawing time? Work ahead never pushes itself in front of what is on screen. */
function spare() {
  const now = performance.now();
  if (now - winAt > 14) { winAt = now; winMs = 0; winN = 0; }
  return winMs < 4;
}

/* ---------------------------------------------------------------- public API */

const scaleOf = (g: CanvasRenderingContext2D) => { const m = g.getTransform(); return { m, s: Math.hypot(m.a, m.b) || 1 }; };

/** Paint a cast member. Safe to call hundreds of times per frame. */
export function paintChar(g: CanvasRenderingContext2D, charId: string, o: PaintOpts): void {
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.003 || o.h <= 0) return;
  const { m, s } = scaleOf(g), px = o.h * s, f = frameFor(charId, o, px, false), k = o.h / 100, calm = !o.lean && !o.spin && (o.squash ?? 1) === 1;
  let { x, y } = o, kx = k, ky = k;
  const old = g.globalAlpha, face = o.face ?? 1;
  g.globalAlpha = old * alpha;
  if (isPixel(o.style ?? 'toon') && calm && !m.b && !m.c) {
    // Sprites stay on the device pixel grid while they are upright.
    const w = (f.img as HTMLCanvasElement).width, one = Math.abs((f.w * k * s) / w - 1) < 0.05;
    x = (Math.round(x * s + m.e) - m.e) / s; y = (Math.round(y * s + m.f) - m.f) / s;
    if (one) { kx = ky = w / f.w / s; const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; stamp(); g.imageSmoothingEnabled = sm; g.globalAlpha = old; return; }
  } else if (calm && (o.pose ?? 'idle') === 'idle' && px > 60) ky = k * (1 + 0.011 * Math.sin(((o.t ?? 0) / LOOPS.idle.sec) * TAU));
  stamp();
  g.globalAlpha = old;
  function stamp() {
    if (calm && face === 1) { g.drawImage(f.img, x + f.x * kx, y + f.y * ky, f.w * kx, f.h * ky); return; }
    g.save();
    g.translate(x, y);
    if (o.lean) g.rotate(o.lean);
    const q = o.squash ?? 1;
    if (q !== 1) g.scale(1 / Math.max(0.2, q), q);
    if (o.spin) { g.translate(0, -o.h * 0.46); g.rotate(o.spin); g.translate(0, o.h * 0.46); }
    if (face < 0) g.scale(-1, 1);
    g.drawImage(f.img, f.x * kx, f.y * ky, f.w * kx, f.h * ky);
    g.restore();
  }
}

/** Hands per character and step. They are the same at every size, so asking for them does not draw anything. */
const grips = new Map<string, Frame['grip']>();
function gripFor(charId: string, o: PaintOpts): Frame['grip'] {
  const pose = o.pose ?? 'idle', v = VIEW[o.view ?? 'front'], { legs, n, i, u } = stepOf(o, o.style ?? 'toon'), key = `${charId}${pose}${v}${legs ?? ''}${i}/${n}${o.mood ?? ''}${o.style === 'ghost'}`;
  let g = grips.get(key);
  if (!g) {
    const cast = CAST[charId] ?? CAST.axl!, r = poseRig(pose, u, v, legs);
    if (pose === 'idle') cast.idle?.(r);
    r.ghost = o.style === 'ghost';
    grips.set(key, (g = figure(charId, r, faceFor(cast.face, pose, o.mood), '#000000', false).grip));
  }
  return g;
}
/** Where a hand is, in the same space as `o.x, o.y`: hang props, weapons and carried things here. 'lead' is the hand on the facing side. `_scale` is no longer needed. */
export function handOf(charId: string, o: PaintOpts, which: 'lead' | 'rear' = 'lead', _scale = 1): { x: number; y: number; angle: number } {
  const grip = gripFor(charId, o), a = (which === 'lead' ? grip.B : grip.A) ?? [0, -40, 0], k = o.h / 100, face = o.face ?? 1, q = o.squash ?? 1;
  let x = a[0] * k * face, y = a[1] * k, r = face < 0 ? Math.PI - a[2] : a[2];
  if (o.spin) { const c = Math.cos(o.spin), s = Math.sin(o.spin), v = y + o.h * 0.46; [x, y] = [x * c - v * s, x * s + v * c - o.h * 0.46]; r += o.spin; }
  x /= Math.max(0.2, q); y *= q;
  if (o.lean) { const c = Math.cos(o.lean), s = Math.sin(o.lean); [x, y] = [x * c - y * s, x * s + y * c]; r += o.lean; }
  return { x: o.x + x, y: o.y + y, angle: r };
}

export interface BustOpts { x: number; y: number; size: number; style?: CharStyle2D; color?: string; mood?: Mood; t?: number; face?: 1 | -1 }
/** Head-and-shoulders bust centred in a size×size box; used for plates, buttons and avatars. */
export function paintBust(g: CanvasRenderingContext2D, charId: string, o: BustOpts): void {
  if (o.size <= 0) return;
  const { s } = scaleOf(g), f = frameFor(charId, o, o.size * s, true), q = o.size;
  if ((o.face ?? 1) === 1) { g.drawImage(f.img, o.x - q / 2, o.y - q / 2, q, q); return; }
  g.save(); g.translate(o.x, o.y); g.scale(-1, 1); g.drawImage(f.img, -q / 2, -q / 2, q, q); g.restore();
}

/**
 * Draw the frames of some poses ahead of time, a couple per idle moment, so a game's first seconds are smooth.
 * `h` is the height in real screen pixels. With `bust` it is the portrait of paintBust that gets drawn, `h` is its size, and the poses do not matter.
 */
export function warmChar(charId: string, o: Omit<PaintOpts, 'x' | 'y'> & { bust?: boolean }, poses: Pose[] = ['idle', 'run']): void {
  /** False: no time for it just now. */
  const jobs: (() => boolean)[] = [], bust = !!o.bust;
  for (const pose of bust ? (['idle'] as const) : poses) {
    const L = LOOPS[pose], n = bust ? 5 : L.n;
    for (let i = 0; i < n; i++) jobs.push(() => { const t = L.mirror ? (Math.asin(n > 1 ? (i / (n - 1)) * 2 - 1 : 0) / TAU) * L.sec + L.sec : ((i + 0.5) / n) * L.sec; return !!frameFor(charId, { ...o, pose, t }, o.h, bust, true); });
  }
  const later = typeof requestIdleCallback === 'function' ? (fn: () => void) => requestIdleCallback(fn, { timeout: 400 }) : (fn: () => void) => setTimeout(fn, 30);
  const next = () => { if (!makeRoom()) return; for (let i = 0; i < 2 && jobs.length && jobs[0]!(); i++) jobs.shift(); if (jobs.length) later(next); };
  later(next);
}

let host: typeof import('./paint/host') | undefined;
/** Fetch the host's drawings. Only screens that show her pay for the download; call it while booting to have her ready. */
export async function loadHost(): Promise<void> { host ??= await import('./paint/host'); }
/** The host, Cathy Ray. Redrawn 24 times a second and eased between poses and moods, so just pass what she should be doing. */
export function paintHost(g: CanvasRenderingContext2D, o: HostOpts): void { if (host) host.drawHost(g, o); else void loadHost(); }
export type { HostOpts } from './paint/host';

/** Cache figures for the harness and tests. */
export const paintStats = () => ({ bytes, frames: count, baked, strain });
/** Forget every bitmap (tests, or after a burst of one-off styles). */
export function clearPaintCache(): void { for (const s of sets.values()) for (const f of s) if (f) drop(f); sets.clear(); kin.clear(); strain = 0; }
