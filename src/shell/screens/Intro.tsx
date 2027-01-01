/** Title card: what this channel is, what you do there, with which keys, and who is on which side. It is all there at once and then it rests: people are reading. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { paintChar } from '@/characters/paint';
import { teach } from '@/controller/teach';
import { fits } from '@/controller/words';
import { audio } from '@/engine/audio';
import { hasKeys } from '@/engine/device';
import { factorLabel } from '@/shared/between';
import { beyond, demoAt, demoTimes, nudges, unready } from '@/shared/intro';
import { ease } from '@/shared/math';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { CharStyle2D, ControlHint, GameMeta } from '@/shared/types';
import { Shape, TimeBar } from '@/ui/bits';
import { Taught } from '@/ui/Taught';
import { byId, calm, forRemote, INK, metaOf, MODE_NAMES, nameOf, reader, remoteWord, sideColors, someNames, style2d, textOn, useClock, useCues, useLoop } from '../lib';
import { Emblem } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { Icon, ModeIcon } from '../parts/icons';
import { toldTwist, TwistNote } from '../parts/Twist';
import './intro.css';

export interface Lineup { spots: Spot[]; slabs: Slab[]; step: number }
interface Spot { p: RoomPlayer; x: number; h: number; side: number }
interface Slab { x: number; w: number; label: string; side: number }

/** Line-up along the bottom: one row, or two sides with a gap for the "vs". */
export function lineup(s: ShellState, meta: GameMeta): Lineup {
  const g = s.game!, people = (ids: string[]) => ids.map((id) => byId(s, id)!).filter(Boolean);
  const versus = (meta.mode === 'teams' || meta.mode === '1vAll') && !meta.secretRoles && g.teams.length === 2;
  if (!versus) {
    const step = Math.min(224, 1800 / s.players.length);
    return { spots: s.players.map((p, i) => ({ p, x: 960 + (i - (s.players.length - 1) / 2) * step, h: 228, side: 0 })), slabs: [], step };
  }
  const solo = meta.mode === '1vAll', [a, b] = [people(g.teams[0]!), people(g.teams[1]!)];
  const gap = 140, total = s.players.length + (solo ? 0.5 : 0), step = Math.min(216, (1800 - gap) / total);
  const wa = (a.length + (solo ? 0.5 : 0)) * step, wb = b.length * step, left = 960 - (wa + gap + wb) / 2;
  return {
    spots: [
      ...a.map((p, i) => ({ p, x: solo ? left + wa / 2 : left + (i + 0.5) * step, h: solo ? 234 : 214, side: 0 })),
      ...b.map((p, i) => ({ p, x: left + wa + gap + (i + 0.5) * step, h: solo ? 198 : 214, side: 1 })),
    ],
    step,
    slabs: [
      { x: left, w: wa, label: solo ? meta.roles?.solo.name ?? 'On their own' : 'Team one', side: 0 },
      { x: left + wa + gap, w: wb, label: solo ? meta.roles?.crew.name ?? 'Everyone else' : 'Team two', side: 1 },
    ],
  };
}

/** Feet of the cast, and the height of their canvas: room for the tallest hat, and for a hop. */
const BASE = 330, TALL = 358;
/** Seconds the cast fidgets after coming on, cheers when ready, and hops when everybody is waiting for them. */
const FIDGET = 2, CHEER = 1.1, HOPS = 1.6;
/** A picture of everybody with open eyes. From there the clock of a character runs backwards, slower and slower towards the end, so they settle and do not freeze. */
const still = (i: number) => 2.9 + (i % 8) * 0.1;
const settling = (left: number) => (left <= 0 ? 0 : left < 0.8 ? (left * left) / 1.6 : left - 0.4);

/** The cast along the bottom, each on their side, with a tick on whoever is ready. They come on, settle down and leave the attention to the rules. */
export function Floor({ line: { spots, slabs, step }, sides, style, marked, wait = 0, clock, called, unnamed }: {
  line: Lineup; sides: [string, string]; style: CharStyle2D; /** who gets the tick */ marked: (p: RoomPlayer) => boolean; /** seconds before they come up */ wait?: number;
  /** Seconds since the screen began; without it they count for themselves. */ clock?: () => number; /** everybody is waiting for these */ called?: RoomPlayer[]; /** the sides have their names elsewhere */ unnamed?: boolean;
}) {
  const own = useRef(performance.now()), now = clock ?? (() => (performance.now() - own.current) / 1000), late = useRef(now() > FIDGET + wait).current;
  /** When somebody got ready, or was called. Whoever already was when this screen opened makes no fuss about it. */
  const ready = useRef(new Map<string, number>()), call = useRef(new Map<string, number>()), first = useRef(true);
  const note = (at: Map<string, number>, ids: string[]) => { for (const id of ids) if (!at.has(id)) at.set(id, first.current ? -9 : now()); };
  const up = spots.filter((o) => marked(o.p)).map((o) => o.p.id), slow = called?.map((p) => p.id) ?? [];
  note(ready.current, up); note(call.current, slow); first.current = false;

  // The canvas sleeps with them: it wakes up for an arrival, a tick or a call.
  const [awake, wake] = useState(true);
  useEffect(() => {
    wake(true);
    let id = 0;
    // Asked again instead of trusted: a paused party has not come any further in the meantime.
    const sleep = (sec: number) => { id = window.setTimeout(() => { const left = FIDGET + wait + 0.4 - now(); if (left > 0) sleep(Math.max(left, 0.1)); else wake(false); }, sec * 1000); };
    sleep(HOPS + 0.3);
    return () => clearTimeout(id);
  }, [up.join(), slow.join(), spots.map((o) => o.p.id + o.p.char).join()]);

  const ref = useLoop((c) => {
    const t = now();
    for (const [i, o] of spots.entries()) {
      const { p } = o, age = late || calm.value ? 9 : t - wait - 0.1 - i * 0.03;
      if (age < 0) continue;
      const r = t - (ready.current.get(p.id) ?? 1e9), w = t - (call.current.get(p.id) ?? 1e9), cheers = r >= 0 && r < CHEER, called = !cheers && w >= 0 && w < HOPS;
      const jump = (x: number, sec: number, high: number) => (calm.value || x < 0 || x >= sec ? 0 : Math.sin((x / sec) * Math.PI) * high);
      const hop = jump(r, 0.45, 26) + (called ? jump(w % 0.55, 0.4, 20) : 0), k = calm.value ? 1 : ease.outBack(Math.min(1, age / 0.34));
      c.fillStyle = INK; c.globalAlpha = 0.25; c.beginPath(); c.ellipse(o.x, BASE + 2, o.h * 0.34, 13, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      const left = cheers ? CHEER - r : late ? 0 : FIDGET + wait - t;
      paintChar(c, p.char, { x: o.x, y: BASE + (1 - k) * 330 - hop, h: o.h, style, color: p.color, pose: cheers ? 'cheer' : 'idle', mood: r >= 0 ? 'happy' : 'normal', t: calm.value ? 0.4 : cheers ? r : still(i) - settling(left), face: o.x < 960 ? 1 : -1 });
    }
  }, { w: 1920, h: TALL, active: awake });
  const ms = `${wait * 1000}ms`;
  return (
    <div class={`it-floor${late ? ' is-late' : ''}`}>
      {slabs.map((b) => <div key={b.side} class="it-slab in" style={{ left: `calc(var(--u) * ${b.x})`, width: `calc(var(--u) * ${b.w})`, background: sides[b.side], '--wait': ms }}>{!unnamed && <span class="pill">{b.label}</span>}</div>)}
      {slabs.length > 0 && <b class="it-vs display in-pop" style={{ left: `calc(var(--u) * ${(slabs[0]!.x + slabs[0]!.w + slabs[1]!.x) / 2})`, '--wait': ms }}>vs</b>}
      <canvas ref={ref} class="it-cast" aria-hidden="true" />
      <ul>{spots.map(({ p, x }) => (
        <li key={p.id} class="in" data-plate={p.id} style={{ left: `calc(var(--u) * ${x})`, '--me': p.color, '--w': step, '--wait': ms }}>
          <span class={`it-name${marked(p) ? ' is-ready' : slow.includes(p.id) ? ' is-called' : ''}`}><i>{marked(p) ? <Icon name="check" /> : <Shape shape={p.shape} />}</i><Fit text={nameOf(p)} min={30} />{marked(p) && <span class="sr">ready</span>}</span>
        </li>
      ))}</ul>
    </div>
  );
}

/** How many ticks have been heard during these instructions. Going to practice and back shows them again, silently. */
let rung = { phase: 0, n: 0 };

/** Who is ready and who is not. In a game of all or nothing the tick says that somebody has made up their mind, and nothing else. */
export function useRoom(s: ShellState, clock: () => number) {
  const decided = s.twist?.k === 'allin' ? s.twist.decided : null, marked = (p: RoomPlayer) => (decided ? decided.includes(p.id) : p.ready);
  const humans = s.players.filter((p) => !p.bot && p.connected && p.entered), missing = decided ? humans.filter((p) => !marked(p)) : unready(s), ready = humans.length - missing.length;
  useEffect(() => { if (ready > (rung.phase === s.phaseId ? rung.n : 0)) audio.sfx('ready'); rung = { phase: s.phaseId, n: ready }; }, [ready]);
  // The slow phones have asked their owners by now; if that did not help, the room may.
  const due = useCues(clock, [nudges(s).tv]) > 0;
  return { decided, marked, humans, missing, ready, due, called: due ? missing : [] };
}

/** What everybody is waiting for, and how long that can still take. */
export function Foot({ s, room: { decided, humans, missing, ready, due } }: { s: ShellState; room: ReturnType<typeof useRoom> }) {
  const self = reader(s), twist = toldTwist(s);
  return (
    <footer class="it-foot">
      <p class="pill" aria-live="polite">{!humans.length ? 'Starting in a moment' : !missing.length ? (decided ? 'Everyone has chosen' : 'Everyone is ready') : due ? `Waiting for ${missing.length > 3 ? `${missing.length} more` : someNames(missing.map(nameOf))}` : ready ? `${ready} of ${humans.length} ${decided ? (ready === 1 ? 'has chosen' : 'have chosen') : ready === 1 ? 'is ready' : 'are ready'}` : self ? (humans.length > 1 ? `Nobody ${decided ? 'has chosen' : 'is ready'} yet` : decided ? 'It’s up to you' : 'Ready when you are') : ask(twist)}</p>
      <TimeBar startedAt={s.startedAt} endsAt={s.endsAt} paused={!!s.paused} class="it-bar" />
    </footer>
  );
}

export function Intro({ s }: { s: ShellState }) {
  const g = s.game!, meta = metaOf(g.id), ink = textOn(meta.color), twist = toldTwist(s), clock = useClock(s);
  const line = lineup(s, meta), sides = sideColors(meta), late = useRef(clock() > 1.5).current;
  const room = useRoom(s, clock), { marked, called } = room;

  useEffect(() => {
    void import('@/ui/GameScreen').then((m) => m.preloadGame(g.id)).catch(() => { /* asked for again when it is time */ });
    if (late) return; // also when people come back from practising
    const id = window.setTimeout(() => void audio.say(`title_${g.id}`), 500);
    return () => clearTimeout(id);
  }, [g.id]);

  const roles = meta.mode === '1vAll' && !meta.secretRoles ? meta.roles : undefined, self = reader(s), caps = !!self && hasKeys();
  const field = self?.color ?? FIELD, lessons = (roles ? [teach(roles.solo.controls, g.keys?.solo, field), teach(roles.crew.controls, g.keys?.crew, field)] : [teach(meta.controls, g.keys?.crew, field)]);
  const count = lessons.reduce((n, l) => n + l.length, 0), demo = demoAt(useCues(clock, calm.value ? [] : demoTimes(count)), count);
  const more = beyond(meta.howTo[1] ?? '', meta.controls);
  /** The rules are written for a phone and a TV. Whoever plays on this very screen reads what is true here. */
  const say = (text: string, controls: ControlHint[]) => forRemote(fits(text, { picture: !!self, keys: caps }, controls.every((c) => c.icon !== 'choose')));
  return (
    <section class={`intro${twist ? ' has-twist' : ''}${late ? ' is-late' : ''}`} style={{ color: ink }} aria-label={meta.title}>
      <header class="it-head">
        {!twist && <Emblem meta={meta} class="it-emb in-pop" />}
        <div class="it-names">
          <p class="it-tags in">
            <span class="pill"><ModeIcon mode={meta.mode} />{MODE_NAMES[meta.mode]}</span>
            {s.finaleRound && s.finaleFactor > 1 ? <b class="pill it-factor">{factorLabel(s.finaleFactor)}</b> : s.rounds > 1 && <span class="pill">Game {s.round} of {s.rounds}</span>}
          </p>
          <Fit as="h1" text={meta.title} class="display it-title outlined in" />
        </div>
        {twist && <TwistNote k={twist} s={s} sides={meta.mode === 'teams' || meta.mode === '1vAll'} />}
      </header>

      {roles ? (
        <div class="it-roles">
          {(['solo', 'crew'] as const).map((k, i) => (
            <div key={k} class="it-role card in" style={{ '--side': sides[i] }}>
              <h2 class="display"><Fit text={roles[k].name} />{self && g.teams[i]?.includes(self.id) ? <span class="pill">You</span> : k === 'solo' && line.spots[0] && <span class="pill">{nameOf(line.spots[0].p)}</span>}</h2>
              <Fit as="p" text={say(roles[k].howTo, roles[k].controls)} lines={2} min={62} class="it-goal" />
              <Taught list={lessons[i]!} caps={caps} say size={64} class="te-row" live={demo - (i ? lessons[0]!.length : 0)} />
            </div>
          ))}
        </div>
      ) : (
        <div class="it-how card in" style={{ '--n': lessons[0]!.reduce((n, l) => n + (l.keys.length > 2 ? 1.7 : l.keys.length > 1 ? 1.3 : 1), 0) }}>
          <div class="it-say">
            <Fit as="p" text={say(meta.howTo[0] ?? '', meta.controls)} lines={2} min={62} class="it-goal" />
            {more && <p class="it-more">{say(more, meta.controls)}</p>}
          </div>
          {count > 0 && <div class="it-keys"><Taught list={lessons[0]!} caps={caps} size={64} live={demo} /></div>}
        </div>
      )}

      <Floor line={line} sides={sides} style={style2d(meta)} marked={marked} clock={clock} called={called} unnamed={!!roles} />

      <Foot s={s} room={room} />
    </section>
  );
}
/** What the keys lie on: light, so the colours are those most phones show. */
const FIELD = '#dfe2f5';
const ask = (twist: string | null | undefined) => (twist === 'mission' ? 'Read your mission, then press Ready' : `${twist === 'allin' ? 'Choose' : 'Press Ready'} on your ${remoteWord()}`);
