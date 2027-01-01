import { displayText, INK, keyed, mix, rand, shade, Spring, starPath, withAlpha, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, POSE_SEC, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { blink, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import { BIG, crowd, RUSH, START, SWING, type Pal, type State } from './logic';
import { awning, badge, bell, board, booth, CREAM, CX, fair, fake, flags, lip, mallet, pow, plate, puck, put, RED, ROWS, spot, ticket, TOWER, tower, YEL } from './art';

/** Stickers move in a few held poses per loop. That also keeps the drawings of eight big characters in memory. */
const held = (pose: Pose, t: number, n = 3) => (((Math.floor((t / POSE_SEC[pose]) * n) % n) + 0.5) / n) * POSE_SEC[pose];

export default defineView2D<State>((v) => {
  const { fx } = v, solo = v.solo!, crew = v.teams[1]!, big = crew.length >= BIG;
  fx.style({ outline: '#ffffff', textOutline: INK });
  const sky = [fair(false), fair(true)], stall = [booth(false), booth(true)], roof = [awning(false), awning(true)], table = board(), pole = tower(), ding = bell(), mark = puck(), line = flags(), numbers = Array.from({ length: 9 }, (_, h) => badge(h));
  const hammer = mallet(big), pink = ticket(false), gold = ticket(true), words = ['BONK!', 'BOP!', 'THWACK!'].map((w, i) => pow(w, ['#ff9a3d', '#ff5148', '#7a4bd6'][i]!)), oops = pow('FAKE!', '#b9763f');
  const copies = new Map(crew.map((id) => { const p = v.player(id); return [id, fake(p.char, p.color)] as const; }));

  const shake = keyed(() => new Spring(0, 5, 0.18)), pop = keyed(() => ({ at: -9, hit: -9, last: 0 })), level = new Spring(0, 1.6, 0.4), clang = new Spring(0, 4, 0.1);
  const N = crew.length, [TWO, THREE] = crowd(N), sign = plate(N * 76 + 34), times = new Spring(0, 4, 0.35), eyesAt = new Float64Array(9).fill(-9);
  let hands = { x: CX + 190, face: -1 as 1 | -1 }, bang: { x: number; y: number; at: number; k: number } | null = null, over: { at: number; crew: boolean } | null = null, dusk = 0, ringing = 0, seen = 0, rushAt = -9;

  /** Where the lower face of the mallet is. */
  function head(s: State): { x: number; y: number; rot: number; z: number; sy: number } {
    const k = s.mallet, i = Math.max(0, Math.min(2, k.y)), a = ROWS[Math.floor(i)]!, b = ROWS[Math.ceil(i)]!, f = i - Math.floor(i), y = lerp(a.y, b.y, f), dx = lerp(a.dx, b.dx, f), h = lerp(a.h, b.h, f), z = lerp(0.72, 0.94, i / 2), age = v.time - k.at;
    const x = CX + (k.x - 1) * dx, high = y - h - 46 + Math.sin(v.clock * 3.2) * 7;
    if (k.m === 'swing') { const q = clamp01(age / SWING), up = Math.sin(clamp01(q / 0.45) * Math.PI) * 46, d = ease.inCubic(clamp01((q - 0.3) / 0.7)); return { x, y: lerp(high - up, y - 18, d), rot: lerp(0.22, 0, d), z, sy: 1 + d * 0.12 }; }
    if (k.m === 'hit') { const q = clamp01(age / 0.3); return { x, y: lerp(y - h * 0.34, high, ease.inOutCubic(clamp01((q - 0.35) / 0.65))), rot: 0, z, sy: q < 0.4 ? lerp(0.62, 1, q / 0.4) : 1 }; }
    if (k.m === 'stuck') { const q = clamp01(age / 0.7); return { x: x + Math.sin(v.clock * 38) * 5 * (q > 0.25 && q < 0.8 ? 1 : 0), y: lerp(y + 6, high, ease.inCubic(clamp01((q - 0.72) / 0.28))), rot: Math.sin(v.clock * 19) * 0.09 * (1 - q), z, sy: q < 0.16 ? lerp(0.7, 1, q / 0.16) : 1 }; }
    if (k.m === 'fake') { const q = clamp01(age / 1.2); return { x: x + Math.sin(q * 34) * 70 * (1 - q), y: high - Math.abs(Math.sin(q * 17)) * 60 * (1 - q), rot: Math.sin(q * 34) * 0.6 * (1 - q), z, sy: 1 }; }
    return { x, y: high, rot: 0.2 + Math.sin(v.clock * 2.4) * 0.05, z, sy: 1 };
  }

  function strip(g: G, x: number, y: number, n: number, dir: number, img: HTMLCanvasElement, seed: number) {
    const k = Math.min(n, 12); let a = -0.35 * dir, px = x, py = y;
    for (let i = 0; i < k; i++) { a += dir * (0.26 + Math.sin(v.clock * 6 + i * 0.7 + seed) * 0.08); const nx = px + Math.cos(a) * 42 * dir, ny = py + Math.sin(a * dir) * 42; g.save(); g.translate((px + nx) / 2, (py + ny) / 2); g.rotate(Math.atan2(ny - py, nx - px)); g.drawImage(img, -24, -15, 48, 30); g.restore(); px = nx; py = ny; }
  }

  /** Somebody in a hole. Everything below the front lip is cut away. */
  function inHole(g: G, hole: number, draw: (x: number, y: number, h: number) => void) {
    const p = spot(hole), dx = shake(hole).x;
    g.save(); g.beginPath(); g.moveTo(p.x - p.rx - 230, p.y); g.lineTo(p.x - p.rx - 230, 60); g.lineTo(p.x + p.rx + 230, 60); g.lineTo(p.x + p.rx + 230, p.y); g.lineTo(p.x + p.rx + dx, p.y); g.ellipse(p.x + dx, p.y, p.rx, p.ry, 0, 0, Math.PI); g.closePath(); g.clip();
    draw(p.x + dx, p.y + p.ry * 0.62 + p.h * 0.26, p.h * 1.26); g.restore(); lip(g, hole, dx);
  }

  function pal(g: G, s: State, p: Pal, under: boolean) {
    if (p.hole < 0) return;
    const who = v.player(p.id), k = pop(p.id), i = crew.indexOf(p.id), now = v.clock, hitAge = now - k.hit, sq = p.st === 'dizzy' && hitAge < 0.32 ? lerp(0.42, 0.86, ease.outBack(clamp01(hitAge / 0.32))) : p.st === 'dizzy' ? 0.86 : 1 + Math.sin(clamp01((now - k.at) / 0.3) * Math.PI) * 0.14;
    let pose: Pose = 'cheer', mood: Mood = 'happy', steps = 3;
    if (under && p.st === 'up') { mood = 'shock'; pose = 'shrug'; steps = 1; }
    if (p.st === 'under') { pose = 'duck'; mood = 'focus'; steps = 1; }
    if (p.st === 'dizzy') { pose = 'dizzy'; mood = 'dead'; steps = 1; }
    inHole(g, p.hole, (x, y, h) => {
      const o: PaintOpts = { x, y: y + (1 - ease.outCubic(p.lift)) * h * 1.08, h, pose, mood, t: held(pose, now + i * 0.37, steps), view: 'front', face: i % 2 ? 1 : -1, squash: sq, lean: Math.sin(now * (under ? 26 : 5 + Math.min(8, p.n)) + i) * (p.st === 'up' ? 0.05 : p.st === 'dizzy' ? 0.12 : 0) };
      v.char(p.id, o);
      if (p.st === 'up' && p.n) { const hand = handOf(who.char, { ...o, style: 'sticker' }); strip(g, hand.x, hand.y, p.n, hand.x < x ? -1 : 1, s.rush ? gold : pink, i); }
    });
    const q = spot(p.hole), top = q.y - q.h * Math.max(0.2, p.lift) * (p.st === 'dizzy' ? 0.66 : 1);
    if (p.st === 'dizzy' && p.lift > 0.3) for (let j = 0; j < 4; j++) { const a = now * 3.4 + (j / 4) * TAU; g.fillStyle = j % 2 ? YEL : '#ffffff'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); starPath(g, q.x + Math.cos(a) * q.rx * 0.72, top - 8 + Math.sin(a) * 17, 17); g.stroke(); g.fill(); }
    if (p.st === 'up' && p.n) { const z = 1 + Math.max(0, 0.18 - (now - k.last)) * 2; displayText(g, `${p.n * (s.rush ? 2 : 1)}`, q.x + q.rx * 0.8, q.y - q.h * 0.72, { size: 78, scale: (z * (56 + Math.min(22, p.n * 2))) / 78, fill: s.rush ? YEL : '#ffffff', outline: INK, outlineW: 16, depth: 6 }); }
  }

  /** How high everybody's eyes sit, as a share of the body: the mallet player's face has to show between awning and table. */
  const EYES: Record<string, number> = { axl: 0.65, finn: 0.75, prickles: 0.57, crabonara: 0.62, toastmaster: 0.52, snackula: 0.35, honk: 0.86, morel: 0.49, tina: 0.66, nori: 0.49 };
  const eyeAt = EYES[v.player(solo).char] ?? 0.62, tall = eyeAt < 0.4 || eyeAt > 0.8 ? 540 : eyeAt < 0.55 ? 470 : 420;
  function hitman(s: State, hd: { x: number; y: number; z: number }) {
    const k = s.mallet, side = k.x > 1.4 ? -1 : 1, want = CX + (k.x - 1) * 236 + side * 262;
    hands.x = damp(hands.x, want, 9, v.clock - seen); hands.face = hd.x > hands.x ? 1 : -1;
    const lost = over?.crew, mood: Mood = lost ? 'sad' : over ? 'happy' : k.m === 'stuck' ? 'angry' : k.m === 'fake' ? 'shock' : k.m === 'hit' ? 'happy' : 'focus', pose: Pose = lost ? 'sad' : over ? 'cheer' : k.m === 'fake' ? 'dizzy' : 'drive';
    const heave = k.m === 'stuck' ? Math.abs(Math.sin(v.clock * 14)) * 12 : 0;
    v.char(solo, { x: hands.x, y: 298 + eyeAt * tall + heave, h: tall, pose, mood, t: held(pose, v.clock, pose === 'cheer' ? 3 : 1), view: 'front', face: hands.face, lean: hands.face * (k.m === 'swing' ? 0.2 : 0.06) + Math.sin(v.clock * 2.4) * 0.025 });
  }
  function handle(g: G, hd: { x: number; y: number; z: number; rot: number }) {
    const x0 = hands.x + hands.face * 66, y0 = 420, a = Math.atan2(hd.y - 118 * hd.z - y0, hd.x - x0), x1 = hd.x - Math.cos(a) * 90 * hd.z, y1 = hd.y - 118 * hd.z;
    g.lineCap = 'round';
    for (const [w, c] of [[48, 'rgba(23,18,43,.2)'], [44, '#ffffff'], [27, '#a5673a'], [15, '#d2935a']] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0 - Math.cos(a) * 46, y0 - Math.sin(a) * 46 + (w === 48 ? 8 : 0)); g.lineTo(x1, y1 + (w === 48 ? 8 : 0)); g.stroke(); }
    // both fists on the grip
    const c = v.player(solo).color; for (const d of [0, 46]) { const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; for (const [r, f] of [[27, '#ffffff'], [20, INK], [17, c]] as const) { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }
  }

  /** On the awning: one bulb for every pal who is up. Enough of them and the tickets come at double or triple speed. */
  function bulbs(g: G, s: State, dt: number) {
    times.step(s.boost > 1 && !over ? 1 : 0, dt);
    put(g, sign, CX, 140, (N * 76 + 34) / 2, 42);
    for (let i = 0; i < N; i++) {
      const x = CX + (i - (N - 1) / 2) * 76, on = i < s.up && !over, mark = i === TWO - 1 ? 'x2' : i === THREE - 1 ? 'x3' : '';
      g.fillStyle = on ? YEL : '#43385f'; g.beginPath(); g.arc(x, 140, on ? 31 : 28, 0, TAU); g.fill();
      if (on) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - 11, 127, 9, 6, -0.6, 0, TAU); g.fill(); }
      if (mark) displayText(g, mark, x, 142, { size: 36, fill: on ? INK : '#cfc3ea', outline: null });
    }
    if (times.x < 0.2) return;
    const w = (N * 76 + 34) / 2, z = times.x * (1 + Math.sin(v.clock * 9) * 0.03);
    displayText(g, `x${Math.max(2, s.boost)}`, CX + w + 88, 142, { size: 108, scale: z, fill: YEL, outline: INK, outlineW: 20, depth: 8, rot: 0.06 });
    if (s.boost === 3) displayText(g, s.up >= N ? 'ALL UP!' : 'PACKED!', CX - w - 172, 142, { size: 88, scale: z, fill: YEL, outline: INK, outlineW: 18, depth: 8, rot: -0.05, maxW: 300 });
  }
  /** Somebody has been sitting in the dark for a while. */
  function eyes(g: G, hole: number, hd: { x: number }) {
    const a = v.clock - eyesAt[hole]!; if (a > 1.3) return;
    const p = spot(hole), open = Math.min(clamp01(a / 0.12), clamp01((1.3 - a) / 0.12)) * (a > 0.6 && a < 0.72 ? 0.1 : 1), r = 13 + Math.floor(hole / 3) * 2, look = Math.max(-1, Math.min(1, (hd.x - p.x) / 300));
    for (const d of [-1, 1]) { g.fillStyle = '#fff8d8'; g.beginPath(); g.ellipse(p.x + d * r * 1.35, p.y - 2, r, r * 1.15 * open, 0, 0, TAU); g.fill(); if (open > 0.4) { g.fillStyle = INK; g.beginPath(); g.arc(p.x + d * r * 1.35 + look * r * 0.45, p.y - 4, r * 0.46, 0, TAU); g.fill(); } }
  }

  function meter(g: G, s: State, dt: number) {
    const full = clamp01(s.total / s.target); level.step(over?.crew ? 1 : full, dt); clang.step(0, dt);
    const { x, top, bottom } = TOWER, y = lerp(bottom, top + 14, Math.min(1.02, level.x)), wob = clang.x * 0.08;
    put(g, pole, x, 1072, 115, 890, wob * 0.2);
    // lamps up the sides, lit as far as the marker
    for (let i = 0; i < 10; i++) for (const d of [-1, 1]) { const ly = bottom - i * 60, on = (bottom - ly) / (bottom - top) <= level.x + 0.02; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + d * 70, ly, 14, 0, TAU); g.fill(); g.fillStyle = on ? (s.rush && !blink(v.clock + i * 0.04, 0.6) ? '#fff3c4' : YEL) : '#8a7a9c'; g.beginPath(); g.arc(x + d * 70, ly, 9, 0, TAU); g.fill(); }
    put(g, ding, x, top - 40, 60, 50, wob, 1.15);
    put(g, mark, x, y, 75, 28, 0, 1 + Math.abs(level.v) * 0.05);
    // score plate
    g.save(); g.translate(x, 972); g.rotate(-0.03); g.fillStyle = 'rgba(23,18,43,.25)'; g.beginPath(); g.roundRect(-146, -58, 292, 140, 26); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-152, -72, 304, 146, 28); g.fill(); g.fillStyle = INK; g.beginPath(); g.roundRect(-142, -62, 284, 126, 20); g.fill(); g.restore();
    displayText(g, `${s.total}`, x, 948, { size: 82, scale: 1 + Math.min(0.2, Math.abs(level.v) * 0.12), fill: s.rush ? YEL : '#ffffff', outline: null, rot: -0.03 }); displayText(g, `of ${s.target} tickets`, x + 2, 1008, { size: 34, family: 'Gabarito', weight: 800, fill: '#d9cfee', outline: null, rot: -0.03, maxW: 250 });
  }

  return {
    frame(s, dt) {
      const g = v.g, now = v.clock; seen ||= now - dt;
      dusk = damp(dusk, v.time > RUSH ? 1 : 0, 1.4, dt);
      const both = (a: readonly (HTMLCanvasElement)[]) => { g.drawImage(a[0]!, 0, 0); if (dusk > 0.01) { g.globalAlpha = dusk; g.drawImage(a[1]!, 0, 0); g.globalAlpha = 1; } };
      both(sky);
      for (let i = 0; i < 5; i++) { const y = 1180 - ((now * (26 + i * 5) + i * 330) % 1500), x = [70, 1890, 150, 1600, 1840][i]! + Math.sin(now * 0.7 + i) * 24, c = [RED, YEL, '#ff7eb6', '#7a4bd6', '#35d07f'][i]!; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 48); g.quadraticCurveTo(x + 12, y + 90, x - 4, y + 130); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, 43, 52, 0, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 36, 45, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(x - 13, y - 16, 7, 13, 0.4, 0, TAU); g.fill(); }
      both(stall); g.drawImage(line, 0, 0);
      const hd = head(s), final = over ? now - over.at : -1;
      if (!over || final < (over.crew ? 0.5 : 0.9)) hitman(s, hd);
      put(g, roof[dusk > 0.5 ? 1 : 0]!, CX, 84, 720, 0);
      for (let i = 0; i < 17; i++) { const lit = s.rush ? blink(now + (i % 2) * 0.2, 0.5) : (i + Math.floor(now * 1.5)) % 3 !== 0; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(CX - 704 + i * 88, 178, 12, 0, TAU); g.fill(); g.fillStyle = lit ? '#ffe27a' : '#d08a3a'; g.beginPath(); g.arc(CX - 704 + i * 88, 178, 8, 0, TAU); g.fill(); }
      g.drawImage(table, 0, 0);

      // ---- the shadow says where the mallet will land
      const t = spot(s.mallet.hole);
      if (!over) { const x = hd.x, q = clamp01(1 - (t.y - hd.y) / 420); g.globalAlpha = 0.34 + q * 0.2; g.fillStyle = INK; for (const d of big ? [-1, 0, 1] : [0]) { const nx = (s.mallet.hole % 3) + d; if (nx < 0 || nx > 2) continue; g.globalAlpha = d ? 0.16 : 0.34 + q * 0.2; g.beginPath(); g.ellipse(x + d * t.dx, t.y, t.rx * 0.98, t.ry * 0.98, 0, 0, TAU); g.fill(); } g.globalAlpha = 1; g.strokeStyle = YEL; g.lineWidth = 7; g.setLineDash([26, 17]); g.lineDashOffset = -now * 46; g.beginPath(); g.ellipse(t.x, t.y, t.rx + 34, t.ry + 25, 0, 0, TAU); g.stroke(); g.setLineDash([]); }

      for (let row = 0; row < 3; row++) for (let c = 0; c < 3; c++) {
        const hole = row * 3 + c, sp = shake(hole); sp.step(0, dt);
        if (Math.abs(sp.x) > 0.4) lip(g, hole, sp.x);
        if (!over) eyes(g, hole, hd);
        for (const f of s.fakes) if (f.hole === hole) inHole(g, hole, (x, y, h) => put(g, copies.get(f.like)!, x, y + (1 - ease.outBack(clamp01(f.lift))) * h * 1.1 - h * 0.12, 160, 330, Math.sin(now * 5 + f.id) * 0.07, h / 330));
        if (!over?.crew || final < 0.3) for (const p of s.pals) if (p.hole === hole) pal(g, s, p, s.mallet.hole === hole && (s.mallet.m === 'aim' || s.mallet.m === 'swing') && Math.abs(hd.x - spot(hole).x) < 60);
        if (over && !over.crew && final > 0.5) { const i = [3, 5, 0, 2, 6, 8, 1].indexOf(hole); if (i >= 0 && i < crew.length) { const id = crew[i]!; inHole(g, hole, (x, y, h) => v.char(id, { x, y: y + h * 0.34 + (1 - clamp01((final - 0.5) / 0.3)) * h, h, pose: 'dizzy', mood: 'dead', t: held('dizzy', 0, 1), view: 'front', squash: 0.9, lean: Math.sin(now * 3 + i) * 0.12 })); } }
      }
      // ---- before the start everybody waves from a hole, so nobody has to look for themselves
      const wave = v.time <= 0 ? 1 : 1 - clamp01(v.time / 0.35);
      if (wave > 0) crew.forEach((id, i) => inHole(g, START[i]!, (x, y, h) => v.char(id, { x, y: y + (1 - wave) * h * 1.1, h, pose: 'cheer', mood: 'happy', t: held('cheer', now + i * 0.3), view: 'front', face: i % 2 ? 1 : -1 })));
      if (wave > 0.4) v.tag(solo, hands.x + 40, 262, { size: 36 });
      for (let hole = 0; hole < 9; hole++) { const q = spot(hole), p = wave > 0.4 ? { id: crew[START.indexOf(hole)] } : over ? null : s.pals.find((o) => o.hole === hole && o.lift > 0.3); if (!p?.id) continue;
        // Names while everybody waves. With a full table only the shape stays, at the corner of the hole, clear of the head in the row below.
        if (wave > 0.4 || N < 5 || v.time < 3.4) v.tag(p.id, q.x - q.rx * 0.3, q.y + q.ry + 50, { size: 32 }); else v.tag(p.id, q.x + q.rx + 4, q.y + q.ry + 30, { size: 34, compact: true });
      }
      numbers.forEach((c, hole) => { const q = spot(hole); g.drawImage(c, q.x - q.rx - 16 - c.width / 2, q.y + 6 - c.height / 2); });
      // ---- mallet on top of everything on the table
      if (!over || (over.crew && final < 0.5)) { handle(g, hd); put(g, hammer, hd.x, hd.y, 125, 188, hd.rot, hd.z * (big ? 1.14 : 1) * (2 - hd.sy), hd.z * (big ? 1.14 : 1) * hd.sy); }
      if (bang) { const a = now - bang.at; if (a < 0.55) { const z = ease.outBack(clamp01(a / 0.14)) * 0.86; g.globalAlpha = 1 - clamp01((a - 0.4) / 0.15); put(g, bang.k < 0 ? oops : words[bang.k]!, bang.x, bang.y, 210, 150, Math.sin(bang.at * 9) * 0.12, z); g.globalAlpha = 1; } }
      // on the awning, so it covers no hole
      const said = now - rushAt; if (said > 2.6 && !over && v.time > 0) bulbs(g, s, dt);
      if (said < 2.6 && !over) displayText(g, 'DOUBLE TICKETS!', CX, 152, { size: 116, scale: ease.outBack(clamp01(said / 0.3)) * (1 - ease.inCubic(clamp01((said - 2.35) / 0.25))), fill: YEL, outline: INK, outlineW: 22, depth: 9, rot: -0.02 });
      meter(g, s, dt);
      if (ringing > 0) { ringing -= dt; if (Math.floor(ringing * 4) !== Math.floor((ringing + dt) * 4)) { clang.v += 60; v.sfx('bell', { vol: 0.8, rate: 1 + rand(Math.floor(ringing * 4)) * 0.06 }); fx.ring(TOWER.x, TOWER.top - 40, { color: YEL, to: 200, width: 12 }); } fx.burst({ x: v.rng.range(100, 1800), y: 60, n: 26 * dt, image: gold, size: 60, speed: 160, dir: Math.PI / 2, spread: 0.5, gravity: 420, life: 2.6 }); }

      // ---- the pals jump out and dance, and somebody else gets to try the hole
      if (over?.crew && final > 0.3) {
        const bop = Math.max(0, Math.sin(now * 4.2)), low = 1 - Math.pow(bop, 0.5), rise = ease.outBack(clamp01((final - 0.7) / 0.4)), q = spot(1);
        if (rise > 0) { inHole(g, 1, (x, y, h) => v.char(solo, { x, y: y + (1 - rise) * h * 1.2, h: h * 1.14, pose: 'dizzy', mood: 'sad', t: held('dizzy', 0, 1), view: 'front', squash: 1 - low * 0.16, lean: Math.sin(now * 2.1) * 0.08 })); put(g, hammer, q.x + 14, q.y - 176 + low * 24 - bop * 34 - (1 - rise) * 500, 125, 188, 0.12 - bop * 0.3, 0.62); }
        const n = crew.length, back = n > 4 ? 2 : 0, size = n > 4 ? 318 : 390;
        crew.forEach((id, i) => {
          const row = i < back ? 0 : 1, m = row ? n - back : back, j = row ? i - back : i, tx = CX + (j - (m - 1) / 2) * (row ? Math.min(372, 1180 / (m - 1)) : 640), ty = n > 4 ? (row ? 1006 : 770) : 990, from = spot(START[i]!), f = clamp01((final - 0.3 - i * 0.07) / 0.55), hop = f < 1 ? Math.sin(f * Math.PI) * 260 : Math.abs(Math.sin(now * 5.2 + i * 0.9)) * 24;
          if (f <= 0) return;
          const pose: Pose = i % 2 ? 'dance' : 'cheer';
          g.fillStyle = 'rgba(8,40,44,.35)'; g.beginPath(); g.ellipse(lerp(from.x, tx, f), lerp(from.y, ty, f), size * 0.3, size * 0.07, 0, 0, TAU); g.fill();
          v.char(id, { x: lerp(from.x, tx, f), y: lerp(from.y, ty, f) - hop, h: size, pose, mood: 'happy', t: held(pose, now + i * 0.3, n > 4 ? 1 : 2), view: 'front', face: i % 2 ? 1 : -1, lean: f < 1 ? 0 : Math.sin(now * 5.2 + i * 0.9) * 0.09, squash: f < 1 ? 1.06 : 0.95 + Math.abs(Math.sin(now * 5.2 + i * 0.9)) * 0.09 });
          if (f >= 1 && row) v.tag(id, tx, ty + 36, { size: 34 });
        });
        // the back row wears its names in front, where nobody stands on them
        for (let i = 0; i < back; i++) if (final > 0.9 + i * 0.07) v.tag(crew[i]!, CX + (i - (back - 1) / 2) * 640, 690, { size: 34 });
      }
      // ---- the end for a proud owner of a mallet
      if (over && !over.crew && final > 0.9) {
        const q = ease.outBack(clamp01((final - 0.9) / 0.5)), y = 1064 + (1 - q) * 700, hop = Math.abs(Math.sin(now * 4.6)) * 26;
        g.fillStyle = withAlpha(INK, 0.35 * clamp01((final - 0.9) / 0.4)); g.fillRect(-40, -40, 2000, 1160);
        put(g, hammer, CX + 330, y - 30, 125, 188, 0.18, 1.7); v.char(solo, { x: CX, y: y - hop, h: 700, pose: 'cheer', mood: 'smug', t: held('cheer', now, 2), view: 'front', face: 1, lean: Math.sin(now * 2.3) * 0.05 });
      }
      if (over && final > 1.7) { const q = ease.outBack(clamp01((final - 1.7) / 0.35)), name = over.crew ? 'The pals win!' : `${v.player(solo).name} wins!`, c = over.crew ? YEL : mix(v.player(solo).color, '#ffffff', 0.15); displayText(g, name, CX, over.crew ? 172 : 300, { size: over.crew ? 122 : 150, scale: q, fill: c, outline: INK, outlineW: 24, depth: 12, depthColor: shade(c, -0.5), maxW: 1250, rot: -0.03 }); }
      seen = now;
    },
    event(name, d: any, s) {
      const now = v.clock, at = d?.hole >= 0 ? spot(d.hole) : { x: CX, y: 700, rx: 100, ry: 40, h: 200, dx: 378 };
      if (name === 'wobble') { shake(d.hole).v += 90; fx.burst({ x: at.x, y: at.y - 4, n: 3, kind: 'smoke', color: '#b98a63', size: 26, speed: 90, dir: -Math.PI / 2, spread: 1, life: 0.4, outline: null }); v.sfx('step', { vol: 0.12, rate: 0.7 }); }
      if (name === 'pop') { const k = pop(d.id); k.at = now; shake(d.hole).v += 160; fx.burst({ x: at.x, y: at.y - 10, n: 7, kind: 'smoke', color: ['#e6cba8', '#ffffff'], size: 34, speed: 240, dir: -Math.PI / 2, spread: 1.2, life: 0.45, outline: null }); v.sfx('pop', { vol: 0.35, rate: 0.85 + crew.indexOf(d.id) * 0.06 }); }
      if (name === 'boost') { v.sfx(d.k === 3 ? 'combo5' : 'combo2', { vol: d.k === 3 ? 0.8 : 0.5 }); if (d.k === 3) v.sfx('ooh', { vol: 0.6 }); times.v += 6; fx.burst({ x: CX, y: 150, n: d.k === 3 ? 26 : 10, kind: 'star', color: [YEL, '#ffffff'], size: 30, speed: 700, dir: Math.PI / 2, spread: 1.4, gravity: 700, life: 0.8, area: 220 }); }
      if (name === 'eyes') { eyesAt[d.hole] = now; v.sfx('pop', { vol: 0.1, rate: 1.7 }); }
      if (name === 'knock') { shake(d.hole).v += 130; v.sfx('wood', { vol: 0.25, rate: 0.8 }); }
      if (name === 'board') v.sfx('spring', { vol: 0.25 });
      if (name === 'ticket') { pop(d.id).last = now; v.sfx('retro_blip', { vol: 0.07, rate: 0.8 + d.n * 0.05 }); }
      if (name === 'bank') { fx.burst({ x: at.x, y: at.y - at.h * 0.5, n: Math.min(14, d.n), image: s.rush ? gold : pink, size: 56, speed: 260, life: 0.75, to: { x: TOWER.x, y: lerp(TOWER.bottom, TOWER.top, clamp01(level.x)) } }); fx.text(at.x - at.rx * 0.75, at.y - at.h * 0.55, `+${d.n}`, { size: 54 + Math.min(30, d.n * 2), color: s.rush ? YEL : '#ffffff', life: 0.9 }); v.sfx(d.n > 9 ? 'coin_many' : 'coin', { vol: 0.32 }); }
      if (name === 'swing') v.sfx('swing', { vol: 0.5 });
      if (name === 'whack') { pop(d.id).hit = now; bang = { x: at.x + 20, y: at.y - at.h * 0.95, at: now, k: v.rng.int(0, 2) }; shake(d.hole).v += 420; v.sfx('bonk', { vol: 0.8 }); v.sfx('squash', { vol: 0.4 }); if (!v.calm) fx.shake(0.3, 0.25); fx.hitstop(0.05); fx.burst({ x: at.x, y: at.y - at.h * 0.4, n: 9, kind: 'star', color: [YEL, '#ffffff', RED], size: 30, speed: 620, life: 0.6, gravity: 500 }); if (big) fx.ring(at.x, at.y + 10, { color: 'rgba(255,255,255,.6)', from: 90, to: at.dx * 1.1, width: 10, flat: 0.26, life: 0.35 }); if (d.lost) fx.burst({ x: at.x, y: at.y - at.h * 0.5, n: Math.min(16, d.lost), image: s.rush ? gold : pink, size: 54, speed: 640, dir: -Math.PI / 2, spread: 1.1, gravity: 1100, life: 1.1 }); }
      if (name === 'shaken') { pop(d.id).hit = now; shake(d.hole).v += 260; fx.burst({ x: at.x, y: at.y - 30, n: 6, kind: 'star', color: '#ffffff', size: 22, speed: 380, life: 0.5 }); v.sfx('hit_soft', { vol: 0.4 }); if (d.lost) fx.burst({ x: at.x, y: at.y - at.h * 0.5, n: Math.min(10, d.lost), image: s.rush ? gold : pink, size: 50, speed: 460, dir: -Math.PI / 2, spread: 1.1, gravity: 1100, life: 1 }); }
      if (name === 'miss') { shake(d.hole).v += 300; v.sfx('thud', { vol: 0.6 }); fx.burst({ x: at.x, y: at.y, n: 8, kind: 'smoke', color: '#e6cba8', size: 40, speed: 320, dir: -Math.PI / 2, spread: 1.3, life: 0.5, outline: null }); }
      if (name === 'fake') { bang = { x: at.x + 20, y: at.y - at.h * 0.95, at: now, k: -1 }; v.sfx('boing', { vol: 0.8 }); v.sfx('wood', { vol: 0.5 }); fx.burst({ x: at.x, y: at.y - at.h * 0.4, n: 12, kind: 'shard', color: ['#c98a4b', '#8f5a2a', CREAM], size: 30, speed: 560, gravity: 1000, life: 0.8 }); }
      if (name === 'rush') { rushAt = now; v.sfx('fanfare_small', { vol: 0.6 }); }
      if (name === 'finish') { over = { at: now, crew: d.winner === 1 }; if (over.crew) { ringing = 1.6; v.sfx('cheer_big'); clang.v += 90; } else { v.sfx('buzzer', { vol: 0.5 }); v.sfx('cheer', { vol: 0.7 }); } }
    },
  };
});
