/** The listings page: three programmes, live votes, and a reveal that turns into the next screen. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { serverNow, ui, you } from '@/engine/net';
import type { ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { useCountdown } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { byId, calm, CATEGORY_NAMES, channelNo, metaOf, MODE_NAMES, nameOf } from '../lib';
import { line as say } from '../lines';
import { Cover } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon, ModeIcon } from '../parts/icons';
import './guide.css';

const CARD_W = 490, CARD_X = [70, 590, 1110], TOKEN = 84;
/** When the winning card starts to grow; the server moves on 2.8 s after the pick. */
const WIN_AT = 1150, ZOOM_AT = 1950;

/** The tuning needle hops between cards, slows down and stops on the winner. */
function useReveal(s: ShellState, spinning: boolean): { hot: number; stage: 'open' | 'hop' | 'win' | 'zoom' } {
  const g = s.guide!, target = g.picked ? g.options.indexOf(g.picked) : -1;
  const [hot, setHot] = useState(-1);
  const [stage, setStage] = useState<'open' | 'hop' | 'win' | 'zoom'>('open');
  const at = useRef(0);
  useEffect(() => {
    if (!spinning || g.picked || calm.value) return;
    const id = setInterval(() => { at.current++; setHot(at.current % g.options.length); audio.sfx('ui_move', { vol: 0.4, rate: 1 + (at.current % 3) * 0.12 }); }, 130);
    return () => clearInterval(id);
  }, [spinning, g.picked]);
  useEffect(() => {
    if (target < 0) return;
    const timers: number[] = [], later = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
    // A screen that connects late joins the reveal where it is.
    const gone = Math.max(0, 2800 - ((s.endsAt ?? serverNow() + 2800) - serverNow()));
    const contested = g.options.length > 1 && !g.chooser && new Set(Object.values(g.votes)).size !== 1;
    const win = contested && !calm.value ? WIN_AT : 250;
    if (contested && !calm.value) {
      setStage('hop');
      const n = g.options.length, hops = 8;
      for (let i = 0; i <= hops; i++) later(WIN_AT * (i / hops) ** 1.7 - gone, () => { setHot((((target - hops + i) % n) + n) % n); audio.sfx('ui_move', { vol: 0.6, rate: 1 + i * 0.05 }); });
    }
    later(win - gone, () => { setHot(target); setStage('win'); audio.sfx('sting_reveal'); });
    later(ZOOM_AT - gone, () => { setStage('zoom'); audio.sfx('whoosh_big'); });
    return () => timers.forEach(clearTimeout);
  }, [target]);
  return { hot, stage };
}

export function Guide({ s }: { s: ShellState }) {
  const g = s.guide!, metas = g.options.map(metaOf);
  const shuffle = s.settings.pick === 'shuffle', chooser = byId(s, g.chooser);
  const { hot, stage } = useReveal(s, shuffle);
  const left = useCountdown(g.picked || shuffle ? null : s.endsAt);
  const voters = s.players.filter((p) => !p.bot && p.connected);
  const canVote = !!you.value && !g.picked && !shuffle && (!g.chooser || g.chooser === you.value);

  const cast = Object.keys(g.votes).length;
  useEffect(() => { if (cast) audio.sfx('vote'); }, [cast]);
  useEffect(() => { if (left !== null && left > 0 && left <= 3) audio.sfx('count_tick'); }, [left]);

  const line = g.picked && stage !== 'hop' ? say('picked', s.phaseId) : s.finaleRound ? say('lastround', s.phaseId) : s.rounds >= 8 && s.round === Math.floor(s.rounds / 2) + 1 ? say('halfway', s.phaseId) : say('vote', s.phaseId);
  const title = shuffle ? 'The TV is choosing' : chooser ? `${nameOf(chooser)} picks the channel` : 'What’s on next?';
  const waiting = voters.filter((p) => !g.votes[p.id]).length;
  const sub = g.picked ? 'We have a programme' : shuffle ? 'Hands off the remote' : chooser ? 'A small perk for being in last place' : !cast ? 'Vote on your phone' : waiting ? `Waiting for ${waiting} more ${waiting === 1 ? 'vote' : 'votes'}` : 'All votes are in';

  return (
    <section class={`gd gd-${stage}`} aria-label="Channel vote">
      <header class="gd-head">
        <Fit as="h1" text={title} class="display gd-title in" />
        <p class="gd-sub in" style={{ '--i': 1 }} aria-live="polite">{sub}</p>
      </header>
      <div class="gd-round in" style={{ '--i': 2 }}>
        {s.finaleRound ? <b class="gd-double display">Double points</b> : left !== null ? <b class={`gd-clock display${left <= 3 ? ' is-low' : ''}`} key={left <= 3 ? left : 'c'} aria-hidden="true">{left}</b> : null}
        <span class="pill">Show {s.round} of {s.rounds}</span>
      </div>

      {metas.map((m, i) => (
        <Programme key={m.id} meta={m} x={CARD_X[i]! + (metas.length < 3 ? (3 - metas.length) * 260 : 0)} i={i} state={stage === 'open' || stage === 'hop' ? (hot === i ? 'hot' : '') : hot === i ? 'won' : 'lost'}
          mine={!!you.value && g.votes[you.value] === m.id} onPick={canVote ? () => { audio.sfx('ui_confirm'); ui({ a: 'vote', id: m.id }); } : undefined} />
      ))}

      {!shuffle && !chooser && voters.map((p, i) => {
        const at = g.options.indexOf(g.votes[p.id] ?? ''), row = voters.filter((v) => g.votes[v.id] === g.votes[p.id]);
        const k = row.indexOf(p), step = Math.min(TOKEN + 8, (CARD_W - 40 - TOKEN) / Math.max(1, row.length - 1));
        const x = at < 0 ? 74 + voters.filter((v, j) => j < i && !g.votes[v.id]).length * 104 : CARD_X[at]! + 20 + k * step, y = at < 0 ? 950 : 846;
        return (
          <div key={p.id} class={`gd-token${at < 0 ? '' : ' is-cast'}`} data-plate={p.id} title={nameOf(p)} style={{ '--me': p.color, transform: `translate(calc(var(--u) * ${x}), calc(var(--u) * ${y}))`, zIndex: k + 10 }}>
            <Bust char={p.char} color={p.color} mood={at < 0 ? 'normal' : 'happy'} />
          </div>
        );
      })}
      {!shuffle && !chooser && waiting > 0 && !g.picked && <p class="gd-wait in" style={{ '--i': 6, left: `calc(var(--u) * ${92 + waiting * 104})` }}>{cast ? 'still thinking' : 'one vote each'}</p>}
      {chooser && (
        <div class="gd-chooser in" style={{ '--i': 5, '--me': chooser.color }}><Bust char={chooser.char} color={chooser.color} mood="smug" live /><b>{nameOf(chooser)}</b> has the remote</div>
      )}

      <Host line={line} class="gd-host" face={-1} side="top" pose="present" />
      {stage === 'zoom' && hot >= 0 && (
        <div class="gd-splash" style={{ '--field': metas[hot]!.color }}><Cover meta={metas[hot]!} /></div>
      )}
      <p class="sr" aria-live="assertive">{g.picked ? `Next up: ${metaOf(g.picked).title}` : ''}</p>
    </section>
  );
}

function Programme({ meta, x, i, state, mine, onPick }: { meta: GameMeta; x: number; i: number; state: string; mine: boolean; onPick?: () => void }) {
  const Tag = onPick ? 'button' : 'div';
  return (
    <div class={`gd-slot in${state ? ` is-${state}` : ''}`} style={{ left: `calc(var(--u) * ${x})`, '--to': (1920 - CARD_W) / 2 - x, '--i': i * 1.6 + 2 }}>
      <Tag class={`gd-card card${mine ? ' is-mine' : ''}`} {...(onPick ? { type: 'button' as const, onClick: onPick, 'aria-pressed': mine } : {})}>
        <div class="gd-art"><Cover meta={meta} /><span class="pill gd-ch">CH {channelNo(meta.channel)}</span></div>
        <div class="gd-text">
          <Fit as="h2" text={meta.title} class="display gd-name" />
          <p class="gd-tag">{meta.tagline}</p>
          <p class="gd-meta"><ModeIcon mode={meta.mode} /><b>{MODE_NAMES[meta.mode]}</b><i>{CATEGORY_NAMES[meta.category]}</i></p>
        </div>
      </Tag>
    </div>
  );
}
