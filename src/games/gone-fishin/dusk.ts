/** What lies behind the lake: a valley of pine ridges and the sun going down over it. One curved wall, painted in its shader. */
import * as THREE from 'three';

const R = 60, LOW = -34, HIGH = 34;
const VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = vec2(uv.x, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
uniform float uTime, uSink, uNight, uSunX, uWide;
varying vec2 vP;
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract((p + p) * p); }
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
float cover(float d) { float w = fwidth(d) * 0.8 + 1e-4; return smoothstep(-w, w, d); }
// Hills cut with a knife, and on the nearer ones a comb of pines.
float hill(float x, float k) { return 2.6 * tri(x * 0.021 + k * 0.37) + 1.5 * tri(x * 0.057 + k * 0.61) + 0.5 * tri(x * 0.17 + k * 0.23); }
float pines(float x, float gap, float k) {
  float top = 0.0;
  // Two rows, half a tree apart; branches in three steps.
  for (float i = 0.0; i < 2.0; i++) { float q = x / gap + i * 0.5, id = h1(floor(q) + k * 31.0 + i * 17.0), u = abs(fract(q) - 0.5) * 2.4, s = u * 3.0; top = max(top, (0.45 + 0.55 * id) * gap * 1.5 * (1.0 - (floor(s) + 0.55 * fract(s) + 0.45 * step(0.5, fract(s)) * fract(s)) / 3.0)); }
  return top;
}
vec3 ramp(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return t < 0.22 ? mix(a, b, t / 0.22) : t < 0.55 ? mix(b, c, (t - 0.22) / 0.33) : mix(c, d, min(1.0, (t - 0.55) / 0.45)); }
void main() {
  float x = (vP.x - 0.5) * uWide, y = vP.y, t = clamp((y + 7.0) / 27.0, 0.0, 1.0);
  vec3 day = ramp(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.42, 0.29), vec3(0.50, 0.15, 0.32), vec3(0.085, 0.055, 0.30), t);
  vec3 eve = ramp(vec3(0.72, 0.21, 0.24), vec3(0.33, 0.10, 0.31), vec3(0.085, 0.055, 0.28), vec3(0.016, 0.018, 0.10), t);
  vec3 c = mix(day, eve, uNight);
  // The sun in flat poster steps; it touches the ridge as the big fish wake up.
  vec2 s = vec2(uSunX, mix(7.6, -7.5, uSink)); float sd = distance(vec2(x, y), s);
  float shine = 1.0 - uNight * 0.75;
  c = mix(c, vec3(1.0, 0.80, 0.42), 0.20 * shine * cover(11.5 - sd)); c = mix(c, vec3(1.0, 0.82, 0.45), 0.30 * shine * cover(7.2 - sd));
  c = mix(c, vec3(1.0, 0.93, 0.62), cover(4.0 - sd));
  // Long thin clouds, lit from below.
  for (float i = 0.0; i < 4.0; i++) {
    float cy = 3.4 + i * 3.1 + h1(i * 7.0) * 1.4, cx = x * 0.045 + i * 0.43 + uTime * 0.0012 * (1.0 + i), w = 0.62 * smoothstep(0.35, 0.95, tri(cx)) * (0.7 + 0.3 * tri(x * 0.31 + i));
    c = mix(c, mix(vec3(1.0, 0.60, 0.42), vec3(0.42, 0.14, 0.38), uNight), 0.62 * cover(w - abs(y - cy)) * step(0.05, w));
  }
  // First stars and a thin moon over the place where the sun went.
  if (uNight > 0.01) {
    vec2 g = vec2(x, y) / 1.9, id = floor(g), o = fract(g) - 0.5; float r = h2(id), q = length(o - (vec2(h2(id + 3.0), h2(id + 9.0)) - 0.5) * 0.7);
    c += vec3(1.0, 0.94, 0.80) * step(0.72, r) * (1.0 - smoothstep(0.03, 0.075, q)) * (0.7 + 0.3 * sin(uTime * (1.0 + r) + r * 60.0)) * uNight * smoothstep(2.0, 9.0, y);
    vec2 m = vec2(x, y) - vec2(uSunX + 1.0, 2.7); float moon = cover(2.1 - length(m)) * (1.0 - cover(2.1 - length(m - vec2(0.65, 1.05))));
    c = mix(c, vec3(1.0, 0.95, 0.82), moon * uNight);
  }
  // Three ridges, paler the further away; haze lies in the valleys between them.
  float y1 = -6.4 + hill(x, 1.0), y2 = -9.6 + hill(x, 2.0) * 1.1 + pines(x, 1.25, 1.0), y3 = -14.6 + hill(x, 3.0) * 1.5 + pines(x, 2.1, 2.0);
  vec3 far = mix(vec3(0.88, 0.32, 0.25), vec3(0.24, 0.085, 0.27), uNight), mid = mix(vec3(0.50, 0.14, 0.25), vec3(0.11, 0.055, 0.22), uNight), near = mix(vec3(0.20, 0.075, 0.24), vec3(0.045, 0.035, 0.15), uNight);
  c = mix(c, mix(c, far, 0.55 + 0.45 * smoothstep(-5.0, 0.0, y - y1)), cover(y1 - y));
  c = mix(c, mix(far, mid, smoothstep(-6.0, -0.5, y - y2)), cover(y2 - y));
  c = mix(c, mix(mid, near, smoothstep(-9.0, -1.0, y - y3)), cover(y3 - y));
  float edge = smoothstep(0.0, 0.12, vP.x) * smoothstep(1.0, 0.88, vP.x) * smoothstep(${HIGH.toFixed(1)}, ${(HIGH - 12).toFixed(1)}, y);
  gl_FragColor = vec4(c, edge);
  #include <colorspace_fragment>
}`;

/** `slope`: how far to the left or right the sun stands, per unit away from the camera at `from`. */
export function dusk(slope: number, from: number) {
  const sweep = Math.PI * 1.15, geo = new THREE.CylinderGeometry(R, R, HIGH - LOW, 48, 1, true, Math.PI - sweep / 2, sweep);
  geo.translate(0, (HIGH + LOW) / 2, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, depthWrite: false,
    // Seen from the inside the wall runs from right to left.
    uniforms: { uTime: { value: 0 }, uSink: { value: 0 }, uNight: { value: 0 }, uSunX: { value: -slope * (R + from) }, uWide: { value: R * sweep } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -5; mesh.frustumCulled = false;
  return { mesh, set(time: number, sink: number, night: number) { const u = mat.uniforms; u.uTime!.value = time; u.uSink!.value = sink; u.uNight!.value = night; }, dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); } };
}
