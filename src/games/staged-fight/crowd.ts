/** The audience: paper heads on sticks, painted once and drawn as a handful of instanced cards. */
import * as THREE from 'three';
import { TAU } from '@/shared/math';

type G = CanvasRenderingContext2D;
/** Every sheet of paper has its own shade. */
const HUES = ['#ffffff', '#ffe3d2', '#ffd6e2', '#e2dcff', '#d8efff', '#fff0bf', '#dff5df'];
const INK = '#2c1428', CARD = '#fff3df', CW = 256, CH = 300;
const TONES = ['#e8a184', '#c9776f', '#f0c08a', '#a9688a', '#d98f9f', '#8f6fa3', '#efb0a0', '#b9826a'];

/** One cut-out: `body` is the silhouette, drawn fat in card colour first so that a white paper edge stays around it. */
function cutout(body: (g: G) => void, fill: string, detail: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d')!;
  g.lineJoin = g.lineCap = 'round';
  g.beginPath(); body(g); g.strokeStyle = INK; g.lineWidth = 40; g.stroke(); g.strokeStyle = CARD; g.lineWidth = 30; g.stroke();
  g.fillStyle = fill; g.fill();
  g.save(); g.clip(); g.fillStyle = 'rgba(60,10,50,.16)'; g.beginPath(); g.ellipse(CW * 0.92, CH * 0.6, 90, 190, 0.2, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 9;
  detail(g);
  return c;
}
const dot = (g: G, x: number, y: number, r: number, c = INK) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const eyes = (g: G, y: number, gap = 32, r = 9) => { for (const s of [-1, 1]) dot(g, 128 + s * gap, y, r); };
const shout = (g: G, y: number, w = 30, h = 34) => { g.fillStyle = '#7a1f3d'; g.beginPath(); g.moveTo(128 - w, y); g.quadraticCurveTo(128, y - 8, 128 + w, y); g.quadraticCurveTo(128 + w * 0.7, y + h, 128, y + h); g.quadraticCurveTo(128 - w * 0.7, y + h, 128 - w, y); g.fill(); g.stroke(); };
const line = (g: G, ...p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const word = (g: G, t: string, size: number, y: number, color: string) => { g.font = `${size}px "Bagel Fat One"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, 128, y); };

const face = (g: G) => { g.moveTo(216, 170); g.ellipse(128, 170, 88, 98, 0, 0, TAU); };
const PEOPLE: (() => HTMLCanvasElement)[] = [
  // a punk
  () => cutout((g) => { face(g); for (let i = -2; i <= 2; i++) { g.moveTo(128 + i * 20 - 16, 92); g.lineTo(128 + i * 30, 26 + Math.abs(i) * 12); g.lineTo(128 + i * 20 + 16, 92); g.closePath(); } }, TONES[0]!, (g) => { eyes(g, 156); shout(g, 194); line(g, 78, 128, 112, 140); line(g, 178, 128, 144, 140); }),
  // a grandmother with a bun
  () => cutout((g) => { face(g); g.moveTo(170, 58); g.arc(128, 58, 42, 0, TAU); }, '#cdb7c9', (g) => { g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 36, 160, 26, 0, TAU); g.fillStyle = CARD; g.fill(); g.stroke(); } eyes(g, 162, 36, 8); shout(g, 204, 24, 24); }),
  // a man with a hat and a moustache
  () => cutout((g) => { face(g); g.roundRect(72, 30, 112, 76, 20); g.roundRect(36, 92, 184, 22, 11); }, TONES[2]!, (g) => { g.fillStyle = '#7b3f5d'; g.beginPath(); g.roundRect(72, 30, 112, 66, 20); g.fill(); g.beginPath(); g.roundRect(36, 90, 184, 24, 12); g.fill(); eyes(g, 152); g.fillStyle = INK; g.beginPath(); g.ellipse(100, 192, 34, 15, 0.25, 0, TAU); g.ellipse(156, 192, 34, 15, -0.25, 0, TAU); g.fill(); shout(g, 214, 18, 20); }),
  // a cat
  () => cutout((g) => { face(g); for (const s of [-1, 1]) { g.moveTo(128 + s * 86, 150); g.lineTo(128 + s * 84, 52); g.lineTo(128 + s * 22, 88); g.closePath(); } }, TONES[7]!, (g) => { eyes(g, 156, 36, 11); dot(g, 128, 184, 9, '#ff9fae'); shout(g, 202, 20, 26); g.lineWidth = 5; for (const s of [-1, 1]) for (const k of [-1, 1]) line(g, 128 + s * 46, 192 + k * 7, 128 + s * 82, 188 + k * 16); }),
  // enormous hair
  () => cutout((g) => { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.92 + (i / 8) * 1.16); g.moveTo(128 + Math.cos(a) * 72 + 44, 130 + Math.sin(a) * 60); g.arc(128 + Math.cos(a) * 72, 130 + Math.sin(a) * 60, 44, 0, TAU); } face(g); }, TONES[3]!, (g) => { g.fillStyle = '#f4c3a4'; g.beginPath(); g.ellipse(128, 184, 66, 76, 0, 0, TAU); g.fill(); eyes(g, 172, 28); shout(g, 204, 26, 30); }),
  // a baby
  () => cutout((g) => { face(g); }, TONES[6]!, (g) => { g.beginPath(); g.moveTo(128, 78); g.quadraticCurveTo(158, 56, 138, 98); g.stroke(); eyes(g, 170, 38, 10); g.fillStyle = '#ffcf5c'; g.beginPath(); g.arc(128, 208, 20, 0, TAU); g.fill(); g.stroke(); dot(g, 128, 208, 7); }),
  // a foam hand
  () => cutout((g) => { g.roundRect(56, 130, 144, 136, 40); g.roundRect(100, 26, 52, 150, 26); g.roundRect(26, 146, 60, 50, 24); }, '#ffcf5c', (g) => { line(g, 100, 150, 100, 176); line(g, 152, 176, 186, 176); line(g, 152, 206, 190, 206); word(g, '1', 74, 220, '#b5283f'); }),
  // signs
  () => cutout((g) => { g.roundRect(22, 74, 212, 130, 14); }, CARD, (g) => { word(g, 'OUCH!', 70, 142, '#b5283f'); }),
  () => cutout((g) => { g.roundRect(22, 74, 212, 130, 14); }, '#ffcf5c', (g) => { word(g, 'FAKE!', 70, 142, '#5b2145'); }),
  () => cutout((g) => { g.roundRect(22, 74, 212, 130, 14); }, CARD, (g) => { word(g, 'AGAIN', 64, 142, '#5b2145'); }),
];

export interface Seat { x: number; y: number; z: number; s: number; shade: number }

export function paperCrowd(scene: THREE.Scene, seats: Seat[], rnd: () => number) {
  const quad = new THREE.PlaneGeometry(1.5, 1.5 * (CH / CW)), kinds = PEOPLE.map((make) => {
    const map = new THREE.CanvasTexture(make()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return { map, mat: new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }), of: [] as number[] };
  });
  let before = -1;
  const phase = seats.map(() => rnd() * TAU), eager = seats.map(() => rnd());
  seats.forEach((_, i) => { let k: number; do k = Math.floor(rnd() * (rnd() < 0.3 ? kinds.length : 6)); while (k === before); before = k; kinds[k]!.of.push(i); });
  const meshes = kinds.filter((k) => k.of.length).map((k) => {
    const m = new THREE.InstancedMesh(quad, k.mat, k.of.length), c = new THREE.Color();
    k.of.forEach((i, at) => m.setColorAt(at, c.set(HUES[Math.floor(rnd() * HUES.length)]!).multiplyScalar(seats[i]!.shade)));
    m.frustumCulled = false; scene.add(m);
    return { m, of: k.of };
  });
  const stick = new THREE.BoxGeometry(0.09, 2.6, 0.05), wood = new THREE.MeshBasicMaterial({ color: '#7d4b4a' }), sticks = new THREE.InstancedMesh(stick, wood, seats.length);
  sticks.frustumCulled = false; scene.add(sticks);
  const d = new THREE.Object3D();
  let power = 0, light = 1;
  return {
    /** Up go the sticks. */
    cheer(p: number) { power = Math.max(power, p); },
    /** Brightness of the hall. */
    dim(v: number) { light = v; },
    update(t: number, dt: number) {
      power = Math.max(0, power - dt * 0.75);
      for (const { m, of } of meshes) {
        (m.material as THREE.MeshBasicMaterial).color.setScalar(light);
        of.forEach((i, at) => { put(i, t); m.setMatrixAt(at, d.matrix); d.position.y -= 1.95 * seats[i]!.s; d.position.z -= 0.03; d.updateMatrix(); sticks.setMatrixAt(i, d.matrix); });
        m.instanceMatrix.needsUpdate = true;
      }
      wood.color.set('#7d4b4a').multiplyScalar(light); sticks.instanceMatrix.needsUpdate = true;
    },
    dispose() { quad.dispose(); stick.dispose(); wood.dispose(); sticks.dispose(); for (const k of kinds) { k.map.dispose(); k.mat.dispose(); } for (const { m } of meshes) m.dispose(); },
  };
  function put(i: number, t: number) {
    const s = seats[i]!, up = power > eager[i]! * 0.6 ? Math.min(1, power + 0.25) : 0, w = t * (1.7 + up * 6.5) + phase[i]!;
    d.position.set(s.x, s.y + Math.abs(Math.sin(w)) * (0.07 + up * 0.75), s.z);
    d.rotation.set(-0.16, 0, Math.sin(w * 0.8) * (0.06 + up * 0.17));
    d.scale.setScalar(s.s); d.updateMatrix();
  }
}
