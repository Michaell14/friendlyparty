/**
 * The remote of somebody at a computer: one line under the picture with who you are, the keys that work right now,
 * reactions, sound and the menu. The picture says and offers everything else, so nothing stands here twice.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PadStrip, Secret } from '@/controller';
import { Caps } from '@/controller/look';
import { teach } from '@/controller/teach';
import { fits } from '@/controller/words';
import { audio } from '@/engine/audio';
import { controller, me, note, shell, ui } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { undecided } from '@/shared/between';
import { practising } from '@/shared/intro';
import { cues, placeOf } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import { boss, reader } from '@/shell/lib';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { AlbumKey } from './AlbumKey';
import { setSound, soundOn } from './device';
import { Icon } from './icons';
import { GoldenKey } from './late';
import { AFTER_TV, getReady, openSheet, press, Reactions, useCalled, useMoments, useStanding } from './parts';
import { listNames, ordinal, plural } from './words';

/* ------------------------------------------------------------------ parts */

/** Keys of the menus between the games. Text fields, dialogs and a button somebody walked to keep theirs. */
function useShortcut(fn: (code: string) => boolean | void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const at = e.target instanceof Element ? e.target : null;
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || at?.closest('input, textarea, [role=dialog]') || (e.code === 'Enter' && at?.closest('button, a'))) return;
      if (latest.current(e.code.replace('Numpad', 'Digit').replace('DigitEnter', 'Enter'))) e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
}

const Say = ({ title, children }: { title?: ComponentChildren; children?: ComponentChildren }) => <p class="lap-say" role="status">{title && <b class="display">{title}</b>}{children && <span>{children}</span>}</p>;

interface Pick { id: string; name: string; color: string }
/** One of two, with the keys 1 and 2. The key that counts stays down. */
function Picks({ label, list, value, open, pick }: { label: string; list: Pick[]; value: string | null | undefined; open: boolean; pick: (id: string) => void }) {
  const choose = (id: string) => { if (id !== value) press(() => pick(id), 'ui_lock')(); };
  useShortcut((code) => { const p = open ? list[['Digit1', 'Digit2'].indexOf(code)] : undefined; if (p) choose(p.id); return !!p; });
  return (
    <div class="lap-picks" role="radiogroup" aria-label={label}>
      {list.map((p, i) => (
        <button type="button" role="radio" key={p.id} aria-checked={p.id === value} disabled={!open} class="lap-pick" style={{ '--c': p.color }} onClick={() => choose(p.id)}>
          <kbd class="ct-cap">{i + 1}</kbd><b class="display">{p.name}</b>
        </button>
      ))}
    </div>
  );
}

/** Moves the party on. Whoever runs it from this computer has no other place for it: the picture shows no host keys while somebody plays here. */
const Next = ({ label }: { label: string }) => (boss.value && !shell.value!.paused ? <button type="button" class="lap-next" onClick={press(() => ui({ a: 'skip' }))}>{label}<Icon name="skip" /></button> : null);

/* ------------------------------------------------------------------ what works right now */

function Vote({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const g = s.guide!, mine = g.votes[m.id], own = g.chooser === m.id;
  const open = !g.picked && s.settings.pick !== 'shuffle' && (!g.chooser || own);
  // The cards themselves carry the keys and show the choice, so they are not listed here a second time.
  useShortcut((code) => {
    const id = open && !s.paused ? g.options[['Digit1', 'Digit2', 'Digit3'].indexOf(code)] : undefined;
    if (id && id !== mine) press(() => ui({ a: 'vote', id }), 'ui_lock')();
    return !!id;
  });
  if (!open) return null;
  if (mine) return <Say title={`${own ? 'Your pick' : 'Your vote'}: ${gameMeta(mine)?.title ?? ''}`}>{undecided(s).length ? 'You can still change it.' : 'Here we go.'}</Say>;
  return <Say title={own ? 'You hold the remote' : 'Your vote'}>Press {g.options.length > 2 ? '1, 2 or 3' : '1 or 2'}, or click a card.</Say>;
}

/** Who you are and Ready. The keys of the coming game are in the picture. If that is the TV of a whole room, it shows the keys of their phones, and those of this keyboard stand here. */
function Learn({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const game = s.game!, meta = gameMeta(game.id);
  const pirate = s.twist?.k === 'pirate', bets = s.twist?.k === 'allin', mission = s.twist?.k === 'mission' ? note.value.mission : null;
  const cast = game.teams.some((t) => t.includes(m.id));
  const solo = game.solo === m.id, role = !meta?.secretRoles && meta?.roles ? (solo ? meta.roles.solo : meta.roles.crew) : null;
  // All in is answered with 1 and 2, so a game that uses them as well would only confuse.
  const keys = !meta || reader(s) ? [] : teach(role?.controls ?? meta.controls, solo ? game.keys?.solo : game.keys?.crew, m.color).filter((t) => t.caps.length && !(bets && t.caps.includes('1')));
  const practise = () => ui({ a: 'practice', on: true });
  useShortcut((code) => {
    if (!cast || pirate || s.paused) return false;
    if (code === 'KeyT') { press(practise)(); return true; } // T for try. The space bar is a key of most games, and P turns a secret mission over
    if (code !== 'Enter' || m.ready || bets) return false;
    audio.unlock(); getReady(); return true;
  });
  if (!meta) return null;
  if (!cast) return <Say title="Cast without you">You are in from the next game.</Say>;
  if (pirate) return <Say title="No keys yet">They turn up here with the game.</Say>;
  return <>
    {role && <Say title={role.name}>{solo ? 'That is you.' : 'You are one of them.'}</Say>}
    {keys.length > 0 && <ul class="lap-learn" aria-label="Your keys">{keys.map((t) => <li key={t.icon + t.label}><Caps keys={t.caps} /><span>{fits(t.label, { keys: true, picture: false }, t.icon !== 'choose')}</span></li>)}</ul>}
    {mission && <div class="cs lap-secret"><Secret label={`Secret mission, +${mission.points}`} text={mission.text} /></div>}
    <Button class="lap-ready lap-try" color="phosphor" onPress={practise}>Practice<kbd class="ct-cap">T</kbd></Button>
    {bets ? <Picks label="Play safe or go all in" open={!s.paused} value={note.value.bet} pick={(v) => ui({ a: 'bet', v: v as 'safe' | 'all' })} list={[{ id: 'safe', name: 'Play safe', color: 'var(--cyan)' }, { id: 'all', name: 'All in', color: 'var(--magenta)' }]} /> : m.ready ? <p class="lap-ok display" role="status"><Icon name="check" />Ready</p>
      : <Button class="lap-ready" color="yellow" sound={null} onPress={getReady}>Ready<kbd class="ct-cap">Enter</kbd></Button>}
  </>;
}

/** Trying the coming game out: its keys, and the way on. */
function Trying({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const spec = controller.value.spec, bets = s.twist?.k === 'allin', slow = useCalled(s, m), back = () => ui({ a: 'practice', on: false });
  useShortcut((code) => { if (code !== 'KeyR' || m.ready || bets || s.paused) return false; audio.unlock(); getReady(); return true; });
  return <>
    <div class="lap-play">{spec && <PadStrip spec={spec} player={m} />}</div>
    <button type="button" class="lap-next" aria-label="Rules" onClick={press(back, 'ui_close')}><Icon name="left" /><span>Rules</span></button>
    {m.ready ? <p class="lap-ok display"><Icon name="check" />Ready</p>
      : <Button class={`lap-ready${slow ? ' is-slow' : ''}`} color="yellow" sound={null} onPress={bets ? back : getReady}>{bets ? 'Your bet' : <>Ready<kbd class="ct-cap">R</kbd></>}</Button>}
  </>;
}

function Duel({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const d = s.duel!, foe = s.players.find((p) => p.id !== m.id && d.pids.includes(p.id));
  if (!d.pids.includes(m.id) || !foe || d.outcome) return null;
  return <>
    <Picks label="Split or steal" open={!s.paused} value={note.value.duel} pick={(v) => ui({ a: 'duel', v: v as 'split' | 'steal' })} list={[{ id: 'split', name: 'Split', color: 'var(--green)' }, { id: 'steal', name: 'Steal', color: 'var(--red)' }]} />
    <Say title={<>Can you trust {foe.name}?</>}>{note.value.duel ? 'You can still change it.' : 'Nobody else sees what you press.'}</Say>
  </>;
}

/** The distance to the next one up: the picture tells the closest race of all, this is yours. Not before the rows have moved. */
function Gap({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const told = useMoments([2.35]) > 0;
  if (!told) return null;
  const by = s.players.slice().sort((a, b) => b.score - a.score), above = by.filter((p) => p.score > m.score).at(-1), level = by.filter((p) => p.id !== m.id && p.score === m.score), below = by.find((p) => p.score < m.score);
  return above ? <Say title={plural(above.score - m.score, 'point')}>behind {above.name}</Say>
    : level.length ? <Say title="Tied at the top">with {level.length > 2 ? plural(level.length, 'other') : listNames(level.map((p) => p.name))}</Say>
    : below ? <Say title={plural(m.score - below.score, 'point')}>ahead of {below.name}</Say> : null;
}

/** Your place as a picture to keep, once the TV has told it. */
function Share({ s, m }: { s: ShellState; m: RoomPlayer }) {
  const f = s.finale!, place = placeOf(f, m.id), over = useMoments([cues(f).table + AFTER_TV]) > 0;
  const card = useRef<Promise<File> | null>(null), [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  if (!place || !over) return null;
  const share = async () => {
    setState('busy');
    try {
      const kit = await import('./share');
      setState((await kit.shareCard(await (card.current ??= kit.drawCard(s, m.id)), `${ordinal(place)} at Friendly Party. It was friendly when we started.`)) === 'saved' ? 'saved' : 'idle');
    } catch { card.current = null; setState('error'); }
  };
  return <><button type="button" class="lap-next" aria-disabled={state === 'busy'} onClick={press(() => { if (state !== 'busy') void share(); })}><Icon name="share" />Share your result</button>
    {(state === 'saved' || state === 'error') && <Say>{state === 'saved' ? 'Saved to your downloads.' : 'That did not work. Try once more.'}</Say>}</>;
}

/** A game runs, but it has no keys for this player right now. */
function Watching({ s, m }: { s: ShellState; m: RoomPlayer }) {
  return s.game?.teams.some((t) => t.includes(m.id)) ? null : <Say title="Watch the show">You are in from the next game.</Say>;
}

function Now({ s, m, edit }: { s: ShellState; m: RoomPlayer; edit: () => void }) {
  const spec = controller.value.spec;
  switch (s.phase) {
    case 'lobby': return <><button type="button" class="lap-next" onClick={press(edit)}><Icon name="edit" />Change character</button><button type="button" class="lap-next" aria-haspopup="dialog" onClick={() => openSheet('comfort')}><Icon name="comfort" />Comfort</button></>;
    case 'guide': return s.guide ? <Vote s={s} m={m} /> : null;
    case 'intro': return !s.game ? null : practising(s, m.id) ? <Trying s={s} m={m} /> : <Learn s={s} m={m} />;
    case 'play': return spec ? <div class="lap-play"><PadStrip spec={spec} player={m} /></div> : <Watching s={s} m={m} />;
    case 'results': return <Next label="Skip results" />;
    case 'standings': return <><Gap s={s} m={m} /><Next label={s.round < s.rounds ? 'Next game' : 'To the finale'} /></>;
    case 'duel': return s.duel ? <Duel s={s} m={m} /> : null;
    case 'finale': return s.finale ? <><AlbumKey now={s.finale.bye !== null} /><Share s={s} m={m} /></> : null;
    default: return null;
  }
}

/** Phases in which nothing in the picture says how this player is doing. */
const SCORED = new Set<ShellState['phase']>(['guide', 'intro', 'duel']);
/** Phases in which the keys come first and the emoji take what is left. */
const BUSY = new Set<ShellState['phase']>(['intro', 'play']);

export const SoundKey = () => <button type="button" class="rm-top-menu" aria-label="Sound" title="Sound (M)" aria-pressed={soundOn.value} onClick={press(() => setSound(!soundOn.value), 'ui_toggle')}><Icon name={soundOn.value ? 'sound' : 'mute'} /></button>;

export function Strip({ edit }: { edit: () => void }) {
  const s = shell.value!, m = me.value!, { score, rank } = useStanding(m, s);
  return (
    // A click never takes the focus: afterwards the space bar would press that button again instead of jumping.
    <section class={`lap-strip${BUSY.has(s.phase) ? ' is-busy' : ''}${practising(s, m.id) ? ' is-trying' : s.phase === 'intro' && !reader(s) ? ` is-learning${s.twist?.k === 'mission' && note.value.mission ? ' has-mission' : ''}` : ''}`} data-phase={s.phase} data-paused={s.paused ? '' : undefined} style={{ '--me': m.color }} aria-label="Your controls" onMouseDown={(e) => e.preventDefault()}>
      <p class="lap-you"><Bust char={m.char} color={m.color} /><b>{m.name}</b><Shape shape={m.shape} color={m.color} />{SCORED.has(s.phase) && s.round > 0 && rank !== null && <span class="lap-score"><b class="display">{score}</b><i>{ordinal(rank)}</i></span>}</p>
      <div class="lap-now" key={s.phaseId}><Now s={s} m={m} edit={edit} /></div>
      <Reactions row />
      <GoldenKey />
      <div class="lap-tools"><SoundKey /><button type="button" class="rm-top-menu" aria-label="Menu" title="Menu (Esc)" aria-haspopup="dialog" onClick={() => openSheet('menu')}><Icon name="menu" /></button></div>
    </section>
  );
}
