/** The leaderboard: scores count up, then everybody climbs or slides to their new place. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { serverNow } from '@/engine/net';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { calm, nameOf } from '../lib';
import { line } from '../lines';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import './standings.css';

/** Seconds: gains pop up, scores count, rows move, the leader is crowned. */
const GAINS = 0.7, COUNT = 1.2, MOVE = 2.35, CROWN = 3.0;

export function Standings({ s }: { s: ShellState }) {
  const skip = useRef(Math.max(0, (serverNow() - s.startedAt) / 1000));
  const [stage, setStage] = useState(() => (calm.value || skip.current > CROWN ? 4 : 0));
  const { before, after } = useMemo(() => {
    const prev = (p: RoomPlayer) => p.score - p.gained;
    return {
      before: s.players.slice().sort((a, b) => prev(b) - prev(a) || a.prevRank - b.prevRank || a.slot - b.slot).map((p) => p.id),
      after: s.players.slice().sort((a, b) => b.score - a.score || a.rank - b.rank || prev(b) - prev(a) || a.slot - b.slot).map((p) => p.id),
    };
  }, [s.phaseId]);
  const leader = s.players.find((p) => p.id === after[0])!, tied = s.players.filter((p) => p.rank === 1).length > 1;
  const newLeader = s.round > 1 && !tied && leader.prevRank !== 1;
  const climber = s.players.slice().sort((a, b) => b.prevRank - b.rank - (a.prevRank - a.rank))[0]!;
  const last = s.round + 1 === s.rounds, over = s.round >= s.rounds;
  const remark = useMemo(() => line(over ? 'scores' : last ? 'lastround' : newLeader ? 'leader' : s.round > 1 && climber.prevRank - climber.rank >= 3 ? 'comeback' : s.round > 1 && !tied && s.round % 2 === 0 ? 'hold' : 'scores', s.phaseId), [s.phaseId]);

  useEffect(() => {
    if (stage === 4) return;
    const timers = [GAINS, COUNT, MOVE, CROWN].map((at, i) => window.setTimeout(() => {
      setStage(i + 1);
      if (i === 0) audio.sfx('pop');
      if (i === 2 && before.some((id, k) => after[k] !== id)) audio.sfx('rank_up');
      if (i === 3 && newLeader) { audio.sfx('crown'); audio.sfx('cheer', { vol: 0.6 }); }
    }, Math.max(0, (at - skip.current) * 1000)));
    return () => timers.forEach(clearTimeout);
  }, []);

  const n = s.players.length, rowH = Math.min(164, 848 / n);
  return (
    <section class="st" aria-label="Standings">
      <header class="st-head">
        <h1 class="display in">{over ? 'Final standings' : 'Standings'}</h1>
        <ol class="st-dial in" style={{ '--i': 1 }} aria-label={`After show ${s.round} of ${s.rounds}`}>{Array.from({ length: s.rounds }, (_, i) => <li key={i} class={i < s.round ? 'is-done' : i === s.round ? 'is-next' : ''}>{i === s.rounds - 1 ? '×2' : ''}</li>)}</ol>
      </header>
      <ol class="st-rows" style={{ '--h': rowH }}>
        {s.players.map((p) => {
          const from = before.indexOf(p.id), to = after.indexOf(p.id), up = p.prevRank - p.rank, at = stage >= 3 ? to : from;
          return (
            <li key={p.id} data-plate={p.id} class={`st-row${stage >= 3 && to < from ? ' is-up' : ''}${stage === 4 && p.rank === 1 ? ' is-top' : ''}`} style={{ transform: `translateY(calc(var(--u) * ${at * rowH}))`, '--me': p.color }} aria-label={`${p.rank}. ${nameOf(p)}, ${p.score} points`}>
              <div class="st-in in-left" style={{ '--i': from, '--wait': '120ms' }}>
                <b class="st-rank display">{stage >= 3 ? p.rank : p.prevRank}</b>
                <span class="st-face"><Bust char={p.char} color={p.color} mood={stage < 3 ? 'normal' : p.rank === 1 || up > 0 ? 'happy' : up < 0 ? 'shock' : 'normal'} /></span>
                <Fit text={nameOf(p)} class="st-name" /><Shape shape={p.shape} color={p.color} />
                <span class="st-move" aria-hidden="true">{stage >= 3 && s.round > 1 && up !== 0 && <i class={up > 0 ? 'up' : 'down'}><Icon name="up" />{Math.abs(up)}</i>}</span>
                <span class="st-wins" title="Games won">{p.wins > 0 && <><Icon name="trophy" />{p.wins}</>}</span>
                <span class="st-gain">{stage >= 1 && p.gained > 0 && <i class="in-pop" style={{ '--wait': '0ms', '--i': from * 0.6 }}>+{p.gained}</i>}</span>
                <Count from={p.score - p.gained} to={p.score} go={stage >= 2} still={calm.value || skip.current > MOVE} />
              </div>
              {stage === 4 && p.rank === 1 && !tied && <span class="st-crown in-pop" style={{ '--wait': '0ms' }}><Icon name="crown" /></span>}
            </li>
          );
        })}
      </ol>
      {!over && (
        <div class={`st-next card in${last ? ' is-last' : ''}`} style={{ '--i': 6 }}>
          {last ? <><b class="display">Season finale</b><span>One show left. All points count double.</span></> : <><b class="display">Show {s.round + 1} of {s.rounds}</b><span>{s.settings.pick === 'vote' ? 'Get ready to vote' : s.settings.pick === 'vip' ? 'Last place gets the remote' : 'The TV picks the next one'}</span></>}
        </div>
      )}
      <Host line={remark} class="st-host" face={-1} delay={over ? 300 : (CROWN - skip.current) * 1000} side="top" pose={newLeader ? 'cheer' : 'present'} mood={newLeader ? 'shock' : 'happy'} />
    </section>
  );
}

/** Counts up in steps you can follow, with a tick per step while it runs. */
function Count({ from, to, go, still }: { from: number; to: number; go: boolean; still: boolean }) {
  const [v, set] = useState(still ? to : from);
  useEffect(() => {
    if (!go || still || from === to) { if (go) set(to); return; }
    const t0 = performance.now(), ms = 850;
    let raf = 0, shown = from;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), now = Math.round(from + (to - from) * (1 - (1 - k) ** 2));
      if (now !== shown) { shown = now; set(now); audio.sfx('score_tick', { vol: 0.25, rate: 0.9 + k * 0.4 }); }
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [go]);
  return <b class="st-score display">{v}</b>;
}
