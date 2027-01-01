import * as THREE from 'three';
import { textWidth } from '@/engine/draw2d';
import { defineView3D } from '@/engine/view';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildCity, buildTraffic, DEEP, SKINS } from './city';
import { BALL_STREAK, DROP, FIXED, GOLD, HANG, LOBBY, LOBBY_H, NEXT, REPAIR, roofY, slabX, STOREY, storeys, swing, WIDE, type State, type Tower } from './logic';

const CAP = 80, WIN = 6, BITS = 28, FOV = 36, REACH = 11;
const CHAMPION = { size: 44 }, OTHERS = { size: 32 };

interface Actor {
  id: Pid; color: string; lane: number;
  rig: ReturnType<import('@/engine/view').View3D['char']>;
  crane: THREE.Group; balloon: THREE.Object3D;
  floors: number[] | null; built: number; bounce: number;
  x: number; y: number; hopX: number; hopY: number; st: Tower['st']; happy: number; sx: number; /** where the slab was on screen when it was let go */ letGo: number; z: number; roof: number;
}
interface Bit { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; rz: number; wx: number; wz: number; w: number; h: number; c: string }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length;
  const far = swing(n), gap = n > 6 ? 3.25 : n > 4 ? 3.6 : 4, half = ((n - 1) * gap) / 2;
  kit.env('day', { top: '#2a93f0', bottom: '#d6f3ff', fog: '#c9eeff', fogNear: 34, fogFar: 120, horizon: 'none', below: 'none', clouds: false, shadowArea: 17, ground: -50, sun: [-0.45, 0.9, 0.75], sunPower: 1.05, ambient: 1.12 });
  const evening = buildCity(kit, scene, half);
  let gold = 0, tie = '', ended = 0, best: Pid | null = null;
  const traffic = buildTraffic(kit, scene);

  /* ---- everything made of floors ---- */
  const wall = kit.geo.box(1, 1, DEEP, 0.001), slab = kit.geo.box(1, 0.13, DEEP + 0.2, 0.001), pane = kit.geo.box(1, 1, 0.08, 0.001);
  const walls = kit.pool(wall, '#ffffff', n * CAP), ledges = kit.pool(slab, '#ffffff', n * CAP), panes = kit.pool(pane, '#ffffff', n * CAP * WIN, { cast: false });
  const hangWall = kit.pool(wall, '#ffffff', n), hangLedge = kit.pool(slab, '#ffffff', n), hangPane = kit.pool(pane, '#ffffff', n * WIN, { cast: false });
  const bitPool = kit.pool(kit.geo.box(1, 1, DEEP * 0.96, 0.001), '#ffffff', BITS);
  const bits: Bit[] = Array.from({ length: BITS }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, w: 1, h: STOREY, c: '#fff' }));
  let nextBit = 0;

  const skinOf = (storey: number) => SKINS[Math.min(SKINS.length - 1, Math.floor(storey / 10))]!;
  const wallColor = (kind: number, storey: number) => (kind === GOLD ? '#ffc928' : kind === FIXED ? '#ffb030' : skinOf(storey).wall[storey % 2]!);
  const fat = v.players.map((p) => p.color);
  /** Every other tower stands a step further back, so swinging floors pass in front of each other instead of through. */
  const depth = v.players.map((_, i) => (n > 4 ? (i % 2 ? -0.4 : 0.4) : 0));

  /** One floor into three pools: walls, the ledge in the player's colour, windows that stay on a grid however much was cut off. */
  function putFloor(W: typeof walls, L: typeof walls, P: typeof walls, at: number, lane: number, who: number, cx: number, w: number, y: number, tall: number, kind: number, storey: number, sq = 1, rz = 0) {
    const x = lane + cx, sx = w * (2 - sq), k = skinOf(storey), hgt = tall * sq, z = depth[who]!;
    W.set(at, x, y + hgt / 2, z, { s: [sx, hgt, 1], color: kind === LOBBY ? '#fff1dc' : wallColor(kind, storey), rz });
    L.set(at, x, y + hgt - 0.03, z, { s: [sx + 0.16, 1, 1], color: kind === GOLD ? '#fff3b0' : fat[who]!, rz });
    let j = 0;
    const [ww, wh] = kind === LOBBY ? [0.5, 0.62] : k.size, step = kind === LOBBY ? 0.75 : k.gap, rows = kind === GOLD ? 2 : 1;
    const cols = Math.min(rows === 2 ? 3 : WIN, Math.floor((w - 0.14) / step));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols && j < WIN; c++) {
      const ox = (c - (cols - 1) / 2) * step, lit = ((storey * 7 + c * 5 + who * 3) % 11) < 8;
      P.set(at * WIN + j++, x + ox, y + hgt * (rows === 2 ? 0.27 + r * 0.44 : 0.46), z + DEEP / 2 + 0.01, { s: [ww, wh * sq, 1], color: kind === LOBBY ? '#5fb8e8' : kind === GOLD ? '#fff8d8' : kind === FIXED ? '#4a3a52' : lit ? k.win : k.wall[1]! });
    }
    for (; j < WIN; j++) P.hide(at * WIN + j);
  }

  function toss(x: number, y: number, w: number, tall: number, c: string, vx: number, vy: number, vz: number) {
    const b = bits[nextBit++ % BITS]!;
    Object.assign(b, { on: true, x, y, z: 0, vx, vy, vz, rx: 0, rz: 0, wx: v.rng.range(-3, 3) + vz * 0.5, wz: -vx * 1.1 - Math.sign(vx) * 1.2, w, h: tall, c });
  }

  /* ---- players ---- */
  const size = n > 6 ? 1.62 : n > 4 ? 1.75 : 1.9;
  const actors: Actor[] = v.players.map((p, i) => {
    const lane = -half + i * gap, rig = v.char(p.id), crane = new THREE.Group();
    rig.group.scale.setScalar(size / Math.max(1.55, rig.height)); scene.add(rig.group, crane);
    for (const s of [-1, 1]) kit.box(0.05, 16, 0.05, '#4a4f86', { parent: crane, x: s, y: 8, round: 0.001, kind: 'flat', cast: false });
    for (const s of [-1, 1]) kit.box(0.2, 0.2, DEEP + 0.36, '#ffcf3a', { parent: crane, x: s, y: 0.05, round: 0.001, cast: false });
    const balloon = kit.prop('balloon', { color: p.color, scale: 0.9, y: 1.2 });
    balloon.visible = false;
    kit.box(WIDE + 0.75, 0.24, DEEP + 0.8, p.color, { x: lane, y: 0.1, z: depth[i]!, round: 0.001 });
    return { id: p.id, color: p.color, lane, rig, crane, balloon, floors: null, built: 0, bounce: 0, x: lane, y: 3, hopX: lane, hopY: LOBBY_H, st: 'swing', happy: 0, sx: 0, letGo: 0, z: depth[i]!, roof: LOBBY_H };
  });
  const byId = new Map(actors.map((a, i) => [a.id, { a, i }]));
  const crown = kit.prop('crown', { scale: 0.62 });
  crown.visible = false;

  /* ---- the wrecking ball ---- */
  const ball = new THREE.Group();
  scene.add(ball);
  for (const [w, h, d] of [[1.9, 1.3, 1.3], [1.3, 1.9, 1.3], [1.3, 1.3, 1.9]] as const) kit.box(w, h, d, '#3b3f66', { parent: ball, round: 0.001 });
  for (const s of [-1, 1]) kit.box(0.3, 0.3, 0.1, '#ffffff', { parent: ball, x: s * 0.33, y: 0.2, z: 0.96, round: 0.001, cast: false }); // it looks where it is going
  for (const s of [-1, 1]) { kit.box(0.14, 0.14, 0.1, '#17122b', { parent: ball, x: s * 0.3, y: 0.17, z: 1.0, round: 0.001, cast: false }); kit.box(0.46, 0.13, 0.12, '#17122b', { parent: ball, x: s * 0.34, y: 0.42, z: 0.98, rz: -s * 0.4, round: 0.001, cast: false }); }
  kit.box(0.14, REACH + 6, 0.14, '#5a5f94', { parent: ball, y: (REACH + 6) / 2 + 0.8, round: 0.001, cast: false });
  ball.visible = false; ball.scale.setScalar(0.85);
  /** The flight being drawn. It comes in from behind the towers, so it never hides anybody's floor. */
  let swung: { a: Actor; from: Actor | null; y: number; x: number; side: number; hit: number; sec: number; off: number; done: boolean } | null = null;

  /** A small plate above the name: perfect floors on the way to the wrecking ball, which waits at the end of the row. */
  function pips(x: number, y: number, z: number, streak: number) {
    const q = v.project({ x, y, z }), g = v.g, on = streak % BALL_STREAK || BALL_STREAK, r = n > 6 ? 8 : 9, step = r * 2.8, top = Math.max(112, q.y - 52 - r * 1.8), lit = on >= 4 ? '#ff5b9a' : '#ffd94a', w = step * 4 + r * 4.6;
    g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(q.x - w / 2, top - r * 1.9, w, r * 3.8, r * 1.9); g.fill();
    for (let i = 0; i < BALL_STREAK - 1; i++) { g.fillStyle = i < on ? lit : '#4b4570'; g.beginPath(); g.arc(q.x + (i - 2) * step, top, r, 0, TAU); g.fill(); }
    const bx = q.x + step * 2, k = r * 1.25;
    g.fillStyle = on >= BALL_STREAK ? lit : on >= 3 ? '#9aa0d8' : '#5d5a8c'; g.fillRect(bx - k, top - k * 0.72, k * 2, k * 1.44); g.fillRect(bx - k * 0.72, top - k, k * 1.44, k * 2);
    g.fillStyle = '#ffffff'; for (const s of [-1, 1]) g.fillRect(bx + s * k * 0.4 - k * 0.22, top - k * 0.3, k * 0.44, k * 0.5);
  }
  /** Floor numbers at both sides of the picture, in front of everything, unless somebody's name needs the spot. */
  const marks = new Float32Array(18).fill(1);
  function ruler(dt: number) {
    const g = v.g;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '32px "Bagel Fat One", sans-serif';
    for (let k = 0; k < 9; k++) {
      const q = v.project({ x: 0, y: LOBBY_H + (k + 1) * 10 * STOREY, z: -1.35 });
      if (q.y < 130 || q.y > 1050) continue;
      for (let e = 0; e < 2; e++) {
        const a = actors[e ? n - 1 : 0]!, t = v.project({ x: a.x, y: a.y + size, z: a.z }), busy = q.y > t.y - 118 && q.y < t.y + 34 && Math.abs(t.x - (e ? 1870 : 50)) < 190, i = k * 2 + e;
        marks[i] = damp(marks[i]!, busy ? 0 : 1, 10, dt);
        if (marks[i]! < 0.03) continue;
        const x = e ? 1870 : 50;
        g.globalAlpha = marks[i]! * 0.94; g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(x - 36, q.y - 25, 72, 50, 14); g.fill();
        g.fillStyle = '#ffffff'; g.fillText(String((k + 1) * 10), x, q.y + 2);
      }
    }
    g.globalAlpha = 1;
  }
  const shield = kit.ball(1, '#bff4ff', { kind: 'flat', opacity: 0.42, cast: false, receive: false });
  shield.visible = false;

  /** What is being called out right now, as boxes: w half the width, h the height with the way it rises, till where it begins to fade. */
  let calls: { x: number; y: number; w: number; h: number; till: number }[] = [];
  /** Next line down that nobody talks across, else the next one up. */
  function room(x: number, y: number, w: number, h: number, life: number) {
    calls = calls.filter((c) => c.till > v.clock);
    const dy = [0, 45, 90, 135, -45, -90, -135, -180, -225].find((d) => y + d <= 1015 && calls.every((c) => Math.abs(c.x - x) > c.w + w + 16 || Math.abs(c.y - y - d) > (c.h + h) / 2)) ?? 0;
    calls.push({ x, y: y + dy, w, h, till: v.clock + life - 0.3 });
    return y + dy;
  }
  /** Calls are wider than a tower: they hang below the captions of every tower they reach across. They pop up a third larger than they stay, hence the room at the edge. */
  function shout(lane: number, text: string, color: string, size: number, life: number) {
    const wide = textWidth(text, size, 'Bagel Fat One') / 2, edge = wide * 1.35 + 24, x = clamp(v.project({ x: lane, y: 0, z: 1 }).x, edge, 1920 - edge);
    let y = 0;
    for (const a of actors) { const q = v.project({ x: a.lane, y: a.roof - STOREY * 3, z: 1 }); if (Math.abs(q.x - x) < wide + 90) y = Math.max(y, q.y); }
    v.fx.text(x, room(x, clamp(y + 100, 200, 1015), wide, size + 30, life), text, { color, size, life, rise: 30, tilt: 0 });
  }

  /* ---- camera ---- */
  const tan = Math.tan((FOV * Math.PI) / 360), dWide = ((n - 1) * gap + far * 2 + WIDE * 0.75 + 0.7) / (2 * tan * (16 / 9));
  let dist = dWide, focus = 0, first = true, over = false, lead: Pid | null = null, clock = 0, party: { x: number; y: number; next: number } | null = null;

  function place(s: State, dt: number) {
    let hi = 0, lo = 1e9;
    for (const t of s.towers) { const y = roofY(t.n); hi = Math.max(hi, y); lo = Math.min(lo, y); }
    const top = hi + HANG + STOREY + size + 1.05, want = clamp((top - lo + 1.4) / (2 * tan * 0.88), dWide, dWide * 1.34);
    dist = first ? want : damp(dist, want, 1.6, dt);
    const tall = 2 * tan * dist, y = Math.max(tall / 2 - 1.9, top - tall * 0.385);
    focus = first ? y : damp(focus, y, 3.6, dt);
    first = false;
    kit.cam.set([0, focus + dist * 0.13, dist], [0, focus, 0], FOV);
    kit.shadowAt(0, 0);
    return focus - tall / 2;
  }

  function rebuild(a: Actor, i: number, f: number[]) {
    const count = Math.min(CAP, f.length / 3);
    let y = 0, storey = 0;
    for (let k = 0; k < count; k++) {
      const cx = f[k * 3]!, w = f[k * 3 + 1]!, kind = f[k * 3 + 2]!, tall = kind === LOBBY ? LOBBY_H : storeys(kind) * STOREY;
      putFloor(walls, ledges, panes, i * CAP + k, a.lane, i, cx, w, y, tall, kind, storey);
      y += tall; storey += storeys(kind);
    }
    for (let k = count; k < a.built; k++) { walls.hide(i * CAP + k); ledges.hide(i * CAP + k); for (let j = 0; j < WIN; j++) panes.hide((i * CAP + k) * WIN + j); }
    a.floors = f; a.built = count;
  }

  /** The newest floors squash and settle after an impact. */
  function settle(a: Actor, i: number, dt: number) {
    a.bounce = Math.max(0, a.bounce - dt * 4.2);
    const f = a.floors!, count = a.built;
    let y = a.roof, storey = 0;
    for (let k = 1; k < count; k++) storey += storeys(f[k * 3 + 2]!);
    for (let k = count - 1; k >= Math.max(1, count - 3); k--) {
      const kind = f[k * 3 + 2]!, tall = storeys(kind) * STOREY;
      y -= tall; storey -= storeys(kind);
      const p = Math.max(0, a.bounce - (count - 1 - k) * 0.14), sq = 1 - Math.sin(p * Math.PI) * 0.2 * p;
      putFloor(walls, ledges, panes, i * CAP + k, a.lane, i, f[k * 3]!, f[k * 3 + 1]!, y, tall, kind, storey, sq);
    }
  }

  return {
    frame(s, dt) {
      const now = v.time;
      clock += dt;
      traffic(dt, clock);
      const floor = over ? -99 : place(s, dt);
      gold = damp(gold, s.gold ? 1 : 0, 0.9, dt); evening(gold, focus); ruler(dt);
      s.towers.forEach((t, i) => {
        const a = actors[i]!, f = s[`b${i}`]!, rig = a.rig;
        if (f !== a.floors) { a.roof = 0; for (let k = 0; k < f.length; k += 3) a.roof += f[k + 2] === LOBBY ? LOBBY_H : storeys(f[k + 2]!) * STOREY; rebuild(a, i, f); }
        if (a.bounce > 0) settle(a, i, dt);
        const since = now - t.at;
        if (t.st !== a.st) { a.hopX = a.x; a.hopY = a.y; a.letGo = a.sx; a.st = t.st; }
        a.happy -= dt;

        /* the slab on the crane */
        const kind = s.gold ? GOLD : 1, hang = a.roof + HANG;
        let sx = a.sx, sy = hang, show = true, lean = 0;
        if (t.st === 'swing') { sx = slabX(t, now, far); lean = clamp((slabX(t, now + 0.05, far) - sx) * 0.35, -0.09, 0.09); sy = hang + (1 - ease.outBack(clamp(since / 0.22, 0, 1))) * 1.4; } else if (t.st === 'drop') { sx = lerp(t.dx, a.letGo, Math.exp(-since * 38)); sy = hang - HANG * clamp(since / DROP, 0, 1) ** 2; } else show = false;
        a.sx = sx;
        const g = a.crane, up = t.st === 'drop' ? since * 26 : t.st === 'swing' ? 0 : 40;
        g.visible = show && t.w > 0.05;
        if (g.visible) {
          putFloor(hangWall, hangLedge, hangPane, i, a.lane, i, sx, t.w, sy, STOREY, kind, Math.max(0, t.n), 1, lean);
          g.position.set(a.lane + sx, sy + STOREY + up, a.z);
          for (let c = 0; c < 4; c++) g.children[c]!.position.x = (c % 2 ? 1 : -1) * Math.max(0.1, t.w / 2 - 0.12);
        } else { hangWall.hide(i); hangLedge.hide(i); for (let j = 0; j < WIN; j++) hangPane.hide(i * WIN + j); }

        /* whoever rides on it */
        let x = a.lane + sx, y = sy + STOREY, tilt = 0, air = false;
        a.balloon.visible = false;
        if (t.st === 'swing') {
          const u = clamp(since / 0.26, 0, 1);
          if (u < 1) { const k = ease.inOutQuad(u); x = lerp(a.hopX, x, k); y = lerp(a.hopY, y, k) + Math.sin(u * Math.PI) * 0.55; air = true; }
          tilt = -lean * 1.6;
          const close = Math.abs(sx - t.cx) < 0.3;
          rig.play(air ? 'jump' : t.w < 0.75 ? 'balance' : 'idle'); rig.mood(a.happy > 0 ? 'happy' : s.ball?.to === t.id ? 'shock' : close ? 'focus' : 'normal');
          rig.look(clamp((t.cx - sx) * 0.8, -1, 1), -0.6);
        } else if (t.st === 'drop') { rig.play('fall'); rig.mood('focus'); } else if (t.st === 'miss') {
          if (since < REPAIR - 0.95) { x = a.lane + t.dx; y = hang + STOREY - 15 * since * since + 1.5 * since; tilt = since * 4 * Math.sign(t.dx || 1); rig.play('fall'); rig.mood('shock'); } else {
            // Back up by balloon, a little embarrassed.
            const u = clamp((since - (REPAIR - 0.95)) / 0.95, 0, 1); x = a.lane; y = a.roof + (1 - ease.outQuad(u)) * 6.5; rig.play('armsup'); rig.mood('sad'); tilt = Math.sin(clock * 5) * 0.08;
            a.balloon.visible = true; a.balloon.position.set(x, y + size * 0.75, a.z); a.balloon.scale.setScalar(0.95);
          }
        } else {
          const u = t.st === 'wait' ? clamp(since / NEXT, 0, 1) : clamp(since / 0.35, 0, 1); x = a.lane + t.cx; y = a.roof;
          if (t.st === 'done') { x = lerp(a.hopX, x, u); y = lerp(a.hopY, y, u) + Math.sin(u * Math.PI) * 0.6; }
          if (!over) { rig.play(a.happy > 0 ? 'cheer' : 'land'); rig.mood(a.happy > 0 ? 'happy' : 'normal'); }
        }
        a.x = x; a.y = y;
        rig.group.position.set(x, y, a.z + 0.12); rig.group.rotation.z = damp(rig.group.rotation.z, tilt, 14, dt); rig.group.visible = y > floor - 3;
        if (!over && y > floor - 1) {
          v.tag3(t.id, { x, y: y + size + 0.22, z: a.z + 0.12 }, { size: n > 6 ? 22 : 26 });
          if (t.streak > 1 && t.st !== 'miss') pips(x, y + size + 0.22, a.z, t.streak);
        }
        if (over) { // the champion grows with the applause
          const big = best === t.id ? 1 + 0.45 * ease.outBack(clamp(ended / 0.5, 0, 1)) : 1;
          rig.group.scale.setScalar(big * size / Math.max(1.55, rig.height)); v.tag3(t.id, { x, y: y + size * big + (best === t.id ? 0.9 : 0.22), z: a.z + 0.12 }, best === t.id ? CHAMPION : OTHERS);
        }
        if (!over && a.roof + 0.4 < floor + 1.2) { // below the picture: point at them
          const q = v.project({ x: a.lane, y: floor, z: 0 });
          v.tag(t.id, q.x, 1036, { size: 26, text: `${t.n}` });
          v.g.fillStyle = a.color; v.g.beginPath(); v.g.moveTo(q.x - 16, 1044); v.g.lineTo(q.x + 16, 1044); v.g.lineTo(q.x, 1066); v.g.fill();
        }
      });
      walls.commit(); ledges.commit(); panes.commit(); hangWall.commit(); hangLedge.commit(); hangPane.commit();

      /* offcuts */
      for (let i = 0; i < BITS; i++) {
        const b = bits[i]!;
        if (!b.on) continue;
        b.vy -= 22 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.rz += b.wz * dt;
        if (b.y < -1.5) { b.on = false; bitPool.hide(i); if (b.y > -4) kit.fx.dust({ x: b.x, y: 0, z: b.z }, { n: 6, color: '#f4e6d2', size: 0.5 }); continue; }
        bitPool.set(i, b.x, b.y, b.z, { rx: b.rx, rz: b.rz, s: [b.w, b.h, 1], color: b.c });
      }
      bitPool.commit();

      /* the ball: in from behind, through the roof, up and away */
      if (s.ball && swung?.hit !== s.ball.hit) { const a = byId.get(s.ball.to)!.a, from = s.ball.from ? byId.get(s.ball.from)!.a : null; swung = { a, from, x: 0, y: from ? from.roof : a.roof, side: s.ball.side, hit: s.ball.hit, sec: s.ball.hit - now, off: 0, done: false }; }
      if (swung && !swung.done) {
        const b = swung, u = now - b.hit, k = clamp(1 + u / b.sec, 0, 1);
        let x = b.a.lane, y = 0, z = b.a.z, tip = 0;
        if (u < 0) b.y = damp(b.y, b.a.roof, 5, dt);
        if (b.from && u < 0) { // knocked back: an arc behind the skyline from one tower to the other
          const h = Math.sin(k * Math.PI), e = ease.inOutQuad(k);
          x = lerp(b.from.lane, b.a.lane, e); y = b.y - 0.4 + h * 3.6; z = lerp(b.from.z, b.a.z, e) - h * 6.5; tip = (b.a.lane - b.from.lane) * -0.05 * Math.cos(k * Math.PI);
        } else if (u < 0) { const a = 1.3 * (1 - k ** 2.2); x += Math.sin(a) * 4.2 * b.side; y = b.y - 0.4 + (1 - Math.cos(a)) * REACH * 0.62; z -= Math.sin(a) * 7.5; tip = a * 0.4 * b.side; } else { // through, and up out of the picture
          y = b.y - 0.4 + (u * 7) ** 2 * 0.24; z += Math.sin(Math.min(u * 3, 1.4)) * 2.6; tip = u * b.side;
        }
        ball.visible = true; ball.position.set(x, y, z); ball.rotation.set((z - b.a.z) * 0.05, 0, tip);
        if (u > 1) { b.done = true; ball.visible = false; }
      }
      shield.visible = !!s.ball?.safe && !over;
      if (s.ball?.safe) { const a = byId.get(s.ball.to)!.a, w = s.towers[byId.get(s.ball.to)!.i]!.w, k = 1 + Math.sin(clock * 9) * 0.05; shield.position.set(a.lane + s.towers[byId.get(s.ball.to)!.i]!.cx, a.roof - STOREY * 0.9, a.z); shield.scale.set((w * 0.62 + 0.55) * k, 1.05 * k, 1.75 * k); }

      if (over) ended += dt;
      if (party && tie && ended > 0.9) { // the photo finish, in one line under the skyline
        const g = v.g, k = ease.outBack(clamp((ended - 0.9) / 0.3, 0, 1));
        g.save(); g.font = '800 50px Gabarito, sans-serif'; const w = g.measureText(tie).width + 72;
        g.translate(960, 980); g.scale(k, k); g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(-w / 2, -45, w, 90, 24); g.fill(); g.fillStyle = '#ffd94a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tie, 0, 3); g.restore();
      }
      if (party && clock > party.next) { // fireworks until the curtain
        party.next = clock + 0.32;
        const at = { x: party.x * 0.7 + v.rng.range(-6.5, 6.5), y: party.y + v.rng.range(0.8, 3), z: -4 };
        kit.fx.burst(at, { n: 30, kind: v.rng.chance(0.5) ? 'star' : 'spark', color: [v.rng.pick(actors).color, '#ffffff'], speed: 8, size: 0.38, gravity: 3, life: 1.3 });
      }
      if (s.lead !== lead && !over) { lead = s.lead; crown.visible = !!lead; if (lead) byId.get(lead)!.a.rig.wear(crown); }
    },

    event(name, d, s) {
      const hit = d?.id ? byId.get(d.id) : undefined, a = hit?.a;
      if (name === 'land' && a) {
        const y = a.roof + (d.g ? STOREY * 2 : STOREY), x = a.lane + d.x, z = a.z, face = { x, y: y - STOREY, z: z + DEEP / 2 + 0.1 };
        a.bounce = 1; a.rig.squash(0.62);
        const q = v.project({ x, y: y - STOREY * (d.g ? 3 : 2.6), z: z + 1 }); // below the edge the next floor is aimed at
        if (d.p) {
          a.happy = d.p > 1 ? 0.5 : 0.3;
          const hot = d.p >= 5 ? '#ff5b9a' : d.p >= 3 ? '#ffd94a' : '#ffffff';
          kit.fx.ring({ x, y: y - STOREY, z }, { color: hot, to: 1.7 + Math.min(5, d.p) * 0.24, width: 0.3, life: 0.4 });
          for (const k of [-1, 1]) kit.fx.burst({ x: x + (k * d.w) / 2, y: y - STOREY / 2, z: z + 0.9 }, { n: 4 + Math.min(5, d.p) * 2, kind: d.p >= 3 ? 'star' : 'spark', color: [hot, '#ffffff'], speed: 5, size: 0.24, life: 0.5 });
          // From six towers on the row only counts: the word with a number is wider than the way to the next tower.
          const count = n > 5 && d.p > 1;
          v.fx.text(q.x, q.y, d.g ? '+2' : count ? `x${d.p}` : d.p > 1 ? `Perfect x${d.p}` : 'Perfect', { color: d.g ? '#ffd94a' : hot, size: d.g ? 60 : (count ? 44 : n > 6 ? 32 : 36) + Math.min(5, d.p) * 3, life: 0.6 });
          if (d.grow) kit.fx.burst(face, { n: 8, kind: 'smoke', color: '#fff6d8', speed: 3, size: 0.35 });
        } else {
          const from = Math.sign(d.cx - d.x);
          toss(a.lane + d.cx, y - STOREY / 2, d.cw, STOREY * 0.94, SKINS[Math.min(5, Math.floor(s.towers[hit!.i]!.n / 10))]!.wall[0], from * 1.9, 1.2, 0.7);
          kit.fx.dust({ x: a.lane + d.x + (from * d.w) / 2, y: y - STOREY, z: 0.9 }, { n: 5, color: '#ffffff', size: 0.32 });
        }
      } else if (name === 'miss' && a) {
        toss(a.lane + d.x, a.roof + STOREY / 2, d.w, STOREY * 0.94, a.color, Math.sign(d.x) * 1.1, 0, 1.6);
        const q = v.project({ x: a.lane + d.x, y: a.roof - 0.4, z: 1 });
        v.fx.text(q.x, q.y, 'Whoops', { color: '#ffffff', size: 40, life: 0.8 });
      } else if (name === 'fixed' && a) { a.bounce = 1; kit.fx.dust({ x: a.lane, y: a.roof, z: 0.6 }, { n: 10, color: '#ffe0a0', size: 0.4 }); } else if (name === 'call' && a) {
        shout(a.lane, 'STACK ATTACK!', a.color, 58, 1.2);
        kit.fx.burst({ x: a.x, y: a.y + 1, z: 0.4 }, { n: 22, kind: 'star', color: [a.color, '#ffffff'], speed: 9, size: 0.34 });
      } else if (name === 'incoming') {
        shout(byId.get(d.to)!.a.lane, d.n ? 'It’s coming back!' : 'A perfect sends it back', '#ffffff', 40, 1.3);
      } else if (name === 'safe' && a) { kit.fx.ring({ x: a.lane, y: a.roof + STOREY, z: a.z }, { color: '#bff4ff', to: 2.8, width: 0.6, life: 0.45 }); a.happy = 0.8; } else if (name === 'block' && a) {
        shout(a.lane, !d.again ? 'BLOCKED!' : d.n > 1 ? `RALLY x${d.n + 1}!` : 'RETURN TO SENDER', a.color, 58 + d.n * 8, 1.1);
        kit.fx.burst({ x: a.lane, y: a.roof + 0.4, z: 0.6 }, { n: 26, kind: 'star', color: ['#ffffff', a.color, '#ffd94a'], speed: 10, size: 0.36 });
        kit.fx.ring({ x: a.lane, y: a.roof, z: a.z }, { color: '#ffffff', to: 3.4, width: 0.5, life: 0.4 });
        kit.cam.shake(0.3, 0.25); v.fx.hitstop(0.06); a.happy = 1;
      } else if (name === 'crash') {
        const q = byId.get(d.to)!.a, y = q.roof, x = q.lane;
        let up = y + d.n * STOREY;
        for (let k = 0; k < d.gone.length; k += 3) { const tall = storeys(d.gone[k + 2]) * STOREY; up -= tall; for (const e of [-1, 1]) toss(x + d.gone[k] + (e * d.gone[k + 1]) / 4, up + tall / 2, d.gone[k + 1] / 2, tall * 0.9, SKINS[Math.min(5, Math.floor(s.towers.find((t) => t.id === d.to)!.n / 10))]!.wall[0], -d.side * 4 + e * 2, 4 + v.rng.range(0, 3), -7); }
        kit.fx.explode({ x, y: y + 0.3, z: 0.4 }, { size: 0.85, color: '#ffb070' });
        kit.fx.burst({ x, y: y + 0.4, z: 0.5 }, { n: 22, kind: 'chunk', color: ['#ffffff', '#c9d2f4', q.color], speed: 9, size: 0.3 });
        kit.cam.shake(0.7, 0.5); v.fx.hitstop(0.06);
        q.rig.squash(1.4); q.rig.flash(0.15);
        const p = v.project({ x, y: y + 1.6, z: 0 });
        v.fx.text(p.x, p.y, `-${d.n}`, { color: '#ff4438', size: 90 });
      } else if (name === 'gold') { // low in the picture, so nobody loses sight of their floor
        kit.dim(1, 4, '#fff0da');
        const y = room(960, 915, 390, 190, 2.4);
        v.fx.text(960, y - 35, 'GOLDEN HOUR', { color: '#ffd94a', size: 110, life: 2.4, rise: 20, tilt: 0 });
        v.fx.text(960, y + 55, 'Perfect floors count double', { color: '#ffffff', size: 52, life: 2.4, rise: 20, tilt: 0 });
      } else if (name === 'tie') tie = d.text;
      else if (name === 'finish') {
        over = true; ball.visible = false;
        const w = byId.get(d.winners[0])!; best = w.a.id;
        crown.visible = true; w.a.rig.wear(crown);
        actors.forEach((q, i) => { const first = d.winners.includes(q.id), t = s.towers[i]!; q.rig.look(0, 0); q.rig.play(first ? 'cheer' : t.n >= s.towers[w.i]!.n - 4 ? 'shrug' : i % 2 ? 'sad' : 'dance'); q.rig.mood(first ? 'happy' : 'normal'); });
        const x = w.a.lane + s.towers[w.i]!.cx, y = w.a.roof;
        // The whole skyline in one picture, from the lowest roof to the crown, seen from a little below.
        const lo = Math.min(...actors.map((q) => q.roof)), top = y + size * 1.45 + 2.4, span = Math.max(top - lo + 1.6, 9), back = Math.max(dWide * 0.97, span / (2 * tan * 0.84)), mid = top - 2 * tan * back * 0.41;
        kit.cam.to([x * 0.12, mid - back * 0.06, back], [x * 0.03, mid, 0], 1.6, FOV);
        party = { x, y, next: clock };
        for (const k of [-1, 1]) kit.fx.burst({ x: x + k * 1.5, y: y + 0.2, z: 0.5 }, { n: 40, kind: 'confetti', speed: 9, up: 1.5, size: 0.22 });
      }
    },
  };
});
