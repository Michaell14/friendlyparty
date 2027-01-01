/** Half time in a long party: a real pause. Drinks, gossip, a look at the table, and room for whoever is still at the door. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { isVip, partyNow, ui } from '@/engine/net';
import { ahead, CALL_BACK, clockText, freeSeats } from '@/shared/between';
import type { ShellState } from '@/shared/protocol';
import { Shape, useCountdown } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { useBeside } from '../beside';
import { joinHost, joinUrl } from '../device';
import { boss, nameOf } from '../lib';
import { line } from '../lines';
import { Dial } from '../parts/Dial';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { Qr } from '../parts/Qr';
import './break.css';

/** The ring around the window, 1000 units wide. */
const R = 478, ROUND = 2 * Math.PI * R;

export function Break({ s }: { s: ShellState }) {
  const beside = useBeside(); // a tablet's remote has these buttons itself
  const left = useCountdown(s.endsAt) ?? 0, soon = left <= CALL_BACK;
  // Stretched by a minute the ring fills up again: it always shows what is left of all of it.
  const share = s.endsAt ? Math.max(0, Math.min(1, (left * 1000) / (s.endsAt - s.startedAt))) : 1;
  const table = s.players.slice().sort((a, b) => a.rank - b.rank || a.slot - b.slot), free = freeSeats(s);

  // One word at the start, one to call everybody back. In between she drinks her tea.
  const [quiet, setQuiet] = useState(() => partyNow() - s.startedAt > 6000);
  useEffect(() => { if (quiet) return; const id = setTimeout(() => setQuiet(true), 6500); return () => clearTimeout(id); }, []);
  const words = useMemo(() => ({ hello: line(s.round * 2 === s.rounds && s.phaseId % 2 ? 'halfway' : 'breather', s.phaseId), back: line('breakover', s.phaseId) }), [s.phaseId]);
  const was = useRef(soon);
  useEffect(() => { if (soon && !was.current) audio.sfx('sting_reveal', { vol: 0.5 }); was.current = soon; }, [soon]);
  useEffect(() => { if (left > 0 && left <= 3) audio.sfx('count_tick'); }, [left]);

  return (
    <section class={`br${soon ? ' is-soon' : ''}`} aria-label="Break">
      <header class="br-head">
        <h1 class="display in">{soon ? 'Back to the sofa!' : 'We’ll be right back'}</h1>
        <p class="in" style={{ '--i': 1 }}>{ahead(s)}</p>
      </header>

      <div class="br-join in" style={{ '--i': 3 }}>
        <h2>{free > 1 ? `Room for ${free} more` : free ? 'Room for one more' : 'Lost your seat?'}</h2>
        <Qr text={joinUrl(s.code)} />
        <b class="display">{s.code}</b>
        <span>{joinHost.value}</span>
      </div>

      <div class="br-window in-pop">
        <Room />
        <svg class="br-ring" viewBox="0 0 1000 1000" aria-hidden="true">
          <circle cx="500" cy="500" r={R} class="br-ring-off" />
          <circle cx="500" cy="500" r={R} class="br-ring-on" stroke-dasharray={ROUND} stroke-dashoffset={ROUND * (1 - share)} />
        </svg>
        <Host line={soon ? words.back : quiet ? null : words.hello} class="br-host" pose={soon ? 'mic' : 'stand'} side="left" delay={soon ? 0 : 900} />
        <Desk />
      </div>
      <p class="br-time display in" style={{ '--i': 2 }} role="timer" aria-label={`${left} seconds left`}>{clockText(left)}</p>

      <ol class="br-table in" style={{ '--i': 4 }} aria-label="Standings">
        {table.map((p) => (
          <li key={p.id} data-plate={p.id} style={{ '--me': p.color }}>
            <b class="display">{p.rank}</b><i><Bust char={p.char} color={p.color} mood="happy" /><Shape shape={p.shape} color={p.color} class="mark" /></i><span class={nameOf(p).length > 9 ? 'is-long' : ''}>{nameOf(p)}</span><em class="display">{p.score}</em>
          </li>
        ))}
      </ol>

      <Dial s={s} class="br-dial in" />
      {/* Whoever plays along has these on the phone or the panel next to the picture. */}
      {boss.value && !(beside === 'panel' && isVip.value) && !s.paused && (
        <div class="br-keys in" style={{ '--i': 5 }}>
          <Button color="phosphor" onPress={() => ui({ a: 'more' })}>One more minute</Button>
          <Button color="yellow" sound="ui_confirm" onPress={() => ui({ a: 'skip' })}>Go on now<Icon name="play" /></Button>
        </div>
      )}
      <p class="sr" role="status">{soon ? 'The next game is about to start.' : `Break. ${ahead(s)}`}</p>
    </section>
  );
}

/** Her dressing room, behind her: the night outside, a lamp, a picture of better times. */
const Room = () => (
  <svg class="br-room" viewBox="0 0 600 600" aria-hidden="true">
    <clipPath id="br-round"><circle cx="300" cy="300" r="300" /></clipPath>
    <circle cx="300" cy="300" r="300" fill="#f7b267" />
    <path d="M0 0h70v600H0zM140 0h70v600h-70zM280 0h70v600h-70zM420 0h70v600h-70zM560 0h40v600h-40z" fill="#f2a453" clip-path="url(#br-round)" />
    <g stroke="#17122b" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
      <rect x="58" y="170" width="122" height="160" rx="14" fill="#2b2a72" /><path d="M119 170v160M58 250h122" stroke-width="6" />
      <path d="M432 262l22-78h64l22 78z" fill="#ffd60a" /><path d="M486 264v170" fill="none" />
    </g>
    <path d="M150 196a20 20 0 1 0 14 32 17 17 0 0 1-14-32z" fill="#ffd60a" />
    <path d="M84 206l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM92 282l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f6f7ff" />
    <path d="M432 268l-46 190h200l-46-190z" fill="#ffd60a" opacity="0.28" />
  </svg>
);

/** The table in front of her, with the tea. */
const Desk = () => (
  <svg class="br-desk" viewBox="0 0 600 600" aria-hidden="true">
    <g clip-path="url(#br-round)">
      <path d="M-10 448h620v170H-10z" fill="#a4553a" stroke="#17122b" stroke-width="8" /><path d="M-10 478h620v140H-10z" fill="#8b4530" />
    </g>
    <g class="br-steam" fill="none" stroke="#f6f7ff" stroke-width="8" stroke-linecap="round"><path d="M160 362c-14-16 14-28 0-46" /><path d="M188 358c-14-18 14-32 0-52" /></g>
    <g stroke="#17122b" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
      <path d="M212 398h16c24 0 24 38-2 38h-16" fill="none" /><path d="M134 380h80v50c0 18-12 28-28 28h-24c-16 0-28-10-28-28z" fill="#f53d9b" /><path d="M154 404h40" stroke="#f6f7ff" />
      <path d="M382 456h120l-12 14h-96z" fill="#f6f7ff" /><circle cx="420" cy="438" r="20" fill="#e0a458" /><circle cx="462" cy="438" r="20" fill="#e0a458" /><circle cx="441" cy="408" r="20" fill="#e0a458" />
    </g>
    <path d="M414 434h1M426 444h1M456 432h1M468 444h1M436 402h1M446 414h1" stroke="#17122b" stroke-width="7" stroke-linecap="round" />
  </svg>
);
