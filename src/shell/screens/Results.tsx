/** Who won this channel: everybody on a pedestal as high as their place, then the points fly out. */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { paintChar, type Mood, type Pose } from '@/characters/paint';
import { audio } from '@/engine/audio';
import { serverNow } from '@/engine/net';
import { ease } from '@/shared/math';
import type { RoomPlayer, ShellState } from '@/shared/protocol';
import type { GameMeta } from '@/shared/types';
import { byId, calm, channelNo, INK, listNames, metaOf, mix, nameOf, PHOSPHOR, sideColors, useLoop } from '../lib';
import { line, type Occasion } from '../lines';
import { Fit } from '../parts/Fit';
import { LogoMark } from '../parts/Logo';
import { Confetti, glyph, label, slab, TEXT } from '../sets/draw';
import './results.css';

const FLOOR = 1160;
/** Seconds: pedestals rise, the winner is named, the points come out. */
const RISE = 0.25, NAMED = 1.25, PAID = 2.3;
const STEPS = [400, 322, 276, 244, 222, 206, 194, 186];

interface Column { p: RoomPlayer; x: number; w: number; h: number; tall: number; place: number; won: boolean; order: number; score: string; points: number; tint: string }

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
  return ids.map((id, i) => make(id, left + (i + 0.5) * w, w, STEPS[place[id]! - 1]! * (shared ? 0.82 : 1), i === 0 && !shared ? 300 : n > 6 ? 208 : 236, n - i, byId(s, id)!.color));
}

export function Results({ s }: { s: ShellState }) {
  const r = s.results!, meta = metaOf(r.gameId);
  const cols = useMemo(() => columns(s, meta), [s.phaseId]);
  const what = useMemo(() => outcome(s, meta), [s.phaseId]);
  const remark = line(what.say, s.phaseId);
  const confetti = useRef(new Confetti());
  const skip = useRef(Math.max(0, (serverNow() - s.startedAt) / 1000));
  const fired = useRef(0);
  const colors = cols.filter((c) => c.won).map((c) => c.p.color);

  useEffect(() => {
    const timers: number[] = [], at = (sec: number, fn: () => void) => { const ms = (sec - skip.current) * 1000; if (ms > -200) timers.push(window.setTimeout(fn, Math.max(0, ms))); };
    at(RISE, () => audio.sfx('whoosh'));
    at(NAMED, () => {
      audio.sfx(meta.mode === 'coop' ? (r.result.success ? 'fanfare_small' : 'fanfare_lose') : colors.length ? 'fanfare_small' : 'sting_bad');
      void audio.say(remark.id);
    });
    cols.slice().sort((a, b) => a.points - b.points).forEach((_, i) => at(PAID + i * 0.07, () => audio.sfx('coin', { vol: 0.6, rate: 0.9 + i * 0.05 })));
    return () => timers.forEach(clearTimeout);
  }, []);

  const ref = useLoop((g, time, dt) => {
    const t = calm.value ? 99 : time + skip.current;
    // Paper falls behind the cast: names and points stay readable.
    confetti.current.draw(g, dt, FLOOR);
    for (const c of cols) {
      const k = ease.outBack(Math.min(1, Math.max(0, (t - RISE - (c.order / cols.length) * 0.35) / 0.5))), h = c.h * k, top = 1080 - h, w = c.w - 10, x = c.x - w / 2;
      if (k <= 0) continue;
      const named = t > NAMED, win = named && c.won;
      g.fillStyle = INK; g.beginPath(); g.roundRect(x - 6, top + 4, w + 12, FLOOR, 26); g.fill();
      slab(g, x, top, w, FLOOR, [24, 24, 0, 0], win ? '#ffd60a' : PHOSPHOR);
      // the top edge in the player's (or side's) colour is what the character stands on
      g.save(); g.beginPath(); g.roundRect(x, top, w, FLOOR, [24, 24, 0, 0]); g.clip();
      g.fillStyle = c.tint; g.fillRect(x, top, w, 34); g.fillStyle = INK; g.fillRect(x, top + 34, w, 6); g.restore();
      const ty = top + 72;
      const name = nameOf(c.p);
      g.font = `800 34px ${TEXT}`;
      const nw = Math.min(w - 74, g.measureText(name).width);
      glyph(g, c.p.shape, c.x - nw / 2 - 5, ty, 13, mix(c.p.color, INK, 0.15));
      label(g, name, c.x + 18, ty + 2, { size: 34, max: w - 74, font: 'text' });
      // Sides are not ranked one by one, so there the personal score takes the big spot.
      const ranked = meta.mode === 'ffa';
      label(g, c.score, c.x, ty + (ranked ? 40 : 76), ranked ? { size: 30, max: w - 26, font: 'text', weight: 600, color: '#453c6b' } : { size: 62, max: w - 40 });
      if (c.h > 250 && ranked) label(g, String(c.place), c.x, top + (c.h > 300 ? 236 : 196), { size: c.h > 300 ? 170 : 104, color: INK });

      const y = top + 14, idle = time + c.p.slot * 0.6;
      let pose: Pose = 'idle', mood: Mood = 'normal';
      if (named) {
        if (c.won) { pose = t < NAMED + 1.6 ? 'cheer' : c.p.slot % 2 ? 'dance' : 'cheer'; mood = 'happy'; }
        else if (!cols.some((o) => o.won)) { pose = 'shrug'; mood = 'normal'; }
        else if (meta.mode === 'teams' || meta.mode === '1vAll' || c.place >= Math.max(3, cols.length - 1)) { pose = c.p.slot % 2 ? 'sad' : 'shrug'; mood = 'sad'; }
        else { pose = 'idle'; mood = c.place === 2 ? 'smug' : 'normal'; }
        if (meta.mode === 'coop') { pose = r.result.success ? 'cheer' : c.p.slot % 2 ? 'sad' : 'shrug'; mood = r.result.success ? 'happy' : 'sad'; }
      } else if (k > 0.9) { pose = 'think'; mood = 'focus'; }
      paintChar(g, c.p.char, { x: c.x, y, h: c.tall, color: c.p.color, pose, mood, t: calm.value ? 0.5 : idle, face: c.x < 960 ? 1 : -1 });

      const pay = (t - PAID - (cols.length - c.order) * 0.07) / 0.42;
      if (pay > 0) {
        const e = ease.outBack(Math.min(1, pay)), py = top + (1 - e) * 60 - 6, pw = 128 * Math.min(1, w / 190);
        g.save(); g.translate(c.x + w * 0.27, py); g.rotate(-0.09); g.scale(0.4 + 0.6 * e, 0.4 + 0.6 * e);
        slab(g, -pw / 2, -32, pw, 64, 32, INK, 0);
        label(g, `+${c.points}`, 0, 1, { size: 46, color: '#ffd60a' });
        g.restore();
      }
    }
    if (!fired.current && t > NAMED && colors.length) { fired.current = 1; if (t < NAMED + 1) for (const c of cols) if (c.won) confetti.current.burst(c.x, 1080 - c.h - 120, [c.p.color, PHOSPHOR, '#ffd60a'], Math.round(90 / colors.length) + 20); }
  }, { w: 1920, h: FLOOR });

  return (
    <section class={`rs rs-${what.side}`} aria-label={`Results of ${meta.title}`}>
      <canvas ref={ref} class="rs-stage" aria-hidden="true" />
      <header class="rs-head" style={{ '--x': what.side === 'left' ? cols[0]!.x + cols[0]!.w / 2 + 34 : 90 }}>
        <p class="rs-tags in" style={{ '--wait': '60ms' }}><span class="pill">CH {channelNo(meta.channel)}</span><b>{meta.title}</b>{r.multiplier > 1 && <span class="pill rs-double">Double points</span>}</p>
        <Fit as="h1" text={what.title} lines={2} class="display outlined rs-title in-pop" />
        <p class="rs-say in" style={{ '--wait': '1500ms' }}><LogoMark class="rs-mark" />{remark.text}</p>
      </header>
      <ol class="sr">{cols.slice().sort((a, b) => a.place - b.place).map((c) => <li key={c.p.id}>{c.place}. {nameOf(c.p)}, {c.score}, plus {c.points} points</li>)}</ol>
      {cols.map((c) => <i key={c.p.id} class="rs-mark-at" data-plate={c.p.id} style={{ left: `calc(var(--u) * ${c.x})`, top: `calc(var(--u) * ${1080 - c.h})` }} />)}
    </section>
  );
}
