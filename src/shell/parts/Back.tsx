/** "Zoe is back": somebody's phone had gone for a while and now holds its seat again. The others stop wondering, the game goes on. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import './back.css';

/** Shorter gaps than this nobody has noticed: a reload, a lift, a glance at a message. */
const AWAY_MS = 5000, SHOW_MS = 3600;

export function Back({ s }: { s: ShellState }) {
  const gone = useRef(new Map<string, number>()), [back, setBack] = useState<{ ids: string[]; n: number }>({ ids: [], n: 0 });
  const here = s.players.map((p) => `${p.id}${+p.connected}${+p.bot}`).join();
  useEffect(() => {
    const now = performance.now(), fresh: string[] = [];
    for (const p of s.players) {
      if (p.bot || !p.entered) { gone.current.delete(p.id); continue; }
      const since = gone.current.get(p.id);
      if (!p.connected) { if (since === undefined) gone.current.set(p.id, now); continue; }
      if (since === undefined) continue;
      gone.current.delete(p.id);
      if (now - since >= AWAY_MS) fresh.push(p.id);
    }
    if (!fresh.length || s.phase === 'lobby') return;
    if (s.phase !== 'play') audio.sfx('join');
    setBack((b) => ({ ids: [...b.ids.filter((id) => !fresh.includes(id)), ...fresh], n: b.n + 1 }));
  }, [here]);
  useEffect(() => { if (!back.ids.length) return; const id = setTimeout(() => setBack((b) => ({ ids: [], n: b.n })), SHOW_MS); return () => clearTimeout(id); }, [back.n]);

  const who = back.ids.map((id) => s.players.find((p) => p.id === id)).filter((p): p is RoomPlayer => !!p);
  const names = who.length > 2 ? `${who[0]!.name} and ${who.length - 1} more` : who.map((p) => p.name).join(' and ');
  return (
    <div class="bk" role="status">
      {who.length > 0 && !s.paused && <p key={back.n}>{who.slice(0, 3).map((p) => <i key={p.id} style={{ '--p': p.color }}><Bust char={p.char} color={p.color} /><Shape shape={p.shape} color={p.color} class="mark" /></i>)}<span><b>{names}</b> {who.length > 1 ? 'are' : 'is'} back</span></p>}
    </div>
  );
}
