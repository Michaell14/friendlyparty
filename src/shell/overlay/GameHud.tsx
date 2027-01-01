/** The strip on top of every minigame: who is playing, how they are doing, how long is left. */
import { useComputed, useSignal, useSignalEffect, type ReadonlySignal } from '@preact/signals';
import { memo } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { paintBust } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { luminance, textWidth } from '@/engine/draw2d';
import type { GameMeta, HudState, Pid, PlayerInfo } from '@/shared/types';
import { Shape } from '@/ui/bits';
import { isPips, leaders, PIPS, show, worth } from './scores';
import { calmNow, isSignal } from './util';

/** A lobby player or an in-game player; `connected: false` marks a seat the computer is keeping warm. */
export type HudPlayer = Pick<PlayerInfo, 'id' | 'name' | 'char' | 'color' | 'shape' | 'slot'> & { connected?: boolean; bot?: boolean };

export interface GameHudProps {
  /** Pass a signal when it changes often: then nothing re-renders, only the changed characters are written. */
  hud: ReadonlySignal<HudState | null | undefined> | HudState | null | undefined;
  players: readonly HudPlayer[];
  teams?: Pid[][];
  solo?: Pid | null;
  meta: Pick<GameMeta, 'mode' | 'color' | 'color2'>;
  /** Default: the channel's two colours. */
  teamColors?: readonly string[];
  /** Ticks in the last five seconds. */
  sounds?: boolean;
}

type Hud = ReadonlySignal<HudState>;
const NONE: HudState = {};

/* ------------------------------------------------------------ scores */

const pipSvg = (s: string) => [...s].map((c) => `<svg viewBox="0 0 100 100" class="${PIPS[c]![1] ? '' : 'off'}"><path d="${PIPS[c]![0]}" fill="#17122b"/></svg>`).join('');

/** More pips than a narrow plate can show at a readable size: how many are lit, and one of them. */
const pipCount = (s: string) => { const on = [...s].filter((c) => PIPS[c]![1]); return `${on.length}${pipSvg(on[0] ?? s[0]!)}`; };

/** Scores are 44u high. One that is too long gets narrower first and only then smaller: height is what reads from the sofa. */
const SCORE = 44, NARROW = 0.78;
/** With seven or eight players, and at the sides, a plate is under this wide: then the portrait steps back a little and the score gets the room. */
const SLIM = 216;

/** The name band of a plate: letters are 30u high, never smaller. A long name is set a little tighter first, then cut. */
const NAME = 30, TIGHT = 0.8;
function fitName(name: string, room: number): [text: string, squeeze: number] {
  const w = (s: string) => textWidth(s, NAME, 'Gabarito', 700);
  if (w(name) * TIGHT <= room) return [name, Math.min(1, room / w(name))];
  let n = name.length - 1;
  while (n > 1 && w(`${name.slice(0, n)}…`) * TIGHT > room) n--;
  const text = `${name.slice(0, n).trimEnd()}…`;
  return [text, Math.min(1, room / w(text))];
}

/** A label stands on one line where there is room, else on two of about the same length. Never on three: the box has no space for them. */
function labelLines(text: string, tight: boolean): string[] {
  const w = (s: string) => textWidth(s, 30, 'Gabarito', 800);
  if (w(text) <= (tight ? 112 : 190)) return [text];
  let best = [text], len = Infinity;
  for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
    const two = [text.slice(0, i), text.slice(i + 1)], l = Math.max(w(two[0]!), w(two[1]!));
    if (l < len) { len = l; best = two; }
  }
  return best;
}

/* ------------------------------------------------------------ plate */

function drawFace(c: HTMLCanvasElement, p: HudPlayer, out: boolean) {
  const g = c.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height);
  g.save();
  paintBust(g, p.char, { x: c.width / 2, y: c.height / 2, size: c.width * 0.98, style: 'toon', color: p.color, mood: out ? 'dead' : 'happy', t: 0.4 + p.slot });
  g.restore();
  // Greyed once here instead of with a CSS filter, which would cost something every frame.
  if (out) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(91,86,112,.62)'; g.fillRect(0, 0, c.width, c.height); }
}

const Plate = memo(function Plate({ p, i, hud, top, seam = false }: { p: HudPlayer; i: number; hud: Hud; top: ReadonlySignal<string>; /** the "vs" badge covers its right edge */ seam?: boolean }) {
  const cut = useSignal('');
  const root = useRef<HTMLDivElement>(null), face = useRef<HTMLCanvasElement>(null), score = useRef<HTMLSpanElement>(null), name = useRef<HTMLSpanElement>(null);
  const mem = useRef({ v: undefined as number | string | undefined, out: false, popped: 0, changed: 0, room: 100, pop: 1.36 });
  const label = p.name || `Player ${p.slot + 1}`, away = p.connected === false && !p.bot;

  const fitScore = () => {
    const v = mem.current.v;
    if (v === undefined || !score.current) return;
    const s = show(v), pips = isPips(s), few = pips && s.length > 4 && mem.current.room < 125, node = score.current;
    if (!pips) node.textContent = s; else if (node.dataset.pips !== s + few) node.innerHTML = few ? pipCount(s) : pipSvg(s);
    node.dataset.pips = pips ? s + few : '';
    const w = few ? 62 : pips ? s.length * 32 : textWidth(s, SCORE, 'Bagel Fat One'), k = Math.min(1, mem.current.room / w);
    node.parentElement!.style.transform = `scale(${k.toFixed(3)}, ${(pips ? k : Math.min(1, k / NARROW)).toFixed(3)})`;
    // A score that fills its half of the plate has no room to jump: it would land on the portrait.
    mem.current.pop = Math.min(1.36, Math.max(1.06, (mem.current.room + 14) / (w * k)));
  };

  // Names and scores are fitted by arithmetic: one read of the plate's size per layout change, none while playing.
  // A plate is 78 units high. In a small window its unit is larger than the picture's, see laptop.css.
  useLayoutEffect(() => {
    const el = root.current!;
    const fit = () => {
      const unit = parseFloat(getComputedStyle(el).height) / 78;
      if (!unit || !el.clientWidth) return;
      const plate = el.clientWidth / unit, [text, k] = fitName(label, plate - 18 - 27 - 2);
      cut.value = text;
      name.current!.style.setProperty('--k', k.toFixed(3));
      name.current!.style.setProperty('--w', (textWidth(text, NAME, 'Gabarito', 700) * k + 1).toFixed(1));
      const slim = plate < SLIM;
      el.classList.toggle('is-slim', slim);
      mem.current.room = plate - (slim ? 69 : 81) - (seam ? 28 : 11);
      fitScore();
    };
    fit();
    // Late webfonts change every width; draw2d drops its measurements on the same event, before this listener runs.
    document.fonts?.addEventListener('loadingdone', fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { document.fonts?.removeEventListener('loadingdone', fit); ro.disconnect(); };
  }, [label, seam]);

  useLayoutEffect(() => { drawFace(face.current!, p, mem.current.out); }, [p.char, p.color]);
  // Not in the class attribute: writing that again, when a phone drops out, would wipe what the effects below have set.
  useLayoutEffect(() => { root.current!.classList.toggle('is-away', away); root.current!.classList.toggle('has-seam', seam); }, [away, seam]);

  useSignalEffect(() => {
    const h = hud.value, m = mem.current, v = h.scores?.[p.id], out = !!h.out?.includes(p.id), el = root.current;
    if (!el) return;
    if (out !== m.out) {
      m.out = out;
      el.classList.toggle('is-out', out);
      drawFace(face.current!, p, out);
      if (!calmNow()) el.animate(out ? [{ transform: 'none' }, { transform: 'translateX(-6%) rotate(-3deg)' }, { transform: 'translateX(5%) rotate(2deg)' }, { transform: 'none' }] : [{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
    }
    if (v === m.v) return;
    const before = m.v, node = score.current!;
    m.v = v;
    el.classList.toggle('no-score', v === undefined);
    if (v === undefined) { node.textContent = ''; node.dataset.pips = ''; } else fitScore();
    const now = performance.now(), rapid = now - m.changed < 200;
    m.changed = now;
    // Scores that tick many times a second (distance, area) would twitch non-stop, so only real events pop.
    if (before === undefined || v === undefined || rapid || now - m.popped < 260 || calmNow()) return;
    m.popped = now;
    const { pop } = m, tilt = pop > 1.2 ? -6 : -1.5;
    const a = worth(before), b = worth(v), down = a !== null && b !== null && b < a;
    node.animate(down ? [{ transform: 'translateX(-.12em)' }, { transform: 'translateX(.1em)' }, { transform: 'translateX(-.06em)' }, { transform: 'none' }] : [{ transform: `scale(${pop.toFixed(2)}) rotate(${tilt}deg)` }, { transform: 'scale(.9)', offset: 0.6 }, { transform: 'none' }], { duration: down ? 260 : 340, easing: 'ease-out' });
  });

  useSignalEffect(() => { root.current?.classList.toggle('is-top', top.value.split(' ').includes(p.id)); });

  return (
    <div ref={root} class="plate no-score" data-plate={p.id} style={{ '--me': p.color, '--i': i }}>
      <div class="plate-box">
        <div class="plate-body" />
        <canvas ref={face} class="plate-face" width={156} height={156} />
        {away && <svg class="plate-plug" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500a12 12 0 0 1 16 0M7.500 13.500a7 7 0 0 1 9 0M12 18h.01M4 4l16 16" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" /></svg>}
        <svg class="plate-x" viewBox="0 0 60 52" aria-hidden="true"><path d="M12 9l36 34M48 9L12 43" fill="none" stroke="var(--ink)" stroke-width="17" stroke-linecap="round" /><path d="M12 9l36 34M48 9L12 43" fill="none" stroke="var(--red)" stroke-width="8.500" stroke-linecap="round" /></svg>
        <div class="plate-score"><span><span ref={score} /></span></div>
        <div class="plate-name"><Shape shape={p.shape} color={p.color} /><span ref={name} style={{ '--k': 1, '--w': 100 }}><b aria-hidden="true">{cut}</b></span><span class="sr">{label}</span></div>
        <svg class="plate-crown" viewBox="0 0 46 40" aria-hidden="true"><path d="M6 34L3 11l11 8L23 4l9 15 11-8-3 23z" fill="var(--yellow)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round" /></svg>
      </div>
    </div>
  );
}, (a, b) => a.i === b.i && a.seam === b.seam && a.hud === b.hud && a.top === b.top && a.p.id === b.p.id && a.p.name === b.p.name && a.p.char === b.p.char && a.p.color === b.p.color && a.p.shape === b.p.shape && a.p.connected === b.p.connected && a.p.bot === b.p.bot);

/* ------------------------------------------------------------ scoreboard */

const clockText = (s: number) => (s < 100 ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

function Timer({ hud, sounds }: { hud: Hud; sounds: boolean }) {
  const box = useRef<HTMLDivElement>(null), digits = useRef<HTMLDivElement>(null), gone = useRef<HTMLDivElement>(null);
  const mem = useRef({ sec: -1, last: -1, total: 1 });
  useSignalEffect(() => {
    const t = hud.value.timer, m = mem.current;
    if (typeof t !== 'number' || !digits.current) return;
    // A clock that jumps up belongs to a new round and defines its length.
    if (t > m.last + 0.5) m.total = Math.max(t, 1);
    m.last = t;
    gone.current!.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - t / m.total)).toFixed(3)})`;
    const sec = Math.max(0, Math.ceil(t - 0.02));
    if (sec === m.sec) return;
    const running = m.sec >= 0 && sec < m.sec;
    m.sec = sec;
    digits.current.textContent = clockText(sec);
    digits.current.classList.toggle('long', sec >= 100);
    const low = sec <= 5;
    box.current!.classList.toggle('is-low', low);
    if (!low || !running) return;
    if (sounds && sec > 0) audio.sfx('time_low', { rate: 1 + (5 - sec) * 0.04 });
    if (!calmNow()) digits.current.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(.94)', offset: 0.55 }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
  });
  return (
    <div ref={box} class="hud-timer" role="timer">
      <div ref={digits} class="digits" />
      <div class="bars"><i /><i /><i /><i /><i /><i /></div>
      <div ref={gone} class="gone" />
    </div>
  );
}

/**
 * How big the two team scores are written and how wide their boxes stand: the same for both, and the same for every number with as many
 * digits. So the clock stays in the middle and no plate moves when somebody scores.
 */
function teamBox(scores: readonly (number | string)[], tight: boolean): { size: number; width: number } {
  const text = scores.map((v) => show(v).replace(/\d/g, '4')), size = tight && text.some((s) => s.length > 2) ? 46 : 56;
  return { size, width: Math.ceil(Math.max(88, ...text.map((s) => textWidth(s, size, 'Bagel Fat One') + 30))) };
}

function TeamScore({ hud, i, color }: { hud: Hud; i: number; color: string }) {
  const ref = useRef<HTMLSpanElement>(null), last = useRef<number | string | undefined>(undefined), changed = useRef(0);
  useSignalEffect(() => {
    const v = hud.value.teamScores?.[i];
    if (v === undefined || v === last.current || !ref.current) return;
    // A goal deserves a jump. A percentage that ticks all the time would never sit still, so it only counts.
    const now = performance.now(), news = last.current !== undefined && now - changed.current > 1500 && !(typeof v === 'string' && v.endsWith('%'));
    last.current = v; changed.current = now;
    ref.current.textContent = show(v);
    // Three digits fill their box: they only nod.
    if (news && !calmNow()) ref.current.animate([{ transform: show(v).length > 2 ? 'scale(1.1) rotate(-2deg)' : 'scale(1.32) rotate(-6deg)' }, { transform: 'scale(.9)', offset: 0.55 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  });
  return <div class="hud-team" style={{ '--team': color, '--on-team': luminance(color) > 0.2 ? 'var(--ink)' : 'var(--phosphor)' }}><span ref={ref} style={{ display: 'block' }} /></div>;
}

function Middle({ hud, colors, sounds, tight }: { hud: Hud; colors: readonly string[]; sounds: boolean; /** many plates: the label wraps to give them room */ tight: boolean }) {
  const box = useComputed(() => { const t = hud.value.teamScores; if (!t?.length) return ''; const { size, width } = teamBox(t, tight); return `--ts:${size};--tw:${width}`; });
  const label = useComputed(() => hud.value.label || ''), timed = useComputed(() => typeof hud.value.timer === 'number'), teams = useComputed(() => hud.value.teamScores?.length ?? 0);
  // Many plates share the width with this box. When the clock leaves, between rounds or at the end, the box stays as wide as it was, or all of them would jump.
  const ran = useRef(false);
  if (timed.value) ran.current = true;
  if (!label.value && !teams.value && !ran.current) return <div />;
  return (
    <div class={`hud-mid ${tight ? 'is-tight' : ''} ${tight && ran.current && !timed.value ? 'is-stopped' : ''}`} style={box.value}>
      {teams.value > 0 && <TeamScore hud={hud} i={0} color={colors[0]!} />}
      {label.value && <div class="hud-label">{isPips(label.value) ? <span class="pips" dangerouslySetInnerHTML={{ __html: pipSvg(label.value) }} /> : labelLines(label.value, tight).map((l) => <span key={l}>{l}</span>)}</div>}
      {timed.value && <Timer hud={hud} sounds={sounds} />}
      {teams.value > 1 && <TeamScore hud={hud} i={1} color={colors[1]!} />}
    </div>
  );
}

/* ------------------------------------------------------------ hud */

export function GameHud({ hud, players, teams, solo, meta, teamColors, sounds = true }: GameHudProps) {
  // Plain objects are accepted too (previews, tests); they are fed through a local signal.
  const local = useSignal<HudState>(NONE);
  const plain = isSignal<HudState | null | undefined>(hud) ? null : hud ?? NONE;
  useEffect(() => { if (plain) local.value = plain; }, [plain]);
  const source = isSignal<HudState | null | undefined>(hud) ? hud : local;
  const state = useComputed(() => source.value ?? NONE);
  const place = useComputed(() => (state.value.hidePlates ? 'none' : state.value.plates ?? 'top'));
  const top = useComputed(() => leaders(state.value, meta.mode, solo));

  const colors = teamColors ?? [meta.color, meta.color2];
  const split = meta.mode === 'teams' && teams && teams.length === 2 ? teams : null;
  const byId = new Map(players.map((p) => [p.id, p]));
  const group = (ids: readonly Pid[]) => ids.map((id) => byId.get(id)).filter((p) => p !== undefined);
  let left: HudPlayer[], right: HudPlayer[];
  if (split) { left = group(split[0]!); right = group(split[1]!); } else {
    const order = solo ? [...players].sort((a, b) => Number(b.id === solo) - Number(a.id === solo) || a.slot - b.slot) : [...players];
    const half = Math.ceil(order.length / 2);
    left = order.slice(0, half); right = order.slice(half);
  }
  const plates = (list: HudPlayer[], from: number) => list.map((p, i) => [
    solo && !split && p.id !== solo && from + i === 1 && <span class="plate-vs" key="vs">vs</span>,
    <Plate key={p.id} p={p} i={from + i} hud={state} top={top} seam={!!solo && !split && p.id === solo && list.length > 1} />,
  ]);
  const middle = <Middle hud={state} colors={colors} sounds={sounds} tight={players.length > 6 && place.value === 'top'} />;
  const rail = (i: number) => split && <div class="hud-rail" style={{ '--team': colors[i] }} />;

  return (
    <div class="ov hud" key={place.value}>
      {place.value === 'top' ? (
        <div class="hud-row">
          <div class="hud-side">{rail(0)}{plates(left, 0)}</div>
          {middle}
          <div class="hud-side is-right">{rail(1)}{plates(right, left.length)}</div>
        </div>
      ) : <div class="hud-alone">{middle}</div>}
      {place.value === 'bottom' && <div class="hud-bottom">{plates([...left, ...right], 0)}</div>}
      {place.value === 'sides' && <><div class="hud-col">{plates(left, 0)}</div><div class="hud-col is-right">{plates(right, left.length)}</div></>}
    </div>
  );
}
