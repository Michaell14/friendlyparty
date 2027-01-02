import { defineView2D } from '@/engine/view';
import { bake, displayText, font, makeCanvas, perforatedPath, speech, Spring, stamp } from '@/engine/draw2d';
import { approach, clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import { warmChar, type Mood } from '@/characters/paint';
import { Coat, heap, melon, type Body, type Look } from './coat';
import { BRIM, CLOSE, DOWN, FILMS, GUST, GUST_WARN, HATCH, isMelon, LOOK, offset, OPEN, PLACES, STAMP, storeys } from './course';
import type { Coat as CoatState, State, Storey } from './logic';
import { BACK, bakeAge, bakeBooth, bakeHall, bakeRope, bakeSign, bakeTiles, BOOTH, BRASS_L, curtain, FLOOR, INK, IVORY, put, VELVET } from './palace';
import { below, cashier, crowd, inspect, peep } from './people';
import { chevrons, draught, marker, reach, thing } from './trouble';

/** What is said at the window, one exchange for every film that can be on. The answers are true. */
const TALK = [
  [['One adult?', 'Mostly.'], ['Just the one?', 'More or less.'], ['Your belly blinked.', 'It does that.']],
  [['You have grown.', 'All day.'], ['Date of birth?', 'Which one?'], ['How tall are you?', 'It varies.']],
  [['Nice beard.', 'It comes off.'], ['Senior ticket?', 'Added up, yes.'], ['You look young.', 'In places.']],
] as const, HURRY = ['It starts. You there!', 'Coming.'] as const;
const MANNERS = ['Pardon', 'After you', 'Oh, hello', 'Phew', 'Excuse me'];
const VERDICT = ['ADULT', 'TALL ENOUGH'], CLOSING = ['CLOSE ENOUGH', 'ADDS UP', 'GO ON THEN'], BELOW = ['Lovely coat.', 'Been there.', 'Same here.'];
const NEXT = [['', ''], ['Film two', 'Now on stilts'], ['Last show', 'Big hats, a beard and a draught']] as const;
/** When somebody lets go of the tower, and how long the climb back in takes. */
const LOOSE = 0.72, CLIMB = 1.75, ZIP = 2.45;

/** 0 before a, 1 after b, soft in between. */
const ramp = (a: number, b: number, x: number) => ease.inOutQuad(clamp01((x - a) / (b - a)));

interface Dancer { x: number; y: number; h: number; pose: 'fall' | 'ko' | 'dizzy' | 'jump' | 'idle' | 'shrug' | 'cheer'; mood: Mood; spin: number; squash: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, K = storeys(v.teams), colors = [v.meta.color, v.meta.color2!] as const;
  const hall = bakeHall(), rope = bakeRope(), booth = bakeBooth(), tiles = bakeTiles(colors), audience = crowd();
  const signs = new Map<string, ReturnType<typeof bakeSign>>(), ages = FILMS.map((f) => bakeAge(f[0]!.age)), coats = colors.map((c) => new Coat(c, K)), pos = [0, 0], walk = [0, 0], seen = [-1, -1], wind = new Spring(0, 1.7, 0.4), jolt = new Spring(0, 5, 0.3);
  let said = -9;
  /** The sign over the window: 0 hangs, 1 pulled up into the cornice. */
  let hoist = -1;
  const ticket = bake(620, 270, (q) => {
    q.beginPath(); perforatedPath(q, 14, 14, 592, 242, 11, 13); q.fillStyle = IVORY; q.fill(); q.strokeStyle = INK; q.lineWidth = 9; q.stroke();
    q.strokeStyle = VELVET; q.lineWidth = 5; q.strokeRect(44, 44, 532, 182); q.setLineDash([12, 10]); q.beginPath(); q.moveTo(134, 48); q.lineTo(134, 222); q.stroke(); q.setLineDash([]);
    q.textAlign = 'center'; q.fillStyle = VELVET; q.font = font(80); q.fillText('ADMIT ONE', 356, 126, 400); q.fillRect(158, 144, 396, 4); q.save(); q.translate(103, 135); q.rotate(-Math.PI / 2); q.font = font(38, 'Gabarito'); q.fillText('No. 0004', 0, 0, 160); q.restore();
  }, 1.25);
  const shade = makeCanvas(4, 180); { const q = shade.getContext('2d')!, l = q.createLinearGradient(0, 0, 0, 180); l.addColorStop(0, 'rgba(8,10,16,0)'); l.addColorStop(1, 'rgba(8,10,16,.3)'); q.fillStyle = l; q.fillRect(0, 0, 4, 180); }
  fx.style({ outline: INK, font: 'Bagel Fat One', textOutline: INK });
  for (const p of v.players) { warmChar(p.char, { style: 'toon', color: p.color, h: 300 }, ['idle', 'cheer']); warmChar(p.char, { style: 'toon', color: p.color, h: coats[0]!.f.S, bust: true }, ['idle']); }

  const side = (c: 0 | 1): 1 | -1 => (c ? -1 : 1), place = (c: CoatState, n: number) => 960 - side(c.id) * offset(n, c.prog);
  /** Where a coat stands. While one of them buys a ticket, the other one steps back: nobody hides the cashier, and later nobody the ticket. */
  const home = (s: State, c: CoatState) => (s.film.ph !== 'stamp' ? place(c, s.film.n) : 960 - side(c.id) * (last(s) ? (s.film.first === c.id ? 306 : 625) : v.time - s.film.at > LOOK - 0.4 ? 455 : s.film.first === c.id ? 306 : Math.max(430, offset(s.film.n, c.prog))));
  const info = (id: string) => (isMelon(id) ? null : v.player(id));
  const last = (s: State) => s.film.ph === 'stamp' && (s.won[s.film.first as 0 | 1] === 2 || s.film.n === 2);

  /** What is written on a face follows from what is happening to it. */
  function mood(s: State, c: CoatState, k: number, t: number): Mood {
    const w = c.who[k]!;
    if (c.st === 'down') return 'shock';
    if (s.film.ph === 'stamp') { const u = t - s.film.at; if (s.film.first !== c.id) return last(s) && u > LOOK + HATCH ? 'shock' : u > LOOK ? 'sad' : 'angry'; return u > LOOK ? (last(s) ? 'shock' : 'happy') : k === K - 1 ? 'smug' : u > 0.6 ? 'shock' : 'happy'; }
    for (const q of s.trouble) if (q.c === c.id && q.k === k) { if (q.st === 'near') return t > q.at - 0.55 ? 'shock' : 'focus'; if (t < q.at + 0.8) return q.st === 'hit' ? 'dead' : 'happy'; }
    const tilt = Math.abs(c.rad);
    return tilt > 0.6 ? 'shock' : tilt > 0.32 || Math.abs(w.x) > 0.6 ? 'focus' : k === K - 1 ? 'smug' : c.pace > 7 ? 'happy' : 'normal';
  }
  const bodies = (s: State, c: CoatState, t: number): Body[] => c.who.map((w, k) => ({ id: w.id, who: info(w.id), mood: mood(s, c, k, t) }));
  function person(w: Storey, d: Dancer, face: 1 | -1, t: number) {
    if (isMelon(w.id)) { g.save(); g.translate(d.x, d.y - d.h * 0.36); g.rotate(d.spin); g.scale(2 - d.squash, d.squash); melon(g, 0, 0, d.h * 0.36, t, d.mood); g.restore(); return; }
    v.char(w.id, { x: d.x, y: d.y, h: d.h, pose: d.pose, mood: d.mood, t, face, spin: d.spin, squash: d.squash });
  }

  /** Down it goes: the tower tips, comes apart, lies about, and climbs back in a new order. */
  function tumble(s: State, c: CoatState, o: Look, t: number) {
    const coat = coats[c.id]!, u = t - c.at, dir = Math.sign(c.rad) || 1, X = pos[c.id]!;
    if (u < LOOSE) { coat.draw(g, { ...o, rad: dir * (1 + 0.1 * Math.sin(u * 30) * (1 - u / LOOSE) + 0.95 * (u / LOOSE) ** 3), flail: 1 }); return; }
    const turned = u > DOWN * 0.55, next = turned ? c.who : [...c.who.slice(1), c.who[0]!], { S, h0 } = coat.f, h = S * 1.12, gap = K > 3 ? 138 : 164;
    const mid = clamp(X + dir * 200, 100 + (gap * (K - 1)) / 2, 1820 - (gap * (K - 1)) / 2), from = { x: X, rad: dir * 1.95 };
    const closed = clamp01((u - ZIP) / (DOWN - ZIP));
    if (u < ZIP + 0.06) { const a = clamp01((u - LOOSE) / 0.3), z = u > ZIP - 0.3 ? clamp01((ZIP - u) / 0.3) : 1; g.save(); g.translate(0, FLOOR + 12); g.scale(1, Math.max(0.02, z * lerp(2.6, 1, ease.outBounce(a)))); g.translate(0, -FLOOR - 12); heap(g, lerp(X + dir * 60, X, ramp(CLIMB, ZIP, u)), coat.color, s.film.n, (u - LOOSE) / 0.5, t); g.restore(); }
    // The higher up, the further they fly.
    const order = next.map((w, k) => ({ w, k, i: (k + 1) % K })).sort((a, b) => b.i - a.i);
    for (const { w, k, i } of order) {
      const a = coat.storey(from, i), fly = 0.32 + i * 0.13, q = (u - LOOSE) / fly, lx = mid + dir * (i - (K - 1) / 2) * gap, go = CLIMB + k * 0.11, r = clamp01((u - go) / 0.42);
      let d: Dancer;
      if (q < 1) d = { x: lerp(a.x, lx, q), y: lerp(a.y + S / 2, FLOOR + 20, q * q) - Math.sin(q * Math.PI) * 26, h, pose: 'fall', mood: 'shock', spin: dir * (1 - q) * -(1.2 + i * 1.3) * (i % 2 ? 1 : 1.3), squash: 1 };
      else if (r <= 0) { const b = clamp01((q - 1) * fly * 3.4); d = { x: lx, y: FLOOR + 20, h, pose: u > 1.25 ? 'dizzy' : 'ko', mood: u > 1.25 ? 'dead' : 'shock', spin: 0, squash: 1 - 0.34 * Math.sin(b * Math.PI) * (1 - b) }; }
      else d = { x: lerp(lx, X, ease.inOutQuad(r)), y: lerp(FLOOR + 20, FLOOR - h0 - k * S, ease.outQuad(r)) - Math.sin(r * Math.PI) * 130, h, pose: r < 1 ? 'jump' : 'idle', mood: r < 1 ? 'focus' : 'normal', spin: r < 1 ? dir * -TAU * ease.inOutQuad(r) : 0, squash: r < 1 ? 1 : 1 - 0.16 * Math.max(0, 1 - (u - go - 0.42) * 5) };
      above(closed, () => person(w, d, side(c.id), t + i * 0.3));
    }
    if (closed > 0) coatUpTo(coat, { ...o, rad: 0, bodies: next.map((w) => ({ id: w.id, who: info(w.id), mood: 'focus' })) }, closed);
  }
  /** The coat closes from the hem upwards, over whoever stands there: cloth below the line, people above it. */
  const seam = (q: number) => lerp(FLOOR + 30, 90, ease.inOutQuad(q));
  function coatUpTo(coat: Coat, o: Look, q: number) { g.save(); g.beginPath(); g.rect(o.x - 420, seam(q), 840, 1000); g.clip(); coat.draw(g, o); g.restore(); }
  function above(q: number, draw: () => void) { if (q <= 0) { draw(); return; } g.save(); g.beginPath(); g.rect(0, 0, 1920, seam(q)); g.clip(); draw(); g.restore(); }

  /** The last ticket: the coat has done its best and comes apart in front of the cashier. */
  function apart(s: State, c: CoatState, o: Look, f: number, t: number) {
    const coat = coats[c.id]!, { S, h0 } = coat.f, open = clamp01((f - 0.3) / 0.45);
    if (open >= 1) heap(g, o.x - side(c.id) * 30, coat.color, s.film.n, (f - 0.75) / 0.4, t);
    const spot = (k: number) => 960 - side(c.id) * (K > 3 ? 266 + k * 160 : 290 + k * 205), tops: number[] = [];
    c.who.forEach((w, k) => {
      const go = 0.72 + (K - 1 - k) * 0.1, r = clamp01((f - go) / 0.5), lx = spot(k), what = f > HATCH && f < HATCH + 0.95, done = f > CLOSE && !what, hop = done ? Math.abs(Math.sin((f - CLOSE) * 5.2 + k * 0.9)) * 54 : 0, b = clamp01((f - go - 0.5) * 4), H = K > 3 ? 322 : 362, y = lerp(FLOOR - h0 - k * S, FLOOR + 34, r * r) - Math.sin(r * Math.PI) * 90 - hop;
      above(1 - open, () => person(w, { x: lerp(o.x, lx, ease.inOutQuad(r)), y, h: lerp(S * 1.12, H, r), pose: done ? 'cheer' : r >= 1 ? (f > 1.7 && !what ? 'shrug' : 'idle') : r > 0 ? 'fall' : 'idle', mood: done ? 'happy' : f > 1.7 && !what ? 'normal' : 'shock', spin: 0, squash: r >= 1 ? 1 - 0.2 * Math.sin(b * Math.PI) * (1 - b) : 1 }, side(c.id), t + k * 0.21));
      tops[k] = y - H - 6;
    });
    // After everybody, so that no neighbour stands in front of a name.
    if (f > CLOSE) c.who.forEach((w, k) => { if (!isMelon(w.id)) v.tag(w.id, spot(k), tops[k]!); });
    if (open < 1) coatUpTo(coat, { ...o, x: o.x + Math.sin(f * 60) * 5 * clamp01(f * 4), flail: 1 }, 1 - open);
  }

  function admit(x: number, y: number, k: number, words: string, color: string, pop: number) {
    if (k <= 0) return;
    g.save(); g.translate(x, y); g.scale(k, k); g.rotate(-0.05); g.drawImage(ticket, -310, -135, 620, 270);
    if (pop > 0) stamp(g, words, 46, 52, { size: words.length > 10 ? 54 : 64, color, rot: -0.07, pop });
    g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.time, { film } = s, n = film.n, u = t - film.at, done = last(s), f = done ? u - LOOK : -1, stamped = film.ph === 'stamp' && u > (done ? LOOK + CLOSE : LOOK);
      const since = Math.min(...s.coats.map((c) => (c.st === 'down' ? t - c.at : 9)));
      for (const c of s.coats) {
        const to = home(s, c), i = c.id, hold = c.st === 'down' && t - c.at < 1.4;
        if (seen[i] !== n) { seen[i] = n; pos[i] = to; }
        const was = pos[i]!; if (!hold) pos[i] = approach(was, to, dt * (c.st === 'down' ? 190 : film.ph === 'stamp' ? 260 : 420)); walk[i]! += Math.abs(pos[i]! - was) / 46;
        coats[i]!.step(dt, n, c.who.map((w) => w.x), c.st === 'up' ? c.rad : 0, walk[i]!);
      }
      const blow = s.gust ? s.gust.dir * (t < s.gust.at ? 0.3 * clamp01((t - s.gust.at + GUST_WARN) * 2) : Math.sin(clamp01((t - s.gust.at) / GUST) * Math.PI)) : 0;
      wind.step(blow, dt); jolt.step(0, dt);

      // Two films, two fans. Behind closed ones nothing has to be drawn.
      const shut = film.ph === 'open' && n ? 1 - ease.inOutCubic(clamp01((u - OPEN + 0.75) / 0.7)) : film.ph === 'stamp' && !done ? ease.inOutCubic(clamp01((u - STAMP + 0.72) / 0.66)) : 0;
      if (shut >= 1) { curtain(g, 1); if (film.ph === 'open') card(s, u, 1); return; }
      g.drawImage(hall, 0, 0, 1920, 1080);
      // What is under the counter shows itself after the stamp, and the hall needs a second for it.
      const what = f > HATCH && f < HATCH + 0.9, lid = f > HATCH ? ease.outBack(clamp01((f - HATCH) * 2.2)) : 0;
      const scare = since < 1.6 ? since : what ? f - HATCH : stamped ? u - (done ? LOOK + CLOSE : LOOK) : done && f > 0.5 ? f - 0.5 : 0;
      audience.draw(g, v.clock, since < 1.6 || what || (done && !stamped) ? 'gasp' : stamped ? 'glad' : 'calm', stamped && !what ? 1 : 0, scare);
      g.drawImage(rope, 0, BACK - 62, 1920, 150);
      // Whoever lies on the floor is overtaken, with noses in the air.
      for (const c of s.coats) if (c.st === 'down' && t - c.at > 0.75) for (const i of [0, 1]) { const q = (t - c.at - 0.75 - i * 0.28) / 1.7; if (q > 0 && q < 1) audience.passer(g, c.id * 2 + i * 3 + 1, lerp(960 - side(c.id) * 900, 960 - side(c.id) * 150, q), FLOOR - 6, 1.25, side(c.id)); }

      if (!stamped && !(f > CLOSE - 0.4)) notice(s, dt);
      const near = s.trouble.map((q) => {
        const c = s.coats[q.c], coat = coats[q.c]!, at = { x: pos[q.c]!, rad: c.rad }, p = coat.storey(at, q.k), hit = q.st === 'hit', left = q.at - t, own = (c.who[q.k]?.x ?? 0) * 50, edge = p.x - own - q.dir * (coat.f.hw + (q.kind === 'pigeon' ? -34 : 2));
        return { q, left, edge, hit, y: q.kind === 'dog' ? FLOOR + 6 : p.y + (q.kind === 'pigeon' ? -coat.f.S * 0.1 : 6), outer: q.dir === side(q.c) };
      });
      const show = (outer: boolean) => { for (const { q, left, edge, hit, y, outer: o } of near) if (o === outer) { g.save(); if (!o && q.kind !== 'pigeon') { g.beginPath(); g.rect(q.c ? 960 : 0, 0, 960, 1080); g.clip(); } bring(q.kind, edge, y, q.dir, left, hit, q.warn, t); g.restore(); } };
      show(false);

      const visitor = film.ph === 'stamp' ? side(film.first as 0 | 1) * -1 : 0, arm = film.ph !== 'stamp' ? 0 : ease.inOutQuad(clamp01((u - (done ? LOOK + CLOSE - 0.5 : LOOK - 0.5)) / 0.4)), fall = stamped ? 0 : arm;
      const watch = s.coats[0].prog < s.coats[1].prog ? -1 : 1;
      cashier(g, { look: done && f > 0.9 && !stamped ? Math.sin((f - 0.9) * 3.4) : lid ? Math.sin((f - HATCH) * 2) * 0.5 : visitor ? visitor * 0.85 : Math.sin(v.clock * 0.5) > 0 ? watch * 0.6 : 0, up: lid ? -1 : visitor ? (done && f > 0.5 ? -0.9 : inspect(u)) : -0.1, tip: lid ? Math.sin(clamp01((f - HATCH - 1.1) * 1.3) * Math.PI) : 0, brow: visitor ? (done && f > 0.5 ? 1.5 : u > 0.8 ? 1 : 0.3) : since < 2 ? 1 : 0, arm, lift: fall * 0.95 + Math.max(0, jolt.x), ticket: visitor ? IVORY : null, t: v.clock });
      put(g, booth, 960, BOOTH.top);
      if (!stamped && !(f > CLOSE - 0.4)) age(s);
      if (lid) below(g, booth, lid, { look: what ? Math.sin((f - HATCH) * 7) : (visitor || 1) * 0.8, up: 0.5, brow: 1, t: v.clock, tip: Math.sin(clamp01((f - HATCH - 1.1) * 1.3) * Math.PI), beard: true });
      else peep(g, v.clock + 3, watch);
      if (f < 0.7) floor(s);

      const order = [...s.coats].sort((a, b) => Number(a.st === 'down') - Number(b.st === 'down') || b.prog - a.prog);
      for (const c of order) {
        const first = film.ph === 'stamp' && film.first === c.id, tilt = Math.abs(c.rad);
        const o: Look = { x: pos[c.id]!, film: n, rad: c.rad, btn: c.btn, side: side(c.id), bodies: bodies(s, c, t), walk: walk[c.id]!, flail: c.st === 'up' && film.ph === 'queue' ? ramp(0.42, 0.8, tilt) : 0, wind: wind.x * side(c.id), clap: done && stamped && !first ? 1 : 0, t: v.clock + c.id * 1.3 };
        if (c.st === 'down') tumble(s, c, o, t); else if (first && done && f > 0) continue; else coats[c.id]!.draw(g, o);
        if (c.st === 'up' && film.ph === 'queue' && tilt > 0.55) { const p = coats[c.id]!.at(o, coats[c.id]!.f.top + 20), d = -Math.sign(c.rad); chevrons(g, clamp(p.x + d * (BRIM[n]! + 40), 60, 1860), p.y - 10, d, ramp(0.55, 0.7, tilt), v.calm ? 0.2 : v.clock); }
        // Names all through the first film, later at its start and whenever everybody has a new place in the coat. An arrow takes the place of a name.
        const fresh = c.st !== 'up' || film.ph === 'stamp' ? 0 : film.ph === 'open' || !n ? 1 : Math.max(clamp01((2.4 - u) * 4), clamp01((DOWN + 2 - (t - c.at)) * 4));
        if (fresh > 0) c.who.forEach((w, k) => { if (!isMelon(w.id) && !s.trouble.some((q) => q.c === c.id && q.k === k && q.dir === side(c.id) && q.st === 'near')) { const p = coats[c.id]!.storey(o, k); v.tag(w.id, p.x - side(c.id) * (coats[c.id]!.f.hw + 104), p.y + 20, { alpha: fresh }); } });
      }
      show(true);
      for (const { q, left, edge, y } of near) if (q.st === 'near' && left > 0.06) marker(g, info(s.coats[q.c].who[q.k]!.id), clamp(edge - q.dir * 84, 74, 1846), q.kind === 'dog' ? y - 78 : y, q.dir, clamp01(1 - left / q.warn), ease.outBack(clamp01((q.warn - left) * 5)));
      // Waved through while still on the floor: they get back into the coat first, and then out of it.
      if (done && f > 0 && s.coats[film.first as 0 | 1].st === 'up') { const c = s.coats[film.first as 0 | 1]; apart(s, c, { x: pos[c.id]!, film: n, rad: c.rad, btn: f > 0.2 ? 0 : c.btn, side: side(c.id), bodies: bodies(s, c, t), walk: 0, flail: 1, wind: 0, clap: 0, t: v.clock }, f, t); }
      // The coat that is further back has won the last film, and has manners.
      const polite = film.ph === 'open' ? (u - OPEN + 0.3) * 5 : film.ph === 'queue' ? (1.2 - u) * 7 : 0;
      if (polite > 0 && s.won[0] !== s.won[1]) { const c = s.won[0] > s.won[1] ? s.coats[0] : s.coats[1], p = coats[c.id]!.at({ x: pos[c.id]!, rad: c.rad }, coats[c.id]!.f.top - 60); speech(g, 'After you.', p.x + side(c.id) * 92, p.y + 74, { size: 54, maxW: 460, dx: side(c.id) * 120, pop: ease.outBack(clamp01(polite)), fill: IVORY }); }
      if (film.ph === 'queue' && u < 1.7) speech(g, 'Next, please!', 960, 492, { size: 62, maxW: 560, dx: 30, pop: ease.outBack(clamp01(u * 5)) * clamp01((1.7 - u) * 7), fill: IVORY });
      if (film.ph === 'stamp') window(s, u, done);
      g.drawImage(shade, 0, 900, 1920, 180);
      draught(g, wind.x, v.calm ? v.clock * 0.4 : v.clock);

      curtain(g, shut);
      if (film.ph === 'open' && n && shut > 0.5) card(s, u, clamp01((shut - 0.5) * 4));
    },
    event(name, d, s) {
      if (name === 'hatch') { fx.burst({ x: 960, y: 860, n: 10, kind: 'star', color: [IVORY, BRASS_L], speed: 520, size: 26, life: 0.6 }); return; }
      const c = d?.c as 0 | 1, coat = coats[c], at = coat && { x: pos[c]!, rad: s.coats[c].rad };
      if (name === 'hit') {
        // Under the brim, if it was the hat. Both coats can lose a button at once: each keeps its word on its own half.
        said = v.clock;
        const p = coat!.storey(at!, d.k), low = p.y + (d.k === K - 1 ? 110 : -50); coat!.knock(d.k, d.dir * 16); fx.shake(0.3); fx.hitstop(0.05);
        fx.burst({ x: p.x - d.dir * coat!.f.hw, y: p.y, n: 12, kind: 'star', color: [IVORY, BRASS_L], speed: 420, size: 26, life: 0.5 });
        if (d.popped) { fx.burst({ x: p.x, y: p.y + 60, n: 1, kind: 'coin', color: BRASS_L, speed: 700, dir: -Math.PI / 2 + d.dir * 0.5, spread: 0.1, size: 42, life: 1.1, gravity: 1500 }); beside((c ? Math.max : Math.min)(p.x + d.dir * (coat!.f.hw + 130), 960 - side(c) * 90), low, 'Pop!', BRASS_L, 72); } else if (d.lost) beside(p.x + d.dir * (coat!.f.hw + 200), low, 'One place back', IVORY, 60);
        if (d.kind === 'tray') fx.burst({ x: p.x - d.dir * 120, y: p.y - 30, n: 9, kind: 'shard', color: ['#bfeee4', '#e2607c'], speed: 460, size: 20, life: 0.8, gravity: 1300 });
        if (d.kind === 'pigeon') fx.burst({ x: p.x, y: p.y - 60, n: 9, kind: 'feather', color: '#b3bcd8', speed: 260, size: 30, life: 1.3, gravity: 120 });
      } else if (name === 'dodge') { if (d.kind === 'pigeon' || v.clock < said + 1.6) return; said = v.clock; const p = coat!.storey(at!, d.k); beside(p.x - d.dir * (coat!.f.hw + 175), p.y - 96, v.rng.pick(MANNERS), '#c9f5d8', 56); }
      else if (name === 'save') { const p = coat!.at(at!, coat!.f.top); beside(p.x - side(c) * (BRIM[s.film.n]! + 130), p.y + 20, 'Saved!', '#c9f5d8', 68); fx.burst({ x: p.x, y: p.y + 60, n: 10, kind: 'spark', color: IVORY, speed: 380, size: 16, life: 0.5 }); }
      else if (name === 'touch') { const a = coats[0]!.at({ x: pos[0]!, rad: s.coats[0].rad }, coats[0]!.f.top), b = coats[1]!.at({ x: pos[1]!, rad: s.coats[1].rad }, coats[1]!.f.top), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (v.clock > said + 1.6) { said = v.clock; fx.text(960, 292, 'Pardon!', { color: '#c9f5d8', size: 72, life: 1 }); } fx.ring(x, y, { color: IVORY, to: 130, width: 12 }); fx.burst({ x, y, n: 9, kind: 'star', color: BRASS_L, speed: 360, size: 24, life: 0.5 }); }
      else if (name === 'fall') {
        fx.shake(0.5);
        const X = pos[c]! + d.dir * 200;
        // Over the place where nobody stands any more, and never over the film.
        const text = d.helped ? 'Stepped aside!' : 'Timber!', half = d.helped ? 330 : 280, x = c ? clamp(pos[c]! - d.dir * 190, 1155 + half, 1910 - half) : clamp(pos[c]! - d.dir * 190, half + 10, 765 - half);
        fx.text(x, 250, text, { color: IVORY, size: d.helped ? 84 : 100, life: 1.5 });
        if (d.lost) fx.text(x, 350, d.lost > 1 ? 'Two places back' : 'One place back', { color: BRASS_L, size: 58, life: 1.7 });
        fx.burst({ x: X, y: FLOOR, n: 14, kind: 'smoke', color: '#9db5ac', speed: 300, size: 60, life: 1.1, flat: 0.4, area: 120, outline: null });
        fx.burst({ x: pos[c]! + d.dir * 180, y: 560, n: 5, kind: 'coin', color: BRASS_L, speed: 520, size: 34, life: 1.1, gravity: 1400 });
      } else if (name === 'arrive') { if (!d.late && d.gap < 0.5 && s.coats[1 - c]!.st === 'up') fx.text(960, 838, 'By a hat!', { color: IVORY, size: 92, life: 1.3 }); }
      else if (name === 'stamp') thump(s);
      else if (name === 'verdict') { thump(s); fx.shake(0.7); fx.burst({ x: 960, y: 420, n: 60, kind: 'confetti', color: [colors[c]!, IVORY, BRASS_L, VELVET], speed: 1000, size: 24, life: 2.6, gravity: 620 }); }
    },
  };

  /** Words next to a coat, never over its faces or the edge of the picture. */
  function beside(x: number, y: number, text: string, color: string, size: number) { const half = text.length * size * 0.3; fx.text(clamp(x, half, 1920 - half), Math.max(y, 160), text, { color, size, life: 1 }); }
  function thump(s: State) { jolt.kick(3); fx.shake(0.3); fx.ring(960, BOOTH.desk - 6, { color: IVORY, to: 190, width: 14 }); fx.burst({ x: 960, y: 420, n: 22, kind: 'confetti', color: [colors[s.film.first as 0 | 1]!, IVORY, BRASS_L], speed: 700, size: 20, life: 1.6, gravity: 700 }); }

  function bring(kind: Parameters<typeof thing>[1], edge: number, y: number, dir: 1 | -1, left: number, hit: boolean, warn: number, t: number) {
    if (kind !== 'pigeon') { const d = reach(left, hit, warn); if (d > -640) thing(g, kind, edge + dir * d, y + (kind === 'ladder' ? Math.sin(t * 5) * 4 : 0), dir, t, hit && left < 0); return; }
    // It comes a long way, looks, dives, and after a miss it simply goes on to the next hat.
    const q = clamp01(1 - left / warn), past = -left;
    if (left > 0.3) thing(g, kind, edge + dir * lerp(-820, -170, ease.outQuad(clamp01(q * 1.35))), y - 60 + Math.sin(t * 6) * 16, dir, t, false);
    else if (left > 0) { const k = ease.inQuad(1 - left / 0.3); thing(g, kind, edge + dir * lerp(-170, 0, k), y - 60 * (1 - k) + Math.sin(t * 6) * 16 * (1 - k), dir, t, false, 0.25); }
    else if (past < 1.1) { const k = past / 1.1; g.save(); g.globalAlpha = clamp01((1.1 - past) * 4); thing(g, kind, edge + dir * (hit ? -k * 380 : k * 640), y - Math.sin(k * 2.2) * 150, hit ? -dir as 1 | -1 : dir, t, hit, -0.2); g.restore(); }
  }

  function poster(s: State) { const { title } = FILMS[s.film.n]![s.film.title]!, old = signs.get(title); if (old) return old; const made = bakeSign(title); signs.set(title, made); return made; }
  /** What is on hangs there until the first hat comes near and then goes up. From what age stays, right above the cashier. */
  function notice(s: State, dt: number) {
    const sign = poster(s), near = Math.min(...s.coats.map((c) => Math.abs(960 - coats[c.id]!.at({ x: pos[c.id]!, rad: c.st === 'up' ? c.rad : 0 }, coats[c.id]!.f.top).x) - BRIM[s.film.n]!));
    const to = s.film.n || s.film.ph === 'stamp' || near < 235 || (s.film.ph === 'queue' && hoist > 0) ? 1 : 0;
    hoist = hoist < 0 ? to : approach(hoist, to, dt * 1.5);
    const y = signAt(sign);
    if (hoist < 1) { g.save(); g.beginPath(); g.rect(700, 119, 520, 400); g.clip(); g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); for (const x of [-110, 110]) { g.moveTo(960 + x, 100); g.lineTo(960 + x, y + 4); } g.stroke(); g.strokeStyle = BRASS_L; g.lineWidth = 3; g.stroke(); put(g, sign, 960, y); g.restore(); }
  }
  function signAt(sign: { low: number }) { return lerp(132, 72 - sign.low, ease.inOutCubic(hoist)); }
  function age(s: State) {
    const sign = poster(s), q = clamp01((hoist - 0.25) / 0.75);
    put(g, ages[s.film.n]!, lerp(1128, 960, ease.inOutQuad(q)), lerp(signAt(sign) + sign.low + 4, 400, ease.inQuad(q)) - Math.sin(q * Math.PI) * 24);
  }
  /** Between two films: what is on, from what age, and what they have thought of for that. */
  function card(s: State, u: number, a: number) {
    const [name, trick] = NEXT[s.film.n]!, sign = poster(s), pop = (wait: number) => ease.outBack(clamp01((u - wait) * 4)) * a, k = pop(0.12) * 1.62;
    displayText(g, name, 960, 232, { size: 150, fill: IVORY, fill2: BRASS_L, outline: INK, outlineW: 14, depth: 12, depthColor: VELVET, scale: pop(0) });
    if (k > 0) { g.save(); g.translate(960, 560); g.scale(k, k); put(g, sign, 0, -90); put(g, ages[s.film.n]!, 168, sign.low - 86); g.restore(); }
    displayText(g, trick, 960, 905, { size: 84, fill: IVORY, outline: INK, outlineW: 12, scale: pop(0.3) });
  }

  /** Numbers in the floor. The place a coat stands on lights up. */
  function floor(s: State) {
    const n = s.film.n, every = n === 2 ? 2 : 1;
    for (const c of s.coats) {
      const wait = s.film.ph === 'stamp' && s.film.first !== c.id, here = clamp(Math.round(c.prog), wait ? 2 : 1, PLACES), col = side(c.id);
      for (let p = 1; p <= PLACES; p++) if ((p - 1) % every === 0) put(g, tiles.dark[p]!, 960 - col * offset(n, p), 1040);
      g.fillStyle = 'rgba(8,10,16,.45)'; g.beginPath(); g.ellipse(pos[c.id]!, FLOOR + 3, 150, 15, 0, 0, TAU); g.fill();
      put(g, tiles.lit[c.id]![here]!, s.film.ph === 'stamp' ? pos[c.id]! : 960 - col * offset(n, here), 1036);
    }
  }

  /** Everything that is said and stamped at the window. */
  function window(s: State, u: number, done: boolean) {
    const c = s.film.first as 0 | 1, [ask, say] = s.film.late ? HURRY : TALK[s.film.n]![s.film.title]!, f = u - LOOK, head = coats[c]!.at({ x: pos[c]!, rad: 0 }, coats[c]!.f.top - 60);
    if (u > 0.25 && f < 0.1) speech(g, ask, 960 + side(c) * 20, 492, { size: 62, maxW: 560, dx: side(c) * 40, pop: ease.outBack(clamp01((u - 0.25) * 5)), fill: IVORY });
    if (u > 1.35 && f < 0.1) speech(g, say, head.x - side(c) * 92, head.y + 74, { size: 62, maxW: 460, dx: side(c) * -170, pop: ease.outBack(clamp01((u - 1.35) * 5)), fill: IVORY });
    if (!done) { if (f > 0) admit(960, 268, ease.outBack(clamp01((f - 0.06) * 5)) * 0.96, VERDICT[s.film.n]!, '#1d7a55', clamp01((f - 0.1) * 5)); return; }
    if (f > CLOSE - 0.75) admit(960, lerp(700, 290, ease.outCubic(clamp01((f - CLOSE + 0.75) * 2.6))), lerp(0.2, 1.1, ease.outBack(clamp01((f - CLOSE + 0.75) * 2.6))), CLOSING[s.film.title]!, '#1d7a55', clamp01((f - CLOSE) * 5));
    if (f > HATCH + 0.95) speech(g, BELOW[s.film.title]!, 960 + side(c) * 62, 858, { size: 60, maxW: 560, dx: side(c) * 300, lift: 20, pop: ease.outBack(clamp01((f - HATCH - 0.95) * 5)), fill: IVORY });
  }
}, { fonts: ['Bagel Fat One', 'Gabarito'] });
