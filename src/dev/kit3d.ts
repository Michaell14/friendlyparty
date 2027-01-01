/**
 * Preview of the 3D stage kit.
 *   ?scene=env&preset=day | shapes | props | fx&t=0.3 | liquid | materials | crowd | lights | frame | island
 *   &t=2       freeze after that many seconds (used for screenshots); without it the scene runs live
 *   &q=medium  quality level, &ui=0 hides the links; env takes &sky to look up and &low to look down
 */
import '@/styles/fonts.css';
import * as THREE from 'three';
import { createCharRig, type CharRig } from '@/characters/model3d';
import { ROSTER } from '@/characters/roster';
import { createWorld } from '@/engine/stage3d';
import type { EnvPreset, MatKind, PropName } from '@/engine/kit3d';
import type { Quality } from '@/engine/view';

const url = new URLSearchParams(location.search);
const scene = url.get('scene') ?? 'island', preset = (url.get('preset') ?? 'day') as EnvPreset, freeze = url.has('t') ? Number(url.get('t')) : null, quality = (url.get('q') ?? 'high') as Quality;
const PRESETS: EnvPreset[] = ['day', 'sunset', 'night', 'studio', 'space', 'underwater', 'cave', 'candy', 'storm', 'snow', 'desert', 'arcade'];
const COLORS = ['#ff4d5e', '#ffb52e', '#ffe14d', '#35d07f', '#12d6df', '#4d7dff', '#a06bff', '#ff6fb5'];

await Promise.all(['Bagel Fat One', 'Gabarito', 'Bangers'].map((f) => document.fonts.load(`40px "${f}"`).catch(() => null)));

const world = createWorld(document.querySelector('canvas')!, { calm: url.has('calm'), quality: () => quality });
const { kit } = world;
const rigs: CharRig[] = [];
let tick: (t: number, dt: number) => void = () => {};

function cast(n: number, at: (i: number) => [number, number, number, number?], anim: Parameters<CharRig['play']>[0] = 'idle') {
  for (let i = 0; i < n; i++) {
    const [x, y, z, ry] = at(i);
    let r: CharRig;
    try { r = createCharRig(ROSTER[i % ROSTER.length]!.id, { color: COLORS[i] }); } catch (err) {
      // The set has to be viewable while a character is being remodelled.
      console.info('character unavailable', err); kit.pill(0.42, 0.66, COLORS[i]!, { x, y: y + 0.75, z, outline: true }); continue;
    }
    r.group.position.set(x, y, z); r.group.rotation.y = ry ?? 0;
    r.play(anim);
    world.scene.add(r.group); rigs.push(r);
  }
}

const scenes: Record<string, () => void> = {
  env() {
    kit.env(preset, { shadowArea: 11 });
    const indoor = preset === 'studio' || preset === 'arcade' || preset === 'space';
    kit.tube(6.4, 6.9, 0.9, indoor ? '#3b3f7a' : preset === 'snow' ? '#f4f8ff' : preset === 'desert' ? '#f0b865' : preset === 'candy' ? '#ffd1e6' : preset === 'cave' ? '#7a6488' : preset === 'underwater' ? '#e8d8a0' : '#6fcf5a', { y: -0.45, kind: indoor ? 'toon' : preset === 'cave' ? 'stone' : 'grass', round: 0.25, outline: true });
    const names: PropName[] = { day: ['tree', 'bush'], sunset: ['palm', 'rock'], night: ['pine', 'lamp'], studio: ['camera', 'spotlight'], space: ['crystal', 'rock'], underwater: ['rock', 'crystal'], cave: ['crystal', 'mushroom'], candy: ['mushroom', 'heart'], storm: ['pine', 'barrel'], snow: ['pine', 'present'], desert: ['cactus', 'rock'], arcade: ['speaker', 'tvset'] }[preset] as PropName[];
    kit.prop(names[0]!, { x: -3.6, z: -2.4 }); kit.prop(names[0]!, { x: 3.9, z: -2, scale: 0.8, ry: 1 }); kit.prop(names[1]!, { x: 3.2, z: 1.6, ry: -0.4 }); kit.prop(names[1]!, { x: -4.4, z: 1.2, ry: 0.6, scale: 0.9 });
    kit.box(1.4, 1.4, 1.4, '#ff5d73', { x: -1.7, y: 0.7, z: -0.6, ry: 0.5, outline: true }); kit.ball(0.8, '#ffd23f', { x: 0.2, y: 0.8, z: -1, outline: true }); kit.cone(0.7, 1.7, '#3d8bff', { x: 1.9, y: 0.85, z: -0.4, outline: true });
    cast(4, (i) => [-2.4 + i * 1.6, 0, 2.2]);
    if (url.has('low')) kit.cam.set([0, 13, 9], [0, 0, 0], 42); else if (url.has('sky')) kit.cam.set([0, 2.2, 12.5], [0, 5.4, 0], 55); else kit.cam.set([0, 4.6, 12.5], [0, 2.3, 0], 42);
  },
  shapes() {
    kit.env('studio', { shadowArea: 13 });
    kit.floor(26, 16, '#2f79c4', { pattern: 'checker', pattern2: '#2a6db4', round: 1 });
    const o = { outline: true };
    kit.box(1.6, 1.6, 1.6, '#ff4d5e', { x: -7, y: 0.8, z: -2.5, ry: 0.5, ...o }); kit.box(2, 0.5, 1.4, '#ffb52e', { x: -4.2, y: 0.25, z: -2.5, ry: -0.2, ...o }); kit.box(1.3, 1.3, 1.3, '#a06bff', { x: -4.2, y: 1.15, z: -2.5, round: 0.45, ...o });
    kit.ball(1, '#35d07f', { x: -1.4, y: 1, z: -2.5, ...o }); kit.tube(0.8, 0.8, 1.8, '#12d6df', { x: 1.4, y: 0.9, z: -2.5, ...o }); kit.tube(0.4, 1, 1.6, '#ff6fb5', { x: 4, y: 0.8, z: -2.5, ...o }); kit.cone(0.9, 2, '#ffe14d', { x: 6.8, y: 1, z: -2.5, ...o });
    kit.ringMesh(0.9, 0.22, '#ff7a2e', { x: -7, y: 1.12, z: 1.4, ry: 0.3, ...o }); kit.pill(0.5, 1, '#4d7dff', { x: -4.4, y: 1, z: 1.4, ...o }); kit.pill(0.35, 1, '#4d7dff', { x: -3.1, y: 0.36, z: 1.8, rz: Math.PI / 2, ry: 0.4, ...o });
    const star = Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.5 : 1.05; return [Math.cos(a) * r, Math.sin(a) * r]; });
    kit.extrude(star, 0.5, '#ffd60a', { x: -0.6, y: 1.05, z: 1.4, round: 0.16, ...o });
    kit.extrude([[-1, -0.8], [1, -0.8], [1, 0.8], [0.2, 0.8], [0.2, 0], [-1, 0]], 0.5, '#35d07f', { x: 2.4, z: 1.4, flat: true, round: 0.15, ...o });
    kit.extrude([[-1.2, 0], [1.2, 0], [1.2, 2.2], [-1.2, 2.2]], 0.3, '#f6f7ff', { x: 6, z: 1.2, round: 0.2, holes: [star.map(([x, y]) => [x * 0.75, y * 0.75 + 1.1])], ...o });
    kit.sign('Rounded\nby default', { x: 0, y: 4, z: -4, size: 0.9 }); kit.sign('ON AIR', { x: 6.6, y: 3.6, z: -4, size: 0.7, bg: '#ff4438' }); kit.sign('flat 42', { x: -7, y: 3.4, z: -4, size: 0.8, billboard: false, color: '#ffd60a' });
    kit.cam.set([0, 7.6, 13.5], [0, 0.9, -0.4], 42);
  },
  materials() {
    kit.env('day', { shadowArea: 13, horizon: 'none' });
    kit.floor(40, 30, '#e9d9b8', { kind: 'toon' });
    const kinds: MatKind[] = ['toon', 'flat', 'clay', 'glow', 'glass', 'metal', 'cardboard', 'soft', 'water', 'grass', 'ice', 'lava', 'wood', 'stone', 'cloth'];
    const c = ['#ff5d73', '#ff5d73', '#ff8f6b', '#5af4ff', '#8fe0ff', '#cdd6e6', '#d9a368', '#ff8fc0', '#2fb4ec', '#6cc94f', '#9fe4ff', '#ff5a1c', '#c98a4b', '#a5adc0', '#6b7cff'];
    kinds.forEach((k, i) => { const x = (i % 5) * 3.1 - 6.2, z = Math.floor(i / 5) * 3 - 4.2; kit.ball(0.85, c[i]!, { kind: k, x: x - 0.5, y: 0.85, z, outline: k !== 'glow' }); kit.box(1, 1, 1, c[i]!, { kind: k, x: x + 0.95, y: 0.5, z: z + 0.35, ry: 0.4, outline: k !== 'glow' }); kit.sign(k, { x, y: 2.2, z: z - 0.4, size: 0.5 }); });
    (['checker', 'stripes', 'dots', 'planks', 'bricks', 'tiles', 'arrows', 'noise'] as const).forEach((p, i) => { kit.box(1.7, 1.2, 1.2, ['#fff4dd', '#ff5d73', '#ffd23f', '#d79b5c', '#d8604a', '#7fd6e6', '#ffd60a', '#6cc94f'][i]!, { pattern: p, pattern2: i === 0 ? '#ff5d73' : i === 1 ? '#fff4dd' : i === 4 ? '#f0dcc8' : i === 6 ? '#17122b' : undefined, x: i * 2 - 7, y: 0.6, z: 5, ry: 0.35, outline: true }); });
    kit.cam.set([0, 11.5, 13.5], [0, 0, 0.6], 42);
  },
  props() {
    kit.env(url.has('preset') ? preset : 'day', { shadowArea: 15 });
    kit.floor(44, 30, '#7ccf63', { kind: 'grass' });
    const names: PropName[] = ['tree', 'pine', 'palm', 'rock', 'bush', 'cloud', 'crate', 'barrel', 'cone', 'flag', 'lamp', 'spotlight', 'speaker', 'tvset', 'balloon', 'mushroom', 'cactus', 'crystal', 'fence', 'star', 'coin', 'gem', 'heart', 'bomb', 'chest', 'present', 'trophy', 'crown', 'camera', 'curtain'];
    const only = url.get('only')?.split(',') as PropName[] | undefined;
    if (only) { only.forEach((n, i) => kit.prop(n, { x: (i - (only.length - 1) / 2) * 1.9, ry: -0.35 })); kit.cam.set([0, 2.2, 5.6], [0, 0.65, 0], 40); return; }
    const page = Number(url.get('page') ?? 0), list = page ? names.slice((page - 1) * 10, page * 10) : names, per = page ? 5 : 10;
    list.forEach((n, i) => { const x = ((i % per) - (per - 1) / 2) * 2.8, z = Math.floor(i / per) * 3.8 - (page ? 1.6 : 4.6); kit.prop(n, { x, z, y: n === 'cloud' ? 1.2 : 0, ry: n === 'fence' || n === 'curtain' ? 0 : -0.35 }); });
    if (page) kit.cam.set([0, 4.6, 12.4], [0, 1.3, 0], 40); else kit.cam.set([0, 13, 17], [0, 0, 0.4], 50);
  },
  fx() {
    kit.env('studio', { shadowArea: 13 });
    kit.floor(30, 20, '#3f7fc8', { round: 1 });
    const kinds = ['chunk', 'spark', 'smoke', 'star', 'drop', 'confetti', 'snow'] as const;
    kinds.forEach((k, i) => { const x = i * 2.9 - 8.7; kit.sign(k, { x, y: 0.4, z: -4.6, size: 0.55 }); kit.fx.burst({ x, y: 0.2, z: -4 }, { kind: k, color: k === 'chunk' ? ['#ffb52e', '#ff4d5e'] : undefined }); });
    kit.fx.explode({ x: -7, y: 0, z: 2 }); kit.fx.splash({ x: -2.6, y: 0, z: 2 }, { size: 1.2 }); kit.fx.dust({ x: 0.6, y: 0, z: 2 }); kit.fx.ring({ x: 3, y: 0, z: 2 }, { color: '#ffd60a', to: 2, life: 0.8 });
    const m = kit.fx.marker({ r: 1.5 }), m2 = kit.fx.marker({ r: 0.8, color: '#ffd60a' }), a = kit.fx.trail({ color: '#12d6df', width: 0.5 }), b = kit.fx.trail({ color: '#f53d9b', width: 0.35 }), ball = kit.ball(0.3, '#12d6df', { outline: true }), ball2 = kit.ball(0.24, '#f53d9b', { outline: true });
    tick = (t) => { m.set(7, 0, 2, Math.min(1, t / 0.8)); m2.set(9.6, 0, 3, 0.4); for (const [tr, o, s] of [[a, ball, 1], [b, ball2, -1]] as const) { const q = t * 5 * s; o.position.set(5 + Math.cos(q) * 3, 2.6 + Math.sin(q * 1.3) * 0.8, 0.5 + Math.sin(q) * 2); tr.add(o.position.x, o.position.y, o.position.z); } };
    kit.cam.set([0, 7.5, 15], [0, 1.2, -0.5], 42);
  },
  liquid() {
    kit.env(url.has('preset') ? preset : 'day', { shadowArea: 14 });
    (['water', 'lava', 'goo'] as const).forEach((k, i) => {
      const x = i * 9 - 9;
      kit.liquid(8, 12, { kind: k, shore: [{ x: x - 1.5, z: -1, r: 1.1 }, { x: x + 1.6, z: 2, w: 1.6, d: 1.6 }] }).position.x = x;
      kit.tube(1, 1.2, 1.4, '#a5adc0', { kind: 'stone', x: x - 1.5, y: 0.3, z: -1, outline: true }); kit.box(1.6, 1.6, 1.6, '#c98a4b', { kind: 'wood', x: x + 1.6, y: 0.2, z: 2, outline: true });
      for (const s of [-1, 1]) kit.box(0.5, 0.8, 12.6, '#f6f7ff', { x: x + s * 4.2, y: 0.05, outline: true });
    });
    kit.cam.set([0, 12, 14], [0, 0, 0.5], 44);
  },
  sea() {
    kit.env(url.has('preset') ? preset : 'sunset', { shadowArea: 14 });
    kit.liquid(300, 300, { shore: [{ x: 0, z: 0, r: 4 }, { x: 7, z: -3, r: 1.2 }], color: url.get('color') ?? undefined });
    kit.tube(3.6, 4.2, 1.2, '#f0d49a', { y: 0.1, round: 0.3, kind: 'toon' }); kit.prop('palm', { y: 0.7, x: -1, z: -1 }); kit.prop('chest', { y: 0.7, x: 1.2, z: 0.6, ry: -0.4 }); kit.prop('rock', { x: 7, z: -3, scale: 1.6 });
    kit.cam.set([0, 5.5, 15], [0, 2, 0], 42);
  },
  crowd() {
    kit.env('studio', { shadowArea: 12 });
    kit.floor(30, 20, '#e0503f', { round: 1 });
    kit.crowd({ width: 16, rows: 4, z: -4 }); kit.crowd({ width: 9, rows: 3, arc: 1.2, z: 3, x: 0, scale: 0.8, shade: 0.8 });
    cast(4, (i) => [-3 + i * 2, 0, 0]);
    if (url.has('cheer')) kit.cheer(1, 9);
    kit.cam.set([0, 5, 13], [0, 1.6, -2], 42);
  },
  lights() {
    kit.env('studio', { shadowArea: 12, sunPower: 0.5, ambient: 0.8 });
    kit.floor(26, 18, '#243a72', { round: 1.5 }); kit.tube(3, 3.3, 0.5, '#f53d9b', { y: 0.25, outline: true });
    const beams = COLORS.slice(0, 6).map((c, i) => kit.beam({ color: c, from: [i * 3.2 - 8, 9, -4], to: [0, 0.5, 0], r: 1.3 }));
    kit.halo(1.4, '#12d6df', { x: -6, y: 1, z: 2 }); kit.ball(0.4, '#12d6df', { kind: 'glow', x: -6, y: 1, z: 2 });
    for (let i = 0; i < 4; i++) { const b = kit.ball(0.5, COLORS[i]!, { x: i * 2 - 3, y: 1.6 + i * 0.5, z: 4, outline: true }); kit.blob(0.6).follow(b); }
    cast(3, (i) => [i * 1.5 - 1.5, 0.5, 0], 'dance');
    tick = (t) => beams.forEach((b, i) => b.aim(Math.sin(t + i * 1.1) * 5, 0, Math.cos(t * 0.8 + i) * 3, 1.4));
    kit.cam.set([0, 6, 14], [0, 2, 0], 42);
  },
  /** Dust and smoke in the light colours games use, on a strong and on a pale floor, in a burst and as a trail. */
  smoke() {
    kit.env(url.has('preset') ? preset : 'day', { shadowArea: 13, horizon: 'none' });
    kit.box(13, 0.4, 20, '#2f9a5f', { x: -6.5, y: -0.2 }); kit.box(13, 0.4, 20, '#efe2c4', { x: 6.5, y: -0.2 });
    const c: (string | string[] | undefined)[] = [undefined, '#ffffff', ['#ffffff', '#ffd9a0'], '#cfc6ee'];
    for (const s of [-1, 1]) c.forEach((color, i) => { const x = s * 6.4 + i * 3 - 4.5; kit.fx.dust({ x, y: 0, z: -3 }, { color: color as string }); kit.fx.burst({ x, y: 0.4, z: 0.6 }, { kind: 'smoke', color, n: 9, size: 0.7 }); });
    let last = 0;
    tick = (t) => { while (last < t) { last += 1 / 30; for (const s of [-1, 1]) kit.fx.burst({ x: s * 6.4 + Math.sin(last * 3) * 4, y: 0.3, z: 4.4 }, { n: 1, kind: 'smoke', color: ['#ffffff', '#ffd9a0'], speed: 1, size: 0.55, life: 0.4 }); } };
    if (url.has('close')) { const x = Number(url.get('close')) || -6.4; cast(3, (i) => [x - 2.6 + i * 2.6, 0, -1.2]); kit.cam.set([x, 2, 6.4], [x, 0.8, 0], 42); } else kit.cam.set([0, 11, 14], [0, 0, 0.4], 42);
  },
  /** Pools of light from faint to full, on a dark and on a pale floor. */
  beams() {
    kit.env('studio', { shadowArea: 13, sunPower: 0.6, ambient: 0.8 });
    kit.box(26, 0.4, 7, '#2a1030', { y: -0.2, z: -3.5 }); kit.box(26, 0.4, 7, '#d9cfe6', { y: -0.2, z: 3.5 });
    for (const z of [-3, 3]) [0.05, 0.15, 0.3, 0.5, 0.75, 1].forEach((power, i) => kit.beam({ from: [i * 4 - 10 + 1.5, 10, z - 3], to: [i * 4 - 10, 0, z], r: 1.7, color: i % 2 ? '#fff1c0' : '#ffb45a', power }));
    kit.cam.set([0, 13, 14], [0, 0, 0], 42);
  },
  /** Clay on large flat faces. */
  clay() {
    kit.env(url.has('preset') ? preset : 'day', { shadowArea: 13, horizon: 'none' });
    kit.floor(26, 18, '#f2d3a0', { kind: 'clay' });
    kit.box(7, 4, 1, '#ff8f6b', { kind: 'clay', x: -6, y: 2, z: -4, outline: true }); kit.box(5, 3, 3, '#8fd0ff', { kind: 'clay', x: 1.6, y: 1.5, z: -3, ry: 0.5, outline: true }); kit.ball(1.7, '#ffd23f', { kind: 'clay', x: 7.4, y: 1.7, z: -3, outline: true });
    kit.box(4, 0.8, 4, '#f6f7ff', { kind: 'clay', x: -5, y: 0.4, z: 3, outline: true }); kit.tube(1.6, 1.8, 1.2, '#a06bff', { kind: 'clay', x: 1, y: 0.6, z: 3, outline: true }); kit.ball(0.8, '#ff5d73', { kind: 'clay', x: 5, y: 0.8, z: 3, outline: true });
    kit.cam.set([0, 10, 15], [0, 0.6, 0], 42);
  },
  /** The same pond with the pattern small, normal and large. */
  shore() {
    kit.env('day', { shadowArea: 14, horizon: 'none' });
    (['water', 'goo', 'lava'] as const).forEach((k, r) => [0.4, 1, 2.6].forEach((scale, i) => { const x = i * 8.6 - 8.6, z = r * 6.2 - 6.4; kit.liquid(8, 5.6, { kind: k, scale, shore: [{ x: x - 1.6, z, r: 0.9 }, { x: x + 1.7, z, w: 1.4, d: 1.4 }] }).position.set(x, 0, z); kit.tube(0.9, 0.9, 1.2, '#c9c4dd', { x: x - 1.6, y: 0.1, z, outline: true }); kit.box(1.4, 1.2, 1.4, '#c98a4b', { x: x + 1.7, y: 0.1, z, outline: true }); }));
    kit.cam.set([0, 19, 12], [0, 0, 0.4], 42);
  },
  /** Automatic framing: eight wanderers, one of them running off. */
  frame() {
    kit.env('day', { shadowArea: 22 });
    kit.floor(60, 60, '#7ccf63', { kind: 'grass' });
    const p = COLORS.map((c, i) => ({ m: kit.pill(0.4, 0.7, c, { y: 0.75, outline: true }), x: 0, z: 0, y: 0.8, i }));
    kit.cam.set([0, 12, 14], [0, 0, 0]);
    tick = (t) => { for (const q of p) { q.x = Math.sin(t * 0.5 + q.i) * 5; q.z = Math.cos(t * 0.6 + q.i * 2) * 4; } p[0]!.x += Math.min(12, t * 4); for (const q of p) q.m.position.set(q.x, 0.75, q.z); kit.cam.frame(p, { min: 10, max: 40 }); };
  },
  island: () => island(),
};

/** A whole small world built from nothing but kit calls. */
function island() {
  kit.env(url.has('preset') ? preset : 'day', { shadowArea: 13, horizon: 'hills', below: 'none' });
  kit.liquid(320, 320, { y: -0.55, shore: [{ x: 0, z: 0, r: 8.4 }, { x: 10.6, z: -4.4, r: 1.9 }, { x: -10.5, z: 3.2, r: 1.2 }, { x: 0, z: 10.4, w: 2, d: 4.2 }] });
  const land = new THREE.Group(); world.scene.add(land);
  const blob = (r: number, k: number, seed: number): [number, number][] => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, q = r * (1 + k * Math.sin(a * 3 + seed) + k * 0.6 * Math.sin(a * 5 + seed * 2)); return [Math.cos(a) * q, Math.sin(a) * q]; });
  kit.extrude(blob(8.1, 0.035, 1), 0.9, '#f6dda0', { flat: true, y: -1.02, bevel: 0.4, parent: land }); kit.extrude(blob(6.9, 0.045, 1), 0.7, '#6cc94f', { kind: 'grass', flat: true, y: -0.42, bevel: 0.2, outline: true, parent: land });
  kit.extrude(blob(2.5, 0.05, 3), 0.75, '#5fbf4a', { kind: 'grass', flat: true, x: -3.3, y: 0.2, z: -3.1, bevel: 0.2, outline: true, parent: land });
  for (let i = 0; i < 3; i++) kit.box(1.1, 0.26, 0.5, '#d9c7a6', { kind: 'stone', x: -2.05 + i * 0.36, y: 0.82 - i * 0.24, z: -1.2 + i * 0.4, ry: 0.6, outline: true, parent: land });
  for (let i = 0; i < 7; i++) kit.tube(0.42, 0.46, 0.12, '#efe3c8', { kind: 'stone', x: -0.9 + i * 0.32 + Math.sin(i * 2) * 0.2, y: 0.3, z: 0.4 + i * 0.95, parent: land });
  // Jetty
  for (let i = 0; i < 9; i++) kit.box(1.7, 0.14, 0.42, i % 2 ? '#d99e5e' : '#cf9150', { kind: 'wood', y: 0.02, z: 8.4 + i * 0.48, rz: Math.sin(i * 3) * 0.02, outline: true, parent: land });
  for (const x of [-0.8, 0.8]) for (const z of [8.6, 10.4, 12.2]) kit.tube(0.13, 0.13, 1.7, '#a86f3a', { kind: 'wood', x, y: -0.3, z, outline: true, parent: land });
  kit.tube(1.6, 1.9, 1, '#f6dda0', { x: 10.6, y: -0.6, z: -4.4, round: 0.3, parent: land });
  // Lighthouse
  const hx = -3.5, hz = -3.6;
  ['#ff5d5d', '#fff6ea', '#ff5d5d', '#fff6ea'].forEach((c, i) => kit.tube(0.86 - i * 0.1, 0.96 - i * 0.1, 0.95, c, { x: hx, y: 1.35 + i * 0.93, z: hz, round: 0.04, outline: true, parent: land }));
  kit.tube(0.85, 0.85, 0.16, '#3a3560', { x: hx, y: 4.72, z: hz, outline: true, parent: land }); kit.tube(0.42, 0.42, 0.7, '#ffe9a0', { kind: 'glow', x: hx, y: 5.12, z: hz, parent: land }); kit.cone(0.72, 0.75, '#ff5d5d', { x: hx, y: 5.8, z: hz, outline: true, parent: land }); kit.halo(1.7, '#ffcf6a', { x: hx, y: 5.15, z: hz });
  kit.extrude([[-0.27, 0], [0.27, 0], [0.27, 0.6], [0, 0.85], [-0.27, 0.6]], 0.14, '#6a4a3a', { x: hx + 0.4, y: 0.92, z: hz + 0.84, ry: 0.44, outline: true, parent: land });
  // Dressing
  const P: [PropName, number, number, number, number, number?][] = [['tree', 3.9, 0.28, -3.6, 1.05], ['tree', 5.3, 0.28, -1.5, 0.8, 2], ['tree', 1.5, 0.28, -5.1, 0.85, 4], ['palm', -5.4, 0.28, 2.6, 1, 2.6], ['palm', 10.6, -0.1, -4.5, 0.95, 0.4], ['bush', 2.4, 0.28, -3.9, 1, 1], ['bush', -4.7, 0.95, -1.9, 0.75], ['bush', 5.7, 0.28, 0.6, 0.8, 2], ['rock', -6.2, 0.2, -0.4, 0.9], ['rock', 5, 0.25, 3.1, 0.7, 2], ['rock', -10.5, -0.6, 3.2, 1.5], ['mushroom', 3, 0.28, -2.4, 0.6], ['mushroom', 3.55, 0.28, -2.1, 0.4, 1], ['crate', 1.6, 0.09, 8.9 - 1.6, 0.8, 0.3], ['barrel', -1.5, 0.1, 7.2, 0.8], ['flag', 0.8, 0.05, 12.1, 0.85, 0.3], ['chest', 4.1, 0.28, 0.9, 0.95, -0.5], ['tvset', -3.2, 0.28, 1.5, 0.95, 0.5], ['balloon', -2.2, 0.28, 0.6, 0.8], ['cactus', -4.4, 0.28, 4.4, 0.6]];
  for (const [n, x, y, z, s, ry] of P) kit.prop(n, { x, y, z, scale: s, ry });
  for (let i = 0; i < 5; i++) kit.prop('fence', { x: 6.05 - Math.abs(i - 2) * 0.42, y: 0.26, z: -0.4 + (i - 2) * 1.55 + 1.6, ry: Math.PI / 2 - (i - 2) * 0.24, scale: 0.72 });
  const coins = Array.from({ length: 5 }, (_, i) => kit.prop('coin', { x: -0.4 + i * 0.9, y: 1.1 + Math.sin(i * 0.8) * 0.5, z: 3.9 - i * 0.35, scale: 0.75 }));
  kit.bake(land);
  cast(8, (i) => i < 6 ? [-2.6 + i * 1.15, 0.28, 2.1 + Math.sin(i * 1.9) * 0.9, Math.sin(i) * 0.3] : [i === 6 ? 0.1 : 2.6, i === 6 ? 0.1 : 0.28, i === 6 ? 10.4 : -0.9, 0.2]);
  const boat = new THREE.Group(); world.scene.add(boat); boat.position.set(7.8, -0.5, 6.4); boat.rotation.y = -0.7;
  kit.extrude([[-0.75, -1.3], [0.75, -1.3], [0.85, 0.3], [0, 1.6], [-0.85, 0.3]], 0.55, '#ff7a45', { flat: true, bevel: 0.14, round: 0.25, outline: true, parent: boat }); kit.box(1.3, 0.08, 1.9, '#ffe2b8', { y: 0.55, z: -0.1, parent: boat }); kit.tube(0.05, 0.06, 2.4, '#c98a4b', { y: 1.6, outline: true, parent: boat }); kit.extrude([[0.08, 0], [1.2, 0.15], [0.08, 1.7]], 0.05, '#fff6ea', { y: 0.95, bevel: 0.02, outline: true, parent: boat }); kit.extrude([[-0.08, 0.1], [-0.8, 0.2], [-0.08, 1.4]], 0.05, '#ffd23f', { y: 0.95, bevel: 0.02, outline: true, parent: boat });
  kit.cam.set([3.5, 9.2, 20.5], [0.4, 0.6, 0.6], 40); kit.cam.drift(1);
  tick = (t) => { coins.forEach((c, i) => { c.rotation.y = t * 2.6 + i * 0.5; }); boat.position.y = -0.5 + Math.sin(t * 1.3) * 0.08; boat.rotation.z = Math.sin(t * 1.1) * 0.05; };
}

(scenes[scene] ?? scenes.island!)();

const step = (t: number, dt: number) => { world.before(dt); for (const r of rigs) r.update(dt); tick(t, dt); };
const fit = () => world.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5));
fit();
addEventListener('resize', fit);

if (url.get('ui') !== '0' && freeze === null) {
  document.querySelector('nav')!.innerHTML = [...Object.keys(scenes).map((s) => [s, `?scene=${s}`] as const), ...PRESETS.map((p) => [p, `?scene=env&preset=${p}`] as const)].map(([n, h]) => `<a href="${h}"${n === scene || (scene === 'env' && n === preset) ? ' aria-current="page"' : ''}>${n}</a>`).join('');
}
const info = () => { const r = world.renderer.info; return { calls: r.render.calls, triangles: r.render.triangles, programs: r.programs?.length, geometries: r.memory.geometries, textures: r.memory.textures }; };

if (freeze !== null) {
  const n = Math.max(1, Math.round(freeze * 60));
  for (let i = 1; i < n; i++) { step(i / 60, 1 / 60); kit.update(1 / 60); }
  step(freeze, 1 / 60); world.render(1 / 60);
  // Cost of the kit's own per-frame work, without the GPU.
  const t0 = performance.now(); for (let i = 0; i < 200; i++) { tick(freeze, 0); kit.update(0); } const ms = (performance.now() - t0) / 200;
  world.render(0);
  document.body.dataset.info = JSON.stringify({ ...info(), updateMs: Number(ms.toFixed(3)) });
  (window as any).again = (dt: number) => { step(freeze, dt); world.render(dt); };
} else {
  let last = performance.now(), t = 0, ema = 16;
  const stats = document.querySelector('#stats')!;
  const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt; ema += (dt * 1000 - ema) * 0.05; step(t, dt); world.render(dt); const i = info(); stats.textContent = `${(1000 / ema).toFixed(0)} fps · ${i.calls} calls · ${(i.triangles / 1000).toFixed(0)}k tris`; };
  requestAnimationFrame(loop);
}
(window as any).kitWorld = world;
document.body.dataset.ready = '1';
