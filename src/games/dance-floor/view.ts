import * as THREE from 'three';
import { syncMusic } from '@/engine/audio';
import { bake, displayText, INK, mix, rand, textWidth } from '@/engine/draw2d';
import { defineView3D } from '@/engine/view';
import type { Anim } from '@/characters/model3d';
import { clamp, clamp01, damp, ease, lerp, smoothstep } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { BAR, FINALE, LANES, LEAD, STEP, timeOf, type Note } from './chart';
import { times, type State } from './logic';

// The runway: lights roll down it from the back wall and land on four pads at the front.
const LANE = 1.36, HIT = 4.5, LONG = 17.5, WIDE = LANE * 4 + 0.5;
const laneX = (l: number) => (l - 1.5) * LANE;
/** Height of the runway, `u` from 0 at the pads to 1 at the top. */
const rise = (u: number) => 0.16 + 5 * clamp01((u - 0.3) / 0.7) ** 2;
const slope = (u: number) => Math.atan2(rise(u + 0.01) - rise(u - 0.01), LONG * 0.02);
const zOf = (u: number) => HIT - LONG * u;

const DRUMS = ['tom', 'clap', 'cowbell', 'snare'] as const;
const WORDS = ['Perfect', 'Great', 'Good', 'Miss', 'Too short'], TONES = ['#ffe45c', '#7ff0c8', '#d8d2ff', '#ff8b8b', '#ffb98b'];
const GLOW = ['#ff4f9a', '#ff8a3c', '#ffb52e', '#2fd6b5', '#7a7cff'];

/** Where everybody dances: on both sides of the runway, the second row high up in the gaps of the first. */
function spots(n: number): { x: number; z: number; base: number; size: number }[] {
  const near = n <= 4 ? [[5.2, 2.2], [8.8, 0.9]] : [[4.95, 3.3], [8.05, 2.5]], far = n <= 6 ? [[7.9, -1.9]] : [[4.25, -1.9], [7.75, -2.1]];
  const size = n <= 4 ? 1.95 : 1.36, left = Math.ceil(n / 2);
  return Array.from({ length: n }, (_, i) => {
    const side = i < left ? -1 : 1, k = i < left ? left - 1 - i : i - left, row = k < 2 ? near : far, [x, z] = row[k % 2] as [number, number];
    return { x: x * side, z, base: k < 2 ? 0.3 : 3.1, size };
  });
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, calm = v.calm;
  kit.env('night', { top: '#150726', bottom: '#46154f', low: '#150726', horizon: 'none', below: 'none', stars: false, clouds: false, fogNear: 30, fogFar: 70, shadowArea: 13, sun: [0.25, 1, 0.75], sunColor: '#ffe6d0', sunPower: 1.2, ambient: 1.25 });

  // ---- Room ------------------------------------------------------------------------------------------------------
  const room = new THREE.Group(); scene.add(room);
  kit.box(46, 16, 0.5, '#2a0d3a', { y: 6, z: -16.4, kind: 'flat', cast: false, parent: room });
  for (let i = 0; i < 9; i++) kit.box(1.6, 16, 0.4, i % 2 ? '#3a1250' : '#451359', { x: -20 + i * 5, y: 6, z: -16, round: 0.2, cast: false, parent: room });
  for (const s of [-1, 1]) for (const [r, c] of [[4.4, '#7a2470'], [3.3, '#c2257a'], [2.2, '#ff8a3c'], [1.1, '#ffd23f']] as const) kit.tube(r, r, 0.3, c, { x: s * 16.2, y: 6.6, z: -15.7 + (4.4 - r) * 0.09, rx: Math.PI / 2, kind: 'flat', cast: false, segments: 40, parent: room });
  kit.box(21.4, 5.1, 0.5, '#120620', { y: 7.75, z: -15.4, round: 0.25, outline: true, cast: false, parent: room });
  kit.floor(60, 40, '#1d0a2c', { y: -0.06, z: -4, kind: 'flat', parent: room });
  for (const s of [-1, 1]) { kit.prop('speaker', { x: s * 14.2, z: -8, scale: 3.2, ry: -s * 0.35, parent: room }); kit.prop('speaker', { x: s * 14.2, y: 3.1, z: -8, scale: 2.4, ry: -s * 0.35, parent: room }); }
  kit.bake(room);
  const crowds = [-1, 1].map((s) => kit.crowd({ width: 8, rows: 3, x: s * 8.4, y: 0, z: -9.5, ry: -s * 0.25, shade: 0.55, stand: '#2b0f3c', colors: ['#c2257a', '#ff8a3c', '#2fd6b5', '#7a7cff', '#ffd23f'] }));

  // Bulb wall: carries the pulse of the party, and the odd word.
  const COLS = 56, ROWS = 11, PITCH = 0.36, bulbGeo = kit.geo.box(0.28, 0.28, 0.12, 0), unlit = kit.pool(bulbGeo, '#2a1140', COLS * ROWS, { kind: 'flat', cast: false }), bulbs = kit.pool(bulbGeo, '#ffffff', COLS * ROWS, { kind: 'glow', cast: false });
  const bulbX = (i: number) => ((i % COLS) - (COLS - 1) / 2) * PITCH, bulbY = (i: number) => 7.75 - (Math.floor(i / COLS) - (ROWS - 1) / 2) * PITCH;
  for (let i = 0; i < COLS * ROWS; i++) unlit.set(i, bulbX(i), bulbY(i), -15.1);
  unlit.commit();
  const typed = new Map<string, Uint8Array>();
  const word = (text: string) => {
    let on = typed.get(text);
    if (!on) {
      const c = bake(COLS, ROWS, (g) => { g.font = '8px "Press Start 2P"'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = '#fff'; g.fillText(text, Math.round((COLS - text.length * 8) / 2) + 0.5, 2); }), px = c.getContext('2d')!.getImageData(0, 0, COLS, ROWS).data;
      typed.set(text, (on = Uint8Array.from({ length: COLS * ROWS }, (_, i) => (px[i * 4 + 3]! > 110 ? 1 : 0))));
    }
    return on;
  };
  for (const w of ['SOLO', 'COPY!', 'DOUBLE', 'POSE!', 'ALIVE!', 'ALL IN!']) word(w);

  // Light floor.
  const TW = 1.62, tiles: { x: number; z: number; a: number; b: number }[] = [];
  for (let r = 0; r < 9; r++) for (let c = -7; c <= 7; c++) { tiles.push({ x: c * TW, z: 6.2 - r * TW, a: Math.floor(rand(r * 17 + c, 3) * 5), b: rand(r * 17 + c, 4) }); }
  const floor = kit.pool(kit.geo.box(TW - 0.08, 0.2, TW - 0.08, 0), '#ffffff', tiles.length, { kind: 'flat', cast: false, receive: true }), shine = kit.pool(kit.geo.box(TW - 0.34, 0.02, TW - 0.34, 0), '#ffffff', tiles.length, { kind: 'glow', cast: false });
  const colors = GLOW.map((c) => new THREE.Color(c)), dark = new THREE.Color('#2c1040'), tint = new THREE.Color(), white = new THREE.Color('#ffffff');

  // Mirror balls, and the dots they throw around.
  const balls = [-1, 1].map((s) => { const b = kit.ball(1.15, '#e8f0ff', { x: s * 11.6, y: 8.2, z: -5, kind: 'metal', pattern: 'checker', pattern2: '#8fa3d8', repeat: [22, 12], segments: 26, cast: false }); kit.box(0.08, 4, 0.08, '#c9b8e8', { x: s * 11.6, y: 11.1, z: -5, cast: false }); kit.halo(2.6, '#8a7cd0', { x: s * 11.6, y: 8.2, z: -5.6 }); return b; });
  const LASERS = 8, lasers = kit.pool(kit.geo.box(0.045, 0.045, 1, 0), '#ffffff', LASERS, { kind: 'glow', cast: false });

  // ---- Runway ----------------------------------------------------------------------------------------------------
  const ramp = new THREE.Group(); scene.add(ramp);
  const strip = (w: number, lift: number, u0 = 0, u1 = 1) => { const geo = new THREE.PlaneGeometry(w, 1, 1, 36), p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const u = lerp(u0, u1, p.getY(i) + 0.5); p.setXYZ(i, p.getX(i), rise(u) + lift, zOf(u)); } geo.computeVertexNormals(); return geo; };
  kit.mesh(strip(WIDE, 0, -0.06), '#1a0b33', { kind: 'flat', cast: false, receive: true, parent: ramp });
  LANES.forEach((l, i) => kit.mesh(strip(LANE - 0.12, 0.02, -0.02), mix('#1a0b33', l.color, 0.2), { x: laneX(i), kind: 'flat', cast: false, receive: true, parent: ramp }));
  for (const s of [-1, 1]) kit.mesh(strip(0.14, 0.07, -0.06), '#ffd98a', { x: s * (WIDE / 2 + 0.02), kind: 'glow', cast: false, parent: ramp });
  const pads = LANES.map((l, i) => ({ ring: kit.ringMesh(0.5, 0.085, l.color, { x: laneX(i), y: 0.3, z: HIT, rx: Math.PI / 2, kind: 'glow', cast: false, segments: 30, parent: ramp }), disc: kit.tube(0.42, 0.46, 0.14, mix(l.color, INK, 0.45), { x: laneX(i), y: 0.24, z: HIT, kind: 'flat', cast: false, segments: 26, parent: ramp }), hit: 0 }));
  // Arrows point the same way as on the phone.
  const arrow = kit.geo.tube(0.29, 0.29, 0.1, 0, 3), turn = [-Math.PI / 2, 0, Math.PI, Math.PI / 2];
  LANES.forEach((l, i) => { kit.mesh(arrow, l.color, { x: laneX(i), y: 0.33, z: HIT, ry: turn[i], kind: 'glow', cast: false, parent: ramp }); });
  const padOn = LANES.map((l) => kit.mat(mix(l.color, '#ffffff', 0.55), { kind: 'glow' })), padOff = LANES.map((l) => kit.mat(mix(l.color, INK, 0.45), { kind: 'flat' }));
  const NOTES = 48, notes = kit.pool(kit.geo.box(LANE * 0.86, 0.3, 0.78, 0.13), '#ffffff', NOTES, { kind: 'glow', cast: false }), cores = kit.pool(arrow, '#ffffff', NOTES, { kind: 'glow', cast: false });
  const TAILS = 72, tails = kit.pool(kit.geo.box(LANE * 0.42, 0.1, 1.12, 0), '#ffffff', TAILS, { kind: 'glow', cast: false });
  const BARSN = 9, lines = kit.pool(kit.geo.box(WIDE - 0.2, 0.03, 0.07), '#ffffff', BARSN, { kind: 'flat', cast: false });
  const laneColor = LANES.map((l) => new THREE.Color(l.color));

  // ---- Dancers ---------------------------------------------------------------------------------------------------
  const places = spots(n);
  const cast = v.players.map((p, i) => {
    const at = { ...places[i]! }, rig = v.char(p.id, { castShadow: true }), size = Math.min(at.size, (at.size * 1.95) / rig.height), g = rig.group;
    g.scale.setScalar(size); g.position.set(at.x, at.base, at.z); g.rotation.y = -at.x * 0.035; scene.add(g); rig.play('idle'); rig.mood('normal');
    const col = kit.tube(1.02, 1.08, 1, mix(p.color, '#1a0b33', 0.55), { x: at.x, z: at.z, kind: 'toon', segments: 30, outline: true }), rim = kit.ringMesh(1.03, 0.1, p.color, { x: at.x, z: at.z, rx: Math.PI / 2, kind: 'glow', cast: false, segments: 34 });
    return { id: p.id, i, rig, at, size, col, rim, h: at.base, trip: 0, anim: 'idle' as Anim, word: 3, said: 9, combo: 0, glow: 0, hold: false, px: 0, plate: 0 };
  });
  const byId = new Map(cast.map((c) => [c.id, c]));
  const SPARKS = 30, sparks = kit.pool(kit.geo.ball(0.13, 6), '#ffffff', SPARKS, { kind: 'glow', cast: false }), flights: { i: number; l: number; at: number; q: number }[] = [];
  const beams = GLOW.map((c, i) => kit.beam({ color: c, from: [(i - 2) * 5, 12, -9], to: [(i - 2) * 3.4, 0, 0], r: 1.7, width: 0.12, power: 0 }));
  const star = kit.beam({ color: '#fff3d0', from: [0, 13, 6], to: [0, 0, 0], r: 1.5, width: 0.2, power: 0 });

  const HOME: [[number, number, number], [number, number, number]] = [[0, 7.7, 17], [0, 3.15, -2]];
  kit.cam.set(...HOME, 44); kit.cam.drift(0.25);
  let heard = 0, beatNo = -1, stepNo = -1, pulse = 0, spotlight: Pid | null = null, stage: '' | 'next' | 'solo' | 'copy' = '', over: { at: number; id: Pid | null } | null = null, together = -9, bow: { id: Pid; pay: number; hard: boolean; at: number } | null = null;

  /** Heartbeat: a sharp spike on every beat, taller the livelier the party. */
  const ecg = (b: number, p: number) => { const f = b - Math.floor(b), k = 0.12 + p * 0.95; return k * (f < 0.06 ? -0.12 * (f / 0.06) : f < 0.14 ? lerp(-0.12, 1, (f - 0.06) / 0.08) : f < 0.22 ? lerp(1, -0.42, (f - 0.14) / 0.08) : f < 0.29 ? lerp(-0.42, 0, (f - 0.22) / 0.07) : f > 0.45 && f < 0.7 ? 0.2 * Math.sin(((f - 0.45) / 0.25) * Math.PI) : 0); };

  function wall(s: State, beat: number) {
    const bar = beat / 4, at = s.star ? s.star.at : -99, step = beat * 2, inSolo = step >= at && step < at + BAR, inCopy = step >= at + BAR && step < at + BAR * 2;
    const text = over ? (v.clock - over.at > 1.2 ? 'ALIVE!' : 'POSE!') : inSolo ? 'SOLO' : inCopy ? 'COPY!' : bar >= FINALE && bar < FINALE + 2 ? 'DOUBLE' : v.clock - together < 1.5 ? 'ALL IN!' : null, on = text ? word(text) : null, c = text === 'COPY!' ? colors[3]! : text === 'SOLO' ? colors[2]! : colors[0]!;
    let line = 0;
    for (let x = 0; x < COLS; x++) {
      const age = (COLS - 1 - x) / COLS, val = ecg((Math.floor(beat * 14) - (COLS - 1 - x)) / 14, pulse), y = Math.round(ROWS - 3 - val * (ROWS - 4)), from = x ? line : y;
      for (let r = 0; r < ROWS; r++) {
        const i = r * COLS + x;
        if (on) { if (!on[i]) { bulbs.hide(i); continue; } tint.copy(c).lerp(white, 0.2); }
        else if (r >= Math.min(from, y) && r <= Math.max(from, y)) tint.copy(pulse > 0.72 ? colors[2]! : pulse > 0.4 ? colors[0]! : colors[3]!).lerp(dark, age * 0.75).lerp(white, Math.max(0, 0.6 - age * 9));
        else { bulbs.hide(i); continue; }
        bulbs.set(i, bulbX(i), bulbY(i), -15.05, { color: tint });
      }
      line = y;
    }
    bulbs.commit();
  }

  /** Everybody on the same light: its colour rolls across the floor. */
  const waves: { l: number; at: number }[] = [];
  function lights(beat: number) {
    const b = Math.floor(beat), f = beat - b, soft = calm ? 0.35 : lerp(1, 0.45, smoothstep(f * 1.3)), power = (0.22 + pulse * 0.42) * lerp(0.75, 1, soft) * (stage === 'solo' ? 0.5 : 1), kind = Math.floor(b / 8) % 4;
    while (waves.length && v.clock - waves[0]!.at > 1) waves.shift();
    tiles.forEach((t, i) => {
      const gx = Math.round(t.x / TW), gz = Math.round(t.z / TW);
      const on = kind === 0 ? (gx + gz + b) % 2 === 0 : kind === 1 ? (Math.abs(gx) + b) % 3 === 0 : kind === 2 ? (Math.max(Math.abs(gx), Math.abs(gz)) + 40 - b) % 3 === 0 : t.b > 0.45;
      let swell = 0, by = 0;
      for (const w of waves) { const far = Math.abs(Math.hypot(t.x - laneX(w.l), t.z - HIT) - (v.clock - w.at) * 17); if (far < 2.2 && 1 - far / 2.2 > swell) { swell = 1 - far / 2.2; by = w.l; } }
      const hue = colors[(t.a + (kind === 3 ? b : Math.floor(b / 4))) % 5]!;
      tint.copy(dark).lerp(hue, on ? 0.35 + power * 0.6 : 0.2);
      if (swell) tint.lerp(laneColor[by]!, swell);
      const lift = calm || (Math.abs(t.x) < WIDE / 2 + 0.9 && !over) ? 0 : swell * 0.24;
      floor.set(i, t.x, -0.1 + lift, t.z, { color: tint });
      if (swell > 0.25) shine.set(i, t.x, 0.005 + lift, t.z, { color: tint.copy(laneColor[by]!).lerp(white, 0.35 * swell) });
      else if (on) shine.set(i, t.x, 0.005, t.z, { color: tint.copy(dark).lerp(hue, 0.25 + power * 0.75) }); else shine.hide(i);
    });
    floor.commit(); shine.commit();
    beams.forEach((q, i) => { const a = beat * 0.39 + i * 1.3; q.aim((i - 2) * 3.6 + Math.sin(a) * 3, 0, -1 + Math.cos(a * 0.8) * 3); q.power(stage === 'solo' ? 0 : 0.12 + pulse * 0.4); });
    // Lasers bounce off the mirror balls onto the back wall, behind everybody.
    const on = !calm && (pulse > 0.68 || !!over);
    for (let i = 0; i < LASERS; i++) {
      if (!on) { lasers.hide(i); continue; }
      const s = i % 2 ? 1 : -1, x0 = s * 11.6, tx = s * (9.5 + 8 * Math.sin(beat * 0.2 + i * 0.9)), ty = 6.5 + 5.5 * Math.sin(beat * 0.27 + i * 1.7), dx = tx - x0, dy = ty - 8.2, dz = -9.6, len = Math.hypot(dx, dy, dz);
      lasers.set(i, x0 + dx / 2, 8.2 + dy / 2, -5 + dz / 2, { rx: Math.atan2(-dy, dz), ry: Math.asin(dx / len), s: [1, 1, len], color: LANES[i >> 1]!.color });
    }
    lasers.commit();
  }

  /** Lights on the runway: a tap is a block, a long one drags its tail behind it. */
  function runway(s: State, song: number) {
    let k = 0, m = 0;
    const now = song / STEP, show = (note: Note) => {
      const u = (note.s - now) / LEAD;
      if (u > 1 || k >= NOTES || note.s + note.n < now) return;
      const x = laneX(note.l), grow = u > 0.94 ? (1 - u) / 0.06 : 1;
      if (note.n) for (let q = 0; q < note.n * 2 && m < TAILS; q++) { const w = (note.s + q / 2 + 0.25 - now) / LEAD; if (w > 0 && w < 1) tails.set(m++, x, rise(w) + 0.09, zOf(w), { rx: slope(w), color: laneColor[note.l]!, }); }
      if (u < 0) return;
      const size = grow * lerp(1.12, 0.95, u); tint.copy(laneColor[note.l]!);
      notes.set(k, x, rise(u) + 0.2, zOf(u), { rx: slope(u), s: size, color: tint }); cores.set(k, x, rise(u) + 0.33 + size * 0.02, zOf(u), { rx: slope(u), ry: turn[note.l], s: size * 0.95, color: '#ffffff' }); k++;
    };
    for (const note of s.chart) { if (note.s - now > LEAD) break; if (note.s + note.n > now - 1) show(note); }
    if (s.star) for (const note of s.solo) show(note);
    for (let i = k; i < NOTES; i++) { notes.hide(i); cores.hide(i); }
    for (let i = m; i < TAILS; i++) tails.hide(i);
    notes.commit(); cores.commit(); tails.commit();
    for (let i = 0; i < BARSN; i++) { const beat = Math.ceil(now / 2) + i, u = (beat * 2 - now) / LEAD; if (u > 1 || u < 0 || over) lines.hide(i); else lines.set(i, 0, rise(u) + 0.05, zOf(u), { rx: slope(u), color: beat % 4 ? '#5b3a86' : '#c9b2ff' }); }
    lines.commit();
  }

  function dancer(s: State, c: (typeof cast)[number], dt: number, fresh: boolean, top: number) {
    const d = s.dancers[c.i]!, g = c.rig.group, winner = over?.id === c.id, sings = s.star?.id === c.id && !over;
    // The platform says who is ahead.
    if (winner) { const k = 1 - Math.exp(-dt * 3); c.at.x += (0 - c.at.x) * k; c.at.z += (4.2 - c.at.z) * k; g.scale.setScalar(damp(g.scale.x, c.size * (n > 4 ? 1.4 : 1.12), 3, dt)); g.position.x = c.col.position.x = c.rim.position.x = c.at.x; g.position.z = c.col.position.z = c.rim.position.z = c.at.z; g.rotation.y = damp(g.rotation.y, 0, 3, dt); }
    const want = winner ? 2.2 : over ? c.at.base : c.at.base + ( top > 12 ? (n <= 4 ? 1.25 : 0.8) * (d.pts / top) ** 1.6 : 0);
    c.h = damp(c.h, want, winner ? 2.6 : 2, dt); c.trip = Math.max(0, c.trip - dt); c.said += dt; c.glow = Math.max(0, c.glow - dt * 4);
    c.col.scale.y = Math.max(0.05, c.h); c.col.position.y = c.h / 2; c.rim.position.y = c.h; c.rim.scale.setScalar(1 + c.glow * 0.09);
    g.position.y = c.h;
    if (over) { const rank = s.dancers.filter((o) => o.pts > d.pts).length; c.rig.play(winner ? 'dance' : v.clock - over.at < 0.9 ? 'star' : rank <= 2 ? 'cheer' : rank % 2 ? 'sad' : 'shrug'); c.rig.mood(winner || rank <= 2 ? 'happy' : 'sad'); return; }
    if (v.time <= 0) return;
    if (c.trip > 0) { c.rig.play('hit', { once: true, fade: 0.06 }); c.rig.mood('shock'); c.anim = 'hit'; return; }
    if (!fresh && c.anim !== 'hit') return;
    // Moves change on the beat, so everybody stays in time.
    const watching = stage === 'solo' && !sings, anim: Anim = watching ? 'idle' : sings ? 'dance3' : (['dizzy', 'dance', 'dance2', 'dance3'] as const)[d.lvl];
    if (anim !== c.anim) { c.anim = anim; c.rig.play(anim, { restart: true }); }
    c.rig.look(watching ? clamp((byId.get(spotlight!)!.at.x - c.at.x) / 6, -1, 1) : 0, 0);
    c.rig.mood(watching ? 'normal' : (['shock', 'focus', 'happy', 'smug'] as const)[d.lvl]);
  }

  /** Words over heads: how the last step went, and how long the streak is. */
  function labels(s: State) {
    const g = v.g;
    for (const c of cast) {
      const d = s.dancers[c.i]!, foot = v.project({ x: c.at.x, y: Math.max(0.1, c.at.base > 1 && over?.id !== c.id ? c.h - 0.55 : c.h * 0.45), z: c.at.z + 1.05 });
      const sings = s.star?.id === c.id, on = times(d.combo), streak = d.combo >= 5 && !over && !(sings && stage === 'next') ? `${d.combo}${on > 1 ? `  ×${on}` : ''}` : '', fill = on > 2 ? '#ffb52e' : on > 1 ? '#ffe45c' : '#ffffff';
      c.plate = foot.y + 18; c.px = foot.x;
      if (streak && n > 4 && v.time > 3 && !sings) {
        // In two rows the streak shares the plate with the shape: what stood below it was read as part of the words of the front row.
        const size = 32, wide = textWidth(streak, size, 'Bagel Fat One') + 72, left = foot.x - wide / 2;
        g.fillStyle = INK; g.beginPath(); g.roundRect(left, foot.y - 29, wide, 46, 23); g.fill();
        v.tag(c.id, left + 24, foot.y + 17, { size: 27, compact: true, fixed: true });
        displayText(g, streak, left + 52 + (wide - 72) / 2, foot.y - 5, { size, fill, outline: null, depth: 0 });
        continue;
      }
      v.tag(c.id, foot.x, foot.y + 16, { size: sings || over?.id === c.id ? 40 : 27 });
      if (streak) displayText(g, streak, foot.x, foot.y + 32, { size: 31, fill, outline: INK, outlineW: 8, depth: 0 });
    }
    // How it went goes on top of every name plate.
    for (const c of cast) {
      if (c.said >= 0.55 || over || (stage === 'next' && s.star?.id === c.id) || (bow?.id === c.id && v.clock - bow.at < 1.5)) continue;
      const p = clamp01(c.said / 0.12), head = v.project({ x: c.at.x, y: c.h + c.rig.height * c.size + 0.12, z: c.at.z });
      // Never on the plate of somebody in the back row: the last few units it stays on the hat instead.
      let y = head.y - 6 - p * 12; if (c.at.base < 1) for (const o of cast) if (o.at.base > 1 && Math.abs(o.px - head.x) < 130) y = Math.max(y, o.plate + 24);
      g.globalAlpha = clamp01((0.55 - c.said) / 0.15);
      displayText(g, WORDS[c.word]!, head.x, y, { size: (n <= 4 ? 44 : 34) * (c.word === 0 ? 1.12 : c.word > 2 ? 0.85 : 1), fill: TONES[c.word], outline: INK, outlineW: 9, depth: 3, depthColor: INK, scale: ease.outBack(p) });
      g.globalAlpha = 1;
    }
    if (bow && v.clock - bow.at < 1.5 && !over) { const c = byId.get(bow.id)!, p = v.project({ x: c.at.x, y: c.h + c.rig.height * c.size + 0.6, z: c.at.z }), k = v.clock - bow.at; displayText(g, bow.pay ? `${bow.hard ? 'Too hot' : 'Tricky'} +${bow.pay}` : 'All copied', clamp(p.x, 250, 1670), Math.max(350, p.y) - k * 16, { size: 54, fill: '#ffb52e', outline: INK, outlineW: 11, depth: 4, depthColor: INK, scale: ease.outBack(clamp01(k / 0.2)) }); }
    if (s.star && stage) {
      const { name } = v.player(s.star.id), t = v.time - timeOf(s.star.at), k = stage === 'next' ? t + timeOf(BAR) : stage === 'solo' ? t : t - timeOf(BAR), grow = ease.outBack(clamp01(k / 0.22)) * clamp01(((stage === 'copy' ? 1 : 1.75) - k) / 0.15);
      // In the back row it stands over the head: under the plate it would lie on the words of whoever dances in front.
      if (stage === 'next') { const c = byId.get(s.star.id)!, up = c.at.base > 1, p = v.project({ x: c.at.x, y: up ? c.h + c.rig.height * c.size + 0.12 : Math.max(0.1, c.h * 0.45), z: c.at.z + (up ? 0 : 1.05) }); displayText(g, 'You are next', clamp(p.x, 200, 1720), up ? p.y - 22 : Math.min(1030, p.y + 72), { size: 50, fill: '#ffe45c', outline: INK, outlineW: 11, depth: 4, depthColor: INK, scale: ease.outBack(clamp01(k / 0.22)) }); } else if (grow > 0) displayText(g, stage === 'solo' ? `${name} makes one up` : `Now copy ${name}`, 960, 384, { size: 64, fill: stage === 'solo' ? '#ffe45c' : '#7ff0c8', outline: INK, outlineW: 13, depth: 5, depthColor: INK, maxW: 470, scale: grow });
    }
  }

  return {
    frame(s, dt) {
      if (v.time > heard) { heard = v.time; syncMusic(v.time); }
      const beat = v.time > 0 ? v.time * 2 : v.clock * 2, b = Math.floor(beat), fresh = b !== beatNo && b % 2 === 0, top = Math.max(1, ...s.dancers.map((d) => d.pts));
      if (b !== beatNo) { beatNo = b; for (const p of pads) p.hit = Math.max(p.hit, 0.25); if (pulse > 0.55 && b % 4 === 0) kit.cheer(pulse * 0.7, 0.8); }
      pulse = damp(pulse, over ? 1 : s.pulse / 100, 2.5, dt);
      // One bar with the light on them, one bar of making it up with the house lights down, one bar for everybody to copy it.
      const step = v.time / STEP - (s.star?.at ?? 0), was = stage;
      stage = over || !s.star || step >= BAR * 2 ? '' : step < 0 ? 'next' : step < BAR ? 'solo' : 'copy'; spotlight = stage ? s.star!.id : null;
      if (stage !== was) {
        kit.dim(stage === 'solo' ? 0.62 : 1, 0.4);
        if (stage === 'next') star.move(byId.get(spotlight!)!.at.x * 0.6, 14, 7);
        else if (stage === 'solo') { const c = byId.get(spotlight!)!; kit.cam.to([c.at.x * 0.09, 7.2, 16.2], [c.at.x * 0.06, HOME[1][1], -2], 0.9); } else if (!over) kit.cam.to(...HOME, 1);
      }
      const held = byId.get(over ? over.id ?? '' : spotlight ?? ''); star.power(held ? 1 : 0); if (held) star.aim(held.at.x, held.h, held.at.z, 1.5);

      wall(s, beat); lights(beat); runway(s, v.time);
      // The show is over: the runway sinks into the floor and makes room for the winner.
      if (over) { ramp.position.y = -8 * ease.inOutCubic(clamp01((v.clock - over.at) / 0.9)); ramp.visible = ramp.position.y > -7.9; }
      for (const c of cast) dancer(s, c, dt, fresh, top);
      balls.forEach((q, i) => { q.rotation.y += dt * (i ? -0.5 : 0.5); });
      // Every light plays its own drum as it lands, so the steps can be danced by ear, solos too.
      const now = Math.floor(v.time / STEP);
      if (now !== stepNo && !over) {
        stepNo = now;
        for (const o of s.star ? [...s.chart, ...s.solo] : s.chart) if (o.s === now) { pads[o.l]!.hit = 1; kit.fx.ring({ x: laneX(o.l), y: 0.4, z: HIT }, { color: LANES[o.l]!.color, to: 1.15, life: 0.3, width: 0.16 }); v.sfx(DRUMS[o.l]!, { vol: 0.28, pan: (o.l - 1.5) * 0.25 }); }
      }
      pads.forEach((p, l) => {
        const holding = v.time > 0 && s.chart.some((o) => o.l === l && o.n > 0 && v.time > timeOf(o.s) && v.time < timeOf(o.s + o.n));
        p.hit = Math.max(holding ? 0.7 : 0, p.hit - dt * 5); p.disc.material = p.hit > 0.35 ? padOn[l]! : padOff[l]!; const k = 1 + p.hit * 0.16; p.ring.scale.set(k, k, k);
      });
      let k = 0;
      for (let i = flights.length - 1; i >= 0; i--) { const f = flights[i]!, u = (v.clock - f.at) / 0.26, c = cast[f.i]!; if (u >= 1) { flights.splice(i, 1); c.glow = 1; continue; } if (k < SPARKS) sparks.set(k++, lerp(laneX(f.l), c.at.x, u), lerp(0.4, c.h + 0.1, u) + Math.sin(u * Math.PI) * 1.3, lerp(HIT, c.at.z + 0.8, u), { color: laneColor[f.l]!, s: f.q ? 0.9 : 1.4 }); }
      for (; k < SPARKS; k++) sparks.hide(k);
      sparks.commit();
      labels(s);
    },

    event(name, d) {
      if (name === 'hit') {
        const c = cast[d.i]!; c.word = d.q; c.said = 0;
        if (d.q < 3) { flights.push({ i: d.i, l: d.l, at: v.clock, q: d.q }); if (!d.q) c.rig.squash(0.93); } else if (d.was >= 4) { c.trip = 0.4; kit.fx.dust({ x: c.at.x, y: c.h, z: c.at.z + 0.4 }, { n: 5 }); if (d.was >= 10) v.sfx('record_scratch', { vol: 0.25, pan: c.at.x / 12 }); }
      } else if (name === 'all') {
        waves.push({ l: d.l, at: v.clock }); v.sfx('sparkle', { vol: 0.35, rate: 0.9 + d.l * 0.12 });
        if (d.n % 6 === 0) { together = v.clock; crowds.forEach((q) => q.wave()); kit.cheer(0.8, 1); }
      } else if (name === 'invent') {
        pads[d.l]!.hit = 1; kit.fx.ring({ x: laneX(d.l), y: 0.4, z: HIT }, { color: '#ffffff', to: 1.5, life: 0.35 });
        const c = byId.get(spotlight ?? '');
        if (c) { c.rig.squash(0.85); kit.fx.burst({ x: c.at.x, y: c.h + 1.4, z: c.at.z }, { n: 8, kind: 'star', color: LANES[d.l]!.color, speed: 4 }); }
      } else if (name === 'drop') {
        cast[d.i]!.word = 4; cast[d.i]!.said = 0;
      } else if (name === 'held') {
        const c = cast[d.i]!; c.glow = 1; kit.fx.burst({ x: c.at.x, y: c.h + 0.3, z: c.at.z + 0.7 }, { n: 5, kind: 'spark', color: LANES[d.l]!.color, speed: 3 });
      } else if (name === 'bow') {
        const c = byId.get(d.id)!; bow = { ...d, at: v.clock }; crowds.forEach((q) => q.wave());
        if (d.pay) kit.fx.burst({ x: c.at.x, y: c.h + 2, z: c.at.z }, { n: 20, kind: 'confetti', color: GLOW, speed: 6 });
      } else if (name === 'finale') {
        kit.cheer(1, 3); for (const s of [-1, 1]) kit.fx.burst({ x: s * 9, y: 6, z: -3 }, { n: 40, kind: 'confetti', color: GLOW, speed: 8, life: 2 });
      } else if (name === 'finish') {
        over = { at: v.clock, id: d.winners[0] ?? null }; const c = byId.get(over.id ?? '');
        kit.cheer(1, 5); kit.dim(1, 0.3); kit.cam.to([0, 5.8, n > 4 ? 18.4 : 17.2], [0, 3.95, 0], 1.4, 40);
        if (c) star.move(0, 14, 9);
        v.sfx('whoosh_big', { vol: 0.5 });
        for (const s of [-1, 1]) kit.fx.burst({ x: s * 6, y: 7, z: 0 }, { n: 60, kind: 'confetti', color: GLOW, speed: 9, life: 2.6 });
      }
    },
  };
}, { fonts: ['Press Start 2P'] });
