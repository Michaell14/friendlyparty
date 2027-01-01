import { bake, displayText, glow, mix, rand, speech, starPath, sunburst } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { musicBeat } from '@/engine/audio';
import { handOf, paintChar, warmChar, type Mood, type Pose } from '@/characters/paint';
import { clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bananaSheet, boothFront, C, LAMP, mirrorBall, peelSprite, room, shadowSprites, skirt, stampBanana, stampTable, tableSprites, type Act } from './art';
import { balcony, BOOTH, CALLS, GUESTS, LIGHT_R, M, reachOf, TABLES, type Call, type State } from './room';

const TILE = 120, COLS = 16, ROWS = 7, FLOOR_Y = 300;
const OFFENDED = ['Excuse me?!', 'It’s cold!', 'I AM a banana!', 'My good coat!', 'Do you mind?', 'Not in public!'];
const LIMP = 0.95, HOP = 0.62;

/** How one guest is being drawn: picked up from where it is and where it was. */
interface Look { x: number; y: number; face: 1 | -1; back: boolean; gait: number; slipAt: number; rest: number; fast: boolean }
/** Somebody just out of the suit: stands there for a moment, then flies up to the balcony. */
interface Reveal { pid: Pid; x: number; y: number; at: number; full: boolean }
interface Bare { x: number; y: number; at: number; line: string; dir: 1 | -1 }
interface Wave { x: number; y: number; at: number; color: string }
/** Somebody climbing off the balcony in the dark. */
interface Hop { pid: Pid; at: number }
interface Toss { x0: number; y0: number; x1: number; y1: number; at: number; ok: boolean }

export default defineView2D<State>((v) => {
  const { g, fx } = v, solo = v.solo!, soloInfo = v.player(solo), crew = v.teams[1]!, n = crew.length;
  const dressed = bananaSheet(), bare = bananaSheet(true), shades = shadowSprites(), peel = peelSprite(), tables = tableSprites(), wall = room(), booth = boothFront(), ball = mirrorBall(118);
  const grid = bake(1920, 1080 - FLOOR_Y, (q) => {
    q.fillStyle = 'rgba(20,6,60,.5)'; for (let i = 0; i <= COLS; i++) q.fillRect(i * TILE - 2.5, 0, 5, 900); for (let i = 0; i <= ROWS; i++) q.fillRect(0, i * TILE - 2.5, 1920, 5);
    q.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < COLS; i++) for (let k = 0; k < ROWS; k++) { q.beginPath(); q.moveTo(i * TILE + 6, k * TILE + 6); q.lineTo(i * TILE + 62, k * TILE + 6); q.lineTo(i * TILE + 6, k * TILE + 62); q.closePath(); q.fill(); }
  });
  fx.style({ outline: null, flat: true, textOutline: C.limb, textDepth: 7 });
  for (const p of v.players) warmChar(p.char, { h: 150, style: 'flat', color: p.color }, ['cheer', 'idle', 'hit', 'point']);

  const looks: Look[] = Array.from({ length: GUESTS }, () => ({ x: 0, y: 0, face: 1, back: false, gait: 0, slipAt: -9, rest: 0, fast: false }));
  const reveals: Reveal[] = [], bares: Bare[] = [], waves: Wave[] = [], tosses: Toss[] = [], hops: Hop[] = [], settled = new Set<Pid>(), rang = TABLES.map(() => -9);
  const order: number[] = Array.from({ length: GUESTS + 4 }, (_, i) => i), depth = new Float32Array(GUESTS + 4);
  let grabAt = -9, grabbed = -1, grabX = 0, grabY = 0, peelAt = -9, dark = 0, lastBeat = 0, soloMood: Mood | undefined, soloMoodTo = 0, soloPose: Pose = 'point', finishAt = -1, won: Pid[] = [], crewWon = false, startAt = -1, call: { what: Call; at: number } = { what: 'dance', at: -9 };
  const CALL = 1.5;

  /** 0..1 through each beat, and the number of the beat. */
  const beatNow = () => musicBeat() ?? v.clock * 2;

  function floor(beat: number, late: boolean) {
    const b = Math.floor(beat), k = ease.outQuad(clamp01((beat - b) * 2.2)), pattern = Math.floor(b / 8) % 3;
    const lit = (i: number, r: number, at: number) => (pattern === 0 ? (i + r + at) % 4 === 0 : pattern === 1 ? (Math.abs(i - 7.5) + Math.abs(r - 3) + 40 - at) % 4 < 1 : (i * 3 + r * 5 + at * 7) % 11 < 3) ? 1 : 0;
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
      const pink = (i + r) % 2 === 0, on = lerp(lit(i, r, b - 1), lit(i, r, b), k) * (late ? 0.5 : 1);
      let color = mix(pink ? C.pink : C.blue, pink ? C.hotPink : C.hotBlue, on * 0.55);
      for (const w of waves) { const d = Math.hypot((i + 0.5) * TILE - w.x, FLOOR_Y + (r + 0.5) * TILE - w.y) - (v.clock - w.at) * 1500, q = 1 - Math.abs(d + 130) / 230; if (q > 0) color = mix(color, w.color, q * 0.85); }
      g.fillStyle = color; g.fillRect(i * TILE, FLOOR_Y + r * TILE, TILE, TILE);
    }
    g.drawImage(grid, 0, FLOOR_Y);
    // Flecks from the mirror ball wander over everything.
    if (v.quality !== 'low') { g.fillStyle = 'rgba(255,240,250,.17)'; for (let i = 0; i < 34; i++) { const a = v.clock * 0.13 + i * 2.4, q = 180 + ((i * 137) % 860); g.beginPath(); g.ellipse(960 + Math.cos(a) * q * 1.15, 700 + Math.sin(a) * q * 0.45, 15, 9, 0, 0, TAU); g.fill(); } }
  }

  function guest(s: State, i: number, beat: number, frozen: boolean) {
    const q = s.guests[i]!, l = looks[i]!;
    if (q.m === M.gone) return;
    let { x, y } = q, act: Act = 'bop', u = frozen ? 0.02 : beat * 0.5 + (i % 2) * 0.5, rot = 0, sy = 1;
    if (q.m === M.walk) { act = l.fast ? 'run' : 'walk'; u = l.gait; } else if (q.m === M.dance) { act = 'dance'; u = beat * 0.5 + (i % 4) * 0.25; } else if (q.m === M.held) { act = 'held'; u = v.clock * 5; const h = clamp01((v.clock - grabAt - 0.2) / 0.3); x += Math.sin(v.clock * 40) * 2.5 * h; sy = 1 + h * 0.09; } else if (q.m === M.slip) {
      act = 'held'; const k = clamp01((v.clock - l.slipAt) / 0.32), up = clamp01((v.clock - l.slipAt - 0.85) / 0.25);
      rot = -l.face * (ease.outCubic(k) - ease.outBack(up)) * 1.5; y -= Math.sin(k * Math.PI) * 42; u = v.clock * 3;
    } else if (l.rest > 0.45 && !frozen && TABLES.some((t) => reachOf(t, q.x, q.y) < 0.92)) { act = 'nibble'; u = v.clock * 0.9 + i * 0.37; }
    const back = l.back && (act === 'walk' || act === 'run');
    if (i === s.aim.on && s.peels.ready && startAt >= 0 && finishAt < 0) stampBanana(g, dressed, act, u, x, y, l.face, back, 1, rot, sy, C.white);
    stampBanana(g, dressed, act, u, x, y, l.face, back, 1, rot, sy);
  }

  /** Where a thing is on its way from a to b, thrown in an arc. */
  function characterFlight(r: Reveal, i: number, t: number) {
    const to = balcony(i, n), k = clamp01((t - LIMP) / HOP), e = ease.inOutQuad(k);
    return { x: lerp(r.x, to.x, e), y: lerp(r.y, to.y, e) - Math.sin(k * Math.PI) * 190, k };
  }

  function onBalcony(s: State) {
    for (let i = 0; i < n; i++) {
      const id = crew[i]!, c = s.crew[i]!, p = balcony(i, n), h = 142, before = startAt < 0;
      if (before || (settled.has(id) && !reveals.some((r) => r.pid === id))) {
        const cheer = c.st === 'full' || before, thrown = tosses.some((t) => Math.abs(t.x0 - p.x) < 5 && v.clock - t.at < 0.4);
        v.char(id, { x: p.x, y: p.y, h, face: p.x < 960 ? 1 : -1, pose: thrown ? 'throw' : cheer ? (before ? 'idle' : 'cheer') : (['shrug', 'sit', 'point', 'think'] as Pose[])[(i + Math.floor(v.clock / 4)) % 4]!, mood: before ? 'smug' : cheer ? 'happy' : 'smug' });
        if (!before) skirt(g, v.player(id).char, p.x, p.y, h, 1, Math.sin(v.clock * 3 + i) * 0.05);
      } else if (hops.some((q) => q.pid === id)) {
        // Up on tiptoe, over the rail, gone.
        const t = v.clock - hops.find((q) => q.pid === id)!.at, k = clamp01((t - 0.35) / 0.5);
        v.char(id, { x: p.x, y: p.y - Math.sin(Math.min(1, k * 1.5) * Math.PI) * 60 + ease.inQuad(k) * 190, h, face: p.x < 960 ? 1 : -1, pose: k ? 'jump' : 'duck', mood: 'smug' });
      } else if (!settled.has(id)) g.drawImage(ghost(i), p.x - 130, p.y - 170, 260, 180);
    }
  }
  /** The empty place of somebody who is down there in a suit: a dark shape with an edge in their colour. */
  const ghosts: { c: HTMLCanvasElement; sharp: boolean }[] = [];
  function ghost(i: number) {
    const old = ghosts[i], sharp = v.clock - startAt > 3; if (old && (old.sharp || !sharp)) return old.c;
    const p = v.player(crew[i]!), face = balcony(i, n).x < 960 ? 1 : -1, who = (style: 'flat' | 'shadow') => bake(260, 180, (q) => paintChar(q, p.char, { x: 130, y: 170, h: 142, style, color: p.color, face, t: 0, pose: 'idle', mood: 'normal' })), flat = who('flat'), dim = who('shadow');
    const shape = (color: string) => bake(260, 180, (q) => { q.drawImage(flat, 0, 0, 260, 180); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, 260, 180); }), edge = shape(p.color), body = shape('#5a3cb8');
    const c = bake(260, 180, (q) => { for (let k = 0; k < 12; k++) q.drawImage(edge, Math.cos((k / 12) * TAU) * 5, Math.sin((k / 12) * TAU) * 5, 260, 180); q.drawImage(body, 0, 0, 260, 180); q.globalAlpha = 0.5; q.drawImage(dim, 0, 0, 260, 180); });
    ghosts[i] = { c, sharp }; return c;
  }
  /** Who has eaten where: four fat lights, lying like the four tables in the hall. The doorman may read it too. */
  function rail(s: State) {
    for (let i = 0; i < n; i++) {
      const c = s.crew[i]!, p = balcony(i, n), w = n > 5 ? 176 : 196, lw = (w - 74) / 2, x0 = p.x - w / 2 + 52, full = c.st === 'full';
      g.fillStyle = full ? C.yellow : c.st === 'out' ? '#3a2478' : '#0f0633'; g.beginPath(); g.roundRect(p.x - w / 2, 240, w, 52, 26); g.fill();
      v.tag(c.id, p.x - w / 2 + 25, 286, { size: 25, compact: true, fixed: true });
      for (let t = 0; t < 4; t++) {
        const on = (c.ate >> t) & 1, x = x0 + (t % 2) * (lw + 6) + lw / 2, y = 255 + (t >> 1) * 22, pop = on ? 1 + 0.45 * clamp01(1 - (v.clock - rang[t]!) * 2.5) : 1;
        g.fillStyle = on ? (full ? C.white : C.lemon) : c.st === 'out' ? '#2a1760' : '#3d2687'; g.beginPath(); g.roundRect(x - (lw / 2) * pop, y - 9 * pop, lw * pop, 18 * pop, 9 * pop); g.fill();
      }
    }
  }

  function doorman(s: State) {
    if (v.clock > soloMoodTo) { soloMood = undefined; soloPose = s.peels.ready ? 'point' : 'aim'; }
    const dx = s.aim.x - BOOTH.x;
    v.char(solo, { x: BOOTH.x, y: BOOTH.y, h: 192, face: dx < 0 ? -1 : 1, pose: v.time < 0.05 ? 'idle' : soloPose, mood: soloMood ?? 'focus', look: { x: clamp(Math.abs(dx) / 500, 0, 1), y: 0.9 } });
    g.drawImage(booth, BOOTH.x - 210, BOOTH.y - 48, 420, 130);
    if (v.clock < call.at + CALL + 0.2) return; // the sign says something else just now
    displayText(g, 'THE SPLIT', BOOTH.x, BOOTH.y + 16, { size: 46, fill: C.white, outline: C.limb, outlineW: 6, depth: 4 });
    // Gloves left, like shells in a magazine.
    const left = s.peels.left, gap = Math.min(30, 250 / Math.max(1, left));
    for (let i = 0; i < left; i++) glove(BOOTH.x + (i - (left - 1) / 2) * gap, BOOTH.y + 56, 0.36, s.peels.ready ? 0 : 0.5);
  }
  /** What everybody has to do this very moment, on the front of the booth. */
  function marquee(now: number) {
    const t = now - call.at; if (t > CALL + 0.2) return;
    const k = ease.outBack(clamp01(t / 0.18)) * (1 - ease.inQuad(clamp01((t - CALL) / 0.2))), freeze = call.what === 'freeze', w = 640, h = 176;
    if (k < 0.02) return;
    g.save(); g.translate(BOOTH.x, BOOTH.y + 50); g.scale(k, k); if (!v.calm) g.rotate(Math.sin(t * 9) * 0.02 * (freeze ? 0 : 1));
    g.fillStyle = C.limb; g.beginPath(); g.roundRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 44); g.fill(); g.fillStyle = freeze ? '#8ff0ff' : C.yellow; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 34); g.fill();
    displayText(g, 'EVERYBODY', 0, -50, { size: 52, fill: C.limb, outline: null, depth: 0 }); displayText(g, freeze ? 'FREEZE!' : 'DANCE!', 0, 28, { size: 128, fill: C.white, outline: C.limb, outlineW: 9, depth: 6 }); g.restore();
  }
  function glove(x: number, y: number, k: number, shut: number, rot = 0) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k);
    g.fillStyle = soloInfo.color; g.beginPath(); g.roundRect(-17, -44, 34, 20, 6); g.fill();
    g.fillStyle = C.white; g.beginPath(); g.roundRect(-21, -28, 42, 34, 14); g.fill();
    for (const [dx, a] of [[-15, 0.5], [0, 0], [15, -0.5]] as const) { g.save(); g.translate(dx, 0); g.rotate(a * (1 - shut * 1.7)); g.beginPath(); g.roundRect(-7.5, -8, 15, 34, 7.5); g.fill(); g.restore(); }
    g.fillStyle = '#e7c9e8'; g.fillRect(-17, -27, 34, 4); g.restore();
  }
  /** Lattice arm from the booth, as long as it needs to be. */
  function arm(x: number, y: number) {
    const x0 = LAMP.x, y0 = LAMP.y, d = Math.hypot(x - x0, y - y0) || 1, a = Math.atan2(y - y0, x - x0), cells = 11, w = Math.min(30, 2600 / d + 9);
    g.save(); g.translate(x0, y0); g.rotate(a); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [sign, color] of [[1, '#8f7bd6'], [-1, C.white]] as const) { g.beginPath(); for (let i = 0; i <= cells; i++) g.lineTo((i / cells) * d, (i % 2 ? w : -w) * sign * (i === cells ? 0.2 : 1)); g.strokeStyle = C.limb; g.lineWidth = 13; g.stroke(); g.strokeStyle = color; g.lineWidth = 7; g.stroke(); }
    g.restore();
  }

  function light(s: State) {
    const { x, y } = s.aim, fy = y + 52, r = LIGHT_R, q = r * 0.6, a = Math.atan2(fy - LAMP.y, x - LAMP.x), px = -Math.sin(a), py = Math.cos(a);
    // The widest points of the pool as seen from the lamp, so that beam and pool make one shape.
    const l = Math.hypot(px * r, py * q), wx = (px * r * r) / l, wy = (py * q * q) / l, e = Math.atan2(wy / q, wx / r);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,214,140,.17)'; g.beginPath(); g.moveTo(LAMP.x - px * 14, LAMP.y - py * 14); g.lineTo(x - wx, fy - wy); g.ellipse(x, fy, r, q, 0, e + Math.PI, e, true); g.lineTo(LAMP.x + px * 14, LAMP.y + py * 14); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,214,140,.2)'; g.beginPath(); g.ellipse(x, fy, r, q, 0, 0, TAU); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  function reticle(s: State) {
    if (finishAt >= 0 || startAt < 0) return;
    const { x, y } = s.aim, on = s.aim.on >= 0 ? s.guests[s.aim.on] : null, k = s.peels.ready ? 1 : 0.55, r = LIGHT_R * 0.86, turn = s.peels.ready ? v.clock * 0.5 : 0;
    g.lineCap = 'round';
    for (const [c, w] of [[C.limb, 15], [soloInfo.color, 8]] as const) { g.strokeStyle = c; g.lineWidth = w; g.globalAlpha = k; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x, y, r, turn + i * (TAU / 4) + 0.35, turn + i * (TAU / 4) + 1.2); g.stroke(); } }
    if (on && on.m !== M.held && on.m !== M.gone) { const tx = on.x, ty = on.y - 150 + Math.sin(v.clock * 7) * 4; for (const [c, w] of [[C.limb, 9], [C.white, 0]] as const) { g.beginPath(); g.moveTo(tx - 15, ty - 14); g.lineTo(tx + 15, ty - 14); g.lineTo(tx, ty + 9); g.closePath(); if (w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); } g.fillStyle = s.peels.ready ? soloInfo.color : c; g.fill(); } }
    g.globalAlpha = 1;
  }

  function blackout(s: State) {
    if (dark < 0.01) return;
    const { x, y } = s.aim;
    g.fillStyle = `rgba(10,3,36,${(0.93 * dark).toFixed(3)})`; g.beginPath(); g.rect(0, 226, 1920, 854); g.ellipse(x, y + 16, LIGHT_R * 1.08, LIGHT_R * 1.02, 0, 0, TAU, true); g.fill('evenodd');
    g.fillStyle = `rgba(10,3,36,${(0.55 * dark).toFixed(3)})`; g.fillRect(0, 0, 1920, 226);
    if (dark < 0.6) return;
    // Forty pairs of eyes. Bananas cannot see in the dark either.
    for (let i = 0; i < GUESTS; i++) {
      const q = s.guests[i]!, l = looks[i]!;
      if (q.m === M.gone || (l.back && q.m === M.walk) || Math.hypot(q.x - x, q.y - 80 - y) < LIGHT_R) continue;
      const shut = rand(Math.floor(v.clock * 3 + i * 0.37), i) > 0.9 ? 0.15 : 1;
      g.fillStyle = C.lemon; g.beginPath(); g.ellipse(q.x - 9 * l.face, q.y - 81, 7, 8 * shut, 0, 0, TAU); g.ellipse(q.x + 9 * l.face, q.y - 81, 7, 8 * shut, 0, 0, TAU); g.fill();
      g.fillStyle = '#0a0324'; g.beginPath(); g.arc(q.x - 7 * l.face, q.y - 80, 3.4 * shut, 0, TAU); g.arc(q.x + 11 * l.face, q.y - 80, 3.4 * shut, 0, TAU); g.fill();
    }
  }

  function bell(i: number) {
    const t = TABLES[i]!, x = t.x + (t.x < 960 ? 74 : -74), y = t.y - 40, q = v.clock - rang[i]!, sw = q < 1.4 ? Math.sin(q * 34) * 0.28 * (1 - q / 1.4) : 0;
    if (q < 1.4) for (let k = 0; k < 3; k++) { const e = clamp01(q * 1.6 - k * 0.22); if (e <= 0 || e >= 1) continue; g.strokeStyle = C.lemon; g.globalAlpha = 1 - e; g.lineWidth = 8 * (1 - e) + 2; g.beginPath(); g.ellipse(x, y - 12, 30 + e * 190, (30 + e * 190) * 0.62, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    g.save(); g.translate(x, y); g.rotate(sw);
    g.fillStyle = C.limb; g.beginPath(); g.roundRect(-23, -5, 46, 9, 4.5); g.fill(); g.fillStyle = C.yellow; g.beginPath(); g.arc(0, -6, 18, Math.PI, 0); g.fill(); g.fillStyle = C.amber; g.beginPath(); g.moveTo(5, -23); g.quadraticCurveTo(18, -20, 18, -6); g.lineTo(6, -6); g.closePath(); g.fill(); g.fillStyle = C.limb; g.beginPath(); g.arc(0, -27, 5, 0, TAU); g.fill();
    g.restore();
  }

  /** The last picture: the winning side in the middle of the floor, everybody else around it. */
  function finale(t: number, beat: number) {
    const k = clamp01((t - 1.6) / 0.55);
    if (k <= 0) return false;
    const cx = 960, cy = 640;
    // Sharp drawings are made a few per frame: the big winner is first in the queue.
    if (!crewWon) handOf(soloInfo.char, { x: 0, y: 0, h: 520, pose: 'cheer', mood: 'happy', style: 'flat', color: soloInfo.color });
    g.save();
    if (k < 1) { g.beginPath(); g.arc(cx, cy, ease.inQuad(k) * 1250, 0, TAU); g.clip(); }
    g.fillStyle = C.blue; g.fillRect(0, 0, 1920, 1080);
    sunburst(g, cx, 700, 1500, 14, C.pink, v.calm ? 0 : v.clock * 0.05);
    g.fillStyle = '#25115c'; g.beginPath(); g.ellipse(cx, 1010, 1240, 250, 0, 0, TAU); g.fill();
    g.fillStyle = C.wall2; g.beginPath(); g.ellipse(cx, 992, 1160, 214, 0, 0, TAU); g.fill();
    // The mirror ball gets its moment, too.
    const sway = v.calm ? 0 : Math.sin(v.clock * 0.9) * 0.05;
    g.save(); g.translate(cx, -40); g.rotate(sway); g.strokeStyle = C.limb; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 170); g.stroke(); g.drawImage(ball, -122, 152, 244, 244); g.restore();
    for (let i = 0; i < 6; i++) { const a = i * 2.1 + Math.floor(v.clock * 2 + i * 0.4) * 1.7, tw = Math.sin((v.clock * 2 + i * 0.4) % 1 * Math.PI); g.save(); g.translate(cx + Math.cos(a) * 92, 234 + Math.sin(a) * 88); g.scale(tw, tw); g.beginPath(); starPath(g, 0, 0, 42, 4, 0.2); g.fillStyle = C.white; g.fill(); g.restore(); }
    for (let i = 0; i < 13; i++) { const x = 60 + i * 150, y = 806 - Math.sin((i / 12) * Math.PI) * 60; stampBanana(g, dressed, 'dance', beat * 0.5 + (i % 4) * 0.25, x, y, i % 2 ? 1 : -1, false, 1.95); }
    glow(g, cx, 760, 560, '#ffb35c', 0.28);
    if (crewWon) {
      const gap = Math.min(330, 1370 / n), h = n > 5 ? 325 : n > 3 ? 370 : 430;
      crew.forEach((id, i) => { const u = i - (n - 1) / 2, x = cx - (n > 5 ? 60 : 0) + u * gap, y = 1024 - Math.abs(u) * 8 - Math.abs(Math.sin((beat * 0.5 + i * 0.25) * Math.PI)) * 26, pop = ease.outBack(clamp01((t - 1.85 - i * 0.07) / 0.35)); if (pop <= 0) return; v.char(id, { x, y: y + (1 - pop) * 260, h, pose: i % 2 ? 'cheer' : 'dance', mood: 'happy', face: u < 0 ? 1 : -1 }); skirt(g, v.player(id).char, x, y + (1 - pop) * 260, h, 1, Math.sin(v.clock * 6 + i) * 0.12); });
      v.char(solo, { x: 1740, y: 1062, h: 260, pose: 'sad', face: -1 });
      g.save(); g.translate(1740, 812); g.rotate(-0.12); g.drawImage(peel, -86, -44, 172, 100); g.restore();
    } else {
      crew.forEach((id, i) => { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), rows = Math.ceil(n / 2), x = cx + side * (400 + row * Math.min(190, 440 / Math.max(1, rows - 1))), y = 962 + row * 30; v.char(id, { x, y, h: 235, pose: (['sad', 'shrug', 'sit'] as Pose[])[i % 3]!, face: side < 0 ? 1 : -1 }); skirt(g, v.player(id).char, x, y, 235, 1, Math.sin(v.clock * 2 + i) * 0.04); });
      for (let i = 0; i < 9; i++) g.drawImage(peel, cx - 250 + (i % 5) * 86 + (i > 4 ? 46 : 0), 958 + (i > 4 ? 24 : -8), 150, 88);
      const y = 992 - Math.abs(Math.sin(beat * 0.5 * Math.PI)) * 20; v.char(solo, { x: cx, y, h: 520, pose: 'cheer', mood: 'happy' });
      glove(cx - 285, 560 + Math.sin(v.clock * 4) * 12, 2.4, 0, 2.7); glove(cx + 285, 560 + Math.cos(v.clock * 4) * 12, 2.4, 0, -2.7);
    }
    g.restore();
    return k >= 1;
  }

  return {
    frame(s, dt) {
      const beat = beatNow(), frozen = s.mood.call === 'freeze', now = v.clock;
      // Switched on in the middle of a call: the sign knows from the state what it missed.
      if (s.mood.call) { const at = now - v.time + Math.max(...CALLS.filter((c) => c <= v.time)); if (call.at < at - 1) call = { what: s.mood.call, at }; }
      if (startAt < 0 && v.time > 0.02) {
        // Lights down for a blink: everybody dives into a suit.
        startAt = now;
        for (const c of s.crew) if (c.st !== 'in') settled.add(c.id); // long back upstairs, if this screen came on late
        crew.forEach((_, i) => { const p = balcony(i, n); fx.burst({ x: p.x, y: p.y - 60, n: 16, kind: 'smoke', color: ['#fff1c9', '#ffd92e'], speed: 260, size: 62 }); }); v.sfx('whoosh_big', { vol: 0.6 });
      }
      if (finishAt >= 0 && finale(now - finishAt, beat)) {
        if (Math.floor(beat) !== lastBeat) { lastBeat = Math.floor(beat); fx.burst({ x: 960 + v.rng.range(-700, 700), y: 180, n: 12, kind: 'confetti', color: [C.yellow, C.hotPink, C.hotBlue, C.white], speed: 420, dir: Math.PI / 2, spread: 1.4, size: 30 }); }
        return;
      }
      dark = clamp01(dark + (s.mood.dark ? dt * 5 : -dt * 4));
      while (waves.length && now - waves[0]!.at > 1.6) waves.shift();

      floor(beat, s.mood.late);
      g.drawImage(wall, 0, 0, 1920, 356);
      onBalcony(s);
      // The front of the balcony hides their feet.
      g.drawImage(wall, 0, (226 / 356) * wall.height, wall.width, (130 / 356) * wall.height, 0, 226, 1920, 130);
      rail(s);
      doorman(s);

      for (let i = 0; i < GUESTS; i++) {
        const q = s.guests[i]!, l = looks[i]!, dx = q.x - l.x, dy = q.y - l.y, d = Math.hypot(dx, dy);
        if (d > 120) { l.x = q.x; l.y = q.y; l.face = i % 2 ? 1 : -1; } else {
          l.gait += d / 74; if (dt > 0) l.fast = d / dt > 220; l.rest = d > 0.6 ? 0 : l.rest + dt;
          if (q.m === M.walk && dt > 0) { if (Math.abs(dx) > 28 * dt) l.face = dx > 0 ? 1 : -1; if (Math.abs(dy) > 40 * dt) l.back = dy < -Math.abs(dx) * 0.55; } else if (q.m !== M.slip) l.back = false;
          l.x = q.x; l.y = q.y;
        }
        if (q.m === M.gone || q.m === M.slip) continue;
        for (const sh of shades) g.drawImage(sh.img, q.x - sh.ox, q.y - sh.oy, 180, 74);
      }
      for (const p of s.floor) g.drawImage(peel, p.x - 55, p.y - 34, 110, 64);
      light(s);
      fx.draw('back');

      // Everybody and every table by depth.
      for (let i = 0; i < GUESTS; i++) depth[i] = s.guests[i]!.y; for (let i = 0; i < 4; i++) depth[GUESTS + i] = TABLES[i]!.y + 8;
      order.sort((a, b) => depth[a]! - depth[b]!);
      for (const i of order) if (i < GUESTS) guest(s, i, beat, frozen); else { stampTable(g, tables[i - GUESTS]!, i - GUESTS); bell(i - GUESTS); }

      // Real bananas without their coat run for the nearest wall.
      for (let i = bares.length - 1; i >= 0; i--) {
        const b = bares[i]!, t = now - b.at, run = Math.max(0, t - 1.15), x = b.x + b.dir * (run * 260 + run * run * 260);
        if (x < -120 || x > 2040) { bares.splice(i, 1); continue; }
        stampBanana(g, bare, run ? 'run' : 'held', run ? t * 2.4 : t * 5, x, b.y, b.dir, false, 1.06);
        if (run) fx.burst({ x, y: b.y - 100, n: 12 * dt, kind: 'drop', color: '#cfe9ff', size: 16, speed: 160, dir: -Math.PI / 2 - b.dir * 0.8, spread: 0.4 });
        if (t < 1.7) speech(g, b.line, clamp(x, 160, 1760), b.y - 136, { size: 40, pop: ease.outBack(clamp01(t / 0.16)), fill: C.white, stroke: C.limb, color: C.limb, lw: 5, family: 'Bagel Fat One', bounds: { x: 20, y: 110, w: 1880, h: 930 } });
      }
      // Fakes without theirs.
      for (let i = reveals.length - 1; i >= 0; i--) {
        const r = reveals[i]!, t = now - r.at, slot = crew.indexOf(r.pid), f = characterFlight(r, slot, t), h = lerp(184, 142, f.k), pop = ease.outBack(clamp01(t / 0.2));
        if (f.k >= 1) { reveals.splice(i, 1); settled.add(r.pid); fx.burst({ x: f.x, y: f.y - 10, n: 8, kind: 'smoke', color: C.cream, size: 40, speed: 150 }); continue; }
        const y = f.y - (r.full && !f.k ? Math.abs(Math.sin(t * 9)) * 26 : 0);
        v.char(r.pid, { x: f.x, y, h: h * (0.6 + 0.4 * pop), pose: f.k ? 'fly' : r.full ? 'cheer' : 'hit', mood: r.full ? 'happy' : 'shock', spin: f.k && !r.full ? f.k * TAU : 0, face: r.x < 960 ? 1 : -1 });
        if (!f.k || r.full) skirt(g, v.player(r.pid).char, f.x, y, h, ease.outBounce(clamp01(t / 0.42)));
        if (!f.k) v.tag(r.pid, f.x, y - h - 10, { size: 32 });
      }

      blackout(s);
      reticle(s);
      marquee(now);
      // The arm: out, grip, and back with whatever came off.
      const ga = now - grabAt;
      if (grabbed >= 0 && ga < 1.05) {
        const q = s.guests[grabbed]!, gx = q.m === M.held ? q.x : grabX, gy = (q.m === M.held ? q.y : grabY) - 132, out = ease.outCubic(clamp01(ga / 0.2)), back = peelAt > grabAt ? ease.inQuad(clamp01((now - peelAt) / 0.34)) : 0, k = out * (1 - back), x = lerp(LAMP.x, gx, k), y = lerp(LAMP.y, gy, k), a = Math.atan2(gy - LAMP.y, gx - LAMP.x);
        if (k > 0.01) { arm(x, y); if (back) { g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2 + Math.sin(now * 30) * 0.2); g.drawImage(peel, -66, -10, 132, 77); g.restore(); } glove(x, y, 1.05, ga > 0.2 ? 1 : 0, a - Math.PI / 2); }
        if (back >= 1) grabbed = -1;
      }
      while (hops.length && now - hops[0]!.at > 0.9) hops.shift();
      for (let i = tosses.length - 1; i >= 0; i--) {
        const t = tosses[i]!, k = (now - t.at) / 0.42;
        if (k >= 1) { fx.burst({ x: t.x1, y: t.y1, n: t.ok ? 22 : 7, kind: 'dot', color: ['#fff3c4', '#ffe07a', '#fffaf0'], speed: 460, size: 21 }); if (t.ok) fx.shake(0.16); tosses.splice(i, 1); continue; }
        for (let q = 0; q < 6; q++) { const e = clamp01(k - q * 0.03), r = 11 - q; g.fillStyle = q % 2 ? '#ffe07a' : '#fff3c4'; g.beginPath(); g.arc(lerp(t.x0, t.x1, e) + Math.sin(q * 2.1) * 20, lerp(t.y0, t.y1, e) - Math.sin(e * Math.PI) * 160 + Math.cos(q * 1.7) * 14, r, 0, TAU); g.fill(); }
      }
      if (Math.floor(beat) !== lastBeat) lastBeat = Math.floor(beat);
      if (finishAt >= 0) finale(now - finishAt, beat);
    },

    event(name, d, s) {
      const now = v.clock;
      if (name === 'call') { call = { what: d.call, at: now }; waves.push({ x: BOOTH.x, y: FLOOR_Y, at: now, color: d.call === 'freeze' ? '#8ff0ff' : C.yellow }); }
      else if (name === 'grab') { grabbed = d.i; grabAt = now; soloPose = 'throw'; soloMood = 'angry'; soloMoodTo = now + 0.6; const q = s.guests[d.i]!; grabX = q.x; grabY = q.y; }
      else if (name === 'peel') {
        peelAt = now; grabX = d.x; grabY = d.y;
        fx.burst({ x: d.x, y: d.y - 70, n: 20, kind: 'shard', color: [C.yellow, C.amber, C.cream], speed: 620, size: 26, floor: d.y });
        soloMoodTo = now + 1.6; soloPose = d.pid ? 'cheer' : 'shrug'; soloMood = d.pid ? 'happy' : 'shock';
        if (d.pid) {
          reveals.push({ pid: d.pid, x: d.x, y: d.y, at: now, full: false }); waves.push({ x: d.x, y: d.y, at: now, color: v.player(d.pid).color });
          fx.text(clamp(d.x, 260, 1660), d.y - 296, 'GOT ONE!', { color: soloInfo.color, size: 84 }); fx.shake(0.4); fx.hitstop(0.06);
        // Picked by the peels left: every screen knows them, so all show the same remark, and they change with every peel.
        } else { bares.push({ x: d.x, y: d.y, at: now, line: OFFENDED[s.peels.left % OFFENDED.length]!, dir: d.x < 960 ? -1 : 1 }); fx.shake(0.15); }
      } else if (name === 'full') {
        reveals.push({ pid: d.pid, x: d.x, y: d.y, at: now, full: true }); waves.push({ x: d.x, y: d.y, at: now, color: C.yellow });
        fx.text(clamp(d.x, 300, 1620), d.y - 300, 'BURP!', { color: v.player(d.pid).color, size: 96 }); fx.burst({ x: d.x, y: d.y - 90, n: 26, kind: 'star', color: [C.yellow, C.white, C.hotPink], speed: 560, size: 34 }); fx.shake(0.3);
      } else if (name === 'taste') { rang[d.t] = now; const t = TABLES[d.t]!; fx.burst({ x: t.x, y: t.y - 130, n: 12, kind: 'dot', color: [C.yellow, C.white, C.hotPink], speed: 420, size: 15, dir: -Math.PI / 2, spread: 1 }); }
      else if (name === 'slip') { const l = looks[d.i]!; l.slipAt = now; fx.burst({ x: d.x, y: d.y, n: 7, kind: 'dot', color: [C.yellow, C.cream], speed: 300, size: 14, dir: -Math.PI / 2, spread: 1.2 }); }
      else if (name === 'sneak') for (const pid of d.list as Pid[]) { settled.delete(pid); hops.push({ pid, at: now + rand(hops.length, 3) * 0.3 }); }
      else if (name === 'heckle') { const i = crew.indexOf(d.pid), p = balcony(i, n); tosses.push({ x0: p.x, y0: p.y - 90, x1: d.x, y1: d.y, at: now, ok: d.ok }); }
      else if (name === 'unmask') for (const u of d.list) { const q = s.guests[u.i]!; reveals.push({ pid: u.pid, x: q.x, y: q.y, at: now, full: true }); fx.burst({ x: q.x, y: q.y - 70, n: 12, kind: 'shard', color: [C.yellow, C.cream], speed: 460, size: 22 }); }
      else if (name === 'finish') { finishAt = now; won = d.winners; for (const id of won) { const p = v.player(id); warmChar(p.char, { h: 420, style: 'flat', color: p.color, mood: 'happy' }, ['cheer']); } crewWon = !won.includes(solo); v.sfx('applause', { vol: 0.7 }); }
    },
  };
});
