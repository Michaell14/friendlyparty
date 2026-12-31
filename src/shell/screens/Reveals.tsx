/** What a surprise adds to the results: the envelope is opened, or the extra points are explained one by one. */
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { bonusTurns, resultCues } from '@/shared/night';
import type { ShellState } from '@/shared/protocol';
import type { SfxName } from '@/shared/sounds';
import type { GameMeta, Pid } from '@/shared/types';
import { byId, nameOf, PHOSPHOR, someNames, useLoop } from '../lib';
import type { Occasion } from '../lines';
import { Emblem } from '../parts/Cover';
import { Fit } from '../parts/Fit';
import { GoldenAntenna } from '../parts/GoldenAntenna';
import { Skull } from '../parts/Skull';
import { Agent, Chips, EnvelopeBack, EnvelopeFlap, EnvelopeFront, Seal } from '../parts/Twist';
import { Confetti } from '../sets/draw';
import './reveals.css';

/* ------------------------------------------------------------------ the strip under the headline */

/** One thing to tell: who, what for, and what it was worth. */
export interface Beat { at: number; art: ComponentChildren; head: string; text: string; worth?: string; bad?: boolean; who: Pid[]; sfx: SfxName; say?: Occasion }

export function beatsOf(s: ShellState, meta: GameMeta): Beat[] {
  const { bonus } = s.results!, { extras, bonus: at } = resultCues(s), k = s.twist?.k, said = new Set<Occasion>();
  const once = (o: Occasion) => (said.has(o) ? undefined : (said.add(o), o));
  if (k === 'pirate') return [{ at: extras, art: <Emblem meta={meta} />, head: `That was: ${meta.title}`, text: meta.tagline, who: [], sfx: 'reveal', say: 'pirateoff' }];
  if (!bonus.length) {
    if (k === 'mission') return [{ at: extras, art: <Agent class="rv-art" />, head: 'Secret missions', text: 'Not one of you managed it.', who: [], sfx: 'sting_bad', say: 'missionfail' }];
    if (k === 'allin') return [{ at: extras, art: <Chips class="rv-art" />, head: 'All in', text: 'Nobody gained or lost a thing this time.', who: [], sfx: 'sting_bad' }];
    return [];
  }
  return bonusTurns(bonus).map((turn): Beat => {
    const lines = turn.map((i) => bonus[i]!), first = lines[0]!, who = lines.map((b) => b.pid);
    const same = lines.every((b) => b.text === first.text), base = { at: at[turn[0]!]!, who, head: someNames(who.map((id) => nameOf(byId(s, id)))) };
    if (first.k === 'mission') return { ...base, art: <Agent class="rv-art" />, text: same ? `Secret mission: “${first.text}”` : 'Secret missions, all of them done.', worth: `+${first.points}`, sfx: 'bonus', say: once('missiondone') };
    if (first.k === 'antenna') return { ...base, art: <GoldenAntenna class="rv-art" />, text: 'caught the golden antenna.', worth: `+${first.points}`, sfx: 'bonus' };
    return first.points > 0
      ? { ...base, art: <Chips class="rv-art" />, text: 'went all in, and it paid off.', worth: 'Double', sfx: 'coin_many', say: once('allinwon') }
      : { ...base, art: <Chips class="rv-art" />, text: 'went all in. It did not pay off.', worth: 'Half', bad: true, sfx: 'powerdown', say: said.size ? undefined : once('allinlost') };
  });
}

export const BeatCard = ({ b }: { b: Beat }) => (
  <div class="rv">
    <span class="rv-pic" aria-hidden="true">{b.art}</span>
    <span class="rv-text"><Fit as="p" class="display" text={b.head} /><p>{b.text}</p></span>
    {b.worth && <b class={`rv-worth display${b.bad ? ' is-bad' : ''}`}>{b.worth}</b>}
  </div>
);

/* ------------------------------------------------------------------ the envelope */

/** It was in there the whole time and did not see the point either. */
const Moth = () => (
  <svg class="eo-moth" viewBox="0 0 120 90" aria-hidden="true" stroke="#17122b" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
    <g class="eo-wing"><path d="M58 44Q30 2 8 14q-6 22 14 34-10 14 2 26 20 4 34-22z" fill="#b9a6d8" /><circle cx="28" cy="30" r="6" fill="#17122b" stroke="none" /></g>
    <g class="eo-wing"><path d="M62 44Q90 2 112 14q6 22-14 34 10 14-2 26-20 4-34-22z" fill="#b9a6d8" /><circle cx="92" cy="30" r="6" fill="#17122b" stroke="none" /></g>
    <path d="M60 32q8 0 8 14t-8 32q-8-18-8-32t8-14z" fill="#6d6890" /><path d="M57 32q-2-12-11-14M63 32q2-12 11-14" fill="none" stroke-width="5" />
  </svg>
);
const REST = ['', 'once. Lovely paper, though.', 'twice.', 'three times.'];

/** Takes the whole stage for a moment. `open` before the factor is known shows a closed envelope and no hint. */
export function EnvelopeOpening({ s, open, leaving }: { s: ShellState; open: boolean; leaving: boolean }) {
  const f = s.results!.multiplier, party = useRef<Confetti | null>(null);
  const ref = useLoop((g, _t, dt) => {
    if (!party.current) { party.current = new Confetti(); if (f > 1) for (const x of f > 2 ? [360, 960, 1560] : [960]) party.current.burst(x, 760, ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', PHOSPHOR], 70, 1.35); }
    party.current.draw(g, dt, 1160);
  }, { w: 1920, h: 1160, active: open && f > 1 });
  return (
    <div class={`eo${open ? ' is-open' : ''}${leaving ? ' is-leaving' : ''}`} role="status">
      <div class="eo-dim" />
      {open && f > 2 && <div class="eo-bars" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
      {open && f > 1 && <canvas ref={ref} class="eo-party" aria-hidden="true" />}
      <div class="eo-env env" aria-hidden="true">
        <EnvelopeBack />
        {open && <EnvelopeFlap open />}
        {open && <div class="eo-card"><b class="display">×{f}</b></div>}
        <EnvelopeFront />
        {!open && <EnvelopeFlap />}
        <Seal />
        {open && f === 1 && <Moth />}
      </div>
      <p class="eo-line display outlined">Your points count… {open && <span class="in-pop">{REST[f] ?? `×${f}`}</span>}</p>
    </div>
  );
}
