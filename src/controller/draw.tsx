/** Sketch pad. The canvas is only touched when something changes, and only where the pen is while drawing. */
import type { CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hasKeys } from '@/engine/device';
import type { Stroke } from '@/shared/types';
import { Button } from '@/ui/Button';
import { luminance, textOn } from '@/ui/color';
import { capture, feel, type Holder, keepDraft, onScreen, readDraft, send, useKeys, useLastCall, useLifted, useSent, useSize, useTouchBlock, type WidgetProps } from './core';
import { Done } from './forms';
import { Icon } from './icons';
import { paintStrokes, thin } from './ink';
import { Caps } from './look';

const COLORS = ['#17122b', '#ff4438', '#ff8b2b', '#ffd60a', '#35d07f', '#3d5bff', '#f53d9b', '#8a5a33'];
/** Pen widths on the 0..1000 paper. */
const SIZES = [9, 20, 46];
const COLOR_NAMES: Record<string, string> = { '#17122b': 'Ink', '#ff4438': 'Red', '#ff8b2b': 'Orange', '#ffd60a': 'Yellow', '#35d07f': 'Green', '#3d5bff': 'Blue', '#f53d9b': 'Pink', '#8a5a33': 'Brown' };
/** How often a live drawing sends the piece drawn since the last time. */
const CHUNK_MS = 260;
/** Without a mouse: how fast the arrow keys move the tip, in paper units a second. */
const TIP_SPEED = 430;
/** Points per stroke the server accepts, minus some air; longer lines continue as a new stroke. */
const MAX_POINTS = 560;

export function Draw(p: WidgetProps<'draw'>) {
  const { spec } = p, colors = spec.colors?.length ? spec.colors : COLORS;
  const [root, w, h] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null), paper = useRef<HTMLDivElement>(null);
  useTouchBlock(paper);
  const [color, setColor] = useState(colors[0]!);
  const [width, setWidth] = useState(SIZES[1]!);
  const [ask, setAsk] = useState(false);
  const [sent, mark] = useSent(spec.submitted);
  const skip = !spec.live && spec.skip, [passed, setPassed] = useState(false); // passed: nothing to draw
  const max = spec.maxStrokes ?? 160;
  // Finished strokes with the number of pieces each was streamed in, so undo can take all of them back.
  const [done] = useState<{ s: Stroke; parts: number }[]>(() => (readDraft<Stroke[]>(p) ?? []).map((s) => ({ s, parts: 0 })));
  const [count, setCount] = useState(done.length);
  useEffect(() => keepDraft(p, !spec.live && !spec.submitted && count > 0 && done.map((d) => d.s)), [count, spec.submitted]); // what is live is sent already
  // Who holds the pen: a finger or the mouse, Space, or nobody. While a big clear is on its way nobody can take it.
  const pen = useRef({ id: null as Holder | 'key' | 'wait', raw: [] as number[], sentTo: 0, parts: 0, at: 0, left: 0, top: 0, k: 1, c: '', w: 0 }).current;
  const back = useRef<HTMLCanvasElement | null>(null); // everything finished, to redraw without re-tracing it all

  const wide = w > h * 1.1;
  // Eight inks get two rows and real gaps as long as the paper stays as wide as the phone; on a small one they share a row.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, head = wide ? 0 : 2.75 * rem;
  const few = !spec.live && max < 12; // then the strokes are counted from the start, on a line of their own
  const rows = (perRow: number) => Math.ceil(colors.length / perRow), toolsFor = (perRow: number, gap: number) => (spec.live ? 2.1 : few ? 6.4 : 4.6) * rem + 3.75 * rem + (colors.length < 2 ? 0 : rows(perRow) * 3.25 * rem + (rows(perRow) - 1) * gap * rem + 0.5 * rem);
  // With a single ink there is nothing to choose, and a big key with a tick on it looks like the way to hand in. Only the line counts then, so the pens go too.
  const one = colors.length < 2;
  const roomy = colors.length <= 5 || h - head - toolsFor(4, 0.75) >= w, perRow = colors.length <= 5 ? colors.length : roomy ? 4 : 8;
  const tools = wide ? 0 : toolsFor(perRow, roomy ? 0.75 : 0.35);
  const size = Math.max(120, Math.floor(wide ? Math.min(h - 4, w * 0.62) : Math.min(w, h - tools - head)));
  const dark = luminance(colors[0]!) > 0.45; // chalk colours need a dark sheet
  const res = Math.round(size * Math.min(2, window.devicePixelRatio || 1));

  /** Rebuilds the sheet of finished strokes and shows it. */
  const repaint = () => {
    const c = canvas.current;
    if (!c || !w) return;
    const b = (back.current ??= document.createElement('canvas'));
    if (c.width !== res) { c.width = c.height = res; }
    b.width = b.height = res;
    const g = b.getContext('2d')!;
    paintStrokes(g, spec.under ?? [], 0, 0, res);
    paintStrokes(g, done.map((d) => d.s), 0, 0, res);
    show();
  };
  const show = () => { const g = canvas.current!.getContext('2d')!; g.clearRect(0, 0, res, res); g.drawImage(back.current!, 0, 0); };
  const under = JSON.stringify(spec.under ?? null);
  useLayoutEffect(repaint, [res, under, w > 0]);

  // A reopened pad (submitted went back to false) starts with an empty sheet.
  const was = useRef(spec.submitted);
  useEffect(() => { if (was.current && !spec.submitted) { done.length = 0; setCount(0); repaint(); } was.current = spec.submitted; }, [spec.submitted]);

  /** Live mode: hands over what was drawn since the last piece; pieces share a point so they join up. */
  const flush = (end: boolean) => {
    if (!spec.live) return;
    const n = pen.raw.length;
    if (n - pen.sentTo < 4 && !(end && pen.parts === 0)) return;
    const piece = thin(pen.raw.slice(Math.max(0, pen.sentTo - 2)));
    send({ k: 'stroke', v: { c: pen.c, w: pen.w, p: piece.length < 2 ? pen.raw.slice(0, 2).map(Math.round) : piece } });
    pen.sentTo = n; pen.parts++; pen.at = performance.now();
  };
  const used = () => (spec.live ? done.reduce((a, d) => a + d.parts, 0) : done.length);

  const down = (e: PointerEvent) => {
    if (pen.id !== null || sent || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (used() >= max) { feel('ui_error', 0.5, 1, 30); return; }
    const b = canvas.current!.getBoundingClientRect();
    capture(e);
    tip.current!.hidden = true;
    begin(e.pointerId, e.clientX, e.clientY, { left: b.left, top: b.top, k: 1000 / b.width });
  };
  const begin = (id: number | 'key', x: number, y: number, from: { left: number; top: number; k: number }) => {
    feel('pencil', 0.25, 1, 0);
    Object.assign(pen, { id, raw: [], sentTo: 0, parts: 0, at: performance.now(), ...from, c: color, w: width });
    add(x, y);
    setAsk(false);
  };
  /** Appends a point and inks the newest bit of curve right away. */
  const add = (cx: number, cy: number) => {
    const r = pen.raw, x = Math.min(1040, Math.max(-40, (cx - pen.left) * pen.k)), y = Math.min(1040, Math.max(-40, (cy - pen.top) * pen.k)), n = r.length;
    if (n && Math.hypot(x - r[n - 2]!, y - r[n - 1]!) < 3.5) return;
    r.push(x, y);
    const g = canvas.current!.getContext('2d')!, k = res / 1000;
    g.strokeStyle = pen.c; g.lineWidth = pen.w * k; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (n < 2) { g.moveTo(x * k, y * k); g.lineTo(x * k + 0.01, y * k); }
    else if (n < 4) { g.moveTo(r[0]! * k, r[1]! * k); g.lineTo(((r[0]! + x) / 2) * k, ((r[1]! + y) / 2) * k); }
    else {
      const ax = r[n - 4]!, ay = r[n - 3]!, bx = r[n - 2]!, by = r[n - 1]!;
      g.moveTo(((ax + bx) / 2) * k, ((ay + by) / 2) * k);
      g.quadraticCurveTo(bx * k, by * k, ((bx + x) / 2) * k, ((by + y) / 2) * k);
    }
    g.stroke();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pen.id) return;
    // Browsers bundle touch samples per frame; unpacking them keeps fast curves round.
    const all = e.getCoalescedEvents?.() ?? [];
    if (all.length) for (const q of all) add(q.clientX, q.clientY); else add(e.clientX, e.clientY);
    along(e.clientX, e.clientY);
  };
  /** The line has got longer: hand over a piece, or go on with a new stroke before this one is too long. */
  const along = (x: number, y: number) => {
    const id = pen.id;
    if (pen.raw.length > MAX_POINTS * 2) { finish(); Object.assign(pen, { id, raw: [], sentTo: 0, parts: 0, at: performance.now() }); add(x, y); }
    else if (spec.live && performance.now() - pen.at > CHUNK_MS) flush(false);
  };
  const finish = () => {
    if (pen.id === null || pen.id === 'wait') return;
    pen.id = null;
    flush(true);
    const p = thin(pen.raw);
    done.push({ s: { c: pen.c, w: pen.w, p: p.length < 2 ? pen.raw.slice(0, 2).map(Math.round) : p }, parts: pen.parts });
    paintStrokes(back.current!.getContext('2d')!, [done[done.length - 1]!.s], 0, 0, res);
    show(); // what stays on the sheet is exactly what will be sent
    setCount(done.length);
  };
  const up = (e: PointerEvent) => { if (e.pointerId === pen.id) finish(); }; // a resting palm lifting off must not end the line
  useEffect(() => { const f = () => { held.clear(); finish(); }; addEventListener('blur', f); return () => { held.clear(); removeEventListener('blur', f); }; }, []);

  useLifted(() => { if (typeof pen.id === 'number') finish(); });

  // The arrow keys carry the tip around, Space puts it down.
  const tip = useRef<HTMLElement>(null), held = useRef(new Set<string>()).current, at = useRef({ x: 500, y: 500, t: 0 }).current;
  const place = () => { const el = tip.current; if (el) { el.hidden = false; el.style.left = `${at.x / 10}%`; el.style.top = `${at.y / 10}%`; } };
  const steer = (now: number) => {
    const dx = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft')), dy = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp')), l = Math.hypot(dx, dy) || 1, d = (Math.min(50, now - at.t) / 1000) * TIP_SPEED;
    at.t = now;
    if (!held.size || !canvas.current) return;
    at.x = Math.min(1000, Math.max(0, at.x + (dx / l) * d)); at.y = Math.min(1000, Math.max(0, at.y + (dy / l) * d));
    place();
    if (pen.id === 'key') { add(at.x, at.y); along(at.x, at.y); }
    requestAnimationFrame(steer);
  };
  const tipKey = (c: string, e: KeyboardEvent): boolean => {
    if (sent || (c !== 'Space' && !c.startsWith('Arrow'))) return false;
    if (e.repeat) return true;
    if (c === 'Space') { place(); if (pen.id === null) { if (used() >= max) feel('ui_error', 0.5, 1, 30); else begin('key', at.x, at.y, { left: 0, top: 0, k: 1 }); } return true; }
    if (!held.size) { at.t = performance.now(); requestAnimationFrame(steer); }
    held.add(c);
    return true;
  };

  const takeBack = (n: number) => {
    let parts = 0;
    for (let i = 0; i < n && done.length; i++) parts += done.pop()!.parts;
    setCount(done.length); repaint();
    if (!spec.live) return;
    // One undo per streamed piece. The server drops floods, so a big clear is paced and the pen waits for it.
    const pump = () => {
      for (let i = 0; i < 30 && parts > 0; i++, parts--) send({ k: 'undo' });
      pen.id = parts > 0 ? 'wait' : null;
      if (parts > 0) setTimeout(pump, 260);
    };
    pump();
  };
  const undo = () => { if (!done.length || sent) return; feel('eraser', 0.4); takeBack(1); };
  const clear = () => {
    if (!done.length || sent) return;
    if (!ask) { feel('ui_tap', 0.5); setAsk(true); return; }
    feel('eraser', 0.8, 0.8, 24); takeBack(done.length); setAsk(false);
  };
  useEffect(() => { if (!ask) return; const id = setTimeout(() => setAsk(false), 3000); return () => clearTimeout(id); }, [ask]);
  const submit = () => {
    if (sent || spec.live) return;
    finish();
    if (!done.length) return;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'draw', v: done.map((d) => d.s) });
    mark();
  };
  const pass = () => { if (sent || done.length || pen.id !== null) return; feel('ui_tap', 0.8, 1, 18); send({ k: 'draw', v: [] }); setPassed(true); mark(); };
  useLastCall(p, submit);
  useKeys((c, e) => { if (tipKey(c, e)) return true; if (c === 'KeyZ' || c === 'Backspace') { if (!e.repeat) undo(); return true; } if (c === 'Enter' && !e.repeat) { submit(); return true; } const n = /^Digit([1-9])$/.exec(c), k = n && colors[Number(n[1]) - 1]; if (k) { setColor(k); return true; } return false; }, (c) => { held.delete(c); if (c === 'Space' && pen.id === 'key') finish(); });

  const left = max - used();
  return (
    <div class={`ct-draw${wide ? ' side' : ''}`} ref={root}>
      <p class={`ct-prompt ct-draw-prompt ${spec.prompt.length < 26 ? 'm' : 's'}`}>{spec.prompt}</p>
      <div class={`ct-paper${dark ? ' board' : ''}`} ref={paper} style={{ width: `${size}px`, height: `${size}px` }}>
        <canvas ref={canvas} role="img" aria-label="Your drawing" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {!count && !sent && !spec.under?.length && <span class="ct-paper-hint" aria-hidden="true">Draw here{hasKeys() && <small>or <Caps keys={['Arrows', 'Space']} /></small>}</span>}
        <i class="ct-tip" ref={tip} hidden style={{ '--c': color } as CSSProperties} />
        {sent && !passed && <span class="ct-stamp display">Sent</span>}
      </div>
      {sent ? <div class="ct-draw-tools"><Done>{passed ? 'Good as it is.' : 'Hung up.'}</Done></div> : (
        <div class="ct-draw-tools">
          {!one && <div class={`ct-inks${wide ? (h < 20 * rem ? ' tight' : '') : roomy ? '' : ' tight'}`} role="group" aria-label="Colour" style={{ '--n': perRow, '--m': colors.length <= 5 || h < 20 * rem ? colors.length : 4 } as CSSProperties}>
            {colors.map((c, i) => <button type="button" key={c} class={`ct-ink${c === color ? ' on' : ''}`} aria-pressed={c === color} aria-label={COLOR_NAMES[c] ?? `Colour ${i + 1}`} style={{ '--c': c, '--t': textOn(c) } as CSSProperties} onClick={() => { feel('ui_tap', 0.4); setColor(c); }}>{c === color && <Icon name="check" />}</button>)}
          </div>}
          <div class={`ct-draw-row${one ? ' two' : ''}`}>
            {!one && SIZES.map((s, i) => <button type="button" key={s} class={`ct-tool${s === width ? ' on' : ''}`} aria-pressed={s === width} aria-label={['Thin pen', 'Medium pen', 'Thick pen'][i]} onClick={() => { feel('ui_tap', 0.4); setWidth(s); }}><i class="ct-dot" style={{ width: `${8 + i * 8}px`, height: `${8 + i * 8}px`, background: color }} /></button>)}
            <button type="button" class="ct-tool" aria-label="Undo" disabled={!count} onClick={undo}><Icon name="undo" />{one && 'Undo'}</button>
            <button type="button" class={`ct-tool${ask ? ' sure' : ''}`} aria-label={ask ? 'Really clear everything' : 'Clear everything'} disabled={!count} onClick={clear}>{ask ? <b>Sure?</b> : <><Icon name="trash" />{one && 'Clear'}</>}</button>
          </div>
          {!spec.live && (skip && !count ? <Button class="ct-draw-send" color="phosphor" wide sound={null} onPress={pass}>{skip}</Button> : <Button class="ct-draw-send" color="yellow" wide disabled={!count} sound={null} onPress={submit}>Done</Button>)}
          {spec.live && <p class="ct-hint">Live {onScreen()}{left < 12 ? `, ${Math.max(0, left)} strokes left` : ''}</p>}
          {!spec.live && left < 12 && <p class="ct-hint">{left > 0 ? `${left} strokes left` : 'Out of ink. Undo to go on.'}</p>}
        </div>
      )}
    </div>
  );
}
