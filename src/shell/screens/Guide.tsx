/** The vote: three programmes, everybody's face on the one they want, and a reveal that turns into the next screen. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui, you } from '@/engine/net';
import { drawn, factorLabel, PICK_CUES, pickedAt, tally, undecided } from '@/shared/between';
import type { ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Shape, useCountdown } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { useBeside } from '../beside';
import { byId, calm, metaOf, MODE_NAMES, nameOf, reader, remoteWord, useClock, useCues } from '../lib';
import { lastRound, line as say } from '../lines';
import { showsCode } from '../parts/CodePlate';
import { Cover } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon, ModeIcon } from '../parts/icons';
import './guide.css';

const CARD_W = 490, CARD_X = [70, 590, 1110], TOKEN = 84;
/** Where the winning card ends up, see gd-won: in the middle, a little higher, a tenth bigger. */
const WON = { x: 960 - (CARD_W * 1.1) / 2, y: 836, k: 1.1 };

type Stage = 'open' | 'draw' | 'win' | 'zoom';
/** Whether there is a decision yet, and which card is lit. The winner of a real vote is simply shown; only a tie wavers, and only between the tied. */
function useReveal(s: ShellState, spinning: boolean): { hot: number; stage: Stage } {
  const g = s.guide!, target = g.picked ? g.options.indexOf(g.picked) : -1, chance = target >= 0 && !spinning && drawn(g);
  const [spin, setSpin] = useState(-1);
  useEffect(() => {
    if (!spinning || g.picked || calm.value) return;
    let i = 0;
    const id = setInterval(() => { i++; setSpin(i % g.options.length); audio.sfx('ui_move', { vol: 0.4, rate: 1 + (i % 3) * 0.12 }); }, 130);
    return () => clearInterval(id);
  }, [spinning, g.picked]);
  const { win, zoom } = PICK_CUES[chance ? 'tie' : 'clear'], tied = g.options.flatMap((id, i) => (tally(g).top.includes(id) ? [i] : [])), n = tied.length;
  // From the moment who is out has left: slower and slower, the last one is the winner.
  const hops = chance && !calm.value ? Array.from({ length: 7 }, (_, i) => 0.4 + (win - 0.4) * (i / 7) ** 1.6) : [];
  const passed = useCues(useClock(s, pickedAt(s)), target < 0 ? [] : [...hops, win, zoom], (i) => {
    if (i < hops.length) audio.sfx('ui_move', { vol: 0.6, rate: 1 + i * 0.05 }); else audio.sfx(i === hops.length ? 'sting_reveal' : 'whoosh_big');
  });
  if (target < 0) return { hot: spin, stage: 'open' };
  if (passed > hops.length) return { hot: target, stage: passed > hops.length + 1 ? 'zoom' : 'win' };
  return { hot: passed ? tied[(((tied.indexOf(target) - hops.length + passed - 1) % n) + n) % n]! : -1, stage: chance ? 'draw' : 'open' };
}

/** One line that is always true: what to do, who is missing, and in the end why this one won. */
function headline(s: ShellState, stage: Stage, waiting: number): [title: string, sub: string] {
  const g = s.guide!, t = tally(g), chooser = byId(s, g.chooser), shuffle = s.settings.pick === 'shuffle';
  if (stage === 'draw') return t.cast ? ['It’s a tie!', 'The TV decides'] : ['No votes?', 'Then the TV decides'];
  if (g.picked && stage !== 'open') return ['Up next', shuffle ? 'Picked by the TV' : chooser ? `Picked by ${nameOf(chooser)}` : !t.cast ? 'Picked by the TV' : t.top.length > 1 ? 'A tie, and the TV decided' : t.cast === 1 ? `Picked by ${nameOf(byId(s, Object.keys(g.votes)[0]))}` : t.most === t.cast ? 'Everybody agrees' : `${t.most} of ${t.cast} votes`];
  const title = shuffle ? 'The TV is choosing' : s.finaleRound ? 'The last game' : 'What’s on next?';
  if (shuffle) return [title, 'Hands off the remote'];
  if (chooser) return [title, `${nameOf(chooser)} holds the remote`];
  if (!t.cast) return [title, reader(s) ? 'Pick one of these' : `Vote on your ${remoteWord()}`];
  const last = undecided(s)[0];
  return [title, !waiting ? 'All votes are in' : waiting > 1 ? `Waiting for ${waiting} more votes` : t.top.length > 1 ? `It’s up to ${nameOf(last)}` : `Waiting for ${nameOf(last)}`];
}

export function Guide({ s }: { s: ShellState }) {
  const g = s.guide!, metas = g.options.map(metaOf);
  const shuffle = s.settings.pick === 'shuffle', chooser = byId(s, g.chooser);
  const { hot, stage } = useReveal(s, shuffle);
  const voters = s.players.filter((p) => !p.bot && ((p.connected && p.entered) || g.votes[p.id])), waiting = undecided(s).length;
  // Nobody left to wait for: no clock runs for nobody.
  const done = !!g.picked || (!g.chooser && !waiting && voters.length > 0), left = useCountdown(done || shuffle || s.paused ? null : s.endsAt);
  const canVote = !!you.value && !g.picked && !shuffle && (!g.chooser || g.chooser === you.value);
  const keys = useBeside() === 'strip' && canVote && !s.paused;

  const cast = Object.keys(g.votes).length, before = useRef(cast);
  useEffect(() => { if (cast > before.current) audio.sfx('vote'); before.current = cast; }, [cast]);
  useEffect(() => { if (left !== null && left > 0 && left <= 3) audio.sfx('count_tick'); }, [left]);
  useEffect(() => { if (stage === 'draw' && cast) audio.sfx('ooh', { vol: 0.6 }); }, [stage]);

  const chance = !!g.picked && !shuffle && drawn(g), top = tally(g).top;
  // A party of 12 to 19 games has just said "half time" in its break.
  const half = s.rounds >= 8 && (s.rounds < 12 || s.rounds >= 20) && s.round === Math.floor(s.rounds / 2) + 1;
  const line = g.picked ? say(chance && cast ? 'votetie' : 'picked', s.phaseId) : s.finaleRound ? lastRound(s.finaleFactor, s.phaseId) : say(half ? 'halfway' : shuffle ? 'zapping' : g.chooser ? 'remote' : 'vote', s.phaseId);
  const [title, sub] = headline(s, stage, waiting), over = stage === 'win' || stage === 'zoom';
  const at = (id: string) => CARD_X[g.options.indexOf(id)]! + (metas.length < 3 ? (3 - metas.length) * 260 : 0);

  return (
    <section class={`gd gd-${stage}${showsCode(s) ? ' has-code' : ''}`} aria-label="Channel vote">
      <header class="gd-head">
        <div class="gd-words">
          <Fit as="h1" text={title} class="display gd-title in" />
          <p class="gd-sub in" style={{ '--i': 1 }}>{s.rounds > 1 && !over && stage !== 'draw' && (s.finaleRound ? <b class="pill gd-factor">{factorLabel(s.finaleFactor)}</b> : <span class="pill">Game {s.round} of {s.rounds}</span>)}<span class="gd-say" aria-live="polite"><Fit text={sub} /></span></p>
        </div>
        {left !== null ? <b class={`gd-clock display in${left <= 3 ? ' is-low' : ''}`} key={left <= 3 ? left : 'c'} aria-hidden="true">{left}</b> : done && !g.picked && <b class="gd-clock is-done"><Icon name="check" /></b>}
      </header>

      {metas.map((m, i) => (
        <Programme key={m.id} meta={m} x={at(m.id)} i={i} state={over ? (hot === i ? 'won' : 'lost') : stage === 'draw' && !top.includes(m.id) ? 'lost' : hot === i ? 'hot' : ''}
          mine={!!you.value && g.votes[you.value] === m.id} cap={keys ? i + 1 : undefined} onPick={canVote ? () => { audio.sfx('ui_confirm'); ui({ a: 'vote', id: m.id }); } : undefined} />
      ))}

      {!shuffle && !chooser && voters.map((p) => {
        const vote = g.votes[p.id], row = voters.filter((v) => g.votes[v.id] === vote), k = row.indexOf(p), step = Math.min(TOKEN + 8, (CARD_W - 40 - TOKEN) / Math.max(1, row.length - 1));
        const won = over && vote === g.picked, out = !won && !!g.picked && (over || !vote || !top.includes(vote));
        const [x, y] = won ? [WON.x + (20 + k * step) * WON.k, WON.y] : vote ? [at(vote) + 20 + k * step, 846] : [74 + k * 104, 950];
        return (
          <div key={p.id} class={`gd-token${out ? ' is-out' : ''}`} data-plate={p.id} title={nameOf(p)} style={{ '--me': p.color, transform: `translate(calc(var(--u) * ${x}), calc(var(--u) * ${out && vote ? y + 980 : y})) scale(${won ? WON.k : 1})`, zIndex: k + 10 }}>
            <Bust char={p.char} color={p.color} mood={vote ? 'happy' : 'normal'} /><Shape shape={p.shape} color={p.color} class="mark" />
          </div>
        );
      })}
      {!shuffle && !chooser && waiting > 0 && voters.length > 1 && !g.picked && <p class="gd-wait in" style={{ '--i': 6, left: `calc(var(--u) * ${92 + waiting * 104})` }}>{cast ? 'still thinking' : 'one vote each'}</p>}
      {chooser && !over && (
        <div class="gd-chooser in" style={{ '--i': 5, '--me': chooser.color }}><Bust char={chooser.char} color={chooser.color} mood="smug" live /><Shape shape={chooser.shape} color={chooser.color} /><b>{nameOf(chooser)}</b></div>
      )}

      <Host line={line} class="gd-host" face={-1} side="top" pose="present" delay={g.picked ? 80 : 350} />
      {stage === 'zoom' && hot >= 0 && (
        <div class="gd-splash" style={{ '--field': metas[hot]!.color }}><Cover meta={metas[hot]!} /></div>
      )}
      <p class="sr" aria-live="assertive">{over ? `Next up: ${metaOf(g.picked!).title}` : ''}</p>
    </section>
  );
}

function Programme({ meta, x, i, state, mine, cap, onPick }: { meta: GameMeta; x: number; i: number; state: string; mine: boolean; /** the key that chooses it, for somebody who plays on this computer */ cap?: number; onPick?: () => void }) {
  const Tag = onPick ? 'button' : 'div';
  return (
    <div class={`gd-slot in${state ? ` is-${state}` : ''}`} style={{ left: `calc(var(--u) * ${x})`, '--to': (1920 - CARD_W) / 2 - x, '--i': i * 1.6 + 2 }}>
      <Tag class={`gd-card card${mine ? ' is-mine' : ''}`} {...(onPick ? { type: 'button' as const, onClick: onPick, 'aria-pressed': mine } : {})}>
        <Cover meta={meta} number={false} class="gd-art" />
        {cap && <kbd class="ct-cap gd-cap" aria-hidden="true">{cap}</kbd>}
        <Fit as="h2" text={meta.title} class="display gd-name" />
        <p class="gd-does">{meta.does}</p>
        <p class="gd-mode"><ModeIcon mode={meta.mode} />{MODE_NAMES[meta.mode]}</p>
      </Tag>
    </div>
  );
}
