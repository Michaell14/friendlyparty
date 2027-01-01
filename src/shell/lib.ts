/** Helpers shared by the big-screen shell. */
import { computed } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from '@/engine/calm';
import { isVip, me, partyNow, you } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { route } from '@/route';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { CharStyle2D, GameCategory, GameMeta, GameMode, Pid } from '@/shared/types';

export { calm } from '@/engine/calm';
export { anotherSeason, LENGTHS, minutes, packOf } from './season';

export const INK = '#17122b';
export const PHOSPHOR = '#f6f7ff';
export const BAR_COLORS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];

/** The shared screen, and a laptop whose player runs the party, may drive the menus (the server checks too). */
export const boss = computed(() => route.value.page === 'tv' || isVip.value);

/** What people hold in front of this picture. Whoever plays on this very computer has the keys next to the picture, so "phone" would be wrong. */
export const remoteWord = () => (route.peek().page === 'tv' && !you.value ? 'phone' : 'remote');
/**
 * The player this picture talks to, if it is theirs alone: they joined with this computer, or sat down at it and nobody else is here.
 * Then it may show the keys of their keyboard. A picture for a whole room shows what most of them hold, and the strip below it the rest.
 */
export const reader = (s: ShellState): RoomPlayer | null => {
  const m = me.value;
  return m && (route.value.page !== 'tv' || !s.players.some((p) => p.id !== m.id && !p.bot && p.connected && p.entered)) ? m : null;
};
/** The same for a line that comes with a game. */
export const forRemote = (text: string) => text.replace(/\bphone(?=s?\b)/g, remoteWord());
/** What a finger does to this picture, a mouse calls something else. */
export const tapWord = () => (matchMedia('(any-pointer: fine) and (any-hover: hover)').matches ? 'Click' : 'Tap');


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
  // The names of the sides are written on it in ink, so a dark colour becomes lighter until they can be read.
  const lift = (c: string, t: number) => { let to = t ? mix(c, PHOSPHOR, t) : c; while (luminance(to) < 0.22 && t < 0.7) to = mix(c, PHOSPHOR, t += 0.04); return to; };
  return [lift(m.color, 0.34), lift(m.color2, 0)];
}

/* ------------------------------------------------------------------ words */

export const MODE_NAMES: Record<GameMode, string> = { ffa: 'Free-for-all', teams: 'Teams', '1vAll': 'One vs all', coop: 'All together' };
export const CATEGORY_NAMES: Record<GameCategory, string> = {
  action: 'Action', race: 'Race', sport: 'Sport', reflex: 'Reflexes', puzzle: 'Puzzle', trivia: 'Trivia', words: 'Words', drawing: 'Drawing', social: 'Bluffing', luck: 'Luck', rhythm: 'Rhythm',
};
export const channelNo = (n: number) => String(n).padStart(2, '0');
export const nameOf = (p: Pick<RoomPlayer, 'name' | 'slot'> | undefined) => p?.name || `Player ${(p?.slot ?? 0) + 1}`;
export const listNames = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** For one line on the TV: three names at most, the others are counted. */
export const someNames = (names: string[]) => (names.length < 4 ? listNames(names) : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);

/** Keeps a screen alive when a game is missing from this build (an old tab after an update). */
export const metaOf = (id: string): GameMeta => gameMeta(id) ?? {
  id, channel: 0, title: 'Surprise show', tagline: 'The listing got lost in the post.', mode: 'ffa', category: 'action', view: '2d', look: 'Unknown', charStyle: 'toon', color: '#12d6df', color2: '#ffd60a', music: 'guide', duration: 60, does: 'Play along', howTo: ['Watch the screen and your phone.'], controls: [],
};

/** Intro cards are drawn in 2D: games with 3D characters fall back to the house style. */
const FLAT: Record<CharStyle2D, 1> = { toon: 1, flat: 1, pixel: 1, gameboy: 1, paper: 1, neon: 1, ghost: 1, chalk: 1, shadow: 1, blueprint: 1, comic: 1, sticker: 1, sketch: 1, stitch: 1, glass: 1, print: 1 };
export const style2d = (m: GameMeta): CharStyle2D => (m.charStyle in FLAT ? (m.charStyle as CharStyle2D) : 'toon');

export const byId = (s: ShellState, pid: Pid | null | undefined) => s.players.find((p) => p.id === pid);
/** Repeatable "random" pick, so every screen in the room shows the same joke. */
export const pickBy = <T,>(list: readonly T[], n: number): T => list[(((n * 2654435761) >>> 0) >>> 7) % list.length]!;

/* ------------------------------------------------------------------ time */

/** Seconds since `from` (normally: since this screen began) by the server's clock. Right after a reload too, and it stands still during a pause. */
export function useClock(s: ShellState, from = s.startedAt): () => number {
  const start = useRef(from);
  start.current = from;
  return useRef(() => (partyNow() - start.current) / 1000).current;
}

/** How many of these moments (seconds on `clock`, ascending) have passed. `on` hears about each one as it happens; what was over before this screen opened stays quiet. */
export function useCues(clock: () => number, times: number[], on?: (i: number) => void): number {
  const list = useRef(times), hear = useRef(on), time = useRef(clock), told = useRef(0);
  list.current = times; hear.current = on; time.current = clock;
  const count = () => { const t = time.current(); let n = 0; while (n < list.current.length && t >= list.current[n]!) n++; return n; };
  const [n, set] = useState(count);
  useEffect(() => {
    // Looks at the clock instead of setting timers: a pause, a skip or a better idea of the server's time cannot leave it behind.
    const look = () => {
      const k = count();
      for (; told.current < k; told.current++) if (time.current() - list.current[told.current]! < 0.4) hear.current?.(told.current);
      set(k);
    };
    look();
    const id = setInterval(look, 50);
    return () => clearInterval(id);
  }, []);
  return n;
}
/** 0 to 1 while `t` runs from `at` for `sec` seconds. With reduced motion there is only before and after. */
export const during = (t: number, at: number, sec: number) => (calm.value ? Number(t >= at) : Math.max(0, Math.min(1, (t - at) / sec)));

/* ------------------------------------------------------------------ canvas */

/**
 * How far the picture goes on beside (`x`) and above and below (`y`) the 16:9 frame, in units. Nothing on a television; a browser window
 * is often wider, and the picture next to a remote taller. A set that paints this far (class tv-set) has no edges in mid-air. Put `ref` on anything inside.
 */
export function useSpill<T extends HTMLElement>() {
  const ref = useRef<T>(null), [spill, set] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const tv = ref.current?.closest<HTMLElement>('.tv');
    if (!tv) return;
    const look = () => {
      const w = tv.clientWidth, h = tv.clientHeight, u = Math.min(w / 1920, h / 1080);
      if (!u) return;
      const x = Math.max(0, Math.ceil((w / u - 1920) / 2 - 0.5)), y = Math.max(0, Math.ceil((h / u - 1080) / 2 - 0.5));
      set((old) => (old.x === x && old.y === y ? old : { x, y }));
    };
    look();
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(look); });
    ro.observe(tv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return { ref, ...spill };
}

export interface Loop { /** virtual width and height drawn into */ w: number; h: number; /** upper limit; the loop halves its rate by itself when drawing is slow */ fps?: number; active?: boolean }

/**
 * A canvas that redraws while visible, in fixed virtual units whatever its size on screen.
 * `draw` may change on every render without restarting the loop.
 */
export function useLoop(draw: (g: CanvasRenderingContext2D, t: number, dt: number) => void, { w, h, fps = 60, active = true }: Loop) {
  const ref = useRef<HTMLCanvasElement>(null), fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    const c = ref.current;
    if (!c) return; // some canvases only come up later, together with `active`
    const g = c.getContext('2d')!;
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
    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      const gap = 1000 / (calm.peek() ? Math.min(fps, 20) : fps) - 3;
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
