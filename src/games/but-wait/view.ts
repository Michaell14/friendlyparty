import { loadHost, paintHost, warmChar, type HostOpts, type Mood, type Pose } from '@/characters/paint';
import { bake, displayText, layoutText, panel, speech, Spring, textBox, withAlpha } from '@/engine/draw2d';
import { defineView2D } from '@/engine/view';
import { clamp01, damp, ease, lerp, smoothstep, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bundle, C, EDGE, GONG, gongDisc, goods, houses, ownGoose, parcel, priceTag, ROOM, sofa, stand, studio, TABLE, turntable } from './art';
import { ALIVE, BEAT, FALL, HINTS, isBulge, OFFERS, THINGS } from './goods';
import type { State } from './logic';

/** Places on the heap in the order they fill up: x, height and the size of what lies there. */
const PLACES = [[0, 0], [-124, 0], [122, 0], [-62, -92], [64, -88], [-238, 0], [238, 0], [0, -172], [-184, -90], [186, -86], [-122, -168], [124, -166], [0, -250]] as const;
const SIZE = 138;
interface Piece { code: string; x: number; y: number; at: number; sq: Spring; /** the sofa it was thrown from */ by?: Pid }
/** A thing in somebody's living room, or on its way there. */
interface Own { code: string; x: number; y: number; fx: number; fy: number; at: number; tilt: number; slot: number }
interface House { id: Pid; x: number; own: Own[]; hop: number; cross: number; react: number; honk: number; tag: Spring; sack: number; pet: Spring; goose: HTMLCanvasElement }
/** Where a customer of the night stands. Whoever is in the back row stands on parcels. */
interface Star { id: Pid; x: number; y: number; h: number; box: boolean }
const COUNT = ['', '', '', '', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
/** A goose on its way to the stage, or back. */
interface Bird { id: Pid; at: number; sec: number; x: number; y: number; home: boolean }

export default defineView2D<State>(async (v) => {
  await loadHost();
  const { g, fx } = v, n = v.players.length, W1 = 1920 / n, big = n < 7;
  const art = goods(), back = studio(), table = turntable(), gong = gongDisc(), box = parcel(), sack = bundle(), couch = sofa(), tagImg = priceTag();
  const rooms = houses(v.players, W1), CH = n < 6 ? 262 : n < 7 ? 244 : 226, FEW = n > 5, SMALL = n < 6 ? 88 : n < 7 ? 114 : 100;
  const dots = bake(660, 420, (d) => { for (let y = 0; y < 11; y++) for (let x = 0; x < 13; x++) { d.beginPath(); d.arc(x * 54 + (y % 2) * 27, y * 40 + 12, 9, 0, TAU); d.fillStyle = C.gold; d.fill(); } });
  fx.style({ outline: null, textOutline: C.plum, textDepth: 5 });
  for (const p of v.players) warmChar(p.char, { h: CH * 0.67, style: 'flat', color: p.color }, ['sit', 'cheer', 'sad']);

  /** The goose waits in front of the sofa, on the left. */
  const PETS = n < 6 ? 104 : 84, PET = n < 5 ? 132 : n < 6 ? 112 : W1 / 2 - 40;
  const houseOf = new Map<Pid, House>(v.players.map((p, i) => [p.id, { id: p.id, x: (i + 0.5) * W1, own: [], hop: -9, cross: -9, react: 0, honk: -9, tag: new Spring(0, 3, 0.4), sack: -9, pet: new Spring(0, 3.2, 0.3), goose: ownGoose(p.color) }]));
  let birds: Bird[] = [], from: Pid | null = null, loveAt = -9, prizeAt = -9, prizes = 0;
  let pieces: Piece[] = [], offer = -1, phase = '', phaseAt = 0, landAt = -9, shown = 0, price = '1', pop = new Spring(1, 4, 0.35), lift = 0, veil = 0, unveiledAt = -9;
  let gain = { sum: 0, at: -9, from: -9 };
  let mallet = -0.55, gongAt = -99, swing = new Spring(0, 1.4, 0.06), tieAt = -9, tieText = '', stock = n - 1, hostSays = '', hostAt = -9, over = false, overAt = 0, stars: Star[] = [], prizesWon: { code: string; x: number; y: number }[] = [], plate = '', wide = 760, mid = TABLE.x;
  const drape = Array.from({ length: 23 }, () => new Spring(0, 3.2, 0.32));

  const heapSpot = (i: number) => { const p = PLACES[i % PLACES.length]!; return { x: TABLE.x + p[0], y: TABLE.y + p[1] }; };
  const say = (text: string) => { hostSays = text; hostAt = v.clock; };

  /** In narrow rooms only the latest four things are on show, large enough to tell apart. The first place belongs to the geese. */
  const spot = (h: House, slot: number) => ({ x: h.x + (slot % 2 ? 1 : -1) * (W1 / 2 - SMALL * 0.5 - (slot < 2 ? 6 : 2)), y: slot < 2 ? 888 : 984 });
  /** Behind the sofa things pile up: first along both walls, then over the head, then in front of what is there. */
  function shelf(h: House, i: number) {
    const cols = Math.max(4, Math.floor((W1 - 20) / (SMALL * 0.86))), step = (W1 - 26 - SMALL * 0.8) / (cols - 1), high = Math.floor(196 / (SMALL * 0.56));
    let k = i, layer = 0;
    for (;; layer++) for (let ring = 0; ring < cols >> 1; ring++) {
      // Behind the sitter the pile only shows from shoulder height.
      const low = ring * step > W1 / 2 - 110 ? 2 : 0, room = (high - low) * 2;
      if (k >= room) { k -= room; continue; }
      const row = low + (k >> 1), side = (k % 2 ? 1 : -1) * ((cols - 1) / 2 - ring);
      return { x: h.x + (side + (layer % 2) * 0.3) * step + Math.sin(i * 7.3) * 5, y: 962 - row * SMALL * 0.56 - layer * 6 };
    }
  }
  function deliver(h: House, all: string, fromHeap: boolean) {
    const geese = all.includes('G');
    for (let i = h.own.length; i < all.length; i++) {
      const no = h.own.filter((o) => o.code !== 'G').length, slot = all[i] === 'G' ? 0 : geese ? 1 + (no % 3) : no % 4, p = FEW ? spot(h, slot) : shelf(h, i), k = i - h.own.length, s = fromHeap ? heapSpot(k) : { x: h.x + W1 * 0.3, y: ROOM.floor - 60 };
      h.own.push({ code: all[i]!, x: p.x, y: p.y, fx: s.x, fy: s.y, at: v.clock + 0.05 + (i % 14) * 0.045, tilt: Math.sin(i * 4.7) * 0.12, slot });
    }
  }

  function heapUp(s: State, t: number) {
    const late = offer < 0 && s.heap !== ''; // a screen that comes on in the middle
    if (s.offer !== offer || (s.ph === 'open' && phase !== 'open')) { offer = s.offer; pieces = []; veil = OFFERS[s.offer]!.cloth ? 1 : 0; shown = 0; lift = 0; for (const d of drape) d.set(0); }
    if (s.ph !== phase) { phase = s.ph; phaseAt = t; }
    const cloth = s.heap !== '' && isBulge(s.heap[0]!);
    if (veil && s.heap && !cloth) {
      veil = 0; unveiledAt = t; price = String(s.total ?? 0).replace('-', '−'); pop.set(1.5);
      pieces = [...s.heap].map((code, i) => ({ code, ...heapSpot(i), at: t - FALL + (i % 4) * 0.03, sq: new Spring(0.7, 3.4, 0.3), by: s.gifts[i] }));
    }
    for (let i = pieces.length; i < s.heap.length; i++) {
      pieces.push({ code: s.heap[i]!, ...heapSpot(i), at: late ? t - FALL : t, sq: new Spring(1, 3.4, 0.3), by: s.gifts[i] }); if (!late) { landAt = t; from = s.gifts[i] ?? null; }
    }
    if (late) { lift = -1; shown = pieces.length; price = s.total === null ? '?' : String(s.total).replace('-', '−'); }
    if (!pieces.length || t < landAt + FALL || shown === pieces.length) return;
    // Touchdown.
    const fresh = pieces.slice(shown); shown = pieces.length;
    price = s.total === null ? '?' : String(s.total).replace('-', '−');
    pop.set(1.35);
    let sum = 0;
    for (const p of fresh) {
      sum += THINGS[p.code]?.worth ?? 0; p.sq.set(0.62);
      if (!veil) fx.burst({ x: p.x, y: p.y, n: 9, kind: 'smoke', color: ['#ffe9cf', '#ffcf9f'], size: 34, speed: 220, flat: 0.35, life: 0.5 });
      for (let k = 0; k < drape.length; k++) { const d = Math.abs((k - 11) * 30 - (p.x - TABLE.x)); if (d < 90) drape[k]!.kick(-900 * (1 - d / 90)); }
    }
    // Never more than three kicks for the neighbours: the heap settles, it does not jump.
    for (const p of pieces.slice(-5, -fresh.length)) p.sq.kick(-1.4);
    const top = Math.min(...fresh.map((p) => p.y)), twice = OFFERS[s.offer]!.double ? 2 : 1;
    if (veil) { if (fresh.some((p) => p.code === ALIVE)) fx.text(TABLE.x + 40, 300, 'HONK', { color: C.cream, size: 66, life: 0.9 }); }
    else if (pieces.length > 1) {
      // What lands in quick succession is one word that counts on, beside the heap: the value above it stays free.
      gain = { sum: (t - gain.at < 0.4 ? gain.sum : 0) + sum * twice, at: t, from: t - gain.at < 0.4 ? gain.from : t };
      if (sum > 4) fx.burst({ x: fresh[0]!.x, y: top - 70, n: 10, kind: 'star', color: [C.gold, C.cream], size: 26, speed: 420 });
      if (fresh.some((p) => p.code === 'S')) fx.burst({ x: fresh[0]!.x, y: top - 60, n: 12, kind: 'square', color: [C.cream, '#f2d9b6'], size: 30, speed: 460 });
      if (fresh.some((p) => p.code === 'G')) fx.burst({ x: fresh[0]!.x, y: top - 60, n: 10, kind: 'feather', color: ['#ffffff', '#e4dcf5'], size: 36, speed: 380, gravity: 160, life: 1.3 });
      if (from) { loveAt = t; for (const h of houseOf.values()) if (s.homes[h.id]!.st === 0) h.cross = t; }
      say(from ? ['How thoughtful!', 'A free goose!', 'With a bow!'][pieces.length % 3]! : sum < -3 ? ['At no extra cost!', 'It’s a feature!', 'No returns!'][pieces.length % 3]! : ['But wait!', 'There’s more!', 'And that’s not all!'][pieces.length % 3]!);
      for (const h of houseOf.values()) { const home = s.homes[h.id]!; if (home.st === 1 && home.got !== null && s.total !== null) h.react = s.total > home.got + 2 * twice ? -1 : s.total < home.got ? 1 : 0; }
    }
  }

  function drawCloth(t: number, dt: number) {
    // The highest bulge under each fold of the cloth, softened by its neighbours.
    const tops = drape.map((d, i) => {
      const x = (i - 11) * 30; let h = pieces.length ? 26 : 0;
      for (const p of pieces.slice(0, shown)) { const q = (x - (p.x - TABLE.x)) / 80, top = TABLE.y - p.y + [18, 76, 112, 150, 118][Number(p.code)]!; h = Math.max(h, top * Math.exp(-q * q)); }
      return d.step(h, dt) + (pieces.length && pieces.some((p) => p.code === ALIVE) ? Math.sin(t * 9 + i * 0.8) * 3 : 0);
    });
    const y0 = TABLE.y + 18, path = () => { g.beginPath(); g.moveTo(TABLE.x - 366, y0 + 24); for (let i = 0; i < tops.length; i++) { const x = TABLE.x + (i - 11) * 30, x1 = x + 30, a = y0 - tops[i]!, b = y0 - (tops[i + 1] ?? 0); g.quadraticCurveTo(x, a, (x + x1) / 2, (a + b) / 2); } g.lineTo(TABLE.x + 366, y0 + 24); for (let i = 11; i >= -11; i--) g.quadraticCurveTo(TABLE.x + i * 33 + 16, y0 + (i % 2 ? 42 : 20), TABLE.x + i * 33, y0 + 30); g.closePath(); };
    path(); g.fillStyle = C.teal; g.fill();
    g.save(); path(); g.clip(); g.globalAlpha = 0.75; g.drawImage(dots, TABLE.x - 340, y0 - 372); g.globalAlpha = 1;
    // Shadow side of every fold.
    g.beginPath(); for (let i = 1; i < tops.length - 1; i++) if (tops[i]! > tops[i + 1]! + 3) { const x = TABLE.x + (i - 11) * 30; g.moveTo(x + 4, y0 - tops[i]!); g.quadraticCurveTo(x + 40, y0 - tops[i]! * 0.5, x + 30, y0 + 40); g.lineTo(x + 58, y0 + 40); g.quadraticCurveTo(x + 62, y0 - tops[i]! * 0.5, x + 4, y0 - tops[i]!); }
    g.fillStyle = 'rgba(20,60,66,.34)'; g.fill(); g.restore();
  }

  /** Thrown from the sofa, over the edge of the stage and onto the heap. If the offer is over before that, it turns round. */
  function drawBirds(s: State, t: number) {
    if (!birds.length) return;
    for (const b of birds) {
      let k = (t - b.at) / b.sec;
      if (!b.home && k < 1 && s.ph !== 'sell') { b.home = true; b.at = t - (1 - k) * b.sec; k = 1 - k; }
      if (k < 0 || k >= 1) continue;
      const h = houseOf.get(b.id)!, e = b.home ? 1 - k : k, x = lerp(h.x - PET, b.x, e), y = lerp(1030, b.y, e) - Math.sin(e * Math.PI) * 330, flap = Math.sin(t * 34) * 0.1;
      stand(g, h.goose, x, y, lerp(PETS, SIZE, e) * (1 + Math.sin(e * Math.PI) * 0.55), b.x < h.x ? -1 - flap : 1 + flap, 1 - flap, Math.sin(t * 15) * 0.16);
      if (!v.calm) fx.burst({ x, y: y - 50, n: 0.35, kind: 'feather', color: '#ffffff', size: 24, speed: 90, gravity: 160, life: 0.9 });
    }
    birds = birds.filter((b) => t < b.at + b.sec + 0.3);
  }

  /** One big word instead of the price, right after the end of an offer. */
  const shouting = (s: State, t: number) => s.ph === 'over' && t - phaseAt < 1.4;

  function drawHeap(s: State, t: number, dt: number) {
    g.drawImage(table, TABLE.x - 380, TABLE.y - 58, 760, 130);
    if (over) return;
    if (veil) drawCloth(t, dt);
    else for (const p of pieces) {
      const k = clamp01((t - p.at) / FALL), sq = p.sq.step(1, dt), wob = p.code === 'G' && k === 1 ? Math.sin(t * 6 + p.x) * 0.05 : 0;
      if (t < p.at || (p.by && k < 1)) continue;
      stand(g, p.by && p.code === 'G' ? houseOf.get(p.by)!.goose : art[p.code]!, p.x, lerp(-90, p.y, k * k), SIZE, k < 1 ? 0.86 : 1 / Math.sqrt(Math.max(0.3, sq)), k < 1 ? 1.2 : sq, wob);
    }
    if (veil && t > landAt && t < landAt + FALL) { const p = pieces.at(-1)!; g.beginPath(); g.ellipse(p.x, lerp(-90, p.y - 60, (t - landAt) / FALL), 40, 54, 0, 0, TAU); g.fillStyle = C.plum; g.fill(); }
    // The cloth is whipped away to the side.
    const w = (t - unveiledAt) / 0.5;
    if (w >= 0 && w < 1) { g.save(); g.globalAlpha = 1 - w; g.translate(TABLE.x + w * 900, TABLE.y - 200 - w * 260); g.rotate(w * 1.2); g.beginPath(); g.moveTo(-300, 60); g.quadraticCurveTo(-120, -160, 60, -60); g.quadraticCurveTo(220, 20, 320, -120); g.quadraticCurveTo(260, 120, 40, 90); g.quadraticCurveTo(-140, 60, -300, 60); g.fillStyle = C.teal; g.fill(); g.restore(); }
    if (!pieces.length || s.ph === 'open' || shouting(s, t)) return;
    const high = veil ? 210 : Math.max(120, ...pieces.slice(0, shown).map((p) => TABLE.y - p.y + (THINGS[p.code]!.size > 1 ? 168 : 140)));
    lift = lift < 0 ? high : damp(lift, high, 7, dt);
    const y = Math.max(222, TABLE.y - lift - 92), sc = pop.step(1, dt), low = price.startsWith('−');
    displayText(g, price, TABLE.x, y, { size: 178, fill: low ? '#ff8a7a' : C.cream, outline: C.plum, depthColor: low ? '#8e2440' : C.gold2, depth: 14, scale: sc });
    const age = t - gain.at;
    if (age < 0.95 && gain.sum) displayText(g, `${gain.sum > 0 ? '+' : '−'}${Math.abs(gain.sum)}`, 1316, 262 - ease.outCubic(clamp01((t - gain.from) / 0.9)) * 26, { size: 100, fill: gain.sum > 0 ? C.gold : '#ff8a7a', outline: C.plum, depthColor: C.wine, scale: 0.7 + 0.3 * ease.outBack(clamp01(age / 0.18)), alpha: clamp01((0.95 - age) / 0.2) });
    if (OFFERS[s.offer]!.double) displayText(g, '×2', TABLE.x + 210, y - 34, { size: 76, fill: C.gold, outline: C.plum, depthColor: C.wine, rot: 0.12 });
  }

  function drawGong(s: State, t: number, dt: number) {
    const struck = t - gongAt, a = swing.step(0, dt);
    for (const q of [-1, 1]) { g.beginPath(); g.moveTo(GONG.x + q * 60, GONG.y - GONG.r - 34); g.lineTo(GONG.x + q * 60 + a * 60, GONG.y - 96); g.strokeStyle = C.plum; g.lineWidth = 7; g.stroke(); }
    g.save(); g.translate(GONG.x, GONG.y - GONG.r - 30); g.rotate(a * 0.35); g.drawImage(gong, -140, GONG.r + 30 - 140, 280, 280); g.restore();
    if (struck < 1.4) for (let i = 0; i < 3; i++) { const k = struck * 1.5 - i * 0.22; if (k > 0 && k < 1) { g.beginPath(); g.arc(GONG.x, GONG.y, 118 + k * 240, 0, TAU); g.strokeStyle = withAlpha(C.cream, (1 - k) * 0.8); g.lineWidth = 14 * (1 - k) + 3; g.stroke(); } }
    // The mallet has an arm of its own, and it enjoys the attention.
    const goal = struck < 0.5 ? 0.16 : s.mallet ? -1.55 + Math.sin(t * 13) * (v.calm ? 0.01 : 0.05) : -0.62 + Math.sin(t * 1.3) * 0.04;
    mallet = damp(mallet, goal, struck < 0.5 ? 40 : 11, dt);
    g.save(); g.translate(GONG.x + 176, GONG.y + 150); g.rotate(mallet - 0.9); g.fillStyle = '#8a4b2f'; g.beginPath(); g.roundRect(-9, -222, 18, 236, 9); g.fill(); g.fillStyle = s.mallet ? '#ff8a7a' : C.red; g.beginPath(); g.roundRect(-48, -272, 96, 68, 30); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.roundRect(-34, -266, 68, 16, 8); g.fill(); g.restore();
    g.beginPath(); g.arc(GONG.x + 176, GONG.y + 150, 22, 0, TAU); g.fillStyle = C.gold; g.fill();
    g.fillStyle = C.wine; g.beginPath(); g.roundRect(GONG.x + 165, GONG.y + 168, 22, 88, 6); g.fill();
  }

  function drawStock(s: State, t: number) {
    if (over || s.ph === 'open') return;
    stock = s.left;
    const base = 648, cols = stock > 4 ? 4 : Math.max(stock, 1), w = stock > 4 ? 104 : 124;
    for (let i = 0; i < stock; i++) { const row = Math.floor(i / 4), k = i % 4, m = row ? stock - 4 : cols; g.drawImage(box, 1610 + (k - (m - 1) / 2) * (w + 4) - w / 2, base - w * 0.86 - row * w * 0.72, w, w * 0.866); }
    if (shouting(s, t)) return;
    const text = s.end === 'gong' && s.left ? 'TOO LATE' : stock > 1 ? `${stock} LEFT` : stock === 1 ? 'LAST ONE!' : 'SOLD OUT', hot = stock === 1 && s.ph === 'sell';
    displayText(g, text, 1610, stock > 4 ? base - 230 : stock ? base - 164 : base - 90, { size: 82, fill: hot ? '#ffd9cf' : C.cream, outline: C.plum, depthColor: hot ? C.red : C.wine, scale: hot ? 1 + 0.06 * Math.sin(t * 7) : 1, rot: -0.03, maxW: 480 });
  }

  /** The strip at the bottom of every shopping channel. */
  function drawCaption(s: State, t: number) {
    let text = '', num = '', low = false;
    const last = pieces[shown - 1];
    if (over) text = plate;
    else if (t - tieAt < 1.8) text = tieText;
    else if (t - loveAt < 1.5 && from && s.ph === 'sell') { text = `With love from ${v.player(from).name}`; num = `−${4 * (OFFERS[s.offer]!.double ? 2 : 1)}`; low = true; }
    else if (prizes === 1 && t - prizeAt < 2.6 && s.ph === 'over') text = 'No heap? Have a goose.';
    else if (s.next && t - phaseAt > (OFFERS[s.offer]!.cloth ? 1.8 : 0.7)) { const q = THINGS[s.next]!; text = `Next would have been: ${q.name}`; num = `${q.worth > 0 ? '+' : '−'}${Math.abs(q.worth)}`; low = q.worth < 0; }
    else if (last && s.ph !== 'open') {
      if (isBulge(last.code)) text = HINTS[Number(last.code)]!;
      else { const q = THINGS[last.code]!; text = q.name; num = `${q.worth > 0 ? '+' : '−'}${Math.abs(q.worth)}`; low = q.worth < 0; }
    }
    if (!text) return;
    const size = 50, l = layoutText(text, over ? 1720 : 1200, 80, { size, maxLines: 1 }), wide = l.w + 80 + (num ? 118 : 0), x = 960 - wide / 2, y = EDGE - 38;
    panel(g, x, y, wide, 78, { fill: C.plum, stroke: C.gold, lw: 6, r: 39, shadow: 6, shadowColor: 'rgba(44,18,51,.4)' });
    textBox(g, text, x + 36, y, l.w + 8, 78, { size, color: C.cream, align: 'left', maxLines: 1 });
    if (num) { g.beginPath(); g.roundRect(x + wide - 132, y + 11, 118, 56, 28); g.fillStyle = low ? C.red : C.gold; g.fill(); textBox(g, num, x + wide - 132, y + 11, 118, 56, { size: 48, color: low ? '#ffffff' : C.plum }); }
  }

  function drawBoard(s: State, t: number) {
    const k = s.offer ? t - phaseAt : v.time <= 0 ? Math.min(1.2, t - phaseAt) : Math.max(1.2, v.time);
    if (s.ph !== 'open' || k > 2.2) return;
    const o = OFFERS[s.offer]!, y = 350 - (1 - ease.outBack(clamp01(k / 0.5))) * 520 - ease.inCubic(clamp01((k - 1.7) / 0.35)) * 560, w = 780;
    g.save(); g.translate(960, y); g.rotate(Math.sin(k * 3) * 0.02 * Math.max(0, 1 - k));
    g.strokeStyle = C.gold2; g.lineWidth = 10; g.beginPath(); for (const q of [-1, 1]) { g.moveTo(q * 340, -120); g.lineTo(q * 340, -700); } g.stroke();
    panel(g, -w / 2, -136, w, 290, { fill: C.cream, stroke: C.gold, lw: 14, r: 40, shadow: 14, shadowColor: 'rgba(44,18,51,.45)' });
    textBox(g, s.offer === OFFERS.length - 1 ? 'LAST OFFER' : `OFFER ${s.offer + 1}`, -w / 2, -118, w, 60, { size: 46, color: C.gold2 });
    displayText(g, o.title, 0, -8, { size: 112, fill: C.coral, outline: C.plum, depthColor: C.wine, maxW: w - 90 });
    textBox(g, o.line, -w / 2 + 40, 66, w - 80, 70, { size: 44, color: C.plum, weight: 700, maxLines: 1 });
    g.restore();
  }

  function drawHouse(h: House, s: State, t: number, dt: number) {
    const home = s.homes[h.id]!, p = v.player(h.id), left = h.x - W1 / 2 + 7, w = W1 - 14, dark = home.st === 2 && s.ph === 'over';
    g.save(); g.beginPath(); g.roundRect(left, ROOM.top, w, 400, 22); g.clip();
    // The light of the television on the wallpaper.
    g.fillStyle = dark ? 'rgba(24,14,48,.55)' : `rgba(255,205,150,${(0.08 + 0.05 * Math.sin(t * 2.7 + h.x) + (home.st === 1 ? 0.08 : 0)).toFixed(3)})`; g.fillRect(left, ROOM.top, w, 400);
    const show = FEW ? [0, 1, 2, 3].flatMap((k) => { const here = h.own.filter((o) => o.slot === k && t - o.at > 0.62); return (k ? here.at(-1) : here.findLast((o) => o.code === 'G') ?? here.at(-1)) ?? []; }) : h.own, geese = FEW ? h.own.filter((o) => o.code === 'G' && t - o.at > 0.62).length : 0;
    for (let i = show.length - 1; i >= 0; i--) { const o = show[i]!; if (t - o.at > 0.62) { const j = clamp01((t - o.at - 0.62) / 0.25); stand(g, art[o.code]!, o.x, o.y, SMALL, 1 + (1 - j) * 0.2, 1 - (1 - j) * 0.25, o.tilt + (o.code === 'G' ? Math.sin(t * 3 + o.x) * 0.06 : 0)); } }
    if (geese > 1 && (over || !home.st)) displayText(g, `×${geese}`, spot(h, 0).x + 4, spot(h, 0).y - SMALL - 6, { size: 40, fill: C.cream, outline: C.plum, depth: 0 });
    const cw = big ? 250 : Math.min(228, w - 6);
    g.drawImage(couch, h.x - cw / 2, 1062 - cw * 0.567, cw, cw * 0.567);
    if (h.sack > 0 && t - h.sack > 0.55 && home.got === null) g.drawImage(sack, h.x + (big ? 100 : 38), 966, 84, 79);
    g.restore();
    if (over && stars.some((q) => q.id === h.id)) { g.fillStyle = 'rgba(255,224,170,.12)'; g.fillRect(left, ROOM.top, w, 356); return; }
    // Who sits there, and how the evening is going.
    const hop = t - h.hop, honk = t - h.honk;
    let pose: Pose = 'sit', mood: Mood = s.heap.length > 3 && h.x % 3 < 2 ? 'focus' : 'normal';
    if (over) { const empty = home.st === 2; pose = empty ? 'shrug' : 'cheer'; mood = empty ? 'smug' : 'happy'; } else if (hop < 1) { pose = 'cheer'; mood = home.got !== null && home.got < 0 ? 'shock' : 'happy'; } else if (home.st === 2) { pose = 'sad'; mood = 'sad'; } else if (home.st === 1) mood = h.react < 0 ? 'sad' : h.react > 0 ? 'smug' : 'happy'; else if (t - h.cross < 1.1) mood = 'angry'; else if (s.mallet) mood = 'shock';
    if (honk < 0.5) mood = 'smug';
    const sits = pose === 'sit', jump = hop < 0.6 ? Math.sin((hop / 0.6) * Math.PI) * 46 : 0;
    v.char(h.id, { x: h.x, y: (sits ? 1058 : 1050) - jump, h: CH, pose, mood, t: t + h.x * 0.01, color: p.color, face: h.x < 960 ? 1 : -1, look: s.ph === 'sell' && home.st === 0 ? { x: 0, y: -1 } : undefined, squash: honk < 0.3 ? 1 + Math.sin(honk * 10) * 0.12 : s.mallet && home.st === 0 ? 0.95 : 1 });
    const pet = h.pet.step(home.goose ? 1 : 0, dt), ready = home.goose && home.st === 1 && s.ph === 'sell' && s.left > 0;
    if (pet > 0.03 && !over) stand(g, h.goose, h.x - PET, 1052 - (ready ? Math.abs(Math.sin(t * 7)) * 12 : 0), PETS * pet, 1, 1 + Math.sin(t * 3.1 + h.x) * 0.02, Math.sin(t * (ready ? 9 : 1.9) + h.x) * (ready ? 0.1 : 0.05));
    if (dark) { g.fillStyle = 'rgba(24,14,48,.34)'; g.beginPath(); g.roundRect(left, ROOM.top, w, 400, 22); g.fill(); }
    v.tag(h.id, h.x, 1078, { size: 30 });
    // The price on a swinging tag, or no luck today.
    const drop = h.tag.step(home.st && !over ? 1 : 0, dt);
    if (drop > 0.03) {
      const y = ROOM.top - 116 + drop * 116, sw = Math.sin(t * 2 + h.x) * 0.05;
      g.save(); g.translate(h.x, ROOM.top - 6); g.beginPath(); g.rect(-W1 / 2, 0, W1, 200); g.clip(); g.translate(0, y - ROOM.top + 6); g.rotate(sw);
      if (home.st === 2) { panel(g, -88, 10, 176, 58, { fill: C.cream, stroke: C.plum, lw: 5, r: 14, shadow: 0 }); textBox(g, 'No heap', -88, 10, 176, 58, { size: 38, color: C.wine }); }
      else { g.drawImage(tagImg, -78, 6, 156, 100); textBox(g, home.got === null ? '?' : String(home.got).replace('-', '−'), -38, 6, 112, 90, { size: 72, family: 'Bagel Fat One', color: home.got !== null && home.got < 0 ? C.red : C.plum }); }
      g.restore();
    }
    if (honk < 0.8) speech(g, 'HONK!', h.x + 10, 1058 - CH, { size: 40, fill: C.cream, stroke: C.plum, pop: ease.outBack(clamp01(honk / 0.15)), lift: 14, bounds: { x: left - 20, y: ROOM.top - 20, w: w + 40, h: 330 } });
  }

  /** Things and sacks in the air, over everything else. */
  function drawFlights(t: number) {
    for (const h of houseOf.values()) {
      for (const o of h.own) { const k = (t - o.at) / 0.62; if (k > 0 && k <= 1) { const e = ease.inOutQuad(k); stand(g, art[o.code]!, lerp(o.fx, o.x, e), lerp(o.fy, o.y, e) - Math.sin(k * Math.PI) * 190, lerp(SIZE, SMALL, e), 1, 1, k * TAU * (o.x < 960 ? -1 : 1)); } }
      const k = (t - h.sack) / 0.55;
      if (k > 0 && k < 1) { const e = ease.inOutQuad(k), z = lerp(230, 84, e); g.drawImage(sack, lerp(TABLE.x, h.x + 80, e) - z / 2, lerp(TABLE.y - 200, 966, e) - Math.sin(k * Math.PI) * 180, z, z * 0.93); }
    }
  }

  /** The best customers get the stage between the host and the curtain: side by side, and from five on in two rows. */
  function crown(ids: Pid[], s: State) {
    const k = ids.length, order = ids.slice().sort((a, b) => houseOf.get(a)!.x - houseOf.get(b)!.x), back = k > 4 ? k >> 1 : 0, front = k - back;
    const gap = [0, 0, 400, 345, 298][k] ?? (front > 3 ? 290 : 350), h = [0, 420, 350, 320, 268][k] ?? 205, cx = [0, 960, 1000, 1145, 1245][k] ?? (front > 3 ? 1262 : 1200);
    // Names fit into the caption up to three; from four on everybody has a tag of their own under the feet.
    stars = order.map((id, i) => { const up = back > 0 && i % 2 === 1, m = up ? back : front, c = back ? i >> 1 : i, side = back === front ? (up ? 0.25 : -0.25) : 0; return { id, x: cx + (c - (m - 1) / 2 + side) * gap, y: up ? 350 : k > 3 ? 604 : 640, h, box: up }; }).sort((a, b) => a.y - b.y);
    const names = order.map((id) => v.player(id).name);
    plate = k > 3 ? (k === n ? 'Customers of the night: everybody!' : `${COUNT[k]} customers of the night!`) : k > 1 ? `Customers of the night: ${names.slice(0, -1).join(', ')} & ${names[k - 1]}` : k ? `Customer of the night: ${names[0]}` : '';
    if (k > 1) { mid = cx; wide = (front - 1) * gap + (back === front ? gap / 2 : 0) + 400; }
    const all: string[] = [], own = order.map((id) => s.homes[id]!.all), most = Math.max(0, ...own.map((o) => o.length));
    for (let i = 0; i < most; i++) for (const o of own) if (o[i]) all.push(o[i]!);
    if (k === 1) prizesWon = all.slice(0, 44).map((code, i) => {
      // Two slopes, one on each side, so that nothing hides behind the winner.
      const row = i < 10 ? 0 : i < 20 ? 1 : i < 28 ? 2 : i < 36 ? 3 : 4, q = i - [0, 10, 20, 28, 36][row]!, side = q % 2 ? 1 : -1;
      return { code, x: 960 + side * (158 + (q >> 1) * 78 - row * 6), y: 612 - row * 68 };
    });
    else if (k && !back) {
      // A tower in every gap, and a slope on both sides.
      const towers = [...Array.from({ length: k - 1 }, (_, i) => [stars[i]!.x + gap / 2, 5]), ...[0, 1, 2, 3].flatMap((i) => [-1, 1].map((d) => [cx + d * (((k - 1) * gap) / 2 + h * 0.44 + i * 78), 4 - i]))].filter((q) => q[0]! < 1870) as [number, number][];
      const places = [0, 1, 2, 3, 4].flatMap((row) => towers.filter((q) => q[1] > row).map((q) => ({ x: q[0] + (row % 2) * 8, y: (k > 3 ? 590 : 612) - row * 68 })));
      prizesWon = places.slice(0, all.length).map((q, i) => ({ code: all[i]!, ...q }));
    }
  }
  /** They come to the studio and stand in front of everything they bought. */
  function drawStars(t: number) {
    if (!stars.length) return;
    const k = t - overAt, many = stars.length;
    prizesWon.forEach((o, i) => { const in1 = clamp01((k - 0.2 - i * 0.022) / 0.45); if (in1 > 0) stand(g, art[o.code]!, o.x, lerp(1100, o.y, ease.outBack(in1)), 116, 1, 1, Math.sin(i * 4.1) * 0.12); });
    for (const q of stars) if (q.box) { const in1 = ease.outBack(clamp01((k - 0.1) / 0.45)); for (const y of [q.y + 122, q.y - 26]) g.drawImage(box, q.x - 102, lerp(1100, y, in1), 204, 177); }
    stars.forEach((q, i) => {
      const from = houseOf.get(q.id)!.x, jump = clamp01((k - 0.35 - (many - 1 - i) * 0.05) / 0.55), x = lerp(from, q.x, smoothstep(jump)), y = lerp(1050, q.y, jump) - Math.sin(jump * Math.PI) * (q.box ? 200 : 420), h = lerp(CH, q.h, jump), land = clamp01((k - 0.9 - (many - 1 - i) * 0.05) / 0.25);
      v.char(q.id, { x, y, h, pose: jump < 1 ? 'jump' : 'cheer', mood: 'happy', t: t + i * 0.23, squash: jump === 1 && land < 1 ? 0.8 + land * 0.2 : 1 });
      if (many > 3 && jump === 1) v.tag(q.id, q.x, q.y + 42, { size: 30 });
    });
    if (clamp01((k - 0.35) / 0.55) === 1 && !v.calm && v.quality !== 'low') fx.burst({ x: 960 + v.rng.range(-620, 620), y: 60, n: 0.5, kind: 'coin', color: C.gold, size: 38, speed: 60, gravity: 620, life: 1.6 });
  }

  function hostNow(s: State, t: number): HostOpts {
    const struck = t - gongAt < 1.6, base = { x: 496, y: 652, h: 372, t, face: 1 as const, talking: t - hostAt < 0.8 };
    if (over) return { ...base, pose: 'cheer', mood: 'happy' };
    if (struck) return { ...base, pose: 'shrug', mood: 'shock' };
    if (s.ph === 'over') return { ...base, pose: s.end === 'sold' ? 'cheer' : 'shrug', mood: 'happy' };
    if (s.ph === 'open') return { ...base, pose: 'mic', mood: 'happy', talking: true };
    const last = pieces[shown - 1], nasty = last && (last.code === 'G' || last.code === 'S');
    return { ...base, pose: t - landAt > BEAT * 0.62 ? 'mic' : 'present', mood: s.mallet ? 'wink' : nasty ? 'smug' : 'happy' };
  }

  return {
    frame(s, dt) {
      const t = v.clock;
      // What was bought before this screen came on is at home already.
      if (offer < 0) for (const h of houseOf.values()) { const home = s.homes[h.id]!; deliver(h, home.all, true); for (const o of h.own) o.at = -9; if (home.st === 1 && home.got === null) h.sack = 0.01; }
      heapUp(s, t);
      for (const h of houseOf.values()) { const all = s.homes[h.id]!.all; if (all.length > h.own.length) deliver(h, all, h.sack < 0); if (s.ph === 'open') { h.sack = -9; h.react = 0; } }
      g.drawImage(back, 0, 0, 1920, EDGE + 40);
      // Bulbs in the arch, running round slowly.
      for (let i = 0; i < 25; i++) { const a = Math.PI + (i / 24) * Math.PI, on = (i + Math.floor(t * 2)) % 3; g.beginPath(); g.arc(960 + Math.cos(a) * 469, 560 + Math.sin(a) * 469, 11, 0, TAU); g.fillStyle = on ? '#fff6dc' : '#c9782a'; g.fill(); }
      drawGong(s, t, dt);
      if (over) { g.drawImage(table, mid - wide / 2, TABLE.y - 58, wide, 130); drawStars(t); }
      paintHost(g, hostNow(s, t));
      if (!over) drawHeap(s, t, dt);
      drawStock(s, t);
      if (t - hostAt < 0.95 && s.ph === 'sell' && !over) speech(g, hostSays, 560, 300, { size: 40, fill: C.cream, stroke: C.plum, maxW: 330, pop: ease.outBack(clamp01((t - hostAt) / 0.16)), bounds: { x: 390, y: 130, w: 330, h: 240 } });
      g.drawImage(rooms, 0, EDGE, 1920, 1080 - EDGE);
      for (const h of houseOf.values()) drawHouse(h, s, t, dt);
      drawFlights(t);
      drawBirds(s, t);
      drawCaption(s, t);
      drawBoard(s, t);
      if (shouting(s, t)) displayText(g, s.end === 'gong' ? 'GONG!' : 'SOLD OUT!', 1010, 300, { size: 150, fill: C.gold, outline: C.plum, depthColor: C.wine, depth: 16, rot: -0.05, scale: ease.outBack(clamp01((t - phaseAt) / 0.25)), alpha: clamp01((1.4 - t + phaseAt) / 0.2) });
    },
    event(name, d, s) {
      const t = v.clock;
      if (name === 'buy') {
        const h = houseOf.get(d.id)!; h.hop = t; h.react = 0; h.tag.set(0);
        if (d.got === null) h.sack = t;
        fx.ring(h.x, 900, { color: C.gold, to: W1 * 0.6, width: 16, life: 0.4 });
      } else if (name === 'honk') houseOf.get(d.id)!.honk = t;
      else if (name === 'goose') { const p = heapSpot(pieces.length + birds.filter((b) => !b.home && t < b.at + b.sec).length); birds.push({ id: d.id, at: t, sec: d.sec + FALL, x: p.x, y: p.y, home: false }); houseOf.get(d.id)!.pet.set(0); houseOf.get(d.id)!.hop = t; }
      else if (name === 'prize') {
        prizes++; prizeAt = t;
        for (const id of d.ids) { const h = houseOf.get(id)!; h.pet.set(0); fx.burst({ x: h.x - PET, y: 1000, n: 7, kind: 'feather', color: ['#ffffff', '#e4dcf5'], size: 26, speed: 260, gravity: 160, life: 1 }); fx.text(h.x, ROOM.top + 92, 'HONK', { color: C.cream, size: 44, life: 0.9 }); }
      }
      else if (name === 'tie') { tieAt = t; tieText = `Photo finish! ${v.player(d.id).name} had less.`; }
      else if (name === 'gong') { gongAt = t; swing.kick(9); fx.shake(0.45, 0.4); }
      else if (name === 'unveil') { for (const h of houseOf.values()) { if (s.homes[h.id]!.got !== null) { h.hop = t; h.tag.kick(14); } } }
      else if (name === 'finish') {
        over = true; overAt = t; crown(d.winners, s);
        for (let i = 0; i < 2; i++) fx.burst({ x: i ? 1500 : 420, y: 620, n: 46, kind: 'confetti', color: [C.gold, C.coral, C.cream, C.teal], speed: 1100, dir: -Math.PI / 2, spread: 0.6, size: 24, life: 2.2, gravity: 700 });
      }
    },
  };
});
