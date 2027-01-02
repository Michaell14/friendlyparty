/**
 * 3D stage kit: sky, light, toon materials, chunky primitives, instancing, effects, camera work.
 * Everything created here is disposed by the framework.
 *
 * Good to know
 *  - Shapes, props, signs, pools and liquids are added to the scene for you. Parenting them elsewhere (`group.add(mesh)`) moves them.
 *  - Shapes have their origin in the middle, like three's own; props, floors and flat extrusions stand on y = 0.
 *  - Meshes that share size and surface are drawn together automatically, whatever their colour or parent, so forty equal boxes cost
 *    one draw call. Different sizes are different geometry: reuse sizes, or freeze a finished static set with `bake(group)`.
 */
import * as THREE from 'three';
import { Batcher, KitMesh, upload } from './kit3d/batch';
import { Cam } from './kit3d/cam';
import { CrowdPart } from './kit3d/crowd';
import { Fx } from './kit3d/fx';
import { ballGeo, coneGeo, discGeo, extrudeGeo, floorGeo, pillGeo, prepare, roundedBox, torusGeo, tubeGeo } from './kit3d/geo';
import { Beams, blobMaterial, haloMaterial } from './kit3d/light';
import { Liquid } from './kit3d/liquid';
import { createShared, Materials, type KitRec } from './kit3d/materials';
import { buildProp, PROPS } from './kit3d/props';
import { Signs } from './kit3d/sign';
import { Sky } from './kit3d/sky';

export type EnvPreset = 'day' | 'sunset' | 'night' | 'studio' | 'space' | 'underwater' | 'cave' | 'candy' | 'storm' | 'snow' | 'desert' | 'arcade';
export type MatKind = 'toon' | 'flat' | 'clay' | 'glow' | 'glass' | 'metal' | 'cardboard' | 'soft' | 'water' | 'grass' | 'ice' | 'lava' | 'wood' | 'stone' | 'cloth';
export type PropName = 'tree' | 'pine' | 'palm' | 'rock' | 'bush' | 'cloud' | 'crate' | 'barrel' | 'cone' | 'flag' | 'lamp' | 'spotlight' | 'speaker' | 'tvset' | 'balloon' | 'mushroom' | 'cactus' | 'crystal' | 'fence' | 'crowd' | 'star' | 'coin' | 'gem' | 'heart' | 'bomb' | 'chest' | 'present' | 'trophy' | 'crown' | 'camera' | 'curtain';

export interface MatOpts { kind?: MatKind; opacity?: number; emissive?: string; emissiveIntensity?: number; doubleSide?: boolean; /** repeating pattern drawn on a small canvas texture */ pattern?: 'checker' | 'stripes' | 'dots' | 'planks' | 'bricks' | 'tiles' | 'arrows' | 'noise'; pattern2?: string; /** tiles across the surface; left out, tiles get a sensible world size */ repeat?: [number, number] }
/** `outline`: true for the house ink line, or a thickness in world units (house line = 0.03). `parent` defaults to the scene. */
export interface ShapeOpts extends MatOpts { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; /** edge rounding */ round?: number; outline?: boolean | number; cast?: boolean; receive?: boolean; parent?: THREE.Object3D; segments?: number }

export interface EnvOpts {
  /** Zenith and horizon colours. Fog follows the horizon unless set. */
  top?: string; bottom?: string; fog?: string; fogNear?: number; fogFar?: number;
  /** Direction toward the sun, its colour, and a multiplier for its strength (1 = as designed). */
  sun?: [number, number, number]; sunColor?: string; sunPower?: number;
  /** Multiplier for the light in the shade (1 = as designed). */
  ambient?: number;
  /** half-size of the shadowed area around the origin */
  shadowArea?: number; stars?: boolean; clouds?: boolean;
  /** Colour straight down, seen by cameras that look at floating stages. */
  low?: string;
  /** Painted scenery on the horizon and on the world far below; each preset has its own. */
  horizon?: 'none' | 'hills' | 'mountains' | 'mesas' | 'city' | 'pines' | 'cumulus' | 'scoops' | 'rocks' | 'cave' | 'lights';
  below?: 'none' | 'clouds' | 'grid' | 'rings' | 'caustics';
  /** Height of the ground; objects get slightly darker where they meet it, debris lands on it. */
  ground?: number;
}

export interface LiquidOpts {
  color?: string; foam?: string; y?: number; speed?: number; wave?: number; kind?: 'water' | 'lava' | 'goo';
  /** Below 1 the liquid is see-through. */
  opacity?: number;
  /** Size of the pattern: 2 = twice as fine. */
  scale?: number;
  /** Things standing in the liquid get contact foam: circles {x,z,r} or boxes {x,z,w,d}, at most 12. The array is read every frame, so it may move. */
  shore?: { x: number; z: number; r?: number; w?: number; d?: number }[];
  parent?: THREE.Object3D;
}

export interface CrowdOpts { width?: number; rows?: number; /** seat spacing */ gap?: number; /** height and depth of a row */ rise?: number; depth?: number; /** bend around the stage, in radians */ arc?: number; colors?: string[]; /** brightness, e.g. 0.5 for a dark hall */ shade?: number; /** colour of the steps they stand on, or false for none */ stand?: string | false; x?: number; y?: number; z?: number; ry?: number; scale?: number; parent?: THREE.Object3D }
export type Crowd = THREE.Group & { /** Everyone jumps and waves; power 0..1 is how many join in. */ cheer(power?: number, sec?: number): void; /** One Mexican wave from left to right. */ wave(): void };

export interface BeamOpts { from?: [number, number, number]; to?: [number, number, number]; /** radius on the floor */ r?: number; /** radius at the lamp */ width?: number; color?: string; power?: number }
export interface Beam { aim(x: number, y: number, z: number, r?: number): void; move(x: number, y: number, z: number): void; power(v: number): void; color(c: string): void }

export interface Marker { /** progress 0..1 fills the disc until impact */ set(x: number, y: number, z: number, progress?: number, r?: number): void; hide(): void; /** Give it back when it is no longer needed (32 exist). */ free(): void }

export interface InstancePool {
  readonly mesh: THREE.InstancedMesh;
  /**
   * Cheap per-frame update. `s` uniform scale or [x,y,z]; 0 hides it. `order` is the order of the turns, 'XYZ' like an Object3D unless given:
   * use 'YXZ' for things that face somewhere (ry) and then lean forward (rx), whichever way they face.
   */
  set(i: number, x: number, y: number, z: number, o?: { rx?: number; ry?: number; rz?: number; order?: THREE.EulerOrder; s?: number | [number, number, number]; color?: THREE.ColorRepresentation }): void;
  hide(i: number): void;
  /** Upload once after a batch of set() calls. */
  commit(): void;
}

export interface Fx3D {
  burst(p: { x: number; y: number; z: number }, o?: { n?: number; color?: string | string[]; speed?: number; size?: number; life?: number; gravity?: number; kind?: 'chunk' | 'spark' | 'smoke' | 'star' | 'drop' | 'confetti' | 'snow'; up?: number; spread?: number }): void;
  /** Flat expanding ring on the ground. */
  ring(p: { x: number; y: number; z: number }, o?: { color?: string; to?: number; life?: number; width?: number }): void;
  /** Puff of dust at someone's feet. */
  dust(p: { x: number; y: number; z: number }, o?: { n?: number; color?: string; size?: number }): void;
  /** Fireball + chunks + ring + smoke. */
  explode(p: { x: number; y: number; z: number }, o?: { size?: number; color?: string }): void;
  /** Continuous ribbon behind a moving object. Call add() every frame. */
  trail(o?: { color?: string; width?: number; life?: number; opacity?: number }): { add(x: number, y: number, z: number): void; stop(): void };
  splash(p: { x: number; y: number; z: number }, o?: { size?: number; color?: string }): void;
  /** Danger zone on the ground that fills up until something lands there. */
  marker(o?: { r?: number; color?: string }): Marker;
}

export interface CamRig {
  /** Jump to a fixed shot. For chase cameras call it every frame with positions you smoothed yourself (damp). */
  set(pos: [number, number, number], look: [number, number, number], fov?: number): void;
  /** Glide to a shot. Call it once per move: every call starts a new glide. */
  to(pos: [number, number, number], look: [number, number, number], sec?: number, fov?: number): void;
  /** Keep a set of world points framed; call every frame. Moves along the current view direction. `min`/`max` = camera distance, `pad` = world units around each point, `rate` = responsiveness (3). */
  frame(points: { x: number; y?: number; z: number }[], o?: { min?: number; max?: number; pad?: number; rate?: number }): void;
  /** Slow idle sway so static shots feel alive (0.5 subtle, 1 normal). */
  drift(amount: number): void;
  /** 0.3 = a hit, 0.7 = a big moment, 1 = once a game. At most one a second; weaker ones in between are skipped. */
  shake(power: number, sec?: number): void;
  /** Brief zoom punch. */
  punch(amount?: number): void;
}

export interface Kit3D {
  /** Sky dome, fog, hemisphere + shadow-casting key light. Call once first. */
  env(preset: EnvPreset, o?: EnvOpts): void;
  /** Shared, cached material. */
  mat(color: string, o?: MatOpts): THREE.Material;
  box(w: number, h: number, d: number, color: string, o?: ShapeOpts): THREE.Mesh;
  ball(r: number, color: string, o?: ShapeOpts): THREE.Mesh;
  tube(rTop: number, rBottom: number, h: number, color: string, o?: ShapeOpts): THREE.Mesh;
  cone(r: number, h: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Hoop facing +z; set rx = Math.PI / 2 to lay it flat. */
  ringMesh(r: number, thick: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Upright capsule; `len` is the straight part. */
  pill(r: number, len: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Flat ground disc / rectangle facing up. */
  floor(w: number, d: number, color: string, o?: ShapeOpts): THREE.Mesh;
  disc(r: number, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Extruded 2D outline, x/y points, lying in the xz plane when flat (y becomes z, the slab stands on its y). `round` rounds the corners, `bevel` the edges. */
  extrude(points: [number, number][], depth: number, color: string, o?: ShapeOpts & { flat?: boolean; bevel?: number; holes?: [number, number][][] }): THREE.Mesh;
  /** Any geometry with house shading + outline. */
  mesh(geo: THREE.BufferGeometry, color: string, o?: ShapeOpts): THREE.Mesh;
  /** Billboard text or emoji sprite. `size` = height of a text line in world units. */
  sign(text: string, o?: { size?: number; color?: string; bg?: string; font?: string; x?: number; y?: number; z?: number; parent?: THREE.Object3D; billboard?: boolean; /** edge colour, or false */ outline?: string | false }): THREE.Object3D & { setText(t: string): void };
  pool(geo: THREE.BufferGeometry, color: string, count: number, o?: ShapeOpts): InstancePool;
  /** Animated stylised water / lava surface. */
  liquid(w: number, d: number, o?: LiquidOpts): THREE.Mesh;
  /** Soft round blob shadow that follows an object (cheap; for jumping characters). Move it yourself or call follow() once. */
  blob(r?: number): THREE.Mesh & { follow(o: THREE.Object3D | null, groundY?: number): void };
  /** Ready-made low-poly props for dressing a set. */
  prop(name: PropName, o?: { color?: string; x?: number; y?: number; z?: number; scale?: number; ry?: number; parent?: THREE.Object3D; outline?: boolean | number }): THREE.Object3D;
  /** Animated audience. prop('crowd') is a small one. */
  crowd(o?: CrowdOpts): Crowd;
  /** All crowds at once. */
  cheer(power?: number, sec?: number): void;
  /** Stage light cone with a pool of light on the floor (24 at most, two draw calls in total). */
  beam(o?: BeamOpts): Beam;
  /** Soft additive glow for lamps and neon. */
  halo(r: number, color: string, o?: { x?: number; y?: number; z?: number; parent?: THREE.Object3D }): THREE.Mesh;
  /** Fades the whole set to a brightness (1 = normal, 0.3 = lights down) and tint, for reveals and blackouts. */
  dim(level: number, sec?: number, tint?: string): void;
  /** Moves the sharp shadow area for games that travel far from the origin. */
  shadowAt(x: number, z: number): void;
  /** Freezes all kit shapes and props under a group into as few meshes as possible. They must not move within it afterwards. */
  bake<T extends THREE.Object3D>(root: T): T;
  /** The geometries behind the shapes, for pool() and mesh(). Cached. */
  readonly geo: {
    box(w: number, h: number, d: number, round?: number): THREE.BufferGeometry;
    ball(r: number, segments?: number): THREE.BufferGeometry;
    tube(rTop: number, rBottom: number, h: number, round?: number, segments?: number): THREE.BufferGeometry;
    cone(r: number, h: number, round?: number, segments?: number): THREE.BufferGeometry;
    pill(r: number, len: number, segments?: number): THREE.BufferGeometry;
    ring(r: number, thick: number, segments?: number): THREE.BufferGeometry;
    prop(name: Exclude<PropName, 'crowd'>, color?: string): THREE.BufferGeometry;
  };
  readonly fx: Fx3D;
  readonly cam: CamRig;
}

export interface Kit3DInternal extends Kit3D { update(dt: number): void; catchUp(sec: number): void; dispose(): void; setQuality(q: 'high' | 'medium' | 'low'): void }

const INK_LINE = 0.03;

export function createKit3D(env: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; calm: boolean; quality: () => 'high' | 'medium' | 'low'; density?: number }): Kit3DInternal {
  const { scene, camera } = env;
  let q = env.quality();
  const shared = createShared(), mats = new Materials(shared), batch = new Batcher(scene, mats), sky = new Sky(scene, shared), signs = new Signs(), fx = new Fx(scene, camera, shared), cam = new Cam(camera, env.calm);
  const geos = new Map<string, THREE.BufferGeometry>();
  const owned = new Set<THREE.BufferGeometry>();
  const liquids: Liquid[] = [], crowds: CrowdPart[] = [], pools: THREE.InstancedMesh[] = [];
  const blobs: { m: KitMesh; o: THREE.Object3D; y: number; r: number }[] = [];
  const colors = new Map<string, THREE.Color>();
  let beams: Beams | null = null, warm = false;
  const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

  mats.register('halo', haloMaterial());
  mats.register('blob', blobMaterial(shared));
  /** Stand-in that carries a colour; the registered material does the drawing. */
  const loose = new Map<string, THREE.Material>();
  const looseMat = (family: string, color: THREE.ColorRepresentation) => {
    const key = `${family}${color}`;
    let m = loose.get(key);
    if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true }); m.userData.kit = { family, solo: false, loose: true } satisfies KitRec; loose.set(key, m); }
    return m;
  };

  const cached = (key: string, make: () => THREE.BufferGeometry) => {
    let g = geos.get(key);
    if (!g) geos.set(key, (g = make()));
    return g;
  };
  const n3 = (...v: (number | undefined)[]) => v.map((x) => (x === undefined ? '' : Math.round(x * 1000))).join(',');
  const edge = (m: number) => Math.min(0.14, Math.max(0.012, m * 0.16));

  const geo: Kit3D['geo'] = {
    box: (w, h, d, round) => { const r = round ?? edge(Math.min(w, h, d)); return cached(`b${n3(w, h, d, r)}`, () => roundedBox(w, h, d, r, r < 0.075 ? 1 : r < 0.4 ? 2 : 3)); },
    ball: (r, s) => cached(`s${n3(r, s)}`, () => ballGeo(r, s)),
    tube: (a, b, h, round, s) => cached(`t${n3(a, b, h, round, s)}`, () => tubeGeo(a, b, h, round ?? edge(Math.min(Math.max(a, b) * 1.5, h)), s)),
    cone: (r, h, round, s) => cached(`c${n3(r, h, round, s)}`, () => coneGeo(r, h, round ?? edge(r), s)),
    pill: (r, len, s) => cached(`p${n3(r, len, s)}`, () => pillGeo(r, len, s)),
    ring: (r, thick, s) => cached(`o${n3(r, thick, s)}`, () => torusGeo(r, thick, s)),
    prop: (name, color) => cached(`prop:${name}:${color ?? ''}`, () => buildProp(name, color)),
  };

  const thickness = (o: { outline?: boolean | number }) => (o.outline === true ? INK_LINE : o.outline || 0);

  function spawn(g: THREE.BufferGeometry, material: THREE.Material, o: ShapeOpts, defCast = true, defReceive = true): KitMesh {
    const m = new KitMesh(g, material);
    m.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
    m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    const see = (material.transparent || o.kind === 'glow');
    m.castShadow = o.cast ?? (defCast && !see); m.receiveShadow = o.receive ?? (defReceive && !see);
    m.ink = thickness(o);
    if (material.transparent) m.renderOrder = 2;
    batch.track(m);
    (o.parent ?? scene).add(m);
    return m;
  }
  const shape = (g: THREE.BufferGeometry, color: string, o: ShapeOpts = {}, w = 1, d = 1, cast = true) => spawn(g, mats.get(color, o, Materials.tile(o, w, d)), o, cast);

  const kit: Kit3DInternal = {
    env: (preset, o) => sky.set(preset, o),
    mat: (color, o) => mats.get(color, o),
    geo, fx, cam,

    box: (w, h, d, color, o = {}) => shape(geo.box(w, h, d, o.round), color, o, w, Math.max(h, d)),
    ball: (r, color, o = {}) => shape(geo.ball(r, o.segments), color, o, Math.PI * 2 * r, Math.PI * r),
    tube: (a, b, h, color, o = {}) => shape(geo.tube(a, b, h, o.round, o.segments), color, o, Math.PI * 2 * Math.max(a, b), h),
    cone: (r, h, color, o = {}) => shape(geo.cone(r, h, o.round, o.segments), color, o, Math.PI * 2 * r, Math.hypot(r, h)),
    ringMesh: (r, thick, color, o = {}) => shape(geo.ring(r, thick, o.segments), color, o, Math.PI * 2 * r, Math.PI * 2 * thick),
    pill: (r, len, color, o = {}) => shape(geo.pill(r, len, o.segments), color, o, Math.PI * 2 * r, len + Math.PI * r),
    floor: (w, d, color, o = {}) => shape(cached(`f${n3(w, d, o.round)}`, () => floorGeo(w, d, o.round ?? 0)), color, o, w, d, false),
    disc: (r, color, o = {}) => shape(cached(`d${n3(r, o.segments)}`, () => discGeo(r, o.segments)), color, o, r * 2, r * 2, false),
    extrude(points, depth, color, o = {}) {
      const bevel = o.bevel ?? Math.min(0.07, depth * 0.22), key = `x${o.flat ? 1 : 0}|${n3(depth, bevel, o.round)}|${points.map((p) => n3(p[0], p[1])).join(';')}|${(o.holes ?? []).map((h) => h.map((p) => n3(p[0], p[1])).join(';')).join('/')}`;
      const g = cached(key, () => {
        const e = extrudeGeo(points, depth, bevel, o.round ?? bevel, o.holes);
        // Flat: the outline's y runs along +z and the slab sits on its own y.
        return o.flat ? e.rotateX(Math.PI / 2).translate(0, depth / 2, 0) : e;
      });
      if (o.flat && !g.userData.turned) { turnOut(g); g.userData.turned = true; }
      return shape(g, color, o);
    },
    mesh(g, color, o = {}) { owned.add(prepare(g)); return shape(g, color, o); },

    sign(text, o = {}) { const s = signs.make(text, o); (o.parent ?? scene).add(s); return s; },

    pool(g, color, count, o = {}) {
      owned.add(prepare(g));
      const base = mats.get(color, o, o.pattern ? [1, 1] : undefined), rec = base.userData.kit as KitRec, tint = (base as THREE.MeshToonMaterial).color;
      const m = new THREE.InstancedMesh(g, mats.twin(rec.family), count);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const M = m.instanceMatrix.array as Float32Array, C = new Float32Array(count * 3);
      M.fill(0);
      for (let i = 0; i < count; i++) tint.toArray(C, i * 3);
      m.instanceColor = new THREE.InstancedBufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage);
      const see = base.transparent || o.kind === 'glow';
      m.castShadow = o.cast ?? !see; m.receiveShadow = o.receive ?? !see;
      m.frustumCulled = false; m.count = 0; m.visible = false;
      m.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
      let hull: THREE.InstancedMesh | null = null;
      if (thickness(o) && !base.transparent) { hull = new THREE.InstancedMesh(g, mats.ink(thickness(o)), 1); hull.instanceMatrix = m.instanceMatrix; hull.frustumCulled = false; hull.userData.hull = true; hull.raycast = () => {}; m.add(hull); }
      (o.parent ?? scene).add(m);
      pools.push(m);
      let lo = Infinity, hi = -1, tinted = false;
      const touch = (i: number) => { if (i < lo) lo = i; if (i > hi) hi = i; };
      return {
        mesh: m,
        set(i, x, y, z, p) {
          if (i < 0 || i >= count) return;
          const s = p?.s ?? 1, k = i * 16;
          if (typeof s === 'number') tmpS.set(s, s, s); else tmpS.set(s[0], s[1], s[2]);
          if (s === 0) { this.hide(i); return; }
          tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromEuler(tmpE.set(p?.rx ?? 0, p?.ry ?? 0, p?.rz ?? 0, p?.order ?? 'XYZ')), tmpS).toArray(M, k);
          touch(i);
          if (p?.color !== undefined) {
            let c: THREE.Color;
            if (typeof p.color === 'string') { c = colors.get(p.color)!; if (!c) colors.set(p.color, (c = new THREE.Color(p.color))); } else c = tmpC.set(p.color);
            if (C[i * 3] !== Math.fround(c.r) || C[i * 3 + 1] !== Math.fround(c.g) || C[i * 3 + 2] !== Math.fround(c.b)) { c.toArray(C, i * 3); tinted = true; }
          }
        },
        hide(i) { if (i < 0 || i >= count || !M[i * 16 + 15]) return; M.fill(0, i * 16, i * 16 + 16); touch(i); },
        commit() {
          if (hi < 0) return;
          upload(m.instanceMatrix, lo * 16, (hi - lo + 1) * 16);
          if (tinted) { upload(m.instanceColor!, lo * 3, (hi - lo + 1) * 3); tinted = false; }
          let top = Math.max(m.count, hi + 1);
          while (top > 0 && !M[top * 16 - 1]) top--;
          m.count = top; m.visible = top > 0;
          if (hull) hull.count = top;
          lo = Infinity; hi = -1;
        },
      };
    },

    liquid(w, d, o = {}) {
      const l = new Liquid(w, d, o, shared, detail());
      liquids.push(l);
      (o.parent ?? scene).add(l.mesh);
      return l.mesh;
    },

    blob(r = 0.55) {
      const m = spawn(cached('blobQuad', quad), looseMat('blob', new THREE.Color(0.42, 1, 1).getHex()), { cast: false, receive: false }) as KitMesh & { follow(o: THREE.Object3D | null, y?: number): void };
      m.renderOrder = 0;
      m.scale.setScalar(r);
      m.follow = (o, y = 0) => { const at = blobs.findIndex((b) => b.m === m); if (at >= 0) blobs.splice(at, 1); if (o) blobs.push({ m, o, y, r }); };
      return m;
    },

    halo(r, color, o = {}) {
      const m = spawn(cached('blobQuad', quad), looseMat('halo', color), { ...o, cast: false, receive: false });
      m.renderOrder = 0;
      m.scale.setScalar(r);
      return m;
    },

    prop(name, o = {}) {
      if (name === 'crowd') return kit.crowd({ width: 6, rows: 2, x: o.x, y: o.y, z: o.z, ry: o.ry, scale: o.scale, parent: o.parent, colors: o.color ? [o.color] : undefined });
      const def = PROPS[name];
      const m = spawn(geo.prop(name, o.color), mats.get('#ffffff', PROP_SURFACE), { x: o.x, y: o.y, z: o.z, ry: o.ry, parent: o.parent, outline: o.outline ?? def.ink ?? true });
      m.scale.setScalar(o.scale ?? 1);
      for (const h of def.halo ?? []) kit.halo(h.r, h.color ?? o.color ?? def.color, { x: h.at[0], y: h.at[1], z: h.at[2], parent: m });
      return m;
    },

    crowd(o = {}) {
      const c = new CrowdPart(o, shared);
      c.setQuality(q);
      crowds.push(c);
      const g = c.root;
      g.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0); g.rotation.y = o.ry ?? 0; g.scale.setScalar(o.scale ?? 1);
      if (o.stand !== false && !o.arc) {
        const w = (o.width ?? 10) + 0.5, rise = o.rise ?? 0.55, depth = o.depth ?? 0.95, rows = o.rows ?? 3, steps = new THREE.Group();
        // The first row stands on the floor itself.
        for (let r = 1; r < rows; r++) kit.box(w, rise, depth, o.stand ?? '#3a3560', { y: r * rise - rise / 2, z: -r * depth, parent: steps, round: 0.05 });
        g.add(steps); kit.bake(steps);
      }
      (o.parent ?? scene).add(g);
      return g;
    },
    cheer(power, sec) { for (const c of crowds) c.root.cheer(power, sec); },

    beam(o = {}) { beams ??= new Beams(scene); return beams.make(o); },
    dim: (level, sec = 0.5, tint) => sky.dim(level, sec, tint),
    shadowAt: (x, z) => sky.center(x, z),
    bake: (root) => { batch.bake(root, (g) => owned.add(g)); return root; },

    setQuality(next) {
      q = next;
      fx.setQuality(q);
      for (const l of liquids) l.setDetail(detail());
      for (const c of crowds) c.setQuality(q);
      for (const p of pools) for (const c of p.children) if (c.userData.hull) c.visible = q !== 'low';
    },

    catchUp: (sec) => cam.catchUp(sec),

    update(dt) {
      shared.uTime.value += dt;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i]!;
        b.o.getWorldPosition(tmpV);
        // Higher up, the shadow gets smaller, which reads as height.
        b.m.position.set(tmpV.x, b.y, tmpV.z);
        b.m.scale.setScalar(b.o.visible && tmpV.y > b.y - 0.6 ? b.r * Math.max(0.35, 1 - Math.max(0, tmpV.y - b.y) * 0.16) : 0.0001);
      }
      sky.update(dt, q);
      cam.update(dt);
      for (const l of liquids) l.update();
      for (const c of crowds) c.update(dt);
      fx.update(dt);
      // World matrices are needed for batching anyway, so three does not have to compute them a second time.
      scene.matrixWorldAutoUpdate = false;
      scene.updateMatrixWorld();
      sky.cull(camera);
      batch.sync(q);
      // Build every shader now, also those of effects nobody has seen yet, so the first explosion does not stutter.
      if (!warm) { warm = true; env.renderer.compile(scene, camera); }
    },

    dispose() {
      batch.dispose(); fx.dispose(); sky.dispose(); signs.dispose(); beams?.dispose();
      for (const l of liquids) l.dispose();
      for (const c of crowds) c.dispose();
      for (const p of pools) { p.removeFromParent(); p.dispose(); }
      for (const g of [...geos.values(), ...owned]) g.dispose();
      for (const m of loose.values()) m.dispose();
      mats.dispose();
      geos.clear(); owned.clear(); blobs.length = liquids.length = crowds.length = pools.length = 0;
      scene.matrixWorldAutoUpdate = true;
    },
  };

  const detail = () => (q === 'high' ? 44 : q === 'medium' ? 26 : 14);
  return kit;
}

const PROP_SURFACE: MatOpts = { kind: 'prop' as MatKind };

const quad = () => prepare(new THREE.PlaneGeometry(2, 2));

/** rotateX() turns positions and normals but does not know about the hull direction. */
function turnOut(g: THREE.BufferGeometry) {
  const o = g.getAttribute('aOut');
  if (o === g.getAttribute('normal')) return;
  for (let i = 0; i < o.count; i++) o.setXYZ(i, o.getX(i), -o.getZ(i), o.getY(i));
}
