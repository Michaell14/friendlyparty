/** How far the evening is: one box per game, the last one with what it counts. */
import type { ShellState } from '@/shared/protocol';
import './dial.css';

export const Dial = ({ s, class: cls = '' }: { s: ShellState; class?: string }) => (
  <ol class={`dial ${cls}`} style={{ '--n': s.rounds }} aria-label={`${s.round} of ${s.rounds} games played`}>
    {Array.from({ length: s.rounds }, (_, i) => <li key={i} class={i < s.round ? 'is-done' : i === s.round ? 'is-next' : ''}>{i === s.rounds - 1 && s.finaleFactor > 1 ? `×${s.finaleFactor}` : ''}</li>)}
  </ol>
);
