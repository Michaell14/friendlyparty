import { defineView2D } from '@/engine/view';
import { blink, clamp, damp, ease, lerp, TAU } from '@/shared/math';
import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { bake, displayText, glow, mix, rand, shade, Spring, sunburst, withAlpha } from '@/engine/draw2d';
import { bakeBoss, bakeCourt, bakeRose, BOSS, candles, COURT, crackPath, INKS, panePath, WICKS } from './window';
import { CX, CY, FACE, halfPad, oval, R, R_BIG, sides, spot, THICK, WALL } from './rose';
import { BITES, type Light, type State } from './logic';

interface Actor { /** what its pane looks like on the painted wall */ look: number; lit: boolean; u: number; vu: number; push: Spring; brace: number; parry: number; hurt: number; joy: number; gone: number; back: number; sq: Spring; glow: number }
interface Comet { pts: { x: number; y: number }[]; n: number; seen: number }
/** Seconds after the finish: the first broken pane is whole again, and the pause until the next one. */
const HEAL = 0.95, NEXT = 0.17;
const TRAIL = 16, PRAISE = ['', 'STILL IN ONE PIECE', 'MOSTLY INTACT', 'BARELY CHIPPED', 'UNBROKEN'];

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, walls = sides(n), half = halfPad(n), spots = walls.map(spot), panes = walls.map((s) => panePath(s, n, 5)), colors = v.players.map((p) => p.color);
  fx.style({ font: 'Bagel Fat One', textOutline: INKS.lead });
  const rose = bakeRose(colors, false), rubble = bakeRose(colors, true), dusk = bakeCourt(n, [INKS.deep, INKS.blue, '#31307f']), late = bakeCourt(n, ['#3d1140', '#5f1a4c', '#7c2450']), boss = bakeBoss(colors);
  // The wall as it stands: only panes that change are painted again, so a frame costs one picture however much is broken.
  const wall = bake(1920, 1080, (c) => c.drawImage(rose, 0, 0)), wg = wall.getContext('2d')!;
  /** Tails of the lights, from bright to nearly gone, for every player and for nobody's. */
  const tails = [...colors, INKS.gold].map((c, i) => Array.from({ length: TRAIL }, (_, k) => mix(INKS.blue, c, (i < n ? 0.85 : 0.5) * (1 - k / TRAIL) ** 1.2)));
  const stand = bake(180, 260, (c) => candles(c, 90, 250));
  const actors: Actor[] = walls.map(() => ({ look: 0, lit: true, u: 0, vu: 0, push: new Spring(0, 4.6, 0.4), brace: 9, parry: 9, hurt: 9, joy: 0, gone: 9, back: 9, sq: new Spring(1, 4, 0.4), glow: 0 }));
  const comets = new Map<number, Comet>();
  v.players.forEach((p, i) => warmChar(p.char, { h: (spots[i]!.h * g.canvas.width) / 1920, style: 'glass', color: p.color, view: 'front' }, ['idle', 'push', 'punch', 'hit', 'cheer']));
  for (const p of v.players) warmChar(p.char, { h: (400 * g.canvas.width) / 1920, style: 'glass', color: p.color, view: 'front', mood: 'happy' }, ['cheer']);
  const rays = bake(1100, 1100, (c) => { sunburst(c, 550, 550, 550, 14, INKS.gold); c.globalCompositeOperation = 'destination-in'; const f = c.createRadialGradient(550, 550, 160, 550, 550, 550); f.addColorStop(0, '#000'); f.addColorStop(1, 'transparent'); c.fillStyle = f; c.fillRect(0, 0, 1100, 1100); });
  let bells = 0, toll = 9, over = false, winner = -1, end = 0, party = 0;

  /** Paint one pane anew: glass or bricks, and its cracks. */
  function glaze(i: number, stone: boolean, cr: readonly number[]) {
    wg.save(); wg.clip(panes[i]!); wg.drawImage(stone ? rubble : rose, 0, 0); wg.lineJoin = wg.lineCap = 'round';
    cr.forEach((u, k) => {
      const c = crackPath(walls[i]!, u, i * 7 + k * 3 + 1);
      wg.strokeStyle = 'rgba(255,255,255,.75)'; wg.lineWidth = 8; wg.stroke(c.lines); wg.strokeStyle = INKS.lead; wg.lineWidth = 4; wg.stroke(c.lines); wg.fillStyle = INKS.night; wg.fill(c.hole); wg.strokeStyle = 'rgba(255,255,255,.8)'; wg.lineWidth = 3; wg.stroke(c.hole);
    });
    wg.restore();
  }

  function paddle(i: number, u: number, a: Actor, ghost: boolean) {
    const s = walls[i]!, color = colors[i]!, inward = a.push.x * 20, hot = a.brace < 0.2 || a.parry < 0.25;
    g.save(); g.translate(CX + s.nx * (FACE + THICK - inward) + s.tx * u, CY + s.ny * (FACE + THICK - inward) + s.ty * u); g.rotate(s.a - Math.PI / 2);
    // Local frame: x along the wall, -y into the court.
    if (ghost) {
      g.globalAlpha = 0.86; g.fillStyle = INKS.lead; g.beginPath(); g.roundRect(-half - 5, -THICK - 5, half * 2 + 10, THICK * 2 + 10, 12); g.fill();
      g.fillStyle = mix(INKS.stoneHi, '#cfc6ea', 0.45); g.beginPath(); g.roundRect(-half, -THICK, half * 2, THICK * 2, 9); g.fill();
      const teeth = 7, bite = a.brace < 0.2 ? 20 : 12; g.fillStyle = hot ? '#ffffff' : INKS.cream; g.beginPath();
      for (let k = 0; k < teeth; k++) { const x = -half + 10 + ((half * 2 - 20) * k) / teeth, w = (half * 2 - 20) / teeth; g.moveTo(x, -THICK + 3); g.lineTo(x + w / 2, -THICK - bite); g.lineTo(x + w, -THICK + 3); } g.fill();
      g.fillStyle = color; g.beginPath(); g.arc(-half * 0.34, 3, 7, 0, TAU); g.arc(half * 0.34, 3, 7, 0, TAU); g.fill();
    } else {
      g.fillStyle = INKS.lead; g.beginPath(); g.roundRect(-half - 6, -THICK - 6, half * 2 + 12, THICK * 2 + 12, 14); g.fill();
      g.fillStyle = hot ? '#ffffff' : INKS.gold; g.beginPath(); g.roundRect(-half, -THICK, half * 2, THICK * 2, 9); g.fill();
      g.fillStyle = hot ? mix(color, '#ffffff', 0.45) : color; g.beginPath(); g.roundRect(-half + 17, -THICK + 5, half * 2 - 34, THICK * 2 - 10, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-half + 22, -THICK + 7, half * 2 - 44, 4);
    }
    g.restore();
    if (hot) glow(g, CX + s.nx * (FACE - inward) + s.tx * u, CY + s.ny * (FACE - inward) + s.ty * u, half * 1.6, color, 0.7);
  }

  /** The orb, its tail and a glint on the wall where it is going to land. */
  function orb(l: Light) {
    let c = comets.get(l.id); if (!c) comets.set(l.id, (c = { pts: Array.from({ length: TRAIL }, () => ({ x: l.x, y: l.y })), n: 0, seen: 0 }));
    c.seen = v.clock;
    const own = l.o >= 0, color = own ? colors[l.o]! : INKS.gold, r = l.big ? R_BIG : R;
    if (l.prog > 0) {
      // Charging in the heart of the flower, pointing where it will go.
      const k = ease.outBack(clamp(l.prog * 1.4, 0, 1)), dx = Math.cos(l.ang), dy = Math.sin(l.ang);
      glow(g, l.x, l.y, 150 * k, color, 0.8);
      for (let i = 1; i <= 4; i++) { const on = (l.prog * 6 - i * 0.8); if (on <= 0) continue; const d = 40 + i * 38; g.globalAlpha = clamp(on, 0, 1) * (1 - i * 0.14); g.fillStyle = INKS.cream; g.beginPath(); g.moveTo(l.x + dx * (d + 16), l.y + dy * (d + 16)); g.lineTo(l.x + dx * d - dy * 13, l.y + dy * d + dx * 13); g.lineTo(l.x + dx * d + dy * 13, l.y + dy * d - dx * 13); g.fill(); } g.globalAlpha = 1;
      core(l.x, l.y, r * k, color, own, l.big); return;
    }
    const p = c.pts, mx = l.x - p[0]!.x, my = l.y - p[0]!.y;
    if (mx || my || c.n) { for (let i = TRAIL - 1; i > 0; i--) { p[i]!.x = p[i - 1]!.x; p[i]!.y = p[i - 1]!.y; } p[0]!.x = l.x; p[0]!.y = l.y; c.n = Math.min(TRAIL, c.n + 1); }
    const sp = Math.hypot(p[0]!.x - p[2]!.x, p[0]!.y - p[2]!.y);
    if (sp > 2 && sp < 200) {
      const dx = (p[0]!.x - p[2]!.x) / sp, dy = (p[0]!.y - p[2]!.y) / sp; let t = 1e9, hit = -1;
      walls.forEach((s, i) => { const vn = dx * s.nx + dy * s.ny; if (vn > 0.05) { const d = (WALL - (l.x - CX) * s.nx - (l.y - CY) * s.ny) / vn; if (d < t) { t = d; hit = i; } } });
      if (hit >= 0 && t < 420) { const s = walls[hit]!, u = (l.x + dx * t - CX) * s.tx + (l.y + dy * t - CY) * s.ty, k = 1 - t / 420, w = lerp(46, 20, k); g.globalAlpha = 0.25 + k * 0.7; g.strokeStyle = own ? mix(color, '#ffffff', 0.35) : INKS.cream; g.lineWidth = 7; g.lineCap = 'round'; const x = CX + s.nx * (WALL - 2) + s.tx * u, y = CY + s.ny * (WALL - 2) + s.ty * u; g.beginPath(); g.moveTo(x - s.tx * w, y - s.ty * w); g.lineTo(x + s.tx * w, y + s.ty * w); g.stroke(); g.globalAlpha = 1; }
    }
    if (c.n > 2) { g.lineCap = 'round'; const tail = tails[own ? l.o : n]!; for (let i = c.n - 1; i > 0; i--) { g.strokeStyle = tail[i]!; g.lineWidth = r * 1.7 * (1 - i / c.n); g.beginPath(); g.moveTo(p[i]!.x, p[i]!.y); g.lineTo(p[i - 1]!.x, p[i - 1]!.y); g.stroke(); } }
    glow(g, l.x, l.y, r * (own ? 5 : 4), color, own ? 0.85 : 0.6); core(l.x, l.y, r, color, own, l.big);
  }
  function core(x: number, y: number, r: number, color: string, own: boolean, big: boolean) {
    if (big) sunburst(g, x, y, r * 1.55, 12, own ? color : INKS.amber, v.clock * 1.5);
    g.fillStyle = own ? color : INKS.amber; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = own ? mix(color, '#ffffff', 0.5) : INKS.gold; g.beginPath(); g.arc(x, y, r * 0.78, 0, TAU); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill();
  }

  function figure(i: number, s: State, dt: number) {
    const w = walls[i]!, p = s.panes[i]!, a = actors[i]!, sp = spots[i]!, pl = v.players[i]!;
    a.vu = damp(a.vu, (p.u - a.u) / Math.max(dt, 1e-3), 12, dt); a.u = p.u;
    a.brace += dt; a.parry += dt; a.hurt += dt; a.gone += dt; a.back += dt; a.joy -= dt; a.sq.step(1, dt); a.push.step(0, dt);
    if (over && i === winner) return;
    let near = 1e9, lx = 0;
    for (const l of s.lights) { const d = Math.hypot(l.x - sp.x, l.y - sp.y); if (d < near && !l.prog) { near = d; lx = (l.x - sp.x) / d; } }
    let pose: Pose = 'idle', mood: Mood | undefined = near < 420 ? 'focus' : undefined, t = v.clock + i * 0.37, x = sp.x + w.tx * p.u * 0.34, y = sp.y + w.ty * p.u * (Math.abs(w.ny) > 0.95 ? 0 : 0.24), alpha = 1, spin = 0, lean = clamp(a.vu / 720, -1, 1) * 0.12 * (Math.abs(w.tx) > 0.3 ? Math.sign(w.tx) : 0);
    const face = lx >= 0 ? 1 : -1, ghost = p.stone && !a.lit;
    // Eyes follow the nearest light in three steps: every new direction is a new painting.
    lx = lx > 0.4 ? 0.8 : lx < -0.4 ? -0.8 : 0;
    if (over) { pose = ghost ? 'sad' : i % 2 ? 'cheer' : 'shrug'; mood = undefined; }
    else if (a.parry < 0.3) { pose = 'punch'; t = 0.08 + a.parry; mood = 'angry'; } else if (a.hurt < 0.55) { pose = 'hit'; t = a.hurt; mood = 'shock'; x += Math.sin(a.hurt * 70) * 7 * (1 - a.hurt / 0.55); } else if (a.joy > 0) { pose = 'cheer'; mood = 'happy'; } else if (a.brace < 0.24) { pose = 'push'; t = a.brace; } else if (p.lives === 1 && !p.stone && near > 300) mood = 'shock';
    if (ghost) {
      // A pale ghost in the masonry.
      alpha = a.gone < 0.7 ? 1 - a.gone * 0.7 : 0.5; y += Math.sin(v.clock * 1.8 + i) * 7; if (a.gone < 0.9 && !over) { pose = 'dizzy'; mood = 'dead'; y += a.gone * 14; } else if (pose === 'idle') mood = 'smug';
    } else if (a.back < 0.6) spin = (1 - ease.outCubic(a.back / 0.6)) * TAU;
    if (ghost) glow(g, x, y, sp.h * 0.62, mix(colors[i]!, '#dfe6ff', 0.5), 0.35);
    v.char(pl.id, { x, y: y + sp.h / 2, h: sp.h, pose, mood, t, face, look: { x: lx, y: -Math.sign(Math.round(w.ny * 3)) * 0.6 }, alpha, spin, lean, squash: a.sq.x });
  }

  return {
    frame(s, dt) {
      const t = v.clock; toll += dt; if (over) end += dt;
      bells = damp(bells, s.bells ? 1 : 0, 2, dt);
      s.panes.forEach((p, i) => {
        const a = actors[i]!;
        // For the last picture the window heals, one pane after the other, starting next to the winner.
        const lit = !p.stone || (over && winner >= 0 && end > HEAL + ((i - winner + n) % n) * NEXT);
        if (lit && !a.lit && over) { a.glow = 1; v.sfx('bell', { rate: 0.9 + ((i - winner + n) % n) * 0.11, vol: 0.5 }); const sp = spots[i]!; fx.burst({ x: sp.x, y: sp.y, n: 10, kind: 'shard', color: [colors[i]!, INKS.cream], speed: 300, size: 22, life: 0.7, area: sp.h * 0.4 }); }
        a.lit = lit;
        const look = (lit ? 0 : 1e6) + (over && lit && p.stone ? 0 : p.cr.length * 1e4 + (p.cr.at(-1) ?? 0));
        if (look !== a.look) { a.look = look; glaze(i, !lit, over && p.stone ? [] : p.cr); }
      });
      g.drawImage(wall, 0, 0, 1920, 1080);
      for (const [x, m] of [[130, 1], [1790, -1]] as const) {
        g.drawImage(stand, x - 90, 822, 180, 260);
        for (let k = 0; k < 3; k++) { const [dx, dy] = WICKS[k]!, fl = 1 + Math.sin(t * 9 + k * 2 + x) * 0.12, fx0 = x + dx, fy = 1072 + dy + 8; glow(g, fx0, fy - 14, 70 * fl, INKS.amber, 0.5); g.fillStyle = INKS.amber; g.beginPath(); g.moveTo(fx0 - 9, fy); g.quadraticCurveTo(fx0 - 10, fy - 18, fx0 + Math.sin(t * 6 + k) * 4 * m, fy - 36 * fl); g.quadraticCurveTo(fx0 + 10, fy - 18, fx0 + 9, fy); g.fill(); g.fillStyle = INKS.cream; g.beginPath(); g.ellipse(fx0, fy - 7, 4.5, 9 * fl, 0, 0, TAU); g.fill(); }
      }
      s.panes.forEach((p, i) => {
        // Glass breathes with the light behind it; the last crack makes it flicker.
        const a = actors[i]!; a.glow = Math.max(0, a.glow - dt * 2.4);
        const weak = p.lives === 1 && !p.stone && !over ? 0.16 + 0.14 * Math.sin(t * 9 + i) : 0;
        if (weak > 0.02) { g.fillStyle = withAlpha(INKS.night, weak); g.fill(panes[i]!); }
        if (a.glow > 0.02) { g.fillStyle = withAlpha(a.lit ? '#ffffff' : INKS.stoneHi, a.glow * 0.6); g.fill(panes[i]!); }
      });
      v.players.forEach((_, i) => figure(i, s, dt));

      // The court and its walls.
      g.drawImage(dusk, CX - COURT / 2, CY - COURT / 2);
      if (bells > 0.01) { g.globalAlpha = bells; g.drawImage(late, CX - COURT / 2, CY - COURT / 2); g.globalAlpha = 1; }
      g.save(); g.translate(CX, CY); g.rotate(t * (0.12 + bells * 0.3)); g.drawImage(boss, -BOSS / 2, -BOSS / 2, BOSS, BOSS); g.restore();
      s.panes.forEach((p, i) => {
        const w = walls[i]!, L = w.len / 2 - 3, x = CX + w.nx * (WALL + 3), y = CY + w.ny * (WALL + 3), c = colors[i]!;
        g.lineCap = 'butt'; for (const [lw, col] of [[18, INKS.lead], [10, !actors[i]!.lit ? INKS.stoneHi : p.safe && blink(t) ? '#ffffff' : c]] as const) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x - w.tx * L, y - w.ty * L); g.lineTo(x + w.tx * L, y + w.ty * L); g.stroke(); }
      });
      for (const w of walls) { const a = w.a + Math.PI / n, r = WALL / Math.cos(Math.PI / n) + 4, x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r; g.fillStyle = INKS.lead; g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill(); g.fillStyle = INKS.gold; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.fill(); }
      if (toll < 1.6) for (let k = 0; k < 3; k++) { const u = toll - k * 0.55; if (u > 0 && u < 0.9) { g.globalAlpha = (1 - u / 0.9) * 0.8; g.strokeStyle = INKS.gold; g.lineWidth = 16 * (1 - u); g.beginPath(); g.arc(CX, CY, 40 + ease.outCubic(u / 0.9) * 420, 0, TAU); g.stroke(); g.globalAlpha = 1; } }

      if (!over) { s.panes.forEach((p, i) => paddle(i, p.u, actors[i]!, p.stone)); for (const l of s.lights) orb(l); for (const [id, c] of comets) if (c.seen < t - 0.2) comets.delete(id); }

      // Dust in the light.
      const motes = v.quality === 'high' ? 54 : 24; g.fillStyle = INKS.cream;
      for (let i = 0; i < motes; i++) { const x = (rand(i, 1) * 1920 + t * (6 + rand(i, 2) * 12)) % 1920, y = 1080 - ((rand(i, 3) * 1000 + t * (5 + rand(i, 4) * 14)) % 1000); g.globalAlpha = 0.12 + 0.3 * Math.max(0, Math.sin(t * 0.8 + i * 1.7)); g.beginPath(); g.arc(x + Math.sin(t * 0.5 + i) * 16, y, 1.6 + rand(i, 5) * 2.4, 0, TAU); g.fill(); } g.globalAlpha = 1;

      if (!over) s.panes.forEach((p, i) => { const sp = spots[i]!, w = walls[i]!, a = actors[i]!, flat = Math.abs(w.ny) > 0.95, low = w.ny < -0.8 ? 4 : flat ? 24 : 34; v.tag(v.players[i]!.id, sp.x + w.tx * p.u * 0.34, sp.y + (flat ? 0 : w.ty * p.u * 0.24) + sp.h / 2 + low, { size: 30, alpha: p.stone && a.gone > 0.7 ? 0.7 : 1 });
        // How many bites it still takes to get out of the wall.
        if (p.stone && p.bites >= 0 && a.gone > 0.9) displayText(g, `${p.bites}/${BITES}`, sp.x + w.tx * p.u * 0.34, sp.y + (flat ? 0 : w.ty * p.u * 0.24) - sp.h * 0.5 - 14, { size: 44, fill: INKS.cream, outline: INKS.lead, depth: 0 });
      });
      else if (winner >= 0) {
        // The last figure steps into the heart of the window.
        const k = ease.outBack(clamp(end / 0.75, 0, 1)), sp = spots[winner]!, c = colors[winner]!, r = 296 * ease.outCubic(clamp(end / 0.5, 0, 1)), h = lerp(sp.h, 400, k), pl = v.players[winner]!;
        // Dark for a breath, then the light of the winner falls through the whole window.
        const dawn = clamp((end - HEAL) / (n * NEXT), 0, 1);
        if (dawn > 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.2 * dawn; g.translate(CX, CY); g.rotate(t * 0.1); g.drawImage(rays, -1100, -1100, 2200, 2200); g.restore(); }
        g.fillStyle = withAlpha(INKS.night, 0.42 * clamp(end * 2, 0, 1) * (1 - dawn * 0.7)); g.beginPath(); g.rect(0, 0, 1920, 1080); g.arc(CX, CY, r, 0, TAU, true); g.fill();
        g.save(); g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.fillStyle = INKS.cream; g.fill(); g.clip(); sunburst(g, CX, CY, 330, 16, mix(c, INKS.gold, 0.35), t * 0.25); g.fillStyle = INKS.cream; g.beginPath(); g.arc(CX, CY - 20, r * 0.62, 0, TAU); g.fill(); g.restore();
        g.strokeStyle = INKS.lead; g.lineWidth = 26; g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.stroke(); g.strokeStyle = INKS.gold; g.lineWidth = 12; g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.stroke();
        g.lineWidth = 5; g.strokeStyle = INKS.lead; g.beginPath(); g.arc(CX, CY - 20, r * 0.62, 0, TAU); g.stroke();
        v.char(pl.id, { x: lerp(sp.x, CX, k), y: lerp(sp.y + sp.h / 2, CY + 160, k) - Math.abs(Math.sin(t * 6)) * 16 * k, h, pose: end < 0.6 ? 'jump' : Math.floor(end / 1.5) % 2 ? 'dance' : 'cheer', mood: 'happy', t });
        const q = ease.outBack(clamp((end - 0.8) / 0.35, 0, 1));
        if (q > 0) {
          // A lead banner across the foot of the medallion. It ends above the faces in the lower panes, and its tips stay clear of those at the sides.
          g.save(); g.translate(CX, CY + 208); g.scale(q, 1);
          for (const [e, f] of [[9, INKS.lead], [0, INKS.gold], [-8, INKS.lead], [-13, c]] as const) { g.fillStyle = f; g.beginPath(); g.moveTo(-290 - e * 1.6, 0); g.lineTo(-250 - e, -42 - e); g.lineTo(250 + e, -42 - e); g.lineTo(290 + e * 1.6, 0); g.lineTo(250 + e, 42 + e); g.lineTo(-250 - e, 42 + e); g.closePath(); g.fill(); }
          g.restore();
          displayText(g, PRAISE[s.panes[winner]!.lives]!, CX, CY + 208, { size: 50, maxW: 490, fill: INKS.cream, outline: INKS.lead, outlineW: 8, depth: 4, scale: q });
        }
        if (end > 0.9) v.tag(pl.id, CX, CY + 301, { size: 32 });
        if (end > 0.5 && (party -= dt) < 0) { party = v.quality === 'high' ? 0.12 : 0.28; const a = v.rng.range(0, TAU); fx.burst({ x: CX + Math.cos(a) * oval(a) * 0.9, y: CY + Math.sin(a) * oval(a) * 0.9 - 60, n: 5, kind: 'shard', color: [c, INKS.gold, INKS.cream, mix(c, '#ffffff', 0.5)], speed: 160, size: 24, life: 1.8, gravity: 260 }); }
      }
    },

    event(name, d, s) {
      const a = d?.i !== undefined ? actors[d.i]! : undefined, color = d?.i !== undefined ? colors[d.i]! : INKS.gold;
      if (name === 'brace') { a!.brace = 0; a!.push.kick(16); }
      else if (name === 'tap') { a!.push.kick(-9); a!.glow = Math.max(a!.glow, 0.25); fx.burst({ x: d.x, y: d.y, n: 5, kind: 'spark', color: [INKS.gold, INKS.cream], speed: 260, size: 12, life: 0.3 }); }
      else if (name === 'parry') {
        a!.parry = 0; a!.push.kick(20); a!.glow = 0.6; a!.sq.kick(3); fx.hitstop(0.05);
        fx.ring(d.x, d.y, { color, to: d.big ? 170 : 120, width: 14, life: 0.35 }); fx.burst({ x: d.x, y: d.y, n: 14, kind: 'spark', color: [color, '#ffffff'], speed: 560, size: 18, life: 0.4, glow: true });
      } else if (name === 'wall') fx.burst({ x: d.x, y: d.y, n: 4, kind: 'dot', color: [INKS.stoneHi, INKS.cream], speed: 150, size: 9, life: 0.35 });
      else if (name === 'go') fx.ring(d.x, d.y, { color: INKS.gold, to: 110, width: 10, life: 0.4 });
      else if (name === 'crack' || name === 'shatter') {
        const w = walls[d.i]!, sp = spots[d.i]!, by = d.by >= 0 ? actors[d.by]! : null;
        a!.hurt = 0; a!.sq.kick(-4); a!.glow = 1; if (by) { by.joy = 0.9; if (name === 'crack') fx.text(spots[d.by]!.x, spots[d.by]!.y - 60, d.n > 1 ? '+2' : 'CRACK!', { color: colors[d.by], size: 46, life: 0.9 }); }
        fx.burst({ x: d.x, y: d.y, n: 16, kind: 'shard', color: [color, INKS.cream, mix(color, '#ffffff', 0.5)], speed: 460, size: 26, life: 0.8, gravity: 900, dir: w.a + Math.PI, spread: 1.2 });
        if (name === 'shatter') fx.shake(0.5, 0.35);
        if (name === 'shatter') {
          a!.gone = 0; fx.hitstop(0.12);
          for (let k = 0; k < 7; k++) { const along = (k / 6 - 0.5) * w.len * 0.9, dep = 30 + rand(k, d.i) * (oval(w.a) - WALL - 50); fx.burst({ x: CX + w.nx * (WALL + dep) + w.tx * along, y: CY + w.ny * (WALL + dep) + w.ty * along, n: 7, kind: 'shard', color: [color, shade(color, -0.3), INKS.cream, INKS.gold], speed: 520, size: 40, life: 1.3, gravity: 1300 }); }
          fx.burst({ x: sp.x, y: sp.y, n: 8, kind: 'smoke', color: [INKS.stoneHi, INKS.stone], speed: 160, size: 90, life: 0.9, area: sp.h * 0.5 });
        }
      } else if (name === 'mend') { a!.glow = 0.8; a!.joy = 1; const sp = spots[d.i]!; fx.text(sp.x, sp.y - 90, 'Mended', { color: INKS.cream, size: 38 }); fx.burst({ x: sp.x, y: sp.y, n: 12, kind: 'star', color: [INKS.gold, INKS.cream], speed: 260, size: 20, life: 0.8, area: 60 }); }
      else if (name === 'back') { a!.back = 0; a!.glow = 1; a!.joy = 1.4; const sp = spots[d.i]!; fx.text(sp.x, sp.y - sp.h * 0.3, `${v.players[d.i]!.name} is back!`, { color, size: 58, life: 1.6 }); fx.ring(sp.x, sp.y, { color, to: 260, width: 20, life: 0.6 }); fx.burst({ x: sp.x, y: sp.y, n: 26, kind: 'star', color: [color, INKS.gold, INKS.cream], speed: 480, size: 26, life: 1 }); }
      else if (name === 'bells') { toll = 0; fx.shake(0.4, 0.4); s.panes.forEach((p, i) => { if (!p.stone) { actors[i]!.hurt = 0; actors[i]!.glow = 1; } }); }
      else if (name === 'finish') { over = true; end = 0; winner = d.winners.length === 1 ? v.players.findIndex((p) => p.id === d.winners[0]) : -1; for (const l of s.lights) fx.burst({ x: l.x, y: l.y, n: 14, kind: 'star', color: [INKS.gold, INKS.cream], speed: 380, size: 20, life: 0.8 }); }
    },
  };
});
