/** Pictures and the short note for this round's surprise. On the instructions screen the note takes the place of the tagline. */
import { audio } from '@/engine/audio';
import type { ShellState } from '@/shared/protocol';
import { WORTH, type TwistKind } from '@/shared/surprises';
import { remoteWord, useClock, useCues } from '../lib';
import { line } from '../lines';
import './twist.css';

/* The envelope comes in layers, 400×290, so that a card can climb out between them. */
export const EnvelopeBack = () => <svg class="env-back" viewBox="0 0 400 290" aria-hidden="true"><path d="M20 8H380Q392 8 392 20V262Q392 278 376 278H24Q8 278 8 262V20Q8 8 20 8z" fill="#aeb2d6" stroke="#17122b" stroke-width="9" /></svg>;
export const EnvelopeFront = () => (
  <svg class="env-front" viewBox="0 0 400 290" aria-hidden="true">
    <path d="M8 22L200 176 392 22V262Q392 278 376 278H24Q8 278 8 262z" fill="#f6f7ff" />
    {/* airmail, in the network's own red and blue */}
    <path d="M28 252h34l-9 17H19zM104 252h34l-9 17H95zM180 252h34l-9 17h-34zM256 252h34l-9 17h-34zM332 252h34l-9 17h-34z" fill="#ff4438" />
    <path d="M66 252h34l-9 17H57zM142 252h34l-9 17h-34zM218 252h34l-9 17h-34zM294 252h34l-9 17h-34z" fill="#3d5bff" />
    <path d="M14 272L164 148M386 272L236 148" fill="none" stroke="#c3c7e6" stroke-width="7" stroke-linecap="round" />
    <path d="M8 22L200 176 392 22V262Q392 278 376 278H24Q8 278 8 262z" fill="none" stroke="#17122b" stroke-width="9" stroke-linejoin="round" />
  </svg>
);
export const EnvelopeFlap = ({ open }: { open?: boolean }) => (
  <svg class={open ? 'env-flap is-back' : 'env-flap'} viewBox="0 0 400 290" aria-hidden="true">
    <path d="M12 12Q14 8 22 8H378Q386 8 388 12 390 18 384 24L216 166Q200 178 184 166L16 24Q10 18 12 12z" fill={open ? '#c9cdea' : '#e6e9fb'} stroke="#17122b" stroke-width="9" stroke-linejoin="round" />
  </svg>
);
/** Red wax with the network's mark pressed into it. */
export const Seal = () => (
  <svg class="env-seal" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M50 5c9-3 15 5 22 8 8 3 17 4 20 13 3 8-2 15-1 24 0 9 6 17 0 25-5 7-15 6-22 11-7 4-12 11-21 9-8-1-12-9-20-11-8-3-18-2-21-11-3-8 4-15 4-23S3 33 8 25c5-7 15-6 22-10 7-3 11-9 20-10z" fill="#ff4438" stroke="#17122b" stroke-width="7" stroke-linejoin="round" />
    <path d="M44 34l-8-12M56 34l8-11" stroke="#8f1420" stroke-width="5" stroke-linecap="round" />
    <rect x="25" y="34" width="50" height="37" rx="10" fill="none" stroke="#8f1420" stroke-width="6" />
    <path d="M41 46v5M59 46v5M40 58q10 7 20 0" fill="none" stroke="#8f1420" stroke-width="5" stroke-linecap="round" />
  </svg>
);
const Envelope = ({ class: cls = '' }: { class?: string }) => <div class={`env ${cls}`} aria-hidden="true"><EnvelopeBack /><EnvelopeFront /><EnvelopeFlap /><Seal /></div>;

/** A phone that is trying not to be recognised. */
export const Agent = ({ class: cls = 'tw-art' }: { class?: string }) => (
  <svg class={cls} viewBox="0 0 200 200" aria-hidden="true">
    <g transform="rotate(-7 100 110)" stroke="#17122b" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
      <rect x="54" y="42" width="92" height="150" rx="20" fill="#f6f7ff" />
      <rect x="66" y="58" width="68" height="112" rx="8" fill="#12d6df" stroke-width="6" />
      <path d="M58 92h84v8c0 13-8 22-20 22s-19-8-21-18h-2c-2 10-9 18-21 18s-20-9-20-22z" fill="#17122b" stroke-width="5" />
      <path d="M67 101q6 8 15 6M111 101q6 8 15 6" fill="none" stroke="#f6f7ff" stroke-width="4" />
      <path d="M88 142q13 5 25-3" fill="none" stroke-width="7" />
      <path d="M26 50q74 26 148 0-7-14-32-16L132 6q-32 12-64 0L58 34Q33 36 26 50z" fill="#453c6b" />
      <path d="M58 34q42 14 84 0l-4-13q-38 12-76 0z" fill="#ff4438" stroke-width="6" />
    </g>
  </svg>
);

/** Everything you have, in one pile. */
export const Chips = ({ class: cls = 'tw-art' }: { class?: string }) => {
  const chip = (x: number, y: number, c: string) => (
    <g key={`${x}${y}`} transform={`translate(${x} ${y})`} stroke="#17122b" stroke-width="7">
      <path d="M-46 0v15a46 20 0 0 0 92 0V0" fill={c} /><path d="M-22 18v13M0 22v13M22 18v13" stroke="#f6f7ff" stroke-width="10" />
      <path d="M-46 0v15a46 20 0 0 0 92 0V0" fill="none" /><ellipse rx="46" ry="20" fill={c} /><ellipse rx="25" ry="10" fill="#f6f7ff" stroke-width="5" />
    </g>
  );
  return (
    <svg class={cls} viewBox="0 0 200 200" aria-hidden="true">
      {chip(138, 154, '#3d5bff')}{chip(142, 134, '#35d07f')}
      {chip(66, 158, '#ff4438')}{chip(62, 138, '#3d5bff')}{chip(67, 118, '#ffd60a')}{chip(63, 98, '#f53d9b')}{chip(66, 78, '#ff4438')}
      <g transform="rotate(14 146 66)" stroke="#17122b" stroke-width="7"><circle cx="146" cy="66" r="42" fill="#ffd60a" /><circle cx="146" cy="66" r="25" fill="#f6f7ff" stroke-width="5" /><path d="M146 24v15M146 93v15M104 66h15M173 66h15" stroke="#f6f7ff" stroke-width="11" /><circle cx="146" cy="66" r="42" fill="none" /><path d="M146 52l4.500 9 10 1.500-7 7 1.500 10-9-4.500-9 4.500 1.500-10-7-7 10-1.500z" fill="#17122b" stroke="none" /></g>
    </svg>
  );
};

type Told = Exclude<TwistKind, 'pirate' | 'antenna'>;
/** `sides`: one side wins, the other does not. Otherwise the table decides. */
const NOTES: Record<Told, { title: string; text: (sides: boolean) => string }> = {
  envelope: { title: 'Sealed envelope', text: () => 'We open it after the game. Your points × 1, × 2 or × 3.' },
  mission: { title: 'Secret missions', text: () => `Yours is on your ${remoteWord()}: ${WORTH.mission} extra points. Tell nobody.` },
  allin: { title: 'Safe, or all in?', text: (sides) => (sides ? 'All in: double points if your side wins, half if it loses.' : 'All in: double points for the top half, half for the rest.') },
};
/** A big game goes up beside the rules just now and can hold up a slow TV for seconds: then the words come later, but they come. */
export const BUSY = 4;
/** The surprise that the instructions have to mention. The golden antenna is one nobody is told about. */
export const toldTwist = (s: ShellState): Told | null => (s.twist && s.twist.k !== 'pirate' && s.twist.k !== 'antenna' ? s.twist.k : null);

export function TwistNote({ k, s, sides }: { k: Told; s: ShellState; sides: boolean }) {
  const clock = useClock(s);
  // Lands after the title has been read out; the voice waits its turn as well.
  useCues(clock, [1.15, 2.5], (i) => (i ? void audio.say(line(k, s.phaseId).id) : audio.sfx(k === 'envelope' ? 'stamp' : k === 'mission' ? 'whisper' : 'coin_many', { vol: 0.7 })), BUSY);
  return (
    <div class={`tw tw-${k}`} role="note">
      {k === 'envelope' ? <Envelope class="tw-art" /> : k === 'mission' ? <Agent /> : <Chips />}
      <div class="tw-card in-left" style={{ '--wait': '1000ms' }}><h2 class="display">{NOTES[k].title}</h2><p>{NOTES[k].text(sides)}</p></div>
    </div>
  );
}
