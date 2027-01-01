/** The station's sign in the corner: code and address, so that a late guest never has to stop the party to ask. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { freeSeats } from '@/shared/between';
import type { RoomPhase, ShellState } from '@/shared/protocol';
import { joinHost } from '../device';
import './codeplate.css';

const PHASES: RoomPhase[] = ['guide', 'results', 'standings'];
/** Pointless while all eight seats belong to people (a computer player gives its seat to the next guest) and once the last game is over. */
export const showsCode = (s: ShellState) => PHASES.includes(s.phase) && freeSeats(s) > 0 && (s.phase === 'guide' || s.round < s.rounds);

/** Addresses come in every length, so the plate says how wide it is (--cp, in units of the picture) and the screens make room for it. */
export function CodePlate({ code }: { code: string }) {
  const ref = useRef<HTMLParagraphElement>(null), host = joinHost.value;
  useLayoutEffect(() => {
    const el = ref.current!, frame = el.closest<HTMLElement>('.tv-frame');
    if (!frame) return;
    const tell = () => { if (frame.clientWidth) frame.style.setProperty('--cp', String(Math.ceil((el.offsetWidth / frame.clientWidth) * 1920))); };
    tell();
    const ro = new ResizeObserver(tell);
    ro.observe(el); // the lettering can arrive later than the plate
    return () => { ro.disconnect(); frame.style.removeProperty('--cp'); };
  }, [host]);
  return <p ref={ref} class="cp" style={{ '--n': host.length }} aria-label={`Join at ${host} with the code ${code.split('').join(' ')}`}><span>{host}</span><b class="display">{code}</b></p>;
}
