/** Channel change between screens: a blink of static, then the six bars wipe off the new picture. The duel opens like a curtain in the colours of its two players. */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import type { RoomPhase } from '@/shared/protocol';
import './flip.css';

let noise = '';
/** Drawn once and stretched: real per-frame static would cost more than it shows in 90 ms. */
function staticNoise(): string {
  if (noise) return noise;
  const c = document.createElement('canvas');
  c.width = 192; c.height = 108;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 108; y++) for (let x = 0; x < 192; x += 2) {
    const v = Math.random();
    g.fillStyle = v > 0.72 ? '#f6f7ff' : v > 0.4 ? '#6d6890' : '#17122b';
    g.fillRect(x, y, 2 + Math.random() * 3, 1);
  }
  return (noise = c.toDataURL());
}

export function Flip({ phase, id, sides }: { phase: RoomPhase; id: number; sides?: [string, string] }) {
  const before = useRef<{ id: number; phase: RoomPhase } | null>(null);
  // The picked card already fills the screen in the game's colour; a wipe would undo that.
  const kind = useMemo(() => {
    const p = before.current;
    if (!p) return 'on';
    return p.id === id ? null : p.phase === 'guide' && phase === 'intro' ? 'none' : phase === 'duel' && sides ? 'duel' : p.phase === 'results' && phase === 'standings' ? 'soft' : 'full';
  }, [id]);
  useEffect(() => {
    const first = !before.current;
    before.current = { id, phase };
    if (kind === 'none') return;
    audio.sfx(first ? 'tv_on' : kind === 'duel' ? 'gong' : 'channel_flip', { vol: 0.7 });
  }, [id]);
  if (!kind || kind === 'none') return null;
  return (
    <div class={`flip flip-${kind}`} key={id} aria-hidden="true" style={kind === 'duel' ? { '--a': sides![0], '--b': sides![1] } : undefined}>
      {kind === 'full' && <b style={{ backgroundImage: `url(${staticNoise()})` }} />}
      <i /><i /><i /><i /><i /><i />
    </div>
  );
}
