import { charById } from '@/characters/roster';
import { paintBust, paintChar, type PaintOpts, type Pose } from '@/characters/paint';
import { bake, displayText, INK, keyed, layoutText, mix, panel, pattern, PHOSPHOR, pushPin, rand, shapePath, speech, Spring, sunburst, tape, textBox, type G } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import { KINDS, LIPS, makeCrowd, place, POSTER, type KindId, type Spot, type Suspect } from './crowd';
import { JAM_R, JAM_SEC, type Lens, type State } from './logic';
import { SETS } from './sets';

/** What the crowd wears, away from the eight player colours. */
const WEAR: Record<KindId, string> = { audience: '#fff6e0', street: '#e8c9a0', dark: '#ffe9b0', lineup: '#9fb0c0', tiny: '#f4ead0', pair: '#ffffff', rush: '#d8d2ff' };
const NOPE = ['Nope.', 'Not me.', 'I have an alibi.', 'Rude.', 'Wrong guy!', 'Do I know you?', 'Try glasses.', 'Lawyer, please.', 'So close. No.', 'I am a lamp.'];
const SEEN = 250, R = 56;
/** The cast from the lowest face to the highest, for the last picture. The crab's eyes sit high, and its claws need the room behind. */
const LOW = ['snackula', 'morel', 'toastmaster', 'nori', 'prickles', 'tina', 'betty', 'axl', 'zorp', 'finn', 'crabonara', 'honk'];

export default defineView2D<State>((v) => {
  const { g, fx } = v;
  fx.style({ font: 'Bagel Fat One', textOutline: INK, outline: INK });

  // Television snow: a few still frames, swapped slowly enough not to flicker.
  const snow = Array.from({ length: 4 }, (_, f) => bake(256, 256, (c) => { c.fillStyle = '#8f8ba6'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) { const q = rand(x * 3 + y * 71, f + 11); if (q > 0.45) { c.fillStyle = q > 0.8 ? '#d9d6e6' : q > 0.62 ? '#aeaac2' : '#6c6788'; c.fillRect(x, y, q > 0.9 ? 12 : 6, 4); } } }));
  const noise = () => snow[Math.floor(v.clock * 9) % 4]!;
  const dark = document.createElement('canvas'); dark.width = 960; dark.height = 540;
  const dg = dark.getContext('2d')!;
  const torch = bake(256, 256, (c) => { const q = c.createRadialGradient(128, 128, 60, 128, 128, 128); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.75, 'rgba(0,0,0,.92)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); });

  let shown = -1, prints = 0, backdrop: HTMLCanvasElement | null = null, print: HTMLCanvasElement | null = null, crowd: Suspect[] = [], spots: Spot[] = [], line: number[] = [], stamped = 0, frozen = 0, revealAt = -1, over: string[] | null = null, overAt = 0;
  /** Every "One more!" still in the air. */
  let halves: { x: number; y: number; at: number }[] = [];
  let nope: { i: number; at: number; text: string } | null = null;
  const lens = keyed(() => ({ hurt: 0, pop: new Spring(1, 3, 0.4), side: 1, up: -1, air: 0 }));

  function load(s: State) {
    const { round } = s;
    shown = round.no; revealAt = -1; nope = null;
    crowd = makeCrowd(round.kind, round.seed, round.wanted);
    spots = crowd.map(() => ({ x: 0, y: 0, face: 1 as const })); line = crowd.map((_, i) => i);
    backdrop = bake(1920, 1080, (c) => SETS[round.kind](c), 0.75);
    prints = 0; stamped = v.clock; lens.map.clear();
  }

  function moustache(g: G, c: string, x: number, y: number, h: number, face: 1 | -1) {
    const at = LIPS[c as keyof typeof LIPS]; if (!at) return;
    g.save(); g.translate(x + at[0] * h * face, y - at[1] * h); g.scale(h / 100, h / 100);
    g.fillStyle = '#2a1c1c'; g.strokeStyle = '#fffdf6'; g.lineWidth = 2.4; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -1.5); g.bezierCurveTo(4, -6, 10, -5, 12, 0); g.bezierCurveTo(13.5, 3, 17, 2, 17, -1.5); g.bezierCurveTo(19, 6, 11, 8.5, 6, 6); g.bezierCurveTo(3, 5, 1.5, 3.5, 0, 2.5);
    g.bezierCurveTo(-1.5, 3.5, -3, 5, -6, 6); g.bezierCurveTo(-11, 8.5, -19, 6, -17, -1.5); g.bezierCurveTo(-17, 2, -13.5, 3, -12, 0); g.bezierCurveTo(-10, -5, -4, -6, 0, -1.5); g.closePath();
    g.stroke(); g.fill(); g.restore();
  }

  /** Step a loop in few frames: a hundred characters then share a small set of drawings. */
  const steps = (t: number, ph: number, sec: number, n: number) => ((Math.floor((t / sec + ph) * n) % n) + 0.5) / n * sec;
  function suspect(s: State, i: number, t: number, at: Spot, o: Partial<PaintOpts> = {}) {
    const m = crowd[i]!, k = KINDS[s.round.kind];
    let pose: Pose = 'idle', tt = steps(t, m.ph, 2.2, 6), view: PaintOpts['view'] = 'front', y = at.y;
    if (k.motion === 'lanes') { pose = 'walk'; tt = steps(t, m.ph, 0.72, 6); view = 'side'; } else if (k.motion === 'rush') { pose = 'run'; tt = steps(t, m.ph, 0.48, 5); view = 'side'; } else if (s.round.kind === 'pair') { pose = 'dance'; tt = steps(t, m.ph, 0.96, 7); } else if (s.round.kind === 'audience') y -= Math.max(0, Math.sin(t * 2.4 - at.x * 0.006 + m.ph)) * 7;
    if (nope?.i === i) { pose = 'shrug'; view = 'front'; tt = 0.3; }
    paintChar(g, m.c, { x: at.x, y, h: m.h, style: k.style, color: WEAR[s.round.kind], face: at.face, view, pose, t: tt, ...o });
    if (s.round.kind === 'lineup' && i === 0) moustache(g, m.c, at.x, y, m.h, at.face);
  }

  /** The wanted poster, painted once per channel. */
  function printPoster(s: State) {
    const { round } = s, k = KINDS[round.kind], two = round.wanted.length > 1, w = two ? 820 : 560, h = 700;
    return bake(w + 60, h + 80, (c) => {
      c.translate(w / 2 + 25, h / 2 + 35);
      panel(c, -w / 2, -h / 2, w, h, { fill: '#fff4d6', r: 26, lw: 10, shadow: 16 });
      displayText(c, 'WANTED', 0, -h / 2 + 86, { size: 128, fill: '#e23b36', outline: null, maxW: w - 60 });
      c.beginPath(); c.roundRect(-w / 2 + 34, -h / 2 + 156, w - 68, 416, 18); c.fillStyle = '#ffd873'; c.fill();
      c.save(); c.clip(); sunburst(c, 0, 60, 560, 18, '#ffe49a', 0.1);
      round.wanted.forEach((id, i) => {
        const px = two ? (i ? 1 : -1) * 195 : 0, py = h / 2 - 152, size = 372, lineup = round.kind === 'lineup';
        paintChar(c, id, { x: px, y: py, h: size, style: k.style === 'neon' ? 'toon' : k.style, color: WEAR[round.kind], pose: 'idle', t: lineup ? 0 : 0.4, mood: lineup ? undefined : 'smug' });
        if (lineup) moustache(c, id, px, py, size, 1);
      });
      c.restore();
      c.beginPath(); c.roundRect(-w / 2 + 34, -h / 2 + 156, w - 68, 416, 18); c.lineWidth = 7; c.strokeStyle = INK; c.stroke();
      const name = round.kind === 'lineup' ? k.hint : two ? round.wanted.map((id) => charById(id).name.split(' ').at(-1)).join(' & ') : charById(round.wanted[0]!).name;
      textBox(c, name, -w / 2 + 30, h / 2 - 122, w - 60, 104, { size: 62, family: 'Bagel Fat One', color: INK, maxLines: 2, lineHeight: 0.95 });
      tape(c, 0, -h / 2 + 4, 170, 46, 0.04, '#19b8b0');
    });
  }

  /** It slams into the middle, then hangs in the corner as a reminder. */
  function poster(s: State) {
    const { round } = s, k = KINDS[round.kind], on = round.phase === 'poster', age = v.clock - stamped, w = round.wanted.length > 1 ? 820 : 560;
    const u = on ? 0 : ease.inOutCubic(clamp01((v.time - round.t0) / 0.45)), drop = ease.outBack(clamp01((age - 0.12) / 0.32));
    const small = POSTER.w / 560, sc = (1 + (small - 1) * u) * (on ? 0.4 + drop * 0.6 : 1);
    const x = 960 + (POSTER.x + (w * small) / 2 - 960) * u, y = 590 + (POSTER.y + POSTER.h / 2 - 590) * u - (1 - drop) * 500 * (on ? 1 : 0);
    if (on) { g.fillStyle = `rgba(23,18,43,${0.55 * clamp01(age * 4)})`; g.fillRect(0, 0, 1920, 1080); }
    g.save(); g.translate(x, y); g.rotate(-0.035 + (1 - drop) * 0.3 * (on ? 1 : 0)); g.scale(sc, sc); g.drawImage(print!, -w / 2 - 25, -385); g.restore();
    if (on) {
      // Which channel this is, bottom left; what is different about it, bottom right.
      const q = ease.outBack(clamp01((age - 0.35) / 0.35)), title = k.show, tw = layoutText(title, 900, 80, { size: 50 }).w + 176;
      g.save(); g.translate(-(1 - q) * 900, 0);
      panel(g, 60, 936, tw, 92, { fill: PHOSPHOR, r: 24, lw: 7, shadow: 9 }); panel(g, 60, 936, 130, 92, { fill: '#ff5f4a', r: 24, lw: 7 });
      displayText(g, String(round.no * 13 + 7), 125, 984, { size: 58, outline: null, fill: PHOSPHOR }); textBox(g, title, 212, 936, tw - 170, 92, { size: 50, align: 'left', color: INK, maxLines: 1 });
      g.restore();
      if (k.hint && round.kind !== 'lineup') { const hw = layoutText(k.hint, 620, 90, { size: 60, family: 'Bagel Fat One' }).w + 80; g.save(); g.translate(1860 - hw / 2 + (1 - q) * 900, 980); g.rotate(0.03); panel(g, -hw / 2, -50, hw, 100, { fill: '#ffe066', r: 26, lw: 7, shadow: 9 }); textBox(g, k.hint, -hw / 2, -50, hw, 100, { size: 60, family: 'Bagel Fat One', color: INK, maxLines: 1 }); g.restore(); }
      const told = s.lenses.filter((l) => l.tip);
      if (told.length) {
        const text = `${told.map((l) => v.player(l.id).name).join(' and ')} got a tip`, hw = layoutText(text, 1200, 80, { size: 46 }).w + 128, z = ease.outBack(clamp01((age - 0.55) / 0.35));
        g.save(); g.translate(60 - (1 - z) * 1300, 826); panel(g, 0, 0, hw, 80, { fill: '#ffe066', r: 22, lw: 7, shadow: 8 }); bulb(56, 38, 1); textBox(g, text, 96, 0, hw - 116, 80, { size: 46, align: 'left', color: INK, maxLines: 1 }); g.restore();
      }
    } else if (u >= 1) pushPin(g, POSTER.x + (w * small) / 2, POSTER.y - 6, 13, '#e23b36');
  }

  /** Somebody knows something. */
  function bulb(x: number, y: number, k: number) {
    g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.arc(0, -6, 19, 2.3, 0.84 + TAU); g.lineTo(9, 18); g.lineTo(-9, 18); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-7, 26); g.lineTo(7, 26); g.stroke(); g.restore();
  }

  /**
   * A player's lens. While searching it is only a ring with the player's mark on it: the crowd is the picture, and a portrait would be
   * one more face in it. Whoever has found somebody goes on air, with their face in a little set.
   */
  function drawLens(l: Lens, dt: number, named: boolean) {
    const p = v.player(l.id), a = lens(l.id), stun = l.st === 'stun', done = l.st === 'found';
    a.hurt -= dt; const pop = a.pop.step(1, dt);
    a.side = damp(a.side, l.x > 1770 ? -1 : 1, 9, dt); a.up = damp(a.up, l.y < 270 ? 1 : -1, 9, dt); a.air = damp(a.air, done ? 1 : 0, 11, dt);
    const x = l.x + (stun ? Math.sin(v.clock * 26) * 5 * clamp01(a.hurt) : 0), { y } = l, r = R * pop, bx = x + a.side * r * 0.72, by = y + a.up * r * 0.72;
    if (done) {
      // Only a dashed circle is left of the lens, so that nobody hides the wanted one from the rest.
      g.setLineDash([15, 13]); g.lineDashOffset = -v.clock * 30; g.beginPath(); g.arc(x, y, 46, 0, TAU); g.lineWidth = 11; g.strokeStyle = INK; g.stroke(); g.lineWidth = 6; g.strokeStyle = l.rdy ? '#ffffff' : p.color; g.stroke(); g.setLineDash([]);
      const q = 47, k = 0.72 * a.air * pop;
      g.save(); g.translate(x + a.side * 62, y + a.up * 54); g.scale(k, k);
      // Aerials, screen, face
      g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4, -q); g.lineTo(-24, -q - 24); g.moveTo(4, -q); g.lineTo(24, -q - 24); g.stroke();
      g.beginPath(); g.roundRect(-q - 7, -q - 7, q * 2 + 14, q * 2 + 14, 26); g.fillStyle = INK; g.fill();
      g.beginPath(); g.roundRect(-q, -q, q * 2, q * 2, 21); g.fillStyle = p.color; g.fill();
      g.save(); g.beginPath(); g.roundRect(-q + 7, -q + 7, q * 2 - 14, q * 2 - 14, 15); g.fillStyle = '#fbf7ff'; g.fill(); g.clip();
      paintBust(g, p.char, { x: 0, y: 3, size: q * 2 - 12, color: p.color, mood: 'happy', t: v.clock + p.slot });
      g.restore();
      mark(p, a.side * (q - 2), -a.up * (q - 2), 22); g.restore();
      return;
    }
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = 17; g.strokeStyle = INK; g.stroke(); g.lineWidth = 9; g.strokeStyle = stun ? pattern(g, noise(), { scale: 1.2 }) : p.color; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r - 7, -2.6, -1.5); g.stroke();
    g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 4; i++) { const q = (i * TAU) / 4; g.moveTo(x + Math.cos(q) * (r - 9), y + Math.sin(q) * (r - 9)); g.lineTo(x + Math.cos(q) * (r - 19), y + Math.sin(q) * (r - 19)); }
    g.strokeStyle = INK; g.lineWidth = 10; g.stroke(); g.strokeStyle = stun ? '#c9c5da' : p.color; g.lineWidth = 4; g.stroke();
    mark(p, bx, by, 25 * pop);
    if (l.tip) { const tx = x - a.side * r * 0.72; g.beginPath(); g.arc(tx, by, 25, 0, TAU); g.fillStyle = '#ffe066'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); bulb(tx, by - 5, 0.68); }
    if (named) v.tag(l.id, x, y + (a.up > 0 ? r + 64 : -r - 26), { size: 30 });
  }
  /** The player's shape on a dark disc with a rim in their colour. */
  function mark(p: { color: string; shape: Parameters<typeof shapePath>[1] }, x: number, y: number, r: number) {
    g.save(); g.translate(x, y); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.fillStyle = p.color; g.beginPath(); shapePath(g, p.shape, r * 0.66); g.fill(); g.restore();
  }

  function cloud(x: number, y: number, r: number, color: string, seed: number) {
    const path = () => { g.beginPath(); for (let i = 0; i <= 30; i++) { const q = (i / 30) * TAU, rr = r * (0.93 + 0.09 * Math.sin(i * 2.4 + seed)); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * rr, y + Math.sin(q) * rr * 0.82); } g.closePath(); };
    path(); g.lineJoin = 'round'; g.lineWidth = 20; g.strokeStyle = INK; g.stroke(); g.lineWidth = 9; g.strokeStyle = color; g.stroke();
    g.fillStyle = pattern(g, noise(), { scale: 1.5, x: seed * 31, y: seed * 17 }); g.fill();
  }

  /** The wanted one steps forward, and whoever had it lines up in order. */
  function reveal(s: State) {
    const age = v.clock - revealAt, u = clamp01(age / 0.35), last = s.round.no === s.round.of - 1;
    g.fillStyle = `rgba(23,18,43,${0.66 * u})`; g.fillRect(0, 0, 1920, 1080);
    const done = s.lenses.filter((l) => l.place >= 0).sort((a, b) => a.place - b.place);
    s.round.wanted.forEach((c, i) => {
      const from = spots[i]!, k = ease.outBack(u), two = s.round.wanted.length > 1, tx = 960 + (two ? (i ? 230 : -230) : 0), ty = 770, x = from.x + (tx - from.x) * k, y = from.y + (ty - from.y) * k, h = crowd[i]!.h + (440 - crowd[i]!.h) * k;
      if (i === 0) { g.save(); g.globalAlpha = 0.9 * u; g.beginPath(); g.arc(960, 560, 380 * k, 0, TAU); g.fillStyle = done.length ? '#ffd24a' : '#9a95b5'; g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); g.clip(); sunburst(g, 960, 560, 400, 20, done.length ? '#ffe287' : '#aca8c4', v.clock * 0.3); g.restore(); }
      const lineup = s.round.kind === 'lineup';
      paintChar(g, c, { x, y, h, style: s.round.kind === 'rush' ? 'toon' : KINDS[s.round.kind].style, color: WEAR[s.round.kind], pose: lineup ? 'idle' : done.length ? 'shrug' : 'dance', t: lineup ? 0 : v.clock, mood: lineup ? undefined : done.length ? 'shock' : 'smug' });
      if (lineup) moustache(g, c, x, y, h, 1);
    });
    if (!done.length) { displayText(g, 'Got away!', 960, 880, { size: 130, fill: '#ffffff', scale: ease.outBack(clamp01((age - 0.2) / 0.3)) }); return; }
    done.forEach((l, i) => {
      const p = v.player(l.id), q = ease.outBack(clamp01((age - 0.25 - i * 0.08) / 0.3)), x = 960 + (i - (done.length - 1) / 2) * Math.min(230, 1700 / done.length), y = 940;
      if (q <= 0) return;
      g.save(); g.translate(x, y + (1 - q) * 280);
      panel(g, -84, -84, 168, 168, { fill: p.color, r: 34, lw: 9, shadow: 9 });
      g.save(); g.beginPath(); g.roundRect(-70, -70, 140, 140, 24); g.fillStyle = '#fbf7ff'; g.fill(); g.clip(); paintBust(g, p.char, { x: 0, y: 4, size: 140, color: p.color, mood: i ? 'happy' : 'love', t: v.clock + i }); g.restore();
      displayText(g, `+${([5, 3, 2, 1][l.place] ?? 1) * (last ? 2 : 1)}`, 52, -86, { size: i ? 70 : 92, fill: i ? '#ffffff' : '#ffe066', rot: 0.08 });
      g.restore();
    });
  }

  /** The most wanted face of the evening. */
  function finale() {
    const age = v.clock - overAt, win = v.player(over![0]!), u = ease.outBack(clamp01(age / 0.5));
    g.fillStyle = mix(win.color, INK, 0.38); g.fillRect(0, 0, 1920, 1080);
    g.globalAlpha = 0.18; sunburst(g, 960, 600, 1300, 24, '#ffffff', v.clock * 0.1); g.globalAlpha = 1;
    const others = v.players.filter((p) => !over!.includes(p.id));
    // The poster grows with the people on it, never wider than the picture. The others share what is left beside it.
    const many = over!.length, w = Math.min(1500, 640 + (many - 1) * 180);
    // Two on a side stand next to each other. In a crowd every second one is a head higher behind the others: tall people and claws.
    const crowded = others.length > 4, step = Math.min(crowded ? 128 : 190, (845 - w / 2 - 125) / Math.max(1, Math.ceil(others.length / 2) - 1)), slots = others.map((_, i) => i).sort((a, b) => ((a >> 1) % 2) - ((b >> 1) % 2) || a - b);
    if (crowded) others.sort((a, b) => LOW.indexOf(a.char) - LOW.indexOf(b.char));
    // The last place of seven is at the very edge: too narrow for claws.
    if (others.length === 7 && others[6]!.char === 'crabonara') others.splice(5, 0, others.pop()!);
    others.map((p, j) => ({ p, i: crowded ? slots[j]! : j })).sort((a, b) => (crowded ? ((b.i >> 1) % 2) - ((a.i >> 1) % 2) : 0)).forEach(({ p, i }) => {
      const side = i % 2 ? 1 : -1, k = i >> 1, x = 960 + side * (w / 2 + 125 + k * step), q = ease.outBack(clamp01((age - 0.5 - i * 0.09) / 0.4));
      v.char(p.id, { x, y: 1180 - 140 * q - (k % 2) * (crowded ? 125 : 30), h: 270, face: side > 0 ? -1 : 1, pose: k % 2 ? 'sad' : 'cheer', t: v.clock + i * 0.4, mood: k % 2 ? 'sad' : 'happy' });
    });
    g.save(); g.translate(960, 600 - (1 - u) * 900); g.rotate(-0.03 + Math.sin(v.clock * 1.6) * 0.012);
    // From five on they stand in two rows, low faces in front.
    const back = many > 4 ? many >> 1 : 0, front = many - back, cell = (w - 84) / front, h = back ? 290 : Math.min(460, cell * 1.06);
    const row = back ? over!.slice().sort((a, b) => LOW.indexOf(v.player(a).char) - LOW.indexOf(v.player(b).char)) : over!;
    panel(g, -w / 2, -440, w, 890, { fill: '#fff4d6', r: 34, lw: 13, shadow: 20 });
    displayText(g, 'MOST WANTED', 0, -346, { size: 128, fill: '#e23b36', outline: null, maxW: w - 70 });
    g.beginPath(); g.roundRect(-w / 2 + 42, -270, w - 84, 560, 22); g.fillStyle = '#ffd873'; g.fill();
    g.save(); g.clip(); sunburst(g, 0, 60, back ? 900 : 700, 20, '#ffe49a', -v.clock * 0.2);
    for (let i = many; i--;) { // the back row first
      const up = i >= front, m = up ? back : front, c = up ? i - front : i, shift = back === front ? (up ? 0.25 : -0.25) : 0, { id, char } = v.player(row[i]!);
      v.char(id, { x: (c - (m - 1) / 2 + shift) * cell, y: up ? 46 : 276, h: char === 'toastmaster' ? h * 0.9 : h, pose: 'cheer', t: v.clock + i * 0.3, mood: 'happy' });
    }
    g.restore();
    g.beginPath(); g.roundRect(-w / 2 + 42, -270, w - 84, 560, 22); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    textBox(g, many > 2 && !others.length ? 'Everybody!' : over!.map((id) => v.player(id).name).join(' & '), -w / 2 + 40, 306, w - 80, 120, { size: 100, family: 'Bagel Fat One', color: INK, maxLines: many > 3 ? 2 : 1 });
    pushPin(g, 0, -432, 24, '#19b8b0'); g.restore();
  }

  /**
   * Two people on the same one at nearly the same moment: the later text goes on top of the earlier one, which is on its way up, or below it where there is no room.
   * It tells everybody the same, so two in one place are enough: a tower of them would cover the crowd that is being searched.
   */
  function oneMore(x: number, y: number) {
    const LIFE = 0.95, RISE = 70, LINE = 66, TOP = 180; x = clamp(x, 200, 1720); y = Math.max(y, TOP);
    halves = halves.filter((h) => v.clock - h.at < LIFE);
    const near = halves.filter((h) => Math.abs(h.x - x) < 300 && Math.abs(h.y - y) < 200), h = near[0]; if (near.length > 1) return;
    if (h) { const up = h.y - RISE * ease.outCubic((v.clock - h.at) / LIFE); if (y > up - LINE && y < h.y + LINE) y = up - LINE < TOP - 20 ? h.y + LINE : up - LINE; }
    halves.push({ x, y, at: v.clock }); fx.text(x, y, 'One more!', { color: '#ffe066', size: 64, life: LIFE, rise: RISE });
  }

  return {
    frame(s, dt) {
      if (over) { finale(); return; }
      const { round } = s;
      if (round.no !== shown) load(s);
      // Printed a few times over: right after a channel change the painter may still be busy and hand out a stand-in.
      if (prints < 4 && v.clock - stamped >= prints * 0.12) { print = printPoster(s); prints++; }
      const t = round.phase === 'reveal' ? frozen : round.phase === 'seek' ? Math.max(0, v.time - round.t0) : 0;
      if (round.phase === 'seek') frozen = t;
      g.drawImage(backdrop!, 0, 0, 1920, 1080);
      for (let i = 0; i < crowd.length; i++) place(round.kind, crowd[i]!, t, spots[i]!);
      // Nearly sorted from the last frame, so inserting is quickest.
      for (let i = 1; i < line.length; i++) { const q = line[i]!, y = spots[q]!.y; let j = i - 1; while (j >= 0 && spots[line[j]!]!.y > y) { line[j + 1] = line[j]!; j--; } line[j + 1] = q; }
      if (nope && v.clock - nope.at > 1.3) nope = null;
      for (const i of line) suspect(s, i, t + (round.phase === 'seek' ? 0 : v.clock * 0.6), spots[i]!);

      if (round.kind === 'dark' && round.phase === 'seek') {
        const u = clamp01(t / 0.5), size = (SEEN + 60) * (v.players.length < 6 ? 1.2 : 1);
        dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, 960, 540); dg.fillStyle = `rgba(9,8,30,${0.955 * u})`; dg.fillRect(0, 0, 960, 540); dg.globalCompositeOperation = 'destination-out';
        for (const l of s.lenses) { const r = size * (l.st === 'stun' ? 0.55 : 1) * (1 + 0.02 * Math.sin(v.clock * 3 + l.x)); dg.drawImage(torch, l.x / 2 - r / 2, l.y / 2 - r / 2, r, r); }
        g.drawImage(dark, 0, 0, 1920, 1080);
      }
      if (nope) { const q = spots[nope.i]!, m = crowd[nope.i]!; speech(g, nope.text, q.x + 10, q.y - m.h * 0.95, { size: 40, pop: ease.outBack(clamp01((v.clock - nope.at) / 0.22)) }); }
      for (const j of s.jams) { const left = j.end - v.time; cloud(j.x, j.y, JAM_R * ease.outBack(clamp01(left < 0.25 ? left / 0.25 : (JAM_SEC - left) / 0.22)), v.players[j.s]!.color, j.id); }
      if (round.phase === 'reveal') reveal(s); else poster(s);
      // Names only until everybody has found their own ring.
      if (round.phase === 'seek') { const named = !round.no && t < 2; for (const l of s.lenses) if (l.st === 'found') drawLens(l, dt, false); for (const l of s.lenses) if (l.st !== 'found') drawLens(l, dt, named); }
      // Changing channels: a moment of snow, wiped upwards.
      const flip = v.clock - stamped;
      if (flip < 0.3 && round.no) { const h = 1080 * (1 - ease.inOutQuad(clamp01(flip / 0.3))); g.fillStyle = pattern(g, noise(), { scale: 3 }); g.fillRect(0, 0, 1920, h); g.fillStyle = INK; g.fillRect(0, h - 10, 1920, 10); }
    },

    event(name, d, s) {
      const l = d?.id ? s.lenses.find((o) => o.id === d.id) : undefined;
      if (name === 'found' && l) {
        const p = v.player(d.id); lens(d.id).pop.kick(9);
        fx.ring(l.x, l.y, { color: p.color, to: 210, width: 16 }); fx.burst({ x: l.x, y: l.y, n: 22, kind: 'star', color: [p.color, '#ffffff', '#ffe066'], speed: 620, size: 26 });
        // The first in capitals, the rest fan out above it so that they do not pile up.
        if (d.place) fx.text(clamp(l.x + (d.place % 2 ? 1 : -1) * (70 + d.place * 22), 90, 1830), clamp(l.y - 120, 170, 950), `+${d.v}`, { color: '#ffffff', size: 62 });
        else fx.text(clamp(l.x, 410, 1510), clamp(l.y - 150, 190, 930), `FIRST! +${d.v}`, { color: '#ffe066', size: 110 });
        if (!d.place) fx.shake(0.3);
      } else if (name === 'half' && l) { lens(d.id).pop.kick(6); oneMore(l.x, l.y - 120); fx.burst({ x: l.x, y: l.y, n: 10, kind: 'star', color: '#ffe066', speed: 420, size: 20 }); }
      else if (name === 'wrong' && l) { lens(d.id).hurt = 0.6; lens(d.id).pop.kick(-7); nope = { i: d.i, at: v.clock, text: NOPE[d.say % NOPE.length]! }; fx.burst({ x: l.x, y: l.y, n: 9, kind: 'bolt', color: ['#d9d6e6', '#8f8ba6'], speed: 380, size: 24 }); }
      else if (name === 'miss') lens(d.id).pop.kick(-3);
      else if (name === 'reveal') { revealAt = v.clock; frozen = d.t; }
      else if (name === 'finish') { over = d.winners; overAt = v.clock; fx.clear(); for (const x of [300, 1620]) fx.burst({ x, y: 900, n: 60, kind: 'confetti', dir: -Math.PI / 2, spread: 0.6, speed: 1300, gravity: 1100, size: 26, life: 2.6 }); }
    },
  };
}, { fonts: ['Gochi Hand'] });
