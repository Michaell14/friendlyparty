/**
 * The front page's cold open: the cast plays hot potato, and somebody always ends up holding it.
 * Tap a character to throw it at them. Self-contained; picks a cast that fits the shape of its box.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { ROSTER } from '@/characters/roster';
import { INK } from '@/engine/tag';
import { ease } from '@/shared/math';
import { PLAYER_COLORS } from '@/shared/protocol';
import { calm, useLoop } from '../lib';
import { Confetti } from './draw';

interface Spot { id: string; x: number; y: number; h: number; color: string }
const FLIGHT = 0.62, FUSE = 9, FLAT = 2.4;

function lineup(w: number, h: number, rows: [number, number]): Spot[] {
  const [front, back] = rows, order = ['betty', 'crabonara', 'axl', 'prickles', 'snackula', 'tina', 'zorp', 'finn', 'toastmaster', 'honk', 'nori', 'morel'];
  const pick = order.filter((id) => ROSTER.some((c) => c.id === id)), out: Spot[] = [];
  const row = (n: number, y: number, tall: number, inset: number, from: number) => {
    for (let i = 0; i < n; i++) out.push({ id: pick[(from + i) % pick.length]!, x: inset + ((i + 0.5) / n) * (w - inset * 2), y: y - 16 * Math.sin(((i + 0.5) / n) * Math.PI) * (n > 3 ? 1 : 0), h: tall, color: PLAYER_COLORS[(from + i) % 8]!.color });
  };
  if (back) row(back, h - 128, 196, w * 0.06, front);
  row(front, h - 26, back ? 236 : 250, 0, 0);
  return out;
}

/** Room for the whole cast side by side, or a phone held upright. */
export function useWide() {
  const read = () => innerWidth / innerHeight > 1 && innerWidth >= 700;
  const [wide, set] = useState(read);
  useEffect(() => { const f = () => set(read()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return wide;
}

export function HomeStage({ class: cls = '' }: { class?: string }) {
  const wide = useWide();
  return <div class={cls} aria-hidden="true">{wide ? <Toss key="w" w={1500} h={400} rows={[7, 5]} /> : <Toss key="n" w={780} h={390} rows={[4, 3]} />}</div>;
}

function Toss({ w, h, rows }: { w: number; h: number; rows: [number, number] }) {
  const spots = useMemo(() => lineup(w, h, rows), [w, h]);
  const game = useRef({ who: 1, from: 1, to: -1, at: 0.8, hold: 0.9, fuse: 0, boom: -1, wanted: -1 });
  const paper = useRef(new Confetti());

  const ref = useLoop((g, t, dt) => {
    const s = game.current;
    if (!calm.value) {
      s.fuse += dt;
      if (s.boom >= 0) { if (t - s.boom > FLAT) { s.boom = -1; s.fuse = 0; s.at = t; s.hold = 0.9; } } else if (s.to >= 0) {
        if (t - s.at > FLIGHT) { s.from = s.who; s.who = s.to; s.to = -1; s.at = t; s.hold = 0.34 + Math.random() * 0.5; }
      } else if (s.fuse > FUSE && t - s.at > 0.3) { s.boom = t; paper.current.burst(spots[s.who]!.x, spots[s.who]!.y - 200, ['#ffd60a', '#ff4438', '#f6f7ff', '#ff8b2b'], 60, 0.8); } else if (t - s.at > s.hold || s.wanted >= 0) {
        let next = s.wanted >= 0 && s.wanted !== s.who ? s.wanted : Math.floor(Math.random() * spots.length);
        if (next === s.who) next = (next + 1) % spots.length;
        s.wanted = -1; s.to = next; s.at = t;
      }
    }
    const flying = s.to >= 0, k = flying ? Math.min(1, (t - s.at) / FLIGHT) : 0, a = spots[s.who]!, b = spots[flying ? s.to : s.who]!;
    const px = a.x + (b.x - a.x) * k, top = a.y - a.h * 0.98, end = b.y - b.h * 0.98;
    const py = top + (end - top) * k - Math.sin(k * Math.PI) * 46 - 18;

    spots.forEach((c, i) => {
      const beat = t + i * 0.53, near = Math.abs(px - c.x) < 210;
      let pose: Pose = near ? 'shrug' : (beat * 0.7) % 7 < 4 ? 'dance' : 'idle', mood: Mood = near ? 'shock' : 'happy';
      if (s.boom >= 0) {
        const since = t - s.boom;
        if (i === s.who) { pose = since < 0.5 ? 'hit' : 'dizzy'; mood = since < 0.5 ? 'shock' : 'dead'; } else { pose = 'cheer'; mood = 'happy'; }
      } else if (i === s.who && !flying) { pose = 'carry'; mood = 'shock'; } else if (i === s.who && flying && k < 0.6) { pose = 'throw'; mood = 'smug'; } else if (flying && i === s.to) { pose = 'cheer'; mood = 'shock'; }
      const hop = s.boom >= 0 && i === s.who ? Math.max(0, Math.sin(Math.min(1, (t - s.boom) / 0.5) * Math.PI)) * 60 : 0;
      g.fillStyle = 'rgb(23 18 43 / 0.24)'; g.beginPath(); g.ellipse(c.x, c.y, c.h * 0.3, c.h * 0.06, 0, 0, 7); g.fill();
      paintChar(g, c.id, { x: c.x, y: c.y - hop, h: c.h, color: c.color, pose: calm.value ? 'idle' : pose, mood: calm.value ? 'happy' : mood, t: calm.value ? 0.4 : beat, face: px >= c.x ? 1 : -1 });
    });
    if (s.boom < 0 && !calm.value) spud(g, px, py, t, s.fuse / FUSE, flying ? k * 9 : Math.sin(t * 20) * 0.08);
    else if (s.boom >= 0) boom(g, a.x, a.y - a.h * 0.9, (t - s.boom) / 0.45);
    paper.current.draw(g, dt, h + 30);
  }, { w, h, fps: 60 });

  const aim = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * w, y = ((e.clientY - r.top) / r.height) * h;
    let best = -1, d = 170;
    spots.forEach((c, i) => { const q = Math.hypot(c.x - x, c.y - c.h / 2 - y) - (i < rows[1] ? 0 : 20); if (q < d) { d = q; best = i; } });
    if (best >= 0) game.current.wanted = best;
  };
  return <canvas ref={ref} style={{ width: '100%', aspectRatio: `${w} / ${h}` }} onPointerDown={aim} />;
}

/** The potato: glows redder as the fuse runs down. */
function spud(g: CanvasRenderingContext2D, x: number, y: number, t: number, heat: number, spin: number) {
  const pulse = 1 + 0.1 * heat * Math.sin(t * (8 + heat * 26));
  g.save(); g.translate(x, y); g.rotate(spin); g.scale(pulse, pulse);
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(16, -22); g.quadraticCurveTo(20, -42, 34, -42); g.stroke();
  g.fillStyle = heat > 0.7 && Math.sin(t * 30) > 0 ? '#ff4438' : '#b9764a'; g.beginPath(); g.ellipse(0, 0, 40, 28, -0.35, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#ffd60a'; g.beginPath(); g.ellipse(-4, -6, 19, 10, -0.35, 0, 7); g.fill(); g.lineWidth = 4; g.stroke();
  const r = 9 + 4 * Math.sin(t * 40);
  g.fillStyle = '#ff8b2b'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 9, q = i % 2 ? r : r * 2; g.lineTo(36 + Math.cos(a) * q, -43 + Math.sin(a) * q); } g.closePath(); g.fill(); g.lineWidth = 4; g.stroke();
  g.restore();
}
function boom(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  if (k >= 1) return;
  const e = ease.outCubic(k);
  for (const [r, c] of [[150, INK], [138, '#ff4438'], [100, '#ffd60a'], [56, '#f6f7ff']] as const) {
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + 0.2, q = r * e * (i % 2 ? 0.68 : 1) * (1 - k * k * 0.7); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill();
  }
}
