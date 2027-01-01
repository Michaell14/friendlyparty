import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { displayText, keyed, layoutText, mix, onSteps, pulse, rand, speech, Spring, sunburst, textBox, textWidth, withAlpha } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { clamp, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { buildBack, buildBalcony, buildHoney, buildMidge, buildTile, C, CHAMBER, crown, drip, feelers, FLOOR, glob, hex, levelY, mid, queen, ROW_Y, wings } from './hive';
import type { State, Tile } from './logic';

const KNOW = ['I know it!', 'Ooh! Ooh!', 'Got it!', 'Easy one!', 'It’s a…'], BUZZ = ['BZZT!', 'NOT YET!', 'OOPS!'], POINT = ['You!', 'Your turn!', 'Go on!', 'Psst!', 'Now!'], THRONE = 588;

interface Act { tap: number; bad: number; say: { text: string; at: number } | null; nap: number; /** pointing at a friend, being pointed at, tugging at the honey */ dash: number; to: Pid | null; prod: number; tug: number; mud: number; home: { x: number; y: number }; h: number }
interface Fly { x: Spring; y: Spring; go: number }

export default defineView2D<State>((v) => {
  const { g, fx } = v, px = Math.min(1.5, g.getTransform().a), tint = [v.meta.color, v.meta.color2!] as const;
  fx.style({ outline: null, font: 'Bagel Fat One', textOutline: C.dark, textDepth: 5 });
  const back = buildBack(px, tint), honey = [buildHoney(px, 0), buildHoney(px, 1)], balcony = buildBalcony(px), midge = [buildMidge(px, true), buildMidge(px, false)];
  const art = keyed((k) => { const [ch, r, kind] = String(k).split('|'); return buildTile(px, ch!, +r!, kind as 'hand'); });
  const acts = new Map<Pid, Act>(), side = new Map<Pid, 0 | 1>(), R = Math.max(...v.teams.map((t) => t.length)) <= 2 ? 60 : 48;
  v.teams.forEach((team, t) => team.forEach((id, i) => {
    const n = team.length, h = n <= 2 ? 318 : n === 3 ? 268 : 232, gap = n <= 2 ? 400 : n === 3 ? 272 : 198;
    side.set(id, t as 0 | 1); acts.set(id, { tap: -9, bad: -9, say: null, nap: -9, dash: -9, to: null, prod: -9, tug: -9, mud: 0, h, home: { x: mid(t) + (t ? 16 : -16) + (i - (n - 1) / 2) * gap, y: n <= 2 ? 850 + (i ? 18 : -18) : i % 2 ? (n === 3 ? 842 : 826) : 904 } });
    warmChar(v.player(id).char, { h: h * px, style: 'flat', color: v.player(id).color }, ['idle', 'think', 'cheer', 'throw']);
  }));
  /** Bees in the upper row wear their name over the feelers, the others under their letters. So no name ever lies on a letter somebody holds. */
  const high = new Set<Pid>(v.teams.flatMap((team) => (team.length > 2 ? team.filter((_, i) => i % 2) : [])));
  const flies = new Map<string, Fly>(), level = [new Spring(0, 0.8, 0.75), new Spring(0, 0.8, 0.75)] as const, wave = [0, 0], filled = { t: -1, at: -9, worth: 1, wet: 0 };
  /** The bee with the last missing letter of its team. */
  const nearly: ({ id: Pid; at: number } | null)[] = [null, null], tags = new Map<Pid, number>();
  let no = 0, born = -9, swarmAt = -9, over = -2, overAt = -9, lookAt = 0, up = 0, shock = -9;

  /** The clue on as few lines as it needs, none of them a lone word. */
  const split = keyed((key) => {
    const [room, text] = String(key).split('|', 2) as [string, string], w = +room, o = { size: 64, min: 44, maxLines: 2, family: 'Bagel Fat One' }, l = layoutText(text, w, 134, o); if (l.lines.length !== 2) return text;
    const words = text.split(' '), wide = (q: string[]) => textWidth(q.join(' '), l.size, 'Bagel Fat One'); let best = text, cost = Infinity;
    for (let i = 1; i < words.length; i++) { const a = wide(words.slice(0, i)), b = wide(words.slice(i)); if (a <= w && b <= w && Math.abs(a - b) < cost) { cost = Math.abs(a - b); best = `${words.slice(0, i).join(' ')}\n${words.slice(i).join(' ')}`; } }
    return best;
  });

  const slot = (t: number, i: number, len: number) => { const r = Math.min(66, 790 / len / Math.sqrt(3)), w = r * Math.sqrt(3) + 4; return { x: mid(t) + (len > 6 ? (t ? 18 : -18) : 0) + (i - (len - 1) / 2) * w, y: ROW_Y, r: r - 3 }; };

  /** Where a player's bee is right now, hovering. */
  function place(id: Pid, s: State, stay = false) {
    const a = acts.get(id)!, t = side.get(id)!, seed = v.player(id).slot, now = v.clock, hurt = clamp01(1 - (now - a.bad) / 0.5), hop = clamp01((now - a.tap) / 0.45);
    let x = a.home.x + Math.sin(now * 1.3 + seed * 2.1) * 9 + Math.sin(now * 46) * 11 * hurt, y = a.home.y + Math.sin(now * 2.1 + seed * 1.7) * 11 - Math.sin(hop * Math.PI) * 34, h = a.h;
    const blown = clamp01((now - swarmAt) / 1.5); if (blown < 1) { x += Math.sin(blown * Math.PI) * 40; y -= Math.sin(blown * Math.PI) * 26 * Math.sin(now * 13 + seed); }
    const run = (now - a.dash) / 0.42; if (run < 1 && a.to && !stay) { const o = acts.get(a.to)!.home, k = Math.sin(run * Math.PI) * 0.42; x = lerp(x, o.x, k); y = lerp(y, o.y, k) - 30 * Math.sin(run * Math.PI); }
    const prod = clamp01((now - a.prod) / 0.4); if (prod < 1) { x += Math.sin(now * 40) * 9 * (1 - prod); y -= Math.sin(prod * Math.PI) * 22; }
    const tug = clamp01((now - a.tug) / 0.16); if (a.mud > 0.02) { y += 26 * a.mud - Math.sin(tug * Math.PI) * 26; x += Math.sin(now * 31) * 5 * (1 - tug); }
    if (s.stage === 'won' && s.by === t) y -= Math.abs(Math.sin(now * 5 + seed)) * 30;
    if (over > -2) {
      const k = ease.inOutCubic(clamp01((now - overAt - 0.25 - seed * 0.05) / 1.1)), team = v.teams[t]!, i = team.indexOf(id), n = team.length;
      if (over === t) { const big = n <= 2 ? 400 : n === 3 ? 350 : 312; x = lerp(x, W / 2 + (i - (n - 1) / 2) * (n <= 2 ? 400 : n === 3 ? 330 : 272), k); y = lerp(y, 948 - Math.abs(Math.sin(now * 4.4 + i * 0.9)) * 38, k); h = lerp(h, big, k); }
      else if (over >= 0) { x = lerp(x, (t ? 1780 : 140) + (t ? -1 : 1) * (i % 2) * 168, k); y = lerp(y, 420 + i * 122 + Math.sin(now * 2 + i) * 8, k); h = lerp(h, 178, k); }
    }
    return { x, y, h };
  }

  function drawBee(id: Pid, s: State) {
    const a = acts.get(id)!, t = side.get(id)!, p = v.player(id), now = v.clock, b = s.bees.find((q) => q.id === id)!, seed = p.slot, { x, y, h } = place(id, s), face = over === t ? (seed % 2 ? 1 : -1) : t ? -1 : 1;
    const left = s.tiles.some((q) => q.by === id && q.at < 0), since = now - a.tap;
    let pose: Pose = 'idle', mood: Mood = 'focus';
    if (over > -2) { const won = over < 0 || over === t; pose = won ? (seed % 2 ? 'dance' : 'cheer') : 'shrug'; mood = won ? 'happy' : 'smug'; }
    else if (s.stage === 'won') { pose = s.by === t ? 'cheer' : 'shrug'; mood = s.by === t ? 'happy' : 'sad'; }
    else if (now - swarmAt < 1.5) { pose = 'fall'; mood = 'shock'; }
    else if (b.stuck) { pose = 'climb'; mood = 'angry'; }
    else if (b.lock) { pose = 'dizzy'; mood = 'dead'; }
    else if (now - a.dash < 0.42) { pose = 'point'; mood = 'shock'; }
    else if (since < 0.45) { pose = 'throw'; mood = 'happy'; }
    else if (now - a.nap < 2.4) { pose = 'sleep'; mood = 'sleepy'; }
    else if (!left) { pose = 'point'; mood = 'happy'; }
    else if (Math.sin(now * 0.7 + seed * 2.4) > -0.1) pose = 'think';
    wings(g, x, y, h, face, Math.sin(now * 58 + seed), p.color);
    v.char(id, { x, y, h, pose, mood, face: now - a.dash < 0.42 && a.to ? (acts.get(a.to)!.home.x < a.home.x ? -1 : 1) : face, t: since < 0.45 ? since : now + seed * 0.37, color: p.color, look: over > -2 ? undefined : { x: face * 0.4, y: -0.8 } });
    feelers(g, x, y - h * 0.95, h, now + seed);
    if (a.mud > 0.02) glob(g, x, y, h, a.mud, now, seed);
    if (over === t && now - overAt > 1.5) { const k = clamp01((now - overAt - 1.5 - seed * 0.06) / 0.4); if (k > 0) crown(g, x, y - h * 1.08 - (1 - ease.outBounce(k)) * 300, h * 0.36); }
    const say = a.say; if (say && now - say.at < 1.5 && over === -2 && s.stage === 'play') speech(g, say.text, x, Math.max(ROW_Y + 166, y - h * 0.98), { lift: 16, size: 40, family: 'Bagel Fat One', fill: '#ffffff', stroke: C.dark, lw: 5, color: C.dark, pop: ease.outBack(clamp01((now - say.at) / 0.22)) * clamp01((1.5 - now + say.at) / 0.12) });
  }

  function drawTile(q: Tile, s: State, x: number, y: number, r: number, scale = 1, rot = 0) {
    const kind = q.at >= 0 ? (s.stage === 'won' && s.by === q.t ? 'gold' : 'set') : s.bees.find((b) => b.id === q.by)!.lock ? 'no' : 'hand', img = art(`${q.ch}|${Math.round(r)}|${kind}`), w = r * 2.1 * scale, h = r * 2.35 * scale;
    if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(img, -w / 2, -r * 1.05 * scale, w, h); g.restore(); } else g.drawImage(img, x - w / 2, y - r * 1.05 * scale, w, h);
  }

  function pool(t: 0 | 1, y: number) {
    if (y >= FLOOR - 1) return;
    const x0 = t ? W / 2 : 0, now = v.clock, amp = 6 + wave[t]! * 16; g.save(); g.clip(CHAMBER[t]!); g.beginPath(); g.moveTo(x0, H);
    for (let x = x0; x <= x0 + W / 2; x += 40) g.lineTo(x, y + Math.sin(x * 0.012 + now * 1.6) * amp); g.lineTo(x0 + W / 2, H); g.closePath(); g.save(); g.clip(); g.drawImage(honey[t]!, x0, 0, W / 2, H); g.restore();
    g.strokeStyle = C.honeyTop; g.lineWidth = 14; g.lineJoin = 'round'; g.beginPath(); for (let x = x0; x <= x0 + W / 2; x += 40) g.lineTo(x, y + Math.sin(x * 0.012 + now * 1.6) * amp); g.stroke(); g.restore();
  }

  return {
    event(name, d, s) {
      const now = v.clock, a = acts.get(d?.id);
      if (name === 'ok' && a) { a.tap = now; lookAt = d.t ? 1 : -1; const q = slot(d.t, d.i, s.len); fx.burst({ x: q.x, y: q.y, kind: 'star', n: 6, color: [C.honeyTop, '#ffffff'], speed: 380, size: 18, life: 0.45 }); }
      else if (name === 'bad' && a) { a.bad = now; shock = now; lookAt = side.get(d.id) ? 1 : -1; const p = place(d.id, s); fx.text(p.x, p.y - p.h * 1.08, BUZZ[v.rng.int(0, 2)]!, { color: C.no, size: 58, life: 0.95 }); fx.burst({ x: p.x, y: p.y - p.h * 0.5, kind: 'star', n: 7, color: C.no, speed: 380, size: 20, life: 0.5 }); fx.shake(0.12); }
      else if (name === 'point' && a) { a.dash = now; a.to = d.to; acts.get(d.to)!.prod = now + 0.16; a.say = { text: POINT[v.rng.int(0, POINT.length - 1)]!, at: now - 0.5 }; }
      else if (name === 'pull' && a) a.tug = now;
      else if (name === 'free' && a) { a.tap = now; const p = place(d.id, s); fx.burst({ x: p.x, y: p.y - 20, kind: 'drop', n: 12, color: [C.honey2, C.honeyTop], dir: -Math.PI / 2, spread: 1.3, speed: 520, gravity: 1500, size: 20, life: 0.6 }); fx.ring(p.x, p.y, { color: C.honeyTop, to: 110, flat: 0.35, width: 9, life: 0.4 }); }
      else if (name === 'know' && a) a.say = { text: KNOW[v.rng.int(0, KNOW.length - 1)]!, at: now };
      else if (name === 'sleepy' && a) { a.nap = now; const p = place(d.id, s); fx.text(p.x, p.y - p.h, 'zzz', { color: C.wing, size: 60, life: 1.4 }); }
      else if (name === 'swarm') { swarmAt = now; fx.shake(0.4, 0.9); }
      else if (name === 'nearly') nearly[d.t] = { id: d.id, at: now };
      else if (name === 'gift') { const q = slot(d.t, d.i, s.len); fx.text(q.x - 40, q.y - 88, 'Head start', { color: C.honeyTop, size: 50, life: 1.4 }); fx.ring(q.x, q.y, { color: C.honeyTop, to: 100, width: 9, life: 0.5 }); up = 1; }
      else if (name === 'hint') { for (const t of [0, 1]) { const q = slot(t, d.i, s.len); fx.ring(q.x, q.y, { color: C.honeyTop, to: 90, width: 8, life: 0.5 }); } up = 1; }
      else if (name === 'fill') { Object.assign(filled, { t: d.t, at: now, worth: d.worth, wet: 0 }); up = 1; if (d.t >= 0) { lookAt = d.t ? 1 : -1; fx.shake(0.3); for (let i = 0; i < s.len; i++) { const q = slot(d.t, i, s.len); fx.burst({ x: q.x, y: q.y, kind: 'star', n: 4, color: [C.honeyTop, '#ffffff', tint[d.t as 0]!], speed: 420, size: 22, life: 0.7 }); } } }
      else if (name === 'finish') { over = d.winner ?? -1; overAt = now; fx.shake(0.5); }
    },
    frame(s, dt) {
      const now = v.clock, late = clamp01((now - overAt - 0.2) / 0.9), done = over > -2 ? late : 0;
      if (s.no !== no) { no = s.no; born = now; up = 1; flies.clear(); nearly[0] = nearly[1] = null; }
      for (const b of s.bees) { const a = acts.get(b.id)!; a.mud = lerp(a.mud, over > -2 || s.stage === 'won' ? 0 : b.stuck ? 0.35 + b.stuck * 0.165 : 0, 1 - Math.exp(-12 * dt)); }
      up = Math.max(0, up - dt * 1.4); if (now - shock > 1 && s.stage === 'play' && Math.sin(now * 0.9) > 0.97) lookAt = -lookAt;
      g.drawImage(back, 0, 0, W, H);

      if (done > 0) for (const t of [0, 1] as const) { g.save(); g.clip(CHAMBER[t]!); g.globalAlpha = done * 0.42; sunburst(g, W / 2, 560, 1200, 14, mix(tint[t], C.honeyTop, 0.3), now * 0.08); g.restore(); }
      // honey
      for (const t of [0, 1] as const) {
        const pending = s.stage === 'won' && s.by === t && now - filled.at < 1.25 ? filled.worth : 0; let y = level[t].step(levelY(0) - levelY(s.cells[t]! - pending), dt); wave[t] = Math.max(0, wave[t]! - dt * 0.7);
        if (over >= 0) y = lerp(y, 505, ease.inOutCubic(clamp01((now - overAt) / 1.6))); pool(t, FLOOR - y);
      }
      

      const court = () => {
        g.drawImage(balcony, W / 2 - 150, THRONE - 22, 300, 210);
        const glad = s.stage === 'won' || over > -2; queen(g, W / 2, THRONE, 1, { look: glad && filled.t >= 0 ? (filled.t ? 1 : -1) : s.stage === 'play' ? lookAt * 0.8 : 0, up: Math.max(up, glad ? 0.7 : 0), mood: now - shock < 0.7 || now - swarmAt < 1.4 ? 'shock' : glad ? 'glad' : 'calm', t: now, blink: now % 3.7 < 0.14 });
      };
      if (done > 0) for (let i = 0; i < 9; i++) { const u = (now * 0.5 + rand(i, 8)) % 1; if (u < 0.65) drip(g, 200 + i * 190, 110 + u * u * 1050, 13 + rand(i, 9) * 9); }
      if (over > -2) court();
      for (const id of [...acts.keys()].sort((a, b) => (over === side.get(a) ? 1 : 0) - (over === side.get(b) ? 1 : 0) || acts.get(a)!.home.y - acts.get(b)!.home.y)) drawBee(id, s);

      if (over === -2) court();

      // the queen's clue
      if (over === -2) {
        const pop = ease.outBack(clamp01((now - born) / 0.3)), box = { x: 330, y: 106, w: 1260, h: 158 }; g.save(); g.translate(W / 2, 330); g.scale(pop, pop); g.translate(-W / 2, -330);
        g.fillStyle = s.last ? '#a85b0a' : withAlpha(C.dark, 0.55); g.beginPath(); g.roundRect(box.x, box.y + 10, box.w, box.h, 46); g.fill();
        g.fillStyle = s.last ? C.honeyTop : C.cream; g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 46); g.fill(); g.beginPath(); g.moveTo(918, 258); g.lineTo(966, 322); g.lineTo(1006, 258); g.fill();
        if (s.answer) displayText(g, s.answer, W / 2, box.y + 80, { size: 122, family: 'Bagel Fat One', fill: tint[s.by as 0] ?? C.dark, outline: null, spacing: 12, scale: 1 + 0.12 * (1 - clamp01((now - filled.at) / 0.25)) });
        else textBox(g, split(`${box.w - 96 - (s.worth > 1 ? 130 : 0)}|${s.clue}`), box.x + 48, box.y + 12, box.w - 96 - (s.worth > 1 ? 130 : 0), box.h - 24, { size: 64, min: 44, maxLines: 2, family: 'Bagel Fat One', color: C.dark, align: 'center', valign: 'middle' });
        if (s.worth > 1 && !s.answer) { hex(g, box.x + box.w - 92, box.y + 79, 68); g.fillStyle = C.rose; g.fill(); displayText(g, `×${s.worth}`, box.x + box.w - 92, box.y + 80, { size: 70, family: 'Bagel Fat One', fill: '#ffffff', outline: null }); }
        g.restore();
      }

      // the word, once for each team
      if (over === -2) {
        for (const t of [0, 1] as const) {
          const n = s.tiles.reduce((k, q) => k + (q.t === t && q.at >= 0 ? 1 : 0), 0);
          const at = s.back ? s.len - 1 - n : n, one = n === s.len - 1 && s.stage === 'play', free = new Set(s.tiles.filter((q) => q.t === t && q.at >= 0).map((q) => q.at));
          // Which way to read, while nothing says so.
          if (s.back && s.stage !== 'won') { const e = slot(t, s.len - 1, s.len), b = slot(t, 0, s.len), y = ROW_Y + e.r + 22, u = (now * 0.7) % 1; g.strokeStyle = '#8ff0ff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; for (let j = 0; j < 3; j++) { const x = lerp(e.x, b.x, (u + j / 3) % 1); g.globalAlpha = Math.sin(((u + j / 3) % 1) * Math.PI); g.beginPath(); g.moveTo(x + 11, y - 13); g.lineTo(x - 5, y); g.lineTo(x + 11, y + 13); g.stroke(); } g.globalAlpha = 1; }
          for (let i = 0; i < s.len; i++) {
            const q = slot(t, i, s.len), next = i === at && s.stage === 'play', k = ease.outBack(clamp01((now - born - 0.1 - i * 0.04) / 0.25)); if (k <= 0) continue;
            g.fillStyle = next ? (one ? C.no : '#ffffff') : withAlpha(C.honeyTop, 0.75); hex(g, q.x, q.y, (q.r + (next ? 5 + pulse(now, one ? 0.5 : 0.9) * (one ? 9 : 5) : 0)) * k); g.fill(); g.fillStyle = C.dark; hex(g, q.x, q.y, (q.r - 6) * k); g.fill();
            const ghost = s.answer?.[i] ?? s.hint[i]; if (ghost && !free.has(i)) displayText(g, ghost, q.x, q.y, { size: q.r * 1.15, family: 'Bagel Fat One', fill: s.answer ? '#c9a27a' : C.honey2, outline: null });
          }
        }
        // letters on the move: from the queen to a bee, from a bee into the word, and from the word into the honey
        const hands = new Map<Pid, Tile[]>(); for (const q of s.tiles) if (q.at < 0) hands.set(q.by, [...(hands.get(q.by) ?? []), q]);
        s.tiles.forEach((q, i) => {
          let f = flies.get(q.id); if (!f) flies.set(q.id, (f = { x: new Spring(W / 2 + (q.t ? 60 : -60), 1.9, 0.78), y: new Spring(THRONE - 160, 1.9, 0.78), go: now + (now - born < 0.5 ? 0.12 + i * 0.035 : 0) })); if (now < f.go) return;
          let tx: number, ty: number, r = R, rot = 0;
          if (q.at >= 0) { const p = slot(q.t, q.at, s.len); tx = p.x; ty = p.y; r = p.r; } else { const p = place(q.by, s), mine = hands.get(q.by)!, k = mine.indexOf(q); tx = p.x + (k - (mine.length - 1) / 2) * (R * 1.78); ty = p.y + R * 0.5; rot = Math.sin(now * 2.4 + i) * 0.05; }
          f.x.freq = f.y.freq = q.at >= 0 ? 3 : now - swarmAt < 2 || now - born < 1.2 ? 1.9 : 5; let x = f.x.step(tx, dt), y = f.y.step(ty, dt);
          if (now - swarmAt < 0.95 && q.at < 0) { const u = (now - swarmAt) / 0.95; x += Math.sin(now * 9 + i * 2) * 120 * Math.sin(u * Math.PI); y -= (180 + rand(i) * 160) * Math.sin(u * Math.PI); rot = Math.sin(now * 8 + i) * 0.7; }
          if (s.stage === 'won' && q.at >= 0) {
            const u = now - filled.at - 0.75 - q.at * 0.07; if (q.t !== s.by) { g.globalAlpha = 0.5; drawTile(q, s, x, y, r); g.globalAlpha = 1; return; }
            if (u > 0) { y += 2300 * u * u; const top = levelY(s.cells[q.t]! - filled.worth) + 20; if (y > top) { if (filled.wet <= q.at) { filled.wet = q.at + 1; wave[q.t] = 1; fx.burst({ x, y: top, kind: 'drop', n: 9, color: [C.honey2, C.honeyTop], dir: -Math.PI / 2, spread: 0.8, speed: 620, gravity: 1500, size: 22, life: 0.7 }); fx.ring(x, top, { color: C.honeyTop, to: 130, flat: 0.3, width: 9, life: 0.5 }); v.sfx('splash', { vol: 0.22, rate: 1.3 + q.at * 0.06 }); if (q.at === 0) fx.text(mid(q.t), ROW_Y + 40, `+${filled.worth}`, { color: '#ffffff', size: 170, life: 1.4, tilt: 0 }); } return; } rot = u * (q.at % 2 ? 3 : -3); }
            else y -= Math.sin(clamp((now - filled.at - q.at * 0.05) / 0.3, 0, 1) * Math.PI) * 44;
          }
          const hot = q.at < 0 && s.stage === 'play' ? nearly[q.t] : null; if (hot) { const k = 1.22 + pulse(now, 0.5) * 0.1; g.fillStyle = C.no; hex(g, x, y + 3, r * k * 1.14); g.fill(); drawTile(q, s, x, y, r, k, rot); return; }
          drawTile(q, s, x, y, r, 1, rot);
        });
      }

      // the swarm
      const gone = now - swarmAt; if (gone < 1.6) for (let i = 0; i < (v.quality === 'low' ? 40 : 80); i++) {
        const u = (gone - rand(i, 1) * 0.55) / 1.05; if (u < 0 || u > 1) continue; const x = lerp(-90, W + 90, u), y = 660 + (rand(i, 2) - 0.5) * 560 + Math.sin(u * 9 + i) * 70, k = 0.9 + rand(i, 3) * 0.9; g.drawImage(midge[Math.floor(now * 20 + i) % 2]!, x - 32 * k, y - 28 * k, 64 * k, 56 * k);
      }
      if (done > 0 && over >= 0) { if (onSteps(now, 3) !== onSteps(now - dt, 3) && now - overAt < 4.6) fx.burst({ x: W / 2 + (v.rng.next() - 0.5) * 1100, y: 130, kind: 'confetti', n: 16, color: [tint[over as 0]!, C.honeyTop, '#ffffff'], speed: 320, gravity: 520, size: 22, life: 2.2, area: 160 }); }
      for (const p of v.players) { const q = place(p.id, s, true), t = side.get(p.id)!; if (over > -2) v.tag(p.id, q.x, over === t || over < 0 ? q.y + 78 : q.y + 60); else if (high.has(p.id)) { const say = acts.get(p.id)!.say, talks = say && now - say.at < 1.5 && s.stage === 'play'; if (!talks) v.tag(p.id, q.x, q.y - q.h - 41); } else { const want = s.tiles.some((o) => o.by === p.id && o.at < 0) ? R * 1.62 + 58 : 62, dy = lerp(tags.get(p.id) ?? want, want, 1 - Math.exp(-10 * dt)); tags.set(p.id, dy); v.tag(p.id, q.x, q.y + dy); } }
    },
  };
}, { fonts: ['Bagel Fat One'] });
