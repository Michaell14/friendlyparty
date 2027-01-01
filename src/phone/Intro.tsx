/** How to play, from where you are standing: what you are after, your keys, and Ready. Everything else waits behind "More". */
import { Suspense } from 'preact/compat';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { fits } from '@/controller/words';
import { audio } from '@/engine/audio';
import { hasKeys } from '@/engine/device';
import { me, note, shell, ui, vibrate } from '@/engine/net';
import { gameMeta } from '@/games/registry';
import { part } from '@/screen';
import { factorLabel } from '@/shared/between';
import { nudges, unready } from '@/shared/intro';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { Button } from '@/ui/Button';
import { Figure } from '@/ui/Portrait';
import { Icon } from './icons';
import { Bets, MissionCard, Pirate } from './late';
import { Clock, Faces, HasPicture, Motif, press, Reactions, useMoments, useReacting } from './parts';
import { listNames, MODE_NAME, plural } from './words';

const loadLesson = () => import('./Lesson');
const Lesson = part(() => loadLesson().then((m) => ({ default: m.Lesson })));
export const preloadLesson = () => void loadLesson().catch(() => { /* asked for again with the first instructions */ });

export function Intro() {
  const s = shell.value!, game = s.game, meta = game && gameMeta(game.id);
  if (!meta) return null;
  // Pirates tell you whose side you are on and nothing else. Whatever game it is stays off this phone, and so does the news that somebody has a secret.
  if (s.twist?.k === 'pirate') return <Suspense fallback={null}><Pirate>{!meta.secretRoles && <div class="rm-sides"><Sides game={game} meta={meta} /></div>}</Pirate></Suspense>;
  return <Brief game={game} meta={meta} />;
}

/** Everybody by which side they are on, seen from here. `side` is -1 for somebody who came in after the casting. */
function useSides(game: NonNullable<ShellState['game']>) {
  const s = shell.value!, m = me.value!, side = game.teams.findIndex((t) => t.includes(m.id));
  const pick = (ids: string[] = []) => ids.map((id) => s.players.find((p) => p.id === id)).filter((p): p is RoomPlayer => !!p);
  return { side, mates: pick(game.teams[side]).filter((p) => p.id !== m.id), rivals: pick(game.teams.filter((_, i) => i !== side).flat()) };
}

function Sides({ game, meta }: { game: NonNullable<ShellState['game']>; meta: GameMeta }) {
  const { side, mates, rivals } = useSides(game);
  return side < 0 ? <p>This one was cast without you. You are in from the next game.</p>
    : meta.secretRoles ? <p>One of you is not like the others.</p>
    : meta.mode === 'coop' ? <p><b>Everyone together.</b> Best helper gets the most points.</p>
    : meta.mode === 'ffa' ? <p><b>Free-for-all.</b> Trust nobody.</p>
    : !mates.length ? <><p><b>Just you</b> against {plural(rivals.length, 'player')}</p><Faces list={rivals} /></>
    : <><p>With <b>{mates.length > 3 ? plural(mates.length, 'other') : listNames(mates.map((p) => p.name))}</b><br />against {rivals.length > 2 ? plural(rivals.length, 'player') : listNames(rivals.map((p) => p.name))}</p><Faces list={mates} /></>;
}

/** Their names if they fit into one line, otherwise how many they are: the faces are right next to it, and the TV has the names. */
const namesOr = (who: RoomPlayer[], room: number, many: string) => { const names = listNames(who.map((p) => p.name)); return names.length > room ? many : names; };

/** Who you are up against, in one line under the title. */
function company(meta: GameMeta, side: number, mates: RoomPlayer[], rivals: RoomPlayer[]): string {
  if (side < 0) return MODE_NAME[meta.mode];
  if (meta.secretRoles) return 'One of you is not like the others.';
  if (meta.mode === 'ffa' || meta.mode === 'coop') return MODE_NAME[meta.mode];
  if (!mates.length) return `You against ${rivals.length > 1 ? rivals.length : rivals[0]?.name ?? 'nobody'}`;
  if (meta.mode === '1vAll') return `All against ${rivals[0]?.name ?? 'one'}`;
  return `With ${namesOr(mates, 26, plural(mates.length, 'other'))}`;
}

/** True for a moment after this turned true, not if it already was. */
function useJust(on: boolean, ms: number): boolean {
  const was = useRef(on), [just, setJust] = useState(false);
  useEffect(() => {
    if (on === was.current) return;
    was.current = on; setJust(on);
    if (!on) return;
    const id = setTimeout(() => setJust(false), ms);
    return () => clearTimeout(id);
  }, [on]);
  return just;
}

/** What you are after. The rest of the rules folds out of the same card. */
function Goal({ meta, role, goal, more, teams }: { meta: GameMeta; role: string | null; goal: string; more: string[]; teams: [string, RoomPlayer[]][] }) {
  const [open, setOpen] = useState(false), any = more.length + teams.length > 0;
  return (
    <section class={`rm-card rm-brief${open ? ' is-open' : ''}`} aria-label={`How to play ${meta.title}`}>
      <div class="rm-brief-text">
        {role && <p class="rm-role display">{role}</p>}
        <p class="rm-goal">{goal}</p>
        {open && <div class="rm-rest">
          {more.map((t) => <p key={t}>{t}</p>)}
          {teams.map(([word, list]) => <div key={word} class="rm-team"><b>{word}</b><Faces list={list} /><span class={list.length > 4 ? 'sr' : ''}>{listNames(list.map((p) => p.name))}</span></div>)}
        </div>}
      </div>
      {any && <button type="button" class="rm-more" aria-expanded={open} onClick={press(() => setOpen(!open), open ? 'ui_close' : 'ui_open')}>{open ? 'Less' : 'More'}<Icon name="up" /></button>}
    </section>
  );
}

function Brief({ game, meta }: { game: NonNullable<ShellState['game']>; meta: GameMeta }) {
  const s = shell.value!, m = me.value!, { side, mates, rivals } = useSides(game), cast = side >= 0;
  const picture = useContext(HasPicture), keys = hasKeys();
  const mission = s.twist?.k === 'mission' ? note.value.mission : null, bets = s.twist?.k === 'allin';
  const solo = game.solo === m.id, role = !meta.secretRoles && meta.roles ? (solo ? meta.roles.solo : meta.roles.crew) : null, controls = role?.controls ?? meta.controls;
  // Tips of a game with roles are mostly about one of them, so whoever has a tip of their own gets that one.
  const lines = [...(role?.howTo ? [role.howTo] : meta.howTo), ...(role?.tip ? [role.tip] : meta.tips ?? [])];
  const [goal = '', ...more] = lines.map((t) => fits(t, { keys, picture }, controls.every((c) => c.icon !== 'choose')));
  const teams = cast && !meta.secretRoles && (meta.mode === 'teams' || meta.mode === '1vAll') ? ([['With', mates], ['Against', rivals]] as [string, RoomPlayer[]][]).filter(([, l]) => l.length) : [];
  const factor = s.finaleRound && s.finaleFactor > 1 ? factorLabel(s.finaleFactor) : s.twist?.k === 'envelope' ? 'Points × ?' : null;

  const missing = unready(s), others = s.players.some((p) => p.id !== m.id && !p.bot && p.connected && p.ready);
  // Everybody else is waiting: this phone tells its owner before the TV tells the room.
  const slow = useMoments([nudges(s).phone]) > 0 && cast && !m.ready && others, called = useRef(slow);
  useEffect(() => { if (slow && !called.current) { called.current = true; vibrate([60, 80, 60]); audio.sfx('ding'); } }, [slow]);

  const react = useReacting(), cheer = useJust(m.ready, 1300), fidget = useMoments([2.2]) < 1;
  const ready = () => { audio.sfx('ready'); vibrate('tick'); ui({ a: 'ready' }); };
  return (
    <div class={`rm-intro${mission || bets ? ' has-more' : ''}`}>
      <Motif kind="quarters" />
      <div class="rm-head">
        <div><h1 class="display">{meta.title}</h1><p>{company(meta, side, mates, rivals)}{factor && <b class="rm-factor">{factor}</b>}</p></div>
        {slow && <Clock endsAt={s.endsAt} />}
      </div>
      {cast
        ? <Goal key={game.run} meta={meta} role={role && `${solo ? 'You are' : 'You’re with'} ${role.name}`} goal={goal} more={more} teams={teams} />
        : <section class="rm-card rm-brief"><p class="rm-goal">This one was cast without you. You are in from the next game.</p></section>}
      {cast && <div class="rm-ctl"><Suspense fallback={null}><Lesson controls={controls} solo={solo} caps={keys} /></Suspense></div>}
      {cast && mission && <Suspense fallback={<div class="rm-mission" />}><MissionCard m={mission} /></Suspense>}
      <div class="rm-wait"><Figure char={m.char} color={m.color} pose={react || cheer ? 'cheer' : 'idle'} mood={react ? 'love' : m.ready ? 'happy' : 'normal'} live={fidget || react || cheer} /></div>
      <div class="rm-ready">
        {slow && <p class="rm-slow" role="status">{missing.length > 1 ? 'Some are ready. You too?' : 'Everybody else is ready.'}</p>}
        {!cast ? <Reactions /> : bets
          ? <><Suspense fallback={null}><Bets sides={meta.mode === 'teams' || meta.mode === '1vAll'} /></Suspense>{m.ready && missing.length > 0 && <p class="rm-still"><Faces list={missing} />still choosing</p>}</>
          : !m.ready ? <Button wide size="l" color="yellow" sound={null} class={slow ? 'is-slow' : ''} onPress={ready}>Ready</Button>
          : <>
            <p class="rm-ready-ok" role="status"><Icon name="check" /><span><b class="display">Ready</b>{missing.length ? `Waiting for ${namesOr(missing, 14, String(missing.length))}` : 'Here we go.'}</span>{missing.length > 0 && <Faces list={missing} />}</p>
            <Reactions row />
          </>}
      </div>
    </div>
  );
}
