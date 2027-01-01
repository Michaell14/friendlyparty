/** The strip on top of every minigame: who is playing, how they are doing, how long is left. */
import { useComputed, useSignal, useSignalEffect, type ReadonlySignal } from '@preact/signals';
import { memo } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { paintBust } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { luminance, textWidth } from '@/engine/draw2d';
import type { GameMeta, HudState, Pid, PlayerInfo } from '@/shared/types';
import { Shape } from '@/ui/bits';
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

const PIPS: Record<string, [shape: string, on: boolean]> = {
  '♥': ['M50 92C-14 44 16-6 50 28C84-6 114 44 50 92z', true], '♡': ['M50 92C-14 44 16-6 50 28C84-6 114 44 50 92z', false],
  '★': ['M50 3l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 38l34-4z', true], '☆': ['M50 3l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 38l34-4z', false],
  '●': ['M50 12a38 38 0 1 0 0 76a38 38 0 1 0 0-76z', true], '○': ['M50 12a38 38 0 1 0 0 76a38 38 0 1 0 0-76z', false],
};
const isPips = (s: string) => s.length > 0 && [...s].every((c) => c in PIPS);
const pipSvg = (s: string) => [...s].map((c) => `<svg viewBox="0 0 100 100" class="${PIPS[c]![1] ? '' : 'off'}"><path d="${PIPS[c]![0]}" fill="#17122b"/></svg>`).join('');

/** More pips than a narrow plate can show at a readable size: how many are lit, and one of them. */
const pipCount = (s: string) => { const on = [...s].filter((c) => PIPS[c]![1]); return `${on.length}${pipSvg(on[0] ?? s[0]!)}`; };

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

const show = (v: number | string) => (typeof v === 'string' ? v : Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Comparable value, higher = better. Strings only count when their order is unambiguous ("1st", "$1,200"); times and distances could go either way. */
function worth(v: number | string | undefined): number | null {
  if (typeof v === 'number') return v;
  if (!v) return null;
  const place = /^(\d+)(st|nd|rd|th)$/.exec(v);
  if (place) return 1000 - Number(place[1]);
  if (/^\$[\d,.]+$/.test(v)) return Number(v.slice(1).replace(/,/g, ''));
  return isPips(v) ? [...v].filter((c) => PIPS[c]![1]).length : null;
}

/** "a b" = ids wearing the crown. A tie of many is not a lead, and neither is a tie at zero. */
function leaders(h: HudState): string {
  if (!h.scores || h.teamScores) return '';
  let best = 0, ids: string[] = [], n = 0;
  for (const pid in h.scores) {
    const v = worth(h.scores[pid]);
    if (v === null) continue;
    n++;
    if (v > best) { best = v; ids = [pid]; } else if (v === best && v > 0) ids.push(pid);
  }
  return n > 1 && ids.length <= Math.min(2, n - 1) ? ids.join(' ') : '';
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

const Plate = memo(function Plate({ p, i, hud, top }: { p: HudPlayer; i: number; hud: Hud; top: ReadonlySignal<string> }) {
  const cut = useSignal('');
  const root = useRef<HTMLDivElement>(null), face = useRef<HTMLCanvasElement>(null), score = useRef<HTMLSpanElement>(null), name = useRef<HTMLSpanElement>(null);
  const mem = useRef({ v: undefined as number | string | undefined, out: false, popped: 0, changed: 0, room: 100 });
  const label = p.name || `Player ${p.slot + 1}`, away = p.connected === false && !p.bot;

  const fitScore = () => {
    const v = mem.current.v;
    if (v === undefined || !score.current) return;
    const s = show(v), pips = isPips(s), few = pips && s.length > 4 && mem.current.room < 125, node = score.current;
    if (!pips) node.textContent = s; else if (node.dataset.pips !== s + few) node.innerHTML = few ? pipCount(s) : pipSvg(s);
    node.dataset.pips = pips ? s + few : '';
    const w = few ? 62 : pips ? s.length * 32 : textWidth(s, 44, 'Bagel Fat One');
    node.parentElement!.style.transform = `scale(${Math.min(1, mem.current.room / w)})`;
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
      mem.current.room = plate - 78 - 12;
      fitScore();
    };
    fit();
    // Late webfonts change every width; draw2d drops its measurements on the same event, before this listener runs.
    document.fonts?.addEventListener('loadingdone', fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { document.fonts?.removeEventListener('loadingdone', fit); ro.disconnect(); };
  }, [label]);

  useLayoutEffect(() => { drawFace(face.current!, p, mem.current.out); }, [p.char, p.color]);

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
    // Long scores already fill their half of the plate: a big pop would land on the portrait.
    const wide = show(v).length > 3;
    const a = worth(before), b = worth(v), down = a !== null && b !== null && b < a;
    node.animate(down ? [{ transform: 'translateX(-14%)' }, { transform: 'translateX(12%)' }, { transform: 'translateX(-7%)' }, { transform: 'none' }] : [{ transform: `scale(${wide ? 1.14 : 1.36}) rotate(${wide ? -2 : -6}deg)` }, { transform: 'scale(.9)', offset: 0.6 }, { transform: 'none' }], { duration: down ? 260 : 340, easing: 'ease-out' });
  });

  useSignalEffect(() => { root.current?.classList.toggle('is-top', top.value.split(' ').includes(p.id)); });

  return (
    <div ref={root} class={`plate no-score ${away ? 'is-away' : ''}`} data-plate={p.id} style={{ '--me': p.color, '--i': i }}>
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
}, (a, b) => a.i === b.i && a.hud === b.hud && a.top === b.top && a.p.id === b.p.id && a.p.name === b.p.name && a.p.char === b.p.char && a.p.color === b.p.color && a.p.shape === b.p.shape && a.p.connected === b.p.connected && a.p.bot === b.p.bot);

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
  const label = useComputed(() => hud.value.label || ''), timed = useComputed(() => typeof hud.value.timer === 'number'), teams = useComputed(() => hud.value.teamScores?.length ?? 0);
  if (!label.value && !timed.value && !teams.value) return <div />;
  return (
    <div class={`hud-mid ${tight ? 'is-tight' : ''}`}>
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
  const top = useComputed(() => leaders(state.value));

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
    <Plate key={p.id} p={p} i={from + i} hud={state} top={top} />,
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
