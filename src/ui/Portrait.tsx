import { useEffect, useRef } from 'preact/hooks';
import type { Mood, Pose } from '@/characters/paint';
import { charById } from '@/characters/roster';
import { calm } from '@/engine/calm';
import type { CharStyle2D } from '@/shared/types';

interface Common { char: string; color?: string; style?: CharStyle2D; mood?: Mood; class?: string; /** Animate, only while on screen. Leave off for lists. */ live?: boolean; face?: 1 | -1 }

type Art = typeof import('@/characters/paint');
/** The drawings of the cast are the biggest thing a phone downloads. Its first screens come without them, and everybody walks in a moment later. */
let art: Art | null = null, coming: Promise<Art | null> | null = null;
export const loadCast = () => (coming ??= import('@/characters/paint').then((m) => (art = m), () => (coming = null)));

/** Stands in for somebody whose drawing is still on its way: a plain shape in their colour, feet at `y`. */
function shadow(g: CanvasRenderingContext2D, char: string, x: number, y: number, h: number) {
  // Feet, arms, body, head: each cx, cy (from the floor up), rx, ry.
  const parts = [[-0.1, 0.05, 0.085, 0.05], [0.1, 0.05, 0.085, 0.05], [-0.21, 0.27, 0.06, 0.1], [0.21, 0.27, 0.06, 0.1], [0, 0.26, 0.2, 0.2], [0, 0.66, 0.29, 0.26]] as const;
  const both = (draw: () => void) => { for (const [cx, cy, rx, ry] of parts) { g.beginPath(); g.ellipse(x + cx * h, y - cy * h, rx * h, ry * h, cx < 0 ? 0.3 : cx > 0 ? -0.3 : 0, 0, Math.PI * 2); draw(); } };
  g.strokeStyle = '#17122b'; g.fillStyle = charById(char).palette.main; g.lineWidth = h * 0.05;
  both(() => g.stroke()); both(() => g.fill());
}

/** The first drawing of somebody takes an old phone a while, so a screen full of faces is spread over a few pictures. */
const queue = new Set<() => void>();
let turn = 0;
function work() {
  const start = performance.now();
  turn = 0;
  for (const job of queue) { queue.delete(job); job(); if (performance.now() - start > 5) break; }
  if (queue.size) turn ||= requestAnimationFrame(work);
}
function inTurn(job: () => void) {
  queue.add(job);
  if (!turn) { turn = -1; queueMicrotask(work); }
}

/** Seconds a calm pose rests between two breaths once it has settled, and how many of its loops that takes. */
const REST = 8, SETTLE = 4, STILL = 0.4;
/**
 * Runs `draw` once, or again and again while visible. Shared by every little character canvas in the UI. Phones show these for minutes, and
 * every picture costs battery: calm poses get by with 12 a second, settle down after a while and then only take a breath now and then.
 */
function useCanvas(draw: (art: Art, g: CanvasRenderingContext2D, w: number, h: number, t: number) => void, wait: (g: CanvasRenderingContext2D, w: number, h: number) => void, live: boolean, pose: Pose, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, start = performance.now();
    // Every still shows the same moment, and it is not one with the eyes shut.
    let timer = 0, raf = 0, running = false, visible = false, gone = false, moment = STILL;
    const paint = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (!w || !h || gone) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const g = c.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      if (art) draw(art, g, w, h, moment); else wait(g, w, h);
    };
    const step = () => {
      if (!(running = visible && !gone && !!art)) return;
      const loop = art!.POSE_SEC[pose], slow = loop > 1, t = (performance.now() - start) / 1000, over = slow ? t - loop * SETTLE : -1;
      const round = Math.floor(over / (loop + REST)), into = over - round * (loop + REST), resting = over > 0 && into >= loop;
      moment = STILL + (resting ? 0 : over > 0 ? loop * (SETTLE + round) + into : t);
      paint();
      timer = window.setTimeout(() => { raf = requestAnimationFrame(step); }, resting ? (loop + REST - into) * 1000 : slow ? 70 : 30);
    };
    const go = () => { if (!live) inTurn(paint); else if (!running) inTurn(step); };
    if (!art) void loadCast().then((ok) => { if (ok && !gone) go(); });
    const ro = new ResizeObserver(() => inTurn(paint));
    ro.observe(c);
    const io = live ? new IntersectionObserver((e) => { visible = e.at(-1)!.isIntersecting; if (visible) go(); }) : null;
    io?.observe(c);
    return () => { gone = true; queue.delete(paint); queue.delete(step); clearTimeout(timer); cancelAnimationFrame(raf); ro.disconnect(); io?.disconnect(); };
  }, [...deps, live, pose]);
  return ref;
}

/** Head and shoulders in a square. */
export function Bust({ char, color, style = 'toon', mood = 'normal', class: cls, live = false, face = 1 }: Common) {
  const ref = useCanvas((a, g, w, h, t) => a.paintBust(g, char, { x: w / 2, y: h / 2, size: Math.min(w, h), style, color, mood, t, face }),
    (g, w, h) => shadow(g, char, w / 2, h * 1.5, Math.min(w, h) * 1.45), live && !calm.value, 'idle', [char, color, style, mood, face]);
  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}

/** Whole character standing at the bottom of its box. */
export function Figure({ char, color, style = 'toon', mood = 'normal', pose = 'idle', class: cls, live = true, face = 1, fill = 0.94, offset = 0, wide = 9 }: Common & { pose?: Pose; /** height as a share of the box */ fill?: number; offset?: number; /** at most this many times as tall as the box is wide, so that no arm is cut off */ wide?: number }) {
  const tall = (w: number, h: number) => Math.min(h * fill, w * wide);
  const ref = useCanvas((a, g, w, h, t) => a.paintChar(g, char, { x: w / 2, y: h * 0.98, h: tall(w, h), style, color, mood, pose, t: t + offset, face }),
    (g, w, h) => shadow(g, char, w / 2, h * 0.98, tall(w, h)), live && !calm.value, pose, [char, color, style, mood, face, fill, offset, wide]);
  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}
