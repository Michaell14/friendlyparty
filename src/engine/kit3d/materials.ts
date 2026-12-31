/**
 * One toon shader for the whole set: a crisp three-step ramp, cast shadows that share the ramp's shadow tone, a rim light from
 * behind, glossy highlights, soft darkening toward the ground, and stylised surface detail for grass, wood, stone and friends.
 * It is patched into MeshToonMaterial so lights, shadows, fog, instancing and vertex colours keep working as usual.
 */
import * as THREE from 'three';
import type { MatKind, MatOpts } from '../kit3d';
import { detailTexture, patternCanvas, patternSize, tone } from './textures';

export interface SharedUniforms {
  uTime: { value: number };
  uRimColor: { value: THREE.Color };
  uAoTint: { value: THREE.Color };
  uGround: { value: number };
  uInk: { value: THREE.Color };
  /** Reflection tones for metal. */
  uRefHi: { value: THREE.Color };
  uRefLo: { value: THREE.Color };
  uDetail: { value: THREE.Texture };
  /** Direct and ambient light as colour multipliers, for effects that are not lit by three. */
  uKeyC: { value: THREE.Color };
  uHemiC: { value: THREE.Color };
  uSun: { value: THREE.Vector3 };
}

export const createShared = (): SharedUniforms => ({
  uTime: { value: 0 }, uRimColor: { value: new THREE.Color('#fff') }, uAoTint: { value: new THREE.Color('#aab') }, uGround: { value: 0 },
  uInk: { value: new THREE.Color('#17122b') }, uRefHi: { value: new THREE.Color('#fff') }, uRefLo: { value: new THREE.Color('#889') }, uDetail: { value: detailTexture() },
  uKeyC: { value: new THREE.Color('#fff') }, uHemiC: { value: new THREE.Color('#888') }, uSun: { value: new THREE.Vector3(-0.5, 0.8, 0.5) },
});

/** Wind for foliage and flags. Shared by the surface and the ink hull so they move together. */
export const SWAY = /* glsl */ `
vec3 kitSway(vec3 p, vec4 fx, vec3 origin, float t) {
  if (fx.z <= 0.0) return p;
  float ph = origin.x * 0.7 + origin.z * 0.9;
  if (fx.w > 0.5) {
    float s = sin(t * 1.6 + ph) + 0.5 * sin(t * 2.7 + ph * 1.7 + p.y * 1.3);
    p.x += s * fx.z * 0.11; p.z += cos(t * 1.25 + ph + p.x) * fx.z * 0.07;
  } else {
    float k = min(1.0, abs(p.x) * 1.4);
    p.z += sin(abs(p.x) * 4.4 - t * 5.2 + ph) * fx.z * 0.16 * k;
    p.y += sin(abs(p.x) * 2.6 - t * 4.1 + ph) * fx.z * 0.05 * k;
  }
  return p;
}
`;

const VERT_PARS = /* glsl */ `
attribute vec4 aFx;
uniform float uTime;
varying vec4 vFx;
varying vec3 vLoc;
varying vec3 vLocN;
varying float vWorldY;
${SWAY}
`;

const VERT_BEGIN = /* glsl */ `
#include <begin_vertex>
vLoc = position; vLocN = normal;
#ifdef USE_COLOR
  vFx = aFx;
  #ifdef USE_INSTANCING
    transformed = kitSway(transformed, aFx, instanceMatrix[3].xyz, uTime);
  #else
    transformed = kitSway(transformed, aFx, modelMatrix[3].xyz, uTime);
  #endif
#else
  vFx = vec4(0.0, 0.0, 0.0, 1.0);
#endif
`;

const VERT_PROJECT = /* glsl */ `
#include <project_vertex>
{
  vec4 kw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    kw = instanceMatrix * kw;
  #endif
  vWorldY = (modelMatrix * kw).y;
}
`;

const FRAG_PARS = /* glsl */ `
uniform vec4 uA; // terminator softness, middle tone, terminator position, bump strength
uniform vec4 uB; // highlight strength, highlight threshold, rim, unlit
uniform vec4 uM; // metal, fresnel opacity, ground shade, flat shading
uniform vec3 uRimColor, uAoTint, uRefHi, uRefLo;
uniform float uGround, uTime;
varying vec4 vFx;
varying vec3 vLoc;
varying vec3 vLocN;
varying float vWorldY;
float kitBump = 0.0;
float kitGlow = 0.0;
#ifdef KIT_DETAIL
uniform sampler2D uDetail;
uniform vec4 uD; // mode, scale, amount
vec4 kitTri(vec2 k) {
  vec3 w = pow(abs(vLocN), vec3(6.0)); w = max(w / (w.x + w.y + w.z + 1e-4) - 0.02, 0.0); w /= w.x + w.y + w.z + 1e-4;
  // Floors and walls face one axis and fill most of the picture: they get away with a third of the lookups.
  vec3 dx = dFdx(vLoc), dy = dFdy(vLoc); vec4 c = vec4(0.0);
  if (w.x > 0.0) c += textureGrad(uDetail, vLoc.zy * k, dx.zy * k, dy.zy * k) * w.x;
  if (w.y > 0.0) c += textureGrad(uDetail, vLoc.xz * k, dx.xz * k, dy.xz * k) * w.y;
  if (w.z > 0.0) c += textureGrad(uDetail, vLoc.xy * k, dx.xy * k, dy.xy * k) * w.z;
  return c;
}
vec3 kitLift(vec3 c, float k) { return k > 0.0 ? mix(c, vec3(1.0, 0.96, 0.82), k) : c * (1.0 + k * vec3(1.0, 0.92, 0.7)); }
vec3 kitSurface(vec3 c) {
  float s = uD.y, amt = uD.z;
  if (uD.x < 1.5) { // clay: thumb dents and faint finger ridges
    vec4 t = kitTri(vec2(s)); float patchy = kitTri(vec2(s * 0.37)).r;
    float ridges = sin(t.r * 88.0) * smoothstep(0.52, 0.66, patchy);
    // Dents belong on round shapes. A flat face has one tone all over, so there they would only be dirty blotches along the shadow line.
    float bend = length(fwidth(vLocN)) / max(1e-5, length(fwidth(vLoc))), curved = smoothstep(0.03, 0.3, bend);
    kitBump = ((t.r - 0.5) * 0.55 + (t.g - 0.5) * 0.16 + ridges * 0.09) * curved;
    return kitLift(c, ((t.r - 0.5) * mix(0.03, 0.10, curved) + (patchy - 0.5) * 0.05 * (1.0 - curved) + ridges * mix(0.012, 0.022, curved)) * amt);
  } else if (uD.x < 2.5) { // cardboard: fibres, flecks, a hint of the corrugation underneath
    float f = kitTri(vec2(s * 0.3, s * 4.0)).g; vec4 t = kitTri(vec2(s * 1.6));
    float ribs = sin((vLoc.x + vLoc.z) * 34.0), soft = clamp(1.0 - fwidth(vLoc.x + vLoc.z) * 14.0, 0.0, 1.0);
    kitBump = (f - 0.5) * 0.1;
    return kitLift(c, ((f - 0.5) * 0.22 - smoothstep(0.72, 0.8, t.g) * 0.14 + (t.r - 0.5) * 0.08 + ribs * 0.025 * soft) * amt);
  } else if (uD.x < 3.5) { // plush
    vec4 t = kitTri(vec2(s)); float big = kitTri(vec2(s * 0.25)).r;
    kitBump = (t.g - 0.5) * 0.7 + (big - 0.5) * 0.3;
    return kitLift(c, ((t.g - 0.5) * 0.24 + (big - 0.5) * 0.08) * amt);
  } else if (uD.x < 4.5) { // grass: mown patches and brush-stroke tufts
    float big = kitTri(vec2(s * 0.11)).r, mid = kitTri(vec2(s * 0.31)).r; vec4 t = kitTri(vec2(s));
    float zone = smoothstep(0.46, 0.5, big) + smoothstep(0.62, 0.66, big);
    c = kitLift(c, (zone * 0.085 - 0.07) * amt);
    float tuft = smoothstep(0.28, 0.5, t.b) * smoothstep(0.42, 0.56, mid);
    return mix(c, min(vec3(1.0), c * vec3(1.42, 1.3, 1.25) + 0.012), tuft * 0.75 * amt);
  } else if (uD.x < 5.5) { // ice: pale cracks and frosted sheets
    vec4 t = kitTri(vec2(s)); float big = kitTri(vec2(s * 0.4)).r;
    float crack = (1.0 - smoothstep(0.015, 0.05, t.a)) * smoothstep(0.4, 0.55, big);
    c = kitLift(c, (smoothstep(0.48, 0.52, t.r) * 0.16 - 0.04) * amt);
    return mix(c, vec3(1.0), crack * 0.75 * amt);
  } else if (uD.x < 6.5) { // wood
    float r = kitTri(vec2(s * 1.5, s * 0.12)).r, f = fract(r * 9.0);
    float line = smoothstep(0.0, 0.16, f) * (1.0 - smoothstep(0.3, 0.46, f)), fib = kitTri(vec2(s * 3.0, s * 0.22)).g;
    kitBump = -line * 0.06;
    return kitLift(c, (-line * 0.2 + (fib - 0.5) * 0.14 + 0.02) * amt);
  } else if (uD.x < 7.5) { // stone: flat mottling, a few cracks
    vec4 t = kitTri(vec2(s)); float big = kitTri(vec2(s * 0.45)).r;
    float v = t.r * 0.55 + big * 0.45, m = smoothstep(0.45, 0.485, v) + smoothstep(0.555, 0.59, v);
    float crack = (1.0 - smoothstep(0.02, 0.06, t.a)) * smoothstep(0.58, 0.64, big);
    kitBump = (m - 1.0) * 0.08 - crack * 0.4;
    return kitLift(c, ((m - 1.0) * 0.085 - crack * 0.3 + smoothstep(0.76, 0.82, t.g) * 0.07) * amt);
  } else if (uD.x < 8.5) { // cloth: weave that fades out before it can shimmer
    vec3 q = vLoc * s * 42.0; float fade = clamp(1.0 - length(fwidth(q)) * 0.45, 0.0, 1.0);
    float weave = sin(q.x + q.z) * sin(q.y + q.z * step(0.6, abs(vLocN.y))), big = kitTri(vec2(s * 0.3)).r;
    kitBump = weave * 0.12 * fade + (big - 0.5) * 0.22;
    return kitLift(c, (weave * 0.07 * fade + (big - 0.5) * 0.1) * amt);
  } else if (uD.x < 9.5) { // lava: cooling crust over moving glow
    float w = kitTri(vec2(s * 0.5) ).r; vec4 t = kitTri(vec2(s)); float beat = 0.5 + 0.5 * sin(uTime * 1.3 + w * 14.0);
    float hot = 1.0 - smoothstep(0.1, 0.2 + 0.14 * beat, t.a), core = 1.0 - smoothstep(0.03, 0.09 + 0.05 * beat, t.a);
    kitGlow = hot; vec3 crust = c * mix(0.16, 0.26, step(0.5, t.r));
    return mix(crust, mix(c, vec3(1.0, 0.85, 0.35), core), hot);
  }
  // solid water: slow light bands
  float a = kitTri(vec2(s)).r, bnd = kitTri(vec2(s * 0.6) ).r;
  float l = smoothstep(0.47, 0.5, fract(a * 2.0 + bnd + uTime * 0.12)) * (1.0 - smoothstep(0.58, 0.61, fract(a * 2.0 + bnd + uTime * 0.12)));
  return kitLift(c, l * 0.45 * amt);
}
#endif
`;

const RAMP = /* glsl */ `
vec3 getGradientIrradiance(vec3 normal, vec3 lightDirection) {
  float d = mix(dot(normal, lightDirection) + kitBump, 1.0, uM.w);
  float s = max(uA.x, fwidth(d) * 0.75);
  float a = smoothstep(uA.z - s, uA.z + s, d);
  float b = smoothstep(0.5 - s * 1.5, 0.5 + s * 1.5, d);
  return vec3(a * mix(uA.y, 1.0, b));
}
`;

const LIGHT = /* glsl */ `
varying vec3 vViewPosition;
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight) {
  vec3 light = directLight.color * RECIPROCAL_PI;
  reflectedLight.directDiffuse += getGradientIrradiance(geometryNormal, directLight.direction) * light * material.diffuseColor;
  float gloss = max(uB.x, vFx.y);
  if (gloss > 0.0) {
    float sp = dot(geometryNormal, normalize(directLight.direction + geometryViewDir)) + kitBump * 0.05;
    float edge = max(0.004, fwidth(sp));
    reflectedLight.directSpecular += light * gloss * smoothstep(uB.y - edge, uB.y + edge, sp);
  }
}
void RE_IndirectDiffuse_Toon(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;

const OUTGOING = /* glsl */ `
vec3 kitUp = viewMatrix[1].xyz;
float upness = dot(normal, kitUp), ndv = saturate(dot(normal, geometryViewDir)), fres = 1.0 - ndv;
vec3 body = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
float metal = max(uM.x, smoothstep(0.6, 1.0, vFx.y));
if (metal > 0.0) {
  // Painted chrome: bright sky, a dark band at the horizon, bounce from below.
  float ry = dot(reflect(-geometryViewDir, normalize(normal + kitUp * kitBump * 0.4)), kitUp);
  float hi = smoothstep(0.02, 0.1, ry), top = smoothstep(0.66, 0.74, ry), low = 1.0 - smoothstep(-0.62, -0.2, ry);
  vec3 refl = mix(mix(uRefLo * 0.42, uRefLo * 0.95, low), uRefHi, hi) + top * 0.3;
  // Dark parts of a reflection are deeper in colour, not greyer: gold goes to orange, chrome to steel blue.
  float bright = saturate(luminance(refl)), seen = 0.62 + 0.38 * saturate(luminance(body) / max(0.02, luminance(diffuseColor.rgb)));
  body = mix(body, mix(diffuseColor.rgb * mix(diffuseColor.rgb, vec3(1.0), 0.3), diffuseColor.rgb * 1.06, bright) * mix(vec3(1.0), refl, 0.4) * (0.55 + 0.5 * bright) * seen * 1.1, metal * 0.9);
}
// Objects sink a little into shade where they meet the ground.
body *= mix(uAoTint, vec3(1.0), mix(1.0, smoothstep(-0.05, 1.25, vWorldY - uGround), uM.z * (1.0 - smoothstep(0.5, 0.95, abs(upness)))));
// Rim: a narrow band on edges that turn away from the camera and toward the back light.
// Flat faces seen edge-on would light up as a whole, so the band is held back where the surface does not curve.
float curve = smoothstep(0.0, 0.3, length(fwidth(normal)) / max(1e-5, length(fwidth(vViewPosition))));
float rimSide = mix(0.3, 1.0, curve) * smoothstep(-0.05, 0.6, dot(normal, normalize(kitUp * 0.75 + vec3(0.45, 0.0, -0.42))));
body += smoothstep(0.56, 0.74, fres) * rimSide * uB.z * uRimColor * mix(diffuseColor.rgb, vec3(1.0), 0.3);
body += reflectedLight.directSpecular;
float unlit = max(max(uB.w, vFx.x), kitGlow);
body = mix(body, diffuseColor.rgb + pow(ndv, 3.0) * 0.22 * uB.w, unlit);
vec3 outgoingLight = body + totalEmissiveRadiance;
diffuseColor.a = mix(diffuseColor.a, 1.0, uM.y * (smoothstep(0.45, 0.95, fres) * 0.75 + saturate(luminance(reflectedLight.directSpecular))));
`;

interface KindDef { a: [number, number, number, number]; b: [number, number, number, number]; m?: [number, number, number, number]; d?: [number, number, number, number]; opacity?: number }

const KINDS: Record<MatKind | 'prop', KindDef> = {
  // Fused props: matte by default, gloss and glow come from the vertices.
  prop: { a: [0.03, 0.82, 0.02, 0], b: [0, 0.968, 0.5, 0] },
  toon: { a: [0.025, 0.8, 0.02, 0], b: [0.16, 0.972, 0.55, 0] },
  flat: { a: [0.02, 1, 0, 0], b: [0, 1, 0, 0], m: [0, 0, 0, 1] },
  clay: { a: [0.16, 0.84, 0.02, 1], b: [0.07, 0.93, 0.3, 0], d: [1, 0.55, 1, 0] },
  glow: { a: [0.02, 1, 0, 0], b: [0, 1, 0, 1], m: [0, 0, 0, 1] },
  glass: { a: [0.05, 0.9, 0, 0], b: [0.95, 0.984, 0.9, 0], m: [0, 1, 0, 0], opacity: 0.26 },
  metal: { a: [0.03, 0.8, 0.02, 0], b: [0.8, 0.975, 0.5, 0], m: [1, 0, 0.7, 0] },
  cardboard: { a: [0.03, 0.88, 0.02, 1], b: [0, 1, 0.22, 0], d: [2, 0.5, 1, 0] },
  soft: { a: [0.24, 0.86, 0.02, 1], b: [0, 1, 0.75, 0], d: [3, 1.3, 1, 0] },
  water: { a: [0.03, 0.9, 0, 0], b: [0.7, 0.98, 0.8, 0], m: [0, 0.6, 0, 0], d: [10, 0.22, 1, 0], opacity: 0.8 },
  grass: { a: [0.03, 0.84, 0.02, 1], b: [0, 1, 0.35, 0], d: [4, 0.42, 1, 0] },
  ice: { a: [0.05, 0.9, 0.02, 0], b: [0.75, 0.97, 0.85, 0], d: [5, 0.22, 1, 0] },
  lava: { a: [0.03, 0.8, 0.02, 0], b: [0, 1, 0.3, 0], d: [9, 0.2, 1, 0] },
  wood: { a: [0.03, 0.82, 0.02, 1], b: [0, 1, 0.35, 0], d: [6, 0.5, 1, 0] },
  stone: { a: [0.04, 0.8, 0.02, 1], b: [0, 1, 0.4, 0], d: [7, 0.32, 1, 0] },
  cloth: { a: [0.14, 0.84, 0.02, 1], b: [0, 1, 0.45, 0], d: [8, 1, 1, 0] },
};

export interface KitRec {
  /** Everything except the colour: meshes that agree on this can share one draw call. */
  family: string;
  /** Needs sorting or blending, so it is drawn on its own. */
  solo: boolean;
  /** Blended, but the order does not matter: batch it anyway. */
  loose?: boolean;
}

export class Materials {
  private cache = new Map<string, THREE.Material>();
  private batch = new Map<string, THREE.Material>();
  private recipes = new Map<string, { kind: MatKind; o: MatOpts; map: THREE.Texture | null }>();
  private inks = new Map<number, THREE.ShaderMaterial>();
  private textures = new Map<string, THREE.Texture>();

  constructor(readonly shared: SharedUniforms) {}

  /** `tile` is the size of one pattern tile in UV units; kit shapes have UVs in world units, foreign meshes usually 0..1. */
  get(color: string, o: MatOpts = {}, tile?: [number, number]): THREE.Material {
    const kind = o.kind ?? 'toon';
    let map: THREE.Texture | null = null, patKey = '';
    if (o.pattern) {
      const rep: [number, number] = tile ? [1 / tile[0], 1 / tile[1]] : o.repeat ?? [1, 1];
      const second = o.pattern2 ?? tone(color, -0.16);
      patKey = `${o.pattern}|${color}|${second}|${rep[0].toFixed(3)}|${rep[1].toFixed(3)}`;
      map = this.pattern(o.pattern, color, second, rep, patKey);
    }
    const family = [kind, o.opacity ?? '', o.emissive ?? '', o.emissiveIntensity ?? '', o.doubleSide ? 2 : 1, patKey].join('~');
    const tint = map ? '#ffffff' : color, key = `${family}#${tint}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = this.build(kind, o, map);
    m.color.set(tint);
    m.userData.kit = { family, solo: m.transparent } satisfies KitRec;
    this.cache.set(key, m);
    if (!this.batch.has(family)) {
      // Built up front but compiled only if something is actually drawn with it.
      const b = this.build(kind, o, map);
      b.vertexColors = true;
      this.batch.set(family, b);
      this.recipes.set(family, { kind, o, map });
    }
    return m;
  }

  /** Adds a hand-written material that can take part in batching. */
  register(family: string, m: THREE.Material): THREE.Material {
    m.userData.kit = { family, solo: false, loose: true } satisfies KitRec;
    this.batch.set(family, m);
    return m;
  }

  /** Untinted member of a family, for geometry whose colours are baked in. */
  white(family: string): THREE.Material {
    const key = `${family}#white`;
    let m = this.cache.get(key);
    if (!m) {
      const f = this.recipes.get(family)!;
      m = this.build(f.kind, f.o, f.map);
      m.userData.kit = { family, solo: m.transparent } satisfies KitRec;
      this.cache.set(key, m);
    }
    return m;
  }

  /** Vertex-coloured, instance-tinted twin of a family; what is really drawn. */
  twin(family: string): THREE.Material { return this.batch.get(family)!; }

  private build(kind: MatKind, o: MatOpts, map: THREE.Texture | null): THREE.MeshToonMaterial {
    const def = KINDS[kind], sh = this.shared;
    const opacity = o.opacity ?? def.opacity ?? 1;
    const m = new THREE.MeshToonMaterial({ map, opacity, transparent: opacity < 1, depthWrite: opacity >= 1, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
    if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 0.6; }
    const uA = { value: new THREE.Vector4(...def.a) }, uB = { value: new THREE.Vector4(...def.b) }, uM = { value: new THREE.Vector4(...(def.m ?? [0, 0, 1, 0])) }, uD = { value: new THREE.Vector4(...(def.d ?? [0, 0, 0, 0])) };
    if (def.d) m.defines = { ...m.defines, KIT_DETAIL: '' };
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, { uA, uB, uM, uD, uTime: sh.uTime, uRimColor: sh.uRimColor, uAoTint: sh.uAoTint, uGround: sh.uGround, uRefHi: sh.uRefHi, uRefLo: sh.uRefLo, uDetail: sh.uDetail });
      p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', VERT_BEGIN).replace('#include <project_vertex>', VERT_PROJECT);
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <gradientmap_pars_fragment>', RAMP)
        .replace('#include <lights_toon_pars_fragment>', LIGHT)
        .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef KIT_DETAIL\ndiffuseColor.rgb = kitSurface(diffuseColor.rgb);\n#endif')
        .replace(/vec3 outgoingLight = [^;]+;/, OUTGOING);
    };
    m.customProgramCacheKey = () => 'kit3d';
    return m;
  }

  private pattern(name: NonNullable<MatOpts['pattern']>, a: string, b: string, rep: [number, number], key: string): THREE.Texture {
    const hit = this.textures.get(key);
    if (hit) return hit;
    // Same picture at another tiling: share the upload.
    const img = `${name}|${a}|${b}`, base = this.textures.get(img);
    const t = base ? base.clone() : new THREE.CanvasTexture(patternCanvas(name, a, b));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.repeat.set(rep[0], rep[1]);
    if (!base) this.textures.set(img, t);
    this.textures.set(key, t);
    return t;
  }

  static tile(o: MatOpts, w: number, d: number): [number, number] | undefined {
    if (!o.pattern) return undefined;
    if (o.repeat) return [w / o.repeat[0], d / o.repeat[1]];
    const s = patternSize[o.pattern];
    // Whole tiles across the surface look deliberate; half tiles look like a bug.
    return [w / Math.max(1, Math.round(w / s)), d / Math.max(1, Math.round(d / s))];
  }

  /** Inverted hull, a little thicker with distance so the line keeps its weight on screen. */
  ink(thick: number): THREE.ShaderMaterial {
    const key = Math.round(thick * 1000);
    let m = this.inks.get(key);
    if (!m) {
      m = new THREE.ShaderMaterial({
        side: THREE.BackSide, fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.shared.uTime, uInk: this.shared.uInk, uThick: { value: thick } },
        vertexShader: /* glsl */ `
          attribute vec3 aOut; attribute vec4 aFx; uniform float uThick, uTime;
          #include <common>
          #include <fog_pars_vertex>
          ${SWAY}
          void main() {
            mat4 mw = modelMatrix;
            #ifdef USE_INSTANCING
              mw = modelMatrix * instanceMatrix;
            #endif
            vec4 w = mw * vec4(kitSway(position, aFx, mw[3].xyz, uTime), 1.0);
            vec3 n = mat3(mw) * (aOut / vec3(dot(mw[0].xyz, mw[0].xyz), dot(mw[1].xyz, mw[1].xyz), dot(mw[2].xyz, mw[2].xyz)));
            float l = length(n), far = -(viewMatrix * w).z;
            float t = uThick * clamp(pow(far * 0.085, 0.65), 0.5, 2.4);
            if (l > 1e-6) { n /= l; w.xyz += n * t; }
            vec4 mvPosition = viewMatrix * w;
            // Undersides are pulled toward the camera, along the view ray, so the floor does not swallow the line where something stands on it.
            // The step inward is limited by the angle, or thin parts would be pierced.
            float steep = max(0.25, dot(-n, normalize(cameraPosition - w.xyz)));
            mvPosition.xyz *= 1.0 - smoothstep(0.0, 0.35, -n.y) * t * 1.2 / steep / max(1.0, far);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uInk;
          #include <common>
          #include <fog_pars_fragment>
          void main() {
            gl_FragColor = vec4(uInk, 1.0);
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      });
      // UniformsUtils.clone copies the shared values; point back at the live ones.
      m.uniforms.uTime = this.shared.uTime; m.uniforms.uInk = this.shared.uInk;
      this.inks.set(key, m);
    }
    return m;
  }

  dispose() {
    for (const m of [...this.cache.values(), ...this.batch.values(), ...this.inks.values()]) m.dispose();
    for (const t of this.textures.values()) t.dispose();
    this.shared.uDetail.value.dispose();
    this.cache.clear(); this.batch.clear(); this.inks.clear(); this.textures.clear();
  }
}
