import { bake, blobPath, crownPath, displayText, glow, heartPath, rand, Spring, sunburst, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, POSE_SEC, type PaintOpts } from '@/characters/paint';
import { clamp, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bakeCake, bakeMess, bakeSlice, CAKE, nibble, tier, under } from './cake';
import { bakeCarpet, bakeDoor, bakeFrame, bakeLantern, bakeSign, buildCastle, CARPET, DOOR, drawCastle, ROOMS, sheet, WALL } from './castle';
import { loss, TALLY, TIERS, type State } from './stage';

/** Where noses, mouths and eyes are, in hundredths of a figure's height: nose x y, mouth x y, eyes x y and half their distance. */
const FACE: Record<string, [number, number, number, number, number, number, number]> = {
  axl: [6, 59, 7, 52, 6, 64, 16], finn: [6, 67, 6, 59, 6, 74, 10.5], prickles: [2, 54, 2, 42, 2, 56, 9], crabonara: [1, 46, 1, 34, 1, 69, 26], toastmaster: [2, 45, 2, 39, 2, 52, 10.5], snackula: [3, 28, 3, 22, 3, 34, 10],
  betty: [4, 54, 4, 51, 4, 59, 7], honk: [19, 81, 17, 73, 5.5, 86, 6], morel: [4, 44, 2, 38, 3.5, 48, 9], tina: [14, 56, 12, 47, 12, 65, 9], zorp: [3, 53, 3, 47, 3, 62, 0], nori: [4.5, 43, 4.5, 38, 4.5, 48.5, 11],
};
const INK = '#2c1140', CREAM = '#fff6e6';
/** Where the munching is written, far from the one before, so that a greedy crowd stays readable. */
const SPOTS = [[660, 330], [1250, 470], [820, 590], [1040, 300], [600, 480], [1290, 340], [1030, 560], [800, 380], [1260, 600], [580, 620], [1030, 430], [810, 490]] as const;
interface Actor { id: Pid; x: number; free: number; cream: number; caught: number; early: number; seed: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, N = v.players.length, gap = Math.min(336, 1752 / N), H = N > 6 ? 278 : N > 4 ? 308 : 336, FEET = 984, BOARD = FEET - H * 1.1, big = Math.min(1.02, (BOARD - 112) / CAKE.h);
  const frame = bakeFrame(), carpet = bakeCarpet(), lantern = bakeLantern(), door = bakeDoor(), signs = ROOMS.map((_, k) => bakeSign(k)), slices = ['#f08ea0', '#fff6e6'].map(bakeSlice), mess = bakeMess(), tierArt = Array.from({ length: TIERS }, (_, i) => bake(820, 170, (q) => tier(q, i, 410, 160)));
  const wide = gap * (N - 1) + 250, plank = bake(wide + 60, 80, (q) => { sheet(q, '#8a4a2a', (p) => p.roundRect(30, 14, wide, 40, 14), 12); sheet(q, '#ffcf6a', (p) => { p.roundRect(30, 14, 46, 40, 12); p.roundRect(wide - 16, 14, 46, 40, 12); }, 3); sheet(q, '#c9773f', (p) => p.roundRect(84, 20, wide - 108, 9, 4), 2); });
  const note = bake(460, 260, (q) => {
    sheet(q, '#fbeed0', (p) => p.roundRect(20, 20, 420, 216, 16), 12); q.strokeStyle = 'rgba(44,17,64,.25)'; q.lineWidth = 4; q.setLineDash([10, 10]); q.beginPath(); q.moveTo(44, 128); q.lineTo(416, 128); q.stroke(); q.setLineDash([]);
    for (const [y, a, b, c] of [[30, 'Cake arrives:', 'most bites win', '#2f7d57'], [134, 'Cake falls:', 'fewest bites win', '#b8333f']] as const) { textBox(q, a, 44, y, 380, 44, { size: 34, weight: 700, color: INK, align: 'left' }); textBox(q, b, 44, y + 40, 380, 50, { size: 44, family: 'Bagel Fat One', color: c, align: 'left' }); }
  });
  const tag = bake(330, 260, (q) => { sheet(q, '#fbeed0', (p) => { p.roundRect(20, 20, 290, 216, 16); p.moveTo(177, 42); p.arc(165, 42, 12, 0, TAU); }, 12); });
  fx.style({ outline: INK, font: 'Bagel Fat One', textOutline: INK });

  const cast: Actor[] = v.players.map((p, i) => ({ id: p.id, x: 960 + (i - (N - 1) / 2) * gap, free: 0, cream: 0, caught: -9, early: -9, seed: i }));
  const tilt = new Spring(0), hop = new Spring(0), count = new Spring(0), crumbs: { x: number; y: number; at: number; r: number; w: string }[] = [];
  let castle: ReturnType<typeof buildCastle> | null = null, cake: HTMLCanvasElement | null = null, standing = -1, bitten = 0, lum = 1, dips = -9, slideAt = -9, slid = 0, side = 1, arriveAt = -9, crashAt = -9, tallyAt = -9, overAt = -9, safe = true, winners: Pid[] = [], room = -1, roomAt = -9, total = 0, ticked = 0, bites = 0, nobodyAt = -9, litAt = -9;
  /** Where the others go when the winner steps out, so that nobody has to be sad behind somebody's back. */
  const aside = new Map<Pid, number>();
  /** Some guests are shorter than the rest, and the axolotl has its eyes close to the top. */
  const tall = new Map(v.players.map((p) => [p.id, p.char === 'axl' ? 0.88 : p.char === 'finn' ? 0.995 : Math.min(1.06, ((FACE[p.char] ?? FACE.nori!)[5] + 34) / 100)]));

  /** The cake with all its bites. New bites go into the finished picture; only a lost tier means a new one. */
  function cakeArt(s: State) {
    const left = Math.max(0, TIERS - s.slides); total = Math.max(total, s.cap - s.spare - s.slides * loss(N));
    if (!cake || left !== standing) { cake = bakeCake(left, big); standing = left; bitten = 0; }
    if (total > bitten) { nibble(cake, left, bitten, total, big); bitten = total; }
    return cake;
  }
  const put = (img: HTMLCanvasElement, x: number, y: number, w: number, h: number, a = 0, sx = 1, sy = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(sx, sy); g.drawImage(img, -w / 2, -h, w, h); g.restore(); };
  /** Everybody's place in the light: under the board, or with free hands. */
  function body(s: State, a: Actor, t: number, still: boolean): PaintOpts {
    const free = a.free > 0.5, walk = !still && s.phase === 'walk';
    return { x: a.x, y: FEET - (walk ? Math.abs(Math.sin(t * 7 + a.seed)) * 7 : 0), h: H, pose: free ? 'shrug' : 'carry', mood: free || t - a.caught < 2.4 ? 'shock' : s.lamp === 'flicker' ? 'focus' : 'normal', legs: walk ? 'walk' : undefined, t: t + a.seed * 0.21, lean: walk ? 0.03 : 0, face: 1 };
  }
  function straps(a: Actor, o: PaintOpts, y: number, t: number) {
    const p = v.player(a.id), lead = handOf(p.char, { ...o, style: 'paper', color: p.color }), rear = handOf(p.char, { ...o, style: 'paper', color: p.color }, 'rear');
    for (const [s, hand] of [[-1, lead.x < rear.x ? lead : rear], [1, lead.x < rear.x ? rear : lead]] as const) {
      const x = a.x + s * H * 0.22, y0 = y + 30, f = a.free, sway = Math.sin(t * 3.4 + a.seed + s) * 12 * f, ex = lerp(hand.x, x + sway + s * 12, f), ey = lerp(hand.y, y0 + H * 0.3, f);
      for (const [c, w] of [[CREAM, 20], [p.color, 13]] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + s * 16 * f, (y0 + ey) / 2, ex, ey); g.stroke(); if (f > 0.5) { g.beginPath(); g.arc(ex, ey + 14, 14, 0, TAU); g.stroke(); } }
    }
  }
  function face(a: Actor, o: PaintOpts, t: number) {
    const f = FACE[v.player(a.id).char] ?? FACE.nori!, k = H / 100, fed = t - a.caught;
    if (fed < 2.4) {
      // Mouth wide open, and all the evidence in it.
      const x = o.x + f[2] * k, y = o.y - f[3] * k, r = H * 0.105 * ease.outBack(clamp(fed / 0.2, 0, 1)) * (1 + Math.sin(t * 16) * 0.04);
      g.fillStyle = CREAM; g.beginPath(); blobPath(g, x, y + 2, r * 1.45, r * 1.3, 0.22, a.seed + 2); g.fill(); g.fillStyle = '#5b1326'; g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0, TAU); g.fill(); g.save(); g.clip(); g.fillStyle = '#f0bd74'; g.beginPath(); g.roundRect(x - r * 0.9, y - r * 0.1, r * 1.8, r * 1.2, 6); g.fill(); g.fillStyle = '#c8364b'; g.fillRect(x - r, y + r * 0.22, r * 2, r * 0.2); g.fillStyle = CREAM; g.fillRect(x - r, y - r * 0.22, r * 2, r * 0.26); g.restore();
    }
    if (a.cream > 0.02) {
      const x = o.x + f[0] * k, y = o.y - f[1] * k, r = H * 0.072 * ease.outBack(a.cream);
      g.save(); g.fillStyle = 'rgba(60,20,50,.35)'; g.beginPath(); g.ellipse(x + 3, y + 6, r * 1.3, r, 0, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.strokeStyle = '#e9b7c4'; g.lineWidth = 3; g.beginPath(); g.arc(x - r * 0.62, y + r * 0.28, r * 0.68, 0, TAU); g.arc(x + r * 0.64, y + r * 0.26, r * 0.66, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.86, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x - r * 0.52, y - r * 0.5); g.quadraticCurveTo(x - r * 0.1, y - r * 0.8, x + r * 0.16, y - r * 1.7); g.quadraticCurveTo(x + r * 0.62, y - r * 0.9, x + r * 0.5, y - r * 0.44); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#e8303f'; g.beginPath(); g.arc(x + r * 0.1, y - r * 1.55, r * 0.34, 0, TAU); g.fill(); g.restore();
    }
  }

  /** Where a winner stands on the way out of the row. */
  function podium(id: Pid, win: number) {
    const a = cast.find((q) => q.id === id)!, many = winners.length;
    // Three or more share it: nobody fits in the middle, so everybody is crowned where they stand.
    if (many > 2) return { x: a.x, y: FEET, h: lerp(H, H * 1.08, win) };
    return { x: lerp(a.x, 960 + (winners.indexOf(id) - (many - 1) / 2) * Math.min(420, 1500 / many), clamp(win, 0, 1)), y: lerp(FEET, 990, win), h: lerp(H, many > 1 ? 436 : 540, win) };
  }

  /** How far a cheering head is off its middle height. It goes with the hands, only a little further, so a crown never lags behind. */
  function bob(id: Pid, o: PaintOpts) {
    const char = v.player(id).char, hands = (t: number) => { const q: PaintOpts = { ...o, style: 'paper', t }; return (handOf(char, q).y + handOf(char, q, 'rear').y) / 2; };
    return (hands(o.t ?? 0) - (hands(0) + hands(POSE_SEC.cheer / 2)) / 2) * 1.2;
  }

  return {
    frame(s, dt) {
      const t = v.clock, ending = s.phase === 'tally' || s.phase === 'done';
      // A screen that comes on during the last act has heard neither the door nor the crash.
      if (s.phase !== 'walk' && arriveAt < 0 && crashAt < 0) { if (s.spare) arriveAt = t || 0.01; else crashAt = t || 0.01; }
      if (ending && tallyAt < 0) { tallyAt = t || 0.01; safe = s.spare > 0; }
      const tt = t - tallyAt, over = overAt > 0, out = arriveAt > 0 || crashAt > 0, still = s.lamp === 'off' || s.lamp === 'glow' || s.phase !== 'walk';
      castle ??= buildCastle(s.door); castle.more();
      // Lamps: two soft dips as a warning, dark, a faint glow, light.
      const f = t - dips, want = s.lamp === 'off' ? 0 : s.lamp === 'glow' ? 0.07 : s.lamp === 'flicker' ? 1 - 0.72 * Math.max(0, Math.sin(clamp(f / 0.9, 0, 1) * TAU * 2 - 0.6)) : 1;
      lum = damp(lum, want, want > lum ? 13 : 11, dt); if (out) lum = damp(lum, 1, 9, dt);
      const at = s.cart.x, dark = 1 - lum;

      /* ---- the castle ---- */
      drawCastle(g, castle.castle, at);
      const nearDoor = 960 + s.door - at;
      if (nearDoor < 2500) {
        const open = arriveAt > 0 ? ease.inOutQuad(clamp((t - arriveAt - 0.25) / 1.3, 0, 1)) : 0, y = WALL - DOOR.h + 40, w = DOOR.w;
        if (arriveAt > 0) { g.fillStyle = '#fff6cf'; g.beginPath(); g.moveTo(nearDoor - 425, WALL); g.lineTo(nearDoor - 425, y + 580); g.quadraticCurveTo(nearDoor - 400, y + 210, nearDoor, y + 24); g.quadraticCurveTo(nearDoor + 400, y + 210, nearDoor + 425, y + 580); g.lineTo(nearDoor + 425, WALL); g.closePath(); g.save(); g.fill(); g.clip(); g.globalAlpha = 0.8; sunburst(g, nearDoor, 470, 1000, 16, '#ffd56b', t * 0.1); g.globalAlpha = 1; for (let i = 0; i < 9; i++) { const x = nearDoor - 400 + i * 100, hh = 86 + rand(i, 4) * 40; g.fillStyle = i % 2 ? '#d98a3c' : '#b9652f'; g.beginPath(); g.ellipse(x, WALL - hh, 34, 40, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x, WALL + 30, 58, 110, 0, 0, TAU); g.fill(); g.fillStyle = '#fff6cf'; g.beginPath(); heartPath(g, x + 40, WALL - hh - 46 - Math.abs(Math.sin(t * 4 + i)) * 20, 11); g.fill(); } g.restore(); }
        for (const q of [0, 1]) { const k = 1 - open * 0.82, x0 = q ? nearDoor + w / 2 : nearDoor - w / 2; g.save(); g.translate(x0, y); g.scale(k, 1); g.transform(1, (q ? -1 : 1) * open * 0.12, 0, 1, 0, 0); g.drawImage(door, q ? w / 2 : 0, 0, w / 2, DOOR.h, q ? -w / 2 : 0, 0, w / 2, DOOR.h); g.restore(); }
      }
      const cw = CARPET * 7, cx = -((at * 1.06) % CARPET); g.drawImage(carpet, cx, WALL - 16, cw, 180);
      for (let i = Math.floor((at - 200) / 520); i * 520 - at < 2100; i++) { const x = i * 520 + 260 - at, a = Math.sin(t * 1.3 + i * 1.7) * 0.05; if (Math.abs(x - nearDoor) < 420) continue; g.save(); g.translate(x, 70); g.rotate(a); g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 150); g.stroke(); glow(g, 0, 236, 250, '#ffb84d', 0.5 * lum); g.drawImage(lantern, -75, 140); g.restore(); }

      /* ---- the cake on its board ---- */
      glow(g, 960, 420, 760, '#fff0c0', 0.42 * lum);
      let pull = 0; for (const a of cast) { const hands = s.hands[a.id] ?? 1; a.free = damp(a.free, !out && (!hands || t - a.caught < 1.6) ? 1 : 0, 16, dt); a.cream = clamp(a.cream + (s.cream === a.id ? dt * 4 : -dt * 3), 0, 1); pull += a.free * (a.x - 960) / 900; }
      tilt.step(clamp(pull * 0.05, -0.05, 0.05), dt); hop.step(0, dt);
      const walk = s.phase === 'walk' && !still, by = BOARD + (walk ? Math.sin(t * 14) * 2.5 : 0) + hop.x * 20, shaky = clamp(1 - s.spare / (N * 1.5), 0, 1), ang = tilt.x + (walk ? Math.sin(t * 3.5) * 0.004 : 0) + (out ? 0 : Math.sin(t * 2.6) * 0.016 * shaky), fell = crashAt > 0, lift = tallyAt > 0 && safe ? ease.inOutQuad(clamp(tt / 0.7, 0, 1)) : 0;
      if (!fell || t - crashAt < 1) {
        const cr = fell ? clamp((t - crashAt) / 0.95, 0, 1) : 0, drop = ease.inQuad(cr) * 420, k = 1 - lift * 0.4;
        g.save(); g.translate(960, lerp(by, 500, lift) + drop); g.rotate(ang + cr * 0.5); g.scale(k, k);
        const art = cakeArt(s), w = CAKE.w * big, h = CAKE.h * big; g.drawImage(art, -w / 2, -h + 2, w, h); if (lift < 0.9) { g.globalAlpha = 1 - lift; g.drawImage(plank, -(wide + 60) / 2, -14, wide + 60, 80); g.globalAlpha = 1; } g.restore();
      }
      if (fell && t - crashAt > 0.7) { const k = ease.outBack(clamp((t - crashAt - 0.7) / 0.35, 0, 1)); put(mess, 960, WALL + 34, 1150, 345, 0, 0.6 + k * 0.4, k); }

      /* ---- the carriers ---- */
      const win = over ? ease.outBack(clamp((t - overAt - 0.15) / 0.55, 0, 1)) : 0, most = Math.max(1, ...Object.values(s.eaten ?? { a: 1 }));
      if (over) {
        g.fillStyle = `rgba(30,10,50,${(0.55 * clamp((t - overAt) * 3, 0, 1)).toFixed(3)})`; g.fillRect(0, 0, 1920, 1080);
        { const one = winners.length === 1, y = one ? 720 : 640; g.globalAlpha = 0.9 * clamp(win, 0, 1); sunburst(g, 960, y, one ? 620 : 900, 14, safe ? '#ffd35c' : '#bfe8ff', t * 0.25); g.globalAlpha = 1; glow(g, 960, y, one ? 480 : 700, '#fff2c0', 0.8); }
      }
      for (const a of cast) {
        const fed = t - a.caught;
        if (fed < 2.4) { const k = ease.outBack(clamp(fed / 0.25, 0, 1)); g.save(); g.translate(a.x, FEET - H * 0.5); g.scale(k, k); g.globalAlpha = clamp((2.4 - fed) * 3, 0, 0.92); g.fillStyle = '#fff3b8'; sunburst(g, 0, 0, H * 0.82, 11, '#fff3b8', t * 0.5); g.beginPath(); g.arc(0, 0, H * 0.44, 0, TAU); g.fill(); g.restore(); }
      }
      for (const a of cast) {
        if (over && winners.includes(a.id)) continue;
        const o = body(s, a, t, still), lose = over; if (over) o.x = lerp(a.x, aside.get(a.id) ?? a.x, clamp(win, 0, 1));
        g.fillStyle = 'rgba(40,10,40,.38)'; g.beginPath(); g.ellipse(o.x, FEET + 4, H * 0.34, 15, 0, 0, TAU); g.fill();
        if (out) { o.legs = undefined; o.lean = 0; if (tallyAt > 0) { o.pose = lose ? (safe ? 'shrug' : 'sad') : 'idle'; o.mood = lose ? 'sad' : 'shock'; } else { o.pose = crashAt > 0 ? (t - crashAt < 0.9 ? 'carry' : 'sad') : 'cheer'; o.mood = crashAt > 0 ? 'shock' : 'happy'; } }
        else straps(a, o, by + Math.sin(ang) * (a.x - 960), t);
        v.char(a.id, o); if (!out) face(a, o, t);
      }
      // What the light found out, in front of everybody.
      if (!over) for (const a of cast) {
        const fed = t - a.caught;
        if (fed < 1.8) displayText(g, 'Mmpf!', a.x, FEET - H * 0.16, { size: 54, fill: '#ff7a5c', outline: INK, outlineW: 11, rot: -0.1, scale: ease.outBack(clamp((fed - 0.1) / 0.2, 0, 1)) }); else if (s.cream === a.id && t - litAt < 2.1 && !out) displayText(g, 'Ate most!', a.x, FEET - H * 0.16, { size: 52, fill: CREAM, outline: INK, outlineW: 11, rot: 0.06, scale: ease.outBack(clamp((t - litAt - 0.25) / 0.2, 0, 1)) }); else if (t - a.early < 1.5) displayText(g, 'Too early!', a.x, FEET - H * 0.16, { size: 46, fill: '#ffd166', outline: INK, outlineW: 11, rot: -0.08, scale: ease.outBack(clamp((t - a.early) / 0.2, 0, 1)) });
      }

      /* ---- lights out ---- */
      if (dark > 0.01) { g.fillStyle = `rgba(13,9,40,${(dark * 0.93).toFixed(3)})`; g.fillRect(0, 0, 1920, 1080); }
      // The wires begin to glow: whoever sees it has a moment to get back.
      if (s.lamp === 'glow') for (let i = Math.floor((at - 200) / 520); i * 520 - at < 2100; i++) { const x = i * 520 + 260 - at; if (Math.abs(x - nearDoor) > 420) glow(g, x, 300, 120, '#ff7a2c', 0.95); }
      if (t - slideAt < 1.1) {
        // A tier on its way to the floor. Even in the dark one can see it coming.
        const u = clamp((t - slideAt) / 0.6, 0, 1), i = TIERS - slid, x = 960 + side * ease.inQuad(u) * 620, y = lerp(by - under(i) * big, FEET - 20, u * u * u);
        if (u < 1) { g.globalAlpha = 1 - dark * 0.45; put(tierArt[i]!, x, y, 820 * big, 170 * big, side * u * 1.2); g.globalAlpha = 1; } else if (slid) { fx.burst({ x, y: FEET - 30, n: 26, kind: 'dot', color: [CREAM, '#f08ea0', '#f0bd74'], speed: 760, size: 34, gravity: 1700, dir: -Math.PI / 2, spread: 2.4 }); fx.shake(0.6); hop.kick(-6); slid = 0; }
      }
      if (dark > 0.35 && !out) {
        // Only eyes. All the same, because nobody can tell.
        const k = clamp((dark - 0.35) * 3, 0, 1);
        for (const a of cast) {
          const e = FACE[v.player(a.id).char] ?? FACE.nori!, r = H * (e[6] ? 0.052 : 0.085), lid = (t * 0.9 + rand(a.seed, 3) * 7) % 2.3 < 0.13 ? 0.1 : 1, lx = Math.sin(Math.floor(t * 1.4 + a.seed * 0.37) * 2.4 + a.seed) * r * 0.42;
          for (const q of e[6] ? [-1, 1] : [0]) { const x = a.x + (e[4] + q * e[6]) * (H / 100), y = FEET - e[5] * (H / 100); g.globalAlpha = k; g.fillStyle = '#fffdf0'; g.beginPath(); g.ellipse(x, y, r, r * 1.14 * lid, 0, 0, TAU); g.fill(); g.fillStyle = '#1a0f33'; g.beginPath(); g.ellipse(x + lx, y, r * 0.48, r * 0.56 * lid, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
        }
        for (let i = crumbs.length - 1; i >= 0; i--) { const c = crumbs[i]!, u = t - c.at; if (t - slideAt < 1.3 && c.y > 430) continue; if (u > 0.9) { crumbs.splice(i, 1); continue; } displayText(g, c.w, c.x, c.y - u * 46, { size: 66, fill: '#ffe2a0', outline: INK, outlineW: 12, rot: c.r, alpha: clamp((0.9 - u) * 4, 0, 1), scale: ease.outBack(clamp(u / 0.16, 0, 1)) }); }
      }
      if (t - slideAt < 1.3) displayText(g, 'A tier slides off!', 960, 560, { size: 112, fill: '#ff8a6b', outline: INK, outlineW: 24, rot: -0.04, scale: ease.outBack(clamp((t - slideAt) / 0.22, 0, 1)) });
      g.drawImage(frame, 0, 0, 1920, 1080);

      /* ---- paper in front ---- */
      const now = Math.min(ROOMS.length - 1, Math.floor((at + 900) / castle.castle.w)); if (now !== room) { room = now; roomAt = t; }
      const sg = t - roomAt, away = tallyAt > 0 ? clamp(tt * 2, 0, 1) : 0, hang = Math.sin(t * 1.1) * 0.012;
      if (sg < 3.4 && !out) { const k = clamp(Math.min(sg / 0.3, (3.4 - sg) / 0.3), 0, 1); g.save(); g.translate(276, 352); g.rotate(Math.sin(t * 2) * 0.02); g.scale(1, k); g.globalAlpha = k; g.drawImage(signs[room]!, -235, 0, 470, 150); g.restore(); }
      if (away < 1) {
        for (const [img, x, w] of [[note, 276, 460], [tag, 1700, 330]] as const) { const y = 118 - away * 420; g.save(); g.translate(x, y); g.rotate(hang * (x > 960 ? -1 : 1)); g.strokeStyle = '#ffcf7a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -60); g.lineTo(0, 42); g.stroke(); g.drawImage(img, -w / 2, 0, w, 260); if (img === tag) { count.step(0, dt); displayText(g, `${s.spare}`, 0, 116, { size: 116, fill: s.spare <= N ? '#d8342f' : '#8a3b5c', outline: null, scale: 1 + Math.abs(count.x) * 0.25 }); textBox(g, 'bites to spare', -130, 174, 260, 46, { size: 35, weight: 800, color: INK }); } g.restore(); }
      }
      if (t - nobodyAt < 1.9 && !out) displayText(g, 'Nobody? Really?', 1660, 470, { size: 58, fill: CREAM, outline: INK, outlineW: 12, rot: 0.04, scale: ease.outBack(clamp((t - nobodyAt) / 0.25, 0, 1)), alpha: clamp((1.9 - t + nobodyAt) * 4, 0, 1) });
      if (!over) for (const a of cast) v.tag(a.id, a.x, 1056, { size: N > 6 ? 30 : 34, alpha: lerp(1, 0.6, dark) });

      /* ---- the reckoning ---- */
      if (tallyAt > 0) {
        const step = clamp((tt - 0.7) / (TALLY - 1.3), 0, 1) * most, thick = Math.min(34, 250 / most), ticks = Math.floor(step); if (ticks > ticked) { ticked = ticks; v.sfx('score_tick', { rate: 0.8 + ticks * 0.08 }); }
        for (const a of cast) {
          if (over) break; const have = Math.min(s.eaten?.[a.id] ?? 0, step);
          for (let i = 0; i < Math.ceil(have); i++) { const u = clamp((have - i) * 2, 0, 1); g.drawImage(slices[(i + a.seed) % 2]!, a.x - 68, FEET - H * 1.06 - (i + 1) * thick - (1 - ease.outCubic(u)) * 90, 136, 40); }
          const top = FEET - H * 1.06 - Math.ceil(have) * thick - 34; if (tt > 0.7) displayText(g, `${Math.ceil(have - 0.5)}`, a.x, top, { size: 78, fill: CREAM, outline: INK, outlineW: 14 });
        }
        // How close it was stays over every head.
        if (over) for (const a of cast) { const x = aside.get(a.id) ?? a.x; if (!winners.includes(a.id)) displayText(g, `${s.eaten?.[a.id] ?? 0}`, x, FEET - H * (tall.get(a.id) ?? 1) - 44, { size: 70, fill: CREAM, outline: INK, outlineW: 13, alpha: clamp((t - overAt - 0.5) * 3, 0, 1) }); }
        if (over) for (const id of winners) {
          // The winner steps out of the row.
          const many = winners.length, { x, y, h } = podium(id, win), n = s.eaten?.[id] ?? 0;
          const o: PaintOpts = { x, y: y - Math.abs(Math.sin(t * 5)) * 16, h, pose: 'cheer', mood: 'happy', t, face: 1 }; v.char(id, o);
          if (win > 0.8) { g.save(); g.translate(x, o.y + bob(id, o) - h * (tall.get(id) ?? 1) - 14); g.rotate(-0.06); g.fillStyle = '#ffcf4a'; g.strokeStyle = INK; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); crownPath(g, 0, 0, many > 2 ? 104 : 132); g.stroke(); g.fill(); g.restore(); if (id === winners[0]) displayText(g, safe && !n ? 'How very well behaved' : `${n} ${n === 1 ? 'bite' : 'bites'}${many > 1 ? ' each' : ''}`, many > 1 ? 960 : x + 430, many > 1 ? 326 : 452, { size: many > 1 ? 88 : 120, fill: CREAM, outline: INK, outlineW: 20, rot: many > 1 ? 0 : -0.05 }); if (many === 1 && cast.some((q) => q.id !== id && (s.eaten?.[q.id] ?? 0) === n)) displayText(g, safe ? 'and a crumb' : 'and steady hands', x + 430, 546, { size: 62, fill: '#ffd35c', outline: INK, outlineW: 14, rot: -0.05 }); v.tag(id, x, 1060, { size: many > 2 ? 32 : 44 }); }
        }
        if (over) displayText(g, !safe ? 'Cleanest plate wins!' : winners.some((id) => s.eaten?.[id]) ? 'Most cake wins!' : 'Nobody ate a thing!', 960, 188, { size: 112, fill: '#fff6e6', outline: INK, outlineW: 20, scale: ease.outBack(clamp((t - overAt) / 0.3, 0, 1)) });
      }
    },

    event(name, d) {
      const t = v.clock;
      if (name === 'flicker') dips = t;
      else if (name === 'dark') { crumbs.length = 0; for (const a of cast) a.early = -9; }
      else if (name === 'munch') { const q = SPOTS[bites % SPOTS.length]!; crumbs.push({ x: q[0], y: q[1], at: t, r: (rand(Math.round(d.x), 6) - 0.5) * 0.4, w: ['munch', 'nom', 'gnaw', 'crunch'][bites % 4]! }); bites++; }
      else if (name === 'bluff') { for (const a of cast) if (d.ids.includes(a.id)) a.early = t; }
      else if (name === 'lit') {
        litAt = t; if (!d.bites && !d.caught.length) nobodyAt = t; if (d.bites) { count.kick(9); fx.burst({ x: 960, y: BOARD - 130, n: Math.min(30, d.bites * 6), kind: 'dot', color: ['#f0bd74', CREAM, '#f08ea0'], speed: 420, size: 17, gravity: 1300 }); fx.text(1700, 470, `-${d.bites}`, { color: '#ff7a5c', size: 90, life: 1.3 }); }
        for (const a of cast) { if (d.caught.includes(a.id)) a.caught = t; if (d.cream === a.id) fx.burst({ x: a.x, y: FEET - H * 0.55, n: 10, kind: 'dot', color: ['#ffffff', '#ffe3ea'], speed: 300, size: 16, gravity: 900 }); }
      } else if (name === 'slide') { slideAt = t; slid = d.k; side = d.k % 2 ? 1 : -1; count.kick(9); tilt.kick(side * 0.9); }
      else if (name === 'arrive') { arriveAt = t; fx.burst({ x: 960, y: 260, n: 70, kind: 'heart', color: ['#ffcf6a', '#f08ea0', '#ffffff'], speed: 900, size: 34, life: 2.4, gravity: 420 }); }
      else if (name === 'crash') { crashAt = t; fx.shake(0.8); v.sfx('fall_scream', { vol: 0.5 }); }
      else if (name === 'tally') { tallyAt = t; safe = d.safe; }
      else if (name === 'finish') { overAt = t; winners = d.winners; if (winners.length < 3) { const rest = cast.filter((a) => !winners.includes(a.id)), L = Math.ceil(rest.length / 2), gapL = Math.min(190, (winners.length > 1 ? 330 : 450) / Math.max(1, L - 1)); rest.forEach((a, i) => aside.set(a.id, i < L ? 150 + i * gapL : 1770 - (rest.length - 1 - i) * gapL)); } fx.burst({ x: 960, y: 300, n: 90, kind: 'confetti', color: ['#ffcf6a', '#f08ea0', '#7fd0c4', '#ffffff'], speed: 1000, size: 26, life: 3, gravity: 500 }); }
    },
  };
}, { fonts: ['Bagel Fat One'] });
