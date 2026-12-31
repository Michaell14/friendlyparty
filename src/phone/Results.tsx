/** How that went: the round, the table, the end. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { isVip, me, shell, ui, vibrate } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import type { RoomPlayer } from '@/shared/protocol';
import { anotherSeason } from '@/shell/lib';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { Icon } from './icons';
import { closeSheet, Motif, press, Reactions, Star, Strap, useMoments, useReacting, useWatch } from './parts';
import { EyesUp } from './Play';
import { line, listNames, ordinal, plural, type Outcome } from './words';

const Next = ({ label }: { label: string }) => (isVip.value && !shell.value!.paused ? <button type="button" class="rm-next" onClick={press(() => ui({ a: 'skip' }))}>{label}<Icon name="skip" /></button> : null);

/** When the TV gives things away, in seconds: the winner of a game, the new table, and the steps of the awards night. */
const WINNER = [1.25], TABLE = [2.35];
const NIGHT = { awards: 3.4, each: 5.4, given: 2.7, last: 1, third: 3, second: 6.4, first: 11.2, end: 13.5 };

export function Results() {
  const s = shell.value!, m = me.value!, r = s.results, react = useReacting(), told = useMoments(WINNER) > 0;
  const meta = r && gameMeta(r.gameId), place = r?.points.place[m.id];
  if (!r || !meta || place === undefined) return <EyesUp title="Results are in" sub="You are in from the next game" />;
  const total = Object.keys(r.points.place).length, won = r.points.winners.includes(m.id), sides = meta.mode === 'teams' || meta.mode === '1vAll';
  const solo = r.solo === m.id;
  const outcome: Outcome = !r.points.winners.length && meta.mode !== 'coop' ? 'tie'
    : meta.mode === 'coop' ? (r.result.success ? 'coopWin' : 'coopLose')
    : sides ? (won ? (solo ? 'soloWin' : 'sideWin') : solo ? 'soloLose' : 'sideLose')
    : won ? 'win' : place === total ? 'last' : place <= 3 ? 'podium' : 'middle';
  const good = won || !!r.result.success;
  const head = outcome === 'tie' ? 'Draw' : sides ? (won ? (solo ? 'You beat them all' : 'Your side won') : solo ? 'They got you' : 'Other side won') : ordinal(place);
  const own = r.result.display?.[m.id] ?? (r.result.unit && r.result.scores[m.id] !== undefined ? `${r.result.scores[m.id]} ${r.result.unit}` : null);
  return (
    <div class={`rm-result${good && told ? ' is-good' : ''}${told ? '' : ' is-held'}`}>
      <Motif kind="fan" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react || (good && told) ? 'cheer' : told && place === total && total > 1 ? 'shrug' : 'idle'} mood={!told ? 'focus' : good ? 'happy' : place === total ? 'sad' : 'smug'} />
        <p class="rm-gain" aria-label={`${m.gained} points`}><b class="display">+{m.gained}</b><span>{r.multiplier > 1 ? 'double points' : m.gained === 1 ? 'point' : 'points'}</span></p>
      </section>
      <div class="rm-verdict" role="status">
        <p class={`display${sides || outcome === 'tie' ? ' is-words' : ''}`}>{head}</p>
        <p>{line(outcome, s.phaseId + m.slot)}</p>
        {own && <p class="rm-own">{meta.title}: <b>{own}</b></p>}
      </div>
      <Reactions row />
      <Next label="Skip results" />
    </div>
  );
}

function Rung({ p, mine, far }: { p: RoomPlayer; mine: boolean; far: boolean }) {
  return <li class={mine ? 'is-me' : far ? 'is-far' : ''} style={{ '--p': p.color }}><b class="display">{p.rank}</b><Bust char={p.char} color={p.color} class="rm-rung-face" /><span>{mine ? 'You' : p.name}</span><Shape shape={p.shape} color={p.color} /><i>{p.score}</i></li>;
}

export function Standings() {
  const s = shell.value!, moved = useMoments(TABLE) > 0;
  // The table as it was, until the TV moves the rows.
  const players = moved || s.round < 2 ? s.players : s.players.map((p) => ({ ...p, rank: p.prevRank, score: p.score - p.gained }));
  const m = players.find((p) => p.id === me.value!.id)!;
  const table = players.slice().sort((a, b) => a.rank - b.rank || (a.id === m.id ? -1 : b.id === m.id ? 1 : a.slot - b.slot));
  const at = table.findIndex((p) => p.id === m.id);
  const above = table.filter((p) => p.score > m.score).at(-1), level = table.filter((p) => p.id !== m.id && p.score === m.score), below = table.find((p) => p.score < m.score);
  // Three neighbours everywhere, five where there is room for them.
  const around = (n: number) => { const from = Math.max(0, Math.min(at - (n >> 1), table.length - n)); return table.slice(from, from + n); };
  const near = around(3), wide = around(5);
  const climb = m.prevRank - m.rank, left = s.rounds - s.round;
  const gap = above ? <><b>{plural(above.score - m.score, 'point')}</b> behind {above.name}</>
    : level.length ? <>Tied at the top with <b>{listNames(level.map((p) => p.name))}</b></>
    : below ? <><b>{plural(m.score - below.score, 'point')}</b> ahead of {below.name}</> : <>Nobody near you</>;
  return (
    <div class="rm-stand">
      <Motif kind="fan" />
      <div class="rm-rank" role="status">
        <p class="display">{ordinal(m.rank)}</p>
        <div>{s.round > 1 && climb !== 0 && <span class={`rm-climb${climb > 0 ? ' is-up' : ''}`}><Icon name="up" />{climb > 0 ? 'Up' : 'Down'} {Math.abs(climb)}</span>}<p>{gap}</p></div>
      </div>
      <ol class="rm-ladder" key={moved ? 'new' : 'old'}>{wide.map((p) => <Rung key={p.id} p={p} mine={p.id === m.id} far={!near.includes(p)} />)}</ol>
      <p class="rm-left">{left > 1 ? `${left} games to go` : left === 1 ? 'Last game next. Double points.' : 'That was the last one.'}</p>
      <Reactions row />
      <Next label={left ? 'Next game' : 'To the finale'} />
    </div>
  );
}

/** Awards night on the phone: your prizes and your place, each at the moment the TV announces it. */
export function Finale() {
  const s = shell.value!, m = me.value!, f = s.finale, react = useReacting(), watch = useWatch();
  const place = f ? f.order.indexOf(m.id) + 1 : 0;
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  const [now, setNow] = useState(false);
  const podium = NIGHT.awards + (f?.awards.length ?? 0) * NIGHT.each;
  const givenAt = (f?.awards ?? []).map((a, i) => ({ a, at: NIGHT.awards + i * NIGHT.each + NIGHT.given })).filter((x) => x.a.pid === m.id);
  const placeAt = podium + (place === 1 ? NIGHT.first : place === 2 ? NIGHT.second : place === 3 ? NIGHT.third : NIGHT.last);
  const moments = [...givenAt.map((x) => x.at), placeAt, podium + NIGHT.end].sort((a, b) => a - b), passed = useMoments(moments);
  const since = now ? Infinity : passed ? moments[passed - 1]! : -1;
  const mine = givenAt.filter((x) => x.at <= since).map((x) => x.a), placed = placeAt <= since, over = podium + NIGHT.end <= since;

  // Drawn ahead of the tap: browsers only open the share sheet straight from a touch.
  const card = useRef<Promise<File> | null>(null);
  useEffect(() => closeSheet(), [s.phaseId]);
  useEffect(() => {
    if (!place || !over) return;
    const id = setTimeout(() => { card.current = import('./share').then((x) => x.drawCard(shell.peek()!, m.id)); card.current.catch(() => {}); }, 300);
    return () => clearTimeout(id);
  }, [s.phaseId, over]);
  // A nudge for news that is about you, not when the page opens on it.
  const before = useRef(passed);
  useEffect(() => { if (passed > before.current && !now) vibrate(placed && place <= 3 && !over ? 'win' : 'tick'); before.current = passed; }, [passed]);

  if (!f || !place) return <EyesUp title="The finale" sub="Roll the credits" />;
  const share = async () => {
    setState('busy');
    try {
      const kit = await import('./share');
      const file = await (card.current ??= kit.drawCard(s, m.id));
      setState((await kit.shareCard(file, `${ordinal(place)} at Friendly Party. It was friendly when we started.`)) === 'saved' ? 'saved' : 'idle');
    } catch { card.current = null; setState('error'); }
  };
  const vip = s.players.find((p) => p.id === s.vip), winner = s.players.find((p) => p.id === f.order[0]);
  const points = plural(m.score, 'point');
  const strap = !placed ? <Strap top="Awards night" bottom={mine.length ? 'That one is yours' : watch.eyes} />
    : place === 1 ? <Strap top="You won the party" bottom={`${points}. Unbearable, isn’t it`} />
    : <Strap top={points} bottom={over ? `${winner?.name ?? 'Someone'} won. You were there` : 'And the winner is…'} />;
  return (
    <div class={`rm-finale${placed && place === 1 ? ' is-good' : ''}`}>
      <Motif kind="fan" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react || (placed ? place <= 3 : mine.length) ? 'cheer' : 'idle'} mood={placed ? (place <= 3 ? 'happy' : 'smug') : mine.length ? 'happy' : 'focus'} />
        {placed && <p class="rm-place display">{ordinal(place)}</p>}
        <div class="rm-stage-strap" role="status">{strap}</div>
      </section>
      {mine.length > 0 && <ul class="rm-awards">{mine.map((a) => <li key={a.id} class="rm-card"><Icon name="crown" /><span><b class="display">{a.title}</b><small>{a.blurb}</small></span><i>+{a.points}</i></li>)}</ul>}
      <Reactions row />
      <div class="rm-finale-end">
        {!over ? <button type="button" class="rm-next" onClick={press(() => setNow(true))}>Show me now<Icon name="skip" /></button>
          : isVip.value
            ? <div class="rm-two"><Button size="m" color="phosphor" disabled={state === 'busy'} onPress={() => void share()}><Icon name="share" />Share</Button><Button size="m" color="yellow" sound="ui_confirm" onPress={anotherSeason}>Rematch</Button></div>
            : <><Button wide size="m" color="yellow" disabled={state === 'busy'} onPress={() => void share()}><Icon name="share" />Share your result</Button><p class="rm-left">{vip ? `${vip.name} can start a rematch.` : 'Thanks for watching.'}</p></>}
        <p class="rm-note" role="status">{state === 'saved' ? 'Saved to your downloads.' : state === 'error' ? 'Could not make the picture. Try once more.' : ''}</p>
      </div>
    </div>
  );
}
