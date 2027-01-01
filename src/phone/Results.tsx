/** How that went: the round, and the table after it. The end of the party is in Finale.tsx. */
import { useEffect, useRef } from 'preact/hooks';
import { isVip, me, note, shell, ui, vibrate } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { factorLabel } from '@/shared/between';
import { KNOWING, resultCues, type ResultCues } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { Pid } from '@/shared/types';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { Icon, type IconName } from './icons';
import { AFTER_TV, Motif, press, Reactions, Star, useMoments, useReacting } from './parts';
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
/** What the points were multiplied by, next to them: "points", "double points", "four times the points". */
const counted = (factor: number, sum: number) => (factor > 1 ? factorLabel(factor).toLowerCase() : sum === 1 ? 'point' : 'points');

/** One true good thing about a round that somebody else won: who was left behind, or what the game counted. */
function goodThing(s: ShellState, id: Pid): string {
  const r = s.results!, { place } = r.points, n = (k: string) => Math.round(r.result.stats?.[id]?.[k] ?? 0), scores = r.result.scores;
  const side = r.teams.length === 2 ? r.teams.find((t) => t.includes(id) && t.length > 1) : undefined, behind = side ? [] : Object.keys(place).filter((x) => place[x]! > place[id]!);
  if (r.solo === id) return `It took ${r.teams.flat().length - 1} people to stop you.`;
  if (side?.every((x) => x === id || (scores[x] ?? 0) < (scores[id] ?? 0))) return 'You were the best on your side.';
  if (behind.length) return `You beat ${behind.length > 1 ? `${behind.length} others` : s.players.find((p) => p.id === behind[0])?.name ?? 'somebody'}.`;
  if (n('correct') > 0 && KNOWING.has(gameMeta(r.gameId)!.category)) return `You got ${plural(n('correct'), 'answer')} right.`;
  if (n('hits') > 1) return `You landed ${n('hits')} hits.`;
  if (n('votes') > 0) return `You got ${plural(n('votes'), 'vote')}.`;
  if (n('coins') > 1) return `You grabbed ${n('coins')} coins.`;
  const sum = r.bonus.some((b) => b.pid === id) ? 0 : r.points.points[id] ?? 0;
  return sum > 0 ? `Still ${plural(sum, 'point')} richer.` : '';
}

export function Results() {
  const s = shell.value!, m = me.value!, r = s.results, react = useReacting(), c = resultCues(s);
  const extra = r ? extraOf(s, m.id, c) : null, title = r?.titles[m.id];
  const at = { named: c.named, paid: c.paid + AFTER_TV, extra: (extra?.at ?? 0) + AFTER_TV, title: c.titles + AFTER_TV };
  const moments = Object.values(at).sort((a, b) => a - b), passed = useMoments(moments), since = passed ? moments[passed - 1]! : -1;
  const told = at.named <= since, paid = at.paid <= since, extraTold = at.extra <= since, titled = at.title <= since;
  // A nudge when it is about you, not when the page opens on it.
  const before = useRef(extraTold);
  useEffect(() => { if (extraTold && !before.current && extra?.points) vibrate(extra.points > 0 ? 'win' : 'tick'); before.current = extraTold; }, [extraTold]);
  const meta = r && gameMeta(r.gameId), place = r?.points.place[m.id];
  if (!r || !meta || place === undefined) return <EyesUp title="Results are in" sub="You are in from the next game" />;
  const total = Object.keys(r.points.place).length, won = r.points.winners.includes(m.id), sides = meta.mode === 'teams' || meta.mode === '1vAll';
  const solo = r.solo === m.id;
  const outcome: Outcome = !r.points.winners.length && meta.mode !== 'coop' ? 'tie'
    : meta.mode === 'coop' ? (r.result.success ? 'coopWin' : 'coopLose')
    : sides ? (won ? (solo ? 'soloWin' : 'sideWin') : solo ? 'soloLose' : 'sideLose')
    : won ? 'win' : place === total ? 'last' : place <= 3 ? 'podium' : 'middle';
  const good = meta.mode === 'coop' ? !!r.result.success : won;
  const head = outcome === 'tie' ? 'Draw' : sides ? (won ? (solo ? 'You beat them all' : 'Your side won') : solo ? 'They got you' : 'Other side won') : ordinal(place), words = sides || outcome === 'tie';
  const own = r.result.display?.[m.id] ?? (r.result.unit && r.result.scores[m.id] !== undefined ? `${r.result.scores[m.id]} ${r.result.unit}` : null);
  const nice = good || meta.mode === 'coop' ? '' : goodThing(s, m.id);
  // The sum so far, always as much as the TV has handed out: points of the round first, the surprise on top.
  const sum = m.gained - (extraTold ? 0 : extra?.points ?? 0), pirate = s.twist?.k === 'pirate';
  return (
    <div class={`rm-result${good && told ? ' is-good' : ''}${told ? '' : ' is-held'}${extra ? ' has-extra' : ''}`}>
      <Motif kind="fan" />
      <h1 class="sr">Results</h1>
      <section class={`rm-stage rm-stage-big${words ? ' has-words' : ''}`}>
        <Star char={m.char} color={m.color} pose={react || (good && told) ? 'cheer' : told && place === total && total > 1 ? 'shrug' : 'idle'} mood={!told ? 'focus' : good ? 'happy' : place === total ? 'normal' : 'smug'} />
        {paid && <p class="rm-gain" key={sum} aria-label={`${sum} points`}><b class="display">+{sum}</b><span>{counted(r.multiplier, sum)}</span></p>}
      </section>
      <div class="rm-verdict" role="status">
        <p class={`display${words ? ' is-words' : ''}`}>{head}</p>
        {/* Somebody else won: what went well comes first. Tonight's title is the better joke; without one the network has a line ready. */}
        {nice ? <p>{nice}</p> : !title && <p>{line(outcome, s.phaseId + m.slot)}</p>}
        {/* What the pirates put on is a secret for a moment longer. */}
        {own && <p class="rm-own">{pirate ? 'Your result:' : `${meta.title}:`} <b>{own}</b></p>}
        {title && <p class={`rm-title${titled ? '' : ' is-later'}`}><small>Tonight’s title</small><b class="display">{title}</b></p>}
      </div>
      {/* On a short phone both share one place: reactions until the TV gets to the surprise, then the card. */}
      <div class="rm-turn">
        {extra && <p class={`rm-card rm-extra${extraTold ? '' : ' is-later'}`} role="status"><Icon name={extra.icon} /><span><b class="display">{extra.title}</b><small>{extra.text}</small></span>{extra.points !== null && <i class="display">{extra.points > 0 ? `+${extra.points}` : `−${-extra.points}`}</i>}</p>}
        <Reactions row />
      </div>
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
  const table = players.slice().sort((a, b) => a.rank - b.rank || (a.id === m.id ? -1 : b.id === m.id ? 1 : b.score - b.gained - (a.score - a.gained) || a.slot - b.slot));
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
      <h1 class="sr">Standings</h1>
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
