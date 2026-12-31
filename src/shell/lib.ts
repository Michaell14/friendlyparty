/** Helpers shared by the big-screen shell. */
import { computed, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { isVip } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { route } from '@/route';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { CharStyle2D, GameCategory, GameMeta, GameMode, Pid } from '@/shared/types';

export { anotherSeason, LENGTHS, minutes, packOf } from './season';

export const INK = '#17122b';
export const PHOSPHOR = '#f6f7ff';
export const BAR_COLORS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];

/** The shared screen, and a laptop whose player runs the party, may drive the menus (the server checks too). */
export const boss = computed(() => route.value.page === 'tv' || isVip.value);

const calmQuery = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
/** The viewer asked for less motion. */
export const calm = signal(!!calmQuery?.matches);
calmQuery?.addEventListener('change', (e) => { calm.value = e.matches; });

/* ------------------------------------------------------------------ colour */

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** Ink or phosphor, whichever reads better on this colour. Games pick their own colours, so it has to be computed. */
export const textOn = (hex: string) => ((luminance(hex) + 0.05) / 0.058 >= 1.02 / (luminance(hex) + 0.05) ? INK : PHOSPHOR);
/** A tone for background motifs: a step away from the field, never fighting with the text on it. */
export const tone = (hex: string, amount = 0.14) => (luminance(hex) > 0.12 ? mix(hex, INK, amount) : mix(hex, PHOSPHOR, amount * 0.8));

/** Colours of the two sides; the same pair the scoreboard uses during the game, lifted so it stands out from the field. */
export function sideColors(m: Pick<GameMeta, 'color' | 'color2'>): [string, string] {
  let t = 0.34, first = mix(m.color, PHOSPHOR, t);
  while (luminance(first) < 0.22 && t < 0.7) first = mix(m.color, PHOSPHOR, t += 0.04); // side names are written on it in ink
  return [first, m.color2];
}

/* ------------------------------------------------------------------ words */

export const MODE_NAMES: Record<GameMode, string> = { ffa: 'Free-for-all', teams: 'Teams', '1vAll': 'One vs all', coop: 'All together' };
export const CATEGORY_NAMES: Record<GameCategory, string> = {
  action: 'Action', race: 'Race', sport: 'Sport', reflex: 'Reflexes', puzzle: 'Puzzle', trivia: 'Trivia', words: 'Words', drawing: 'Drawing', social: 'Bluffing', luck: 'Luck', rhythm: 'Rhythm',
};
export const channelNo = (n: number) => String(n).padStart(2, '0');
export const nameOf = (p: Pick<RoomPlayer, 'name' | 'slot'> | undefined) => p?.name || `Player ${(p?.slot ?? 0) + 1}`;
export const listNames = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Keeps a screen alive when a game is missing from this build (an old tab after an update). */
export const metaOf = (id: string): GameMeta => gameMeta(id) ?? {
  id, channel: 0, title: 'Surprise show', tagline: 'The listing got lost in the post.', mode: 'ffa', category: 'action', view: '2d', look: 'Unknown', charStyle: 'toon', color: '#12d6df', color2: '#ffd60a', music: 'guide', duration: 60, howTo: ['Watch the screen and your phone.'], controls: [],
};

/** Intro cards are drawn in 2D: games with 3D characters fall back to the house style. */
const FLAT: Record<CharStyle2D, 1> = { toon: 1, flat: 1, pixel: 1, gameboy: 1, paper: 1, neon: 1, ghost: 1, chalk: 1, shadow: 1, blueprint: 1, comic: 1, sticker: 1, sketch: 1, stitch: 1, glass: 1, print: 1 };
export const style2d = (m: GameMeta): CharStyle2D => (m.charStyle in FLAT ? (m.charStyle as CharStyle2D) : 'toon');

export const byId = (s: ShellState, pid: Pid | null | undefined) => s.players.find((p) => p.id === pid);
/** Repeatable "random" pick, so every screen in the room shows the same joke. */
export const pickBy = <T,>(list: readonly T[], n: number): T => list[(((n * 2654435761) >>> 0) >>> 7) % list.length]!;

/* ------------------------------------------------------------------ canvas */

export interface Loop { /** virtual width and height drawn into */ w: number; h: number; /** upper limit; the loop halves its rate by itself when drawing is slow */ fps?: number; active?: boolean }

/**
 * A canvas that redraws while visible, in fixed virtual units whatever its size on screen.
 * `draw` may change on every render without restarting the loop.
 */
export function useLoop(draw: (g: CanvasRenderingContext2D, t: number, dt: number) => void, { w, h, fps = 60, active = true }: Loop) {
  const ref = useRef<HTMLCanvasElement>(null), fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!;
    let raf = 0, last = 0, visible = true, cost = 0, slow = false, dead = false;
    const start = performance.now();
    const paint = (now: number) => {
      // More pixels than this are invisible in motion and cost the most on 4K televisions.
      const k = Math.min(window.devicePixelRatio || 1, 2), cw = Math.round(Math.min(c.clientWidth * k, w * 1.25)), ch = Math.round((cw * h) / w);
      if (!cw) return;
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cw, ch);
      g.setTransform(cw / w, 0, 0, cw / w, 0, 0);
      const t0 = performance.now();
      fn.current(g, (now - start) / 1000, last ? Math.min(0.1, (now - last) / 1000) : 0);
      cost += (performance.now() - t0 - cost) * 0.06;
      if (cost > 9) slow = true; else if (cost < 5) slow = false;
      last = now;
    };
    const gap = 1000 / (calm.peek() ? Math.min(fps, 20) : fps) - 3;
    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < (slow ? Math.max(gap, 30) : gap)) return;
      paint(now);
    };
    const io = new IntersectionObserver((e) => { visible = e.at(-1)!.isIntersecting; });
    io.observe(c);
    paint(performance.now());
    if (active) raf = requestAnimationFrame(loop);
    // Fonts and character art may arrive after the first paint of a still picture.
    else void document.fonts?.ready.then(() => { if (!dead) paint(performance.now()); });
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); };
  }, [w, h, fps, active]);
  return ref;
}
