/** Preview page for fx2d, draw2d and the in-game overlay: /dev/fx.html?sheet=particles&t=0.25 (see dev/fx.html). */
import '@/styles/fonts.css';
import '@/styles/base.css';
import { signal } from '@preact/signals';
import { render } from 'preact';
import { ROSTER } from '@/characters/roster';
import * as D from '@/engine/draw2d';
import { createFx2D, type BurstOpts, type FxStyle, type ParticleKind } from '@/engine/fx2d';

import { PLAYER_COLORS } from '@/shared/protocol';
import type { HudState } from '@/shared/types';
import { Banner, Countdown, GameHud, popReaction, Reactions, type BannerCall, type HudPlayer } from '@/shell/overlay';

const q = new URLSearchParams(location.search);
const sheet = q.get('sheet') ?? 'particles';
const frozen = q.has('t') ? Number(q.get('t')) : null;
const root = document.getElementById('root')!;
const W = 1920, H = 1080;

function canvas() {
  const c = document.createElement('canvas');
  c.className = 'sheet';
  c.width = Math.min(W, Math.round(root.clientWidth * devicePixelRatio)); c.height = Math.round((c.width * H) / W);
  root.append(c);
  return c;
}

const KINDS: ParticleKind[] = ['dot', 'spark', 'square', 'star', 'ring', 'smoke', 'confetti', 'drop', 'shard', 'pixel', 'note', 'heart', 'feather', 'leaf', 'soft', 'bubble', 'bolt', 'flake', 'petal', 'coin', 'plus'];
const TINT: Record<ParticleKind, string | string[]> = {
  dot: ['#ff4d4d', '#ffcc1f'], spark: '#ffd60a', square: ['#12d6df', '#3d5bff'], star: '#ffcc1f', ring: '#f6f7ff', smoke: '#e9e4f2', confetti: ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'], drop: '#39b6ff', shard: ['#b7c4d6', '#8d9bb0'], pixel: ['#35d07f', '#9bff8a'], note: ['#f53d9b', '#ffd60a'], heart: '#ff4d7a', feather: '#ffffff', leaf: ['#e8791f', '#c9421f', '#efb52c'], soft: '#ffffff', bubble: '#a8ecff', bolt: '#ffd60a', flake: '#ffffff', petal: '#ff9ccb', coin: '#ffc21a', plus: '#35d07f',
};

/** Runs `script(time)` step by step to a frozen moment, or loops it live. */
function play(length: number, script: (fx: ReturnType<typeof createFx2D>, t: number, dt: number) => void, back: (g: D.G, t: number) => void, style: FxStyle = {}) {
  const c = canvas(), g = c.getContext('2d', { alpha: false })!, k = c.width / W;
  const fx = createFx2D(g, { calm: false, quality: () => (q.get('q') as any) ?? 'high' });
  fx.style(style);
  let t = 0;
  const frame = (dt: number, draw: boolean) => {
    fx.begin(dt);
    g.setTransform(k, 0, 0, k, 0, 0);
    if (fx.offset.x || fx.offset.y) { g.translate(W / 2 + fx.offset.x, H / 2 + fx.offset.y); g.rotate(fx.offset.rot); g.scale(1.03, 1.03); g.translate(-W / 2, -H / 2); }
    if (draw) { g.save(); back(g, t); g.restore(); }
    script(fx, t, dt);
    if (draw) fx.end();
    t += dt;
  };
  if (frozen !== null) {
    // The bench measures the cost of a busy frame.
    const n = Math.round(frozen * 60); for (let i = 0; i <= n; i++) frame(1 / 60, i === n);
    (window as any).bench = () => { const t0 = performance.now(); for (let i = 0; i < 120; i++) { fx.begin(0); fx.end(); } g.getImageData(0, 0, 1, 1); return { live: fx.count, ms: (performance.now() - t0) / 120 }; };
    return;
  }
  let last = performance.now();
  const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (t > length) t = 0; frame(dt, true); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

const LOOKS: Record<string, { style: FxStyle; bg: string; panel: string; ink: string; extra?: Partial<BurstOpts> }> = {
  plain: { style: {}, bg: '#2b3a67', panel: '#34467c', ink: '#f6f7ff' },
  ink: { style: { outline: D.INK }, bg: '#ffb13d', panel: '#ffc05f', ink: D.INK },
  pixel: { style: { pixel: 6, outline: '#1a1c2c', font: 'Press Start 2P' }, bg: '#3b5dc9', panel: '#41a6f6', ink: '#f4f4f4' },
  glow: { style: {}, bg: '#0d0a1c', panel: '#15102b', ink: '#f6f7ff', extra: { glow: true } },
  flat: { style: { flat: true }, bg: '#8bac0f', panel: '#9bbc0f', ink: '#0f380f', extra: { color: ['#0f380f', '#306230'] } },
};

function particles() {
  const L = LOOKS[q.get('style') ?? 'plain']!;
  const back = D.bake(W, H, (g) => {
    g.fillStyle = L.bg; g.fillRect(0, 0, W, H);
    KINDS.forEach((k, i) => { const x = (i % 7) * 272 + 14, y = Math.floor(i / 7) * 356 + 8; g.fillStyle = L.panel; g.beginPath(); g.roundRect(x, y, 260, 344, 18); g.fill(); g.fillStyle = L.ink; g.font = D.font(30, 'Gabarito', 700); g.fillText(k, x + 16, y + 330); });
  });
  play(1.4, (fx, t, dt) => {
    if (t === 0) KINDS.forEach((k, i) => { const x = (i % 7) * 272 + 144, y = Math.floor(i / 7) * 356 + 160; fx.burst({ x, y, kind: k, color: TINT[k], n: k === 'soft' ? 5 : 16, size: q.has('size') ? Number(q.get('size')) : undefined, ...L.extra }); });
  }, (g) => g.drawImage(back, 0, 0), L.style);
}

function impact() {
  const back = D.bake(W, H, (g) => { D.fillTexture(g, 'paper', 0, 0, W, H, { color: '#ffd84a' }); D.halftoneFade(g, 0, 0, W, H, 'rgba(255,120,40,.5)', { gap: 30 }); g.fillStyle = '#e8593b'; g.fillRect(0, 860, W, 220); });
  play(2, (fx, t, dt) => {
    const at = (x: number) => t <= x && x < t + dt;
    if (at(0.02)) { fx.burst({ x: 420, y: 560, kind: 'smoke', color: '#fff4d6', n: 12, speed: 380, size: 110 }); fx.burst({ x: 420, y: 560, kind: 'star', color: '#ffffff', n: 7, speed: 800, size: 52 }); fx.ring(420, 560, { color: '#ffffff', to: 280, width: 30 }); fx.text(420, 430, 'WHAP!', { color: '#ff4438', size: 120, life: 1.4 }); fx.shake(0.8); }
    if (at(0.1)) { fx.burst({ x: 960, y: 860, kind: 'smoke', color: '#ffc9a8', n: 9, dir: -Math.PI / 2, spread: 1.5, speed: 300, flat: 0.4, size: 70 }); fx.ring(960, 860, { flat: 0.25, to: 230, color: '#ffffff' }); for (const s of ['+1', '+1', '+3']) fx.text(960, 720, s, { color: '#35d07f', size: 70, life: 1.6 }); }
    if (at(0.05)) { fx.burst({ x: 1450, y: 700, kind: 'coin', color: '#ffc21a', n: 14, to: { x: 1750, y: 60 }, life: 1.1, speed: 700 }); fx.burst({ x: 1450, y: 600, kind: 'shard', color: ['#8a5a33', '#6b4022'], n: 14, floor: 850, life: 1.6 }); }
  }, (g) => g.drawImage(back, 0, 0), { outline: D.INK });
}

/* ------------------------------------------------------------------ draw2d */

const TEX: D.TextureName[] = ['paper', 'kraft', 'felt', 'linen', 'knit', 'asphalt', 'wood', 'planks', 'blueprint', 'ruled', 'graph', 'brick', 'cork', 'chalkboard', 'gingham', 'metal', 'sand', 'velvet', 'grain', 'inkgrain', 'scanlines', 'chalkdust'];
function textures() {
  const g = canvas().getContext('2d')!; const k = g.canvas.width / W; g.scale(k, k);
  const cost: Record<string, number> = {};
  TEX.forEach((n, i) => {
    const w = W / 6, h = H / 4, x = (i % 6) * w, y = Math.floor(i / 6) * h;
    if (i >= 18) { g.fillStyle = n === 'chalkdust' ? '#28463c' : '#e8553b'; g.fillRect(x, y, w, h); }
    const t0 = performance.now(); D.texture(n); cost[n] = Math.round(performance.now() - t0);
    D.fillTexture(g, n, x, y, w, h, { scale: 0.75 });
    D.displayText(g, n, x + w / 2, y + h - 34, { size: 36, family: 'Gabarito', weight: 800, depth: 0, outlineW: 5 });
  });
  [D.halftone('#ff4438', 18, 0.5), D.hatch(D.INK, 14, 3), D.hatch('#3d5bff', 18, 4, true)].forEach((c, i) => { g.fillStyle = '#f6f7ff'; const x = 1280 + i * 213, y = 810; g.fillRect(x, y, 214, 270); g.fillStyle = D.pattern(g, c, { x, y, scale: 0.5 }); g.fillRect(x, y, 214, 270); });
  (window as any).cost = cost;
}

const DOODLE = [
  { c: '#17122b', w: 16, p: Array.from({ length: 42 }, (_, i) => [500 + Math.cos(i / 6.5 - 1.5) * 330, 520 + Math.sin(i / 6.5 - 1.5) * 330]).flat().map(Math.round) },
  { c: '#3d5bff', w: 30, p: [380, 420, 382, 422] }, { c: '#3d5bff', w: 30, p: [620, 420, 622, 422] },
  { c: '#ff4438', w: 20, p: [330, 600, 400, 700, 500, 735, 600, 700, 670, 600] },
  { c: '#35d07f', w: 18, p: [500, 190, 470, 100, 560, 40, 640, 80] },
];

function draw() {
  const c = canvas(), g = c.getContext('2d')!, k = c.width / W;
  const stk = D.stickerize(D.bake(150, 150, (s) => { s.beginPath(); D.starPath(s, 75, 78, 70, 5, 0.55); s.fillStyle = '#ffcc1f'; s.fill(); s.lineWidth = 7; s.strokeStyle = D.INK; s.stroke(); s.fillStyle = D.INK; s.beginPath(); s.arc(58, 72, 7, 0, 7); s.arc(92, 72, 7, 0, 7); s.fill(); }));
  const bg = D.bake(W, H, (s) => {
    D.fillTexture(s, 'graph', 0, 0, W, H, { color: '#fdfcf6' });
    D.paper(s, 40, 40, 330, 220, { fill: '#fff3c9', rot: -0.04, lines: '#9cc3e6', margin: '#ff8080', curl: 46 });
    D.paper(s, 410, 50, 300, 200, { fill: '#ffd0dd', edge: 'torn', seed: 3 });
    D.paper(s, 750, 50, 230, 200, { fill: '#f7f4ec', edge: 'stamp', rot: 0.05 });
    s.save(); s.beginPath(); s.rect(775, 78, 180, 145); s.clip(); s.fillStyle = '#12d6df'; s.fillRect(760, 60, 220, 190); D.sunburst(s, 865, 200, 260, 14, '#7ef0f4', 0.1); s.beginPath(); D.ridgePath(s, 760, 220, 180, 26, 260, 4, 120); s.fillStyle = '#35d07f'; s.fill(); s.restore();
    D.tape(s, 205, 38, 130, 36, 0.06, '#12d6df'); D.tape(s, 560, 48, 150, 38, -0.05, '#f53d9b'); D.pushPin(s, 865, 62);
  });
  const sp = new D.Spring(0, 2.4, 0.25);
  const paint = (t: number, dt: number) => {
    g.setTransform(k, 0, 0, k, 0, 0); g.drawImage(bg, 0, 0);
    D.textBox(g, 'Ruled paper with a margin, tape and a curled corner.', 125, 62, 225, 170, { size: 34, family: 'Gochi Hand', align: 'left' });
    D.textBox(g, 'Torn edges', 430, 70, 260, 160, { size: 60, family: 'Special Elite' });
    D.stamp(g, 'APPROVED', 1160, 110, { size: 66, rot: -0.1, sub: 'by the network' }); D.stamp(g, 'NOPE', 1370, 160, { shape: 'round', size: 52, color: '#3d5bff', rot: 0.2 });
    g.drawImage(stk.c, 1490 - stk.pad, 60 - stk.pad);
    D.bunting(g, 1660, 60, 1910, 90, ['#ff4438', '#ffd60a', '#12d6df'], { t, sag: 30 });
    // bubbles
    D.speech(g, 'This just fin!', 200, 470, { size: 40, shadow: 8 }); D.speech(g, 'Hmm, is that a trap or a sandwich?', 560, 470, { kind: 'think', size: 34, maxW: 330 }); D.speech(g, 'HONK!!', 900, 470, { kind: 'shout', size: 62, fill: '#ffd60a', family: 'Bangers' }); D.speech(g, 'psst… left door', 1210, 470, { kind: 'whisper', size: 34 }); D.speech(g, 'NEW HIGH SCORE', 1500, 470, { kind: 'box', size: 26, family: 'Press Start 2P', maxW: 330 });
    for (const x of [200, 560, 900, 1210, 1500]) { g.beginPath(); g.arc(x, 486, 9, 0, 7); g.fillStyle = '#ff4438'; g.fill(); }
    // shapes
    const fillInk = (c2: string) => { g.fillStyle = c2; g.fill(); g.lineWidth = 6; g.strokeStyle = D.INK; g.lineJoin = 'round'; g.stroke(); };
    let x = 80; const y = 590, put = (col: string, f: (x: number) => void, w = 122) => { g.beginPath(); f(x); fillInk(col); x += w; };
    put('#ffcc1f', (a) => D.starPath(g, a, y, 50)); put('#ff4438', (a) => D.starPath(g, a, y, 54, 16, 0.78)); put('#ff74c5', (a) => D.heartPath(g, a, y, 44)); put('#35d07f', (a) => D.arrowPath(g, a - 50, y, 100, 34, 0)); put('#f6f7ff', (a) => D.cloudPath(g, a, y, 110)); put('#12d6df', (a) => D.dropPath(g, a, y + 6, 32)); put('#ffd60a', (a) => D.boltPath(g, a, y, 54)); put('#ffb13d', (a) => D.crownPath(g, a, y + 34, 96)); put('#a9b3c1', (a) => D.gearPath(g, a, y, 50, 10, t)); put('#a566ff', (a) => D.polyPath(g, a, y, 48, 6)); put('#3d5bff', (a) => D.crtPath(g, a - 50, y - 38, 100, 76)); put('#ff8b2b', (a) => D.blobPath(g, a, y, 48, 44, 0.16, 3, t)); put('#fff', (a) => D.wobblyRect(g, a - 46, y - 36, 92, 72, 5, 1 + Math.floor(t * 8))); put('#2fcf73', (a) => D.perforatedPath(g, a - 46, y - 40, 92, 80, 6, 7)); put('#19d3e0', (a) => D.bubblePath(g, a - 46, y - 44, 92, 60, a - 30, y + 48));
    // gauges
    D.bar(g, 40, 690, 300, 34, 0.62, { ghost: 0.8, ghostColor: '#ff4438' }); D.bar(g, 40, 742, 300, 30, 0.5, { segments: 8, r: 6, fill: '#ffcc1f', shine: false }); D.ringGauge(g, 420, 730, 36, 0.7, { fill: '#f53d9b' }); D.ringGauge(g, 540, 752, 52, 0.35, { from: Math.PI, to: Math.PI * 2, fill: '#ff4438', width: 20 }); D.pips(g, 700, 712, 2, 3); D.pips(g, 700, 756, 3, 5, { shape: 'star', color: '#ffcc1f' });
    D.panel(g, 840, 680, 210, 96, { fill: '#12d6df', crt: true }); D.textBox(g, 'panel()', 850, 680, 190, 96, { family: 'Bagel Fat One', size: 44 });
    // glow and neon
    g.fillStyle = '#120d24'; g.fillRect(1100, 660, 800, 140); const n = new Path2D(); D.heartPath(n, 1190, 728, 44); D.neon(g, '#ff2e8a', 9, n); const b = new Path2D(); D.boltPath(b, 1310, 730, 50); D.neon(g, '#ffd60a', 9, b, Math.sin(t * 20) > -0.4 ? 1 : 0.1); D.glow(g, 1450, 730, 90, '#12d6df'); D.glow(g, 1540, 730, 70, '#ff4438', 0.8);
    g.fillStyle = D.PHOSPHOR; sp.step(Math.floor(t) % 2 ? 1 : 0, dt); g.beginPath(); g.arc(1640 + sp.x * 200, 730, 22, 0, 7); g.fill();
    // drawings
    [undefined, 'chalk', 'marker', 'neon'].forEach((brush, i) => { const bx = 40 + i * 270; g.fillStyle = brush === 'chalk' ? D.pattern(g, D.texture('chalkboard')) : brush === 'neon' ? '#120d24' : '#fff'; g.beginPath(); g.roundRect(bx, 820, 240, 240, 14); g.fill(); const p = D.drawStrokes(g, DOODLE, bx, 820, 240, 240, { brush: brush as any, progress: i === 0 ? (frozen === null ? (t / 3) % 1.2 : 0.62) : 1, color: brush === 'chalk' ? (c3) => (c3 === '#17122b' ? '#f4f7ee' : D.shade(c3, 0.45)) : brush === 'neon' ? '#12d6df' : undefined, boil: i === 2 ? Math.floor(t * 8) : undefined }); if (p.down) { g.beginPath(); D.arrowPath(g, p.x + 60, p.y - 60, 80, 18, Math.PI * 0.75); g.fillStyle = '#ffb13d'; g.fill(); } });
    // pixel stage
    const ps = (paint as any).ps ??= D.pixelStage(128, 40, { grid: '#0f380f' }); ps.clear('#9bbc0f'); D.pixelText(ps.g, 'PIXEL STAGE', 64, 6, { align: 'center', color: '#0f380f' }); D.pixelText(ps.g, '0042', 64, 22, { align: 'center', color: '#e0f8a0', outline: '#0f380f' }); ps.g.fillStyle = '#306230'; ps.g.fillRect(Math.round(8 + ((t * 20) % 100)), 32, 8, 4); ps.present(g, { x: 1130, y: 830, w: 760 });
  };
  if (frozen !== null) paint(frozen, 1 / 60); else { let last = performance.now(), t = 0; const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; paint(t, dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}

function text() {
  const g = canvas().getContext('2d')!, k = g.canvas.width / W; g.scale(k, k);
  D.fillTexture(g, 'velvet', 0, 0, W, H, { color: '#2a6fb0' }); D.sunburst(g, 960, 540, 1300, 18, 'rgba(255,255,255,.07)');
  D.displayText(g, 'Friendly Party', 520, 120, { size: 150, fill: '#ffd60a', depth: 14 });
  D.displayText(g, 'KA-BOOM!', 1420, 150, { size: 170, family: 'Bangers', fill: '#ffd60a', fill2: '#ff8b2b', depth: 22, depthDir: 0.9, depthColor: '#b3203a', jitter: 0.09, shine: '#fff7c9' });
  D.displayText(g, 'Welcome to the arch', 520, 290, { size: 84, arc: 620, fill: '#fff', family: 'Rye', depthColor: '#8a3b12' });
  D.displayText(g, 'and the smile', 1420, 330, { size: 90, arc: -520, fill: '#ff74c5' });
  D.displayText(g, 'PRESS START', 480, 540, { size: 64, family: 'Press Start 2P', fill: '#35d07f', depth: 8, outlineW: 6 });
  D.displayText(g, 'Creepy crawly', 1400, 500, { size: 100, family: 'Creepster', fill: '#9bff3d', depth: 10 });
  D.displayText(g, 'Outline-free', 420, 640, { size: 90, outline: null, depth: 0, fill: '#f6f7ff' });
  D.displayText(g, 'Hollow side', 1000, 640, { size: 90, outline: D.INK, depth: 12, depthColor: '#12d6df', fill: '#f6f7ff' });
  D.letters(g, 'WOBBLE', 1560, 640, { size: 110, fill: '#ff4438' }, (i, _, p) => { p.dy = Math.sin(i * 1.1) * 22; p.rot = Math.sin(i * 1.3) * 0.16; p.scale = 1 + Math.cos(i) * 0.12; });
  const long = 'Bartholomew claims the capital of Australia is “Sydney, obviously”, and will not be taking questions at this time.';
  [[60, 760, 420, 260, 60], [540, 760, 260, 260, 60], [860, 760, 620, 120, 60], [860, 910, 620, 110, 30], [1540, 760, 320, 260, 80]].forEach(([x, y, w, h, s], i) => { g.fillStyle = D.PHOSPHOR; g.fillRect(x!, y!, w!, h!); D.textBox(g, i === 4 ? 'Antidisestablishmentarianism' : long, x! + 14, y! + 10, w! - 28, h! - 20, { size: s, align: i === 1 ? 'left' : 'center' }); });
}

/* ------------------------------------------------------------------ overlay */

const NAMES = ['Bartholomew', 'Jo', 'Maximiliana', 'Tomás', 'Aisha', 'WWWWWWWWWWWW', 'Kenji', 'Priya B.'];

/** ?players=8 &plates=top|bottom|sides &mode=ffa|teams|1vAll &label=Round 2/5 &timer=42 &scores=int|pips|five|text|none &banner=... &beat=3 &live */
function hud() {
  const n = Number(q.get('players') ?? 8), mode = (q.get('mode') ?? 'ffa') as 'ffa' | 'teams' | '1vAll', kind = q.get('scores') ?? 'int';
  const players: HudPlayer[] = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: NAMES[i]!, char: ROSTER[(i * 5) % ROSTER.length]!.id, color: PLAYER_COLORS[i]!.color, shape: PLAYER_COLORS[i]!.shape, slot: i, connected: i !== 4 || !q.has('away') }));
  const ids = players.map((p) => p.id), half = Math.floor(n / 2);
  const teams = mode === 'teams' ? [ids.slice(0, half), ids.slice(half)] : mode === '1vAll' ? [[ids[2]!], ids.filter((_, i) => i !== 2)] : ids.map((p) => [p]);
  const value = (i: number) => (kind === 'five' ? '●●●●●'.slice(i % 6) + '○○○○○'.slice(0, i % 6) : kind === 'pips' ? '♥♥♥'.slice(0, 3 - (i % 4)) + '♡♡♡'.slice(0, i % 4) : kind === 'text' ? ['1st', '2nd', '$1,250', '12.4 m', '3/5', '100%', '88', '0:42'][i]! : [12, 7, 230, 4, 0, 19, 1040, 3][i]!);
  const base: HudState = { timer: Number(q.get('timer') ?? 42), label: q.has('label') ? q.get('label') || null : 'Round 2/5', out: q.get('out')?.split(',') ?? ['p4'], plates: (q.get('plates') as any) ?? 'top', scores: kind === 'none' ? undefined : Object.fromEntries(ids.map((p, i) => [p, value(i)])), teamScores: mode !== 'ffa' && q.has('ts') ? [3, 12] : undefined, hidePlates: q.has('bare') };
  const state = signal<HudState>(base), banner = signal<BannerCall | null>(q.has('banner') ? { text: q.get('banner')!, sub: q.get('sub') ?? undefined, color: q.get('color') ?? undefined, sec: Number(q.get('sec') ?? 1.4), kind: q.has('finish') ? 'finish' : undefined } : null);
  const g = canvas().getContext('2d')!; const k = g.canvas.width / W; g.scale(k, k);
  g.fillStyle = q.get('bg') ?? '#7cc6a0'; g.fillRect(0, 0, W, H); D.sunburst(g, 960, 700, 1500, 16, 'rgba(255,255,255,.12)');
  // The strip games must keep free.
  g.fillStyle = 'rgba(23,18,43,.08)'; g.fillRect(0, 90, W, 2);
  const beat = q.get('beat'), start = Date.now();
  const box = document.createElement('div'); box.style.cssText = 'position:absolute;inset:0'; root.append(box);
  render(<>
    <GameHud hud={state} players={players} teams={teams} solo={mode === '1vAll' ? ids[2]! : null} meta={{ mode, color: q.get('c1') ?? '#ff8b2b', color2: q.get('c2') ?? '#3d5bff' }} />
    <Banner banner={banner} />
    <Countdown goAt={beat === null ? null : start + Number(beat) * 1000} now={Date.now} />
    <Reactions players={players} />
  </>, box);
  (window as any).hud = { state, banner, react: popReaction };
  if (!q.has('live')) return;
  let t = base.timer!, last = performance.now(); const scores = Object.fromEntries(ids.map((p) => [p, 0]));
  setInterval(() => {
    const now = performance.now(); t -= (now - last) / 1000; last = now; if (t < 0) { t = 12; banner.value = { text: 'FINISH!', sec: 1.4, kind: 'finish' }; }
    if (Math.random() < 0.08) scores[ids[Math.floor(Math.random() * n)]!]! += 1 + Math.floor(Math.random() * 3);
    if (Math.random() < 0.02) popReaction(ids[Math.floor(Math.random() * n)]!, ['😂', '🔥', '👏', '😱'][Math.floor(Math.random() * 4)]!);
    if (Math.random() < 0.004) banner.value = { text: 'SUDDEN DEATH!', sub: 'Next hit wins' };
    state.value = { ...state.value, timer: t, scores: { ...scores } };
  }, 33);
}

async function main() {
  await Promise.all(['Bagel Fat One', 'Bangers', 'Rye', 'Creepster', 'Press Start 2P', 'Special Elite', 'Gochi Hand'].map((f) => document.fonts.load(`400 40px "${f}"`)).concat([document.fonts.load('800 40px Gabarito')]));
  await ({ particles, impact, textures, draw, text, hud } as Record<string, () => unknown>)[sheet]?.();
  document.body.dataset.ready = '1';
}
main().catch((e) => { console.error(e); document.body.dataset.ready = 'error'; });
