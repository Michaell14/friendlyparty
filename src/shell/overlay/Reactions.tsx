/** Emoji sent from the phones, popping out of the sender's plate. */
import { render } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { onStream, shell } from '@/engine/net';
import type { Pid } from '@/shared/types';
import { Shape } from '@/ui/bits';
import { calmNow } from './util';
import type { HudPlayer } from './GameHud';

const listeners = new Set<(pid: Pid, emoji: string) => void>();
/** Show a reaction without the network (previews, offline modes). */
export const popReaction = (pid: Pid, emoji: string) => { for (const f of listeners) f(pid, emoji); };

const MAX_LIVE = 18, MAX_EACH = 4;

/**
 * Listens to the room by itself. Reactions start at the element marked data-plate={pid} (the HUD plates are; any other
 * screen may mark its own player cards) and at the bottom edge, with a name, where there is none.
 */
export function Reactions({ players }: { players?: readonly HudPlayer[] }) {
  const root = useRef<HTMLDivElement>(null), known = useRef(players);
  known.current = players;

  useEffect(() => {
    const live: { pid: Pid; el: HTMLElement }[] = [];
    const pop = (pid: Pid, emoji: string) => {
      const box = root.current, p = (known.current ?? shell.value?.players)?.find((q) => q.id === pid);
      if (!box || !p || document.hidden || live.length >= MAX_LIVE || live.filter((l) => l.pid === pid).length >= MAX_EACH) return;
      const frame = box.getBoundingClientRect(), u = frame.width / 1920;
      if (!u) return;
      const plate = (box.closest('.tv-frame') ?? document).querySelector<HTMLElement>(`[data-plate="${CSS.escape(pid)}"]`)?.getBoundingClientRect();
      const jitter = (Math.random() - 0.5) * 60;
      // Start, turning point and end in stage units. From a plate at the top it drops out like a mobile and floats back up.
      let x = 130 + p.slot * 237 + jitter, y = 1130, x1 = x, y1 = 900, y2 = 640;
      if (plate) {
        const cx = (plate.left + plate.width / 2 - frame.left) / u, cy = (plate.top + plate.height / 2 - frame.top) / u, atTop = cy < 220, low = cy > 860;
        x = cx + jitter * 0.4; y = cy; x1 = x + jitter; y1 = atTop ? cy + 165 : cy - 150; y2 = atTop ? cy + 105 : cy - 330;
        if (!atTop && !low) { x1 = cx + (cx < 960 ? 200 : -200) + jitter; y1 = cy - 30; y2 = cy - 190; }
      }
      const el = document.createElement('div');
      el.className = 'rx'; el.style.setProperty('--me', p.color);
      render(<><div class="rx-ball">{emoji}</div>{plate ? <Shape shape={p.shape} color={p.color} class="mark" /> : <div class="rx-who"><Shape shape={p.shape} color={p.color} />{p.name || `Player ${p.slot + 1}`}</div>}</>, el);
      box.append(el);
      const item = { pid, el };
      live.push(item);
      const at = (px: number, py: number, s: number, r = 0) => `translate(${px * u}px, ${py * u}px) scale(${s}) rotate(${r}deg)`, tilt = jitter > 0 ? 9 : -9;
      const anim = calmNow()
        ? el.animate([{ transform: at(x1, y1, 1), opacity: 0 }, { transform: at(x1, y1, 1), opacity: 1, offset: 0.1 }, { transform: at(x1, y1, 1), opacity: 1, offset: 0.8 }, { transform: at(x1, y1, 1), opacity: 0 }], { duration: 1500, fill: 'both' })
        : el.animate([
          { transform: at(x, y, 0.2), opacity: 1, easing: 'cubic-bezier(.34,1.56,.64,1)' },
          { transform: at(x1, y1, 1.08, tilt), opacity: 1, offset: 0.24, easing: 'ease-in-out' },
          { transform: at(x1 + jitter * 0.3, (y1 * 2 + y2) / 3, 1, -tilt), opacity: 1, offset: 0.5, easing: 'ease-in-out' },
          { transform: at(x1, (y1 + y2 * 2) / 3, 1, tilt * 0.6), opacity: 1, offset: 0.78, easing: 'ease-in' },
          { transform: at(x1, y2, 0.7, 0), opacity: 0 },
        ], { duration: 1900, fill: 'both' });
      const done = () => { render(null, el); el.remove(); live.splice(live.indexOf(item), 1); };
      anim.onfinish = done; anim.oncancel = done;
    };
    listeners.add(pop);
    const off = onStream((m) => { if (m.t === 'react') pop(m.pid, m.emoji); });
    return () => { listeners.delete(pop); off(); for (const l of live.slice()) l.el.getAnimations().forEach((a) => a.cancel()); };
  }, []);

  return <div class="ov" ref={root} aria-hidden="true" />;
}
