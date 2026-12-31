/** The station's sign in the corner: code and address, so that a late guest never has to stop the party to ask. */
import { freeSeats } from '@/shared/between';
import type { RoomPhase, ShellState } from '@/shared/protocol';
import { joinHost } from '../device';
import './codeplate.css';

const PHASES: RoomPhase[] = ['guide', 'results', 'standings'];
/** Pointless while all eight seats belong to people (a computer player gives its seat to the next guest) and once the last game is over. */
export const showsCode = (s: ShellState) => PHASES.includes(s.phase) && freeSeats(s) > 0 && (s.phase === 'guide' || s.round < s.rounds);

export const CodePlate = ({ code }: { code: string }) => (
  <p class="cp" aria-label={`Join at ${joinHost.value} with the code ${code.split('').join(' ')}`}><span>{joinHost.value}</span><b class="display">{code}</b></p>
);
