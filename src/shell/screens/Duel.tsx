/** Split or Steal. The chairs, the pot and the drama are in sets/DuelStage; here are the words, the sounds and the order of things. */
import { useEffect, useRef } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { serverNow } from '@/engine/net';
import { DUEL_CUES, duelOutcomeAt } from '@/shared/night';
import type { ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { byId, nameOf, useClock, useCues, useSpill } from '../lib';
import { line, said, type Occasion } from '../lines';
import { Fit } from '../parts/Fit';
import { Icon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { DuelStage, endingOf, firstCard, rows, SEATS, type Ending } from '../sets/DuelStage';
import './duel.css';

const SAY: Record<Ending, Occasion> = { split: 'duelsplit', steal: 'duelsteal', both: 'duelboth' };
/** The three things that can happen, in the words people need while they shout. */
const RULES = [['split', 'split', '3 points each'], ['split', 'steal', 'The thief gets all 6'], ['steal', 'steal', 'Nobody gets anything']] as const;

export function Duel({ s }: { s: ShellState }) {
  const d = s.duel!, a = byId(s, d.pids[0]), b = byId(s, d.pids[1]);
  const clock = useClock(s), end = endingOf(d), outcomeAt = duelOutcomeAt(s), sinceOutcome = useClock(s, outcomeAt), told = () => (d.outcome ? sinceOutcome() : -1);
  const hush = !d.outcome && d.decided.length > 1, crowd = s.players.filter((p) => !d.pids.includes(p.id) && (p.connected || p.bot)).slice(0, 6);

  useCues(clock, [0.3, 0.95, 1.4], (i) => { if (d.outcome || hush) return; if (i === 0) audio.sfx('whoosh'); if (i === 1) audio.sfx('coin_many', { vol: 0.8 }); if (i === 2) void audio.say(line('duel', s.phaseId).id); });
  const step = useCues(told, [0.02, DUEL_CUES.first, DUEL_CUES.second, DUEL_CUES.money, DUEL_CUES.money + 0.9, DUEL_CUES.money + 1.3], (i) => {
    const { choices } = d.outcome!, one = choices[d.pids[firstCard(d)]!];
    if (i === 0) audio.sfx('drumroll', { vol: 0.8 });
    if (i === 1) { audio.sfx('card_flip'); audio.sfx(one === 'split' ? 'ooh' : 'gasp', { vol: 0.8 }); }
    if (i === 2) { audio.sfx('card_flip'); audio.sfx('cymbal', { vol: 0.7 }); audio.sfx(end === 'split' ? 'cheer' : 'gasp', { vol: 0.9 }); }
    if (i === 3) { audio.sfx(end === 'split' ? 'fanfare_small' : end === 'steal' ? 'steal' : 'whoosh_big'); if (end !== 'both') void audio.say(line(SAY[end!], s.phaseId).id); }
    if (i === 4) audio.sfx(end === 'split' ? 'coin_many' : end === 'steal' ? 'laugh' : 'aww', { vol: 0.8 });
    // Both stole: the management speaks once it has its hands on the money.
    if (i === 5 && end === 'both') void audio.say(line(SAY.both, s.phaseId).id);
  });
  const room = useSpill<HTMLElement>(), known = useRef(d.decided.length);
  useEffect(() => { if (d.decided.length > known.current && !d.outcome) { audio.sfx('answer_lock'); if (d.decided.length > 1) audio.sfx('heartbeat'); } known.current = d.decided.length; }, [d.decided.length]);
  // The last five seconds are heard as well as seen.
  const quiet = hush || !!d.outcome, total = ((s.endsAt ?? 0) - s.startedAt) / 1000;
  useCues(clock, quiet ? [] : [5, 4, 3, 2, 1].map((n) => total - n), () => audio.sfx('time_low', { vol: 0.5 }));

  if (!a || !b) return null;
  const over = step >= 4, thief = over && end === 'steal' ? (d.outcome!.choices[a.id] === 'steal' ? a : b) : null;
  const head = !d.outcome && !hush ? 'Split or steal?' : !over ? 'No more talking' : end === 'split' ? 'They shared it' : thief ? `${nameOf(thief)} took it all` : 'Nobody gets anything';
  return (
    <section ref={room.ref} class={`du${quiet ? ' is-quiet' : ''}${over ? ` is-over is-${end}` : ''}`} aria-label="Split or steal">
      <DuelStage d={d} pair={[a, b]} crowd={crowd} spill={room} clock={clock} told={told} left={() => ((s.endsAt ?? 0) - (s.paused ? s.startedAt + clock() * 1000 : serverNow())) / 1000} />
      <div role="status"><Fit as="h1" key={head} text={head} class={`display outlined du-title${over ? ' in-pop' : ' in'}`} /></div>
      {!quiet && (
        <ul class="du-rules">{RULES.map(([x, y, text], i) => (
          <li key={text} class="in" style={{ '--i': i * 3, '--wait': '900ms' }}><span aria-hidden="true"><i class={`is-${x}`}>{x}</i><i class={`is-${y}`}>{y}</i></span><b><span class="sr">{x} and {y}: </span>{text}</b></li>
        ))}</ul>
      )}
      {[a, b].map((p, i) => {
        const chose = d.decided.includes(p.id), got = d.outcome?.points[p.id] ?? 0;
        return (
          <div key={p.id} class="du-plate in" data-plate={p.id} style={{ left: `calc(var(--u) * ${SEATS[i]!})`, '--i': 4 + i }}>
            <p class="du-name"><Shape shape={p.shape} color={p.color} /><Fit class="display" text={nameOf(p)} />{over && step >= 5 && <em class={`display in-pop${got ? '' : ' is-none'}`}>+{got}</em>}</p>
            {!d.outcome && <p class={`du-state${chose ? ' is-set' : ''}`}>{chose ? <><Icon name="check" />has decided</> : 'is thinking'}</p>}
          </div>
        );
      })}
      {!quiet && crowd.length > 0 && <p class="du-call in-pop" style={{ '--wait': '2600ms' }}>Tell them what to do</p>}
      {step >= 6 && end === 'both' && <p class="du-mine in-pop"><LogoMark class="du-mark" />{said(line('duelboth', s.phaseId))}</p>}
      {crowd.map((p, i) => <i key={p.id} class="du-seat" data-plate={p.id} style={{ left: `calc(var(--u) * ${rows(crowd.length)[i]})` }} />)}
    </section>
  );
}
