/** How that went: the round, the table, the end. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { isVip, me, note, shell, ui, vibrate } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { factorLabel } from '@/shared/between';
import { cues, resultCues, type ResultCues } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { Pid } from '@/shared/types';
import { anotherSeason } from '@/shell/season';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { AlbumKey } from './AlbumKey';
import { Icon, type IconName } from './icons';
import { AFTER_TV, closeSheet, Motif, press, Reactions, Star, Strap, useMoments, useReacting, useWatch } from './parts';
import { EyesUp } from './Play';
import { line, listNames, ordinal, plural, type Outcome } from './words';

const Next = ({ label }: { label: string }) => (isVip.value && !shell.value!.paused ? <button type="button" class="rm-next" onClick={press(() => ui({ a: 'skip' }))}>{label}<Icon name="skip" /></button> : null);

/** When the TV moves the table, in seconds. Results and the awards night have cues of their own (shared/night.ts). */
const TABLE = [2.35];

interface Extra { icon: IconName; title: string; text: string; /** null: there was nothing to win or lose */ points: number | null; at: number }
/** What this round's surprise did for this player: one line at most, and not before the TV has got to it. */
function extraOf(s: ShellState, pid: Pid, c: ResultCues): Extra | null {
  const r = s.results!, i = r.bonus.findIndex((b) => b.pid === pid), points = i < 0 ? null : r.bonus[i]!.points, last = c.titles - 0.4, n = note.value;
  switch (s.twist?.k) {
    case 'envelope': return { icon: 'envelope', title: `The envelope says ×${r.multiplier}`, text: ['It is the thought that counts.', 'A very decent envelope.', 'Somebody upstairs likes you all.'][r.multiplier - 1] ?? '', points: null, at: c.envelope!.open };
    case 'mission': return n.mission && (points !== null ? { icon: 'mask', title: 'Mission accomplished', text: n.mission.text.replace(/\. .*/, '.'), points, at: c.bonus[i]! } : { icon: 'mask', title: 'Mission missed', text: n.mission.text.replace(/\. .*/, '.'), points, at: last });
    case 'allin': return n.bet === 'safe' ? { icon: 'dice', title: 'You played safe', text: 'Sensible. Terrible television.', points: null, at: last }
      : n.bet !== 'all' ? null
      : points === null ? { icon: 'dice', title: 'All in, for nothing', text: 'There was nothing to double.', points, at: last }
      : points > 0 ? { icon: 'dice', title: 'All in paid off', text: 'Your points, twice.', points, at: c.bonus[i]! }
      : { icon: 'dice', title: 'All in did not pay off', text: 'The network keeps half.', points, at: c.bonus[i]! };
    case 'antenna': return points === null ? null : { icon: 'antenna', title: 'The golden antenna', text: 'Fastest thumb in the building.', points, at: c.bonus[i]! };
    case 'pirate': return { icon: 'skull', title: `That was ${gameMeta(r.gameId)!.title}`, text: 'Now they tell you.', points: null, at: c.extras };
    default: return null;
  }
}
const TIMES = ['', 'point', 'double point', 'triple point'];

export function Results() {
  const s = shell.value!, m = me.value!, r = s.results, react = useReacting(), c = resultCues(s);
  const extra = r ? extraOf(s, m.id, c) : null, title = r?.titles[m.id];
  const at = { named: c.named, paid: c.paid + AFTER_TV, extra: (extra?.at ?? 0) + AFTER_TV, title: c.titles + AFTER_TV };
  const moments = Object.values(at).sort((a, b) => a - b), passed = useMoments(moments), since = passed ? moments[passed - 1]! : -1;
  const told = at.named <= since, paid = at.paid <= since, extraTold = at.extra <= since, titled = at.title <= since;
  // A nudge when it is about you, not when the page opens on it.
  const before = useRef(extraTold);
  useEffect(() => { if (extraTold && !before.current && extra?.points) vibrate(extra.points > 0 ? 'win' : 'lose'); before.current = extraTold; }, [extraTold]);
  const meta = r && gameMeta(r.gameId), place = r?.points.place[m.id];
  if (!r || !meta || place === undefined) return <EyesUp title="Results are in" sub="You are in from the next game" />;
  const total = Object.keys(r.points.place).length, won = r.points.winners.includes(m.id), sides = meta.mode === 'teams' || meta.mode === '1vAll';
  const solo = r.solo === m.id;
  const outcome: Outcome = !r.points.winners.length && meta.mode !== 'coop' ? 'tie'
    : meta.mode === 'coop' ? (r.result.success ? 'coopWin' : 'coopLose')
    : sides ? (won ? (solo ? 'soloWin' : 'sideWin') : solo ? 'soloLose' : 'sideLose')
    : won ? 'win' : place === total ? 'last' : place <= 3 ? 'podium' : 'middle';
  const good = meta.mode === 'coop' ? !!r.result.success : won;
  const head = outcome === 'tie' ? 'Draw' : sides ? (won ? (solo ? 'You beat them all' : 'Your side won') : solo ? 'They got you' : 'Other side won') : ordinal(place);
  const own = r.result.display?.[m.id] ?? (r.result.unit && r.result.scores[m.id] !== undefined ? `${r.result.scores[m.id]} ${r.result.unit}` : null);
  // The sum so far, always as much as the TV has handed out: points of the round first, the surprise on top.
  const sum = m.gained - (extraTold ? 0 : extra?.points ?? 0), pirate = s.twist?.k === 'pirate';
  return (
    <div class={`rm-result${good && told ? ' is-good' : ''}${told ? '' : ' is-held'}${extra ? ' has-extra' : ''}`}>
      <Motif kind="fan" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react || (good && told) ? 'cheer' : told && place === total && total > 1 ? 'shrug' : 'idle'} mood={!told ? 'focus' : good ? 'happy' : place === total ? 'normal' : 'smug'} />
        {paid && <p class="rm-gain" key={sum} aria-label={`${sum} points`}><b class="display">+{sum}</b><span>{TIMES[r.multiplier] ?? 'point'}{sum === 1 ? '' : 's'}</span></p>}
      </section>
      <div class="rm-verdict" role="status">
        <p class={`display${sides || outcome === 'tie' ? ' is-words' : ''}`}>{head}</p>
        {/* Tonight's title is the better joke; without one the network has a line ready. */}
        {!title && <p>{line(outcome, s.phaseId + m.slot)}</p>}
        {/* What the pirates put on is a secret for a moment longer. */}
        {own && <p class="rm-own">{pirate ? 'You had' : `${meta.title}:`} <b>{own}</b></p>}
        {title && <p class={`rm-title${titled ? '' : ' is-later'}`}><small>Tonight’s title</small><b class="display">{title}</b></p>}
      </div>
      {extra && <p class={`rm-card rm-extra${extraTold ? '' : ' is-later'}`} role="status"><Icon name={extra.icon} /><span><b class="display">{extra.title}</b><small>{extra.text}</small></span>{extra.points !== null && <i class="display">{extra.points > 0 ? `+${extra.points}` : `−${-extra.points}`}</i>}</p>}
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
      <p class="rm-left">{left > 1 ? `${left} games to go` : left === 1 ? `Last game next. ${factorLabel(s.finaleFactor)}.` : 'That was the last one.'}</p>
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
  const q = cues(f?.awards.length ?? 0), end = q.first + 2.7;
  const givenAt = (f?.awards ?? []).map((a, i) => ({ a, at: q.awards + i * q.each + q.reveal + AFTER_TV })).filter((x) => x.a.pid === m.id);
  const placeAt = (place === 1 ? q.first : place === 2 ? q.second : place === 3 ? q.third : q.podium + 0.7) + AFTER_TV;
  const moments = [...givenAt.map((x) => x.at), placeAt, end].sort((a, b) => a - b), passed = useMoments(moments);
  const since = now ? Infinity : passed ? moments[passed - 1]! : -1;
  const mine = givenAt.filter((x) => x.at <= since).map((x) => x.a), placed = placeAt <= since, over = end <= since;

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

  if (!f || !place) return <EyesUp title="The finale" sub="Roll the credits"><AlbumKey now={false} /></EyesUp>;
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
    : <Strap top={points} bottom={!over ? 'And the winner is…'
      // Level at the top looks like a mistake until somebody says what decided it.
      : winner?.score === m.score ? `As many as ${winner.name}, ${winner.wins > m.wins ? 'but fewer wins' : 'who sat down first'}`
      : `${winner?.name ?? 'Someone'} won. You were there`} />;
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
        <AlbumKey now={now} />
        {!over ? <button type="button" class="rm-next" onClick={press(() => setNow(true))}>Show me now<Icon name="skip" /></button>
          : isVip.value
            ? <div class="rm-two"><Button size="m" color="phosphor" disabled={state === 'busy'} onPress={() => void share()}><Icon name="share" />Share</Button><Button size="m" color="yellow" sound="ui_confirm" onPress={anotherSeason}>Rematch</Button></div>
            : <><Button wide size="m" color="yellow" disabled={state === 'busy'} onPress={() => void share()}><Icon name="share" />Share your result</Button><p class="rm-left">{vip ? `${vip.name} can start a rematch.` : 'Thanks for watching.'}</p></>}
        <p class="rm-note" role="status">{state === 'saved' ? 'Saved to your downloads.' : state === 'error' ? 'Could not make the picture. Try once more.' : ''}</p>
      </div>
    </div>
  );
}
