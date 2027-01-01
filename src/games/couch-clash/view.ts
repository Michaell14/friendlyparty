import { bake, displayText, keyed, onSteps, rand, shade, speedLines, starPath } from '@/engine/draw2d';
import { defineView2D, H, W } from '@/engine/view';
import { handOf, paintBust, paintChar, warmChar, type Mood, type PaintOpts, type Pose } from '@/characters/paint';
import { blink, clamp, clamp01, damp, ease, lerp, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { burst, caption, coverArt, cushionArt, holeArt, hubArt, INK, nameArt, napkin, pageArt, PAPER, propArt, RED, sofaArt, SUN, swoosh, TEAL } from './art';
import { FAN } from './room';
import type { Fighter, Loot, State, Thing } from './logic';

const WORDS = { small: ['BIFF!', 'BOP!', 'TOK!', 'DOINK!'], big: ['WHAP!', 'THWACK!', 'KRONK!', 'FWUMP!'], bat: ['FWOOMP!', 'PILLOWED!'], pizza: ['SPLAT!', 'EXTRA CHEESE!'], dunk: ['DUNK!', 'BONK!'] };
const BYES = ['SO LONG!', 'BYE!', 'SEE YA!', 'WHEEE!', 'TATA!', 'NEXT PAGE!'];

interface Look { /** Last seen place and speed. */ x: number; y: number; vx: number; vy: number; n: number; t: number; st: string; spin: number; squash: number; kick: number; mood: Mood | null; moodT: number; tp: number }
interface Word { text: string; x: number; y: number; t: number; size: number; rot: number; color: string; art: HTMLCanvasElement; big: boolean; life?: number }
interface Exit { x: number; y: number; dir: number; t: number; color: string; text: string; tx: number; ty: number }

export default defineView2D<State>((v) => {
  const g = v.g, fx = v.fx, many = v.players.length > 5;
  fx.style({ outline: INK, font: 'Bangers', textOutline: INK, textDepth: 3, amount: many ? 0.7 : 1 });

  let day: HTMLCanvasElement | null = null, night: HTMLCanvasElement | null = null, sofa: HTMLCanvasElement | null = null, dusk = 0, tall = 160;
  const hub = hubArt(), chute = napkin(), props: Record<Thing, HTMLCanvasElement> = { bat: propArt.bat(), remote: propArt.remote(), pizza: propArt.pizza() };
  const cushions = keyed((id) => cushionArt(v.player(String(id)).color)), arcs = keyed((id) => swoosh(v.player(String(id)).color));
  const pows = [burst(SUN, '#ffffff', 120, 11, 1), burst('#ffffff', SUN, 120, 10, 2), burst(RED, SUN, 170, 14, 3), burst(TEAL, '#ffffff', 150, 13, 4)];
  const boxes = [caption('MEANWHILE, ON THE SOFA...'), caption('LATER, AND STILL NO APOLOGY...'), caption('SETTLE THIS. THEN BED.')];
  /** The big turns are told in captions at the foot of the page, never across the fight. */
  const turns = [null, [caption('THE LAST PAGE', 84), caption('EVERYBODY FLIES FURTHER. POINTS COUNT DOUBLE.', 40, PAPER)], [caption('TIED AT THE TOP', 84), caption('KNOCK A LEADER OFF THE PAGE TO SETTLE IT.', 40, PAPER)]] as const;
  const looks = new Map<Pid, Look>(v.players.map((p) => [p.id, { x: 0, y: 0, vx: 0, vy: 0, n: 0, t: 9, st: '', spin: 0, squash: 0, kick: 0, mood: null, moodT: 0, tp: -1 }]));
  const words: Word[] = [], exits: Exit[] = [];
  let count = 0, bigAt = -9, pausedAt = -9, focus: { x: number; y: number; t: number } | null = null, end: { t: number; id: Pid } | null = null, cover: HTMLCanvasElement | null = null, plate: ReturnType<typeof nameArt> | null = null, page = 0, pageAt = -9;
  const feel = (id: Pid, m: Mood, sec: number) => { const l = looks.get(id)!; l.mood = m; l.moodT = v.clock + sec; };

  function say(list: readonly string[], x: number, y: number, size: number, big: boolean, color = '#ffffff') {
    count++; if (words.length > 5) words.shift();
    words.push({ text: list[Math.floor(rand(count, 7) * list.length)]!, x: clamp(x, 170, W - 170), y: clamp(y, 210, H - 130), t: 0, size, rot: (rand(count, 3) - 0.5) * 0.4, color, art: pows[big ? 2 + (count % 2) : count % 2]!, big });
  }

  /** Whoever leaves the page leaves a hole in it. Torn into the finished drawing itself, so it costs nothing afterwards; the night page starts whole. */
  const holes: { x: number; y: number; page: number }[] = [];
  function tear(id: Pid, side: string, dx: number, dy: number) {
    const night2 = page > 0, sheet = night2 ? night : day; if (!sheet || !sofa) return;
    // Six are a running joke, ten are wallpaper.
    if (holes.filter((q) => q.page === +night2).length >= 6) return;
    const p = v.player(id), size = Math.ceil(tall * 1.9), c = sheet.getContext('2d')!, tip = (rand(count, 5) - 0.5) * 0.4, along = side === 't' || side === 'b';
    const x0 = along ? clamp(dx, 260, W - 260) : side === 'l' ? tall * 0.62 : W - tall * 0.62, y0 = side === 't' ? 100 + tall * 0.6 : side === 'b' ? H - tall * 0.6 : clamp(dy, 100 + tall * 0.6, H - tall * 0.65);
    // Next to the hole that is already there, not on top of it. No room means no hole, so that every shape can be recognised.
    let x = x0, y = y0, best = -1;
    for (let i = 0; i < 17; i++) {
      const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * tall * 0.45, px = along ? clamp(x0 + o, 260, W - 260) : x0, py = along ? y0 : clamp(y0 + o, 100 + tall * 0.6, H - tall * 0.65); let near = tall;
      for (const q of holes) if (q.page === +night2) near = Math.min(near, Math.hypot(q.x - px, q.y - py)); if (near > best + 1) { best = near; x = px; y = py; }
    }
    if (best < tall * 0.86) return; holes.push({ x, y, page: +night2 });
    const figure = bake(size, size, (q) => { q.translate(size / 2, size / 2); q.rotate((side === 'l' ? -0.25 : side === 'r' ? 0.25 : 0) + tip); paintChar(q, p.char, { x: 0, y: tall * 0.5, h: tall, pose: 'cheer', t: 0.1, face: side === 'l' ? 1 : -1, style: 'comic', color: p.color }); });
    const art = holeArt(figure, p.color, count);
    c.save(); c.globalCompositeOperation = 'multiply'; c.drawImage(art.shade, x - size / 2, y - size / 2); c.restore();
    c.drawImage(art.rim, x - size / 2, y - size / 2); c.drawImage(sofa, 0, 0);
  }

  function fan(a: number, front: boolean) {
    for (let i = 0; i < 4; i++) {
      const c = Math.cos(a + (i * Math.PI) / 2), s = Math.sin(a + (i * Math.PI) / 2); if (s > 0 !== front) continue;
      const k = FAN.tilt / FAN.reach, ex = c, ey = s * k, px = -s * 74, py = c * 24, near = 92, far = FAN.reach + FAN.wide, y = FAN.y + 6;
      const pt = (q: number, w: number): [number, number] => [FAN.x + ex * q + px * w, y + ey * q + py * w];
      const [ax, ay] = pt(near, -0.45), [bx, by] = pt(far, -1), [cx, cy] = pt(far, 1), [dx, dy] = pt(near, 0.45);
      g.beginPath(); g.moveTo(ax, ay + 13); g.lineTo(bx, by + 13); g.lineTo(cx, cy + 13); g.lineTo(dx, dy + 13); g.closePath(); g.fillStyle = INK; g.fill();
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.quadraticCurveTo(FAN.x + ex * (far + 26), y + ey * (far + 26), cx, cy); g.lineTo(dx, dy); g.closePath(); g.fillStyle = front ? '#ffb347' : '#e8963a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
      const [m1x, m1y] = pt(far - 90, -0.95), [m2x, m2y] = pt(far - 90, 0.95); g.beginPath(); g.moveTo(m1x, m1y); g.lineTo(m2x, m2y); g.lineWidth = 5; g.stroke();
    }
    if (!front) { g.fillStyle = INK; g.fillRect(FAN.x - 8, 16, 16, FAN.y - 100); g.drawImage(hub, FAN.x - 100, FAN.y - 96); }
  }

  function thing(l: Loot) {
    const img = props[l.k], k = 0.66, bob = l.st === 1 ? Math.sin(v.clock * 4 + l.id) * 5 - 6 : 0;
    g.save(); g.translate(l.x, l.y - (l.st === 2 ? 0 : 38) + bob);
    if (l.st === 0) { g.rotate(Math.sin(v.clock * 3 + l.id) * 0.16); g.drawImage(chute, -60, -112, 120, 80); } else if (l.st === 2) { g.rotate(v.clock * 14 * l.f); } else g.rotate(Math.sin(v.clock * 2 + l.id) * 0.1);
    if (l.st === 1) { g.globalAlpha = 0.9; g.fillStyle = SUN; g.beginPath(); starPath(g, 0, 0, 60, 12, 0.8, v.clock * 0.5); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.globalAlpha = 1; }
    g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k); g.restore();
  }

  /** Follow each fighter from picture to picture: speed, time since the last change, tumbling. */
  function track(m: Fighter, dt: number): Look {
    const l = looks.get(m.id)!, jump = l.tp !== m.tp; l.tp = m.tp;
    if (dt > 0.0001 && !jump) { l.vx = damp(l.vx, (m.x - l.x) / dt, 25, dt); l.vy = damp(l.vy, (m.y - l.y) / dt, 25, dt); } else if (jump) { l.vx = l.vy = l.spin = 0; }
    l.x = m.x; l.y = m.y; l.t += m.fz ? 0 : dt; if (l.n !== m.n || l.st !== m.st) { if (l.n !== m.n || !['jab', 'up', 'dunk', 'smash', 'swing', 'hurt'].includes(m.st)) l.t = 0; if (l.st === 'air' && (m.st === 'idle' || m.st === 'run')) l.kick = 1; l.n = m.n; l.st = m.st; }
    l.kick = damp(l.kick, 0, 11, dt);
    if (m.st === 'hurt' && Math.hypot(l.vx, l.vy) > 700) l.spin += dt * 13 * (l.vx < 0 ? -1 : 1); else l.spin = damp(l.spin % TAU, 0, 14, dt);
    return l;
  }

  function poseOf(m: Fighter, l: Look): PaintOpts {
    const o: PaintOpts = { x: m.x, y: m.y, h: tall, face: m.f, t: v.clock + m.id.charCodeAt(1), pose: 'idle' }, t = l.t;
    const set = (pose: Pose, time: number, more: Partial<PaintOpts> = {}) => Object.assign(o, { pose, t: time }, more);
    if (m.st === 'run') set('run', v.clock * 1.25 + m.id.charCodeAt(1) * 0.3, { view: 'side', lean: 0.1 * m.f });
    else if (m.st === 'air') set(l.vy < 80 ? 'jump' : 'fall', v.clock, { lean: clamp(l.vx / 4200, -0.2, 0.2), squash: 1 + clamp(-l.vy / 9000, -0.05, 0.1) });
    else if (m.st === 'jab') set('punch', 0.16 + t * 1.2, { lean: 0.16 * m.f * (1 - t * 3), mood: 'angry' });
    else if (m.st === 'up') set('cheer', 0.1, { squash: 1.14 - t * 0.4, lean: -0.08 * m.f, mood: 'angry', spin: ease.outCubic(clamp01(t / 0.3)) * 0.5 * m.f });
    else if (m.st === 'dunk') set('jump', 0.2, { squash: 1.12, lean: 0.1 * m.f, mood: 'smug' });
    else if (m.st === 'charge') { const k = Math.min(1, t / 0.85); set('throw', 0.12, { x: m.x + (v.calm ? 0 : Math.sin(v.clock * 60) * 3 * k), lean: -0.2 * m.f * k, squash: 1 - 0.08 * k, mood: 'focus' }); } else if (m.st === 'smash') set('punch', 0.18 + t * 0.8, { lean: 0.34 * m.f * (1 - clamp01(t * 2)), squash: 0.96, mood: 'angry' });
    else if (m.st === 'swing') set('throw', 0.1 + t * 1.3, { lean: lerp(-0.2, 0.3, clamp01(t / 0.16)) * m.f * (1 - clamp01((t - 0.2) * 4)), mood: 'happy' });
    else if (m.st === 'throw') set('throw', 0.2 + t, { mood: 'happy' });
    else if (m.st === 'zap') set('point', 0.4, { mood: 'smug' });
    else if (m.st === 'hurt') set('hit', 0.15, { spin: l.spin, mood: m.dmg > 100 ? 'dead' : 'shock' });
    else if (m.st === 'ride') set('sit', v.clock, { y: m.y - 6, mood: 'normal' });
    if (l.mood && l.moodT > v.clock && m.st !== 'hurt') o.mood = l.mood;
    if (l.kick > 0.05) o.squash = (o.squash ?? 1) * (1 - l.kick * 0.13);
    return o;
  }

  const heat = (d: number) => (d < 40 ? '#ffffff' : d < 80 ? '#ffe066' : d < 120 ? '#ff9b3c' : '#ff5a4a');
  function fighter(m: Fighter, dt: number) {
    if (m.st === 'out') return;
    const l = track(m, dt), p = v.player(m.id), o = poseOf(m, l), speed = Math.hypot(l.vx, l.vy);
    // Somebody in a hurry leaves lines behind.
    if (m.st === 'hurt' && speed > 750) {
      const a = Math.atan2(l.vy, l.vx), len = clamp(speed * 0.13, 90, 330), cy = m.y - tall * 0.48; g.save(); g.translate(m.x, cy); g.rotate(a);
      for (let i = -2; i <= 2; i++) { const w = 14 - Math.abs(i) * 3, y = i * tall * 0.15, q = len * (1 - Math.abs(i) * 0.16) * (0.85 + rand(onSteps(v.clock, 16), i + 9) * 0.3); g.beginPath(); g.moveTo(-20, y - w); g.lineTo(-q, y); g.lineTo(-20, y + w); g.closePath(); g.fillStyle = i % 2 ? PAPER : p.color; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
      g.restore();
    }
    if (m.st === 'ride') g.drawImage(cushions(m.id), m.x - 95, m.y - 22, 190, 76);
    else if (m.st !== 'air' && m.st !== 'hurt') { g.globalAlpha = 0.35; g.fillStyle = INK; g.beginPath(); g.ellipse(m.x, m.y + 2, tall * 0.3, 7, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
    if (m.st === 'charge') { const k = Math.min(1, l.t / 0.85); g.save(); g.translate(m.x, m.y - tall * 0.5); g.fillStyle = k >= 1 ? RED : SUN; g.beginPath(); starPath(g, 0, 0, tall * (0.45 + 0.4 * k), 14, 0.74, onSteps(v.clock, 8) * 0.4); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.restore(); }
    if (m.inv && m.st !== 'ride' && !blink(v.clock)) o.alpha = 0.5;
    // A pillow rests on the shoulder, behind the head, until it is swung.
    if (m.item && m.st !== 'swing') held(m, p.char, o, l);
    v.char(m.id, o);
    if (m.st === 'swing') held(m, p.char, o, l);
    arc(m, l);
    if (m.fz) { g.save(); g.translate(m.x, m.y - tall * 0.52); g.globalAlpha = 0.92; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fillStyle = PAPER; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = INK; g.fillRect(-14, -16, 10, 32); g.fillRect(4, -16, 10, 32); g.restore(); }
    label(m, l);
  }
  function held(m: Fighter, char: string, o: PaintOpts, l: Look) {
    const k = (m.item || 'bat') as Thing, img = props[k], q = handOf(char, { ...o, style: 'comic', color: v.player(m.id).color }, 'lead', 1), s = k === 'bat' ? 0.95 : 0.55; g.save(); g.translate(q.x, q.y); g.scale(m.f, 1);
    if (k === 'bat') { g.rotate(m.st === 'swing' ? lerp(-2.1, 0.9, ease.outCubic(clamp01((l.t - 0.04) / 0.18))) : -2 + Math.sin(v.clock * 5) * 0.06); g.drawImage(img, -12 * s, -54 * s, img.width * s, img.height * s); } else g.drawImage(img, (-img.width * s) / 2 + 8, -img.height * s * 0.8, img.width * s, img.height * s);
    g.restore();
  }
  /** Crescent in front of a swing. */
  function arc(m: Fighter, l: Look) {
    const st = m.st, t = l.t; if (!['jab', 'up', 'dunk', 'smash', 'swing'].includes(st)) return;
    const from = st === 'swing' ? 0.07 : 0.02, k = clamp01((t - from) / 0.1), a = 1 - clamp01((t - from - 0.12) / 0.12); if (t < from || a <= 0) return;
    const big = st === 'smash' ? 1.35 : st === 'swing' ? 1.5 : 0.88, turn = st === 'up' ? -1.35 : st === 'dunk' ? 1.45 : 0.05; g.save(); g.translate(m.x + (st === 'up' || st === 'dunk' ? 0 : m.f * tall * 0.16), m.y - tall * (st === 'dunk' ? 0.3 : 0.55)); g.scale(m.f, 1); g.rotate(turn + lerp(-0.7, 0.1, k)); g.globalAlpha = a; const s = (tall / 210) * big * lerp(0.6, 1, k); g.scale(s, s); g.drawImage(arcs(m.id), -20, -120); g.restore();
  }
  /** Shape, colour and how much they have taken. */
  function label(m: Fighter, l: Look) {
    const seen = m.y - tall * 0.6 > 88 && m.x > 0 && m.x < W, text = `${m.dmg}%`, s = m.dmg < 80 ? 30 : m.dmg < 140 ? 35 : 40, pop = m.st === 'hurt' ? 1 + 0.5 * Math.max(0, 1 - l.t * 5) : 1;
    if (!seen) {
      // Off the picture: a small porthole at the edge shows who is out there.
      const x = clamp(m.x, 80, W - 80), y = clamp(m.y - tall * 0.5, 176, H - 80), a = Math.atan2(m.y - tall * 0.5 - y, m.x - x); g.save(); g.translate(x, y); g.beginPath(); g.moveTo(Math.cos(a - 0.5) * 48, Math.sin(a - 0.5) * 48); g.lineTo(Math.cos(a) * 78, Math.sin(a) * 78); g.lineTo(Math.cos(a + 0.5) * 48, Math.sin(a + 0.5) * 48); g.closePath(); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fillStyle = v.player(m.id).color; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.restore();
      paintBust(g, v.player(m.id).char, { x, y, size: 84, style: 'comic', color: v.player(m.id).color, mood: 'shock' }); return;
    }
    const y = Math.max(m.y - tall - 12, 128); g.font = `400 ${s}px "Bangers"`; const w = g.measureText(text).width, full = v.time < 3.5 || m.st === 'ride';
    if (full) { v.tag(m.id, m.x, y - (m.st !== 'ride' && v.players.length > 5 && v.players.findIndex((p) => p.id === m.id) % 2 ? 40 : 0), { size: 26 }); return; }
    v.tag(m.id, m.x - w / 2 - 4, y, { compact: true, fixed: true });
    g.save(); g.translate(m.x + 14, y - 15); g.scale(pop, pop); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 9; g.strokeText(text, 0, 0); g.fillStyle = heat(m.dmg); g.fillText(text, 0, 0); g.restore();
  }

  /** In a tie-break an arrow hangs over everybody it is about. */
  function target(m: Fighter) {
    // Above the damage, or from below for somebody at the very top.
    const low = m.y - tall - 84 < 176, x = clamp(m.x, 80, W - 80), y = (low ? Math.max(m.y, 120) + 92 : m.y - tall - 84) + Math.sin(v.clock * 7) * 8;
    g.save(); g.translate(x, y); if (low) g.scale(1, -1); g.beginPath(); g.moveTo(-20, -52); g.lineTo(20, -52); g.lineTo(20, -20); g.lineTo(44, -20); g.lineTo(0, 22); g.lineTo(-44, -20); g.lineTo(-20, -20); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 14; g.stroke(); g.fillStyle = RED; g.fill(); g.strokeStyle = PAPER; g.lineWidth = 3; g.stroke(); g.restore();
  }

  function lettering(dt: number) {
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i]!, life = w.life ?? (w.big ? 0.75 : 0.42); if ((w.t += dt) > life) { words.splice(i, 1); continue; }
      const k = ease.outBack(clamp01(w.t / 0.12)), a = 1 - clamp01((w.t - life + 0.12) / 0.12), s = (w.size / 100) * k; g.save(); g.globalAlpha = a; g.translate(w.x, w.y); g.rotate(w.rot); g.save(); g.scale(s * (w.big ? 1.25 : 1.15), s * (w.big ? 0.85 : 1)); if (!w.life) g.drawImage(w.art, -w.art.width / 2, -w.art.height / 2); g.restore();
      displayText(g, w.text, 0, 0, { size: 90, family: 'Bangers', weight: 400, fill: w.color, outline: INK, outlineW: 9, depth: 6, scale: s * (w.big ? 1.05 : 0.8) }); g.restore();
    }
  }
  /** Drawn behind the fighters, so nobody still in the fight is hidden by somebody else's goodbye. */
  function goodbyes(dt: number) {
    for (let i = exits.length - 1; i >= 0; i--) {
      const e = exits[i]!; if ((e.t += dt) > 1) { exits.splice(i, 1); continue; }
      const k = ease.outCubic(clamp01(e.t / 0.14)) * (1 - ease.inCubic(clamp01((e.t - 0.62) / 0.34))), a = 1 - clamp01((e.t - 0.8) / 0.2), n = 9; g.save(); g.translate(e.x, e.y); g.rotate(e.dir);
      // A cone of ink spikes back into the picture, where they went through the edge.
      for (const [c, q] of [[INK, 1.07], [e.color, 1], [SUN, 0.7], ['#ffffff', 0.42]] as const) { g.beginPath(); g.moveTo(-60, -150 * k * q); for (let j = 0; j <= n; j++) { const f = (j / n - 0.5) * 1.5, r = (j % 2 ? 215 : 390 + rand(j, e.x) * 120) * k * q; g.lineTo(Math.cos(f) * r - 50, Math.sin(f) * r); } g.lineTo(-60, 150 * k * q); g.closePath(); g.fillStyle = c; g.fill(); }
      g.restore();
      g.globalAlpha = a; displayText(g, e.text, e.tx, e.ty, { size: 118, family: 'Bangers', weight: 400, fill: '#ffffff', fill2: shade(e.color, 0.55), outline: INK, outlineW: 12, depth: 9, rot: Math.sin(e.x) * 0.16, scale: ease.outBack(clamp01(e.t / 0.18)) }); g.globalAlpha = 1;
    }
  }

  function finale(s: State, dt: number) {
    if (!end) return; end.t += dt;
    const t = end.t - 1.25;
    if (t < 0.12) { const k = clamp01((end.t - 0.1) / 0.16); if (k > 0) displayText(g, 'THE END', W / 2, 500, { size: 250, family: 'Bangers', weight: 400, fill: PAPER, fill2: '#ffe3a0', outline: INK, outlineW: 16, depth: 16, depthColor: RED, rot: -0.04, scale: ease.outBack(k) }); }
    if (t < 0) return;
    const p = v.player(end.id), k = ease.outBack(clamp01(t / 0.38)); cover ??= coverArt(p.color); plate ??= nameArt(p.name);
    g.save(); g.translate(W / 2, H / 2); g.rotate((1 - k) * 0.22); g.scale(lerp(1.35, 1, k), lerp(1.35, 1, k)); g.globalAlpha = clamp01(t / 0.12); g.translate(-W / 2, -H / 2); g.drawImage(cover, 0, 0);
    const rest = s.men.filter((m) => m.id !== end!.id), beat = Math.abs(Math.sin(v.clock * 5)); rest.forEach((m, i) => {
      const left = i % 2 === 0, row = Math.floor(i / 2), q = ease.outBack(clamp01((t - 0.45 - i * 0.06) / 0.3)), x = left ? 610 - row * 150 : 1310 + row * 150; if (q <= 0) return;
      v.char(m.id, { x, y: H + 30 + (1 - q) * 260 - (row % 2) * 24, h: 215, pose: i % 3 === 0 ? 'dizzy' : i % 3 === 1 ? 'sad' : 'shrug', t: v.clock + i, face: left ? 1 : -1 });
    });
    v.char(p.id, { x: 960, y: H + 24 - beat * 20, h: 720, pose: 'cheer', mood: 'happy', t: v.clock, squash: 1 + beat * 0.025 });
    const n = clamp01((t - 0.75) / 0.16); if (n > 0) { g.globalAlpha = Math.min(1, n * 2); g.translate(330, 712); g.rotate(-0.05); g.scale(lerp(1.7, 1, n), lerp(1.7, 1, n)); g.drawImage(plate, -280, -118); }
    if (t >= 0.91 && t - dt < 0.91) { fx.shake(0.4, 0.25); v.sfx('stamp'); }
    g.restore();
    if (t < 2.2) fx.burst({ x: rand(Math.floor(v.clock * 60), 4) * W, y: 80, n: 0.4, kind: 'star', color: [SUN, '#ffffff', p.color], size: 40, speed: 120, gravity: 420, life: 1.8 });
  }

  return {
    frame(s, dt) {
      // The big drawing of the winner is made first, from the last blow on, so it is sharp by the time the cover drops.
      if (end) { const p = v.player(end.id); handOf(p.char, { x: 0, y: 0, h: 720, style: 'comic', color: p.color, pose: 'cheer', mood: 'happy', t: v.clock }, 'lead', g.getTransform().a); }
      if (!day) { tall = s.room.tall; for (const p of v.players) warmChar(p.char, { h: tall * g.getTransform().a, style: 'comic', color: p.color }, ['idle', 'run', 'jump', 'fall', 'punch', 'hit']); day = pageArt(false, s.room); night = pageArt(true, s.room); sofa = sofaArt(s.room); }
      // Only those who saw the page turn hear about it: a screen that comes on later starts on the page that is open.
      if (page !== s.page.n) { const late = v.clock < 0.5; page = s.page.n; pageAt = late ? -9 : v.clock; if (late) dusk = 1; }
      dusk = damp(dusk, s.page.n ? 1 : 0, 2.2, dt);
      if (dusk < 0.995) g.drawImage(day, 0, 0); if (dusk > 0.005) { g.globalAlpha = dusk; g.drawImage(night!, 0, 0); g.globalAlpha = 1; }
      const note = boxes[s.page.n]!, slide = ease.outBack(clamp01((v.clock - pageAt - 0.2) / 0.4)); g.save(); g.translate(28 - (1 - slide) * 700, H - 20 - note.height); g.rotate(-0.012); g.drawImage(note, 0, 0); g.restore();
      if (focus) { focus.t += dt; const a = 1 - clamp01((focus.t - 0.22) / 0.14); if (a <= 0) focus = null; else { g.globalAlpha = a * 0.55; speedLines(g, focus.x, focus.y, 300, { n: 52, color: dusk > 0.5 ? PAPER : INK, seed: onSteps(v.clock, 8), width: 0.011 }); g.globalAlpha = 1; } }
      fan(s.fan.ang, false); fan(s.fan.ang, true);
      for (const l of s.loot) if (l.st !== 2) thing(l);
      fx.draw('back');
      goodbyes(dt);
      // Whoever is being hit is drawn last, on top.
      for (const pass of [0, 1]) for (const m of s.men) if ((m.st === 'hurt' || m.st === 'smash' ? 1 : 0) === pass) fighter(m, dt);
      for (const l of s.loot) if (l.st === 2) thing(l);
      if (s.page.top && !end) for (const m of s.men) if (m.st !== 'out' && s.page.top.includes(m.id)) target(m);
      const paused = v.clock - pausedAt; if (paused < 1.15) { const a = Math.min(1, paused * 8, (1.15 - paused) * 6); g.globalAlpha = 0.3 * a; g.fillStyle = '#4d6bff'; g.fillRect(0, 0, W, H); g.globalAlpha = a; displayText(g, 'PAUSE', 250, 900, { size: 96, family: 'Bangers', weight: 400, fill: PAPER, outline: INK, outlineW: 10 }); g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = 8; for (const x of [410, 446]) { g.beginPath(); g.rect(x, 862, 24, 74); g.fill(); g.stroke(); } g.globalAlpha = 1; }
      const turn = turns[s.page.n], told = v.clock - pageAt;
      if (turn && told < 2.3 && !end) {
        const [big, small] = turn, drop = (1 - ease.outBack(clamp01(told / 0.3)) + ease.inCubic(clamp01((told - 2.1) / 0.2))) * 260;
        g.save(); g.translate(W / 2, drop); g.rotate(-0.012); g.drawImage(small, -small.width / 2 + 60, H - 24 - small.height); g.drawImage(big, -big.width / 2 - 60, H - 92 - big.height); g.restore();
      }
      lettering(dt); finale(s, dt);
    },
    event(name, d, s) {
      const dust = (x: number, y: number, n: number) => fx.burst({ x, y, n, kind: 'smoke', color: '#ffffff', size: 34, speed: 190, life: 0.35, flat: 0.35, layer: 'back' });
      if (name === 'jump') dust(d.x, d.y, 4);
      if (name === 'jump2') fx.ring(d.x, d.y, { color: '#ffffff', to: 74, width: 10, life: 0.25, flat: 0.35 });
      if (name === 'land' || name === 'thump' || name === 'bounce') dust(d.x, d.y, name === 'land' ? 3 : 8);
      if (name === 'hit') {
        const hard = d.v > 1500, k = d.k as string; feel(d.by, hard ? 'smug' : 'angry', 0.8);
        fx.burst({ x: d.x, y: d.y, n: hard ? 12 : 5, kind: k === 'swing' ? 'feather' : 'star', color: k === 'swing' ? '#ffffff' : [SUN, '#ffffff'], size: hard ? 40 : 28, speed: hard ? 720 : 420, gravity: k === 'swing' ? 300 : 900, life: k === 'swing' ? 1 : 0.45 });
        const list = k === 'swing' ? WORDS.bat : k === 'pizza' ? WORDS.pizza : k === 'dunk' ? WORDS.dunk : hard || k === 'smash' ? WORDS.big : WORDS.small;
        if (hard) { const busy = exits.some((e) => e.t < 0.5) || v.clock - bigAt < 0.9; say(list, d.x, d.y - 40, busy ? 78 : 112, !busy, k === 'pizza' ? SUN : '#ffffff'); if (!busy) { bigAt = v.clock; fx.shake(0.4, 0.28); fx.hitstop(0.05); focus = { x: d.x, y: d.y, t: 0 }; } } else if (d.v > 1150 || (k !== 'jab' && d.v > 950)) say(list, d.x, d.y - 40, 62, false); else { words.push({ text: '', x: d.x, y: d.y, t: 0.1, size: 32, rot: d.v, color: '#fff', art: pows[1]!, big: false }); if (words.length > 6) words.shift(); }
      }
      if (name === 'splat') fx.burst({ x: d.x, y: d.y, n: 12, kind: 'dot', color: ['#ffd35c', RED, '#d98a3a'], size: 24, speed: 480, gravity: 1200, life: 0.6 });
      if (name === 'take') { feel(d.p, 'happy', 1); fx.text(d.x, Math.max(200, d.y - 50), d.k === 'pizza' ? '-35%' : d.k === 'bat' ? 'PILLOW!' : 'REMOTE!', { color: SUN, size: 46 }); fx.burst({ x: d.x, y: d.y + 60, n: 8, kind: 'star', color: SUN, size: 26, speed: 320, life: 0.4 }); }
      if (name === 'pause') { pausedAt = v.clock; feel(d.p, 'smug', 1.4); }
      if (name === 'ko') {
        const dir = d.side === 'l' ? 0 : d.side === 'r' ? Math.PI : d.side === 't' ? Math.PI / 2 : -Math.PI / 2, color = v.player(d.p).color; count++;
        const x = d.side === 'l' ? 0 : d.side === 'r' ? W : clamp(d.x, 200, W - 200), y = d.side === 't' ? 90 : d.side === 'b' ? H : clamp(d.y, 220, H - 160), tx = clamp(x + Math.cos(dir) * 300, 260, W - 260);
        let ty = clamp(y + Math.sin(dir) * 230, 230, H - 120);
        // Lettering keeps clear of the previous lettering, and the points keep clear of both.
        const taken = (px: number, py: number) => exits.some((e) => e.t < 0.9 && Math.abs(e.tx - px) < 420 && Math.abs(e.ty - py) < 120);
        for (const q of [140, -140, 280]) if (taken(tx, ty)) ty = clamp(ty + q, 230, H - 120);
        exits.push({ x, y, tx, ty, dir, t: 0, color, text: d.by ? BYES[count % BYES.length]! : 'OOPS!' }); if (exits.length > 3) exits.shift();
        tear(d.p, d.side, d.x, d.y);
        fx.shake(0.5, 0.35); fx.burst({ x: clamp(d.x, 20, W - 20), y: clamp(d.y, 100, H - 20), n: 18, kind: 'star', color: [color, SUN, '#ffffff'], size: 40, speed: 900, dir, spread: 0.8, gravity: 500, life: 0.8 });
        const by = d.by && s.men.find((m) => m.id === d.by); if (by) { feel(d.by, 'happy', 1.6); let py = Math.max(200, by.y - tall - 50); while (taken(by.x, py)) py += 60; fx.text(by.x, py, `+${d.n}`, { color: SUN, size: 70 }); }
      }
      if (name === 'run') {
        for (let i = words.length - 1; i >= 0; i--) if (words[i]!.life) words.splice(i, 1);
        words.push({ text: d.n === 2 ? 'DOUBLE K.O.!' : d.n === 3 ? 'TRIPLE K.O.!' : `${d.n} IN A ROW!`, x: W / 2, y: 205, t: 0, size: d.n > 2 ? 165 : 135, rot: -0.05, color: v.player(d.p).color, art: pows[2]!, big: true, life: d.n > 2 ? 1.4 : 1 }); fx.shake(d.n > 2 ? 0.7 : 0.45, 0.4);
      }
      if (name === 'off') dust(d.x, d.y, 5);
      if (name === 'finish') end = { t: 0, id: d.winners[0] };
    },
  };
}, { fonts: ['Bangers'] });
