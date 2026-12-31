/**
 * "Were you here before?" An empty battery, a borrowed phone, a private tab: the points are still there, on a seat nobody is holding.
 * Shown to newcomers while such a seat exists. The server decides, see claim() in server/room.ts.
 */
import { useEffect, useState } from 'preact/hooks';
import { claim, netError, shell } from '@/engine/net';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import './arrive.css';
import { autoFull } from './device';
import { Motif, press } from './parts';

/** Seats of people whose phone has gone. In the lobby there is nothing to lose yet, and nobody is held up with questions. */
export const lostSeats = (s: ShellState | null): RoomPlayer[] => (s && s.phase !== 'lobby' ? s.players.filter((p) => !p.bot && p.entered && !p.connected) : []);

/** The same, without the blink of somebody who only reloads the page: who drops out while we watch counts after three seconds. */
export function useLost(): RoomPlayer[] {
  const now = lostSeats(shell.value), key = now.map((p) => p.id).join();
  const [known, setKnown] = useState(key);
  useEffect(() => {
    if (key.length < known.length) { setKnown(key); return; }
    const id = setTimeout(() => setKnown(key), 3000);
    return () => clearTimeout(id);
  }, [key]);
  return now.filter((p) => known.includes(p.id));
}

export function WereYou({ lost, fresh }: { lost: RoomPlayer[]; fresh: () => void }) {
  const [asked, setAsked] = useState<string | null>(null), err = netError.value;
  const refused = err?.code === 'taken' ? err.text : '';
  useEffect(() => { if (refused) setAsked(null); }, [refused]);
  useEffect(() => { if (!asked) return; const id = setTimeout(() => setAsked(null), 4000); return () => clearTimeout(id); }, [asked]);
  const back = (id: string) => { if (asked) return; setAsked(id); autoFull(); claim(id); };
  return (
    <div class="rm-back">
      <Motif kind="rings" />
      <h1 class="display">Were you here before?</h1>
      <p class="rm-back-say">Tap your face. You get your points back.</p>
      <ul class={lost.length > 3 ? 'is-many' : ''}>
        {lost.map((p) => (
          <li key={p.id}>
            <button type="button" style={{ '--p': p.color }} aria-label={`That’s me: ${p.name}, ${p.score} ${p.score === 1 ? 'point' : 'points'}`} aria-disabled={!!asked} onClick={press(() => back(p.id), 'ui_confirm')}>
              <span class="rm-back-face"><Bust char={p.char} color={p.color} /><Shape shape={p.shape} color={p.color} class="rm-who-shape" /></span>
              <span class="rm-back-who"><b>{p.name}</b><small>{p.score} {p.score === 1 ? 'point' : 'points'}</small></span>
              <span class="rm-back-me display">{asked === p.id ? '…' : 'That’s me'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p class="rm-note" role="status">{refused}</p>
      <Button wide size="l" color="phosphor" onPress={fresh}>No, I’m new</Button>
    </div>
  );
}
