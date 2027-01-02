/** Steer by tilting the phone. Turns into an ordinary stick wherever motion data is missing (computers, plain http, "no" to the iOS question). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Shape } from '@/ui/bits';
import { easy } from './comfort';
import { feel, type WidgetProps } from './core';
import { askMotion, canAsk } from './moves';
import { Surface, syncKeys, usePadCore } from './pad';

/** Leaning this far from the resting pose is full speed. */
const FULL = Math.sin((21 * Math.PI) / 180);
const DEAD = 0.1;
type V3 = [number, number, number];

/** Which way is up, in the phone's own axes (x right, y to the top edge, z out of the screen). */
function upVector(beta: number, gamma: number): V3 {
  const b = (beta * Math.PI) / 180, c = (gamma * Math.PI) / 180;
  return [-Math.cos(b) * Math.sin(c), Math.sin(b), Math.cos(b) * Math.cos(c)];
}
/** Rotates u by the turn that brings `rest` upright, so the resting pose, whatever it is, becomes "flat". */
function relative(u: V3, rest: V3): V3 {
  const [rx, ry, rz] = rest;
  if (rz < -0.95) return u; // held upside down: no sensible turn
  const vx = ry, vy = -rx, k = (vx * u[0] + vy * u[1]) / (1 + rz);
  return [u[0] * rz + vy * u[2] + vx * k, u[1] * rz - vx * u[2] + vy * k, u[2] * rz + vx * u[1] - vy * u[0]];
}
const remembered: { rest: V3 | null; no: boolean } = { rest: null, no: false }; // for the rest of the party

export function Tilt({ spec, player, field }: WidgetProps<'tilt'>) {
  const refs = useRef(new Map<string, HTMLElement>());
  const ball = useRef<HTMLDivElement>(null);
  const core = usePadCore(spec, (c) => syncKeys(c, refs.current));
  useEffect(() => syncKeys(core, refs.current));
  // ask: iOS needs a tap first · hold: waiting for "this is how I hold it" · on: steering · stick: fallback
  const [state, setState] = useState<'ask' | 'wait' | 'hold' | 'on' | 'stick'>(() => (easy.peek() || remembered.no || !('DeviceOrientationEvent' in window) || !window.isSecureContext ? 'stick' : 'wait'));
  const asked = useRef(false);
  const now = useRef<V3 | null>(null);
  const mode = useRef(state);
  mode.current = state;

  const steer = () => {
    const u = now.current, rest = remembered.rest;
    if (!u || !rest || mode.current !== 'on') return;
    const [ux, uy] = relative(u, rest);
    // The low side is where a ball would roll; then turn from phone axes to what is up on the screen.
    let x = -ux / FULL, y = uy / FULL;
    const a = screen.orientation?.angle ?? (window as any).orientation ?? 0;
    if (a === 90) [x, y] = [y, -x]; else if (a === 270 || a === -90) [x, y] = [-y, x]; else if (a === 180) { x = -x; y = -y; }
    if (spec.axis === 'x') y = 0;
    const m = Math.hypot(x, y), k = m < DEAD ? 0 : Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
    // Hands always tremble: only pass on changes that matter, which also keeps the radio quiet.
    const nx = x * k, ny = y * k;
    if (Math.hypot(nx - core.x, ny - core.y) > 0.045 || (k === 0 && (core.x || core.y))) core.stick({ x: nx, y: ny });
    if (ball.current) { const c = Math.max(1, m); ball.current.style.transform = `translate(calc(var(--r) * ${(x / c) * 0.72}), calc(var(--r) * ${(y / c) * 0.72}))`; }
  };

  useEffect(() => {
    if (state === 'stick' || state === 'ask') return;
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      const u = upVector(e.beta, e.gamma), o = now.current;
      now.current = o ? [o[0] + (u[0] - o[0]) * 0.5, o[1] + (u[1] - o[1]) * 0.5, o[2] + (u[2] - o[2]) * 0.5] : u;
      if (mode.current === 'wait') setState(remembered.rest ? 'on' : 'hold');
      steer();
    };
    addEventListener('deviceorientation', on);
    // Silence means iOS wants to be asked first, or there is no sensor, or the browser hides it.
    const id = setTimeout(() => { if (!now.current) setState(canAsk('orientation') && !asked.current && matchMedia('(pointer: coarse)').matches ? 'ask' : 'stick'); }, asked.current ? 1200 : 600);
    return () => { removeEventListener('deviceorientation', on); clearTimeout(id); };
  }, [state === 'stick' || state === 'ask']);

  // Switched on in the middle of a game: the stick is there at once.
  useEffect(() => { if (easy.value && state !== 'stick') { core.stick(null); setState('stick'); } }, [easy.value]);

  const rest = () => { if (!now.current) return; remembered.rest = now.current; feel('ui_confirm', 0.6, 1, 20); setState('on'); };
  const quit = () => { remembered.no = true; core.stick(null); setState('stick'); feel('ui_tap', 0.5); };
  const stop = (e: Event) => e.stopPropagation(); // these buttons sit on the play surface

  const gauge = state === 'stick' ? undefined : (r: number) => (
    <div class="ct-level" style={{ '--r': `${r * 1.25}px` }}><i /><div class="ct-level-ball" ref={ball}><Shape shape={player.shape} color={player.color} /></div></div>
  );
  return (
    <Surface spec={spec} core={core} field={field} player={player} refs={refs} gauge={gauge}>
      {state === 'on' && (
        <div class="ct-tilt-bar" onPointerDown={stop} onTouchStart={stop}>
          <button type="button" class="ct-chip" onClick={rest}>Level it</button>
          <button type="button" class="ct-chip" onClick={quit}>Use thumb</button>
        </div>
      )}
      {(state === 'ask' || state === 'hold') && (
        <div class="ct-veil" onPointerDown={stop} onTouchStart={stop}>
          <p class="display">{state === 'ask' ? 'Tilt to steer' : 'Hold the phone comfortably'}</p>
          <p>{state === 'ask' ? 'Your phone will ask if that is okay.' : 'This will be the resting position. Then tap.'}</p>
          <button type="button" class="ct-chip big" onClick={() => {
            if (state === 'hold') { rest(); return; }
            asked.current = true;
            void askMotion('orientation').then((ok) => { if (ok) setState('wait'); else quit(); });
          }}>{state === 'ask' ? 'Turn on tilting' : 'Like this'}</button>
          <button type="button" class="ct-chip" onClick={quit}>Use my thumb instead</button>
        </div>
      )}
    </Surface>
  );
}
