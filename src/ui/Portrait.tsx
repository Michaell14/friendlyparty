import { useEffect, useRef } from 'preact/hooks';
import { paintBust, paintChar, type Mood, type Pose } from '@/characters/paint';
import type { CharStyle2D } from '@/shared/types';

interface Common { char: string; color?: string; style?: CharStyle2D; mood?: Mood; class?: string; /** Animate (~24 fps, only while on screen). Leave off for lists. */ live?: boolean; face?: 1 | -1 }

/** Runs `draw` once, or continuously while visible. Shared by every little character canvas in the UI. */
function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void, live: boolean, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    let raf = 0, visible = true, last = 0;
    const paint = (t: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (!w || !h) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const g = c.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      draw(g, w, h, t);
    };
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (!visible || now - last < 40) return; last = now; paint(now / 1000); };
    const ro = new ResizeObserver(() => paint(performance.now() / 1000));
    ro.observe(c);
    const io = new IntersectionObserver((e) => { visible = e[0]!.isIntersecting; });
    if (live) { io.observe(c); raf = requestAnimationFrame(loop); }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, deps);
  return ref;
}

/** Head and shoulders in a square. */
export function Bust({ char, color, style = 'toon', mood = 'normal', class: cls, live = false, face = 1 }: Common) {
  const ref = useCanvas((g, w, h, t) => paintBust(g, char, { x: w / 2, y: h / 2, size: Math.min(w, h), style, color, mood, t: live ? t : 0.4, face }), live, [char, color, style, mood, live, face]);
  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}

/** Whole character standing at the bottom of its box. */
export function Figure({ char, color, style = 'toon', mood = 'normal', pose = 'idle', class: cls, live = true, face = 1, fill = 0.94, offset = 0 }: Common & { pose?: Pose; /** height as a share of the box */ fill?: number; offset?: number }) {
  const ref = useCanvas((g, w, h, t) => paintChar(g, char, { x: w / 2, y: h * 0.98, h: h * fill, style, color, mood, pose, t: (live ? t : 0.4) + offset, face }), live, [char, color, style, mood, pose, live, face, fill, offset]);
  return <canvas ref={ref} class={cls} aria-hidden="true" />;
}
