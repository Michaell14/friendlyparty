/** The awards night: prizes, podium, final table, and the way into the next party. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { ui } from '@/engine/net';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { handIn, shown, type Print } from '../album';
import { splitCaption, TAPE, TILT } from '../albumPrint';
import { anotherSeason, boss, byId, calm, nameOf, remoteWord, useClock, useSpill } from '../lib';
import { line, type Line } from '../lines';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { cues } from '@/shared/night';
import { FinaleStage } from '../sets/FinaleStage';
import './finale.css';

type Beat = { k: 'open' } | { k: 'prize' | 'given' | 'photo'; i: number } | { k: 'podium' | 'third' | 'second' | 'roll' | 'first' | 'table' | 'wall' };

export function Finale({ s }: { s: ShellState }) {
  const f = s.finale!, prizes = f.awards, photos = shown.value;
  const order = useMemo(() => f.order.map((id) => byId(s, id)).filter((p): p is RoomPlayer => !!p), [f, s.players]);
  const q = useMemo(() => cues(prizes.length), [prizes.length]);
  const jump = useRef(0), room = useSpill<HTMLElement>(), since = useClock(s);
  const clock = useRef(() => since() + jump.current).current;

  const script = useMemo(() => {
    const list: { at: number; beat: Beat }[] = [{ at: 0, beat: { k: 'open' } }];
    prizes.forEach((_, i) => list.push({ at: q.awards + i * q.each, beat: { k: 'prize', i } }, { at: q.awards + i * q.each + q.reveal, beat: { k: 'given', i } }));
    list.push({ at: q.podium, beat: { k: 'podium' } }, { at: q.third, beat: { k: 'third' } }, { at: q.second, beat: { k: 'second' } }, { at: q.roll, beat: { k: 'roll' } }, { at: q.first, beat: { k: 'first' } }, { at: q.table, beat: { k: 'table' } });
    // The winner gets a moment alone. Then the photos, one at a time, and in the end all of them on the wall.
    photos.forEach((_, i) => list.push({ at: q.album + i * q.photo, beat: { k: 'photo', i } }));
    if (photos.length) list.push({ at: q.album + photos.length * q.photo, beat: { k: 'wall' } });
    return list;
  }, [q, prizes, photos]);
  const current = () => { const t = clock(); let i = 0; while (i + 1 < script.length && script[i + 1]!.at <= t) i++; return i; };
  const [n, setN] = useState(current);
  const beat = script[Math.min(n, script.length - 1)]!.beat;

  // One timer to the next cue; skipping only moves the clock. When the party stood still because no screen was on, the clock jumps back.
  useEffect(() => {
    const now = current();
    if (now !== n) { setN(now); return; }
    const next = script[n + 1];
    if (!next) return;
    const id = window.setTimeout(() => setN(current()), Math.max(20, (next.at - clock()) * 1000 + 8));
    return () => clearTimeout(id);
  }, [n, script, s.startedAt, !!s.paused]);
  // The way to the result is short; the album comes after it anyway.
  const skip = () => { if (clock() < q.table) { jump.current += q.table - clock(); audio.sfx('whoosh'); setN(current()); } };
  useEffect(() => handIn(), [s.phaseId]);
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
      case 'photo': if (beat.i === 0) audio.music('finale'); audio.sfx('camera', { vol: 0.7 }); break;
      case 'wall': audio.music('finale'); audio.sfx('whoosh', { vol: 0.6 }); break;
    }
    // The second place is announced once the third has had a moment.
    const wait = beat.k === 'third' ? 1500 : beat.k === 'first' ? 1500 : beat.k === 'table' ? 900 : 250;
    if (say && !('i' in beat) && beat.k !== 'open') soon(wait, () => void audio.say(say.id));
    return () => timers.forEach(clearTimeout);
  }, [n]);

  const prize = beat.k === 'prize' || beat.k === 'given' ? prizes[beat.i]! : null, given = beat.k === 'given';
  const table = beat.k === 'table' || beat.k === 'photo' || beat.k === 'wall', shot = beat.k === 'photo' ? beat.i : -1;
  const prizeWinner = prize && byId(s, prize.pid);
  const showWinner = beat.k === 'first' || table, level = order[1]?.score === champion.score;
  return (
    <section ref={room.ref} class={`fn${table ? ' is-table' : ''}${shot >= 0 || beat.k === 'wall' ? ' is-album' : ''}`} aria-label="Finale">
      <FinaleStage order={order} prizes={prizes} photos={photos.length} clock={clock} spill={room} />

      {beat.k === 'open' && <h1 class="display outlined fn-open in-pop" style={{ '--wait': '1500ms' }}>Awards night</h1>}

      {prize && (
        <div class="fn-prize" key={prize.id}>
          <p class="fn-count in"><span class="pill">Award {(beat as { i: number }).i + 1} of {prizes.length}</span></p>
          <Fit as="h2" text={prize.title.replace(/-/g, '-\u2060') /* "Know-It-All" stays in one piece */} lines={2} class="display outlined fn-title in-pop" />
          <p class="fn-blurb in" style={{ '--i': 4 }}>{prize.blurb}</p>
          {given && prizeWinner && <p class="fn-goes card in-pop" style={{ '--wait': '120ms', '--me': prizeWinner.color }}><Shape shape={prizeWinner.shape} color={prizeWinner.color} /><Fit text={nameOf(prizeWinner)} class="fn-goes-name" /><b class="display">+{prize.points}</b></p>}
        </div>
      )}
      {(beat.k === 'open' || prize) && <Host key="host" line={say} class="fn-host" side="right" pose={given ? 'cheer' : 'mic'} delay={beat.k === 'open' ? 1300 : 200 /* her longest line is over when the name is read out */} />}

      {!prize && beat.k !== 'open' && (
        <header class="fn-head">
          {shot >= 0 ? <p class="fn-album in-pop"><span class="display outlined">Tonight’s album</span><span class="pill">{shot + 1} of {photos.length}</span></p>
            : showWinner ? <>
              <Fit as="h1" text={`${nameOf(champion)} wins the season`} class="display outlined fn-winner in-pop" />
              {level && table && <p class="pill fn-why in">{champion.wins > order[1]!.wins ? 'Level on points. More games won.' : 'Level on everything. First to sit down wins.'}</p>}
            </> : say && <p key={say.id} class="fn-say in-pop"><LogoMark class="rs-mark" />{say.text}</p>}
        </header>
      )}
      {(shot >= 0 || beat.k === 'wall') && <Prints photos={photos} upTo={shot >= 0 ? shot : photos.length - 1} wall={beat.k === 'wall'} />}
      {table && <Table s={s} order={order} photos={shot >= 0 || beat.k === 'wall' ? photos.length : 0} />}
      {!table && boss.value && <button type="button" class="fn-skip" onClick={skip}><Icon name="skip" />Skip to the result</button>}

      <p class="sr" aria-live="polite">
        {given && prizeWinner ? `${prize!.title} goes to ${nameOf(prizeWinner)}` : beat.k === 'third' && order[2] ? `Third place: ${nameOf(order[2])}` : beat.k === 'second' && order[1] ? `Second place: ${nameOf(order[1])}` : shot >= 0 ? `Photo ${shot + 1} of ${photos.length}. ${splitCaption(photos[shot]!.caption).join('. ')}` : showWinner ? `${nameOf(champion)} wins the season` : ''}
      </p>
    </section>
  );
}

/** Where print `i` of `n` hangs in the end: centre in units from the middle of the pile, and its size. */
function hang(i: number, n: number): { x: number; y: number; k: number } {
  const cols = n <= 4 ? n : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), row = Math.floor(i / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
  const w = Math.min(rows > 1 ? 316 : 560, (WALL.w - (cols - 1) * 26) / cols), k = w / PRINT.w, h = PRINT.h * k;
  return { x: ((i % cols) - (inRow - 1) / 2) * (w + 26), y: WALL.y + (row - (rows - 1) / 2) * (h + 22), k };
}
const PRINT = { w: 1000, h: 712 }, WALL = { w: 1240, y: -150 };

/**
 * The photos: dropped on a pile one by one, then all of them on the wall. Every print has its place from the start,
 * so a TV that reloads in the middle finds the pile as it was.
 */
function Prints({ photos, upTo, wall }: { photos: Print[]; upTo: number; wall: boolean }) {
  return (
    <ol class={`fn-prints${wall ? ' is-wall' : ''}`} aria-hidden="true">
      {photos.slice(0, upTo + 1).map((p, i) => {
        const at = wall ? hang(i, photos.length) : { x: ((i * 37) % 5) * 9 - 18, y: ((i * 53) % 4) * 8 - 12, k: 1 }, [game, text] = splitCaption(p.caption);
        return (
          <li key={p.key} class={i === upTo ? 'is-top' : ''} style={{ '--x': at.x, '--y': at.y, '--k': at.k, '--tilt': `${TILT[i]! * (wall ? 0.8 : 1)}deg`, '--from': `${i % 2 ? 9 : -9}deg` }}>
            <figure>
              <img src={p.data} alt="" />
              <figcaption><small>{game}</small><Fit text={text} lines={2} class="fn-words" /></figcaption>
              <i style={{ background: TAPE[i] }} />
            </figure>
          </li>
        );
      })}
    </ol>
  );
}

function Table({ s, order, photos }: { s: ShellState; order: RoomPlayer[]; photos: number }) {
  const keys = useRef<HTMLDivElement>(null);
  // A TV with a keyboard or a presenter's remote: Enter goes straight into the next party.
  useEffect(() => { const id = setTimeout(() => keys.current?.querySelector('button')?.focus({ preventScroll: true }), 1200); return () => clearTimeout(id); }, []);
  const wait = calm.value ? 0 : 500, remote = remoteWord();
  return (
    <aside class="fn-side">
      <ol class="fn-table card in" style={{ '--wait': `${wait}ms`, '--rows': order.length }} aria-label="Final table">
        {order.map((p, i) => (
          <li key={p.id} data-plate={p.id} class={i === 0 ? 'is-first' : ''}>
            <b>{i + 1}</b><Shape shape={p.shape} color={p.color} /><Fit text={nameOf(p)} class="fn-name" min={28} />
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
      {photos > 0 && s.finale!.album.length === photos ? <p key="album" class="fn-note in">{photos > 1 ? `These are on your ${remote} too. Save the ones you like.` : `This one is on your ${remote} too.`}</p>
        : !boss.value && <p key="over" class="fn-note in">Season over. {s.rounds} {s.rounds === 1 ? 'show' : 'shows'}, no refunds.</p>}
    </aside>
  );
}
