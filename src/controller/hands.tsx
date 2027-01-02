/**
 * Widgets that are dragged: slingshot, one straight cut, sorting a list. All of them move elements through refs while the finger is down.
 * None of them needs the drag: two taps sort a row or draw the cut, and with easy controls the sling keeps its aim until it is tapped.
 */
import type { CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { hasKeys } from '@/engine/device';
import { act, vibrate } from '@/engine/net';
import { clamp } from '@/shared/math';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { easy } from './comfort';
import { calm, capture, feel, type Holder, send, useKeys, useLastCall, useLifted, useNeutral, useSent, useSize, useTouchBlock, type WidgetProps } from './core';
import { Done, promptSize } from './forms';
import { Icon } from './icons';
import { accents } from './look';

/* ------------------------------------------------------------------ sling */

/** Pulled less than this share of the way: letting go does nothing. */
const CANCEL = 0.17;
const DOTS = 9;

export function Sling({ spec, player }: WidgetProps<'sling'>) {
  const [zone, w, h] = useSize<HTMLDivElement>();
  useTouchBlock(zone);
  const up = spec.mode === 'up';
  // On a flat screen the words move to the corner, so the sling gets the full height.
  const flat = w > h * 1.15, foot = flat ? 16 : 48;
  const ax = w / 2, ay = h * (up ? (flat ? 0.3 : 0.44) : 0.5);
  const reach = Math.max(60, Math.min(w * 0.4, (up ? h - ay : h * 0.5) - foot, 170)), post = clamp(reach * 0.42, h < 380 ? 50 : 58, 66);
  const token = useRef<HTMLDivElement>(null), bands = useRef<SVGPathElement>(null), dots = useRef<SVGGElement>(null), power = useRef<SVGCircleElement>(null), tip = useRef<HTMLParagraphElement>(null);
  const s = useRef({ id: null as Holder, sx: 0, sy: 0, dx: 0, dy: 0, notch: 0, wire: 0, keys: new Set<string>(), raf: 0, shot: false }).current;
  const off = !!spec.disabled, taps = easy.value && !hasKeys();
  const [aimed, setAimed] = useState(false);
  const geo = useRef({ ax, ay, reach, post, up, off });
  geo.current = { ax, ay, reach, post, up, off };

  /** Shows a pull of (dx, dy) px and tells the game where the shot would go. */
  const pull = (dx: number, dy: number) => {
    const { ax, ay, reach, post, up } = geo.current;
    if (up && dy < 0) dy = 0;
    const m = Math.hypot(dx, dy);
    if (m > reach) { dx *= reach / m; dy *= reach / m; }
    s.dx = dx; s.dy = dy;
    const p = Math.min(1, m / reach), on = p >= CANCEL;
    if (token.current) token.current.style.transform = `translate(${ax + dx}px, ${ay + dy}px)`;
    const tx = ax + dx, ty = ay + dy;
    bands.current?.setAttribute('d', `M${ax - post} ${ay}L${tx} ${ty}L${ax + post} ${ay}`);
    const ux = m ? -dx / m : 0, uy = m ? -dy / m : 0;
    for (let i = 0; i < DOTS; i++) {
      const dot = dots.current?.children[i] as SVGCircleElement | undefined, d = 46 + (i + 1) * (10 + 26 * p);
      dot?.setAttribute('cx', String(ax + ux * d)); dot?.setAttribute('cy', String(ay + uy * d)); dot?.setAttribute('r', String(on ? 7 - i * 0.45 : 0));
    }
    power.current?.setAttribute('stroke-dashoffset', String(1 - (on ? p : 0)));
    zone.current?.classList.toggle('armed', on);
    zone.current?.classList.toggle('full', p > 0.985);
    if (tip.current) tip.current.textContent = s.id === null && !s.keys.size && !m ? '' : on ? `${Math.round(p * 100)}%` : m > 6 ? 'Let go to cancel' : '';
    const notch = Math.floor(p * 10);
    if (notch !== s.notch) { if (notch > s.notch) { vibrate([4 + notch]); audio.sfx('crank', { vol: 0.2, rate: 0.8 + notch * 0.07 }); } s.notch = notch; }
    if (!s.wire) s.wire = window.setTimeout(() => { s.wire = 0; act({ k: 'aim', v: vector() }); }, 70);
  };
  const vector = () => {
    const r = geo.current.reach, x = -s.dx / r, y = -s.dy / r;
    return Math.hypot(x, y) < CANCEL ? { x: 0, y: 0 } : { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
  };
  const rest = () => { s.id = null; s.keys.clear(); pull(0, 0); setAimed(false); };
  /** Easy controls: a tap anywhere pulls the sling there and it stays, a tap on yourself lets go. Dragging works as well. */
  const aim = (e: PointerEvent) => {
    const r = zone.current!.getBoundingClientRect(), x = e.clientX - r.left - geo.current.ax, y = e.clientY - r.top - geo.current.ay;
    if (e.type === 'pointerdown') s.shot = aimed && Math.hypot(x - s.dx, y - s.dy) < 48; else if (s.shot && Math.hypot(e.clientX - s.sx, e.clientY - s.sy) > 14) s.shot = false;
    if (!s.shot) pull(x, y);
  };
  const settle = () => { const v = vector(); s.id = null; if (s.shot) launch(); else if (v.x || v.y) setAimed(true); else rest(); };
  const launch = () => {
    const v = vector(), { ax, ay, reach, off } = geo.current;
    if ((!v.x && !v.y) || off) { rest(); return; }
    clearTimeout(s.wire); s.wire = 0;
    act({ k: 'sling', v });
    feel('throw', 0.7, 1, 30);
    const el = token.current;
    if (el && !calm()) el.animate([{ transform: `translate(${ax + s.dx}px, ${ay + s.dy}px)` }, { transform: `translate(${ax + v.x * reach * 3}px, ${ay + v.y * reach * 3}px) scale(.8)`, opacity: 0, offset: 0.55 }, { transform: `translate(${ax}px, ${ay}px) scale(.2)`, opacity: 0, offset: 0.6 }, { transform: `translate(${ax}px, ${ay}px)`, opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.3,.6,.5,1)' });
    rest();
  };
  useLayoutEffect(() => { if (w) pull(0, 0); }, [w, h, up]);
  useNeutral(() => { cancelAnimationFrame(s.raf); s.raf = 0; clearTimeout(s.wire); s.wire = 0; if (s.id !== null && zone.current) rest(); });
  useLifted(() => { if (s.id !== null) { if (taps) settle(); else launch(); } });

  // Keyboard: arrows turn and tighten, Space lets go.
  const loop = () => {
    if (s.raf) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), k = s.keys; last = now;
      if (!k.size) { s.raf = 0; return; }
      let a = Math.atan2(s.dy, s.dx), m = Math.hypot(s.dx, s.dy) / geo.current.reach;
      if (m < CANCEL) { a = Math.PI / 2; m = 0.5; }
      a += ((k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)) * -1.5 * dt;
      m = clamp(m + ((k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0)) * 0.7 * dt, CANCEL + 0.02, 1);
      if (geo.current.up) a = clamp(a, 0.05, Math.PI - 0.05);
      pull(Math.cos(a) * m * geo.current.reach, Math.sin(a) * m * geo.current.reach);
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };
  useKeys((c, e) => {
    if (c === 'Space' || c === 'Enter') { if (!e.repeat) { if (Math.hypot(s.dx, s.dy) < 1) pull(0, geo.current.reach * 0.6); else launch(); } return true; }
    if (!c.startsWith('Arrow')) return false;
    if (!e.repeat && !geo.current.off) { s.keys.add(c); loop(); }
    return true;
  }, (c) => s.keys.delete(c));

  return (
    <div class={`ct-sling${off ? ' off' : ''}`} ref={zone}
      onPointerDown={(e) => { if (s.id !== null || off) return; s.id = e.pointerId; s.sx = e.clientX; s.sy = e.clientY; capture(e); feel(null, 0, 1, 8); if (taps) aim(e); else pull(0, 0); }}
      onPointerMove={(e) => { if (e.pointerId !== s.id) return; if (taps) aim(e); else pull(e.clientX - s.sx, e.clientY - s.sy); }}
      onPointerUp={(e) => { if (e.pointerId !== s.id) return; if (taps) settle(); else launch(); }} onPointerCancel={(e) => { if (e.pointerId === s.id) rest(); }}>
      <svg class="ct-sling-art" width={w} height={h} aria-hidden="true">
        {up ? <path d={`M${ax - reach} ${ay}A${reach} ${reach} 0 0 0 ${ax + reach} ${ay}Z`} class="ct-sling-reach" /> : <circle cx={ax} cy={ay} r={reach} class="ct-sling-reach" />}
        <circle cx={ax} cy={ay} r={reach} class="ct-sling-power" ref={power} pathLength={1} stroke-dasharray="1" stroke-dashoffset="1" transform={`rotate(-90 ${ax} ${ay})`} />
        <circle cx={ax} cy={ay} r={reach * CANCEL} class="ct-sling-cancel" />
        <g ref={dots}>{Array.from({ length: DOTS }, (_, i) => <circle key={i} r="0" class="ct-sling-dot" />)}</g>
        <path ref={bands} class="ct-sling-band back" />
        {[-1, 1].map((k) => <circle key={k} cx={ax + k * post} cy={ay} r="11" class="ct-sling-post" />)}
      </svg>
      <div class="ct-sling-token" ref={token}><span><Bust char={player.char} color={player.color} mood="focus" /></span></div>
      <p class="ct-sling-tip display" ref={tip} aria-hidden="true" />
      <p class="ct-sling-label">{off ? spec.wait ?? 'Reloading' : taps ? (aimed ? 'Tap yourself to let go' : 'Tap where to pull back to') : spec.label ?? 'Pull back and let go'}{hasKeys() && !off && <><kbd class="ct-cap">Arrows</kbd><kbd class="ct-cap">Space</kbd></>}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ cut */

interface Line { x1: number; y1: number; x2: number; y2: number }

/** The part of a polygon on one side of the line (Sutherland–Hodgman against one edge). */
function side(shape: number[], l: Line, sign: 1 | -1): number[] {
  const out: number[] = [], n = shape.length / 2;
  const at = (x: number, y: number) => sign * ((l.x2 - l.x1) * (y - l.y1) - (l.y2 - l.y1) * (x - l.x1));
  for (let i = 0; i < n; i++) {
    const ax = shape[i * 2]!, ay = shape[i * 2 + 1]!, j = (i + 1) % n, bx = shape[j * 2]!, by = shape[j * 2 + 1]!, a = at(ax, ay), b = at(bx, by);
    if (a >= 0) out.push(ax, ay);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push(ax + (bx - ax) * t, ay + (by - ay) * t); }
  }
  return out;
}
const area = (p: number[]) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!; } return Math.abs(a) / 2; };
const poly = (p: number[]) => { let d = ''; for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${Math.round(p[i]!)} ${Math.round(p[i + 1]!)}`; return d ? `${d}Z` : ''; };
/** Breathing room around the 0..1000 board, so a cut can start outside the shape. */
const EDGE = 70;

export function Cut(p: WidgetProps<'cut'>) {
  const { spec } = p;
  const [root, w, h] = useSize<HTMLDivElement>();
  const board = useRef<SVGSVGElement>(null), holder = useRef<HTMLDivElement>(null);
  useTouchBlock(holder);
  const [line, setLine] = useState<Line | null>(null), [first, setFirst] = useState<[number, number] | null>(null);
  const [sent, mark] = useSent(spec.submitted);
  const was = useRef(spec.submitted), whole = useMemo(() => area(spec.shape), [spec.shape.join()]);
  const shapeKey = spec.shape.join();
  useEffect(() => { setLine(null); setFirst(null); }, [shapeKey]);
  useEffect(() => { if (was.current && !spec.submitted) setLine(null); was.current = spec.submitted; }, [spec.submitted]);
  const drag = useRef({ id: null as Holder, end: 2 as 1 | 2, x: 0, y: 0, fresh: false, drawn: false }).current;
  const wide = w > h * 1.1, size = Math.max(140, wide ? h - 8 : Math.min(w, h - 176));
  const a = line && side(spec.shape, line, 1), b = line && side(spec.shape, line, -1);
  const valid = !!a && !!b && Math.min(area(a), area(b)) > whole * 0.01;

  const toBoard = (e: PointerEvent): [number, number] => { const r = board.current!.getBoundingClientRect(), k = (1000 + EDGE * 2) / r.width; return [(e.clientX - r.left) * k - EDGE, (e.clientY - r.top) * k - EDGE]; };
  const down = (e: PointerEvent) => {
    if (drag.id !== null || sent) return;
    const [x, y] = toBoard(e), near = 60_000 / size; // about 26 px on screen
    capture(e, holder.current!);
    drag.id = e.pointerId; drag.x = x; drag.y = y; drag.fresh = drag.drawn = false;
    const d1 = line ? Math.hypot(x - line.x1, y - line.y1) : Infinity, d2 = line ? Math.hypot(x - line.x2, y - line.y2) : Infinity;
    if (Math.min(d1, d2) < near) drag.end = d1 < d2 ? 1 : 2; else { drag.end = 2; drag.fresh = true; }
    feel(null, 0, 1, 8);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== drag.id) return;
    const x = Math.round(clamp(toBoard(e)[0], -EDGE, 1000 + EDGE)), y = Math.round(clamp(toBoard(e)[1], -EDGE, 1000 + EDGE));
    if (drag.fresh) { if (Math.hypot(x - drag.x, y - drag.y) > 45) { drag.drawn = true; setFirst(null); setLine({ x1: Math.round(drag.x), y1: Math.round(drag.y), x2: x, y2: y }); } return; }
    setLine((l) => l && (drag.end === 1 ? { ...l, x1: x, y1: y } : { ...l, x2: x, y2: y }));
  };
  /** Two taps are a line too, and with a line on the board a tap moves its nearer end. */
  const tap = (x: number, y: number) => {
    if (line) setLine(Math.hypot(x - line.x1, y - line.y1) < Math.hypot(x - line.x2, y - line.y2) ? { ...line, x1: x, y1: y } : { ...line, x2: x, y2: y });
    else if (!first) setFirst([x, y]);
    else if (Math.hypot(x - first[0], y - first[1]) > 45) { setLine({ x1: first[0], y1: first[1], x2: x, y2: y }); setFirst(null); }
  };
  const drop = (e?: PointerEvent) => {
    if (drag.id === null || (e && e.pointerId !== drag.id)) return;
    drag.id = null; feel('ui_move', 0.4, 1, 6);
    if (drag.fresh && !drag.drawn && e?.type === 'pointerup') tap(Math.round(drag.x), Math.round(drag.y));
  };
  useLifted(drop);
  const submit = () => {
    if (!line || !valid || sent) return;
    feel('slice', 0.9, 1, 40);
    send({ k: 'cut', v: line });
    mark();
  };
  useLastCall(p, submit);
  useKeys((c, e) => {
    if (c === 'Enter') { if (!e.repeat) submit(); return true; }
    if (!c.startsWith('Arrow') || sent) return false;
    const m = e.shiftKey ? 3 : 14;
    setFirst(null);
    setLine((l) => {
      if (!l) return { x1: 500, y1: -20, x2: 500, y2: 1020 };
      if (c === 'ArrowLeft' || c === 'ArrowRight') { const d = c === 'ArrowLeft' ? -m : m; return { ...l, x1: l.x1 + d, x2: l.x2 + d }; }
      // Up and down turn the cut around its middle.
      const t = (c === 'ArrowUp' ? -1 : 1) * m * 0.0022, cx = (l.x1 + l.x2) / 2, cy = (l.y1 + l.y2) / 2, cos = Math.cos(t), sin = Math.sin(t);
      const r = (x: number, y: number): [number, number] => [Math.round(cx + (x - cx) * cos - (y - cy) * sin), Math.round(cy + (x - cx) * sin + (y - cy) * cos)];
      const [x1, y1] = r(l.x1, l.y1), [x2, y2] = r(l.x2, l.y2);
      return { x1, y1, x2, y2 };
    });
    return true;
  });

  const prompt = spec.prompt && <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>;
  const len = line ? Math.max(1, Math.hypot(line.x2 - line.x1, line.y2 - line.y1)) : 1, ex = line ? ((line.x2 - line.x1) / len) * 2400 : 0, ey = line ? ((line.y2 - line.y1) / len) * 2400 : 0;
  // The halves drift apart a little, which shows at a glance that there really are two.
  const gx = valid ? (-(line!.y2 - line!.y1) / len) * (sent ? 34 : 7) : 0, gy = valid ? ((line!.x2 - line!.x1) / len) * (sent ? 34 : 7) : 0;
  return (
    <div class={`ct-cut${wide ? ' side' : ''}`} ref={root} style={{ '--two': accents(p.field)[0] } as CSSProperties}>
      {!wide && prompt}
      <div class="ct-board" ref={holder} style={{ width: `${size}px`, height: `${size}px` }} onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        <svg ref={board} viewBox={`${-EDGE} ${-EDGE} ${1000 + EDGE * 2} ${1000 + EDGE * 2}`} role="img" aria-label="The shape to cut">
          {valid ? <><path d={poly(a!)} class="ct-piece one" style={{ transform: `translate(${gx}px, ${gy}px)` }} /><path d={poly(b!)} class="ct-piece two" style={{ transform: `translate(${-gx}px, ${-gy}px)` }} /></> : <path d={poly(spec.shape)} class="ct-piece one" />}
          {first && <circle cx={first[0]} cy={first[1]} r="38" class="ct-cut-grip" />}
          {line && <>
            <path d={`M${line.x1 - ex} ${line.y1 - ey}L${line.x2 + ex} ${line.y2 + ey}`} class="ct-cut-far" />
            {!sent && <><path d={`M${line.x1} ${line.y1}L${line.x2} ${line.y2}`} class="ct-cut-line" /><circle cx={line.x1} cy={line.y1} r="38" class="ct-cut-grip" /><circle cx={line.x2} cy={line.y2} r="38" class="ct-cut-grip" /></>}
          </>}
        </svg>
      </div>
      <div class="ct-cut-tools">
        {wide && prompt}
        {sent ? <Done>Cut.</Done> : <>
          <p class="ct-hint" role="status">{first ? 'Now tap the other side.' : !line ? 'Draw a line right across the shape, or tap two points.' : valid ? 'Drag or tap to fine-tune.' : 'The line has to go through the shape.'}</p>
          <Button color="yellow" wide disabled={!valid} sound={null} onPress={submit}>Cut</Button>
        </>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ order */

export function Order(p: WidgetProps<'order'>) {
  const { spec } = p, n = spec.items.length;
  const [ids, setIds] = useState(() => spec.items.map((i) => i.id));
  const [sent, mark] = useSent(spec.submitted);
  const [say, setSay] = useState('');
  const touched = useRef(false);
  // Keep the player's order when the same items come again; otherwise start over.
  const all = spec.items.map((i) => i.id).join('|');
  const order = ids.length === n && ids.every((id) => spec.items.some((i) => i.id === id)) ? ids : spec.items.map((i) => i.id);
  useEffect(() => { if (order !== ids) setIds(order); }, [all]);
  const [box, , h] = useSize<HTMLDivElement>();
  const row = clamp(Math.floor(h / Math.max(1, n)), 44, 76);
  const rows = useRef(new Map<string, HTMLElement>()).current;
  const drag = useRef({ id: null as Holder, item: '', y0: 0, from: 0, moved: false }).current;
  const [lifted, setLifted] = useState(''), [held, setHeld] = useState('');
  const latest = useRef(order);
  latest.current = order;

  const shift = (item: string, to: number) => {
    const o = latest.current, i = o.indexOf(item);
    to = clamp(to, 0, n - 1);
    if (i === to || i < 0) return;
    const next = o.filter((x) => x !== item);
    next.splice(to, 0, item);
    touched.current = true;
    latest.current = next;
    setIds(next);
    vibrate([6]); audio.sfx('ui_move', { vol: 0.3, rate: 0.9 + to * 0.06 });
    setSay(`${spec.items.find((x) => x.id === item)?.label}, ${to + 1} of ${n}`);
  };
  const place = (y: number) => { const el = rows.get(drag.item); if (el) el.style.transform = `translateY(${clamp(y, -8, (n - 1) * row + 8)}px) scale(1.03)`; };
  const down = (e: PointerEvent, item: string) => {
    if (drag.id !== null || sent) return;
    capture(e);
    drag.id = e.pointerId; drag.item = item; drag.y0 = e.clientY; drag.from = latest.current.indexOf(item) * row; drag.moved = false;
    setLifted(item);
    feel('ui_tap', 0.4, 1.1, 10);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== drag.id) return;
    const y = drag.from + e.clientY - drag.y0;
    if (Math.abs(e.clientY - drag.y0) > 10) drag.moved = true;
    place(y);
    shift(drag.item, Math.round(y / row));
  };
  /** Without dragging: tap a row, then the place it goes to. */
  const tap = (item: string) => {
    if (sent) return;
    if (held && held !== item) shift(held, latest.current.indexOf(item));
    setHeld(held ? '' : item);
    if (!held) setSay(`${spec.items.find((x) => x.id === item)?.label} picked up. Tap its new place.`);
  };
  const drop = (e?: PointerEvent) => {
    if (drag.id === null || (e && e.pointerId !== drag.id)) return;
    drag.id = null; setLifted(''); feel('place', 0.4, 1, 8);
    if (drag.moved) setHeld(''); else if (e?.type === 'pointerup') tap(drag.item);
  };
  useLifted(drop);
  const submit = () => { if (sent) return; feel('answer_lock', 0.8, 1, 24); send({ k: 'order', v: latest.current }); mark(); };
  useLastCall(p, () => { if (touched.current) submit(); });
  useKeys((c, e) => { if (c !== 'Enter') return false; if (!e.repeat) submit(); return true; });

  return (
    <div class={`ct-order${sent ? ' locked' : ''}`}>
      <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{held && !sent ? 'Now tap its new place.' : spec.prompt}</p>
      <div class="ct-rows" ref={box}>
        <ol style={{ height: `${row * n}px` }} role="list">
          {order.map((_, i) => <span key={i} class="ct-rank display" aria-hidden="true" style={{ transform: `translateY(${i * row}px)`, height: `${row}px` }}>{i + 1}</span>)}
          {spec.items.map((it) => {
            const i = order.indexOf(it.id);
            return (
              <li key={it.id} class={`ct-row${lifted === it.id ? ' up' : ''}${held === it.id ? ' is-held' : ''}`} ref={(el) => { if (el) rows.set(it.id, el); else rows.delete(it.id); }} style={lifted === it.id && drag.id !== null ? { height: `${row}px` } : { height: `${row}px`, transform: `translateY(${i * row}px)` }}>
                <button type="button" disabled={sent} aria-label={`${it.label}, position ${i + 1} of ${n}. ${hasKeys() ? 'Move it with the up and down arrows' : 'Tap it, then tap its new place'}.`}
                  onClick={(e) => { if (e.detail === 0) tap(it.id); }}
                  onPointerDown={(e) => down(e, it.id)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d && !sent) { e.preventDefault(); shift(it.id, latest.current.indexOf(it.id) + d); } else if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); submit(); } }}>
                  {it.icon && <Icon name={it.icon} />}<b>{it.label}</b><i class="ct-grip" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <span class="sr" role="status">{say}</span>
      {sent ? <Done>Sent.</Done> : <Button color="yellow" wide sound={null} onPress={submit}>Send</Button>}
    </div>
  );
}
