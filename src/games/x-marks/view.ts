import { warmChar, type Mood, type Pose } from '@/characters/paint';
import { bake, dropShadow, fitSize, font, INK, keyed, rand, shapePath, speech, Spring, starPath, sunburst, textWidth, tornPath, withAlpha } from '@/engine/draw2d';
import { defineView2D, W } from '@/engine/view';
import { clamp, clamp01, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import type { Chest, Landing, State } from './logic';
import { backdrop, chest, CREAM, CRIMSON, depth, GOLD, heap, hull, islet, parrot, PLUM, scuffle, SEA, sign, SKY_H, skull, TIDE, water } from './paper';
import { chestsFor, CURSE, SHOW, type Kind } from './tide';

const RULE: Record<Kind, string> = { plain: '', hidden: 'Surprise', share: 'Split it', curse: `Cursed −${CURSE}`, steal: 'Steal', hoard: 'Jackpot' };
const PERCH = { x: W / 2, y: 238 };
interface Place { x: number; y: number; k: number }
/** Somebody on the heap at the end. */
interface Rich { id: Pid; x: number; y: number; h: number }
const COUNT = ['', '', '', '', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

export default defineView2D<State>((v) => {
  const { g, fx } = v, px = g.getTransform().a, n = v.players.length, m = chestsFor(n), tall = n <= 4 ? 240 : n <= 6 ? 222 : 194, gap = Math.min(400, 1790 / n), HOME = n <= 4 ? 948 : 916, isle = Math.min(350, 1830 / m), ck = m > 5 ? 0.86 : 1, bk = Math.min(1, (gap - 14) / 250) * (n <= 4 ? 1.1 : 1);
  fx.style({ outline: CREAM, font: 'Bagel Fat One', textOutline: CREAM, textDepth: 0, amount: n > 5 ? 0.75 : 1 });
  for (const p of v.players) warmChar(p.char, { h: tall * px, style: 'paper', color: p.color }, ['think', 'idle', 'cheer', 'dizzy']);

  const sky = backdrop(Math.min(px, 1.4)), rock = skull(Math.min(px, 1.4)), seas = SEA.map((_, i) => water(i, Math.min(px, 1.2))), isles = Array.from({ length: m }, (_, i) => islet(i + 1)), dust = [scuffle(1), scuffle(2), scuffle(3)], hulls = keyed((id) => hull(v.player(String(id)).color, v.player(String(id)).shape));
  const boxes = keyed((k) => { const [kind, open] = String(k).split('|'); return chest(kind as Kind, open === '1'); }), signs = keyed((k) => { const [value, kind, rule] = String(k).split('|') as [string, Kind, string]; return sign(value, kind, rule); });
  const berth = new Map<Pid, number>(v.players.map((p, i) => [p.id, W / 2 + (i - (n - 1) / 2) * gap])), isleX = (i: number) => W / 2 + (i - (m - 1) / 2) * isle, setAt = new Map<Pid, number>(), hop = keyed(() => new Spring(0, 3, 0.45));
  let tellW = 0, news: HTMLCanvasElement | null = null, newsOf = -1, talkOf = -1, landed = false, opened = false, end: { t: number; rich: Rich[]; coins: number; art: HTMLCanvasElement; gold: HTMLCanvasElement; top: number; berth: Map<Pid, Place> } | null = null;

  const strip = (text: string, paper = CREAM, color = INK, room = 1500) => { const s = fitSize(text, room, 56, 'Bagel Fat One'), w = textWidth(text, s, 'Bagel Fat One') + 100; return bake(w + 40, 120, (q) => { q.translate(20, 14); q.beginPath(); tornPath(q, 0, 0, w, 82, 5, 3, 'lr'); dropShadow(q, () => { q.fillStyle = paper; q.fill(); }, { y: 6, blur: 12, alpha: 0.45 }); q.fillStyle = color; q.font = font(s, 'Bagel Fat One'); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, w / 2, 44); }, 1.25); };

  /** Where this boat moors: alone in front of the chest, or in rows with the rest of the crowd. */
  function mooring(s: State, p: Landing): Place {
    const crew = s.show!.hauls[p.c]!.who, k = crew.length, i = crew.indexOf(p.id), per = k <= 4 ? Math.min(2, k) : 3, row = Math.floor(i / per), inRow = Math.min(per, k - row * per), size = n <= 4 ? 1.12 : n <= 6 ? 0.96 : 0.9, wide = (per === 3 ? 122 : 156) * size;
    const half = ((inRow - 1) / 2) * wide, mid = clamp(isleX(p.c), half + 140, W - half - 140);
    return { x: mid + (i % per) * wide - half, y: (n <= 4 ? 812 : 776) + row * 84, k: size };
  }
  function boatAt(s: State, id: Pid, t: number): Place {
    const p = s.show?.picks.find((o) => o.id === id), home = { x: berth.get(id)!, y: HOME, k: 1 };
    if (end) { const to = end.berth.get(id), k = ease.inOutQuad(clamp01(end.t / 0.9)); return to ? { x: lerp(home.x, to.x, k), y: lerp(home.y, to.y, k), k: lerp(1, to.k, k) } : home; }
    if (!p || p.c < 0 || s.phase.st !== 'show') { const k = ease.outCubic(clamp01((v.clock - 0.1 - v.player(id).slot * 0.07) / 1.1)); return { ...home, x: lerp(home.x < W / 2 ? home.x - 1000 : home.x + 1000, home.x, k) }; }
    const to = mooring(s, p), there = ease.inOutQuad(clamp01(t / SHOW.arrive)), back = ease.inOutQuad(clamp01((t - SHOW.end + 0.85) / 0.85)), k = there * (1 - back), crowd = s.show!.hauls[p.c]!.who.length > 1 && s.chests[p.c]!.kind !== 'share', push = crowd ? ease.outCubic(clamp01((t - SHOW.open) / 0.3)) * 26 : 0, dir = Math.sign(to.x - isleX(p.c));
    return { x: lerp(home.x, to.x + dir * push, k), y: lerp(home.y, to.y, k), k: lerp(home.k, to.k, k) };
  }

  /** The parrot leaves its rock, calls at every chest people fought over and tows them home. */
  function flight(s: State, t: number) {
    const stops = s.show ? s.show.hauls.flatMap((h, i) => (h.bird ? [i] : [])) : []; if (!stops.length || t < SHOW.parrot - 0.35) return null;
    const pts = [PERCH, ...stops.map((i) => ({ x: isleX(i), y: 392 })), PERCH], span = SHOW.end - 0.25 - (SHOW.parrot - 0.35), q = clamp01((t - SHOW.parrot + 0.35) / span) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(q)), u = ease.inOutQuad(q - i), a = pts[i]!, b = pts[i + 1]!;
    if (q >= pts.length - 1) return null;
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) - Math.sin(u * Math.PI) * 60, face: (b.x === a.x ? 1 : Math.sign(b.x - a.x)) as 1 | -1, taken: stops.slice(0, i) };
  }

  function treasure(s: State, i: number, c: Chest, t: number, taken: boolean) {
    const x = isleX(i), h = s.show?.hauls[i], showing = s.phase.st === 'show', up = showing || s.phase.st === 'talk' ? 1 : ease.outBack(clamp01((t - 0.1 - i * 0.06) / 0.32)), leave = showing ? clamp01((t - SHOW.end + 0.4) / 0.4) : 0, known = showing && t > SHOW.open, yes = known && (c.kind === 'share' ? h!.who.length > 0 : h!.who.length === 1), k = ck * up * (1 - ease.inCubic(leave)); if (k <= 0.02) return;
    const value = c.kind === 'hidden' && known ? String(h!.v) : c.v === null ? '?' : String(c.v), art = signs(`${value}|${c.kind}|${c.kind === 'steal' && s.leader ? `Rob ${v.player(s.leader).name}` : RULE[c.kind]}`), aw = art.width / 1.25, ah = art.height / 1.25;
    g.save(); g.translate(x, 548); g.scale(k, k); g.rotate(Math.sin(v.clock * 1.6 + i) * 0.012); g.drawImage(art, -aw / 2, -318, aw, ah); g.restore();
    if (taken) return;
    const box = boxes(`${c.kind}|${yes ? 1 : 0}`), bw = box.width / 1.25, bh = box.height / 1.25, kick = known && yes ? 1 + Math.sin(clamp01((t - SHOW.open) / 0.3) * Math.PI) * 0.25 : 1, shake = showing && t > SHOW.arrive && t < SHOW.open && h!.who.length ? Math.sin(v.clock * 50) * 4 : 0;
    g.save(); g.translate(x + shake, 552); g.scale(k * (2 - kick), k * kick); if (known && !h!.who.length) g.globalAlpha = 0.55; g.drawImage(box, -bw / 2, -bh + 24, bw, bh); g.restore();
  }

  function boat(s: State, id: Pid, t: number, at: Place) {
    const p = v.player(id), pick = s.phase.st === 'show' ? s.show!.picks.find((o) => o.id === id)! : null, h = pick && pick.c >= 0 ? s.show!.hauls[pick.c]! : null, kind = pick && pick.c >= 0 ? s.chests[pick.c]!.kind : 'plain', set = s.seats.find((o) => o.id === id)!.set, crowd = !!h && h.who.length > 1 && kind !== 'share', spring = hop(id), k = at.k, rowing = pick && (t < SHOW.arrive || t > SHOW.end - 0.85) && h;
    const y = at.y + Math.sin(v.clock * 1.9 + p.slot * 1.3) * 5, tilt = Math.sin(v.clock * 1.5 + p.slot) * 0.025 + (rowing ? Math.sin(v.clock * 11) * 0.04 : 0), lift = Math.max(0, spring.x) * 46;
    let pose: Pose = 'think', mood: Mood | undefined, look = { x: 0, y: -1 }, jx = 0, face: 1 | -1 = at.x < W / 2 ? 1 : -1;
    if (end) { pose = p.slot % 2 ? 'cheer' : 'sad'; mood = p.slot % 2 ? 'happy' : undefined; } else if (s.phase.st === 'hello') { pose = 'cheer'; mood = 'happy'; } else if (!pick && s.phase.st === 'talk' && t > 0.5) {
      const who = s.gossip!.who, me = who.includes(id), other = me && who.length > 1 ? who.find((o) => o !== id)! : null;
      if (other) { face = berth.get(other)! > at.x ? 1 : -1; pose = t > 2.1 ? 'think' : 'point'; mood = t > 2.1 ? 'focus' : 'angry'; look = { x: 1, y: 0 }; } else if (me) { pose = 'idle'; mood = 'shock'; look = { x: 0, y: -1 }; } else { pose = s.gossip!.clash && !who.length ? 'think' : 'idle'; mood = s.gossip!.clash && !who.length ? 'shock' : 'smug'; look = { x: 0, y: -1 }; }
    } else if (!pick) { if (set) { pose = 'idle'; mood = 'smug'; look = { x: 0, y: 0 }; } } else if (!h) { pose = 'shrug'; mood = 'sleepy'; } else if (t < SHOW.arrive) { pose = 'push'; mood = 'focus'; face = isleX(pick.c) > berth.get(id)! ? 1 : -1; } else if (t < SHOW.open) {
      if (crowd) { pose = Math.floor(v.clock * 7 + p.slot) % 2 ? 'punch' : 'hit'; mood = 'angry'; jx = Math.sin(v.clock * 40 + p.slot) * 7; const mid = isleX(pick.c); face = at.x < mid ? 1 : -1; } else { pose = 'point'; mood = 'happy'; }
    } else if (t < SHOW.end - 0.85) { if (pick.gain > 0) { pose = 'cheer'; mood = 'happy'; } else pose = crowd ? (p.slot % 2 ? 'dizzy' : 'sad') : 'shrug'; if (pick.gain < 0) mood = 'shock'; } else { pose = 'push'; mood = pick.gain > 0 ? 'happy' : 'sad'; face = isleX(pick.c) > berth.get(id)! ? -1 : 1; }
    const art = hulls(id), hw = (art.width / 1.25) * bk, hh = (art.height / 1.25) * bk, wl = 84 * bk;
    g.save(); g.translate(at.x + jx, y); g.scale(k, k); g.rotate(tilt);
    const up = set && !end ? ease.outBack(clamp01((v.clock - (setAt.get(id) ?? -9)) / 0.35)) : 0;
    if (up > 0 && !(pick && t > SHOW.open)) { const fx0 = -face * hw * 0.4, fy = -wl * 0.3 - 128 * up, d = -face; g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#8a5230'; g.beginPath(); g.moveTo(fx0, -wl * 0.3); g.lineTo(fx0, fy); g.stroke(); const wave = Math.sin(v.clock * 7 + p.slot) * 5; g.beginPath(); g.moveTo(fx0, fy); g.quadraticCurveTo(fx0 + d * 28, fy + wave, fx0 + d * 58, fy + 24); g.quadraticCurveTo(fx0 + d * 28, fy + 42 - wave, fx0, fy + 48); g.closePath(); g.fillStyle = CREAM; g.fill(); const cx = fx0 + d * 21; g.lineJoin = 'round';
      // A tick while people choose; once the boats are off, the flag says whose boat this is.
      if (pick) { g.beginPath(); shapePath(g, p.shape, 15, cx, fy + 24); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.fillStyle = p.color; g.fill(); } else { g.lineWidth = 6; g.strokeStyle = '#2a9a5c'; g.beginPath(); g.moveTo(cx - 11, fy + 24); g.lineTo(cx - 3, fy + 33); g.lineTo(cx + 12, fy + 14); g.stroke(); } }
    v.char(id, { x: 0, y: -wl * 0.3 - lift, h: tall, pose, mood, look, face, t: v.clock + p.slot * 0.37, squash: 1 + clamp(spring.v * 0.015, -0.1, 0.12) });
    g.drawImage(art, -hw / 2, -wl, hw, hh);
    if (s.phase.st === 'talk' && s.gossip!.who.includes(id) && t > 0.5) { const q = ease.outBack(clamp01((t - 0.5) / 0.25)), z = 46 * q * (1 + Math.sin(v.clock * 6 + p.slot) * 0.05); g.save(); g.translate(hw * 0.36, -wl * 0.3 - tall * 0.86); g.rotate(0.12); g.beginPath(); starPath(g, 0, 0, z, 11, 0.72); g.fillStyle = CRIMSON; g.fill(); g.lineWidth = 5; g.strokeStyle = CREAM; g.stroke(); g.fillStyle = CREAM; g.font = font(62, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(q, q); g.fillText('!', 0, 3); g.restore(); }
    // Oars rest on the rim, or pull.
    const pull = rowing ? Math.sin(v.clock * 11) : -0.35; for (const s2 of [-1, 1]) { const ox = s2 * hw * 0.26, ex = ox + s2 * (34 + pull * 16), ey = 38 * bk + pull * 14; g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = '#8a5230'; g.beginPath(); g.moveTo(ox - s2 * 12, -wl * 0.56); g.lineTo(ex, ey); g.stroke(); g.fillStyle = '#a8683f'; g.beginPath(); g.ellipse(ex + s2 * 4, ey + 6, 11, 20, -s2 * 0.5, 0, TAU); g.fill(); }
    g.strokeStyle = withAlpha('#ffffff', 0.6); g.lineWidth = 5; g.beginPath(); g.moveTo(-hw * 0.46, hh - wl - 4); g.quadraticCurveTo(0, hh - wl + 14 + Math.sin(v.clock * 3) * 3, hw * 0.46, hh - wl - 4); g.stroke(); g.restore();
    if (rowing) fx.burst({ x: at.x, y: y + 24, n: 0.25, kind: 'drop', color: ['#d7fff0', SEA[0]], size: 18, speed: 160, gravity: 500, life: 0.45, outline: null });
  }

  /** Things that happen once: boats bump, chests open, coins fly. */
  function beats(s: State, t: number) {
    const sh = s.show!;
    if (!landed && t >= SHOW.arrive) { landed = true; if (sh.hauls.some((h, i) => h.who.length > 1 && s.chests[i]!.kind !== 'share')) fx.shake(0.3, 0.3); }
    if (opened || t < SHOW.open) return; opened = true; news = strip(verdict(s));
    for (const p of sh.picks) {
      if (p.c < 0) continue; const at = boatAt(s, p.id, t), y = at.y + 104, h = sh.hauls[p.c]!, thief = s.chests[p.c]!.kind === 'steal' && h.who.length === 1 && p.id !== s.leader;
      if (p.gain > 0) { hop(p.id).kick(12); const a = thief ? boatAt(s, s.leader!, t) : { x: isleX(p.c), y: 500 }; fx.burst({ x: a.x, y: a.y - (thief ? 90 : 0), n: Math.min(16, 5 + p.gain * 0.7), kind: 'coin', color: [GOLD, '#ffe07a'], size: 32, speed: 480, life: 0.75, to: { x: at.x, y: at.y - 70 } }); fx.text(at.x, y, `+${p.gain}`, { color: '#1d8a56', size: p.gain > 14 ? 104 : 84, life: 1.7, rise: 24 }); } else if (p.gain < 0 || h.who[0] === p.id) fx.text(p.gain < 0 ? at.x : clamp(isleX(p.c), 170, W - 170), p.gain < 0 ? Math.min(926, y) : Math.min(926, y + (Math.ceil(h.who.length / (h.who.length <= 4 ? 2 : 3)) - 1) * 84), p.gain < 0 ? `−${-p.gain}` : 'Nope', { color: p.gain < 0 ? '#7a3fc0' : CRIMSON, size: 76, life: 1.5, rise: 24 });
    }
    sh.hauls.forEach((h, i) => { if (h.bird) fx.burst({ x: isleX(i), y: 700, n: 9, kind: 'star', color: [GOLD, CRIMSON, CREAM], size: 40, speed: 620, life: 0.7 }); });
  }

  /** One dry line about what just happened. */
  function verdict(s: State) {
    const sh = s.show!, got = sh.picks.slice().sort((a, b) => b.gain - a.gain)[0]!, birds = sh.hauls.reduce((a, h) => a + h.bird, 0), i = sh.hauls.findIndex((h, j) => s.chests[j]!.kind === 'steal' && h.who.length === 1 && h.who[0] !== s.leader), who = (id: Pid) => v.player(id).name;
    // Two who were told about each other, and what became of it.
    const pair = s.gossip?.clash && s.gossip.who.length === 2 ? s.gossip.who : null;
    if (pair) {
      const [a, b] = pair as [Pid, Pid], went = pair.filter((id) => sh.moved.includes(id)), pickOf = (id: Pid) => sh.picks.find((o) => o.id === id)!;
      if (went.length === 2 && pickOf(a).c === pickOf(b).c) return `${who(a)} and ${who(b)} both moved. To the same chest.`;
      if (went.length === 2) return `After you. No, after you. ${who(a)} and ${who(b)} both moved.`;
      if (!went.length) return `Neither ${who(a)} nor ${who(b)} blinked.${birds ? ' The parrot says thanks.' : ''}`;
      const stay = pair.find((id) => id !== went[0])!; if (pickOf(stay).gain > 0) return `${who(went[0]!)} blinked. ${who(stay)} takes ${pickOf(stay).gain}.`;
    }
    if (i >= 0 && s.leader) return `${who(sh.hauls[i]!.who[0]!)} robs ${who(s.leader)}.`;
    return got.gain > 0 ? `${who(got.id)} takes ${got.gain}.${birds ? ` The parrot takes ${birds}.` : ''}` : birds ? `The parrot takes ${birds}. Well done, all.` : 'Nobody takes anything. Hm.';
  }

  function bird(s: State, t: number, dt: number) {
    const f = s.phase.st === 'show' ? flight(s, t) : null, beat = Math.sin(v.clock * 17);
    if (end && end.t > 1.2 && end.rich.length < 2) { const k = ease.inOutQuad(clamp01((end.t - 1.2) / 0.9)), x = lerp(PERCH.x, W / 2 + 236, k), y = lerp(PERCH.y, 874, k) - Math.sin(k * Math.PI) * 130; parrot(g, x, y, lerp(0.82, 1.3, k), k < 1 ? 1 : -1, k < 1 ? beat : null, k >= 1 && end.t > 2.2 && Math.sin(v.clock * 12) > 0, k >= 1 ? Math.sin(v.clock * 4) * 3 : 0); return; }
    const said = s.phase.st === 'talk' ? ease.inOutQuad(clamp01(t / 0.45)) : s.phase.st === 'show' && talkOf === s.round.n ? 1 - ease.inOutQuad(clamp01(t / 0.6)) : 0;
    if (!f && said > 0) { const x = lerp(PERCH.x, W / 2 - tellW / 2 + 74, said), y = lerp(PERCH.y + 6, 584, said) - Math.sin(said * Math.PI) * 70, sits = said >= 1; parrot(g, x, y, lerp(0.82, 1.04, said), sits ? 1 : s.phase.st === 'talk' ? -1 : 1, sits ? null : beat, sits && t < 2 && Math.sin(v.clock * 15) > -0.2, sits ? Math.sin(v.clock * 6) * 4 : 0); return; }
    if (!f) { const watch = s.phase.st === 'pick' ? Math.sin(v.clock * 0.9) > 0 : true; parrot(g, PERCH.x, PERCH.y + 6, 0.82, watch ? 1 : -1, null, s.phase.st === 'show' && t > SHOW.arrive && t < SHOW.open && beat > 0, Math.sin(v.clock * 2.4) * 3); return; }
    f.taken.forEach((i, j) => { const box = boxes(`${s.chests[i]!.kind}|0`), lag = (j + 1) * 0.5, bx = f.x - f.face * (30 + j * 62), by = f.y + 40 + j * 26 + Math.sin(v.clock * 9 - lag) * 9; g.strokeStyle = PLUM; g.lineWidth = 4; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(bx, by); g.stroke(); g.save(); g.translate(bx, by); g.rotate(Math.sin(v.clock * 8 - j) * 0.2); g.drawImage(box, -57, -24, 114, 120); g.restore(); });
    parrot(g, f.x, f.y + 40, 1.12, f.face, beat, beat > 0.2); if (f.taken.length) fx.burst({ x: f.x, y: f.y + 60, n: 9 * dt, kind: 'feather', color: [CRIMSON, '#2f6fd0', GOLD], size: 28, speed: 60, gravity: 120, life: 1.1 });
  }
  /** Its savings, for everybody to be annoyed by. */
  function savings(s: State) {
    const text = String(s.parrot), w = text.length > 2 ? 256 : 214; g.save(); g.translate(PERCH.x + 89 + w / 2, 214); g.rotate(0.05); g.fillStyle = 'rgba(40,16,40,.4)'; g.fillRect(-w / 2 + 3, -34 + 7, w, 72); g.fillStyle = '#a8683f'; g.beginPath(); g.roundRect(-w / 2, -36, w, 72, 8); g.fill(); g.lineWidth = 3; g.strokeStyle = withAlpha('#ffffff', 0.4); g.stroke(); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = CREAM; g.font = font(34, 'Bagel Fat One'); g.fillText('Parrot', -w / 2 + 14, 2); g.textAlign = 'right'; g.fillStyle = '#ffe07a'; g.font = font(50, 'Bagel Fat One'); g.fillText(text, w / 2 - 14, 2); g.restore();
  }

  /** Who stands where on the heap: one in the middle, a few side by side, from five on in two rows. */
  function summit(ids: Pid[]): Rich[] {
    const many = ids.length; if (many < 2) return ids.map((id) => ({ id, x: W / 2 - 20, y: 762, h: 430 }));
    const list = ids.slice().sort((a, b) => berth.get(a)! - berth.get(b)!), back = many > 4 ? many >> 1 : 0, front = many - back, apart = [0, 0, 420, 350, 300][many] ?? (front > 3 ? 292 : 320), h = [0, 0, 380, 330, 276][many] ?? 218;
    return list.map((id, i) => { const up = back > 0 && i % 2 === 1, m = up ? back : front, c = back ? i >> 1 : i, side = back === front ? (up ? 0.25 : -0.25) : 0; return { id, x: W / 2 + (c - (m - 1) / 2 + side) * apart, y: up ? 578 : back ? 888 : 800, h }; }).sort((a, b) => a.y - b.y);
  }
  /** Everybody else makes room for the heap, left and right of it. */
  function stands(won: Pid[], edge: number) {
    const rest = v.players.map((p) => p.id).filter((id) => !won.includes(id)).sort((a, b) => berth.get(a)! - berth.get(b)!), half = Math.ceil(rest.length / 2), out = new Map<Pid, Place>();
    rest.forEach((id, i) => {
      const left = i < half, j = left ? i : rest.length - 1 - i;
      if (won.length > 1) { const far = j > 1 || (j > 0 && edge < 330), x = far ? 150 : j ? edge - (won.length === 3 ? 75 : 110) : n < 5 ? 172 : 142; out.set(id, { x: left ? x : W - x, y: far ? 682 : j ? 800 : Math.min(HOME, 916), k: far ? 0.76 : j ? 0.86 : 1 }); return; }
      const back = j > 1, x = back ? 285 + (j - 2) * 245 : (left ? half : rest.length - half) < 2 ? 250 : 150 + j * 270; out.set(id, { x: left ? x : W - x, y: back ? 800 : HOME, k: back ? 0.86 : 1 });
    });
    return out;
  }
  function finale(s: State) {
    if (!end) return; const t = end.t - 0.3, k = ease.outBack(clamp01(t / 0.7)), many = end.rich.length; if (t <= 0) return;
    const y = lerp(900, 0, k), gw = end.gold.width / 1.25;
    g.save(); g.translate(0, y); g.drawImage(end.gold, W / 2 - gw / 2, end.top, gw, end.gold.height / 1.25);
    end.rich.forEach((o, i) => { const bob = Math.abs(Math.sin(v.clock * 5.5 + i * 1.1)) * 14 * Math.min(1, o.h / 380); v.char(o.id, { x: o.x, y: o.y - bob, h: o.h, pose: 'cheer', mood: 'happy', t: v.clock + i * 0.37, squash: 1 + bob * 0.002 }); if (many > 3) v.tag(o.id, o.x, o.y + 46, { size: 30 }); });
    g.restore();
    const q = ease.outBack(clamp01((t - 0.7) / 0.35)); if (q > 0) { const w = end.art.width / 1.25, h = end.art.height / 1.25; g.save(); g.translate(W / 2, many > 1 ? 1012 : 962); g.rotate(many > 1 ? -0.008 : -0.02); g.scale(q, q); g.drawImage(end.art, -w / 2, -h / 2, w, h); g.restore(); }
    // With a crowd on the heap the parrot keeps its rock and shouts across.
    const says = s.parrot > end.coins ? `Cute. I have ${s.parrot}.` : 'I want a cut.', pop = ease.outBack(clamp01((end.t - 2.2) / 0.25));
    if (end.t > 2.2) { if (many > 1) speech(g, says, PERCH.x - 52, PERCH.y - 62, { size: 54, family: 'Bagel Fat One', maxW: 620, stroke: INK, lw: 6, pop, r: 26, lift: -34, dx: -290, bounds: { x: 20, y: 112, w: W - 40, h: 300 } }); else speech(g, says, W / 2 + 300, 690, { size: 60, family: 'Bagel Fat One', maxW: 660, stroke: INK, lw: 6, pop, lift: 26, dx: 170, bounds: { x: 20, y: 130, w: W - 40, h: 800 } }); }
    if (t < 2.8) fx.burst({ x: rand(Math.floor(v.clock * 60), 3) * W, y: 88, n: 0.5, kind: Math.floor(v.clock * 20) % 3 ? 'confetti' : 'coin', color: [GOLD, CRIMSON, CREAM, v.player(end.rich[0]!.id).color], size: 34, speed: 110, gravity: 280, life: 2.3 });
  }

  return {
    frame(s, dt) {
      const t = v.time - s.phase.at, st = s.phase.st; if (end) end.t += dt;
      if (st === 'pick' && newsOf !== s.round.n) { newsOf = s.round.n; talkOf = -1; news = strip(s.round.news); landed = opened = false; }
      if (st === 'talk' && talkOf !== s.round.n) { talkOf = s.round.n; news = strip(s.gossip!.text, CRIMSON, CREAM); tellW = news.width / 1.25; }
      if (st === 'show') beats(s, t);
      for (const p of v.players) hop(p.id).step(0, dt);
      g.drawImage(sky, 0, 0, W, SKY_H); if (end) sunburst(g, W / 2, 372, 1300, 16, withAlpha('#fff6d8', 0.35 * clamp01(end.t)), v.clock * 0.08);
      g.drawImage(rock, W / 2 - 440, 170, 880, SKY_H - 170); savings(s);
      const spots = v.players.filter((p) => !end || end.t < 0.5 || !end.rich.some((o) => o.id === p.id)).map((p) => ({ id: p.id, at: boatAt(s, p.id, t) })).sort((a, b) => a.at.y - b.at.y), f = st === 'show' ? flight(s, t) : null; let b = 0;
      if (!f && st !== 'talk' && !(st === 'show' && t < 0.6) && !(end && end.t > 1.2 && end.rich.length < 2)) bird(s, t, dt);
      seas.forEach((c, i) => {
        // Boats behind this sheet of water are drawn before it.
        while (b < spots.length && spots[b]!.at.y < TIDE[i]! + 20) { boat(s, spots[b]!.id, t, spots[b]!.at); b++; }
        g.drawImage(c, -80 + Math.sin(v.clock * (0.5 + i * 0.07) + i * 1.9) * (26 + i * 5), TIDE[i]! - 44 + Math.sin(v.clock * 0.9 + i) * 4, W + 160, depth(i));
        if (i === 0) for (let j = 0; j < m; j++) { const im = isles[j]!, iw = (im.width / 1.25) * ck, ih = (im.height / 1.25) * ck; g.drawImage(im, isleX(j) - iw / 2, 560 - 232 * ck, iw, ih); const c2 = s.chests[j]; if (c2 && st !== 'end') treasure(s, j, c2, t, !!f?.taken.includes(j) || (st === 'show' && !!s.show!.hauls[j]!.bird && !f && t > SHOW.parrot + 0.5)); }
      });
      while (b < spots.length) { boat(s, spots[b]!.id, t, spots[b]!.at); b++; }
      if (st === 'show' && t > SHOW.arrive - 0.05 && t < SHOW.open + 0.12) s.show!.hauls.forEach((h, i) => {
        if (h.who.length < 2 || s.chests[i]!.kind === 'share') return;
        const out = clamp01((t - SHOW.open) / 0.12), k = ease.outBack(clamp01((t - SHOW.arrive + 0.05) / 0.2)) * (1 + out * 0.4), c = dust[(Math.floor(v.clock * 11) + i) % 3]!, w = 250 + Math.min(4, h.who.length) * 24, rows = Math.ceil(h.who.length / (h.who.length <= 4 ? 2 : 3)); g.save(); g.globalAlpha = 1 - out; g.translate(clamp(isleX(i), 170, W - 170), 742 + rows * 30); g.rotate(Math.sin(Math.floor(v.clock * 11) * 2.1) * 0.14); g.scale(k, k); g.drawImage(c, -w * 0.57, -w * 0.46, w * 1.14, w * 0.94); g.restore();
        fx.burst({ x: isleX(i), y: 700, n: 0.3, kind: Math.floor(v.clock * 9) % 2 ? 'star' : 'smoke', color: [CRIMSON, GOLD], size: 34, speed: 420, life: 0.5 });
      });
      if (!end) for (const p of v.players) { const at = spots.find((o) => o.id === p.id)!.at; if (st !== 'show' || (at.y === HOME && at.x === berth.get(p.id))) v.tag(p.id, at.x, HOME + 112, { size: n > 6 ? 27 : 32 }); }
      if (news && (st === 'pick' || st === 'talk' || (st === 'show' && opened))) {
        const k = st === 'pick' ? ease.outBack(clamp01((t - 0.25) / 0.3)) : st === 'talk' ? ease.outBack(clamp01((t - 0.3) / 0.28)) : ease.outBack(clamp01((t - SHOW.open - 0.3) / 0.3)) * (1 - ease.inCubic(clamp01((t - SHOW.end + 0.3) / 0.25))), w = news.width / 1.25, h = news.height / 1.25;
        if (k > 0) { g.save(); g.translate(W / 2, st !== 'show' ? 612 : 1006); g.rotate(-0.008); g.scale(k, k); g.drawImage(news, -w / 2, -h / 2, w, h); g.restore(); }
      }
      const front = !!f || st === 'talk' || (st === 'show' && t < 0.6); if (front) bird(s, t, dt);
      finale(s); if (end && end.t > 1.2 && end.rich.length < 2) bird(s, t, dt);
    },
    event(name, d, s) {
      if (name === 'set') { setAt.set(d.id, v.clock); hop(d.id).kick(7); }
      if (name === 'finish') {
        const won: Pid[] = d.winners.length ? d.winners : [s.seats[0]!.id], rich = summit(won), many = rich.length, two = many > 4, coins = s.seats.find((o) => o.id === won[0])!.coins, names = rich.map((o) => v.player(o.id).name), wide = Math.max(...rich.map((o) => o.x)) - W / 2;
        const text = many < 2 ? `${names[0]}: ${coins} coins, shared with nobody` : `${many > 3 ? (many === n ? 'Everybody' : `${COUNT[many]} winners`) : `${names.slice(0, -1).join(', ')} & ${names[many - 1]}`}: ${coins} coins each, shared in peace`;
        end = { t: 0, rich, coins, art: strip(text, CREAM, INK, many > 1 ? 1700 : 1500), gold: many < 2 ? heap() : heap(wide, two ? 148 : 0), top: many < 2 ? 662 : two ? 502 : 712, berth: stands(won, W / 2 - wide - 250) };
      }
    },
  };
});
