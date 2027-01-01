import * as THREE from 'three';
import { defineView3D, type View3D } from '@/engine/view';
import { displayText, font, shade, textWidth } from '@/engine/draw2d';
import { blink, clamp, damp, dampAngle, ease } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { ACTS, AFTER, AWAY, BAND, CARPET, DONT, FINE, FLASH_EVERY, GULP, inPond, LAMPS, POND, ROW_Z, WORD, type Act } from './garden';
import { picture } from './icons';
import type { Guest, State } from './logic';
import { buildGarden, hat, ROW_FRONT, STAND } from './scene';

const INK = '#3a2748', PAPER = '#fff8ec', GOLD = '#ffc93c';
const SIZE = 1.34, BEAT = (Math.PI * 2 * 110) / 60 / 2;
/** A long lens from a low hill: people stay big, front to back. */
const PITCH = 0.56, FOV = 16.2;
const shot = (x: number, y: number, z: number, dist: number, pitch = PITCH): [[number, number, number], [number, number, number]] => [[x, y + Math.sin(pitch) * dist, z + Math.cos(pitch) * dist], [x, y, z]];

interface Actor {
  id: Pid; i: number; rig: ReturnType<View3D['char']>; root: THREE.Group; shoes: THREE.Group; size: number; tall: number;
  px: number; pz: number; speed: number; face: number; tp: number; hat: number; hats: Map<number, THREE.Group>; joy: number; hurt: number; pose: number; soot: number; fuse: number; gulp: { a: Act; at: number } | null; st: Guest['st'];
  /** The balloon on a string: middle, how big it is, and what is painted on it. */ bx: number; by: number; br: number; vr: number; free: boolean; signs: Act[]; did: number; /** tried most recently */ last: Act | null;
  /** The last picture: who stands where, turned how far, how much bigger, and how far down the name hangs and half its width. */ won: boolean; ex: number; ez: number; turn: number; grow: number; drop: number; half: number;
}
interface Flight { pid: Pid; x: number; y: number; at: number; bend: number; size: number }
interface Coin { from: THREE.Vector3; at: number; seen: boolean }
interface Bubble { id: Pid; text: string; pic: Act | null; about: Pid | null; at: number; until: number; color: string; big: boolean; n: number; /** a second line */ sub?: string; /** stays where it happened */ spot?: { x: number; z: number } }

export default defineView3D<State>((v) => {
  const { kit, scene, g } = v, n = v.players.length;
  kit.env('day', { top: '#3fb4ea', bottom: '#ffe9c9', low: '#8fdc6a', fog: '#ffeccb', fogNear: 80, fogFar: 260, horizon: 'none', below: 'none', clouds: false, shadowArea: 17, sun: [-0.6, 1, 0.62], sunColor: '#fff0cf', sunPower: 1.12, ambient: 1.08 });
  const garden = buildGarden(kit, scene, n);

  const actors: Actor[] = v.players.map((p, i) => {
    const rig = v.char(p.id, { castShadow: true }), root = new THREE.Group(), shoes = new THREE.Group(), size = SIZE * Math.min(1, 1.9 / rig.height);
    rig.group.scale.setScalar(size); root.add(rig.group); scene.add(root, shoes); kit.blob(0.62).follow(root, 0.03);
    for (const s of [-1, 1]) { kit.box(0.3, 0.24, 0.52, p.color, { x: s * 0.26, y: 0.12, z: 0.06, ry: s * 0.25, round: 0, parent: shoes }); kit.box(0.3, 0.08, 0.56, '#ffffff', { x: s * 0.26, y: 0.03, z: 0.07, ry: s * 0.25, round: 0, parent: shoes }); }
    kit.bake(shoes); shoes.visible = false;
    return { id: p.id, i, rig, root, shoes, size, tall: rig.height * size, px: 0, pz: 0, speed: 0, face: 0, tp: -1, hat: 0, hats: new Map(), joy: 0, hurt: 0, pose: 0, soot: 0, fuse: 0, gulp: null, st: 'row', bx: 0, by: 0, br: 0, vr: 0, free: false, signs: [], did: 0, last: null, won: false, ex: 0, ez: 0, turn: 0, grow: 1, drop: 0, half: 0 };
  });
  const byId = new Map(actors.map((a) => [a.id, a]));
  const pool = kit.pool(kit.geo.box(0.46, 0.46, 0.13, 0), GOLD, 72), inner = kit.pool(kit.geo.box(0.22, 0.22, 0.17, 0), '#fff0b8', 72);
  const flying = new Map<number, Coin>(), bubbles: Bubble[] = [], purse: Flight[] = [];
  const swing = LAMPS.map(() => ({ a: 0, v: 0 })), hop = [0, 0, 0];

  const far = clamp(20 + n * 2.4, 29, 39), ALL = shot(0, 1.3, -2.25, 48.5), ROW = shot(0, far * 0.1, ROW_Z, far, 0.17);
  // First the whole garden with everything there is to do, then the guests.
  kit.cam.set(...ALL, FOV); kit.cam.drift(0.25);
  let phase: State['phase'] = 'brief', since = 0, over = -1, shutter = false, met = false, snap = 0, metAt = 0, title = '', stats = '', champs = 0;

  const say = (id: Pid, text: string, o: Partial<Bubble> & { sec?: number } = {}) => {
    for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i]!.id === id) bubbles.splice(i, 1);
    bubbles.push({ id, text, pic: null, about: null, at: v.clock, color: PAPER, big: false, n: 1, until: v.clock + (o.sec ?? 1.8), ...o });
  };
  const word = (a: Actor, text: string, color: string, size: number, up = 0.4) => { const q = v.project({ x: a.root.position.x, y: a.root.position.y + a.tall + up, z: a.root.position.z }); v.fx.text(clamp(q.x, 130, 1790), clamp(q.y, 160, 1000), text, { color, size, life: size > 60 ? 1.1 : 0.7 }); };

  /** Where somebody's plate hangs in the score strip: half of them left of the clock, half of them right. */
  const half = Math.ceil(n / 2), plateX = (i: number) => { const left = i < half, m = left ? half : n - half, w = Math.min(224, (770 - 9 * (half - 1)) / half); return left ? 14 + i * (w + 9) + w / 2 : 1906 - (half + m - 1 - i) * (w + 9) - w / 2; };
  /** Money goes where it is counted instead of standing in the picture as a number. */
  const pay = (a: Actor, k: number) => { const q = v.project({ x: a.root.position.x, y: a.root.position.y + a.tall * 0.8, z: a.root.position.z }); for (let i = 0; i < Math.min(k, 6); i++) purse.push({ pid: a.id, x: q.x, y: q.y, at: v.clock + i * 0.07, bend: v.rng.range(-90, 90), size: k > 1 ? 40 : 32 }); };
  function coins() {
    for (let i = purse.length - 1; i >= 0; i--) {
      const c = purse[i]!, u = (v.clock - c.at) / 0.62; if (u < 0) continue; if (u >= 1) { purse.splice(i, 1); continue; }
      const k = u * u * (3 - 2 * u), x = c.x + (plateX(byId.get(c.pid)!.i) - c.x) * k + Math.sin(u * Math.PI) * c.bend, y = c.y + (56 - c.y) * k * k - Math.sin(u * Math.PI) * 40, h = c.size, w = h * Math.max(0.25, Math.abs(Math.cos(u * 9 + c.bend)));
      g.fillStyle = INK; g.fillRect(x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10); g.fillStyle = GOLD; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#fff0b8'; g.fillRect(x - w / 4, y - h / 4, w / 2, h / 2);
    }
  }

  /* ---- balloons: one on everybody, a little fuller after each thing that went well, until the one that bursts it ---- */
  const CELL = 50, COLS = [0, 1, 2, 2, 2, 3, 3], held: Actor[] = [];
  const inflate = (a: Actor, dt: number) => {
    const swollen = a.gulp ? 84 : 0, k = a.signs.length, want = a.free ? 0 : a.fuse ? 92 + a.fuse * 60 : Math.max(swollen, 42 + k * 11);
    // In small steps: a stiff spring like this one flies apart on a slow screen.
    for (let left = dt; left > 1e-4; left -= 1 / 60) { const h = Math.min(left, 1 / 60); a.vr += ((want - a.br) * 190 - a.vr * 13) * h; a.br = Math.max(0, a.br + a.vr * h); }
  };
  function balloons(dt: number) {
    held.length = 0;
    for (const a of actors) {
      if (a.st === 'gone' || a.root.position.y > 4) { a.br = a.vr = 0; continue; }
      inflate(a, dt); const q = v.project({ x: a.root.position.x, y: a.root.position.y + a.tall + 0.2, z: a.root.position.z }), up = q.y - 56 - a.br;
      if (!a.by || Math.hypot(a.bx - q.x, a.by - up) > 400) { a.bx = q.x; a.by = up; }
      a.bx = damp(a.bx, q.x, 9, dt); a.by = damp(a.by, up, 11, dt); held.push(a);
    }
    // They push each other aside, as balloons do.
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < held.length; i++) for (let j = i + 1; j < held.length; j++) {
      const a = held[i]!, b = held[j]!; if (a.br < 8 || b.br < 8) continue;
      const dx = b.bx - a.bx || (i - j), dy = (b.by - a.by) * 0.8, d = Math.hypot(dx, dy) || 1, over = (a.br + b.br) * 0.98 + 8 - d;
      if (over > 0) { const k = (over / d) * 0.3; a.bx -= dx * k; b.bx += dx * k; a.by -= dy * k * 0.5; b.by += dy * k * 0.5; }
    }
    held.sort((a, b) => a.root.position.z - b.root.position.z);
    for (const a of held) if (a.br > 6) balloon(a);
  }
  /** Built from blocks like everything else here. */
  function blob(w: number, h: number, s: number, c: string) { g.fillStyle = c; for (const [x, y] of STEPS) g.fillRect(-w + s * x!, -h + s * y!, (w - s * x!) * 2, (h - s * y!) * 2); }
  const STEPS = [[0, 3.4], [0.8, 2], [2, 0.8], [3.4, 0]];
  function balloon(a: Actor) {
    const t = v.clock, r = a.br, c = v.player(a.id).color, tense = a.gulp || a.fuse ? 1 : a.signs.length > 3 ? 0.3 : 0, shake = v.calm ? 0 : Math.sin(t * 40 + a.i) * 4 * tense, q = v.project({ x: a.root.position.x, y: a.root.position.y + a.tall, z: a.root.position.z });
    const x = clamp(a.bx, r + 14, 1906 - r), y = Math.max(104 + r, a.by) + Math.sin(t * 2.1 + a.i * 1.7) * 4, w = r * 0.96, h = r, s = Math.max(4, Math.round(r * 0.15));
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x, (y + h + q.y) / 2 + 8, q.x, q.y); g.stroke();
    g.save(); g.translate(x + shake, y); g.fillStyle = INK; g.fillRect(-9, h + 1, 18, 14); blob(w + 6, h + 6, s, INK); blob(w, h, s, a.gulp && blink(t) ? '#fff8ec' : a.fuse ? '#ff5a46' : shade(c, 0.18)); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-w + s * 1.6, -h + s * 1.4, s * 1.6, s);
    if (a.gulp || (a.fuse && a.last)) { const e = r * 0.62; g.drawImage(picture(a.gulp?.a ?? a.last!), -e, -e, e * 2, e * 2); } else if (!a.fuse) {
      const m = a.signs.length, cols = COLS[m]!, rows = Math.ceil(m / (cols || 1)), e = Math.min(CELL, (w * 1.72) / (cols || 1)) * clamp(r / (42 + m * 11), 0, 1);
      for (let i = 0; i < m; i++) { const row = Math.floor(i / cols), inRow = Math.min(cols, m - row * cols); g.drawImage(picture(a.signs[i]!), (i % cols - inRow / 2) * e, (row - rows / 2) * e, e, e); }
    }
    g.restore();
  }

  function dress(a: Actor, k: number) {
    if (a.hat === k) return;
    a.hat = k;
    if (!k) { a.rig.wear(null); return; }
    let h = a.hats.get(k);
    if (!h) { h = new THREE.Group(); const real = kit.bake(hat(kit, k)); real.scale.setScalar(0.72); real.position.y = -0.06; h.add(real); a.hats.set(k, h); }
    a.rig.wear(h); a.rig.squash(0.8);
  }

  /** The shoes stay where they are. */
  const leave = (a: Actor, x: number, z: number) => { a.shoes.position.set(x, inPond(x, z) ? -0.2 : 0.02, z); a.shoes.rotation.y = a.face; a.shoes.visible = true; };

  function person(a: Actor, q: Guest, s: State, dt: number) {
    const t = v.clock, rig = a.rig, here = a.root.position;
    a.joy -= dt; a.hurt -= dt; a.pose -= dt;
    a.free = q.free; if (a.did !== q.did) { a.did = q.did; a.signs = ACTS.filter((_, i) => q.did & (1 << i)); }
    if (a.tp !== q.tp) { a.tp = q.tp; a.px = q.x; a.pz = q.z; a.speed = 0; }
    const moved = Math.hypot(q.x - a.px, q.z - a.pz) / Math.max(dt, 1e-3); a.speed = damp(a.speed, moved, 12, dt); a.px = q.x; a.pz = q.z; a.st = q.st;
    const wet = inPond(q.x, q.z) && q.alt < 0.1, deep = wet ? -0.52 : 0;
    here.set(q.x, q.alt > 0.02 ? q.alt : damp(Math.min(here.y, 0), deep, 12, dt), q.z);
    a.root.visible = q.st !== 'gone';
    if (q.st === 'gone' && !a.shoes.visible) leave(a, q.x, q.z); else if (q.st === 'row') a.shoes.visible = false;
    a.face = dampAngle(a.face, a.pose > 0 ? 0.15 : q.st === 'row' || a.speed > 0.7 || (q.st !== 'ok' && q.st !== 'gulp') ? q.dir : q.dir * 0.6, 13, dt);
    rig.group.rotation.y = a.face; dress(a, q.hat);
    // Soot wears off, but a little of it stays as long as nothing can happen any more.
    a.soot = damp(a.soot, q.free ? 0.3 : 0, 1.1, dt); rig.tint('#2b2230', a.soot);
    a.fuse = q.st === 'fuse' ? a.fuse + dt : 0;
    const puff = a.fuse ? 1 + Math.min(1, a.fuse / 0.6) * 0.42 + Math.sin(t * 46) * 0.03 : 1; rig.group.scale.set(a.size * puff, a.size * (1 + (puff - 1) * 0.5), a.size * puff);
    if (a.fuse) { if (v.quality !== 'low' || Math.sin(t * 40) > 0) kit.fx.burst({ x: q.x, y: here.y + a.tall * 1.05, z: q.z }, { n: 2, kind: 'spark', color: ['#ffffff', GOLD, '#ff8f3d'], speed: 4, size: 0.16, life: 0.3 }); rig.play('tpose'); rig.mood('shock'); return; }
    if (q.st === 'gulp') { rig.play('idle', { speed: 0.3 }); rig.mood('shock'); return; }
    if (q.alt > 0.05) { rig.play(q.alt > 2.5 ? 'skydive' : 'jump'); rig.mood(q.free && q.alt > 2.5 ? 'dead' : 'happy'); return; }
    if (a.pose > 0) { rig.play((['star', 'cheer', 'point', 'armsup'] as const)[a.i % 4]!); rig.mood(a.i % 2 ? 'smug' : 'happy'); return; }
    if (a.hurt > 0) { rig.play('hit'); rig.mood('angry'); return; }
    rig.mood(q.free ? 'smug' : a.joy > 0 ? 'happy' : 'normal');
    if (a.speed > 0.7) { rig.play(wet ? 'push' : 'run', { speed: clamp(a.speed / 5.2, 0.6, 1.5) }); if (wet && Math.sin(t * 9 + a.i) > 0.93) kit.fx.splash({ x: q.x, y: 0, z: q.z }, { size: 0.4, color: '#d6fbff' }); } else if (s.phase === 'after' && since > 0.9) rig.play(q.free ? 'shrug' : 'cheer'); else rig.play(a.joy > 0 ? 'dance' : s.phase === 'brief' ? 'idle' : a.i % 2 ? 'dance2' : 'idle');
  }

  /** Speech bubbles on top of everything; whoever speaks later moves up if there is somebody in the way. */
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  function speech(s: State) {
    taken.length = 0;
    for (let i = bubbles.length - 1; i >= 0; i--) if (v.clock > bubbles[i]!.until) bubbles.splice(i, 1);
    for (const b of bubbles) {
      const a = byId.get(b.id)!, age = v.clock - b.at, size = b.big ? 52 : 38, ph = (b.big ? 88 : 62) + (b.sub ? 38 : 0), row = s.phase !== 'party', k = ease.outBack(clamp(age / 0.18, 0, 1)) * clamp((b.until - v.clock) / 0.12, 0, 1);
      const who = b.about ? v.player(b.about) : null, head = who ? `${who.name}, ` : '', wText = textWidth(head + b.text, size), w = Math.max(wText + (b.pic ? size * 1.5 : 0), b.sub ? textWidth(b.sub, 32) : 0) + 40;
      const q = v.project({ x: b.spot?.x ?? a.root.position.x, y: (b.spot ? 0 : Math.max(0, a.root.position.y)) + a.tall + 0.55, z: b.spot?.z ?? a.root.position.z });
      const x = clamp(q.x, w / 2 + 24, 1896 - w / 2); let y = Math.max(190, q.y - (row ? 16 : 70) - ph / 2);
      for (let guard = 0; guard < 6; guard++) { const hit = taken.find((r) => Math.abs(r.x - x) < (r.w + w) / 2 + 6 && Math.abs(r.y - y) < (r.h + ph) / 2 + 6); if (!hit) break; y = hit.y - (hit.h + ph) / 2 - 10; }
      if (y < 150) y = 150; taken.push({ x, y, w, h: ph });
      if (k <= 0) continue;
      g.save(); g.translate(x, y + ph / 2); g.scale(k, k); g.translate(0, -ph / 2);
      const tail = clamp(q.x - x, -w / 2 + 30, w / 2 - 30);
      g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 - 6, -ph / 2 - 6, w + 12, ph + 12, 12); g.moveTo(tail - 24, ph / 2); g.lineTo(tail, ph / 2 + 30); g.lineTo(tail + 24, ph / 2); g.fill();
      g.fillStyle = b.color; g.beginPath(); g.roundRect(-w / 2, -ph / 2, w, ph, 8); g.moveTo(tail - 15, ph / 2 - 1); g.lineTo(tail, ph / 2 + 19); g.lineTo(tail + 15, ph / 2 - 1); g.fill();
      const line = b.sub ? -18 : 0; let at = -(wText + (b.pic ? size * 1.5 : 0)) / 2; if (b.pic) { g.drawImage(picture(b.pic), at - 6, line - size * 0.68, size * 1.36, size * 1.36); at += size * 1.5; }
      g.font = font(size); g.textAlign = 'left'; g.textBaseline = 'middle';
      if (who) { g.fillStyle = INK; g.fillText(head, at, line + 3); at += textWidth(head, size); }
      g.fillStyle = INK; g.fillText(b.text, at, line + 3); if (b.sub) { g.fillStyle = '#8a4a5a'; g.font = font(32); g.textAlign = 'center'; g.fillText(b.sub, 0, 32); } g.restore();
    }
  }

  function plate(text: string, sub: string, y: number, k: number, signs = false) {
    const w = Math.max(textWidth(text, 74, 'Bagel Fat One'), textWidth(sub, 46), signs ? 760 : 0) + 110, h = signs ? 274 : 150;
    g.save(); g.translate(960, y + (h - 150) / 2); g.scale(k, k); g.fillStyle = INK; g.fillRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16); g.fillStyle = PAPER; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = '#ffe3ad'; g.fillRect(-w / 2, h / 2 - 14, w, 14);
    displayText(g, text, 0, -h / 2 + 50, { size: 74, fill: INK, outline: null, depth: 0 }); g.fillStyle = INK; g.font = font(46); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sub, 0, h / 2 - 46);
    // The suspects, one after the other.
    if (signs) ACTS.forEach((a, i) => { const e = 92 * (1 + 0.14 * Math.max(0, Math.sin(v.clock * 3.2 - i * 0.9)) ** 4); g.drawImage(picture(a), (i - 2.5) * 122 - e / 2, 8 - e / 2, e, e); });
    g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      if (s.phase !== phase) { phase = s.phase; since = 0; if (phase === 'after') told(s); } since += dt;
      snap = Math.max(0, snap - dt * 5);
      if (!met && (t > 1.8 || v.time > 0.05)) { met = true; metAt = t + 1.1; kit.cam.to(...(s.phase === 'party' ? ALL : ROW), 1.2, FOV); }

      for (const q of s.guests) { const a = byId.get(q.id)!; if (over < 0) person(a, q, s, dt); else party(a, dt); }
      if (over >= 0) { const up = (risen() - 1) * (STAND + 0.05); for (let j = 0; j < champs; j++) garden.stands[j]!.position.y = up; over += dt; }

      // Lamps, band, photographer, ducks.
      garden.lamps.forEach((l, i) => {
        const w = swing[i]!, on = v.time >= s.lamps[i]!; w.v += (-w.a * 60 - w.v * 2.6) * dt; w.a += w.v * dt; l.hang.rotation.z = w.a + Math.sin(t * 1.3 + i) * 0.04;
        l.on.visible = l.glow.visible = on; l.off.visible = !on; l.glow.scale.setScalar(1.2 + Math.sin(t * 3 + i * 2) * 0.1);
      });
      garden.band.forEach((m, i) => { hop[i] = Math.max(0, hop[i]! - dt * 2.4); m.g.position.y = m.y + Math.abs(Math.sin(t * BEAT + i * 0.5)) * 0.1 + Math.sin(hop[i]! * Math.PI) * 0.8; m.g.rotation.z = Math.sin(t * BEAT + i) * 0.06; m.g.rotation.x = -hop[i]! * 0.2; });
      const load = s.phase === 'party' ? clamp(1 - (s.flash - v.time) / FLASH_EVERY, 0, 1) : 0; garden.boards.scale.y = damp(garden.boards.scale.y, s.phase === 'party' || !met ? 1 : 0.001, 9, dt); garden.boards.visible = garden.boards.scale.y > 0.02;
      garden.bulb.scale.setScalar(0.25 + load * 0.7 + snap * (v.calm ? 1 : 3.4));
      garden.photographer.position.y = load > 0.85 ? -0.08 : 0;
      garden.ducks.forEach((d, i) => { const w = t * 0.35 + i * 2.1, r = s.cake ? 0.86 : 0.55 + i * 0.1; d.position.set(POND.x + Math.cos(w) * POND.rx * r, -0.16 + Math.sin(t * 2 + i) * 0.04, POND.z + Math.sin(w) * POND.rz * r); d.rotation.y = -w; });
      // The cake comes up out of the water before the last round.
      garden.cakeAt.visible = s.cake > 0 || garden.cakeAt.position.y > -2.5;
      garden.cakeAt.position.y = damp(garden.cakeAt.position.y, s.cake > 0 ? 0.05 : -3, s.cake > 0 ? 3 : 2, dt); garden.cakeAt.rotation.y = Math.sin(t * 0.6) * 0.25;
      garden.cake.forEach((c, i) => { for (const m of c) m.visible = i < s.cake; });
      if (s.cake && v.quality === 'high' && Math.sin(t * 7) > 0.97) kit.fx.burst({ x: POND.x + v.rng.range(-1, 1), y: 1.6, z: POND.z }, { n: 1, kind: 'star', color: '#fff3c0', speed: 1, size: 0.24, life: 0.8, gravity: -1 });

      // Coins: first through the air, then turning on the lawn.
      let k = 0;
      for (const c of s.coins) {
        let f = flying.get(c.id); if (!f) flying.set(c.id, (f = { from: new THREE.Vector3(c.x, 0, c.z), at: -9, seen: true }));
        f.seen = true; const u = clamp((t - f.at) / 0.7, 0, 1), y = u < 1 ? Math.sin(u * Math.PI) * 3.4 + f.from.y * (1 - u) : Math.abs(Math.sin(t * 2.5 + c.id)) * 0.12, low = inPond(c.x, c.z) ? 0.05 : 0;
        const x = f.from.x + (c.x - f.from.x) * u, z = f.from.z + (c.z - f.from.z) * u, ry = t * (u < 1 ? 14 : 2.6) + c.id;
        pool.set(k, x, y + 0.42 - low, z, { ry }); inner.set(k, x, y + 0.42 - low, z, { ry }); k++;
      }
      for (; k < 72; k++) { pool.hide(k); inner.hide(k); } pool.commit(); inner.commit();
      for (const [id, f] of flying) { if (!f.seen) flying.delete(id); f.seen = false; }

      if (over >= 0) { ending(); return; }
      for (const a of actors) if (a.st !== 'gone' && a.root.position.y < 4) { const tell = s.phase !== 'party' && (s.phase === 'after' ? since > 0.8 : met && t > metAt); if (s.phase === 'brief' && !tell) continue; if (!tell) v.tag3(a.id, { x: a.root.position.x, y: Math.max(0, a.root.position.y) + a.tall + 0.2, z: a.root.position.z }, { size: 30, compact: s.phase === 'party' }); else { const q = v.project({ x: a.root.position.x, y: -0.1, z: a.root.position.z }); v.tag(a.id, q.x, q.y + 74 + (n > 5 && a.i % 2 ? 48 : 0), { size: 30, fixed: true }); } }
      // The held breath: the picture of it on a trembling balloon, and nobody knows yet.
      for (const a of actors) if (a.gulp) { const u = (t - a.gulp.at) / GULP; if (u > 1.1 || (a.st !== 'gulp' && u > 0.3)) a.gulp = null; }
      if (s.phase === 'party' && since > 0.3) balloons(dt); else for (const a of actors) { a.br = a.vr = 0; a.by = 0; }
      coins();
      speech(s);
      if (s.phase === 'brief') { if (met) plate(s.round === 2 ? 'Golden cake, and coins double!' : s.round ? 'New party, new gossip!' : 'One of these makes you pop!', s.round === 2 ? 'Read your gossip. Then talk.' : 'Somebody else has it on their phone. Talk!', 195, ease.outBack(clamp(Math.min(since, t - metAt + 0.7) / 0.3, 0, 1)), !s.round); }
      else if (s.phase === 'after') plate('So that is what it was!', 'Your one thing, and who knew', 205, ease.outBack(clamp((since - 0.5) / 0.3, 0, 1)));
    },

    event(name, d, s) {
      const a = d?.id ? byId.get(d.id) : undefined, at = a?.root.position;
      if (name === 'brief') { bubbles.length = 0; if (d.round) { kit.cam.to(...ROW, 1, FOV); metAt = v.clock; } if (d.round === 2) { kit.fx.splash({ x: POND.x, y: 0, z: POND.z }, { size: 2.4, color: '#d6fbff' }); v.sfx('magic'); } }
      else if (name === 'go') { met = true; bubbles.length = 0; kit.cam.to(...ALL, 1, FOV); v.fx.text(960, 420, d.last ? 'Coins double!' : 'Party!', { color: GOLD, size: 150, life: 1 }); }
      else if (name === 'say') say(d.id, (d.ok ? FINE : DONT)[d.act as Act], { about: d.about, pic: d.act, sec: 1.5 });
      else if (name === 'gulp' && a) { a.gulp = { a: d.act, at: v.clock }; a.last = d.act; }
      else if (name === 'coin' && a && at) {
        const big = d.n >= 3; a.joy = big ? 1.4 : 0.5; pay(a, d.n); if (!big) return;
        a.rig.squash(1.25); kit.fx.burst({ x: at.x, y: at.y + a.tall, z: at.z }, { n: 8, kind: 'star', color: [GOLD, '#ffffff'], speed: 4, size: 0.24, up: 1.2 });
      } else if (name === 'pick' && a) pay(a, 1);
      else if (name === 'fuse' && a) { a.fuse = 0.001; a.gulp = null; }
      else if (name === 'pop' && a) {
        const p = { x: d.x, y: 1, z: d.z }, c = v.player(a.id).color; a.hat = 0; a.rig.wear(null); a.soot = 0.85;
        kit.fx.explode(p, { size: 0.8, color: c }); kit.fx.burst(p, { n: 46, kind: 'chunk', color: [c, c, '#ffffff', GOLD], speed: 10, size: 0.34, up: 1.5, life: 1.3 }); kit.fx.burst(p, { n: 30, kind: 'confetti', speed: 9, up: 1.8, size: 0.26, life: 1.8 });
        kit.fx.ring({ x: d.x, y: 0.1, z: d.z }, { color: '#ffffff', to: 3.4, width: 0.5 }); kit.cam.shake(0.4, 0.3);
        leave(a, d.x, d.z);
        for (const id of d.ids as number[]) flying.set(id, { from: new THREE.Vector3(d.x, 1, d.z), at: v.clock, seen: true });
        // Several at once for the same reason share one bubble.
        const same = bubbles.find((b) => b.big && b.pic === d.act && v.clock - b.at < 0.8);
        if (same) { same.n++; same.text = `It was the ${WORD[d.act as Act]}! x${same.n}`; } else say(a.id, `It was the ${WORD[d.act as Act]}!`, { pic: d.act, sec: AWAY + 0.9, color: '#ffb3a6', big: true, spot: { x: d.x, z: d.z } });
      } else if (name === 'knew' && a) { say(a.id, d.pop ? `I knew, ${v.player(d.about).name}!` : 'Told you!', { sec: d.pop ? 1.7 : 1.1, color: '#ffe38a' }); a.joy = 2; a.rig.squash(1.3); pay(a, d.n); }
      else if (name === 'back' && a) a.rig.squash(1.3);
      else if (name === 'land' && a && at) { a.rig.squash(0.5); a.shoes.visible = false; kit.fx.dust({ x: at.x, y: 0.1, z: at.z }, { n: 10, color: '#6b5a78', size: 0.55 }); }
      else if (name === 'jump' && a && at) { a.rig.squash(1.25); kit.fx.dust({ x: at.x, y: 0.05, z: at.z }, { n: 4, color: '#ffffff', size: 0.3 }); }
      else if (name === 'lamp') { const l = LAMPS[d.i]!; swing[d.i]!.v = 7; kit.fx.burst({ x: l.x, y: 2.8, z: l.z }, { n: 12, kind: 'spark', color: [GOLD, '#ffffff'], speed: 5, size: 0.18 }); }
      else if (name === 'honk' && a && at) {
        a.rig.squash(0.75); kit.fx.ring({ x: at.x, y: a.tall * 0.7, z: at.z }, { color: '#ffffff', to: 1.5, life: 0.3 });
        if (d.band) { const i = at.x < -0.8 ? 0 : at.x > 0.8 ? 2 : 1; hop[i] = 1; const q = v.project({ x: BAND.x + (i - 1) * 2, y: 2.5, z: -5.4 }); v.fx.text(q.x, q.y, ['Toot!', 'Oom-pah!', 'Boom!'][i]!, { color: '#ffffff', size: 46, life: 0.7 }); } else word(a, 'Honk!', '#ffffff', 42);
      } else if (name === 'flash') {
        snap = 1; for (const id of d.ids as Pid[]) byId.get(id)!.pose = 0.9;
        kit.fx.ring({ x: CARPET.x, y: 0.12, z: CARPET.z }, { color: '#fff8dc', to: 2.8, width: 0.4, life: 0.4 });
      } else if (name === 'bump') {
        const p = { x: d.x, y: 1.1, z: d.z }; kit.fx.burst(p, { n: 9, kind: 'star', color: [GOLD, '#ffffff'], speed: 5, size: 0.24 });
        for (const id of [d.a, d.b] as Pid[]) { const b = byId.get(id)!; b.hurt = 0.28; b.rig.squash(0.75); }
      } else if (name === 'bite' && at) { kit.fx.burst({ x: POND.x + (at.x - POND.x) * 0.3, y: 1.5, z: POND.z + (at.z - POND.z) * 0.3 }, { n: 10, kind: 'chunk', color: [GOLD, '#fff4dc', '#f2505d'], speed: 4, size: 0.2 }); if (!d.left) v.fx.text(960, 330, 'Cake is gone!', { color: GOLD, size: 84, life: 1.2 }); }
      else if (name === 'after') {
        bubbles.length = 0; kit.cam.to(...ROW, 1.1, FOV); kit.cheer(0.5, 1);
      } else if (name === 'finish') {
        over = 0; bubbles.length = 0; const far = clamp(25 + n * 1.9, 35, 39.5), names = line(d.winners, far);
        const popped = s.guests.filter((q) => q.free && d.winners.includes(q.id)).length; stats = !popped ? 'still in one piece' : popped === champs ? 'popped, and worth it' : 'popped or not, it was worth it';
        title = champs === 1 ? `${names[0]} wins the party!` : champs < 4 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)} win the party!` : champs === n ? 'Everybody wins the party!' : `${champs} winners, one party!`;
        kit.dim(0.5, 0.8); purse.length = 0; kit.cam.to(...shot(0, 2.8, ROW_Z, far, 0.13), 1, FOV);
      }
    },
  };

  /** With the party over, everybody gets a card with the one thing it would have been. */
  function told(s: State) {
    const wait = v.clock < 0.5 ? 0.1 : 0.9; // a screen that has only just come on has no bang to wait for
    s.fuses.forEach((f, i) => bubbles.push({ id: f.id, text: WORD[f.act], pic: f.act, about: null, at: v.clock + wait + i * 0.09, until: v.clock + AFTER + 0.2, color: f.free ? '#ffb3a6' : PAPER, big: false, n: 1, ...(f.knew ? { sub: `${v.player(f.knew).name} knew` } : {}) }));
  }
  /** One last picture: whoever won on a present in the middle, everybody else around. Returns the winners' names. */
  function line(ids: Pid[], far: number): string[] {
    const won = actors.filter((a) => ids.includes(a.id)), rest = actors.filter((a) => !won.includes(a)), near = n > 5 ? 1.85 : 2.9, alone = won.length < 2;
    // One winner has the middle alone. Several move together until the whole line fits, and it shifts if one side is longer.
    const room = far * 0.48, wide = Math.min(3.4, (room - rest.length * near) / won.length), edge = (won.length * wide) / 2, off = alone ? 0 : Math.max(0, edge + Math.ceil(rest.length / 2) * near - room / 2);
    champs = won.length; for (const a of actors) { a.won = won.includes(a); a.half = (textWidth(v.player(a.id).name, nameSize(a), 'Gabarito', 800) + nameSize(a) * 2.2) / 2; }
    // As big as the neighbours and the upper edge allow; names that would touch hang at two heights.
    const tight = won.some((a) => a.half * 2 > (wide / far) * 3780), high = far * 0.097 + 0.8;
    won.forEach((a, j) => { a.ex = off + (j - (champs - 1) / 2) * wide; a.ez = ROW_FRONT; a.grow = alone ? 1.5 : Math.min(1.5, wide / 2.25, high / (a.tall + 0.55)); a.drop = tight && j % 2 ? 0.55 : 1.25; const g = garden.stands[j]!; g.visible = true; g.position.x = a.ex; g.scale.x = Math.min(1, (wide - 0.12) / 2.8); });
    rest.forEach((a, k) => {
      const side = k % 2 ? 1 : -1, m = k >> 1;
      a.ex = off + side * (alone ? (n > 5 ? 2.6 : 3) + m * near : edge + (m + 0.5) * near); a.ez = ROW_Z - 0.5 + m * 0.1; a.turn = -side * 0.18; a.grow = 1;
      a.drop = n < 6 ? 66 : alone ? (Math.round(Math.abs(a.ex) / 2) % 2 ? 38 : 84) : m % 2 ? 84 : 38; // both rows clear of the white frame
    });
    return won.map((a) => v.player(a.id).name);
  }
  function nameSize(a: Actor) { return a.won && champs < 4 ? 36 : 30; }
  /** How far the last picture has come together. */
  function risen() { return ease.inOutCubic(clamp((over - 0.1) / 0.7, 0, 1)); }
  function party(a: Actor, dt: number) {
    const me = a.won, u = risen();
    a.root.visible = true; dress(a, me ? 4 : [1, 2, 3, 5][a.i % 4]!); a.soot = damp(a.soot, 0, 2, dt); a.rig.tint('#2b2230', a.soot);
    a.root.position.set(a.px + (a.ex - a.px) * u, me ? Math.sin(u * Math.PI) * 2.2 + STAND * u : 0, ROW_Z + (a.ez - ROW_Z) * u);
    a.face = dampAngle(a.face, a.turn, 8, dt); a.rig.group.rotation.y = a.face; a.rig.group.scale.setScalar(a.size * (1 + (a.grow - 1) * u));
    a.rig.play(u < 1 && me ? 'jump' : me ? 'cheer' : (['star', 'cheer', 'armsup', 'point'] as const)[a.i % 4]!); a.rig.mood('happy');
  }
  function ending() {
    if (over > 1.5 && snap === 0 && !shutter) { shutter = true; snap = 1; v.sfx('camera'); v.sfx('cheer_big', { vol: 0.6 }); for (const s of [-1, 1]) kit.fx.burst({ x: s * (n > 5 ? 8.5 : 6.5), y: 4.5, z: ROW_Z }, { n: 34, kind: 'confetti', speed: 5, up: 1.2, size: 0.28, life: 3 }); }
    // One winner is named in the caption; several have their names on the presents, so that everybody can tell who is who.
    if (over > 0.9) for (const a of actors) {
      if (a.won && champs < 2) continue;
      const q = v.project(a.won ? { x: a.ex, y: a.drop, z: ROW_FRONT + 0.97 } : { x: a.root.position.x, y: -0.1, z: a.root.position.z });
      v.tag(a.id, clamp(q.x, 42 + a.half, 1878 - a.half), q.y + (a.won ? 27 : a.drop), { size: nameSize(a), fixed: true });
    }
    if (!shutter) return;
    // The print: a white frame slides in around the party.
    const u = ease.outCubic(clamp((over - 1.55) / 0.4, 0, 1)), e = 34 * u, foot = 168 * u;
    g.fillStyle = PAPER; g.fillRect(0, 90, e, 990); g.fillRect(1920 - e, 90, e, 990); g.fillRect(0, 90, 1920, e); g.fillRect(0, 1080 - foot, 1920, foot);
    displayText(g, title, 960, 1080 - foot + 66, { size: 88, fill: INK, outline: null, depth: 0, maxW: 1700 });
    g.fillStyle = '#8a5a6a'; g.font = font(42); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(stats, 960, 1080 - foot + 132);
  }
});
