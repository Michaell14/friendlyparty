/**
 * Pirate Broadcast: the title card of the show people voted for is torn away, and somebody else is on the air. Black paint,
 * loud paper and letters cut out of magazines, because these people have no graphics department. It says who is on whose side
 * and nothing about the game: no title, colour, style or role name of it may show up here.
 */
import { useEffect, useMemo } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { paintHost } from '@/characters/paint';
import type { ShellState } from '@/shared/protocol';
import { calm, listNames, metaOf, nameOf, remoteWord, useClock, useCues, useLoop } from '../lib';
import { line } from '../lines';
import { CoverBack } from '../parts/Cover';
import { Skull } from '../parts/Skull';
import { Floor, lineup } from './Intro';
import './pirate.css';

/** Seconds: the picture tears, letters, notes, the stamp. */
const TEAR = 0.55, LETTERS = 1.15, NOTES = 1.75, STAMP = 2.9;
const PAPER = ['#c6ff1a', '#f6f7ff', '#ff4438', '#f6f7ff', '#12d6df', '#c6ff1a', '#f53d9b', '#f6f7ff', '#ffd60a'];

/** Letters cut out of nine different magazines. */
function Ransom({ text, from }: { text: string; from: number }) {
  return <span class="pi-word" aria-hidden="true">{[...text].map((c, i) => {
    const n = from + i, r = Math.sin(n * 91.7) * 0.5;
    return <i key={i} class={n % 3 === 1 ? 'is-text' : ''} style={{ '--paper': PAPER[(n * 4 + 1) % PAPER.length], '--r': `${(r * 13).toFixed(1)}deg`, '--y': (Math.sin(n * 47.3) * 9).toFixed(1), '--i': i + from * 0.4 }}>{c}</i>;
  })}</span>;
}

/** What was on until now: the card of the show with the most votes, and Cathy in front of it. */
function OldShow({ id, half, clock }: { id: string; half: 'l' | 'r'; clock: () => number }) {
  const meta = metaOf(id);
  const ref = useLoop((g) => {
    const t = clock();
    paintHost(g, { x: 300, y: 690, h: 640, t, talking: t < TEAR, mood: t < TEAR ? 'happy' : 'shock', pose: t < TEAR ? 'present' : 'cheer', face: -1 });
  }, { w: 600, h: 700, fps: 30 });
  return (
    <div class={`pi-old is-${half}`} aria-hidden="true">
      <div class="pi-paper cover" style={{ background: meta.color }}><CoverBack meta={meta} /><b class="display outlined">{meta.title}</b><canvas ref={ref} /></div>
    </div>
  );
}

export function Pirate({ s }: { s: ShellState }) {
  const g = s.game!, meta = metaOf(g.id), clock = useClock(s);
  const cues = useCues(clock, [TEAR, LETTERS, NOTES, STAMP, 3.05], (i) => {
    if (i === 0) { audio.sfx('record_scratch'); audio.sfx('static_burst', { vol: 0.5 }); }
    if (i === 1) void audio.say(line('pirate', s.phaseId).id);
    if (i === 2) audio.sfx('peel');
    if (i === 3) audio.sfx('stamp');
  });
  useEffect(() => { void import('@/ui/GameScreen').then((m) => m.preloadGame(g.id)).catch(() => { /* asked for again when it is time */ }); }, [g.id]);
  // Joining late: the hijack is history, everything is simply there.
  const late = useMemo(() => clock() > LETTERS, []);
  // Who plays alone, or that anybody does, is never told: then there is no line-up at all.
  const who = useMemo(() => (meta.secretRoles ? null : lineup(s, meta)), [s.players, g.teams]);
  const old = s.guide?.picked;
  return (
    <section class={`pirate${late ? ' is-late' : ''}${who ? '' : ' is-bare'}`} aria-label="Pirate broadcast">
      <div class="pi-static" aria-hidden="true" />
      <div class="pi-skull" aria-hidden="true"><Skull talking={cues > 1 && cues < 5} /></div>
      <h1 class="pi-title"><Ransom text="PIRATE" from={0} /><Ransom text="BROADCAST" from={6} /><span class="sr">Pirate broadcast</span></h1>
      <div class="pi-notes">
        <p style={{ '--at': `${NOTES}s`, '--r': '-1.6deg' }}>No title. No rules.</p>
        <p style={{ '--at': `${NOTES + 0.45}s`, '--r': '1.1deg' }}>Look at your {remoteWord()}. Work it out.</p>
      </div>
      <p class="pi-stamp display" style={{ '--at': `${STAMP}s` }}><span>Double</span><span>points</span></p>
      {who && <><div class="pi-floor" aria-hidden="true" /><Floor line={who} sides={['#c6ff1a', '#ff4438']} style="toon" marked={() => false} wait={late ? 0 : 1.4} /></>}
      {who && !who.slabs.length && <p class="pi-side pill">{meta.mode === 'coop' ? 'All on the same side' : 'Everyone for themselves'}</p>}
      {who && who.slabs.length > 0 && <p class="sr">{who.slabs.map((b) => `${b.label}: ${listNames(who.spots.filter((o) => o.side === b.side).map((o) => nameOf(o.p)))}`).join('. ')}</p>}
      {!late && !calm.value && old && cues < 4 && <div class={cues > 0 ? 'pi-tear is-torn' : 'pi-tear'}><OldShow id={old} half="l" clock={clock} /><OldShow id={old} half="r" clock={clock} /></div>}
    </section>
  );
}
