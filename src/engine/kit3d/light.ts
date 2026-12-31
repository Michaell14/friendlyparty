/** Fake light that costs next to nothing: glow sprites, contact shadows and sweeping stage beams. No real lights, so shaders never recompile. */
import * as THREE from 'three';
import type { Beam, BeamOpts } from '../kit3d';
import type { SharedUniforms } from './materials';

const INST = /* glsl */ `
  mat4 mw = modelMatrix;
  #ifdef USE_INSTANCING
    mw = modelMatrix * instanceMatrix;
  #endif
`;
const TINT = /* glsl */ `
  #ifdef USE_INSTANCING_COLOR
    vC = instanceColor;
  #else
    vC = vec3(1.0);
  #endif
`;

// Light is added to the finished picture, so tints are converted to display values here rather than in the fragment shader.
/** Additive glow that always faces the camera. The red, green and blue of the mesh colour are its light. */
export const haloMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vP; varying vec3 vC; void main() { ${INST} ${TINT} vC = pow(vC, vec3(0.4545)); vP = position.xy; float s = length(mw[0].xyz); vec4 mv = viewMatrix * mw * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * s; mv.xyz *= 1.0 - min(0.5, s * 0.9 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec2 vP; varying vec3 vC; void main() { float l = length(vP), a = max(0.0, 1.0 - l); a = a * a * (0.55 + 0.45 * a); if (a < 0.003) discard; gl_FragColor = vec4(vC * a * 0.8, 1.0); }`,
});

/** Soft contact shadow. The red channel of the mesh colour is its strength. */
export const blobMaterial = (shared: SharedUniforms) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uInk: shared.uInk },
  vertexShader: `varying vec2 vP; varying vec3 vC; void main() { ${INST} ${TINT} vP = position.xy; gl_Position = projectionMatrix * viewMatrix * mw * vec4(position.x, 0.02, position.y, 1.0); }`,
  fragmentShader: `uniform vec3 uInk; varying vec2 vP; varying vec3 vC; void main() { float a = 1.0 - smoothstep(0.25, 1.0, length(vP)); if (a < 0.004) discard; gl_FragColor = vec4(uInk, a * a * (3.0 - 2.0 * a) * vC.r);
  #include <colorspace_fragment>
  }`,
});

const MAX = 24;

/** All stage beams of a scene: one draw call for the cones, one for the pools of light on the floor. */
export class Beams {
  private cones: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;
  private from = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private to = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private n = 0;

  constructor(scene: THREE.Scene) {
    const seg = 20, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a), 1); }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const cone = new THREE.BufferGeometry();
    cone.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); cone.setIndex(idx);
    const pool = new THREE.PlaneGeometry(2, 2);
    for (const g of [cone, pool]) { g.setAttribute('iFrom', this.from); g.setAttribute('iTo', this.to); g.setAttribute('iTint', this.tint); }
    const make = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) => {
      const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader, fragmentShader, ...extra }), MAX);
      m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = 12; m.raycast = () => {};
      scene.add(m);
      return m;
    };
    // iFrom.w: radius at the lamp, iTo.w: radius at the floor.
    this.cones = make(cone, /* glsl */ `
      attribute vec4 iFrom, iTo; attribute vec3 iTint; varying vec3 vC, vN2, vV; varying float vT;
      void main() {
        vec3 ax = normalize(iTo.xyz - iFrom.xyz), s = normalize(cross(ax, abs(ax.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), u = cross(s, ax);
        vec3 n = s * position.x + u * position.y, p = mix(iFrom.xyz, iTo.xyz, position.z) + n * mix(iFrom.w, iTo.w, position.z);
        vec4 mv = viewMatrix * vec4(p, 1.0); vC = pow(iTint, vec3(0.4545)); vT = position.z; vN2 = mat3(viewMatrix) * n; vV = -mv.xyz; gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      varying vec3 vC, vN2, vV; varying float vT;
      void main() { float f = abs(dot(normalize(vN2), normalize(vV))); float a = pow(f, 1.8) * pow(1.0 - vT, 1.3) * 0.42; gl_FragColor = vec4(vC * a, 1.0); }`);
    this.pools = make(pool, /* glsl */ `
      attribute vec4 iFrom, iTo; attribute vec3 iTint; varying vec3 vC; varying vec2 vP; varying float vHard;
      void main() {
        // A tilted beam leaves an ellipse stretched away from the lamp.
        vec3 ax = normalize(iTo.xyz - iFrom.xyz); vec2 d = length(ax.xz) > 0.001 ? normalize(ax.xz) : vec2(1.0, 0.0); float st = min(3.0, 1.0 / max(0.25, abs(ax.y)));
        vec2 q = d * position.x * st + vec2(-d.y, d.x) * position.y; vP = position.xy;
        // Faint light has no edge: the pool only gets its rim, and its full brightness, with real power behind it.
        float p = max(iTint.r, max(iTint.g, iTint.b)); vHard = smoothstep(0.3, 0.9, p); vC = pow(iTint, vec3(0.4545)) * smoothstep(-0.05, 0.5, p);
        gl_Position = projectionMatrix * viewMatrix * vec4(iTo.x + q.x * iTo.w, iTo.y + 0.035, iTo.z + q.y * iTo.w, 1.0);
      }`, /* glsl */ `
      varying vec3 vC; varying vec2 vP; varying float vHard;
      void main() { float l = length(vP), w = fwidth(l), a = (1.0 - smoothstep(mix(0.15, 1.0 - w * 1.5, vHard), 1.0, l)) * 0.2 + (1.0 - smoothstep(0.2, 0.95, l)) * 0.16; if (a < 0.003) discard; gl_FragColor = vec4(vC * a, 1.0); }`, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }

  make(o: BeamOpts): Beam {
    const i = this.n < MAX ? this.n++ : -1, c = new THREE.Color(o.color ?? '#fff1c0');
    if (i < 0) return { aim() {}, power() {}, color() {}, move() {} };
    let p = o.power ?? 1;
    const paint = () => { this.tint.setXYZ(i, c.r * p, c.g * p, c.b * p); this.tint.needsUpdate = true; };
    this.from.setXYZW(i, ...(o.from ?? [0, 9, 0]), o.width ?? 0.16);
    this.to.setXYZW(i, ...(o.to ?? [0, 0, 0]), o.r ?? 1.4);
    this.from.needsUpdate = this.to.needsUpdate = true;
    this.cones.count = this.pools.count = this.n; this.cones.visible = this.pools.visible = true;
    paint();
    return {
      aim: (x, y, z, r) => { this.to.setXYZW(i, x, y, z, r ?? this.to.getW(i)); this.to.needsUpdate = true; },
      move: (x, y, z) => { this.from.setXYZW(i, x, y, z, this.from.getW(i)); this.from.needsUpdate = true; },
      power: (v) => { if (v !== p) { p = v; paint(); } },
      color: (v) => { c.set(v); paint(); },
    };
  }

  dispose() { for (const m of [this.cones, this.pools]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
