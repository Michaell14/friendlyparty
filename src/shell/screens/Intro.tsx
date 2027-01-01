/**
 * What is on next, on one screen: the game itself, running, in a window, and everybody can already play it. Beside it stands what to do and
 * with which keys, below it who is ready. Nothing in the window counts, and as soon as everybody is ready it starts for real.
 */
import type { ComponentChildren } from 'preact';
import { Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { teach } from '@/controller/teach';
import { fits } from '@/controller/words';
import { audio } from '@/engine/audio';
import { hasKeys } from '@/engine/device';
import { factorLabel } from '@/shared/between';
import { beyond, demoAt, demoTimes, nudges, unready } from '@/shared/intro';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { ControlHint } from '@/shared/types';
import { Shape, TimeBar } from '@/ui/bits';
import { Bust } from '@/ui/Portrait';
import { Taught } from '@/ui/Taught';
import { byId, calm, forRemote, metaOf, MODE_NAMES, nameOf, reader, remoteWord, sideColors, someNames, textOn, useClock, useCues } from '../lib';
import { line, said } from '../lines';
import { Emblem } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { Icon, ModeIcon } from '../parts/icons';
import { LogoMark } from '../parts/Logo';
import { BUSY, toldTwist, TwistNote } from '../parts/Twist';
import './intro.css';

/** Who is ready and who is not. In a game of all or nothing the tick says that somebody has made up their mind, and nothing else. */
function useRoom(s: ShellState, clock: () => number) {
  const decided = s.twist?.k === 'allin' ? s.twist.decided : null, marked = (p: RoomPlayer) => (decided ? decided.includes(p.id) : p.ready);
  const humans = s.players.filter((p) => !p.bot && p.connected && p.entered), missing = decided ? humans.filter((p) => !marked(p)) : unready(s), ready = humans.length - missing.length;
  const rung = useRef(ready);
  useEffect(() => { if (ready > rung.current) audio.sfx('ready'); rung.current = ready; }, [ready]);
  // The slow phones have asked their owners by now; if that did not help, the room may.
  const due = useCues(clock, [nudges(s).tv]) > 0;
  return { decided, marked, humans, missing, ready, due, called: due ? missing : [] };
}
type Room = ReturnType<typeof useRoom>;

const ask = (s: ShellState) => (s.twist?.k === 'mission' ? 'Check your secret mission' : `${s.twist?.k === 'allin' ? 'Choose' : 'Press Ready'} on your ${remoteWord()}`);
/** What everybody is waiting for. */
function status(s: ShellState, { decided, humans, missing, ready, due }: Room): string {
  if (!humans.length) return 'Starting in a moment';
  if (!missing.length) return decided ? 'Everyone has chosen' : 'Everyone is ready';
  if (due) return `Waiting for ${missing.length > 3 ? `${missing.length} more` : someNames(missing.map(nameOf))}`;
  if (ready) return `${ready} of ${humans.length} ${decided ? (ready === 1 ? 'has chosen' : 'have chosen') : ready === 1 ? 'is ready' : 'are ready'}`;
  return reader(s) && humans.length < 2 ? (decided ? 'It’s up to you' : 'Ready when you are') : ask(s);
}

/** Everybody in one row, or on their two sides, with a tick on whoever is ready. */
function Cast({ s, sides, names, room: { marked, called } }: { s: ShellState; /** colours of the two sides, if there are any */ sides: [string, string] | null; names: [string, string]; room: Room }) {
  const teams = sides ? s.game!.teams.map((t) => t.map((id) => byId(s, id)).filter((p): p is RoomPlayer => !!p)) : [s.players];
  return (
    <div class={`it-cast${s.players.length > 6 ? ' is-many' : ''}`}>
      {teams.map((list, i) => (
        <ul key={i} class={sides ? 'is-side' : ''} style={sides ? { '--side': sides[i], flexGrow: list.length } : undefined} aria-label={sides ? names[i] : undefined}>
          {list.map((p) => (
            <li key={p.id} data-plate={p.id} class={`it-who${marked(p) ? ' is-ready' : called.includes(p) ? ' is-called' : ''}`} style={{ '--me': p.color }}>
              <Bust char={p.char} color={p.color} mood={marked(p) ? 'happy' : 'normal'} class="it-face" />
              <span class="it-name"><i>{marked(p) ? <Icon name="check" /> : <Shape shape={p.shape} />}</i><Fit text={nameOf(p)} min={30} />{marked(p) && <span class="sr">ready</span>}</span>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** Seconds after the beginning at which Cathy explains the window, and how long her words stand in it. Once per party: the first game is where people find out. */
const HELLO = [2.3, 6] as const;

export function Intro({ s, picture }: { s: ShellState; /** the running game */ picture: ComponentChildren }) {
  const g = s.game!, meta = metaOf(g.id), twist = toldTwist(s), clock = useClock(s), late = useRef(clock() > 1.5).current;
  const room = useRoom(s, clock), [first] = useState(() => (s.round <= 1 && !twist ? line('practice', s.phaseId) : null));
  const hello = useCues(clock, first ? [...HELLO] : [], (i) => { if (!i && first) void audio.say(first.id); }, BUSY) === 1;

  useEffect(() => {
    void import('@/ui/GameScreen').then((m) => m.preloadGame(g.id)).catch(() => { /* asked for again when it is time */ });
    if (late) return;
    const id = window.setTimeout(() => void audio.say(`title_${g.id}`), 500);
    return () => clearTimeout(id);
  }, [g.id]);

  const roles = meta.mode === '1vAll' && !meta.secretRoles ? meta.roles : undefined, versus = (meta.mode === 'teams' || !!roles) && !meta.secretRoles && g.teams.length === 2;
  const self = reader(s), caps = !!self && hasKeys(), colors = sideColors(meta);
  /** Who plays this part. */
  const who = (i: number) => (self && g.teams[i]?.includes(self.id) ? 'You' : i ? 'Everyone else' : g.teams[0]?.map((id) => byId(s, id)).filter((p): p is RoomPlayer => !!p).map(nameOf).join(', '));
  const field = self?.color ?? FIELD, lessons = (roles ? [teach(roles.solo.controls, g.keys?.solo, field), teach(roles.crew.controls, g.keys?.crew, field)] : [teach(meta.controls, g.keys?.crew, field)]);
  const count = lessons.reduce((n, l) => n + l.length, 0), demo = demoAt(useCues(clock, calm.value ? [] : demoTimes(count)), count);
  const more = beyond(meta.howTo[1] ?? '', meta.controls);
  /** The rules are written for a phone and a TV. Whoever plays on this very screen reads what is true here. */
  const say = (text: string, controls: ControlHint[]) => forRemote(fits(text, { picture: !!self, keys: caps }, controls.every((c) => c.icon !== 'choose')));
  return (
    <section class={`intro${twist ? ' has-twist' : ''}${late ? ' is-late' : ''}`} style={{ color: textOn(meta.color) }} aria-label={meta.title}>
      <header class="it-head">
        <Emblem meta={meta} class="it-emb in-pop" />
        <Fit as="h1" text={meta.title} class="display it-title outlined in" />
        {twist ? <TwistNote k={twist} s={s} sides={meta.mode === 'teams' || meta.mode === '1vAll'} /> : <p class="it-tags in">
          <span class="pill"><ModeIcon mode={meta.mode} />{MODE_NAMES[meta.mode]}</span>
          {s.finaleRound && s.finaleFactor > 1 ? <b class="pill it-factor">{factorLabel(s.finaleFactor)}</b> : s.rounds > 1 && <span class="pill">Game {s.round} of {s.rounds}</span>}
        </p>}
      </header>

      <div class="it-pic">
        <Emblem meta={meta} class="it-pic-wait" />
        <Suspense fallback={null}>{picture}</Suspense>
      </div>
      <p class="it-tag"><b class="display">Practice</b>{hello && first ? <span key="says" class="it-hello in-pop"><LogoMark class="it-mark" />{said(first)}</span> : <span key="is">Nothing counts yet</span>}</p>

      <aside class={`it-side${roles ? ' has-roles' : ''}`}>
        {roles ? (['solo', 'crew'] as const).map((k, i) => (
          <div key={k} class="it-role card in" style={{ '--side': colors[i] }}>
            <h2 class="display"><Fit text={roles[k].name} />{who(i) && <span class="pill">{who(i)}</span>}</h2>
            <Fit as="p" text={say(roles[k].howTo, roles[k].controls)} lines={3} min={34} class="it-goal" />
            <Taught list={lessons[i]!} caps={caps} say size={56} class="te-row" live={demo - (i ? lessons[0]!.length : 0)} />
          </div>
        )) : (
          <div class="it-how card in">
            <Fit as="p" text={say(meta.howTo[0] ?? '', meta.controls)} lines={4} min={44} class="it-goal" />
            {more && <p class="it-more">{say(more, meta.controls)}</p>}
            {count > 0 && <div class={`it-keys${count > 2 ? ` is-${Math.min(4, count)}` : ''}`}><Taught list={lessons[0]!} caps={caps} size={56} live={demo} /></div>}
          </div>
        )}
        <p class={`it-ask pill${room.missing.length ? '' : ' is-go'}`} aria-live="polite"><Fit text={status(s, room)} /></p>
      </aside>

      <Cast s={s} sides={versus ? colors : null} names={roles ? [roles.solo.name, roles.crew.name] : ['Team one', 'Team two']} room={room} />
      <TimeBar startedAt={s.startedAt} endsAt={s.endsAt} paused={!!s.paused} class="it-bar" />
    </section>
  );
}
/** What the keys lie on: light, so the colours are those most phones show. */
const FIELD = '#dfe2f5';
