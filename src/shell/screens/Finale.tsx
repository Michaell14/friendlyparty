/** The awards night: prizes, podium, final table, and the way into the next party. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { serverNow, ui } from '@/engine/net';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { anotherSeason, boss, byId, calm, nameOf } from '../lib';
import { line, type Line } from '../lines';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { cues } from '@/shared/night';
import { FinaleStage } from '../sets/FinaleStage';
import './finale.css';

type Beat = { k: 'open' } | { k: 'prize' | 'given'; i: number } | { k: 'podium' | 'third' | 'second' | 'roll' | 'first' | 'table' };

export function Finale({ s }: { s: ShellState }) {
  const f = s.finale!, prizes = f.awards;
  const order = useMemo(() => f.order.map((id) => byId(s, id)).filter((p): p is RoomPlayer => !!p), [f, s.players]);
  const q = useMemo(() => cues(prizes.length), [prizes.length]);
  const jump = useRef(0);
  const clock = () => (serverNow() - s.startedAt) / 1000 + jump.current;

  const script = useMemo(() => {
    const list: { at: number; beat: Beat }[] = [{ at: 0, beat: { k: 'open' } }];
    prizes.forEach((_, i) => list.push({ at: q.awards + i * q.each, beat: { k: 'prize', i } }, { at: q.awards + i * q.each + q.reveal, beat: { k: 'given', i } }));
    list.push({ at: q.podium, beat: { k: 'podium' } }, { at: q.third, beat: { k: 'third' } }, { at: q.second, beat: { k: 'second' } }, { at: q.roll, beat: { k: 'roll' } }, { at: q.first, beat: { k: 'first' } }, { at: q.table, beat: { k: 'table' } });
    return list;
  }, [q, prizes]);
  const current = () => { const t = clock(); let i = 0; while (i + 1 < script.length && script[i + 1]!.at <= t) i++; return i; };
  const [n, setN] = useState(current);
  const beat = script[Math.min(n, script.length - 1)]!.beat;

  // One timer to the next cue; skipping only moves the clock.
  useEffect(() => {
    const next = script[n + 1];
    if (!next) return;
    const id = window.setTimeout(() => setN(current()), Math.max(20, (next.at - clock()) * 1000 + 8));
    return () => clearTimeout(id);
  }, [n]);
  const skip = () => { const next = script[script.length - 1]!.at; if (clock() < next) { jump.current += next - clock(); audio.sfx('whoosh'); setN(script.length - 1); } };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.code === 'Space' || e.code === 'Enter') && boss.value && !(e.target as HTMLElement).closest('button')) skip(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const seed = s.phaseId;
  const champion = order[0]!;
  const say: Line | null = 'i' in beat ? (beat.k === 'prize' ? line('award', seed + beat.i) : null)
    : beat.k === 'open' ? line('awards', seed) : beat.k === 'podium' ? line('third', seed) : beat.k === 'third' ? line('second', seed) : beat.k === 'roll' ? line('first', seed)
    : beat.k === 'first' ? line('champion', seed) : beat.k === 'table' ? line('goodbye', seed) : null;

  useEffect(() => {
    const timers: number[] = [], soon = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    switch (beat.k) {
      case 'open': audio.sfx('whoosh_big'); break;
      case 'prize': audio.sfx('sting_suspense', { vol: 0.8 }); break;
      case 'given': audio.sfx('sting_reveal'); audio.sfx('applause', { vol: 0.8 }); void audio.say(`name_${byId(s, prizes[beat.i]!.pid)?.char}`); break;
      case 'third': case 'second': soon(320, () => { audio.sfx('land'); audio.sfx('cymbal', { vol: 0.7 }); audio.sfx('applause', { vol: 0.8 }); }); break;
      case 'roll': audio.music(null, { fade: 0.3 }); audio.sfx('drumroll'); break;
      case 'first': soon(320, () => { audio.sfx('cymbal'); audio.sfx('fanfare_big'); audio.sfx('cheer_big'); }); break;
      case 'table': audio.music('finale'); break;
    }
    // The second place is announced once the third has had a moment.
    const wait = beat.k === 'third' ? 1500 : beat.k === 'first' ? 1500 : beat.k === 'table' ? 900 : 250;
    if (say && !('i' in beat) && beat.k !== 'open') soon(wait, () => void audio.say(say.id));
    return () => timers.forEach(clearTimeout);
  }, [n]);

  const prize = 'i' in beat ? prizes[beat.i]! : null, given = beat.k === 'given', table = beat.k === 'table';
  const prizeWinner = prize && byId(s, prize.pid);
  const showWinner = beat.k === 'first' || table;
  return (
    <section class={`fn${table ? ' is-table' : ''}`} aria-label="Finale">
      <FinaleStage order={order} prizes={prizes} clock={clock} class="fn-stage" />

      {beat.k === 'open' && <h1 class="display outlined fn-open in-pop" style={{ '--wait': '1500ms' }}>Awards night</h1>}

      {prize && (
        <div class="fn-prize" key={prize.id}>
          <p class="fn-count in"><span class="pill">Award {(beat as { i: number }).i + 1} of {prizes.length}</span></p>
          <Fit as="h2" text={prize.title} lines={2} class="display outlined fn-title in-pop" />
          <p class="fn-blurb in" style={{ '--i': 4 }}>{prize.blurb}</p>
          {given && prizeWinner && <p class="fn-goes card in-pop" style={{ '--wait': '120ms', '--me': prizeWinner.color }}><Shape shape={prizeWinner.shape} color={prizeWinner.color} /><Fit text={nameOf(prizeWinner)} class="fn-goes-name" /><b class="display">+{prize.points}</b></p>}
        </div>
      )}
      {(beat.k === 'open' || prize) && <Host key="host" line={say} class="fn-host" side="right" pose={given ? 'cheer' : 'mic'} delay={beat.k === 'open' ? 1900 : 300} />}

      {!prize && beat.k !== 'open' && (
        <header class="fn-head">
          {showWinner ? <Fit as="h1" text={`${nameOf(champion)} wins the season`} class="display outlined fn-winner in-pop" /> : say && <p key={say.id} class="fn-say in-pop"><LogoMark class="rs-mark" />{say.text}</p>}
        </header>
      )}
      {table && <Table s={s} order={order} />}
      {!table && boss.value && <button type="button" class="fn-skip" onClick={skip}><Icon name="skip" />Skip to the result</button>}

      <p class="sr" aria-live="polite">
        {given && prizeWinner ? `${prize!.title} goes to ${nameOf(prizeWinner)}` : beat.k === 'third' && order[2] ? `Third place: ${nameOf(order[2])}` : beat.k === 'second' && order[1] ? `Second place: ${nameOf(order[1])}` : showWinner ? `${nameOf(champion)} wins the season` : ''}
      </p>
    </section>
  );
}

function Table({ s, order }: { s: ShellState; order: RoomPlayer[] }) {
  const keys = useRef<HTMLDivElement>(null);
  // A TV with a keyboard or a presenter's remote: Enter goes straight into the next party.
  useEffect(() => { const id = setTimeout(() => keys.current?.querySelector('button')?.focus({ preventScroll: true }), 1200); return () => clearTimeout(id); }, []);
  const wait = calm.value ? 0 : 500;
  return (
    <aside class="fn-side">
      <ol class="fn-table card in" style={{ '--wait': `${wait}ms`, '--rows': order.length }} aria-label="Final table">
        {order.map((p, i) => (
          <li key={p.id} data-plate={p.id} class={i === 0 ? 'is-first' : ''}>
            <b>{i + 1}</b><Shape shape={p.shape} color={p.color} /><Fit text={nameOf(p)} class="fn-name" />
            <span class="fn-wins">{p.wins > 0 && <><Icon name="trophy" />{p.wins}</>}</span><strong class="display">{p.score}</strong>
          </li>
        ))}
      </ol>
      {boss.value && (
        <div class="fn-keys in" ref={keys} style={{ '--wait': `${wait + 300}ms` }}>
          <Button size="l" wide sound="ui_confirm" onPress={anotherSeason}>Another season</Button>
          <Button wide color="phosphor" sound="ui_back" onPress={() => ui({ a: 'again' })}>Back to the lobby</Button>
        </div>
      )}
      {!boss.value && <p class="fn-note in">Season over. {s.rounds} {s.rounds === 1 ? 'show' : 'shows'}, no refunds.</p>}
    </aside>
  );
}
