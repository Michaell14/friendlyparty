/** Title card: what this channel is, how to play it, who is on which side. */
import { useEffect, useRef } from 'preact/hooks';
import { paintChar } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { INK } from '@/engine/tag';
import { ease } from '@/shared/math';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { ControlHint, GameMeta } from '@/shared/types';
import { Shape, TimeBar } from '@/ui/bits';
import { byId, calm, channelNo, metaOf, MODE_NAMES, nameOf, sideColors, style2d, textOn, useLoop } from '../lib';
import { Fit } from '../parts/Fit';
import { ControlIcon, Icon, ModeIcon } from '../parts/icons';
import './intro.css';

/** The impostor learns it from their phone; the big screen must not give them away. */
const SECRET_ROLES = new Set(['undercover']);

interface Spot { p: RoomPlayer; x: number; h: number; side: number }
interface Slab { x: number; w: number; label: string; side: number }

/** Line-up along the bottom: one row, or two sides with a gap for the "vs". */
function lineup(s: ShellState, meta: GameMeta): { spots: Spot[]; slabs: Slab[]; step: number } {
  const g = s.game!, people = (ids: string[]) => ids.map((id) => byId(s, id)!).filter(Boolean);
  const versus = (meta.mode === 'teams' || meta.mode === '1vAll') && !SECRET_ROLES.has(meta.id) && g.teams.length === 2;
  if (!versus) {
    const step = Math.min(224, 1800 / s.players.length);
    return { spots: s.players.map((p, i) => ({ p, x: 960 + (i - (s.players.length - 1) / 2) * step, h: 214, side: 0 })), slabs: [], step };
  }
  const solo = meta.mode === '1vAll', [a, b] = [people(g.teams[0]!), people(g.teams[1]!)];
  const gap = 150, total = s.players.length + (solo ? 0.5 : 0), step = Math.min(210, (1760 - gap) / total);
  const wa = (a.length + (solo ? 0.5 : 0)) * step, wb = b.length * step, left = 960 - (wa + gap + wb) / 2;
  return {
    spots: [
      ...a.map((p, i) => ({ p, x: solo ? left + wa / 2 : left + (i + 0.5) * step, h: solo ? 238 : 214, side: 0 })),
      ...b.map((p, i) => ({ p, x: left + wa + gap + (i + 0.5) * step, h: solo ? 196 : 214, side: 1 })),
    ],
    step,
    slabs: [
      { x: left, w: wa, label: solo ? meta.roles?.solo.name ?? 'On their own' : 'Team one', side: 0 },
      { x: left + wa + gap, w: wb, label: solo ? meta.roles?.crew.name ?? 'Everyone else' : 'Team two', side: 1 },
    ],
  };
}

const BASE = 262;

export function Intro({ s }: { s: ShellState }) {
  const g = s.game!, meta = metaOf(g.id), ink = textOn(meta.color);
  const { spots, slabs, step } = lineup(s, meta);
  const sides = sideColors(meta);
  const readyAt = useRef(new Map<string, number>());

  useEffect(() => {
    void import('@/ui/GameScreen').then((m) => m.preloadGame(g.id));
    const id = window.setTimeout(() => void audio.say(`title_${g.id}`), 500);
    return () => clearTimeout(id);
  }, [g.id]);
  const ready = s.players.filter((p) => !p.bot && p.ready).length, humans = s.players.filter((p) => !p.bot && p.connected);
  useEffect(() => { if (ready) audio.sfx('ready'); }, [ready]);

  const ref = useLoop((c, t) => {
    for (const [i, o] of spots.entries()) {
      const { p } = o, age = t - 0.35 - i * 0.06;
      if (age < 0 && !calm.value) continue;
      if (p.ready && !readyAt.current.has(p.id)) readyAt.current.set(p.id, t < 0.5 ? -9 : t);
      const r = t - (readyAt.current.get(p.id) ?? 1e9), hop = !calm.value && r >= 0 && r < 0.45 ? Math.sin((r / 0.45) * Math.PI) * 46 : 0;
      const k = calm.value ? 1 : ease.outBack(Math.min(1, age / 0.36));
      c.fillStyle = INK; c.globalAlpha = 0.25; c.beginPath(); c.ellipse(o.x, BASE + 2, o.h * 0.34, 13, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      paintChar(c, p.char, { x: o.x, y: BASE + (1 - k) * 330 - hop, h: o.h, style: style2d(meta), color: p.color, pose: r >= 0 && r < 1 ? 'cheer' : 'idle', mood: r >= 0 ? 'happy' : 'normal', t: calm.value ? 0.4 : t + i * 0.7, face: o.x < 960 ? 1 : -1 });
    }
  }, { w: 1920, h: 290 });

  const waiting = humans.filter((p) => !p.ready).length;
  const roles = meta.mode === '1vAll' && !SECRET_ROLES.has(meta.id) ? meta.roles : undefined;
  return (
    <section class="intro" style={{ color: ink }} aria-label={meta.title}>
      <div class="it-left">
        <p class="it-tags in" style={{ '--wait': '120ms' }}>
          <span class="pill">CH {channelNo(meta.channel)}</span><span class="pill"><ModeIcon mode={meta.mode} />{MODE_NAMES[meta.mode]}</span>
          {s.finaleRound ? <span class="pill it-double">Double points</span> : s.rounds > 1 && <span class="it-round">Show {s.round} of {s.rounds}</span>}
        </p>
        <div class="it-name-block">
          <Fit as="h1" text={meta.title} lines={2} class="display it-title outlined in" />
          <p class="it-tag in" style={{ '--i': 2 }}>{meta.tagline}</p>
        </div>
      </div>

      {roles ? (
        <div class="it-roles">
          {(['solo', 'crew'] as const).map((k, i) => (
            <div key={k} class="it-role card in" style={{ '--i': 3 + i * 2, '--side': sides[i] }}>
              <h2 class="display"><Fit text={roles[k].name} /></h2>
              <p>{roles[k].howTo}</p>
              <Controls list={roles[k].controls} />
            </div>
          ))}
        </div>
      ) : (
        <div class="it-how card in" style={{ '--i': 3 }}>
          <ol>{meta.howTo.slice(0, 3).map((h, i) => <li key={h} class="in-left" style={{ '--i': i * 6, '--wait': '620ms' }}><b class="display">{i + 1}</b><span>{h}</span></li>)}</ol>
          <Controls list={meta.controls} />
        </div>
      )}

      <div class="it-floor">
        {slabs.map((b) => <div key={b.side} class="it-slab in" style={{ left: `calc(var(--u) * ${b.x})`, width: `calc(var(--u) * ${b.w})`, background: sides[b.side], '--i': 2 }}><span class="pill">{b.label}</span></div>)}
        {slabs.length > 0 && <b class="it-vs display in-pop" style={{ left: `calc(var(--u) * ${(slabs[0]!.x + slabs[0]!.w + slabs[1]!.x) / 2})`, '--i': 6 }}>vs</b>}
        <canvas ref={ref} class="it-cast" aria-hidden="true" />
        <ul>{spots.map(({ p, x }, i) => (
          <li key={p.id} class="in" data-plate={p.id} style={{ left: `calc(var(--u) * ${x})`, '--i': i + 5, '--me': p.color, '--w': step }}>
            <span class={`it-name${p.ready ? ' is-ready' : ''}`}><i>{p.ready ? <Icon name="check" /> : <Shape shape={p.shape} />}</i><Fit text={nameOf(p)} /></span>
          </li>
        ))}</ul>
      </div>

      <footer class="it-foot">
        <TimeBar startedAt={s.startedAt} endsAt={s.endsAt} paused={!!s.paused} class="it-bar" />
        <p aria-live="polite">{!humans.length ? 'Starting in a moment' : !waiting ? 'Everyone is ready' : ready ? `Waiting for ${waiting === 1 ? nameOf(humans.find((p) => !p.ready)) : `${waiting} more`}` : 'Press ready on your phone'}</p>
      </footer>
    </section>
  );
}

const Controls = ({ list }: { list: ControlHint[] }) => (list.length ? (
  <ul class="it-ctl" aria-label="Controls">{list.slice(0, 4).map((c, i) => <li key={c.icon + c.label} class="in-pop" style={{ '--i': i * 2, '--wait': '1500ms' }}><ControlIcon icon={c.icon} /><span>{c.label}</span></li>)}</ul>
) : null);
