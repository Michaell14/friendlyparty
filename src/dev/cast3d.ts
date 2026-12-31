/**
 * Contact sheets of the 3D cast on a neutral studio floor.
 *   ?sheet=chars            the whole cast (add &style=clay, &ry=0.6, &anim=cheer, &mood=angry, &t=0.4)
 *                           &wear puts a crown on everyone
 *   ?sheet=back | side      the whole cast from behind / in profile
 *   ?sheet=small            the cast at 120 px and 60 px tall
 *   ?sheet=styles&char=axl  one character in all ten styles
 *   ?sheet=anims&char=axl   one character in every animation
 *   ?sheet=run&anim=run     consecutive frames of one cycle
 *   ?sheet=moods&char=axl   all expressions
 *   ?sheet=one&char=axl     one big, orbiting live with &live
 *   ?sheet=acts&char=axl   hold, wear, flash, alpha, tint, press, squash, look, carry + run
 *   ?sheet=crowd            eight rigs in one scene: draw calls, triangles, update cost
 */
import * as THREE from 'three';
import { ANIM_INFO, createCharRig, type Anim, type CharRig } from '@/characters/model3d';
import type { Mood } from '@/characters/paint';
import { ROSTER } from '@/characters/roster';
import { PLAYER_COLORS } from '@/shared/protocol';
import type { CharStyle3D } from '@/shared/types';

const q = new URLSearchParams(location.search);
const sheet = q.get('sheet') ?? 'chars';
const STYLES: CharStyle3D[] = ['toon3d', 'clay', 'lowpoly', 'voxel', 'ghost3d', 'holo', 'gold', 'plush', 'jelly', 'cardboard'];
const style = (q.get('style') ?? 'toon3d') as CharStyle3D, char = q.get('char') ?? 'axl', live = q.has('live');
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const colors = PLAYER_COLORS.map((c) => c.color);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
document.body.append(renderer.domElement);
const info = document.getElementById('info')!;

interface Cell { char: string; style: CharStyle3D; color: string; anim: Anim; t: number; mood?: Mood; ry: number; label: string; rig?: CharRig; act?: (r: CharRig) => void }

const DARK = new Set<CharStyle3D>(['ghost3d', 'holo']);
function studio(dark = false) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(dark ? '#1a1a33' : q.get('bg') ?? '#c9ccd6');
  scene.add(new THREE.HemisphereLight('#ffffff', dark ? '#30305a' : '#a9a3b8', dark ? 1.0 : 1.5));
  const sun = new THREE.DirectionalLight('#fff4e2', dark ? 1.2 : 2.5);
  sun.position.set(-3, 6, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: dark ? '#26264a' : '#c3c6d2' }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return scene;
}
const light = studio(false), dark = studio(true);

function pose(c: Cell): CharRig {
  const rig = createCharRig(c.char, { firm: q.has('firm'), style: c.style, color: c.color });
  rig.play(c.anim, { fade: 0 });
  if (c.mood) rig.mood(c.mood);
  c.act?.(rig);
  // Step there so springs and one-shot moves are where they would be in a game.
  const steps = Math.max(8, Math.ceil(c.t * 30));
  const scene = DARK.has(c.style) ? dark : light;
  scene.add(rig.group);
  for (let k = 0; k < steps; k++) { rig.update(c.t / steps + 1e-5); rig.group.updateMatrixWorld(true); }
  rig.group.removeFromParent();
  return rig;
}

function grid(cells: Cell[], cols: number, o: { fov?: number; dist?: number; y?: number; elev?: number } = {}) {
  const rows = Math.ceil(cells.length / cols), W = innerWidth, H = innerHeight, w = Math.floor(W / cols), h = Math.floor(H / rows);
  const cam = new THREE.PerspectiveCamera(o.fov ?? 26, w / h, 0.1, 100);
  renderer.setScissorTest(true);
  const draw = () => {
    renderer.info.reset();
    cells.forEach((c, k) => {
      const x = (k % cols) * w, y = Math.floor(k / cols) * h, scene = DARK.has(c.style) ? dark : light;
      c.rig ??= pose(c);
      c.rig.group.rotation.y = c.ry;
      scene.add(c.rig.group);
      const el = num('elev', o.elev ?? 0.16), d = (o.dist ?? 5.6) * Math.max(1, (0.78 * h) / w) * num('zoom', 1), ty = num('ty', o.y ?? 0.88);
      cam.position.set(0, ty + Math.sin(el) * d, Math.cos(el) * d);
      cam.lookAt(0, ty, 0);
      renderer.setViewport(x, H - y - h, w, h);
      renderer.setScissor(x, H - y - h, w, h);
      renderer.render(scene, cam);
      c.rig.group.removeFromParent();
    });
  };
  cells.forEach((c, k) => { const l = document.createElement('div'); l.className = 'l'; l.textContent = c.label; l.style.left = `${((k % cols) + 0.5) * w}px`; l.style.top = `${(Math.floor(k / cols) + 1) * h - 20}px`; if (DARK.has(c.style)) l.style.color = '#fff'; document.body.append(l); });
  draw();
  const i = renderer.info.render;
  info.textContent = `${sheet}  ${cells.length} cells  ${i.calls} draw calls  ${i.triangles} triangles (shadow pass included)`;
  if (live) { let last = performance.now(); const loop = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; for (const c of cells) c.rig!.update(dt); draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}

const prop = (g: THREE.BufferGeometry, color: string) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color })); m.castShadow = true; return m; };
const crown = () => prop(new THREE.CylinderGeometry(0.2, 0.16, 0.16, 8).translate(0, 0.08, 0), '#ffd60a');
const all = (over: Partial<Cell>) => (q.get('list')?.split(',') ?? ROSTER.map((c) => c.id)).map((id, k): Cell => ({ char: id, style, color: q.get('color') ?? colors[k % 8]!, anim: (q.get('anim') ?? 'idle') as Anim, t: num('t', 1), mood: (q.get('mood') as Mood) ?? undefined, ry: num('ry', 0.45), label: id, act: q.has('wear') ? (r) => r.wear(crown()) : undefined, ...over }));
const one = (over: Partial<Cell>): Cell => ({ char, style, color: q.get('color') ?? colors[num('slot', 1)]!, anim: (q.get('anim') ?? 'idle') as Anim, t: num('t', 1), mood: (q.get('mood') as Mood) ?? undefined, ry: num('ry', 0.45), label: char, ...over });

function crowd() {
  const scene = light, rigs: CharRig[] = [], ids = q.get('list')?.split(',') ?? ROSTER.map((c) => c.id);
  const t0 = performance.now();
  for (let k = 0; k < 8; k++) { const r = createCharRig(ids[k % ids.length]!, { style, color: colors[k] }); r.group.position.set((k - 3.5) * 1.45, 0, 0); r.play('run', { fade: 0 }); scene.add(r.group); rigs.push(r); }
  const built = performance.now() - t0;
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  cam.position.set(0, 3, 14); cam.lookAt(0, 0.9, 0);
  for (const r of rigs) r.update(0.016);
  const t1 = performance.now(), n = 400;
  for (let k = 0; k < n; k++) for (const r of rigs) r.update(1 / 60);
  const cost = (performance.now() - t1) / n;
  renderer.info.reset();
  renderer.render(scene, cam);
  const a = { ...renderer.info.render };
  renderer.shadowMap.enabled = false;
  scene.traverse((o) => { if ((o as THREE.Light).isLight) o.castShadow = false; });
  renderer.info.reset();
  renderer.render(scene, cam);
  const b = renderer.info.render;
  info.textContent = `crowd ${style}: with shadows ${a.calls} calls ${a.triangles} tris | without ${b.calls} calls ${b.triangles} tris | build ${built.toFixed(0)} ms | update ${cost.toFixed(3)} ms for 8 rigs`;
}

try {
  if (sheet === 'crowd') crowd();
  else if (sheet === 'styles') grid(STYLES.map((s) => one({ style: s, label: s })), 5, { dist: 5.2 });
  else if (sheet === 'anims') grid((Object.keys(ANIM_INFO) as Anim[]).map((a) => { const d = ANIM_INFO[a]; return one({ anim: a, t: q.has('t') ? num('t', 0) * d.dur : d.loop ? d.dur * 1.3 : d.dur * 0.42, label: a }); }), 10, { dist: 6.6, y: 0.95 });
  else if (sheet === 'run') { const a = (q.get('anim') ?? 'run') as Anim, d = ANIM_INFO[a], n = num('n', 12); grid(Array.from({ length: n }, (_, k) => one({ anim: a, t: d.loop ? d.dur * (2 + k / n) : (d.dur * (k + 0.5)) / n, ry: num('ry', 1.2), label: `${a} ${((k / n) * d.dur).toFixed(2)}` })), num('cols', 6), { dist: 6.4, y: 0.95 }); }
  else if (sheet === 'moods') grid((['normal', 'happy', 'angry', 'shock', 'sad', 'smug', 'focus', 'dead', 'love', 'sleepy'] as Mood[]).map((m) => one({ mood: m, label: m, ry: num('ry', 0.2) })), 5, { dist: 3.4, y: 1.1 });
  else if (sheet === 'acts') {
    const act = (label: string, a: (r: CharRig) => void, over: Partial<Cell> = {}) => one({ label, act: a, ...over });
    grid([
      act('hold right', (r) => r.hold(prop(new THREE.BoxGeometry(0.1, 0.1, 0.7), '#ffd60a'))),
      act('hold left', (r) => r.hold(prop(new THREE.SphereGeometry(0.16), '#3d5bff'), 'left')),
      act('wear', (r) => r.wear(crown())),
      act('flash', (r) => r.flash(3)),
      act('alpha 0.5', (r) => r.setAlpha(0.5)),
      act('tint', (r) => r.tint('#1a1420', 0.8)),
      act('press 1', (r) => r.press(1)),
      act('press 0.5', (r) => r.press(0.5)),
      act('squash 0.5', (r) => r.squash(0.5), { t: 0.09 }),
      act('squash -0.5', (r) => r.squash(-0.5), { t: 0.09 }),
      act('look left up', (r) => r.look(1, 1)),
      act('carry + run', (r) => r.play('carry', { legs: 'run', fade: 0 }), { t: 0.3 }),
    ], 6, { dist: 6 });
  }
  else if (sheet === 'one') grid([one({})], 1, { dist: 5 });
  else if (sheet === 'four') grid([0.0, 0.75, Math.PI / 2, Math.PI].map((ry) => one({ ry, label: `${char} ${ry.toFixed(2)}` })), 4, { dist: 5 });
  else if (sheet === 'small') grid([...all({}), ...all({ ry: 0 })], 12, { dist: num('dist', 14), y: 0.8 });
  else if (sheet === 'back') grid(all({ ry: Math.PI + 0.35 }), 6);
  else if (sheet === 'side') grid(all({ ry: Math.PI / 2 }), 6);
  else grid(all({}), num('cols', 6));
  document.body.dataset.ready = 'yes';
} catch (err) {
  info.textContent = String((err as Error).stack ?? err);
  document.body.dataset.ready = 'error';
  throw err;
}
