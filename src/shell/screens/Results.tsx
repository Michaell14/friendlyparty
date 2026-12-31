/** Who won this channel: everybody on a pedestal as high as their place, then the points fly out, then what a surprise did to them, then tonight's titles. */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { ease } from '@/shared/math';
import { resultCues } from '@/shared/night';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { byId, calm, channelNo, during, INK, listNames, metaOf, mix, nameOf, PHOSPHOR, sideColors, useClock, useCues, useLoop } from '../lib';
import { line, type Occasion } from '../lines';
import { Fit } from '../parts/Fit';
import { LogoMark } from '../parts/Logo';
import { Confetti, DISPLAY, glyph, label, slab, TEXT } from '../sets/draw';
import { BeatCard, beatsOf, EnvelopeOpening } from './Reveals';
import './results.css';

type G = CanvasRenderingContext2D;
const FLOOR = 1160;
/** Seconds: pedestals rise. Everything after that is in shared/night.ts, so phones can follow. */
const RISE = 0.25;
const STEPS = [400, 322, 276, 244, 222, 206, 194, 186];
/** The lowest pedestal that still has room for a name and a title. */
const LOW = 184;

interface Column { p: RoomPlayer; x: number; w: number; h: number; tall: number; place: number; won: boolean; order: number; score: string; points: number; tint: string }

/** One player's own score in a game of sides: as big as it goes on one line, or "36 in sync, 2 bonks" one part per line. */
function personal(g: G, score: string, x: number, y: number, max: number) {
  g.font = `62px ${DISPLAY}`;
  if ((62 * max) / g.measureText(score).width >= 34) { label(g, score, x, y, { size: 62, max }); return; }
  const parts = score.split(', ');
  parts.forEach((part, i) => label(g, part, x, y + (i - (parts.length - 1) / 2) * 38, { size: 34, max, min: 28, font: 'text', weight: 700 }));
}
/** Tonight's title: one or two lines on a dark sash across the pedestal. */
function sash(g: G, text: string, x: number, y: number, w: number, k: number) {
  const words = text.split(' '), max = w - 36, font = (px: number) => { g.font = `800 ${px}px ${TEXT}`; };
  let lines = [text], size = 34;
  font(size);
  if (g.measureText(text).width > max && words.length > 1) {
    const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
    const wide = (l: string[]) => Math.max(...l.map((v) => g.measureText(v).width));
    lines = cuts.sort((a, b) => wide(a) - wide(b))[0]!; size = 32; font(size);
  }
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > max) size *= max / widest;
  g.save(); g.translate(x, y); g.scale(k, 1);
  g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2 + 9, -41, w - 18, 80, 14); g.fill();
  lines.forEach((l, i) => label(g, l, 0, (i - (lines.length - 1) / 2) * 33 + 1, { size, font: 'text', color: PHOSPHOR }));
  g.restore();
}
/** A dark bubble with points in it. */
function bubble(g: G, text: string, x: number, y: number, w: number, k: number, fill: string = INK, ink = '#ffd60a') {
  g.save(); g.translate(x, y); g.rotate(-0.09); g.scale(k, k);
  slab(g, -w / 2, -32, w, 64, 32, fill, fill === INK ? 0 : 6);
  label(g, text, 0, 1, { size: 46, color: ink, max: w - 24 });
  g.restore();
}

type Outcome = { title: string; say: Occasion; side: 'left' | 'middle' };

/** Turns the raw result into a headline and the right remark. */
function outcome(s: ShellState, meta: GameMeta): Outcome {
  const r = s.results!, names = (ids: string[]) => listNames(ids.map((id) => nameOf(byId(s, id))));
  const { winners, place } = r.points, all = Object.keys(place), scores = Object.values(r.result.scores).sort((a, b) => b - a);
  if (meta.mode === 'coop') return { title: r.result.success ? 'You did it' : 'So close', say: r.result.success ? 'coopwin' : 'cooplose', side: 'left' };
  if (!winners.length) return { title: 'It’s a draw', say: 'tie', side: 'middle' };
  if (meta.mode === 'teams') return { title: winners.length > 2 ? `Team ${nameOf(byId(s, winners[0]!))} wins` : `${names(winners)} ${winners.length > 1 ? 'win' : 'wins'}`, say: 'teamwin', side: 'middle' };
  if (meta.mode === '1vAll') return winners[0] === r.solo && winners.length === 1 ? { title: `${names(winners)} beats them all`, say: 'solowin', side: 'middle' } : { title: `The crew beats ${names([r.solo!])}`, say: 'crewwin', side: 'middle' };
  if (winners.length > 1) return { title: winners.length < 4 ? `${names(winners)} share it` : 'A photo finish', say: 'tie', side: 'middle' };
  const [first = 0, second = 0] = scores, spread = Math.max(1e-6, Math.abs(first) + Math.abs(second)) / 2;
  const gap = Math.abs(first - second) / spread;
  return { title: `${names(winners)} wins`, say: all.length && scores.every((v) => v <= 0) ? 'allbad' : gap < 0.06 ? 'close' : gap > 0.8 ? 'blowout' : 'win', side: 'left' };
}

function columns(s: ShellState, meta: GameMeta): Column[] {
  const r = s.results!, { place, points, winners } = r.points;
  const show = (id: string) => {
    const v = r.result.scores[id] ?? 0;
    return r.result.display?.[id] ?? `${Number.isInteger(v) ? v : v.toFixed(1)}${r.result.unit ? ` ${r.result.unit}` : ''}`;
  };
  const make = (id: string, x: number, w: number, h: number, tall: number, order: number, tint: string): Column => ({ p: byId(s, id)!, x, w, h, tall, place: place[id]!, won: winners.includes(id), order, score: show(id), points: points[id] ?? 0, tint });
  const ids = Object.keys(place).filter((id) => byId(s, id));
  const n = ids.length;

  if ((meta.mode === 'teams' || meta.mode === '1vAll') && r.teams.length === 2) {
    const sides = r.teams.map((t) => t.filter((id) => ids.includes(id))), gap = 90, w = Math.min(250, (1800 - gap) / n), left = 960 - (n * w + gap) / 2, tints = sideColors(meta);
    let i = 0;
    return sides.flatMap((team, k) => team.map((id) => {
      const h = winners.length ? (winners.includes(id) ? 356 : 206) : 320;
      return make(id, left + (i++ + 0.5) * w + k * gap, w, h, winners.includes(id) ? 262 : 218, winners.includes(id) ? 0 : 1, tints[k]!);
    }));
  }
  ids.sort((a, b) => place[a]! - place[b]! || points[b]! - points[a]!);
  const w = Math.min(420, 1780 / n), left = 960 - (n * w) / 2;
  // Several people at the top: a little lower, so the headline fits above all of them.
  const shared = winners.length !== 1 && meta.mode !== 'coop';
  return ids.map((id, i) => make(id, left + (i + 0.5) * w, w, Math.max(LOW, STEPS[place[id]! - 1]! * (shared ? 0.82 : 1)), i === 0 && !shared ? (n > 6 ? 258 : 300) : n > 6 ? 208 : 236, n - i, byId(s, id)!.color));
}

export function Results({ s }: { s: ShellState }) {
  const r = s.results!, meta = metaOf(r.gameId), pirate = s.twist?.k === 'pirate';
  const cols = useMemo(() => columns(s, meta), [s.phaseId]);
  const what = useMemo(() => outcome(s, meta), [s.phaseId]);
  const cues = useMemo(() => resultCues(s), [s.phaseId]), beats = useMemo(() => beatsOf(s, meta), [s.phaseId]);
  const { named, paid, envelope } = cues, titled = Object.keys(r.titles).length > 0;
  const remark = line(what.say, s.phaseId);
  const confetti = useRef(new Confetti()), fired = useRef(false), clock = useClock(s);
  const colors = cols.filter((c) => c.won).map((c) => c.p.color);
  // A screen that comes in later does not wait for a headline everybody else has read.
  const began = useMemo(clock, [s.phaseId]), until = Math.max(0, named - began);

  // The show, moment by moment.
  const plan = useMemo(() => {
    const list: { at: number; do: () => void }[] = [
      { at: RISE, do: () => audio.sfx('whoosh') },
      { at: named, do: () => {
        audio.sfx(meta.mode === 'coop' ? (r.result.success ? 'fanfare_small' : 'fanfare_lose') : colors.length ? 'fanfare_small' : 'sting_bad');
        void audio.say(remark.id);
      } },
      ...cols.map((_, i) => ({ at: paid + i * 0.07, do: () => audio.sfx('coin', { vol: 0.6, rate: 0.9 + i * 0.05 }) })),
      ...beats.map((b) => ({ at: b.at, do: () => {
        audio.sfx(b.sfx);
        if (b.say) void audio.say(line(b.say, s.phaseId).id).then(() => { if (pirate) void audio.say(`title_${meta.id}`); });
      } })),
    ];
    if (envelope) list.push(
      { at: envelope.up, do: () => audio.sfx('sting_suspense') },
      { at: envelope.open, do: () => { audio.sfx('peel'); audio.sfx((['sting_bad', 'sting_reveal', 'cheer_big'] as const)[r.multiplier - 1] ?? 'sting_reveal', { vol: 0.9 }); void audio.say(line((['timesone', 'timestwo', 'timesthree'] as const)[r.multiplier - 1] ?? 'timestwo', s.phaseId).id); } });
    if (titled) list.push({ at: cues.titles, do: () => audio.sfx('page') });
    return list.sort((a, b) => a.at - b.at);
  }, [s.phaseId]);
  useCues(clock, plan.map((p) => p.at), (i) => plan[i]!.do());
  const beat = beats[useCues(clock, beats.map((b) => b.at)) - 1];
  const said = useCues(clock, [named]) > 0, env = useCues(clock, envelope ? [envelope.up, envelope.open, paid - 0.05, paid + 0.35] : []);
  const factorKnown = !envelope || env > 2, titleKnown = !pirate || !!beat;

  const ref = useLoop((g, _time, dt) => {
    const t = clock();
    // Paper falls behind the cast: names and points stay readable.
    confetti.current.draw(g, dt, FLOOR);
    const at = (c: Column) => [c.x + c.w * 0.27, 1080 - c.h - 6] as const;
    for (const c of cols) {
      const k = calm.value ? 1 : ease.outBack(Math.min(1, Math.max(0, (t - RISE - (c.order / cols.length) * 0.35) / 0.5))), h = c.h * k, top = 1080 - h, w = c.w - 10, x = c.x - w / 2;
      if (k <= 0) continue;
      const known = t > named, win = known && c.won, turn = beat?.who.includes(c.p.id) ? beat : undefined;
      g.fillStyle = INK; g.beginPath(); g.roundRect(x - 6, top + 4, w + 12, FLOOR, 26); g.fill();
      slab(g, x, top, w, FLOOR, [24, 24, 0, 0], win ? '#ffd60a' : PHOSPHOR);
      // the top edge in the player's (or side's) colour is what the character stands on
      g.save(); g.beginPath(); g.roundRect(x, top, w, FLOOR, [24, 24, 0, 0]); g.clip();
      g.fillStyle = c.tint; g.fillRect(x, top, w, 34); g.fillStyle = INK; g.fillRect(x, top + 34, w, 6); g.restore();
      const ty = top + 72;
      const nw = label(g, nameOf(c.p), c.x + 18, ty + 2, { size: 34, max: w - 62, min: 28, font: 'text' });
      glyph(g, c.p.shape, c.x - nw / 2 - 5, ty, 13, win ? INK : mix(c.p.color, INK, 0.15));
      // Tonight's title takes the line of the score; whatever is big moves down for it if there is room, or leaves.
      const title = r.titles[c.p.id], sk = title ? ease.outCubic(during(t, cues.titles + (cols.length - c.order) * 0.06, 0.28)) : 0;
      // Sides are not ranked one by one, so there the personal score takes the big spot.
      const ranked = meta.mode === 'ffa', roomy = c.h > 290;
      if (ranked && c.h > 250) label(g, String(c.place), c.x, top + (c.h > 300 ? 236 : 196) + sk * 34, { size: (c.h > 300 ? 170 : 104) * (1 - sk * (c.h > 380 ? 0.08 : 0.28)), color: INK });
      if (ranked) label(g, c.score, c.x, ty + 40, { size: 30, max: w - 26, font: 'text', weight: 600, color: '#453c6b' });
      else if (roomy || sk < 0.5) personal(g, c.score, c.x, ty + 76 + sk * 76, w - 26);
      if (sk > 0) sash(g, title!, c.x, top + 137, w, sk);

      const y = top + 14, idle = t + c.p.slot * 0.6;
      let pose: Pose = 'idle', mood: Mood = 'normal';
      if (known) {
        if (c.won) { pose = t < named + 1.6 ? 'cheer' : c.p.slot % 2 ? 'dance' : 'cheer'; mood = 'happy'; }
        // Nobody cries about a party game: whoever lost shrugs it off.
        else if (meta.mode === 'coop' && r.result.success) { pose = 'cheer'; mood = 'happy'; }
        else if (meta.mode === 'ffa' && c.place === 2) mood = 'smug';
        else if (c.p.slot % 2 || !colors.length) pose = 'shrug';
      } else if (k > 0.9) { pose = 'think'; mood = 'focus'; }
      // Whoever the strip is about right now is the one to look at.
      if (turn) { pose = turn.bad ? 'shrug' : 'cheer'; mood = turn.bad ? 'shock' : c.won ? 'happy' : 'smug'; }
      paintChar(g, c.p.char, { x: c.x, y, h: c.tall, color: c.p.color, pose, mood, t: calm.value ? 0.5 : idle, face: c.x < 960 ? 1 : -1 });

    }
    // Points of the round first; each extra line lands in the same bubble, so what stands there is always the sum so far.
    // In front of the whole cast: a wide neighbour (the crab) must not hold its claw over a number.
    for (const c of cols) {
      const pay = during(t, paid + (cols.length - c.order) * 0.07, 0.42);
      if (pay <= 0) continue;
      const e = ease.outBack(pay), [px, py] = at(c);
      let sum = c.points, pop = 0;
      r.bonus.forEach((b, i) => {
        if (b.pid !== c.p.id) return;
        const land = cues.bonus[i]! + 0.95;
        if (t >= land) { sum += b.points; if (!calm.value) pop = Math.sin(Math.min(1, (t - land) / 0.4) * Math.PI) * 0.34; }
      });
      bubble(g, `+${sum}`, px, py + (1 - e) * 60, 128 * Math.min(1, (c.w - 10) / 190), (0.4 + 0.6 * e) * (1 + pop));
    }
    // Extra points travel from above into their owner's bubble, lost ones out of it.
    r.bonus.forEach((b, i) => {
      const c = cols.find((o) => o.p.id === b.pid), k = during(t, cues.bonus[i]! + 0.25, 0.7);
      if (!c || k <= 0 || k >= 1) return;
      const [px, py] = at(c), up = b.points > 0 ? 1 - ease.inOutCubic(k) : ease.inCubic(k);
      bubble(g, `${b.points > 0 ? '+' : '−'}${Math.abs(b.points)}`, px, py - up * 150 - (b.points > 0 ? 0 : 40), 116, Math.min(1, k * 5) * (b.points > 0 ? 1.15 - 0.4 * k * k : 1 - 0.6 * k), b.points > 0 ? '#35d07f' : '#ff4438', INK);
    });
    if (!fired.current && t > named && colors.length) { fired.current = true; if (t < named + 1) for (const c of cols) if (c.won) confetti.current.burst(c.x, 1080 - c.h - 120, [c.p.color, PHOSPHOR, '#ffd60a'], Math.round(90 / colors.length) + 20); }
  }, { w: 1920, h: FLOOR });

  return (
    <section class={`rs rs-${what.side}`} style={{ '--named': `${Math.round(until * 1000)}ms` }} aria-label={titleKnown ? `Results of ${meta.title}` : 'Results'}>
      <canvas ref={ref} class="rs-stage" aria-hidden="true" />
      <header class="rs-head" style={{ '--x': what.side === 'left' ? cols[0]!.x + cols[0]!.w / 2 + 34 : 90 }}>
        <p class="rs-tags in" style={{ '--wait': '60ms' }}>
          {pirate ? <b>Pirate broadcast</b> : <><span class="pill">CH {channelNo(meta.channel)}</span><b>{meta.title}</b></>}
          {r.multiplier > 1 && factorKnown && <span class="pill rs-double">{['', '', 'Double points', 'Triple points'][r.multiplier] ?? `Points ×${r.multiplier}`}</span>}
        </p>
        <Fit as="h1" text={what.title} lines={2} class="display outlined rs-title in-pop" />
        <div class="rs-slot" role="status">{beat ? <BeatCard key={beat.at} b={beat} /> : <p class="rs-say in" style={{ '--wait': 'calc(var(--named) + 250ms)' }}><LogoMark class="rs-mark" />{remark.text}</p>}</div>
      </header>
      {factorKnown && <ol class="sr">{cols.slice().sort((a, b) => a.place - b.place).map(({ p, place, score, points }) => (
        <li key={p.id}>{`${place}. ${nameOf(p)}, ${score}, plus ${points} points`}{r.bonus.filter((b) => b.pid === p.id).map((b) => `, ${b.points > 0 ? 'plus' : 'minus'} ${Math.abs(b.points)}: ${b.text}`)}{r.titles[p.id] && `. Tonight’s title: ${r.titles[p.id]}`}</li>
      ))}</ol>}
      {/* Where the picture has room below (a laptop with the remote beside it) the pedestals still stand on the ground. */}
      {cols.map((c) => <i key={c.p.id} class="rs-foot" aria-hidden="true" style={{ left: `calc(var(--u) * ${c.x - c.w / 2 - 1})`, width: `calc(var(--u) * ${c.w + 2})`, background: said && c.won ? 'var(--yellow)' : 'var(--phosphor)', '--at': `${(RISE + (c.order / cols.length) * 0.35 - began).toFixed(2)}s` }} />)}
      {cols.map((c) => <i key={c.p.id} class="rs-mark-at" data-plate={c.p.id} style={{ left: `calc(var(--u) * ${c.x})`, top: `calc(var(--u) * ${1080 - c.h})` }} />)}
      {env > 0 && env < 4 && <EnvelopeOpening s={s} open={env > 1} leaving={env > 2} />}
    </section>
  );
}
