import { defineView2D } from '@/engine/view';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import { handOf, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { bake, displaySprite, displayText, fitSize, rand, Spring, sunburst } from '@/engine/draw2d';
import { crow, duck, gun, hat, hatSpot, INKS, star, vulture, weed } from './props';
import { bakeFront, bakeSky, bakeSun, bakeTown, bell, BOARD, FLOOR, HORIZON, SUN, tower } from './town';
import { ROUNDS } from './logic';
import type { Sign, State } from './logic';

interface Actor { x: number; /** place in the last picture */ side: number; shot: number; foul: number; stance: number; gone: { x: number; y: number; vx: number; vy: number; a: number } | null; drop: number; sq: Spring; spots: Map<Pose, ReturnType<typeof hatSpot>> }
/** The poses of this town, each with the moment that is shown. */
const POSES = { idle: 0, land: 0.3, aim: 0.2, hit: 0.1, sad: 0.4, cheer: 0.2, shrug: 0.3 } as const;
const MOODS: Record<keyof typeof POSES, Mood | undefined> = { idle: undefined, land: 'focus', aim: 'focus', hit: 'shock', sad: undefined, cheer: 'happy', shrug: undefined };
const TONE: Record<Sign['c'], [string, string]> = { plain: [INKS.wood, INKS.cream], red: ['#e0202c', '#fff6df'], blue: ['#1f4fc4', '#fff6df'], green: ['#14804a', '#fff6df'], gold: ['#ffc21f', INKS.ink] };

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, h = n > 6 ? 236 : n > 4 ? 284 : 314, gap = Math.min(350, 1690 / n);
  fx.style({ flat: true, font: 'Rye', textOutline: INKS.ink });
  const skies = [bakeSky(false), bakeSky(true)] as const, suns = [bakeSun(false), bakeSun(true)] as const, town = bakeTown(), front = bakeFront(), beams = bake(1040, 1040, (c) => sunburst(c, 520, 520, 520, 18, INKS.gold));
  const actors: Actor[] = v.players.map((p, i) => ({
    x: 960 + (i - (n - 1) / 2) * gap, side: 0, shot: 9, foul: 9, stance: 0, gone: null, drop: 1, sq: new Spring(1, 4.4, 0.4),
    spots: new Map((Object.keys(POSES) as (keyof typeof POSES)[]).map((k) => [k, hatSpot(p.char, k, POSES[k])])),
  }));
  // Every pose is drawn before the first bell: nobody waits for paint in a duel.
  for (const p of v.players) { const o = { h: (h * g.canvas.width) / 1920, style: 'shadow', color: p.color, view: 'front' } as const; for (const [k, mood] of Object.entries(MOODS) as [keyof typeof POSES, Mood | undefined][]) warmChar(p.char, { ...o, mood }, [k]); }

  const flip = new Spring(1, 5, 0.42), swing = new Spring(0, 0.9, 0.1), hand = new Spring(0, 1.6, 0.6), cam = { k: 1, bar: 0 };
  let shown: Sign = { top: '', text: '', c: 'plain', n: -1 }, rays = 0, dusk = 0, look = 0, birdT = 9, birdAt = -1, tallied = 9, ending = 0, winner = -1, over = false, twirl = 0, round = -1;
  let guest: { k: 'weed' | 'crow' | 'duck' | 'star'; d: number; t: number } | null = null;
  const holes: { x: number; y: number }[] = [], rings: number[] = [];

  function board(s: Sign, dt: number) {
    if (s.n !== shown.n) { shown = { ...s }; flip.set(0.62); flip.kick(9); holes.length = 0; }
    const [fill, ink] = TONE[shown.c], sway = swing.x * 0.05, big = shown.text;
    g.save(); g.translate(BOARD.x, BOARD.y - BOARD.h / 2 - 30); g.rotate(sway); g.strokeStyle = INKS.wood; g.lineWidth = 8;
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 300, -4); g.lineTo(k * 340, 36); g.stroke(); } g.fillStyle = INKS.wood; g.fillRect(-330, -16, 660, 16);
    g.translate(0, 30 + BOARD.h / 2); g.scale(1, clamp(flip.step(1, dt), 0.6, 1.25));
    const w = BOARD.w / 2, q = BOARD.h / 2;
    // Hand-sawn plank with clipped corners.
    const plank = (o: number) => { g.beginPath(); g.moveTo(-w + 34 - o * 0.4, -q - o); g.lineTo(w - 34 + o * 0.4, -q - o); g.lineTo(w + o, -q + 34); g.lineTo(w + o, q - 34); g.lineTo(w - 34, q + o); g.lineTo(-w + 34, q + o); g.lineTo(-w - o, q - 34); g.lineTo(-w - o, -q + 34); g.closePath(); };
    plank(11); g.fillStyle = shown.c === 'plain' ? INKS.gold : INKS.ink; g.fill(); plank(0); g.fillStyle = fill; g.fill();
    // Every colour has its own cut, so it can be told apart without the colour.
    g.fillStyle = shown.c === 'plain' ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.16)'; g.save(); plank(0); g.clip();
    if (shown.c === 'red') { for (let i = -7; i < 8; i++) { g.beginPath(); g.moveTo(i * 76, -q); g.lineTo(i * 76 + 36, -q); g.lineTo(i * 76 - 50, q); g.lineTo(i * 76 - 86, q); g.fill(); } } else if (shown.c === 'blue') { for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(-w + 30 + (i % 10) * 96 + (Math.floor(i / 10) % 2) * 48, -q + 26 + Math.floor(i / 10) * 60, 13, 0, TAU); g.fill(); } } else if (shown.c === 'green') { for (let j = 0; j < 4; j++) { g.beginPath(); for (let i = 0; i <= 18; i++) g.lineTo(-w + i * 52, -q + 26 + j * 60 + (i % 2) * 24); for (let i = 18; i >= 0; i--) g.lineTo(-w + i * 52, -q + 44 + j * 60 + (i % 2) * 24); g.fill(); } } else for (let j = 0; j < 4; j++) g.fillRect(-w, -q + 52 + j * 56, w * 2, 4);
    g.restore();
    const hit = big === 'DRAW!' || big === '2!', size = fitSize(big, w * 1.78, hit ? 214 : shown.top ? 118 : 176, 'Rye');
    if (shown.top) displayText(g, shown.top, 0, -62, { size: fitSize(shown.top, w * 1.5, 44, 'Rye'), family: 'Rye', fill: shown.c === 'plain' ? INKS.gold : ink, outline: null, depth: 0, spacing: 4 });
    if (big) displayText(g, big, 0, shown.top ? 30 : 0, { size, family: 'Rye', fill: ink, outline: null, depth: 0, rot: hit ? Math.sin(v.clock * 40) * 0.012 : 0 }); else for (const k of [-1, 0, 1]) star(g, k * 120, 0, k ? 20 : 30, 'rgba(255,242,208,.28)');
    for (const o of holes) { g.fillStyle = INKS.sun; g.beginPath(); g.arc(o.x, o.y, 10, 0, TAU); g.fill(); g.strokeStyle = INKS.ink; g.lineWidth = 4; g.stroke(); }
    g.restore();
  }

  function figure(i: number, s: State, dt: number) {
    const a = actors[i]!, p = s.p[i]!, pl = v.players[i]!, still = s.phase === 'still' || s.phase === 'draw';
    a.shot += dt; a.foul += dt; a.sq.step(1, dt); a.stance = damp(a.stance, still && p.st === 'ready' ? 1 : 0, 12, dt); if (a.drop < 1) a.drop = Math.min(1, a.drop + dt * 1.7);
    const win = over && i === winner, k = win ? ease.outBack(clamp((ending - 0.25) / 0.9, 0, 1)) : 0;
    let pose: keyof typeof POSES = 'idle', x = a.x, y = FLOOR + (i % 2) * 8, size = h, lean = 0, armed = false, aim = 0;
    if (win) { x = lerp(a.x, 960, k); y = lerp(y, 1010, k); size = lerp(h, 640, k); pose = Math.floor(ending / 1.3) % 2 ? 'cheer' : 'aim'; armed = true; aim = -Math.PI / 2 + (pose === 'aim' ? 0 : -0.1); y -= Math.abs(Math.sin(v.clock * 5)) * 10 * k; if (ending < 1.6) aim += (twirl += dt * 17); }
    else if (over) { pose = i % 2 ? 'shrug' : 'sad'; if (winner >= 0) { a.x = x = damp(a.x, a.side, 5, dt); size = h * lerp(1, 0.86, clamp(ending / 0.8, 0, 1)); } }
    else if (p.st === 'foul') { pose = a.foul < 0.7 ? 'hit' : 'sad'; armed = a.foul < 0.7; aim = -Math.PI / 2 - 0.35; }
    else if (p.st === 'shot' || p.st === 'half') { pose = s.phase === 'tally' && p.rank === 1 ? 'cheer' : 'aim'; armed = true; aim = -Math.PI / 2 - Math.max(0, 0.5 - a.shot * 2.4); lean = -Math.max(0, 0.12 - a.shot * 0.6); }
    else if (p.st === 'late') { pose = 'shrug'; }
    else if (still) { pose = 'land'; x += Math.sin(v.clock * 31 + i) * 0.8; }
    const spot = a.spots.get(pose)!, o: PaintOpts = { x, y, h: size, pose, mood: win ? 'happy' : MOODS[pose], t: POSES[pose], view: 'front', face: 1, lean, squash: a.sq.x };
    v.char(pl.id, o);
    if (armed) { const q = handOf(pl.char, { ...o, style: 'shadow', color: pl.color }); gun(g, q.x, q.y, aim, size * 0.42, pl.color, win); if (a.shot < 0.09 || (p.st === 'foul' && a.foul < 0.09)) { const f = size * 0.36; star(g, q.x + Math.cos(aim) * f, q.y + Math.sin(aim) * f, size * 0.2, INKS.gold, v.clock * 9); star(g, q.x + Math.cos(aim) * f, q.y + Math.sin(aim) * f, size * 0.12, '#ffffff', v.clock * 7); } }
    else if (still && p.st === 'ready') { const q = handOf(pl.char, { ...o, style: 'shadow', color: pl.color }); g.fillStyle = pl.color; g.beginPath(); g.arc(q.x - 6, q.y + 2, 5, 0, TAU); g.fill(); }
    if (!a.gone) { const up = (1 - ease.outBounce(a.drop)) * 560; hat(g, x + spot.x * size, y + spot.y * size * a.sq.x + size * 0.05 - up, spot.w * size, pl.color, lean + (a.drop < 1 ? Math.sin(a.drop * 9) * 0.2 : 0)); }
    else { a.gone.vy += 1500 * dt; a.gone.x += a.gone.vx * dt; a.gone.y += a.gone.vy * dt; a.gone.a += dt * 9; if (a.gone.y < FLOOR + 60) hat(g, a.gone.x, a.gone.y, spot.w * h, pl.color, a.gone.a, true); }
    return { x: x + spot.x * size, y: y + spot.y * size };
  }

  /** Two eyes each, as wide as the screen: the oldest trick in the genre. */
  function eyes(t: number, s: State) {
    const rows = Math.ceil(n / 2), H = 890 / rows, out = clamp((t - 1.28) / 0.2, 0, 1), top = 98;
    v.players.forEach((p, i) => {
      const r = Math.floor(i / 2), col = i % 2, alone = n % 2 === 1 && i === n - 1, w = alone ? 1920 : 960, k = ease.outCubic(clamp((t - i * 0.05) / 0.3, 0, 1)) * (1 - ease.inCubic(out)), dir = r % 2 ? 1 : -1, x = (alone ? 0 : col * 960) + (1 - k) * dir * 1930, y = top + r * H;
      g.fillStyle = INKS.ink; g.fillRect(x, y, w, H); g.save(); g.beginPath(); g.rect(x + 5, y + 5, w - 10, H - 10); g.clip(); g.fillStyle = ['#ff8a30', '#f0602a', '#ffb440', '#d23c2e'][(i + r) % 4]!; g.fillRect(x, y, w, H);
      const size = 760, spot = actors[i]!.spots.get('land')!, cx = x + w / 2 + Math.sin(t * 2) * 12, foot = y + H * 0.52 - spot.eye * size;
      g.save(); g.translate(cx, foot); g.scale(1.5, 1.5); v.char(p.id, { x: 0, y: 0, h: size / 1.5, pose: 'land', mood: s.round ? 'angry' : 'focus', t: POSES.land, view: 'front' }); g.restore();
      hat(g, cx + spot.x * size, foot + spot.y * size + size * 0.05, spot.w * size, p.color); g.restore();
      v.tag(p.id, x + 58 + p.name.length * 9.5, y + H - 14, { size: 26 });
    });
  }

  return {
    frame(s, dt) {
      const t = v.clock, still = s.phase === 'still', hot = s.phase === 'draw'; tallied += dt; birdT += dt; if (over) ending += dt;
      if (s.round !== round) {
        // Whoever lost the hat before this screen came on stands there without one.
        if (round < 0) s.p.forEach((p, i) => { if (p.st === 'foul') actors[i]!.gone = { x: 0, y: 9999, vx: 0, vy: 0, a: 0 }; });
        else for (const a of actors) if (a.gone) { a.gone = null; a.drop = 0; }
        round = s.round;
      }
      dusk = damp(dusk, s.round / (ROUNDS - 1), 1.2, dt); rays = damp(rays, hot ? 1 : 0, hot ? 26 : 3, dt); cam.k = damp(cam.k, still ? 1.05 : 1, still ? 0.5 : 7, dt); cam.bar = damp(cam.bar, still || hot ? 1 : 0, 5, dt); look = s.phase === 'eyes' ? look + dt : 0;
      g.save(); g.translate(960, 560); g.scale(cam.k, cam.k); g.translate(-960, -560);
      g.drawImage(skies[0], 0, 0, 1920, 1080); if (dusk > 0.01) { g.globalAlpha = dusk; g.drawImage(skies[1], 0, 0, 1920, 1080); g.globalAlpha = 1; }
      if (rays > 0.02 || over) { g.globalAlpha = over ? 0.4 : rays * 0.75; g.save(); g.translate(SUN.x, SUN.y); g.rotate(t * 0.12); g.drawImage(beams, -1300, -1300, 2600, 2600); g.restore(); g.globalAlpha = 1; }
      const beat = 1 + (still ? Math.max(0, Math.sin(t * 6)) * 0.008 : 0) + rays * 0.05, r = (SUN.r + 4) * beat;
      g.drawImage(suns[0], SUN.x - r, SUN.y - r, r * 2, r * 2); if (dusk > 0.01) { g.globalAlpha = dusk; g.drawImage(suns[1], SUN.x - r, SUN.y - r, r * 2, r * 2); g.globalAlpha = 1; }
      // The sun is the clock: six marks up to twelve, one for each round.
      const at = hand.step(s.round, dt), mark = (k: number) => Math.PI + (k + 0.4) * (Math.PI / 2 / (ROUNDS - 0.6));
      for (let k = 0; k < ROUNDS; k++) { const a = mark(k), last = k === ROUNDS - 1, L = last ? 62 : 36; g.strokeStyle = k <= s.round ? INKS.far : 'rgba(143,35,56,.35)'; g.lineWidth = last ? 20 : 13; g.lineCap = 'butt'; g.beginPath(); g.moveTo(SUN.x + Math.cos(a) * (r - 14), SUN.y + Math.sin(a) * (r - 14)); g.lineTo(SUN.x + Math.cos(a) * (r - 14 - L), SUN.y + Math.sin(a) * (r - 14 - L)); g.stroke(); }
      { const a = mark(at); g.save(); g.translate(SUN.x, SUN.y); g.rotate(a); g.fillStyle = INKS.far; g.beginPath(); g.moveTo(r + 34, 0); g.lineTo(r - 4, -17); g.lineTo(r - 4, 17); g.fill(); g.restore(); }
      g.drawImage(town, 0, 0, 1920, 1080);
      // Paper scenery: for the last picture the tower goes back up on its ropes.
      const hoist = over ? ease.inCubic(clamp(ending / 0.7, 0, 1)) * 960 : 0;
      g.save(); g.translate(0, -hoist); tower(g);
      swing.step(0, dt); bell(g, 960, 206, swing.x);
      for (let i = rings.length - 1; i >= 0; i--) { const u = (rings[i]! += dt) / 0.8; if (u >= 1) { rings.splice(i, 1); continue; } g.strokeStyle = INKS.ink; g.globalAlpha = 1 - u; g.lineWidth = 14 * (1 - u) + 2; g.beginPath(); g.arc(960, 270, 60 + u * 420, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      board(s.sign, dt); g.restore();

      if (guest) {
        guest.t += dt; const u = guest.t, d = guest.d, far = d > 0 ? -140 : 2060;
        if (guest.k === 'weed') { const x = far + d * u * 900; g.fillStyle = 'rgba(60,12,30,.35)'; g.beginPath(); g.ellipse(x, HORIZON + 62, 70, 11, 0, 0, TAU); g.fill(); weed(g, x, HORIZON - 8 - Math.abs(Math.sin(u * 5)) * 90, 72, d * u * 7); if (u > 2.6) guest = null; }
        else if (guest.k === 'crow') { const land = 0.55, top = BOARD.y - BOARD.h / 2 - 44, k = ease.outCubic(clamp(u / land, 0, 1)), off = clamp((u - 1.7) / 0.7, 0, 1); crow(g, 960 + d * (lerp(-900, -330, k) - off * 500), lerp(180, top, k) - off * 380, 150, u, u < land || off > 0, d); if (u > 2.4) guest = null; }
        else if (guest.k === 'duck') { const x = far + d * u * 560; g.fillStyle = 'rgba(60,12,30,.35)'; g.beginPath(); g.ellipse(x, HORIZON + 64, 74, 12, 0, 0, TAU); g.fill(); duck(g, x, HORIZON + 62, 190, u, d); if (u > 4.2 || s.phase === 'tally') guest = null; }
        else { const k = ease.outBack(clamp(0.5 + u / 0.12, 0, 1)); g.fillStyle = INKS.ink; g.beginPath(); g.arc(960, BOARD.y, 258 * k, 0, TAU); g.fill(); g.fillStyle = INKS.sun; g.beginPath(); g.arc(960, BOARD.y, 240 * k, 0, TAU); g.fill(); duck(g, 942, BOARD.y + 176 + (1 - k) * 60, 390 * k, u, 1); }
      }

      // Shadows run toward us, away from the sun.
      g.fillStyle = 'rgba(60,12,30,.42)';
      actors.forEach((a, i) => { if (over && i === winner) return; const y = FLOOR + (i % 2) * 8 - 4, dx = (a.x - 960) * 0.12, w = h * 0.24; g.beginPath(); g.moveTo(a.x - w, y); g.quadraticCurveTo(a.x, y - 16, a.x + w, y); g.lineTo(a.x + w * 1.5 + dx, y + 130); g.lineTo(a.x - w * 1.5 + dx, y + 130); g.fill(); });
      const heads = actors.map((_, i) => (over && i === winner ? { x: 0, y: 0 } : figure(i, s, dt)));
      // The slowest hand gets company.
      if (s.bird !== birdAt) { birdT = 0; birdAt = s.bird; }
      if (birdAt >= 0) { const a = heads[birdAt]!, k = ease.outCubic(clamp((birdT - 0.2) / 0.6, 0, 1)), side = a.x > 960 ? 1 : -1; if (birdT > 0.2) vulture(g, a.x + (1 - k) * 700 * side, a.y - h * 0.2 - (1 - k) * 420, h * 0.43, t, k < 0.98, -side); }
      if (over && winner >= 0) figure(winner, s, dt);
      fx.draw();
      g.drawImage(front, 0, 912, 1920, 170);
      g.restore();

      // What the hands were worth.
      if (s.phase === 'tally') s.p.forEach((p, i) => {
        const a = actors[i]!, k = ease.outBack(clamp((tallied - 0.1 - (p.rank || n) * 0.05) / 0.28, 0, 1)), y = 1038; if (k <= 0) return;
        if (p.st !== 'shot') { displayText(g, p.pts ? `+${p.pts} Bluff` : p.st === 'late' ? 'Too slow' : p.why, a.x, y, { size: 34, family: 'Rye', fill: INKS.cream, outline: INKS.ink, depth: 0, scale: k, maxW: gap - 12 }); return; }
        const best = p.rank === 1, one = { size: best ? 58 : 46, family: 'Rye', fill: v.players[i]!.color, outline: INKS.ink, depth: 0 } as const, two = { size: 36, family: 'Rye', fill: INKS.cream, outline: INKS.ink, depth: 0 } as const, pts = `+${p.pts}`, ms = `${p.ms} ms`, w1 = displaySprite(pts, one).w - 8, w2 = displaySprite(ms, two).w - 8, fit = k * Math.min(1, (gap - 14) / (w1 + w2));
        displayText(g, pts, a.x - (w2 / 2) * fit, y, { ...one, scale: fit }); displayText(g, ms, a.x + (w1 / 2) * fit, y, { ...two, scale: fit });
        if (best) star(g, a.x, Math.max(578, heads[i]!.y - h * 0.38) - Math.abs(Math.sin(t * 5)) * 8, 34 * k, INKS.gold, Math.sin(t * 3) * 0.2);
      });
      else if (still || hot) s.p.forEach((p, i) => { if (p.st !== 'foul') return; const a = actors[i]!, k = ease.outBack(clamp(a.foul / 0.2, 0, 1)) * clamp((2.2 - a.foul) * 5, 0, 1); if (k > 0) displayText(g, p.pts ? 'Good bluff' : p.why, a.x, heads[i]!.y - h * 0.16 - Math.min(20, a.foul * 40) - (n > 6 && i % 2 ? 50 : 0), { size: 40, family: 'Rye', fill: INKS.cream, outline: INKS.ink, depth: 0, scale: k, rot: -0.05, maxW: gap + 20 }); });

      // Letterbox.
      const bar = cam.bar * 26; g.fillStyle = INKS.ink; g.fillRect(0, 0, 1920, 96 + bar); g.fillRect(0, 1052 - bar, 1920, 40 + bar);
      if (s.phase === 'eyes') { eyes(look, s); g.fillStyle = INKS.ink; }
      else if (!over) s.p.forEach((_, i) => v.tag(v.players[i]!.id, actors[i]!.x, 1010, { size: 30 }));
      else if (winner >= 0) {
        const k = ease.outBack(clamp((ending - 1.1) / 0.4, 0, 1)), pl = v.players[winner]!; if (k > 0) { displayText(g, pl.name.toUpperCase(), 380, 470, { size: 92, maxW: 620, family: 'Rye', fill: pl.color, outline: INKS.ink, outlineW: 9, depth: 6, scale: k }); displayText(g, 'THE NEW SHERIFF', 1540, 440, { size: 70, maxW: 600, family: 'Rye', fill: INKS.cream, outline: INKS.ink, outlineW: 8, depth: 6, scale: k }); displayText(g, s.best[winner] ? `Best draw: ${s.best[winner]} ms` : 'Never even drew', 1540, 516, { size: 42, family: 'Rye', fill: INKS.gold, outline: INKS.ink, outlineW: 6, depth: 4, scale: k }); star(g, 380, 340, 58 * k, INKS.gold, Math.sin(t * 2) * 0.2); }
      }
      // Grit in the wind while nobody moves.
      if (still) { g.fillStyle = INKS.gold; for (let i = 0; i < 26; i++) { const x = (rand(i, 1) * 2100 + t * (420 + rand(i, 2) * 500)) % 2100 - 90, y = 640 + rand(i, 3) * 330 + Math.sin(t * 3 + i) * 12; g.globalAlpha = 0.25 + rand(i, 4) * 0.4; g.fillRect(x, y, 16 + rand(i, 5) * 26, 3); } g.globalAlpha = 1; }
    },

    event(name, d, s) {
      const a = d?.i !== undefined ? actors[d.i]! : null;
      if (name === 'shot') {
        a!.shot = 0; a!.sq.kick(3.4); if (d.n === 2 && holes.length < 12) holes.push({ x: (rand(d.i, s.round) - 0.5) * 760, y: (rand(d.i, s.round + 9) > 0.5 ? 1 : -1) * 88 });
        const x = a!.x + h * 0.42, y = FLOOR - h * 0.85; fx.burst({ x, y, n: 5, kind: 'smoke', color: INKS.cream, speed: 90, size: 38, life: 0.7, gravity: -120 });
      } else if (name === 'foul') {
        const spot = a!.spots.get('land')!; a!.foul = 0; a!.sq.kick(-5); a!.gone = { x: a!.x + spot.x * h, y: FLOOR + spot.y * h, vx: v.rng.range(-160, 160), vy: -900, a: 0 };
        if (d.by >= 0) { const b = actors[d.by]!; b.sq.kick(4); fx.text(b.x - h * 0.46, FLOOR - h * 0.8, '+1', { color: v.players[d.by]!.color, size: 80, outline: INKS.ink }); }
        fx.burst({ x: a!.x, y: FLOOR + spot.y * h, n: 9, kind: 'smoke', color: INKS.cream, speed: 200, size: 40, life: 0.6 }); fx.shake(0.3, 0.25);
      } else if (name === 'dong') { swing.kick(swing.v >= 0 ? 3.4 : -3.4); rings.push(0); }
      else if (name === 'signal') { rays = 1; }
      else if (name === 'visitor') guest = { k: d.k, d: d.d, t: 0 };
      else if (name === 'tally') { tallied = 0; guest = null; }
      else if (name === 'finish') { over = true; winner = d.winners.length === 1 ? v.players.findIndex((p) => p.id === d.winners[0]) : -1; for (const q of actors) if (q.gone) { q.gone = null; q.drop = 0; }
        // Everybody else steps aside, half of them to the left.
        const rest = actors.filter((_, i) => i !== winner), half = Math.ceil(rest.length / 2);
        rest.forEach((q, i) => { const left = i < half, m = left ? half : rest.length - half, u = m > 1 ? (left ? i : i - half) / (m - 1) : 0.5; q.side = left ? lerp(130, 540, u) : lerp(1390, 1790, u); });
      }
    },
  };
}, { fonts: ['Rye'] });
