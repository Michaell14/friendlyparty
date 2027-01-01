import { displayText, font, glow, keyed, panel, rand, speech, Spring, sunburst, textBox } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { handOf, warmChar, type Mood, type Pose } from '@/characters/paint';
import { clamp, clamp01, ease, lerp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { AMBER, backdrop, BOARD_H, chick, CREAM, EDGE, GOLD, LINE, menuBoard, plate, RED, sign, slice, SLOT, toaster } from './diner';
import { CLOCK, POWER_CUT, SERVE, type Row, type State } from './logic';

const BOARD_W = 960, BOARD_Y = 92, SHADES = [2, 4, 6, 8];
/** On this scale bread is golden after six seconds: only for the order that shows a picture. */
const shadeAt = (sec: number) => sec / 6;
/**
 * The picture runs behind the thumb: the way to the server, the buffer, the way back. Without this head start
 * the clock would read a fifth of a second too little, and whoever trusts it would burn.
 */
const LEAD = 0.18;
const HINT = { plain: 'Let go after exactly', shade: '', dings: 'Ignore the bells', slow: 'Clocks run at half speed', dark: 'The fuse looks tired' } as const;
const SHOUT = ['DING!', 'READY!', 'TOAST!', 'RING!'];

export default defineView2D<State>((v) => {
  const { g, fx } = v, n = v.players.length, few = n <= 5, cw = Math.min(450, 1880 / n), k = few ? 1.05 : 0.75, feet = few ? 866 : 834, cookH = few ? 352 : 340, plateY = few ? 972 : 956, sliceH = few ? 184 : 164;
  const colX = (i: number) => 960 + (i - (n - 1) / 2) * cw;
  const back = backdrop(), board = menuBoard(BOARD_W), machines = v.players.map((p) => toaster(p.color)), plates = v.players.map((p) => plate(few ? 138 : 104, p.color));
  fx.style({ outline: LINE, textOutline: LINE, textDepth: 7 });
  for (const p of v.players) warmChar(p.char, { h: cookH, style: 'toon', color: p.color }, ['think', 'idle', 'cheer', 'sad']);

  const anim = keyed(() => ({ lever: new Spring(0, 5, 0.45), jolt: new Spring(0, 5.5, 0.25), popAt: -9, dingAt: -9, landed: false, was: 'in' as Row['st'] }));
  let round = -1, falseAt = -9, falseN = 0, dark = 0, wantDark = false, crowned = false, finishAt = -1, won: Pid[] = [], launched = false, bellAt = -9, alone = 0, lit = 0;

  /** How brown a served slice is. */
  const brown = (s: State, r: Row) => (r.st === 'cold' ? 0 : r.burnt ? 1.42 + Math.min(0.4, r.off * 0.4) : r.dark ? 1.19 : s.twist === 'shade' ? shadeAt(r.hold) : r.gold ? 1 : clamp(0.86 + r.off * 0.42, 0.12, 0.9));

  function order(s: State) {
    const t = v.time - s.at, drop = s.phase === 'order' && s.round ? ease.outBack(clamp01(t / 0.4)) : 1, x = 960 - BOARD_W / 2, y = BOARD_Y - (1 - drop) * 330, mid = y + BOARD_H / 2;
    g.strokeStyle = LINE; g.lineWidth = 9; for (const q of [-330, 330]) { g.beginPath(); g.moveTo(960 + q, 0); g.lineTo(960 + q, y + 10); g.stroke(); }
    g.drawImage(board, x - 20, y - 14, BOARD_W + 40, BOARD_H + 40);
    if (s.twist === 'shade') {
      SHADES.forEach((sec, i) => { const px = x + 92 + i * 128; g.save(); g.translate(px, y + 128); slice(g, 92, shadeAt(sec)); g.restore(); textBox(g, `${sec} s`, px - 60, y + 132, 120, 52, { size: 42, color: CREAM }); });
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + 556, y + 44, 5, BOARD_H - 88);
      sign(g, 'LIKE', x + 648, mid - 26, 56, GOLD, 170); sign(g, 'THIS', x + 648, mid + 32, 56, GOLD, 170);
      g.save(); g.translate(x + 830, y + 180); g.rotate(Math.sin(v.clock * 2) * 0.03); slice(g, 150, shadeAt(s.goal)); g.restore();
      return;
    }
    const pulse = s.phase === 'order' ? 1 + Math.sin(clamp01(t / 0.5) * Math.PI) * 0.12 : 1;
    textBox(g, HINT[s.twist], x + 44, y + 34, 390, BOARD_H - 68, { size: 54, color: CREAM, align: 'left', maxLines: 2 });
    displayText(g, s.goal.toFixed(1), x + 640, mid + 2, { size: 176, fill: s.twist === 'slow' ? '#7fe0ff' : GOLD, outline: null, depth: 0, scale: pulse }); textBox(g, 'sec', x + 792, mid - 14, 130, 80, { size: 60, color: CREAM });
  }

  /** The house has a bell of its own, and no manners. */
  function falseBell() {
    const since = v.clock - falseAt; if (since > 1.1) return;
    const out = ease.outBack(clamp01(since / 0.2)) * (1 - ease.inCubic(clamp01((since - 0.8) / 0.3))), side = falseN % 2 ? 1 : -1, x = 960 + side * (BOARD_W / 2 + 2), y = BOARD_Y + BOARD_H / 2;
    g.save(); g.beginPath(); g.rect(side > 0 ? x : 0, 0, side > 0 ? 1920 - x : x, 1080); g.clip(); chick(g, x - side * 60, y, side, out * 160, v.clock); g.restore();
    displayText(g, SHOUT[falseN]!, x + side * 290, y + 4, { size: 104, maxW: 280, scale: out, rot: side * -0.08, fill: GOLD, outline: LINE, depth: 8 });
  }

  function display(s: State, r: Row, x: number, y: number) {
    const gone = v.time - r.t0 + LEAD; let text = '0.0', color = '#7a4a2a';
    if (s.phase === 'serve') { const i = s.order.indexOf(r.id); if (r.st === 'cold') text = '--'; else if (v.time - s.at > SERVE.first + i * SERVE.gap(n)) { text = r.hold.toFixed(2); color = r.burnt || r.dark ? '#ff6a4d' : r.gold ? '#ffe45c' : AMBER; } else text = '···'; } else if (r.st === 'down') { if (gone < CLOCK) { text = Math.max(0, gone * (s.twist === 'slow' ? 0.5 : 1)).toFixed(1); color = s.twist === 'slow' ? '#7fe0ff' : AMBER; } else if (v.clock - bellAt < 0.75) { text = Math.max(1, s.goal + (rand(Math.round(bellAt * 10), Math.round(x)) - 0.5) * 3.4).toFixed(1); color = '#ff7f5c'; } else { text = '?'; color = '#d98a45'; } } else if (r.st === 'out') { text = 'OUT'; color = '#8fe08a'; } else if (r.st === 'cold') text = '--';
    g.font = font((text.length > 3 ? 74 : 84) * k, 'Share Tech Mono'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x - 3 * k, y - 107 * k);
  }

  function station(s: State, r: Row, i: number, dt: number) {
    const a = anim(r.id), x = colX(i), down = r.st === 'down' && s.phase === 'toast';
    if (a.was !== r.st) { if (r.st === 'down') a.jolt.kick(9); a.was = r.st; }
    a.lever.step(down ? 1 : 0, dt); a.jolt.step(0, dt);
    const hum = down && !v.calm ? Math.sin(v.clock * 47 + i) * 1.3 : 0, y = feet + a.jolt.x * 5;
    g.save(); g.translate(x + hum, y); g.scale(k, k * (1 - a.jolt.x * 0.03));
    g.drawImage(machines[i]!, -170, -250, 340, 270);
    if (r.st === 'in' || r.st === 'cold' || down) { // Bread in the slot, cut off by its front edge.
      const sink = a.lever.x; g.save(); g.beginPath(); g.rect(-120, -460, 240, 460 - SLOT); g.clip(); g.translate(0, -SLOT + 58 + sink * 96); slice(g, 172, 0); g.restore();
      if (sink > 0.3) { glow(g, 0, -SLOT - 4, 130, '#ff7a2a', 0.75 * sink * (0.85 + Math.sin(v.clock * 6 + i) * 0.1)); }
    }
    const ly = lerp(-150, -72, a.lever.x); g.beginPath(); g.roundRect(118, ly - 15, 46, 30, 13); g.fillStyle = LINE; g.fill(); g.beginPath(); g.roundRect(124, ly - 9, 34, 18, 8); g.fillStyle = down ? '#ff8a3c' : '#f3f7f9'; g.fill();
    g.restore();
    // The same steam from the first second to the last, so it gives nothing away.
    if (down && dark < 0.3) fx.burst({ x, y: feet - SLOT * k - 14, n: dt * 5, kind: 'smoke', color: ['#fff7e6', '#ffe6c4'], speed: 46, size: 40 * k, life: 1.1, gravity: -190, area: 46 * k, outline: null, alpha: 0.5 });
    display(s, r, x + hum, y);
  }

  function cook(s: State, r: Row, i: number, dt: number) {
    const a = anim(r.id), t = v.time - s.at, down = r.st === 'down' && s.phase === 'toast', x = colX(i); let pose: Pose = 'idle', mood: Mood | undefined, squash = 1, look = { x: 0, y: 0.4 };
    if (s.phase === 'serve') {
      const q = t - SERVE.first - s.order.indexOf(r.id) * SERVE.gap(n), top = s.best === r.id && t > SERVE.best(n);
      if (q < 0) { mood = 'shock'; look = { x: 0, y: -1 }; } else if (r.st === 'cold') { pose = 'shrug'; mood = 'sleepy'; } else if (r.burnt) { pose = q < 0.6 ? 'hit' : 'sad'; mood = q < 0.6 ? 'shock' : 'sad'; } else if (top || r.gold) { pose = 'cheer'; mood = 'happy'; } else if (r.dark) { pose = 'shrug'; mood = 'shock'; } else if (r.off > -0.7) mood = 'happy'; else { pose = 'shrug'; mood = 'normal'; }
      squash = q > 0 ? 1 + Math.exp(-q * 7) * Math.sin(q * 26) * 0.1 : 1;
    } else if (down) {
      // Counting is hard work: eyes shut, a glance next door, a cold sweat. All of it random, none of it a hint.
      const q = Math.floor((v.clock + i * 0.31) / 0.85), m = rand(q, i + 3), side = m > 0.5 ? 1 : -1;
      pose = 'think'; mood = m < 0.4 ? 'focus' : m < 0.62 ? 'sleepy' : m < 0.84 ? 'shock' : 'angry'; squash = 0.965; if (mood === 'shock') look = { x: side, y: 0.1 };
      if (mood === 'shock' && v.time - r.t0 > 1.5) fx.burst({ x: x + side * 70 * k, y: EDGE + 66 - cookH * 0.72, n: dt * 5, kind: 'drop', color: '#dff4ff', size: 17, speed: 130, dir: -Math.PI / 2 + side * 0.7, spread: 0.5, gravity: 700, life: 0.6 });
    } else if (r.st === 'out') { const d = v.clock - a.dingAt; pose = d < 0.5 ? 'point' : 'idle'; mood = 'smug'; } else if (s.phase === 'order') look = { x: clamp((960 - x) / 800, -1, 1), y: -1 };
    const p = v.players[i]!; v.char(r.id, { x, y: EDGE + 66, h: cookH, pose, mood, look, squash, t: v.clock + i * 0.37, face: x < 960 ? 1 : -1 });
    v.tag(p.id, x, EDGE + 66 - cookH - 10, { size: few ? 34 : 28, compact: v.time > 3.2 });
  }

  /** On the way up nobody can tell how it turned out. */
  function flying(r: Row, i: number) {
    const q = v.clock - anim(r.id).popAt; if (q > 0.75) return;
    // Behind the menu board: what counts up there has to stay readable while others are still holding.
    g.save(); g.beginPath(); g.rect(-60, -400, 2040, 1540); g.roundRect(960 - BOARD_W / 2, BOARD_Y, BOARD_W, BOARD_H, 40); g.clip('evenodd');
    g.translate(colX(i) + q * 40 * (i % 2 ? 1 : -1), feet - SLOT * k - ease.outQuad(clamp01(q / 0.7)) * 940); g.rotate(q * 7 * (i % 2 ? 1 : -1)); g.translate(0, 60 * k); slice(g, 150 * k + 20, 0.6); g.restore();
  }

  function served(s: State, r: Row, i: number, dt: number) {
    const t = v.time - s.at, rank = s.order.indexOf(r.id), q = t - SERVE.first - rank * SERVE.gap(n), x = colX(i), a = anim(r.id), { gold } = r, top = s.best === r.id && t > SERVE.best(n);
    if (q < -0.3) return;
    const fall = clamp01((q + 0.3) / 0.3), y = lerp(-240, plateY + 12, ease.inQuad(fall)), sq = q > 0 ? 1 - Math.exp(-q * 9) * Math.cos(q * 30) * 0.24 : 1.12, tilt = q > 0 ? (i % 2 ? 0.06 : -0.06) : (1 - fall) * 3 * (i % 2 ? 1 : -1);
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1 / sq, sq); slice(g, sliceH, brown(s, r)); g.restore();
    if (q > 0 && !a.landed) { a.landed = true; a.jolt.kick(4); if (r.burnt) { fx.burst({ x, y: plateY - 60, n: 14, kind: 'smoke', color: ['#4a4048', '#6e6068'], speed: 220, size: 58, life: 1, gravity: -260, outline: null }); fx.burst({ x, y: plateY, n: 12, kind: 'shard', color: ['#241719', '#46291f'], speed: 380, size: 16, life: 0.6, gravity: 1000 }); } else fx.burst({ x, y: plateY, n: gold ? 18 : 7, kind: gold ? 'star' : 'dot', color: gold ? [GOLD, '#ffffff'] : ['#f1bf69', '#d5842f'], speed: gold ? 460 : 260, size: gold ? 26 : 12, life: 0.7, gravity: 800 }); }
    if (r.burnt && q > 0) fx.burst({ x, y: plateY - sliceH * 0.8, n: dt * 9, kind: 'smoke', color: ['#5a4e56', '#7d7078'], speed: 40, size: 44, life: 1.2, gravity: -170, area: 30, outline: null, alpha: 0.7 });
    if (q < 0.15) return;
    const pop = ease.outBack(clamp01((q - 0.15) / 0.28)), w = few ? 300 : cw - 16, h = 62, cy = 1030, early = -r.off;
    g.save(); g.translate(x, cy); g.scale(pop, pop); panel(g, -w / 2, -h / 2, w, h, { fill: r.st === 'cold' ? '#e9e2d8' : r.burnt ? '#ff8d7c' : r.dark ? '#ffa46b' : gold ? GOLD : early < 0.7 ? '#a5e08a' : '#ffd49a', stroke: LINE, shadow: 7, shadowColor: LINE, r: 18 });
    textBox(g, r.st === 'cold' ? 'Still bread' : r.burnt || r.dark ? `${r.off.toFixed(2)} over` : gold ? 'GOLDEN!' : `${early.toFixed(2)} early`, -w / 2 + 8, -h / 2, w - 16, h, { size: few ? 48 : 42, color: LINE, maxLines: 1 }); g.restore();
    if (t > SERVE.best(n)) { const b = ease.outBack(clamp01((t - SERVE.best(n) - rank * 0.02) / 0.3)); displayText(g, r.pts ? `+${r.pts}` : '0', x, plateY - sliceH * 0.42, { size: few ? 104 : 86, scale: b, fill: top ? GOLD : '#ffffff', outline: LINE, depth: 7 }); }
  }

  /** The house toaster rattles, then serves the winner. */
  function finale(t: number) {
    const m = won.length, h = m > 1 ? 430 : 560, up = clamp01((t - 0.95) / 0.62), jump = up <= 0 ? 0 : ease.outBack(up), others = v.players.filter((p) => !won.includes(p.id)), rattle = up > 0 ? 0 : clamp01(t / 0.9), sh = v.calm ? 0 : Math.sin(t * 60) * 7 * rattle;
    for (const id of won) { const p = v.player(id); handOf(p.char, { x: 0, y: 0, h, pose: 'cheer', mood: 'happy', t: v.clock, style: 'toon', color: p.color }); }
    g.fillStyle = '#157a7a'; g.fillRect(0, 0, 1920, 1080); sunburst(g, 960, 640, 1300, 18, '#1b8a88', v.calm ? 0 : v.clock * 0.05); g.fillStyle = CREAM; g.fillRect(0, 930, 1920, 150); for (let i = 0; i < 26; i++) for (let r = 0; r < 2; r++) if ((i + r) % 2) { g.fillStyle = RED; g.fillRect(i * 75, 930 + r * 75, 75, 75); } g.fillStyle = LINE; g.fillRect(0, 924, 1920, 8);
    glow(g, 960, 480, 700, '#ffe39a', 0.35 + 0.3 * jump);
    others.forEach((p, i) => { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), x = 960 + side * (few ? 520 + row * 200 : 496 + row * 118), inn = ease.outBack(clamp01((t - 0.15 - i * 0.06) / 0.4)); v.char(p.id, { x, y: 1030 - row * 22 + (1 - inn) * 460, h: few ? 330 : 290, pose: up > 0.4 ? (row % 2 ? 'cheer' : 'idle') : 'idle', mood: up > 0 ? 'happy' : 'shock', look: { x: -side, y: -0.4 }, t: v.clock + i * 0.31, face: side > 0 ? -1 : 1 }); v.tag(p.id, x, 1030 - row * 22 - (few ? 342 : 302), { compact: true, size: 30 }); });
    const K = 2.35, by = 1052, slotY = by - SLOT * K;
    g.save(); g.translate(960 + sh, by); g.scale(K, K * (1 + (up > 0 ? Math.exp(-(t - 0.95) * 6) * Math.sin((t - 0.95) * 30) * 0.08 : 0))); g.drawImage(big!, -170, -250, 340, 270); g.fillStyle = '#ffe45c'; g.font = font(54, 'Share Tech Mono'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(up > 0 ? 'BEST' : `${Math.max(0, 0.9 - t).toFixed(1)}`, -3, -106); g.restore();
    g.save(); if (up < 0.5) { g.beginPath(); g.rect(0, -400, 1920, slotY + 400); g.clip(); }
    const stand = slotY - 6, y = lerp(stand + 640, stand, Math.min(1.25, jump)) - Math.sin(up * Math.PI) * 190;
    for (const side of [-1, 1]) { g.save(); g.translate(960 + side * (m > 1 ? 360 : 230), y + 30); g.rotate(side * 0.17); slice(g, 330, 1); g.restore(); }
    won.forEach((id, i) => { const x = 960 + (i - (m - 1) / 2) * 300, hop = up >= 1 ? Math.abs(Math.sin((v.clock + i * 0.2) * 5)) * 14 : 0; v.char(id, { x, y: y - hop, h: Math.min(h, stand - 192), pose: 'cheer', mood: 'happy', t: v.clock }); if (up >= 1) v.tag(id, x, stand - Math.min(h, stand - 192) - 14, { size: 42 }); });
    g.restore();
    if (up > 0 && !launched) { launched = true; v.sfx('spring', { rate: 0.7 }); v.sfx('ding'); fx.shake(0.7, 0.5); fx.burst({ x: 960, y: slotY, n: 50, kind: 'confetti', color: [GOLD, '#ffffff', RED, '#8fe08a'], speed: 1000, size: 24, life: 2.2, gravity: 620, dir: -Math.PI / 2, spread: 1 }); fx.burst({ x: 960, y: slotY, n: 20, kind: 'dot', color: ['#f1bf69', '#d5842f'], speed: 700, size: 18, life: 1, gravity: 1100, dir: -Math.PI / 2, spread: 0.9 }); }
  }
  let big: HTMLCanvasElement | null = null;

  return {
    frame(s, dt) {
      if (finishAt >= 0) { finale(v.clock - finishAt); return; }
      if (s.round !== round) { round = s.round; crowned = false; for (const p of v.players) { const a = anim(p.id); a.landed = false; a.popAt = -9; a.dingAt = -9; } }
      // The power goes a moment into the round and stays away until everybody is served.
      wantDark = s.twist === 'dark' && s.phase === 'toast' && v.time - s.at > POWER_CUT;
      dark += ((wantDark ? 1 : 0) - dark) * Math.min(1, dt * (wantDark ? 16 : 9));
      g.drawImage(back, 0, 0); order(s);
      s.rows.forEach((r, i) => cook(s, r, i, dt));
      g.drawImage(back, 0, EDGE - 11, 1920, 1091 - EDGE, 0, EDGE - 11, 1920, 1091 - EDGE);
      s.rows.forEach((_, i) => { const c = plates[i]!, w = c.width / 1.2, h = c.height / 1.2; g.drawImage(c, colX(i) - w / 2, plateY - h * 0.4, w, h); });
      const shine = s.phase === 'serve' ? v.time - s.at - SERVE.best(n) : -1, star = s.rows.findIndex((r) => r.id === s.best);
      if (shine > 0 && star >= 0) { g.save(); g.globalAlpha = 0.8 * clamp01(shine / 0.2); sunburst(g, colX(star), plateY - sliceH * 0.45, sliceH * 1.25 * ease.outBack(clamp01(shine / 0.35)), 14, GOLD, v.calm ? 0 : v.clock * 0.25); g.restore(); }
      s.rows.forEach((r, i) => station(s, r, i, dt));
      // The last one still toasting stands alone in the light.
      const last = s.phase === 'toast' && n > 2 && dark < 0.05 && !s.rows.some((r) => r.st === 'in') && s.rows.filter((r) => r.st === 'down').length === 1 ? s.rows.findIndex((r) => r.st === 'down') : -1;
      if (last >= 0) lit = last;
      alone += ((last >= 0 ? 1 : 0) - alone) * Math.min(1, dt * 7);
      if (alone > 0.02 && dark < 0.05) { const x = colX(lit), w = Math.max(190, cw * 0.62); g.fillStyle = `rgba(20,10,44,${(0.62 * alone).toFixed(3)})`; g.beginPath(); g.rect(0, 0, 1920, 1080); g.moveTo(x - 40, 0); g.lineTo(x - w, 960); g.ellipse(x, 960, w, 70, 0, Math.PI, 0, true); g.lineTo(x + 40, 0); g.closePath(); g.fill('evenodd'); }
      if (dark > 0.02) {
        g.fillStyle = `rgba(12,6,34,${0.93 * dark})`; g.fillRect(-40, -40, 2000, 1160);
        s.rows.forEach((r, i) => { if (r.st !== 'down') return; const x = colX(i); glow(g, x, feet - SLOT * k - 30, 210 * k + 60, '#ff7a2a', 0.55 * dark); glow(g, x, feet - SLOT * k, 90 * k, '#ffd08a', 0.8 * dark); });
        s.rows.forEach((r, i) => display(s, r, colX(i), feet));
      }
      if (s.phase === 'serve') s.rows.forEach((r, i) => served(s, r, i, dt)); else s.rows.forEach((r, i) => flying(r, i));
      s.rows.forEach((r, i) => { const q = v.clock - anim(r.id).dingAt; if (q < 0.7) speech(g, 'DING!', Math.min(1770, colX(i) + 40), EDGE + 66 - cookH * 0.82, { size: 50, kind: 'shout', pop: ease.outBack(clamp01(q / 0.16)) }); });
      falseBell();
      if (s.phase === 'serve' && !crowned && v.time - s.at > SERVE.best(n)) { crowned = true; const i = s.rows.findIndex((r) => r.id === s.best); if (i >= 0) { fx.ring(colX(i), plateY - sliceH * 0.4, { color: GOLD, to: sliceH, width: 15, life: 0.45 }); fx.burst({ x: colX(i), y: plateY - sliceH * 0.5, n: 24, kind: 'confetti', color: [GOLD, RED, '#ffffff', '#8fe08a'], speed: 600, size: 20, life: 1.1, gravity: 900 }); } }
    },
    event(name, d) {
      if (name === 'pop') { const a = anim(d.id), i = v.players.findIndex((p) => p.id === d.id); a.popAt = v.clock; a.jolt.kick(-12); fx.burst({ x: colX(i), y: feet - SLOT * k, n: 8, kind: 'dot', color: ['#f1bf69', '#d5842f'], speed: 420, size: 13, life: 0.5, gravity: 1100, dir: -Math.PI / 2, spread: 0.7 }); }
      if (name === 'ding') { anim(d.id).dingAt = v.clock; bellAt = v.clock; }
      if (name === 'false') { falseAt = v.clock; falseN = d.n; bellAt = v.clock; }
      if (name === 'finish') { finishAt = v.clock; won = d.winners; big = toaster(v.player(won[0] ?? v.players[0]!.id).color); fx.clear(); v.sfx('rumble', { vol: 0.5 }); for (const p of v.players) if (!won.includes(p.id)) warmChar(p.char, { h: few ? 330 : 290, style: 'toon', color: p.color, mood: 'happy' }, ['idle', 'cheer']); }
    },
  };
}, { fonts: ['Share Tech Mono'] });
