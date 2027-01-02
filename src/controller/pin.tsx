/** Map with one pin. First tap places it roughly and zooms in; further taps, drags or arrow keys make it exact. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { Tap } from '@/engine/device';
import { clamp } from '@/shared/math';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { calm, capture, feel, send, useKeys, useLastCall, useLifted, useSent, useSize, useTouchBlock, type WidgetProps } from './core';
import { Done } from './forms';
import { Icon } from './icons';

interface Art { land: Path2D; borders: Path2D }
let world: Promise<Art> | null = null;
/** The map is ~15 KB of outlines, so it is fetched only by games that need it. Paths are 1000 wide, 500 high. */
const loadWorld = () => (world ??= import('@/content/worldMap').then((m) => { const land = new Path2D(), borders = new Path2D(); m.worldPath(land, 0, 0, 1000, 500); m.worldBorders(borders, 0, 0, 1000, 500); return { land, borders }; }));

const SEA = '#2a2347', LAND = '#f6f7ff', LINE = '#a9aed2', INK = '#17122b';
const FINE_ZOOM = 4, MAX_ZOOM = 16;

export function Pin(p: WidgetProps<'pin'>) {
  const { spec, player } = p, aspect = spec.aspect > 0 ? spec.aspect : 2;
  const [box, w, h] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null), marker = useRef<HTMLDivElement>(null);
  useTouchBlock(box);
  const [sent, mark] = useSent(spec.submitted);
  const [placed, setPlaced] = useState(!!spec.pinned);
  const [zoomed, setZoomed] = useState(false);
  const art = useRef<Art | null>(null);
  /** Map position in the middle of the view, zoom (1 = whole map fits) and the pin, all 0..1. */
  const v = useRef({ cx: 0.5, cy: 0.5, z: 1, pin: spec.pinned ? { ...spec.pinned } : null as { x: number; y: number } | null, raf: 0 }).current;
  const g = useRef({ w, h, dpr: 1 });
  g.current = { w, h, dpr: Math.min(2, window.devicePixelRatio || 1) };
  const fingers = useRef(new Map<number, { x: number; y: number }>()).current;
  const hand = useRef({ mode: '' as '' | 'pan' | 'pin' | 'pinch', x: 0, y: 0, t: 0, moved: 0, dist: 0, lift: 0, ox: 0, oy: 0, fx: 0, fy: 0 }).current;

  const mapSize = () => { const { w, h } = g.current, bw = Math.min(w, h * aspect) * v.z; return [bw, bw / aspect] as const; };
  const toScreen = (x: number, y: number) => { const [mw, mh] = mapSize(); return [g.current.w / 2 + (x - v.cx) * mw, g.current.h / 2 + (y - v.cy) * mh] as const; };
  const toMap = (sx: number, sy: number) => { const [mw, mh] = mapSize(); return [v.cx + (sx - g.current.w / 2) / mw, v.cy + (sy - g.current.h / 2) / mh] as const; };
  /** No empty margins beyond what the shape of the screen forces. */
  const settle = () => {
    const [mw, mh] = mapSize(), hx = Math.min(0.5, g.current.w / 2 / mw), hy = Math.min(0.5, g.current.h / 2 / mh);
    v.cx = clamp(v.cx, hx, 1 - hx); v.cy = clamp(v.cy, hy, 1 - hy);
  };
  const paint = () => {
    v.raf = 0;
    const c = canvas.current, { w, h, dpr } = g.current;
    if (!c || !w) return;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    settle();
    const q = c.getContext('2d')!, [mw, mh] = mapSize(), ox = w / 2 - v.cx * mw, oy = h / 2 - v.cy * mh;
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.fillStyle = SEA; q.fillRect(0, 0, W, H);
    if (spec.picture === 'world') {
      if (art.current) {
        const k = (mw / 1000) * dpr;
        // A few lines of latitude and longitude help the eye while there is only sea around.
        q.setTransform(dpr, 0, 0, dpr, 0, 0);
        q.strokeStyle = '#3b3264'; q.lineWidth = 1; q.beginPath();
        const cell = mw / 12;
        for (let x = ox % cell; x < w; x += cell) { q.moveTo(x, 0); q.lineTo(x, h); }
        for (let y = oy % cell; y < h; y += cell) { q.moveTo(0, y); q.lineTo(w, y); }
        q.stroke();
        q.setTransform(k, 0, 0, k, ox * dpr, oy * dpr);
        q.fillStyle = LAND; q.fill(art.current.land, 'evenodd');
        if (v.z > 1.6) { q.strokeStyle = LINE; q.lineWidth = Math.min(1.4, 0.4 + v.z * 0.12) * dpr / k; q.lineJoin = 'round'; q.stroke(art.current.borders); }
      }
    } else {
      q.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
      const cols = 10, rows = Math.max(1, Math.round(cols / aspect)), cw = mw / cols, ch = mh / rows;
      q.fillStyle = LAND; q.fillRect(0, 0, mw, mh);
      q.fillStyle = '#dfe2f5';
      for (let y = 0; y < rows; y++) for (let x = y % 2; x < cols; x += 2) q.fillRect(x * cw, y * ch, cw, ch);
      if (cw > 26) { q.fillStyle = '#453c6b'; q.font = `700 ${clamp(cw * 0.26, 11, 26)}px Gabarito, sans-serif`; q.textBaseline = 'top'; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) q.fillText(`${'ABCDEFGHIJ'[x]}${y + 1}`, x * cw + 5, y * ch + 4); }
      q.strokeStyle = INK; q.lineWidth = 3; q.strokeRect(0, 0, mw, mh);
    }
    if (marker.current && v.pin) { const [x, y] = toScreen(v.pin.x, v.pin.y); marker.current.style.transform = `translate(${x}px, ${y}px)`; }
  };
  const redraw = () => { if (!v.raf) v.raf = requestAnimationFrame(paint); };
  useLayoutEffect(() => { paint(); }, [w, h, placed, aspect]);
  useEffect(() => {
    if (spec.picture === 'world') void loadWorld().then((a) => { art.current = a; redraw(); }).catch(() => { world = null; });
    return () => cancelAnimationFrame(v.raf);
  }, [spec.picture]);
  // The game may move the pin (or take it away for the next round) as long as nobody is dragging it.
  useEffect(() => { if (hand.mode || (!spec.pinned && !sent)) return; v.pin = spec.pinned ? { ...spec.pinned } : v.pin; if (spec.pinned) setPlaced(true); redraw(); }, [spec.pinned?.x, spec.pinned?.y]);
  const was = useRef(spec.submitted);
  useEffect(() => { if (was.current && !spec.submitted) { v.pin = null; v.z = 1; v.cx = v.cy = 0.5; setPlaced(false); setZoomed(false); redraw(); } was.current = spec.submitted; }, [spec.submitted]);

  const zoomAt = (z: number, sx: number, sy: number) => { const [mx, my] = toMap(sx, sy); v.z = clamp(z, 1, MAX_ZOOM); const [mw, mh] = mapSize(); v.cx = mx - (sx - g.current.w / 2) / mw; v.cy = my - (sy - g.current.h / 2) / mh; setZoomed(v.z > 1.05); redraw(); };
  /** Glides to a zoom and centre. */
  const fly = (z: number, cx: number, cy: number) => {
    setZoomed(z > 1.05);
    if (calm()) { v.z = z; v.cx = cx; v.cy = cy; redraw(); return; }
    const a = { z: v.z, cx: v.cx, cy: v.cy }, t0 = performance.now();
    const step = (now: number) => {
      if (hand.mode || !canvas.current) return;
      const t = Math.min(1, (now - t0) / 380), e = 1 - (1 - t) ** 3;
      v.z = a.z * (z / a.z) ** e; v.cx = a.cx + (cx - a.cx) * e; v.cy = a.cy + (cy - a.cy) * e;
      paint();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const tell = () => { if (v.pin) send({ k: 'pin', v: { x: +v.pin.x.toFixed(4), y: +v.pin.y.toFixed(4) }, final: false }); };
  const drop = (x: number, y: number) => {
    v.pin = { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
    setPlaced(true);
    feel('place', 0.6, 1, 16);
    if (!calm()) marker.current?.firstElementChild?.animate([{ transform: 'translateY(-40px)', opacity: 0.2 }, { transform: 'translateY(0) scale(1.12,.86)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 260 });
    if (v.z < 2) fly(FINE_ZOOM, v.pin.x, v.pin.y); else redraw();
    tell();
  };

  const local = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  /** While dragged the pin rises above the finger, so its tip stays visible. */
  const dragPin = () => {
    hand.lift = Math.min(1, hand.lift + 0.14);
    const [x, y] = toMap(hand.fx + hand.ox * (1 - hand.lift), hand.fy + hand.oy * (1 - hand.lift) - 46 * hand.lift);
    v.pin = { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
    paint();
    if (hand.mode === 'pin' && hand.lift < 1) requestAnimationFrame(() => { if (hand.mode === 'pin') dragPin(); });
  };
  const down = (e: PointerEvent) => {
    if (sent || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const q = local(e);
    capture(e, canvas.current!);
    audio.unlock();
    fingers.set(e.pointerId, q);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()] as [typeof q, typeof q]; hand.mode = 'pinch'; hand.dist = Math.hypot(a.x - b.x, a.y - b.y) || 1; hand.x = (a.x + b.x) / 2; hand.y = (a.y + b.y) / 2; hand.moved = 99; return; }
    if (fingers.size > 2) return;
    Object.assign(hand, { mode: 'pan', x: q.x, y: q.y, fx: q.x, fy: q.y, t: performance.now(), moved: 0 });
    if (v.pin) { const [px, py] = toScreen(v.pin.x, v.pin.y); if (Math.abs(q.x - px) < 30 && q.y > py - 66 && q.y < py + 20) { hand.mode = 'pin'; hand.lift = 0; hand.ox = px - q.x; hand.oy = py - q.y; } }
  };
  const move = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId)) return;
    const q = local(e);
    fingers.set(e.pointerId, q);
    if (hand.mode === 'pinch') {
      const [a, b] = [...fingers.values()] as [typeof q, typeof q], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [mw, mh] = mapSize();
      v.cx -= (mx - hand.x) / mw; v.cy -= (my - hand.y) / mh;
      zoomAt(v.z * (d / hand.dist), mx, my);
      hand.dist = d; hand.x = mx; hand.y = my;
      return;
    }
    hand.moved = Math.max(hand.moved, Math.hypot(q.x - hand.fx, q.y - hand.fy) + (hand.mode === 'pin' ? hand.moved : 0));
    if (hand.mode === 'pin') { if (hand.moved < 5) return; hand.fx = q.x; hand.fy = q.y; hand.moved = 99; dragPin(); return; }
    if (hand.moved < 8) return;
    const [mw, mh] = mapSize();
    v.cx -= (q.x - hand.x) / mw; v.cy -= (q.y - hand.y) / mh; hand.x = q.x; hand.y = q.y;
    redraw();
  };
  const up = (e: PointerEvent) => {
    const q = fingers.get(e.pointerId);
    if (!q || !fingers.delete(e.pointerId)) return;
    if (hand.mode === 'pinch') { const rest = [...fingers.values()][0]; if (rest) { hand.mode = 'pan'; hand.x = rest.x; hand.y = rest.y; } else hand.mode = ''; return; }
    const mode = hand.mode;
    hand.mode = '';
    if (e.type === 'pointercancel') return;
    if (hand.moved < 8) { const [x, y] = toMap(q.x, q.y); if (x >= 0 && x <= 1 && y >= 0 && y <= 1) drop(x, y); } else if (mode === 'pin') { feel('place', 0.5, 1, 10); tell(); }
  };
  useLifted(() => { if (!fingers.size) return; fingers.clear(); const mode = hand.mode; hand.mode = ''; if (mode === 'pin') tell(); });
  const submit = () => {
    if (!v.pin || sent) return;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'pin', v: { x: +v.pin.x.toFixed(4), y: +v.pin.y.toFixed(4) }, final: true });
    mark();
  };
  useLastCall(p, submit);
  const nudgeTimer = useRef(0);
  useKeys((c, e) => {
    if (c === 'Enter') { if (!e.repeat) submit(); return true; }
    if (sent) return false;
    if (c === 'Equal' || c === 'NumpadAdd') { zoomAt(v.z * 1.4, w / 2, h / 2); return true; }
    if (c === 'Minus' || c === 'NumpadSubtract') { zoomAt(v.z / 1.4, w / 2, h / 2); return true; }
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[c];
    if (!d) return false;
    const [mw, mh] = mapSize(), s = e.shiftKey ? 24 : 6;
    if (!v.pin) { v.pin = { x: v.cx, y: v.cy }; setPlaced(true); }
    v.pin = { x: clamp(v.pin.x + (d[0] * s) / mw, 0, 1), y: clamp(v.pin.y + (d[1] * s) / mh, 0, 1) };
    const [x, y] = toScreen(v.pin.x, v.pin.y);
    if (x < 30 || x > w - 30) v.cx = v.pin.x;
    if (y < 60 || y > h - 20) v.cy = v.pin.y;
    redraw();
    clearTimeout(nudgeTimer.current); nudgeTimer.current = window.setTimeout(tell, 180);
    return true;
  });
  useEffect(() => () => clearTimeout(nudgeTimer.current), []);

  return (
    <div class={`ct-pin${sent ? ' locked' : ''}`}>
      <p class="ct-prompt m">{spec.prompt}</p>
      <div class="ct-map" ref={box}>
        <canvas ref={canvas} role="img" aria-label={spec.picture === 'world' ? 'World map' : 'Grid map'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onWheel={(e) => { e.preventDefault(); if (sent) return; const q = local(e as unknown as PointerEvent); zoomAt(v.z * Math.exp(-e.deltaY * 0.0016), q.x, q.y); }} />
        <div class="ct-marker" ref={marker} hidden={!placed} aria-hidden="true"><span><svg viewBox="0 0 60 74"><path d="M30 71C14 50 5 40 5 27a25 25 0 0 1 50 0c0 13-9 23-25 44z" fill={player.color} stroke={INK} stroke-width="5" stroke-linejoin="round" /></svg><Shape shape={player.shape} /></span></div>
        {!sent && <div class="ct-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => { feel('ui_tap', 0.3); const q = v.pin ? toScreen(v.pin.x, v.pin.y) : [w / 2, h / 2] as const; zoomAt(v.z * 1.7, clamp(q[0], 0, w), clamp(q[1], 0, h)); }}><Icon name="plus" /></button>
          <button type="button" aria-label="Zoom out" disabled={!zoomed} onClick={() => { feel('ui_tap', 0.3); if (v.z < 2.2) fly(1, 0.5, 0.5); else zoomAt(v.z / 1.7, w / 2, h / 2); }}><Icon name="minus" /></button>
        </div>}
      </div>
      {sent ? <Done>Locked in.</Done> : <>
        <p class="ct-hint" role="status">{placed ? `${Tap()} again or drag the pin to fine-tune.` : `${Tap()} the map to drop your pin.`}</p>
        <Button color="yellow" wide disabled={!placed} sound={null} onPress={submit}>Lock in</Button>
      </>}
    </div>
  );
}
