import { type PaintOpts } from '@/characters/paint';
import { arrowPath, bake, bubble, displayText, fillTexture, keyed, layoutText, mix, pattern, rand, ringGauge, shapePath, Spring, textBox } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { ghost, globe, LAMP, LINE, lit, PAPER, parts } from './craft';
import { PARTS, type Seat, type State } from './logic';

const NAVY = '#0d2a63', MONO = 'Share Tech Mono', CX = 960, CY = 376, SIZE = 0.87, DESK = 996;
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, gap = Math.min(364, 1850 / n), tall = n > 6 ? 208 : n > 5 ? 240 : 268, craft = parts();
  fx.style({ outline: NAVY, flat: true, textOutline: NAVY });
  const snow = Array.from({ length: 4 }, (_, f) => bake(256, 256, (c) => { c.fillStyle = '#7f92bd'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) { const q = rand(x * 3 + y * 71, f + 11); if (q > 0.45) { c.fillStyle = q > 0.8 ? '#dfe8ff' : q > 0.62 ? '#a9b8de' : '#52659a'; c.fillRect(x, y, q > 0.9 ? 12 : 6, 4); } } }));
  /** The sheet: grid, frame, and the remarks of people who have since left the project. */
  const sheet = bake(1920, 1080, (c) => {
    fillTexture(c, 'blueprint', 0, 0, 1920, 1080);
    c.strokeStyle = LINE; c.globalAlpha = 0.55; c.lineWidth = 4; c.strokeRect(26, 104, 1868, 950); c.lineWidth = 2; c.strokeRect(38, 116, 1844, 926);
    c.lineWidth = 3; c.setLineDash([26, 8, 5, 8]); c.beginPath(); c.moveTo(CX, 130); c.lineTo(CX, 720); c.moveTo(250, CY); c.lineTo(1670, CY); c.stroke();
    c.setLineDash([]); c.globalAlpha = 0.35; c.beginPath(); c.arc(CX, CY, 262, 0, TAU); c.stroke();
    c.globalAlpha = 0.8; c.fillStyle = LINE; c.font = `32px "${MONO}"`;
    c.textAlign = 'left'; ['FIG. 1', 'BROADCAST SATELLITE', 'NOT TO SCALE, SORRY'].forEach((t, i) => c.fillText(t, 62, 162 + i * 36));
    c.textAlign = 'right'; ['REV. 47', 'BUDGET: A SANDWICH', 'APPROVED BY NOBODY'].forEach((t, i) => c.fillText(t, 1858, 162 + i * 36));
    // Side drawings: what else is in the box
    c.textAlign = 'center'; c.fillText('FIG. 2: SPARE DUCK', 212, 550); c.fillText('FIG. 3: BUDGET', 1708, 550);
    c.save(); c.translate(204, 566); c.scale(0.95, 0.95); ghost(c, craft[8]!, 1); c.restore();
    c.setLineDash([11, 9]); c.lineWidth = 3; c.lineJoin = 'round'; for (const [y, h, w] of [[430, 26, 84], [462, 10, 94], [476, 12, 90], [494, 26, 84]] as const) { c.beginPath(); c.roundRect(1708 - w, y, w * 2, h, 9); c.stroke(); } c.beginPath(); c.moveTo(1708, 430); c.lineTo(1708, 388); c.arc(1708, 380, 9, Math.PI / 2, Math.PI * 2.4); c.stroke(); c.setLineDash([]);
  });
  const plan = bake(1280, 660, (c) => { c.translate(640, 330); for (const p of craft) ghost(c, p); });
  const built = bake(1280, 660, () => {}), bg = built.getContext('2d')!;

  const crew = keyed(() => ({ pop: new Spring(0, 3.2, 0.5), work: 9, yay: 9, ouch: 9, press: new Spring(0, 6, 0.4), late: 0, text: '' }));
  let done = 0, fresh = -1, freshAt = -9, fill = 0, ox = 0, oy = 0, tilt = 0, dodge: { x: number; y: number; at: number; ok: boolean } | null = null, hiss = 0, won: boolean | null = null, overAt = 0, flare = 0, shieldV = 0, stage = -1, stageAt = 0, thrust = 0;
  /** How far the light of the thing reaches: the drawing starts out in the dark, and every part pushes it back a little. */
  const light = new Spring(0, 1.5, 0.62), SHADE = [330, 470, 640];
  let sparks: { x: number; at: number; c: string }[] = [];

  const seatX = (i: number) => CX + (i - (n - 1) / 2) * gap;
  const mono = (text: string, x: number, y: number, size: number, color = LINE, align: CanvasTextAlign = 'center') => { g.font = `${size}px "${MONO}"`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y); };

  /** What somebody has in their hands, showing what it is set to. */
  function gadget(q: Seat, x: number, y: number, press: number, color: string) {
    const r = 46;
    g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = LINE; g.fillStyle = NAVY;
    if (q.kind === 'dial') {
      const a = -2 + ((Number(q.val) - 1) / 3) * 4;
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.lineWidth = 6; g.stroke(); g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 4; i++) { const b = -2 + (i / 3) * 4 - Math.PI / 2; g.moveTo(Math.cos(b) * 34, Math.sin(b) * 34); g.lineTo(Math.cos(b) * 41, Math.sin(b) * 41); } g.stroke();
      g.strokeStyle = color; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - Math.PI / 2) * 30, Math.sin(a - Math.PI / 2) * 30); g.stroke(); mono(q.val, 0, 26, 32, LAMP);
    } else if (q.kind === 'mode') { g.beginPath(); g.roundRect(-58, -32, 116, 64, 12); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(-34, -40, 9, 0, TAU); g.arc(34, -40, 9, 0, TAU); g.fill(); mono(q.val.toUpperCase(), 0, 2, 32, LAMP); } else if (q.kind === 'lever') {
      const d = DIR[(q.val.toLowerCase() || 'up') as keyof typeof DIR] ?? DIR.up, k = 0.35 + 0.65 * clamp01(press);
      g.beginPath(); g.roundRect(-48, 8, 96, 38, 12); g.fill(); g.lineWidth = 6; g.stroke(); g.lineWidth = 12; g.beginPath(); g.moveTo(0, 18); g.lineTo(d[0] * 40 * k, 10 - 44 + d[1] * 24 * k); g.stroke(); g.beginPath(); g.arc(d[0] * 40 * k, 6 - 44 + d[1] * 24 * k, 17, 0, TAU); g.fillStyle = color; g.fill(); g.lineWidth = 5; g.stroke();
    } else if (q.kind === 'tap') {
      const s = 1 + press * 0.25; g.scale(s, s);
      g.beginPath(); g.moveTo(-40, -8); g.lineTo(-12, -14); g.lineTo(34, -40); g.lineTo(34, 40); g.lineTo(-12, 14); g.lineTo(-40, 8); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 6; g.stroke();
      if (press > 0.1) { g.globalAlpha = clamp01(press); g.lineWidth = 6; for (const k of [0, 1]) { g.beginPath(); g.arc(34, 0, 26 + k * 20, -0.7, 0.7); g.stroke(); } g.globalAlpha = 1; } if (q.val) mono(q.val, 0, 0, 40, '#ffffff');
    } else if (q.kind === 'fader') { const u = Number(q.val) / 10; g.beginPath(); g.roundRect(-58, -22, 116, 44, 22); g.fill(); g.lineWidth = 6; g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(-38, 0); g.lineTo(38, 0); g.stroke(); g.beginPath(); g.roundRect(-38 + u * 76 - 13, -32, 26, 64, 9); g.fillStyle = color; g.fill(); g.lineWidth = 5; g.stroke(); g.beginPath(); g.roundRect(-26, -72, 52, 36, 9); g.fillStyle = NAVY; g.fill(); mono(q.val, 0, -53, 34, LAMP); } else for (let i = 0; i < 4; i++) { const on = press > 0.2 && q.val && i === (q.val.length + q.val.charCodeAt(1)) % 4; g.beginPath(); g.roundRect(-46 + (i % 2) * 48, -44 + Math.floor(i / 2) * 46, 42, 40, 10); g.fillStyle = on ? LAMP : i % 3 ? NAVY : color; g.fill(); g.lineWidth = 5; g.stroke(); }
    g.restore();
  }

  function bubbleFor(q: Seat, i: number, dt: number, s: State) {
    const c = crew(q.id), x = seatX(i), work = s.phase.st === 'work', pop = c.pop.step(work ? 1 : 0, dt);
    if (q.shout) c.text = q.shout; else if (work && q.late < 0.12) c.text = '';
    c.late = q.late < c.late ? q.late : damp(c.late, q.late, 6, dt);
    if (pop < 0.05) return;
    const to = v.players.find((p) => p.id === q.to), top = DESK - tall - 28, hot = c.late > 0.68, shakeX = hot ? Math.sin(v.clock * 22) * 2.5 : 0;
    if (!q.shout) {
      // Only their phone knows. It does look urgent, though.
      g.save(); g.translate(x + shakeX, top); g.scale(pop, pop); bubble(g, -36, -78, 72, 62, 0, 4, { fill: hot ? '#ffb27a' : LINE, stroke: NAVY, lw: 6 }); for (let k = -1; k <= 1; k++) { g.beginPath(); g.arc(k * 17, -47 + Math.sin(v.clock * 6 + k) * 4, 6, 0, TAU); g.fillStyle = NAVY; g.fill(); } g.restore(); return;
    }
    const w = Math.min(gap - 10, 320), size = n > 6 ? 32 : n > 5 ? 35 : 38, box = layoutText(c.text, w - 26, 200, { size, maxLines: 3 }), h = box.h + 34;
    g.save(); g.translate(x + shakeX, top); g.scale(pop, pop);
    bubble(g, -w / 2, -h - 18, w, h, 0, 6, { fill: hot ? '#ffd9a8' : LINE, stroke: to?.color ?? NAVY, lw: 9, r: 20 });
    textBox(g, c.text, -w / 2 + 12, -h - 18, w - 24, h - 10, { size, color: NAVY, maxLines: 3 });
    g.fillStyle = hot ? '#f0503a' : mix(PAPER, LINE, 0.3); g.beginPath(); g.roundRect(-w / 2 + 18, -36, (w - 36) * (1 - c.late), 8, 4); g.fill();
    if (to) { g.beginPath(); g.arc(-w / 2 + 4, -h - 14, 21, 0, TAU); g.fillStyle = NAVY; g.fill(); g.beginPath(); shapePath(g, to.shape, 13); g.save(); g.translate(-w / 2 + 4, -h - 14); g.beginPath(); shapePath(g, to.shape, 13); g.fillStyle = to.color; g.fill(); g.restore(); }
    g.restore();
  }

  function person(q: Seat, i: number, s: State, dt: number) {
    const p = v.player(q.id), c = crew(q.id), { st } = s.phase, x = seatX(i), o: PaintOpts = { x, y: DESK, h: tall, pose: 'idle', mood: 'focus', t: v.clock + i * 0.4 };
    c.work += dt; c.yay += dt; c.ouch += dt; const press = c.press.step(0, dt);
    if (q.nap && won === null) { o.pose = 'sleep'; o.mood = 'sleepy'; } else if (won !== null) { o.pose = won ? 'cheer' : 'shrug'; o.mood = won ? 'happy' : 'sad'; } else if (st === 'rocks') { const w = s.rock && q.ok ? DIR[s.rock.way] : null; o.pose = w ? 'jump' : 'idle'; o.mood = 'shock'; if (w) { o.lean = w[0] * 0.3; o.x += w[0] * 14; o.y += w[1] * 14; } else o.look = { x: 0, y: -1 }; } else if (st === 'flare') { o.pose = 'push'; o.mood = 'angry'; o.t = v.clock * 1.6; } else if (st === 'launch') { o.pose = q.ok ? 'cheer' : 'idle'; o.mood = q.ok ? 'happy' : 'shock'; } else if (q.jam) { o.pose = 'shrug'; o.mood = 'shock'; } else if (c.ouch < 0.9) { o.pose = 'hit'; o.mood = 'shock'; } else if (c.yay < 0.6) { o.pose = 'cheer'; o.mood = 'happy'; } else if (c.work < 0.4) o.pose = 'push'; else if (st === 'work' && q.shout) { o.pose = q.late > 0.68 ? 'cheer' : 'point'; o.mood = q.late > 0.68 ? 'angry' : 'normal'; const k = v.players.findIndex((r) => r.id === q.to); if (o.pose === 'point') o.face = k >= i ? 1 : -1; } else o.look = { x: 0, y: 1 };
    v.char(q.id, o);
    // Desk with the name of the gadget: the one thing everybody has to know about themselves.
    const w = Math.min(gap - 12, 316), hi = c.work < 0.3;
    g.beginPath(); g.roundRect(x - w / 2, DESK - 20, w, 70, 14); g.fillStyle = NAVY; g.fill(); g.lineWidth = hi ? 8 : 6; g.strokeStyle = hi ? LAMP : LINE; g.stroke(); g.fillStyle = p.color; g.beginPath(); g.roundRect(x - w / 2 + 9, DESK + 36, w - 18, 8, 4); g.fill();
    if (st === 'launch' || won !== null) { const k = q.ok || won ? 1 : 0; g.beginPath(); g.ellipse(x, DESK - 34 + k * 8, 56, 19, 0, 0, TAU); g.fillStyle = k ? LAMP : '#f0503a'; g.fill(); g.lineWidth = 6; g.strokeStyle = LINE; g.stroke(); }
    const flip = clamp01((v.clock - stageAt - i * 0.05) / 0.3);
    if (st !== 'rocks' && st !== 'flare' && st !== 'launch' && won === null) { g.save(); g.translate(x + w / 2 - 50, DESK - 66); g.scale(ease.outBack(flip) * 0.92, ease.outBack(flip) * 0.92); gadget(q, 0, 0, press, p.color); g.restore(); }
    const label = won !== null || st === 'launch' ? p.name.toUpperCase() : st === 'rocks' ? 'SWIPE' : st === 'flare' ? 'SHIELD' : q.jam ? 'JAMMED' : q.name.toUpperCase(), fit = Math.min(36, (w - 20) / (label.length * 0.55));
    mono(label, x, DESK + 11, fit, q.jam ? '#ffb27a' : '#ffffff');
  }

  function satellite(s: State, dt: number) {
    const { st } = s.phase, next = s.parts < PARTS ? craft[s.parts]! : null, t = v.clock;
    while (done < s.parts && (done < s.parts - 1 || t - freshAt > 0.4)) { bg.save(); bg.translate(640, 330); lit(bg, craft[done]!); bg.restore(); done++; }
    fill = damp(fill, next ? s.share : 0, 7, dt);
    let tx = 0, ty = 0, tl = Math.sin(t * 0.7) * 0.012;
    if (dodge) { const u = (t - dodge.at) / 0.75; if (u > 1) dodge = null; else { const e = Math.sin(clamp01(u) * Math.PI) ** 0.6; tx = dodge.x * e * (dodge.ok ? 470 : 40); ty = dodge.y * e * (dodge.ok ? 210 : 30); tl += dodge.ok ? dodge.x * e * 0.14 : Math.sin(u * 40) * 0.06 * (1 - u); } }
    if (st === 'launch') { tx += Math.sin(t * 47) * 7 * thrust; ty += Math.sin(t * 53) * 7 * thrust; }
    ox = damp(ox, tx, 22, dt); oy = damp(oy, ty, 22, dt); tilt = damp(tilt, won === false ? 0.24 : tl, won === false ? 2 : 22, dt);
    let x = CX + ox, y = CY + oy + Math.sin(t * 0.9) * 7, k = SIZE, behind = false;
    const age = v.clock - overAt;
    if (won) {
      // Up and out of the drawing, then round and round.
      const up = ease.inCubic(clamp01(age / 1.15)); y -= up * 900;
      if (age > 1.3) { const a = (age - 1.3) * 1.25 + 0.5, r = ease.outCubic(clamp01((age - 1.3) / 0.7)); k = (0.47 + 0.19 * Math.sin(a)) * (0.4 + 0.6 * r); x = CX + Math.cos(a) * 590; y = CY + 30 + Math.sin(a) * 120; behind = Math.sin(a) < 0; tilt = Math.cos(a) * -0.1; }
    } else if (won === false) y += ease.inOutQuad(clamp01(age / 2.2)) * 120;
    const paint = () => {
      g.save(); g.translate(x, y); g.rotate(tilt); g.scale(k, k);
      if (won === null || age < 0.2) { g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2); g.drawImage(plan, -640, -330); g.globalAlpha = 1; }
      if (st === 'launch' || (won && age < 1.4)) { const f = won ? 1.7 : thrust * (0.92 + 0.08 * Math.sin(t * 31)); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-50 + i * 14, 272); g.quadraticCurveTo(-40 + i * 8, 330 + f * 60, Math.sin(t * 40 + i) * 12, 290 + f * (180 - i * 44)); g.quadraticCurveTo(40 - i * 8, 330 + f * 60, 50 - i * 14, 272); g.closePath(); g.fillStyle = ['#f0503a', '#ff9a4d', LAMP][i]!; g.fill(); } g.lineWidth = 4; g.strokeStyle = LINE; g.stroke(); }
      g.drawImage(built, -640, -330);
      if (next && fill > 0.01) { g.save(); g.beginPath(); const h = (next.y1 - next.y0 + 20) * fill; g.rect(-640, next.y1 + 10 - h, 1280, h); g.clip(); g.globalAlpha = 0.85; lit(g, next); g.restore(); }
      if (next && st === 'work') { g.save(); g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4); ghost(g, next, 1); g.restore(); }
      if (fresh >= done) { const u = clamp01((t - freshAt) / 0.4), z = 1 + 0.22 * Math.sin(u * Math.PI), q = craft[fresh]!; g.save(); g.translate(q.x, q.y); g.scale(z, z); g.translate(-q.x, -q.y); lit(g, q); g.restore(); }
      // The screen has moods, too.
      if (s.parts > 0) { g.strokeStyle = NAVY; g.fillStyle = NAVY; g.lineWidth = 9; g.lineCap = 'round'; const sad = won === false || s.static > 0.6, shut = t % 3.4 < 0.13; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(-26 + d * 40, -4, 11, shut ? 2 : sad ? 10 : 15, 0, 0, TAU); g.fill(); } g.beginPath(); if (st === 'rocks' || st === 'flare') g.ellipse(-26, 46, 15, 18, 0, 0, TAU); else if (sad) g.arc(-26, 66, 26, Math.PI + 0.4, TAU - 0.4); else g.arc(-26, 26, 34, 0.35, Math.PI - 0.35); g.stroke(); }
      if (won && age > 1.5) for (let i = 0; i < 3; i++) { const u = (t * 0.7 + i / 3) % 1; g.globalAlpha = 1 - u; g.strokeStyle = LAMP; g.lineWidth = 12; g.beginPath(); g.arc(216, -272, 60 + u * 260, -1.5, 0.2); g.stroke(); g.globalAlpha = 1; }
      if (shieldV > 0.02) { g.lineCap = 'round'; g.lineWidth = 26; g.strokeStyle = 'rgba(13,42,99,.6)'; g.beginPath(); g.ellipse(0, 0, 650, 325, 0, Math.PI, TAU); g.stroke(); g.lineWidth = 16; g.strokeStyle = LAMP; g.beginPath(); g.ellipse(0, 0, 650, 325, 0, -Math.PI / 2 - (Math.PI / 2) * shieldV, -Math.PI / 2 + (Math.PI / 2) * shieldV); g.stroke(); }
      g.restore();
    };
    if (won && age > 1.2) {
      const r = ease.outBack(clamp01((age - 1.1) / 0.6)), orbit = (a0: number, a1: number) => { g.beginPath(); g.ellipse(CX, CY + 30, 590 * r, 120 * r, 0, a0, a1); g.setLineDash([18, 14]); g.lineWidth = 5; g.strokeStyle = LINE; g.stroke(); g.setLineDash([]); };
      orbit(Math.PI, TAU); if (behind) paint(); g.save(); g.translate(CX, CY + 10); g.scale(r, r); globe(g, 226, t * 0.25); g.restore(); orbit(0, Math.PI); if (!behind) paint();
    } else paint();
  }

  function night(s: State, dt: number, lift: number) {
    const u = light.step(won === false ? -0.3 : won ? 1.3 : s.parts / PARTS, dt); if (lift > 0) return;
    g.fillStyle = 'rgba(8,26,72,.27)';
    SHADE.forEach((r0, i) => { const r = Math.max(0, r0 + u * (760 + i * 130)); if (r > 1260) return; g.beginPath(); g.rect(0, 0, W, H); g.arc(CX + ox * 0.5, CY + 20 + oy * 0.5, r, 0, TAU, true); g.fill(); });
  }

  /** What has just been finished, with a line to it. */
  function callout(rocky: boolean) {
    const age = v.clock - freshAt; if (fresh < 0 || age > 2.4 || won !== null || rocky) return;
    const q = craft[fresh]!, u = ease.outCubic(clamp01((age - 0.15) / 0.3)), side = q.x > 0 ? 1 : -1, x = CX + q.x * SIZE, y = CY + q.y * SIZE, tw = layoutText(q.name, 900, 80, { size: 44, family: MONO }).w + 48, bx = clamp(x + side * 190, 60 + tw / 2, 1860 - tw / 2), by = clamp(y - 70, 300, 640);
    g.globalAlpha = clamp01((2.4 - age) * 4); g.strokeStyle = LAMP; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, bx, u), lerp(y, by, u)); g.stroke(); g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fillStyle = LAMP; g.fill();
    if (u > 0.6) { g.beginPath(); g.roundRect(bx - tw / 2, by - 36, tw, 72, 12); g.fillStyle = LAMP; g.fill(); g.lineWidth = 6; g.strokeStyle = NAVY; g.stroke(); mono(q.name, bx, by + 1, 44, NAVY); } g.globalAlpha = 1;
  }

  function rocks(s: State) {
    const r = s.rock; if (!r) return;
    const [dx, dy] = DIR[r.way], since = v.time - r.at, across = dx !== 0;
    // It comes down the middle when the way out is sideways, and from the side otherwise.
    const u = clamp01(since / 2.5), go = r.hit ? ease.inQuad(clamp01(since / 0.6)) : 0, x = across ? CX + 40 : lerp(lerp(-60, 330, u * (r.hit ? 0 : 1) + (r.hit ? 1 : 0)), 2300, go), y = across ? lerp(lerp(-20, 190, r.hit ? 1 : u), 1300, go) : CY + 20, R = 118;
    if (go < 1) {
      g.save(); g.translate(x, y); g.save(); g.rotate(across ? Math.PI / 2 : 0); g.strokeStyle = '#ff9a4d'; g.lineCap = 'round'; for (let i = -2; i <= 2; i++) { g.lineWidth = 13 - Math.abs(i) * 3; g.beginPath(); g.moveTo(-R * 0.7, i * 36); g.lineTo(-R - 130 + Math.abs(i) * 38 - Math.sin(v.clock * 20 + i) * 24, i * 26); g.stroke(); } g.restore();
      g.rotate(v.clock * 1.4); g.beginPath(); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, q = R * (0.8 + rand(i, r.no) * 0.3); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = '#7b5a8c'; g.fill(); g.lineWidth = 8; g.strokeStyle = LINE; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 5; for (const [a, b, c] of [[-30, -34, 24], [36, 20, 18], [-26, 44, 13]] as const) { g.beginPath(); g.arc(a, b, c, 0, TAU); g.stroke(); } g.restore();
    }
    if (!r.hit) {
      const p = ease.outBack(clamp01(since / 0.25)), k = 1 + 0.06 * Math.sin(v.clock * 9), ax = CX + dx * 560, ay = across ? CY : dy < 0 ? 350 : 540;
      g.save(); g.translate(ax + dx * Math.sin(v.clock * 9) * 16, ay + dy * Math.sin(v.clock * 9) * 16); g.rotate(Math.atan2(dy, dx)); g.scale(p * k, p * k);
      // The time runs out round the point of the arrow, where everybody is looking anyway.
      ringGauge(g, 104, 0, 116, 1 - clamp01(since / 2.5), { fill: '#ffffff', back: NAVY }); g.beginPath(); arrowPath(g, -150, 0, 310, 84, 0); g.fillStyle = LAMP; g.fill(); g.lineWidth = 12; g.strokeStyle = NAVY; g.lineJoin = 'round'; g.stroke(); g.restore();
      displayText(g, `${r.way.toUpperCase()}!`, CX, across ? 630 : dy < 0 ? 610 : 230, { size: 170, fill: '#ffffff', outline: NAVY, scale: p });
    }
  }

  function sun(s: State, dt: number) {
    const on = s.phase.st === 'flare'; flare = damp(flare, on ? 1 : 0, 3, dt); shieldV = on ? damp(shieldV, s.shield, 12, dt) : damp(shieldV, 0, 4, dt);
    if (flare < 0.02) return;
    g.fillStyle = `rgba(240,90,40,${0.34 * flare})`; g.fillRect(0, 0, 1920, 1080);
    g.save(); g.translate(CX, lerp(-620, -330, flare)); g.beginPath(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * TAU, r = 560 + (i % 2 ? 74 : 0) + Math.sin(i * 1.7 + v.clock * 7) * 24; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#ff8b3d'; g.fill(); g.lineWidth = 9; g.strokeStyle = LINE; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(0, 0, 510, 0, TAU); g.fillStyle = LAMP; g.fill(); g.lineWidth = 6; g.stroke(); g.restore();
  }

  /** Static creeps in from the edges, cell by cell. */
  function creep(s: State, dt: number) {
    hiss = damp(hiss, s.static, 4, dt); if (hiss < 0.015) return;
    g.fillStyle = pattern(g, snow[Math.floor(v.clock * (v.calm ? 3 : 9)) % 4]!, { scale: 1.5 }); g.globalAlpha = 0.86; g.beginPath();
    for (let cy = 0; cy < 14; cy++) for (let cx = 0; cx < 24; cx++) {
      const ex = Math.min(cx, 23 - cx) / 11.5, ey = Math.min(cy + 1, 15 - cy) / 7, need = 0.04 + Math.min(ex, ey) * 0.75 + rand(cx + cy * 31, 5) * 0.42 + (cy > 8 ? 0.28 : 0);
      const q = clamp01((hiss * 0.95 - need) * 9); if (q > 0) g.rect(cx * 80 + 40 * (1 - q), cy * 80 + 40 * (1 - q), 80 * q, 80 * q);
    }
    g.fill(); g.globalAlpha = 1;
  }

  return {
    frame(s, dt) {
      const { st } = s.phase;
      if (s.stage !== stage) { stage = s.stage; stageAt = v.clock; }
      const lift = won ? ease.inQuad(clamp01((v.clock - overAt) / 1.2)) * 1080 : 0;
      g.drawImage(sheet, 0, lift); if (lift) { g.fillStyle = '#12306e'; g.fillRect(0, 0, 1920, lift); for (let i = 0; i < 90; i++) { const y = rand(i, 2) * 1080 - 1080 + lift; if (y > 0) { g.fillStyle = LINE; g.globalAlpha = 0.4 + rand(i, 3) * 0.6; g.beginPath(); g.arc(rand(i, 1) * 1920, y, 2 + rand(i, 4) * 3, 0, TAU); g.fill(); } } g.globalAlpha = 1; }
      night(s, dt, lift);
      sun(s, dt);
      // Everybody is wired to the thing. On the big button the current shows.
      if (won === null || won === false) { g.strokeStyle = LINE; g.lineWidth = 3; g.globalAlpha = 0.4; g.beginPath(); s.seats.forEach((_, i) => { const x = seatX(i); g.moveTo(x, DESK - 20); g.bezierCurveTo(x, 700, CX + (x - CX) * 0.3, 760, CX + (x - CX) * 0.12, 660); }); g.stroke(); g.globalAlpha = 1; }
      if (st === 'launch' && won === null) { g.strokeStyle = LAMP; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); s.seats.forEach((q, i) => { if (!q.ok) return; const x = seatX(i); g.moveTo(x, DESK - 20); g.bezierCurveTo(x, 700, CX + (x - CX) * 0.3, 760, CX + (x - CX) * 0.12, 660); }); g.stroke(); }
      thrust = damp(thrust, st === 'launch' ? 0.22 + 0.9 * (s.seats.filter((q) => q.ok).length / n) : 0, 7, dt);
      satellite(s, dt);
      sparks = sparks.filter((q) => v.clock - q.at < 0.5);
      for (const q of sparks) for (let k = 0; k < 4; k++) { const u = clamp01((v.clock - q.at) / 0.5 - k * 0.05), w = 1 - u, x = w ** 3 * q.x + 3 * w * w * u * q.x + 3 * w * u * u * (CX + (q.x - CX) * 0.3) + u ** 3 * (CX + (q.x - CX) * 0.12), y = w ** 3 * (DESK - 20) + 3 * w * w * u * 700 + 3 * w * u * u * 760 + u ** 3 * 660; g.beginPath(); g.arc(x, y, 17 - k * 3.5, 0, TAU); g.fillStyle = k ? LAMP : '#ffffff'; g.fill(); }
      if (st === 'rocks') rocks(s);
      s.seats.forEach((q, i) => person(q, i, s, dt));
      s.seats.forEach((q, i) => bubbleFor(q, i, dt, s));
      callout(!!s.rock);
      if (st === 'flare' && v.time - s.phase.at > 1.15) displayText(g, `SHIELD ${Math.round(shieldV * 100)}%`, CX, 655, { size: 90, fill: LAMP, outline: NAVY });
      creep(s, dt);
      // Names until somebody has something to say; from then on the desks tell who is who.
      if (won === null && s.stage === 0 && v.time < 6) s.seats.forEach((q, i) => { const a = clamp01(1 - crew(q.id).pop.x * 3); if (a) v.tag(q.id, seatX(i), DESK - tall - 54, { size: n > 6 ? 28 : 34, alpha: a }); });
    },

    event(name, d, s) {
      const at = (id: Pid) => seatX(v.players.findIndex((p) => p.id === id));
      if (name === 'move') { const c = crew(d.id); c.work = 0; c.press.kick(8); } else if (name === 'done') {
        const a = crew(d.by), b = crew(d.to); a.yay = 0; a.pop.kick(-9); a.late = 0; b.work = 0;
        sparks.push({ x: at(d.to), at: v.clock, c: LAMP }); fx.burst({ x: at(d.by), y: DESK - tall - 60, n: d.loud ? 16 : 7, kind: 'star', color: [LAMP, '#ffffff'], speed: d.loud ? 480 : 330, size: d.loud ? 24 : 18 });
        if (d.loud) fx.text(clamp(at(d.by), 190, 1730), DESK - tall - 90, 'Loud and clear!', { color: LAMP, size: n > 6 ? 42 : 52 });
      } else if (name === 'jam') {
        const x = at(d.id) + Math.min(gap - 12, 316) / 2 - 50; crew(d.id).press.kick(14); fx.burst({ x, y: DESK - 80, n: 12, kind: 'smoke', color: ['#dfe8ff', '#9fb2dd'], speed: 200, size: 46 });
      } else if (name === 'miss') {
        for (const id of [d.by, d.to]) crew(id).ouch = 0;
        const x = at(d.by); fx.burst({ x, y: DESK - tall - 70, n: 12, kind: 'bolt', color: ['#dfe8ff', '#7f92bd'], speed: 420, size: 26 }); fx.text(x, DESK - tall - 70, 'Too late', { color: '#ffb27a', size: 54 }); fx.shake(0.3);
      } else if (name === 'part') { fresh = d.i; freshAt = v.clock; const q = craft[d.i]!; fx.ring(CX + q.x * SIZE, CY + q.y * SIZE, { color: LAMP, to: 220, width: 14 }); fx.burst({ x: CX + q.x * SIZE, y: CY + q.y * SIZE, n: 20, kind: 'star', color: [LAMP, '#ffffff'], speed: 520, size: 24 }); } else if (name === 'rock') {
        const [x, y] = DIR[d.way as keyof typeof DIR]; dodge = { x, y, at: v.clock, ok: d.ok };
        fx.text(CX, d.way === 'down' ? 220 : 620, d.ok ? 'Missed us!' : 'Clonk.', { color: d.ok ? LAMP : '#ffb27a', size: 110 }); if (!d.ok) { fx.shake(0.7); fx.burst({ x: CX, y: CY, n: 22, kind: 'shard', color: [LINE, '#7f92bd'], speed: 700, size: 30 }); }
      } else if (name === 'flare') { fx.text(CX, 560, d.ok ? 'Sun block works' : 'Crispy.', { color: d.ok ? LAMP : '#ffb27a', size: 110 }); if (!d.ok) fx.shake(0.7); } else if (name === 'finish') {
        won = s.won ?? d.success !== false; overAt = v.clock; fx.clear(); if (won) { fx.shake(0.7); for (const x of [300, 1620]) fx.burst({ x, y: 940, n: 50, kind: 'confetti', color: [LAMP, LINE, '#ff8fcb', '#4fd18b'], dir: -Math.PI / 2, spread: 0.6, speed: 1300, gravity: 1100, size: 26, life: 2.6 }); }
      }
    },
  };
}, { fonts: [MONO] });
