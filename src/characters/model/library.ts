/** Reference-counted store of baked characters, so eight players share geometry and a rematch does not rebuild it. */
import * as THREE from 'three';
import type { CharStyle3D } from '@/shared/types';
import { charById } from '../roster';
import { bake, type CharModel } from './bake';
import { CAST } from './cast';
import { lathe, setDetail } from './geo';
import { Sculpt } from './sculpt';
import { createMaterial, createUniforms, STYLE_INFO, type CharUniforms } from './shader';

const DETAIL: Record<CharStyle3D, number> = { toon3d: 1, clay: 1, lowpoly: 0.5, voxel: 1, ghost3d: 1, holo: 0.85, gold: 1, plush: 0.9, jelly: 0.85, cardboard: 0.8 };

interface Entry { model: CharModel; refs: number; used: number }
const models = new Map<string, Entry>();
/** Unused models kept for the next game: a whole cast in one style. */
const SPARE = 12;
let tick = 0;

export function takeModel(char: string, style: CharStyle3D): CharModel {
  const id = charById(char).id, key = `${id}|${style}`;
  let e = models.get(key);
  if (!e) { e = { model: build(id, style), refs: 0, used: 0 }; models.set(key, e); }
  e.refs++;
  return e.model;
}
export function dropModel(char: string, style: CharStyle3D) {
  const e = models.get(`${charById(char).id}|${style}`);
  if (!e) return;
  e.refs = Math.max(0, e.refs - 1);
  e.used = ++tick;
  const idle = [...models].filter(([, m]) => m.refs === 0).sort((a, b) => a[1].used - b[1].used);
  for (const [k, m] of idle.slice(0, Math.max(0, idle.length - SPARE))) { m.model.geometry.dispose(); m.model.hull.dispose(); m.model.glass?.dispose(); models.delete(k); }
}

export function build(id: string, style: CharStyle3D): CharModel {
  setDetail(DETAIL[style]);
  const S = new Sculpt(charById(id), style);
  CAST[id]!(S);
  if (style === 'gold') plinth(S);
  const m = bake(S);
  setDetail(1);
  return m;
}

/** A trophy stands on something. */
function plinth(S: Sculpt) {
  const up = 0.11;
  for (const b of S.bones) b.pos = [b.pos[0], b.pos[1] + up, b.pos[2]];
  for (const p of S.parts) { p.shape.move(0, up, 0); if (typeof p.bone !== 'string' && p.bone.axis === 'y') p.bone = { ...p.bone, cuts: p.bone.cuts.map((c) => c + up) }; if (p.grad && !p.shape.u) p.grad = [p.grad[0] + up, p.grad[1] + up]; }
  S.bone('plinth', 'root', [0, 0, 0]);
  const r = S.frame.footX + 0.24;
  S.add(lathe([[0, 0], [r, 0], [r, 0], [r, 0.012], [r, 0.075], [r - 0.012, 0.09], [r - 0.012, 0.09], [0, 0.09]], { seg: 28, sub: 1 }), '#141018', 'plinth', { finish: 'marble' });
  S.add(lathe([[0, 0.085], [r - 0.03, 0.085], [r - 0.03, 0.085], [r - 0.035, 0.108], [r - 0.055, 0.112], [0, 0.112]], { seg: 28, sub: 1 }), 'light', 'plinth', { finish: 'metal' });
  S.add(lathe([[r + 0.002, 0.034], [r + 0.012, 0.036], [r + 0.012, 0.058], [r + 0.002, 0.06]], { seg: 28, sub: 1 }), '@', 'plinth', { finish: 'metal' });
}

export interface MaterialSet { style: CharStyle3D; uniforms: CharUniforms; body: THREE.ShaderMaterial; second: THREE.ShaderMaterial | null; depth: THREE.ShaderMaterial; glass: THREE.ShaderMaterial | null; outline: boolean }
/** Materials return here instead of being disposed: that keeps their compiled programs alive between games. */
const pool: MaterialSet[] = [];
const POOL = 24;

export function takeMaterials(style: CharStyle3D, outline: boolean): MaterialSet {
  const k = pool.findIndex((m) => m.style === style && m.outline === outline);
  if (k >= 0) return pool.splice(k, 1)[0]!;
  const uniforms = createUniforms(), kind = outline ? 'outline' : STYLE_INFO[style].second;
  return { style, outline, uniforms, body: createMaterial(style, 'body', uniforms), second: kind === 'none' ? null : createMaterial(style, kind, uniforms), depth: createMaterial(style, 'depth', uniforms), glass: null };
}
export function dropMaterials(m: MaterialSet) {
  pool.push(m);
  if (pool.length > POOL) { const old = pool.shift()!; old.body.dispose(); old.second?.dispose(); old.depth.dispose(); old.glass?.dispose(); }
}
