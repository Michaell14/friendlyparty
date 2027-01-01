/** The awards night: prizes, podium, final table, photos, and then the way into the next party or a proper goodbye. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { isVip, ui } from '@/engine/net';
import { aheadOf, beats, cues, DEAF, decidedBy } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { Bars, Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { useHold, useSettled } from '@/ui/hold';
import { handIn, shown, type Print } from '../album';
import { splitCaption, TAPE, TILT } from '../albumPrint';
import { useBeside } from '../beside';
import { anotherSeason, boss, byId, calm, listNames, nameOf, remoteWord, someNames, useClock, useCues, useSpill } from '../lib';
import { line, type Line } from '../lines';
import { Fit } from '../parts/Fit';
import { Host } from '../parts/Host';
import { Icon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { FinaleStage } from '../sets/FinaleStage';
import './finale.css';

export function Finale({ s }: { s: ShellState }) {
  const f = s.finale!, prizes = f.awards, photos = shown.value;
  // People and their places, side by side. A seat can vanish while the credits roll.
  const ranked = useMemo(() => f.order.map((id, i) => ({ p: byId(s, id)!, place: f.places[i]! })).filter((r) => r.p), [f, s.players]);
  // On stage whoever left early stands in the row with the others, behind everybody who has a place.
  const cast = useMemo(() => [...ranked.filter((r) => r.place), ...ranked.filter((r) => !r.place).map((r) => ({ ...r, place: NO_STEP }))], [ranked]);
  const order = useMemo(() => cast.map((r) => r.p), [cast]), night = useMemo(() => ({ awards: f.awards, bye: f.bye, places: cast.map((r) => r.place) }), [cast]);
  const q = useMemo(() => cues(night), [night]), script = useMemo(() => beats(night, photos.length), [night, photos.length]);
  const room = useSpill<HTMLElement>(), clock = useClock(s);

  const current = () => { const t = clock(); let i = 0; while (i + 1 < script.length && script[i + 1]!.at <= t) i++; return i; };
  const [n, setN] = useState(current);
  const beat = script[Math.min(n, script.length - 1)]!.beat, bye = f.bye !== null;

  // One timer to the next cue. A press moves the beginning of the finale back for the whole room, a pause moves it on: both set a new one.
  useEffect(() => {
    const now = current();
    if (now !== n) { setN(now); return; }
    const next = script[n + 1];
    if (!next || bye) return;
    const id = window.setTimeout(() => setN(current()), Math.max(20, (next.at - clock()) * 1000 + 8));
    return () => clearTimeout(id);
  }, [n, script, s.startedAt, !!s.paused, bye]);
  useEffect(() => handIn(), [s.phaseId]);

  const seed = s.phaseId, winners = ranked.filter((r) => r.place === 1).map((r) => r.p), many = winners.length > 1, all = winners.length > 2 && winners.length === order.length;
  const says = {
    podium: q.third !== null ? line('third', seed) : q.second !== null ? line('second', seed) : null,
    third: q.second !== null ? line('second', seed) : null,
    roll: line('first', seed), first: line(many ? 'champions' : 'champion', seed), table: line('again', seed),
  };
  const say: Line | null = beat.k === 'prize' ? line('award', seed + beat.i) : beat.k === 'open' ? line('awards', seed) : beat.k in says ? says[beat.k as keyof typeof says] : null;

  useEffect(() => {
    if (bye) return;
    const timers: number[] = [], soon = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    switch (beat.k) {
      case 'open': audio.sfx('whoosh_big'); break;
      case 'prize': audio.sfx('sting_suspense', { vol: 0.8 }); break;
      case 'given': audio.sfx('sting_reveal'); audio.sfx('applause', { vol: 0.8 }); void audio.say(`name_${byId(s, prizes[beat.i]!.pid)?.char}`); break;
      case 'third': case 'second': soon(320, () => { audio.sfx('land'); audio.sfx('cymbal', { vol: 0.7 }); audio.sfx('applause', { vol: 0.8 }); }); break;
      case 'roll': audio.music(null, { fade: 0.3 }); audio.sfx('drumroll'); break;
      case 'first': soon(320, () => { audio.sfx('cymbal'); audio.sfx('fanfare_big'); audio.sfx('cheer_big'); }); soon(1240, () => audio.sfx('crown')); break;
      case 'wide': audio.music('finale'); audio.sfx('applause'); break;
      case 'table': audio.music('finale', { vol: 0.8 }); audio.sfx('whoosh', { vol: 0.6 }); break;
      case 'photo': if (beat.i === 0) audio.music('finale', { vol: 0.8 }); audio.sfx('camera', { vol: 0.7 }); break;
      case 'wall': audio.music('finale', { vol: 0.8 }); audio.sfx('whoosh', { vol: 0.6 }); break;
    }
    // The next place is announced once the last one has had a moment. Whoever wins is called by the name of their character.
    const wait = beat.k === 'third' ? CALL_MS : beat.k === 'first' ? 1500 : beat.k === 'table' ? 2600 : 250;
    if (say && beat.k !== 'open' && beat.k !== 'prize') soon(wait, () => { if (beat.k === 'first' && !many) void audio.say(`name_${winners[0]!.char}`).then(() => audio.say(say.id)); else void audio.say(say.id); });
    return () => timers.forEach(clearTimeout);
  }, [n, bye]);

  // A tablet's remote has these buttons itself.
  const beside = useBeside(), runs = boss.value && !(beside === 'panel' && isVip.value) && !s.paused;
  const awake = useCues(clock, [DEAF.start]) > 0, more = n < script.length - 1 && beat.k !== 'first';
  const prize = beat.k === 'prize' || beat.k === 'given' ? prizes[beat.i]! : null, given = beat.k === 'given';
  const table = beat.k === 'table' || beat.k === 'photo' || beat.k === 'wall', shot = beat.k === 'photo' ? beat.i : -1, wall = beat.k === 'wall';
  const prizeWinner = prize && byId(s, prize.pid);
  const who = all ? 'Everybody' : someNames(winners.map(nameOf)), wins = many && !all ? 'win the season' : 'wins the season';
  // Close up the name comes in below, as big as it goes; when the picture opens it moves out of the way of the others.
  const close = beat.k === 'first' && !calm.value, titled = beat.k === 'wide' || table || (beat.k === 'first' && calm.value);
  const decided = decidedBy(f, s.players), why = decided === 'wins' ? `Level on points. ${listOr(winners)} won more games.` : decided === 'level' ? 'Same points, same number of wins.' : decided === 'early' ? wentHome(aheadOf(f, s.players).map((id) => byId(s, id)!)) : '';
  return (
    <section ref={room.ref} class={`fn${table ? ' is-table' : ''}${shot >= 0 || wall ? ' is-album' : ''}${bye ? ' is-bye' : ''}`} aria-label="Finale">
      <FinaleStage night={night} order={order} photos={photos.length} clock={clock} spill={room} />

      {bye ? <Goodbye s={s} photos={photos} runs={runs} /> : <>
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

        {close && <h1 class="fn-champ" style={{ '--sx': room.x, '--sy': room.y }}><Bars /><Fit text={who} class="display fn-champ-name" /><span>{wins}</span></h1>}
        {!prize && !close && beat.k !== 'open' && (
          <header class="fn-head">
            {shot >= 0 ? <p class="fn-album in-pop"><span class="display outlined">Tonight’s album</span><span class="pill">{shot + 1} of {photos.length}</span></p>
              : titled ? <>
                <Fit as="h1" text={`${who} ${wins}`} lines={2} class="display outlined fn-winner in-pop" />
                {why && beat.k === 'table' && <p class="pill fn-why in">{why}</p>}
              </> : say && <p key={say.id} class="fn-say in-pop" style={{ '--wait': `${beat.k === 'third' ? CALL_MS : 300}ms` }}><LogoMark class="rs-mark" />{say.text}</p>}
          </header>
        )}
        {(shot >= 0 || wall) && <Prints photos={photos} upTo={shot >= 0 ? shot : photos.length - 1} hung={wall ? 'wall' : null} />}
        {table && <Table s={s} ranked={ranked} photos={shot >= 0 || wall ? photos.length : 0} runs={runs} last={!more} />}
        {runs && awake && more && <Skip next={shot >= 0 ? 'Next photo' : table ? 'Photos' : 'Next'} all={table ? 'Hold: all photos' : 'Hold: final table'} />}
      </>}

      <p class="sr" aria-live="polite">
        {bye ? '' : given && prizeWinner ? `${prize!.title} goes to ${nameOf(prizeWinner)}` : beat.k === 'third' || beat.k === 'second' ? `${beat.k === 'third' ? 'Third' : 'Second'} place: ${listNames(ranked.filter((r) => r.place === (beat.k === 'third' ? 3 : 2)).map((r) => nameOf(r.p)))}` : shot >= 0 ? `Photo ${shot + 1} of ${photos.length}. ${splitCaption(photos[shot]!.caption).join('. ')}` : close || titled ? `${who} ${wins}. ${why}` : ''}
      </p>
    </section>
  );
}
/** The place of people without one: no step has this number. */
const NO_STEP = 99;
const wentHome = (l: RoomPlayer[]) => `${l.length > 2 ? 'Some' : listNames(l.map(nameOf))} ${l.length > 1 ? 'were' : 'was'} ahead, but had to leave early.`;
/** How long third place is on stage before second place is called. */
const CALL_MS = 1900;
const listOr = (l: RoomPlayer[]) => (l.length > 2 ? 'The winners' : listNames(l.map(nameOf)));

/** One press goes one moment further. A second of holding, for people who have seen enough, brings the final table. */
function Skip({ next, all }: { next: string; all: string }) {
  const go = (whole: boolean) => { audio.unlock(); audio.sfx(whole ? 'whoosh' : 'ui_tap'); ui({ a: 'skip', all: whole }); };
  const { held, on } = useHold(() => go(false), () => go(true), true);
  return <button type="button" class={`fn-skip${held ? ' is-held' : ''}`} aria-label={`${next}. ${all}.`} {...on}><b>{next}<Icon name="skip" /></b><small>{all}</small></button>;
}

const PRINT = { w: 1000, h: 712 };
/** Where the photos hang in the end, in units from the middle of the pile: beside the final table, and beside Cathy for the goodbye. `big`: how wide one is in a single row, in two rows. */
const HUNG = { wall: { x: 0, y: -156, w: 1240, big: [520, 300] }, bye: { x: 506, y: -186, w: 1130, big: [400, 244] } } as const;
/** Print `i` of `n`: its centre and its size. */
function hang(i: number, n: number, at: keyof typeof HUNG): { x: number; y: number; k: number } {
  const wall = HUNG[at], cols = n <= 4 ? n : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), row = Math.floor(i / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
  const w = Math.min(wall.big[rows - 1]!, (wall.w - (cols - 1) * 26) / cols), k = w / PRINT.w, h = PRINT.h * k;
  return { x: wall.x + ((i % cols) - (inRow - 1) / 2) * (w + 26), y: wall.y + (row - (rows - 1) / 2) * (h + 22), k };
}

/**
 * The photos: dropped on a pile one by one, then all of them on the wall. Every print has its place from the start,
 * so a TV that reloads in the middle finds the pile as it was.
 */
function Prints({ photos, upTo, hung }: { photos: Print[]; upTo: number; hung: keyof typeof HUNG | null }) {
  return (
    <ol class={`fn-prints${hung ? ' is-wall' : ''}`} aria-hidden="true">
      {photos.slice(0, upTo + 1).map((p, i) => {
        const at = hung ? hang(i, photos.length, hung) : { x: ((i * 37) % 5) * 9 - 18, y: ((i * 53) % 4) * 8 - 12, k: 1 }, [game, text] = splitCaption(p.caption);
        return (
          <li key={p.key} class={i === upTo ? 'is-top' : ''} style={{ '--x': at.x, '--y': at.y, '--k': at.k, '--tilt': `${TILT[i]! * (hung ? 0.8 : 1)}deg`, '--from': `${i % 2 ? 9 : -9}deg` }}>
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

/** Both ways out are the same size: one more party, or home. A press that is still down from skipping, or comes right after it, starts nothing. */
function Ways({ class: cls, small }: { class: string; small?: boolean }) {
  const sure = useSettled();
  return (
    <div class={`${cls} in`} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>
      <Button size={small ? 's' : 'm'} wide={!small} sound="ui_confirm" onPress={sure(anotherSeason)}>Another party</Button>
      {!small && <Button size="m" wide color="phosphor" onPress={sure(() => ui({ a: 'goodnight' }))}>That’s it for tonight</Button>}
    </div>
  );
}

function Table({ s, ranked, photos, runs, last }: { s: ShellState; ranked: { p: RoomPlayer; place: number }[]; photos: number; runs: boolean; last: boolean }) {
  const side = useRef<HTMLElement>(null);
  // A TV with a keyboard or a presenter's remote: once there is nothing more to see, Enter goes straight into the next party.
  useEffect(() => { if (!last || !runs) return; const id = setTimeout(() => side.current?.querySelector('button')?.focus({ preventScroll: true }), 1200); return () => clearTimeout(id); }, [last, runs]);
  const wait = calm.value ? 0 : 500, remote = remoteWord();
  return (
    <aside class="fn-side" ref={side}>
      <ol class="fn-table card in" style={{ '--wait': `${wait}ms`, '--rows': ranked.length }} aria-label="Final table">
        {ranked.map(({ p, place }) => (
          <li key={p.id} data-plate={p.id} class={place === 1 ? 'is-first' : place ? '' : 'is-gone'}>
            <b>{place || <span class="sr">No place</span>}</b><Shape shape={p.shape} color={p.color} />{place ? <Fit text={nameOf(p)} class="fn-name" /> : <span class="fn-gone"><Fit text={nameOf(p)} class="fn-name" /><small>left early</small></span>}
            <span class="fn-wins">{p.wins > 0 && <><Icon name="trophy" />{p.wins}</>}</span><strong class="display">{p.score}</strong>
          </li>
        ))}
      </ol>
      {runs && <Ways class="fn-keys" />}
      {photos > 0 && s.finale!.album.length === photos ? <p key="album" class="fn-note in">{photos > 1 ? `The photos are on your ${remote} too.` : `This one is on your ${remote} too.`}</p>
        : !runs && <p key="over" class="fn-note in">Season over. {s.played.length}{'\u00a0'}{s.played.length === 1 ? 'show' : 'shows'}, no refunds.</p>}
    </aside>
  );
}

/** "That's it for tonight": everybody in front of the curtain, the photos once more, and Cathy sees people to the door. Then the music fades and it stays like this. */
function Goodbye({ s, photos, runs }: { s: ShellState; photos: Print[]; runs: boolean }) {
  useEffect(() => {
    audio.sfx('applause'); audio.sfx('whoosh', { vol: 0.5 });
    audio.music('finale', { vol: 0.5 });
    const id = setTimeout(() => audio.music(null, { fade: 6 }), 24_000);
    return () => clearTimeout(id);
  }, []);
  const kept = photos.length > 0 && s.finale!.album.length === photos.length;
  return <>
    <h1 class="display outlined fn-bye in-pop">Thanks for playing</h1>
    {photos.length > 0 && <Prints photos={photos} upTo={photos.length - 1} hung="bye" />}
    <Host key="bye" line={line('goodbye', s.phaseId)} class={`fn-bye-host${photos.length ? ' has-photos' : ''}`} side={photos.length ? 'top' : 'right'} pose="cheer" delay={900} />
    {kept && <p class="fn-bye-note pill in" style={{ '--wait': '1600ms' }}>The photos are still on your {remoteWord()}</p>}
    {runs && <Ways class="fn-bye-keys" small />}
    <p class="sr" role="status">Thanks for playing. See you next time.</p>
  </>;
}
