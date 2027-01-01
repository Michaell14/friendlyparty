/** The costume: head, neck, one barrel per person, and bellows in between that stretch when somebody is late. */
import type { Mood, Pose } from '@/characters/paint';
import { mix, pattern, shade, Spring, texture, withAlpha, type G } from '@/engine/draw2d';
import type { View2D } from '@/engine/view';
import { clamp, clamp01, damp, TAU } from '@/shared/math';
import type { PlayerInfo } from '@/shared/types';
import { spanFor } from './course';
import { cloth } from './field';
import type { Horse } from './logic';
import { button, felt, patch, put, running, SEAM, sprite } from './sewing';

/** Middle of the body above the grass, half its height, and how tall a rider is. */
const BODY = 140, HALF = 56;
/** A single jump is drawn a fifth lower than the rules have it, so that no head ends up behind the score strip. */
const shown = (h: Horse, alt: number) => (alt > 0 && !h.leap ? alt * 0.8 : alt);
export const RIDER = 226;
const HEAD = 0.86;

function tailor(color: string, mane: string, riders: readonly PlayerInfo[]) {
  const light = shade(color, 0.42);
  const barrel = (end: -1 | 0 | 1) => sprite(260, 170, 130, 85, (g) => {
    const p = new Path2D();
    if (end < 0) { p.moveTo(74, -HALF); p.lineTo(-40, -HALF - 3); p.bezierCurveTo(-96, -HALF - 6, -112, -20, -106, 12); p.bezierCurveTo(-100, 46, -70, HALF + 4, -30, HALF + 2); p.lineTo(74, HALF); } else if (end > 0) { p.moveTo(-74, -HALF); p.lineTo(40, -HALF - 6); p.bezierCurveTo(96, -HALF - 12, 112, -6, 100, 26); p.bezierCurveTo(88, HALF + 2, 60, HALF + 4, 30, HALF + 2); p.lineTo(-74, HALF); } else p.roundRect(-74, -HALF, 148, HALF * 2, 24);
    p.closePath();
    patch(g, p, color, { light: [-62, 76] });
    g.save(); g.clip(p); g.globalAlpha = 0.85; const belly = new Path2D(); belly.ellipse(0, 64, 118, 30, 0, 0, TAU); felt(g, light); g.fill(belly); g.globalAlpha = 1; running(g, belly, withAlpha('#fff6e4', 0.8), 3, 8, 8); g.restore();
    if (end) { const s = new Path2D(); s.ellipse(end * 78, -14, 20, 16, end * 0.5, 0, TAU); patch(g, s, shade(color, -0.24), { line: 0, thread: withAlpha('#fff6e4', 0.65), scale: 0.4 }); }
    zipper(g, end < 0 ? -84 : -74, 74 + (end > 0 ? 8 : 0), 32, 32);
    if (end > 0) { g.fillStyle = SEAM; g.beginPath(); g.roundRect(74, 24, 22, 16, 5); g.fill(); g.fillStyle = '#d5dae3'; g.beginPath(); g.roundRect(77, 27, 16, 10, 3); g.fill(); g.lineWidth = 7; g.strokeStyle = SEAM; g.beginPath(); g.moveTo(88, 38); g.lineTo(91, 56); g.stroke(); g.lineWidth = 3.4; g.strokeStyle = '#d5dae3'; g.stroke(); }
    // Knitted cuff around whoever is inside.
    const cuff = new Path2D(); cuff.roundRect(-58, -HALF - 11, 116, 23, 11); patch(g, cuff, light, { line: 7, kind: 'knit', scale: 0.24, thread: null });
  });
  const hole = sprite(140, 50, 70, 25, (g) => { g.beginPath(); g.ellipse(0, 0, 55, 15, 0, 0, TAU); g.fillStyle = SEAM; g.fill(); g.lineWidth = 7; g.strokeStyle = SEAM; g.stroke(); });
  const skull = sprite(330, 270, 90, 170, (g) => {
    ear(g, 20, -88, 0.42, shade(color, -0.12)); eye(g, 78, -74, 21);
    const p = new Path2D(); p.moveTo(-34, 14); p.bezierCurveTo(-46, -46, -24, -96, 28, -98); p.bezierCurveTo(74, -98, 92, -62, 136, -54); p.bezierCurveTo(196, -50, 218, -26, 212, 4); p.bezierCurveTo(208, 28, 190, 30, 160, 28); p.lineTo(66, 26); p.bezierCurveTo(48, 50, 0, 56, -34, 14); p.closePath();
    // Teeth hang from under the lip, so they are cut first.
    for (let i = 0; i < 6; i++) tooth(g, 104 + i * 17, 16, 14.5, 30 - (i % 2) * 2, i);
    patch(g, p, color, { light: [-100, 60] });
    g.save(); g.clip(p); const m = new Path2D(); m.ellipse(196, -8, 58, 50, 0.2, 0, TAU); felt(g, light); g.fill(m); running(g, m, withAlpha('#fff6e4', 0.85), 3, 8, 8); g.restore();
    g.fillStyle = SEAM; g.beginPath(); g.ellipse(190, -24, 9, 12, 0.5, 0, TAU); g.fill();
    // Bridle.
    g.lineCap = 'round'; for (const [c, w] of [[SEAM, 19], ['#d8433f', 11]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(132, -50); g.quadraticCurveTo(142, -14, 128, 22); g.moveTo(128, -14); g.quadraticCurveTo(70, 4, 16, -10); g.moveTo(16, -10); g.quadraticCurveTo(0, -46, 18, -92); g.stroke(); }
    button(g, 130, -14, 13, '#ffd23f'); button(g, 16, -8, 15, '#ffd23f');
    ear(g, -8, -86, -0.12, color);
  });
  const jaw = sprite(250, 110, 60, 40, (g) => {
    const p = new Path2D(); p.moveTo(-30, -14); p.lineTo(108, 2); p.bezierCurveTo(140, 2, 146, 26, 118, 34); p.bezierCurveTo(70, 44, 8, 40, -26, 22); p.closePath();
    for (let i = 0; i < 5; i++) tooth(g, 42 + i * 17, -21, 14.5, 32, i + 3);
    patch(g, p, shade(color, -0.1), { light: [-20, 46] });
  });
  const mouth = sprite(200, 90, 20, 20, (g) => { g.fillStyle = '#8f2440'; g.strokeStyle = SEAM; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(136, 6); g.quadraticCurveTo(120, 52, 10, 34); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#ff8a9a'; g.beginPath(); g.ellipse(80, 30, 46, 14, 0.05, 0, TAU); g.fill(); });
  return {
    color, mane, light, dark: shade(color, -0.3), rump: barrel(-1), mid: barrel(0), chest: barrel(1), hole, skull, jaw, mouth, cloths: riders.map(cloth),
    ball: sprite(60, 60, 30, 30, (g) => eye(g, 0, 0, 25)),
    hooves: riders.map((r) => sprite(70, 60, 32, 44, (g) => {
      const sock = new Path2D(); sock.roundRect(-16, -40, 32, 24, 7); patch(g, sock, r.color, { line: 6, kind: 'knit', scale: 0.2, thread: null });
      const p = new Path2D(); p.moveTo(-17, -20); p.lineTo(17, -20); p.quadraticCurveTo(32, -8, 30, 2); p.lineTo(-20, 2); p.closePath(); patch(g, p, '#b9743e', { line: 6, thread: null, light: [-22, 8] });
      g.lineWidth = 3; g.strokeStyle = withAlpha(SEAM, 0.4); g.beginPath(); g.moveTo(-14, -8); g.quadraticCurveTo(8, -13, 24, -6); g.stroke();
    })),
    rosette: sprite(80, 100, 40, 36, (g) => { for (const s of [-1, 1]) { const p = new Path2D(); p.moveTo(-4, 8); p.lineTo(s * 26 - 9, 52); p.lineTo(s * 26, 44); p.lineTo(s * 26 + 9, 52); p.lineTo(10, 8); p.closePath(); patch(g, p, '#3f9fc4', { line: 5, thread: null, scale: 0.3 }); } const r = new Path2D(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, d = i % 2 ? 24 : 30; if (i) r.lineTo(Math.cos(a) * d, Math.sin(a) * d); else r.moveTo(d, 0); } patch(g, r, '#3f9fc4', { line: 5, thread: null, scale: 0.3 }); button(g, 0, 0, 15, '#fff6e4', '#3f9fc4'); }),
  };
}
function ear(g: G, x: number, y: number, rot: number, color: string) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const p = new Path2D(); p.moveTo(-17, 10); p.bezierCurveTo(-26, -24, -10, -50, 2, -62); p.bezierCurveTo(16, -46, 26, -20, 17, 10); p.closePath(); patch(g, p, color, { line: 7 });
  const q = new Path2D(); q.moveTo(-8, 4); q.quadraticCurveTo(-10, -26, 2, -42); q.quadraticCurveTo(12, -22, 8, 4); q.closePath(); g.fillStyle = '#f2a0a8'; g.fill(q);
  g.restore();
}
function eye(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#fffdf2'; g.fill(); g.lineWidth = 6; g.strokeStyle = SEAM; g.stroke(); g.beginPath(); g.arc(x, y, r - 4, Math.PI * 0.15, Math.PI * 0.85); g.lineWidth = 3; g.strokeStyle = 'rgba(64,36,63,.18)'; g.stroke(); }
function tooth(g: G, x: number, y: number, w: number, h: number, i: number) {
  const p = new Path2D(); p.roundRect(x, y, w, h, 4); g.lineWidth = 5; g.strokeStyle = SEAM; g.stroke(p);
  g.save(); g.clip(p); g.fillStyle = pattern(g, texture('wood', { color: mix('#e8b878', '#f4d5a2', (i % 3) / 2) }), { scale: 0.3, rot: Math.PI / 2, x: i * 31 }); g.fill(p); g.restore();
}
function zipper(g: G, x1: number, x2: number, y1: number, y2: number) {
  g.lineCap = 'butt'; g.strokeStyle = SEAM; g.lineWidth = 13; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.setLineDash([4.5, 4.5]); g.strokeStyle = '#d5dae3'; g.lineWidth = 9; g.stroke(); g.setLineDash([]);
}

/** Springs of one pair: how far it is dragged along, how it leans, and how the rider bounces. */
interface Body { pull: Spring; tilt: Spring; ride: Spring; x: number; y: number; shock: number; joy: number }

export function costume(v: View2D, side: 0 | 1, riders: readonly PlayerInfo[]) {
  const n = riders.length, span = spanFor(Math.max(...v.teams.map((t) => t.length)));
  const art = tailor(side ? v.meta.color2 : v.meta.color, side ? '#ffc9d8' : '#6b3a2a', riders);
  const bodies: Body[] = riders.map(() => ({ pull: new Spring(0, 2.3, 0.3), tilt: new Spring(0, 2.6, 0.35), ride: new Spring(0, 3.4, 0.45), x: 0, y: 0, shock: 0, joy: 0 }));
  const head = { x: new Spring(0, 2.2, 0.4), y: new Spring(0, 2.4, 0.4), r: new Spring(0, 2.2, 0.38), open: 0, stretch: new Spring(0, 1.7, 0.35), look: 0 };
  let phase = side * 1.3, speed = 0, last = 0, rosettes = 0;
  const step = (x: number, y: number, hx: number, hy: number, k: number, near: boolean) => {
    // Hip, knee, hoof.
    const kx = (hx + x) / 2 + 9, ky = (hy + y - 22) / 2;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(kx, ky, x, y - 26);
    g.strokeStyle = SEAM; g.lineWidth = 39; g.stroke(); g.strokeStyle = near ? art.color : art.dark; g.lineWidth = 29; g.stroke();
    if (near) { g.strokeStyle = withAlpha('#ffffff', 0.16); g.lineWidth = 6; g.beginPath(); g.moveTo(hx - 7, hy); g.quadraticCurveTo(kx - 8, ky, x - 7, y - 30); g.stroke(); }
    put(g, art.hooves[k]!, x, y);
  };
  const { g } = v;

  return {
    bodies, art,
    /** Somebody hung on the fence: that part is dragged along, the neighbours follow. */
    drag(k: number, dir: number) { bodies.forEach((b, i) => { const d = Math.abs(i - k); b.pull.kick(dir * [3100, 850, 260, 90][d]!); if (!d) { b.tilt.kick(dir * 11); b.ride.kick(-420); b.shock = 0.9; } }); head.r.kick(5); head.open = 1; },
    joy(k: number) { bodies[k]!.joy = 0.45; },
    fright(k: number) { bodies[k]!.shock = 1.4; },
    launch(sec: number) { head.stretch.kick(1.2); head.open = 0.8; bodies.forEach((b) => (b.joy = sec)); rosettes = Math.min(4, rosettes + 1); },
    land() { head.stretch.kick(-2.4); bodies.forEach((b) => b.ride.kick(-300)); head.y.kick(300); },
    neigh() { head.r.kick(-7); head.open = 1; },
    /** `front` = place of the front pair on the screen, `way` = distance the ground has moved, `mood` for the finish. */
    draw(h: Horse, gy: number, front: number, way: number, dt: number, mood: 'race' | 'won' | 'lost') {
      const t = v.clock, back = h.leg === 1, moved = clamp(way - last, -120, 120);
      last = way;
      const now = dt > 0 ? moved / dt : 0, was = speed;
      speed = damp(speed, now, 9, dt);
      const beat = Math.floor(phase / Math.PI);
      phase += moved / 47;
      if (Math.floor(phase / Math.PI) !== beat && !h.leap) v.sfx('step', { vol: 0.13, rate: side ? 0.85 : 1.05 });
      const amp = clamp01(Math.abs(speed) / 260), push = dt > 0 ? clamp((speed - was) / dt / 5200, -0.16, 0.18) : 0;
      // Speeding up pulls the costume out like an accordion, braking folds it. Over the water it flies long and flat.
      const stretch = head.stretch.step((h.leap ? 0.13 : 0) + (back ? -push : push), dt);
      const dance = mood === 'won' ? Math.sin(t * 9) : 0;
      for (let k = 0; k < n; k++) {
        const b = bodies[k]!, leg = h.legs[k]!, ph = phase + k * 2.1, bob = mood === 'won' ? Math.max(0, Math.sin(t * 9 - k * 0.9)) * 24 : -Math.abs(Math.sin(ph)) * 7 * amp;
        b.shock = Math.max(0, b.shock - dt); b.joy = Math.max(0, b.joy - dt);
        b.x = front - k * span + ((n - 1) / 2 - k) * span * stretch + b.pull.step(0, dt);
        b.y = gy - BODY - shown(h, leg.alt) + (mood === 'won' ? -bob : bob);
        b.tilt.step(0, dt); b.ride.step(shown(h, leg.alt) * 0.3, dt);
      }
      // Shadow.
      g.fillStyle = withAlpha(SEAM, 0.22);
      for (let k = 0; k < n; k++) { const a = clamp01(1 - h.legs[k]!.alt / 220); if (h.legs[k]!.alt < -8) continue; g.beginPath(); g.ellipse(bodies[k]!.x, gy + 5, 70 * a, 11 * a, 0, 0, TAU); g.fill(); }

      const feet = (near: boolean) => {
        for (let k = 0; k < n; k++) {
          const b = bodies[k]!, leg = h.legs[k]!, ph = phase + k * 2.1 + (near ? 0 : Math.PI), hx = b.x + (near ? -9 : 17), hy = b.y + HALF - 12;
          if (leg.s === 3 && leg.alt < -24) continue; // under water
          let fx = Math.cos(ph) * 46 * amp, fy = Math.max(0, -Math.sin(ph)) * 32 * amp;
          if (leg.s === 1) { const up = clamp01(leg.alt / 60); fx = (near ? 36 : -30) * up + fx * (1 - up); fy = shown(h, leg.alt) + (near ? 40 : 50) * up + fy * (1 - up); } else if (leg.s === 2) { fx = Math.sin(t * 17 + k + (near ? 0 : 2.4)) * 40; fy = 16 + Math.cos(t * 14 + (near ? 0 : 2)) * 18; } else if (leg.s === 3) { fx = Math.sin(t * 11 + (near ? 0 : 3)) * 26; fy = leg.alt; } else if (mood === 'won') { fy = Math.max(0, Math.sin(t * 9 - k * 0.9 + (near ? 0 : 1.6))) * 34; fx = near ? 12 : -8; }
          step(hx + fx, gy - fy, hx, hy, k, near);
        }
      };
      feet(false);
      tail(bodies[n - 1]!, stretch);

      for (let k = 0; k < n; k++) {
        const b = bodies[k]!, leg = h.legs[k]!, face = back && mood === 'race' ? -1 : 1;
        put(g, art.hole, b.x, b.y - HALF - 4);
        let pose: Pose = amp > 0.3 ? 'run' : 'idle', m: Mood | undefined;
        if (mood === 'won') pose = 'cheer'; else if (mood === 'lost') pose = k % 2 ? 'shrug' : 'sad';
        else if (leg.s === 3) { pose = 'fall'; m = 'shock'; } else if (b.shock > 0) pose = b.shock > 0.5 ? 'hit' : 'dizzy'; else if (h.leap) pose = 'cheer'; else if (leg.s === 1) pose = 'jump'; else if (b.joy > 0) m = 'happy'; else if (back && h.st === 'run') m = (k + side) % 2 ? 'focus' : undefined;
        g.save(); g.beginPath(); g.rect(b.x - 200, -400, 400, 400 + b.y - HALF + 2); g.clip();
        v.char(riders[k]!.id, { x: b.x - (k ? 0 : 14), y: b.y - HALF + 62 - b.ride.x, h: RIDER, pose, mood: m, face, lean: b.tilt.x * 0.4 + (back ? -0.04 : 0.05) * amp, squash: 1 + clamp(b.ride.v / 5200, -0.12, 0.12) });
        g.restore();
      }
      for (let k = n - 1; k > 0; k--) bellows(bodies[k]!, bodies[k - 1]!);
      for (let k = n - 1; k >= 0; k--) {
        const b = bodies[k]!, lean = (k > 0 ? bodies[k - 1]!.y - b.y : 0) + (k < n - 1 ? b.y - bodies[k + 1]!.y : 0);
        g.save(); g.translate(b.x, b.y); g.rotate(clamp(lean / span / 2.2, -0.2, 0.2) + b.tilt.x);
        put(g, k === 0 ? art.chest : k === n - 1 ? art.rump : art.mid, 0, 0); put(g, art.cloths[k]!, 0, 0);
        g.restore();
      }
      feet(true);
      face(h, bodies[0]!, stretch, amp, back, dance, mood, dt);
    },
  };

  function bellows(l: Body, r: Body) {
    const a = l.x + 58, b = r.x - 58, gap = b - a, rest = span - 116, folds = Math.max(4, Math.round(rest / 22)), tight = clamp(1 - gap / rest, -0.8, 0.6);
    if (gap < 6) return;
    const puff = 7 + tight * 16, hump = tight > 0 ? tight * 42 : 0;
    const x = (i: number) => a + (gap * i) / folds, arch = (i: number) => Math.sin((i / folds) * Math.PI) * hump, y = (i: number) => l.y + ((r.y - l.y) * i) / folds;
    const edge = (i: number) => (i % 2 ? puff : -puff * 0.5);
    g.beginPath(); g.moveTo(x(0) - 8, y(0) - HALF + 8);
    for (let i = 0; i <= folds; i++) g.lineTo(x(i), y(i) - HALF + 9 - edge(i) - arch(i));
    for (let i = folds; i >= 0; i--) g.lineTo(x(i), y(i) + HALF - 10 + edge(i) - arch(i) * 0.4);
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = SEAM; g.stroke();
    for (let i = 0; i < folds; i++) {
      g.fillStyle = i % 2 ? shade(art.color, -0.2) : shade(art.color, 0.16);
      g.beginPath(); g.moveTo(x(i) - 0.6, y(i) - HALF + 9 - edge(i) - arch(i)); g.lineTo(x(i + 1) + 0.6, y(i + 1) - HALF + 9 - edge(i + 1) - arch(i + 1)); g.lineTo(x(i + 1) + 0.6, y(i + 1) + HALF - 10 + edge(i + 1) - arch(i + 1) * 0.4); g.lineTo(x(i) - 0.6, y(i) + HALF - 10 + edge(i) - arch(i) * 0.4); g.closePath(); g.fill();
    }
    zipper(g, a - 4, b + 4, l.y + 32, r.y + 32);
  }

  function tail(b: Body, stretch: number) {
    const x = b.x - 96, y = b.y - 34, t = v.clock;
    g.lineCap = 'round';
    for (const [c, w] of [[SEAM, 17], [art.mane, 11]] as const) for (let i = 0; i < 5; i++) {
      const sway = Math.sin(t * 6 + i * 0.7) * 12, fly = clamp(speed / 900, -1, 1) * 26 + stretch * 60;
      g.strokeStyle = c === SEAM ? c : shade(c, (i % 3) * 0.14); g.lineWidth = w; g.beginPath(); g.moveTo(x + 8, y); g.bezierCurveTo(x - 26 - fly * 0.4, y - 26 + i * 5, x - 40 - fly + i * 3, y + 24, x - 22 - fly * 1.1 - i * 5 + sway * 0.6, y + 56 + i * 9 - Math.abs(fly) * 0.8); g.stroke();
    }
    g.fillStyle = SEAM; g.beginPath(); g.arc(x + 6, y, 14, 0, TAU); g.fill(); g.fillStyle = '#d8433f'; g.beginPath(); g.arc(x + 6, y, 9, 0, TAU); g.fill();
  }

  function face(h: Horse, b: Body, stretch: number, amp: number, back: boolean, dance: number, mood: string, dt: number) {
    const t = v.clock, leg = h.legs[0]!, wet = leg.s === 3;
    head.open = Math.max(0, head.open - dt * 1.3);
    const hx = b.x + 148 + stretch * 120 + head.x.step(0, dt), hy = b.y - 104 + head.y.step(Math.sin(phase - 0.7) * 9 * amp + (h.leap ? -12 : 0) + (mood === 'lost' ? 40 : 0) - dance * 12, dt);
    const rot = head.r.step((h.leap ? -0.24 : Math.sin(phase - 1.2) * 0.07 * amp) + (mood === 'lost' ? 0.32 : 0) + (mood === 'won' ? -0.12 : 0) + (h.st === 'wait' && h.leg === 0 ? Math.sin(t * 2.4 + side) * 0.09 : 0), dt);
    // Neck.
    g.beginPath(); g.moveTo(b.x + 58, b.y - HALF + 2); g.quadraticCurveTo(b.x + 88, b.y - 92, hx - 30, hy - 40); g.lineTo(hx + 40, hy + 26); g.quadraticCurveTo(b.x + 146, b.y - 20, b.x + 102, b.y + 36); g.quadraticCurveTo(b.x + 74, b.y + 10, b.x + 58, b.y - HALF + 2); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = SEAM; g.stroke(); g.fillStyle = pattern(g, texture('felt', { color: art.color }), { scale: 0.6, x: hx, y: hy }); g.fill();
    // Rosettes for the ditches.
    for (let i = 0; i < rosettes; i++) { g.save(); g.translate(b.x + 94 + (i % 2) * 34, b.y - 26 + Math.floor(i / 2) * 38 - (i % 2) * 30); g.rotate(0.1 + Math.sin(t * 5 + i) * 0.08 * (0.4 + amp)); g.scale(0.72, 0.72); put(g, art.rosette, 0, 0); g.restore(); }
    // Mane: thick wool, from the ears down the neck.
    g.lineCap = 'round';
    for (const [c, w] of [[SEAM, 21], [art.mane, 14]] as const) for (let i = 0; i < 6; i++) {
      const u = i / 5, x = hx - 24 + (b.x + 66 - (hx - 24)) * u, y = hy - 62 + (b.y - HALF + 2 - (hy - 62)) * u, fly = clamp(speed / 900, -1, 1) * 24 + Math.sin(t * 7 + i * 0.9) * 7 * (0.35 + amp);
      g.strokeStyle = c === SEAM ? c : shade(c, (i % 2) * 0.16); g.lineWidth = w; g.beginPath(); g.moveTo(x + 6, y); g.quadraticCurveTo(x - 24 - fly * 0.4, y - 8, x - 30 - fly, y + 30 - Math.abs(fly) * 0.3); g.stroke();
    }
    g.save(); g.translate(hx, hy); g.rotate(rot); g.scale(HEAD, HEAD);
    const open = Math.max(head.open > 0.05 ? 0.34 : 0, h.leap ? 0.3 : 0, wet ? 0.45 : 0, mood === 'won' ? 0.2 + dance * 0.12 : 0, amp * (0.05 + Math.max(0, Math.sin(phase)) * 0.07));
    g.save(); g.translate(60, 16); g.rotate(open * 0.5); put(g, art.mouth, 0, 0); g.rotate(open * 0.5); put(g, art.jaw, 0, 6); g.restore();
    put(g, art.skull, 0, 0);
    // Button eyes that roll about.
    head.look = damp(head.look, back ? -1 : 0.7, 6, dt);
    const wild = open > 0.28, px = wild ? Math.cos(t * 9) * 8 : head.look * 9, py = wild ? Math.sin(t * 9) * 8 : 2 + Math.sin(phase) * 3 * amp;
    pupil(78 + px * 0.8, -74 + py * 0.8, 9); put(g, art.ball, 44, -62); pupil(44 + px, -62 + py, 11);
    if (mood === 'lost') { g.fillStyle = art.dark; g.beginPath(); g.arc(44, -62, 28, Math.PI, 0); g.fill(); }
    // Fringe.
    for (const [c, w] of [[SEAM, 18], [art.mane, 11.5]] as const) for (let i = 0; i < 4; i++) { g.strokeStyle = c === SEAM ? c : shade(c, (i % 2) * 0.16); g.lineWidth = w; g.beginPath(); g.moveTo(4 + i * 5, -96); g.quadraticCurveTo(24 + i * 9, -112 - i * 3 + Math.sin(phase + i) * 4 * amp, 42 + i * 13, -94 + i * 2 + Math.cos(phase + i) * 5 * amp); g.stroke(); }
    g.restore();
  }
  function pupil(x: number, y: number, r: number) { g.fillStyle = SEAM; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU); g.fill(); }
}
export type Costume = ReturnType<typeof costume>;
