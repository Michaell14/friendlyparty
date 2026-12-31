/** Quick discrete moves: swipes, rhythm lanes, shaking. Each comes with its line for the laptop strip. */
import type { CSSProperties } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { act } from '@/engine/net';
import { Bust, Figure } from '@/ui/Portrait';
import { capture, clamp, feel, hasKeys, textOn, useKeys, useNeutral, useSize, useTouchBlock, type WidgetProps } from './core';
import { LANE_KEYS, laneCaps } from './hints';
import { Icon } from './icons';

/* ------------------------------------------------------------------ swipe */

type Dir = 'up' | 'down' | 'left' | 'right';
const VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const ALL: Dir[] = ['up', 'left', 'right', 'down'];
const KEYS: Record<string, Dir> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const words = (d: Dir) => d[0]!.toUpperCase() + d.slice(1);

function useSwipe(spec: WidgetProps<'swipe'>['spec'], show: (d: Dir) => void) {
  const dirs = spec.dirs ?? ALL;
  const go = (d: Dir) => { if (!dirs.includes(d)) return false; feel('ui_move', 0.6, 1, 14); show(d); act({ k: 'swipe', v: d }); return true; };
  useKeys((c, e) => { const d = KEYS[c]; return d ? (e.repeat ? true : go(d)) : false; });
  return { dirs, go };
}

export function Swipe({ spec, player }: WidgetProps<'swipe'>) {
  const [zone, w, h] = useSize<HTMLDivElement>();
  useTouchBlock(zone);
  const puck = useRef<HTMLDivElement>(null), arrows = useRef(new Map<Dir, HTMLElement>()).current;
  const reach = Math.min(w * 0.3, h * 0.3, 150);
  const show = (d: Dir) => {
    const [x, y] = VEC[d];
    puck.current?.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${x * reach}px, ${y * reach}px) scale(1.06)`, offset: 0.35, easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: 'translate(0,0)' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' });
    arrows.get(d)?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 320 });
  };
  const { dirs, go } = useSwipe(spec, show);
  const touch = useRef({ id: -1, x: 0, y: 0, fired: false }).current;

  const fire = (dx: number, dy: number, min: number) => {
    // Only compare directions that are on offer, so a sloppy diagonal still does the sensible thing.
    let best: Dir | null = null, most = min;
    for (const d of dirs) { const [x, y] = VEC[d], along = dx * x + dy * y; if (along > most) { most = along; best = d; } }
    if (best) { touch.fired = true; go(best); }
  };
  return (
    <div class="ct-swipe" ref={zone}
      onPointerDown={(e) => { if (touch.id >= 0) return; touch.id = e.pointerId; touch.x = e.clientX; touch.y = e.clientY; touch.fired = false; capture(e); }}
      onPointerMove={(e) => {
        if (e.pointerId !== touch.id || touch.fired) return;
        const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
        if (puck.current) puck.current.style.transform = `translate(${clamp(dx, -30, 30)}px, ${clamp(dy, -30, 30)}px)`;
        // Fires on the way, not on release: the game reacts while the thumb is still moving.
        fire(dx, dy, 26);
        if (touch.fired && puck.current) puck.current.style.transform = '';
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== touch.id) return;
        touch.id = -1;
        if (puck.current) puck.current.style.transform = '';
        if (touch.fired) return;
        // A plain tap on one of the arrows works too.
        const b = zone.current!.getBoundingClientRect(), x = e.clientX - b.left - w / 2, y = e.clientY - b.top - h / 2;
        if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 14) fire(x / (w / 2), y / (h / 2), 0.36);
      }}
      onPointerCancel={() => { touch.id = -1; if (puck.current) puck.current.style.transform = ''; }}>
      {dirs.map((d) => (
        <button type="button" key={d} class={`ct-arrow ${d}`} ref={(el) => { if (el) arrows.set(d, el); else arrows.delete(d); }} aria-label={spec.labels?.[d] ? `${words(d)}: ${spec.labels[d]}` : words(d)} onClick={(e) => { if (e.detail === 0) go(d); }}>
          <Icon name={d} />{spec.labels?.[d] && <b>{spec.labels[d]}</b>}
        </button>
      ))}
      <div class="ct-puck" ref={puck} aria-hidden="true"><Bust char={player.char} color={player.color} class="ct-puck-bust" /></div>
      <p class="ct-swipe-label">{spec.label ?? 'Swipe'}{hasKeys() && <kbd class="ct-cap">Arrows</kbd>}</p>
    </div>
  );
}

export function StripSwipe({ spec }: WidgetProps<'swipe'>) {
  const box = useRef<HTMLDivElement>(null);
  const { dirs, go } = useSwipe(spec, (d) => { box.current?.querySelector(`[data-d=${d}] .ct-cap`)?.animate([{ transform: 'translateY(.2em)', background: 'var(--field)' }, { transform: 'none' }], { duration: 220 }); });
  return (
    <div class="cs-keys" ref={box}>
      {dirs.map((d) => <button type="button" key={d} class="cs-key" data-d={d} tabIndex={-1} aria-label={words(d)} onPointerDown={() => go(d)}><kbd class="ct-cap">{{ up: '↑', down: '↓', left: '←', right: '→' }[d]}</kbd><span class="cs-label">{spec.labels?.[d] ?? words(d)}</span></button>)}
    </div>
  );
}

/* ------------------------------------------------------------------ lanes */

/** Presses per lane from any number of fingers and keys; tells the game only about real changes. */
function useLanes(spec: WidgetProps<'lanes'>['spec'], show: (lane: number, on: boolean) => void) {
  const held = useRef(new Map<number | string, number>()).current;
  const count = (lane: number) => { let n = 0; for (const l of held.values()) if (l === lane) n++; return n; };
  const down = (src: number | string, lane: number) => {
    if (lane < 0 || lane >= spec.lanes.length) return;
    // A second finger on a held lane is a new hit, not a longer hold.
    if (count(lane)) act({ k: 'lane', v: lane, on: false });
    held.set(src, lane);
    act({ k: 'lane', v: lane, on: true });
    feel('ui_tap', 0.25, 1 + lane * 0.12, 10);
    show(lane, true);
  };
  const up = (src: number | string) => {
    const lane = held.get(src);
    if (lane === undefined) return;
    held.delete(src);
    if (!count(lane)) { act({ k: 'lane', v: lane, on: false }); show(lane, false); }
  };
  const at = (src: number | string) => held.get(src);
  const codes = LANE_KEYS[spec.lanes.length] ?? [];
  const laneOf = (c: string) => { const n = /^Digit([1-5])$/.exec(c); return n ? Number(n[1]) - 1 : codes.indexOf(c); };
  useKeys((c, e) => { const l = laneOf(c); if (l < 0 || l >= spec.lanes.length) return false; if (!e.repeat) down(c, l); return true; }, (c) => up(c));
  useNeutral(() => { for (const src of [...held.keys()]) up(src); });
  return { down, up, at };
}

export function Lanes({ spec }: WidgetProps<'lanes'>) {
  const n = spec.lanes.length;
  const [zone] = useSize<HTMLDivElement>();
  useTouchBlock(zone);
  const els = useRef<(HTMLElement | null)[]>([]).current;
  const show = (l: number, on: boolean) => {
    const el = els[l];
    el?.classList.toggle('on', on);
    if (on) el?.querySelector('.ct-lane-beam')?.animate([{ opacity: 0.85, transform: 'scaleY(1)' }, { opacity: 0, transform: 'scaleY(1.05)' }], { duration: 340, easing: 'ease-out' });
  };
  const { down, up, at } = useLanes(spec, show);
  const laneAt = (e: PointerEvent) => { const b = zone.current!.getBoundingClientRect(); return clamp(Math.floor(((e.clientX - b.left) / b.width) * n), 0, n - 1); };
  const caps = hasKeys() ? laneCaps(n) : null;
  return (
    <div class="ct-lanes" ref={zone} style={{ '--n': n } as CSSProperties}
      onPointerDown={(e) => { capture(e, zone.current!); down(e.pointerId, laneAt(e)); }}
      onPointerMove={(e) => { const l = at(e.pointerId); if (l === undefined) return; const to = laneAt(e); if (to !== l) { up(e.pointerId); down(e.pointerId, to); } }}
      onPointerUp={(e) => up(e.pointerId)} onPointerCancel={(e) => up(e.pointerId)}
      onClick={(e) => { const i = els.indexOf((e.target as HTMLElement).closest('.ct-lane')); if (e.detail === 0 && i >= 0) { down('click', i); setTimeout(() => up('click'), 90); } }}>
      {spec.lanes.map((l, i) => (
        <button type="button" key={i} class="ct-lane" ref={(el) => { els[i] = el; }} aria-label={l.label} style={{ '--c': l.color, '--t': textOn(l.color) } as CSSProperties}>
          <span class="ct-lane-beam" />
          <span class="ct-lane-pad"><b class="display">{l.label}</b>{caps && <kbd class="ct-cap">{caps[i]}</kbd>}</span>
        </button>
      ))}
    </div>
  );
}

export function StripLanes({ spec }: WidgetProps<'lanes'>) {
  const box = useRef<HTMLDivElement>(null);
  const { down, up } = useLanes(spec, (l, on) => box.current?.children[l]?.classList.toggle('on', on));
  const caps = laneCaps(spec.lanes.length);
  return (
    <div class="cs-keys" ref={box}>
      {spec.lanes.map((l, i) => (
        <button type="button" key={i} class="cs-key" tabIndex={-1} style={{ '--c': l.color } as CSSProperties} onPointerDown={(e) => { capture(e); down(e.pointerId, i); }} onPointerUp={(e) => up(e.pointerId)} onPointerCancel={(e) => up(e.pointerId)}>
          <kbd class="ct-cap">{caps[i]}</kbd><span class="cs-label">{l.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ shake */

type Ask = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Asks iOS for motion access. Everywhere else access is either simply there or silently missing. */
export async function askMotion(which: 'motion' | 'orientation'): Promise<boolean> {
  const E = (which === 'motion' ? window.DeviceMotionEvent : window.DeviceOrientationEvent) as unknown as Ask | undefined;
  if (!E) return false;
  if (!E.requestPermission) return true;
  try { return (await E.requestPermission()) === 'granted'; } catch { return false; }
}
/** Whether there is a question to ask at all. Where the sensor talks without asking (Android), nobody is bothered with it. */
export const canAsk = (which: 'motion' | 'orientation') => typeof ((which === 'motion' ? window.DeviceMotionEvent : window.DeviceOrientationEvent) as unknown as Ask | undefined)?.requestPermission === 'function';

/** Shake energy 0..1 from the motion sensor and from fast tapping, reported about ten times a second. */
function useShake(show: (energy: number) => void) {
  const s = useRef({ sensor: 0, taps: 0, quiet: true, heard: false }).current;
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    const g = { x: 0, y: 0, z: 0, set: false };
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      let { x, y, z } = a as { x: number; y: number; z: number };
      if (a === e.accelerationIncludingGravity) {
        // Older phones only report movement plus gravity: subtract a slow average to get rid of the latter.
        if (!g.set) { g.x = x; g.y = y; g.z = z; g.set = true; }
        g.x += (x - g.x) * 0.1; g.y += (y - g.y) * 0.1; g.z += (z - g.z) * 0.1;
        x -= g.x; y -= g.y; z -= g.z;
      }
      const m = Math.hypot(x, y, z);
      if (!s.heard && m > 0.05) { s.heard = true; setHeard(true); }
      // 3 m/s² is a hand being held still-ish, 22 is as hard as most people shake.
      s.sensor = Math.max(s.sensor, clamp((m - 3) / 19, 0, 1));
    };
    addEventListener('devicemotion', onMotion);
    const id = setInterval(() => {
      const v = Math.round(Math.max(s.sensor, Math.min(1, s.taps)) * 100) / 100;
      s.sensor *= 0.25; s.taps = Math.max(0, s.taps * 0.72 - 0.01);
      if (v < 0.04) { if (!s.quiet) { s.quiet = true; act({ k: 'shake', v: 0 }); show(0); } return; }
      s.quiet = false;
      act({ k: 'shake', v });
      show(v);
    }, 100);
    return () => { removeEventListener('devicemotion', onMotion); clearInterval(id); };
  }, []);
  // Eight taps a second hold the needle near the top.
  const tap = () => { s.taps = Math.min(1.15, s.taps + 0.34); feel('ui_tap', 0.3, 0.9 + s.taps * 0.4, 8); };
  useKeys((c, e) => { if (c !== 'Space' && c !== 'KeyJ' && c !== 'Enter') return false; if (!e.repeat) tap(); return true; });
  return { tap, heard };
}

export function Shake({ spec, player }: WidgetProps<'shake'>) {
  const [zone] = useSize<HTMLDivElement>();
  const thing = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);
  useTouchBlock(zone);
  const show = (v: number) => {
    if (bar.current) bar.current.style.transform = `scaleY(${v})`;
    if (v > 0) thing.current?.animate([0, 1, -1, 0.7, -0.7, 0].map((k) => ({ transform: `translate(${k * 16 * v}px, ${-Math.abs(k) * 10 * v}px) rotate(${k * 13 * v}deg)` })), { duration: 150 });
  };
  const { tap, heard } = useShake(show);
  // iOS stays silent until permission is given, and shows its question only after a tap on a button.
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (heard || !canAsk('motion')) return; const id = setTimeout(() => setAsk(true), 900); return () => clearTimeout(id); }, [heard]);
  return (
    <div class="ct-shake" ref={zone} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('.ct-ask')) { capture(e, zone.current!); tap(); } }}>
      <div class="ct-meter" aria-hidden="true"><i ref={bar} /></div>
      <div class="ct-shaker" ref={thing}>{spec.icon ? <Icon name={spec.icon} /> : <Figure char={player.char} color={player.color} pose="dizzy" mood="shock" live={false} fill={0.8} />}</div>
      <p class="ct-shake-label display">{spec.label ?? 'Shake it'}</p>
      <p class="ct-hint">{heard ? 'Shake the phone, or tap fast.' : 'Tap as fast as you can.'}{hasKeys() && <> <kbd class="ct-cap">Space</kbd></>}</p>
      {ask && !heard && <button type="button" class="ct-ask" onClick={() => { void askMotion('motion').then(() => setAsk(false)); }} onTouchStart={(e) => e.stopPropagation()}>Use the motion sensor</button>}
    </div>
  );
}

export function StripShake({ spec }: WidgetProps<'shake'>) {
  const bar = useRef<HTMLElement>(null);
  const { tap } = useShake((v) => { if (bar.current) bar.current.style.transform = `scaleX(${v})`; });
  return (
    <div class="cs-keys">
      <button type="button" class="cs-key" tabIndex={-1} onPointerDown={tap}><kbd class="ct-cap">Space</kbd><span class="cs-label">{spec.label ?? 'Tap fast'}</span></button>
      <span class="cs-meter" aria-hidden="true"><i ref={bar} /></span>
    </div>
  );
}
