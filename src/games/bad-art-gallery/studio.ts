/**
 * The wall while everybody paints. Whoever is done sees the work go up: under a cloth, still wet, on a hook above its maker.
 * The two portraits have seen everything since 1740 and comment on it. All of it happens on the screen only; the rules know nothing of it.
 */
import { font, fitSize, shapePath, speech, Spring } from '@/engine/draw2d';
import type { View2D } from '@/engine/view';
import { clamp, clamp01, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { GOLD, GOLD_HI, goldFrame, hang, INK, LEAF, PAPER, PEN, portrait, portraitEyes, RED, TEAL, velvet, wander } from './scene';

type Who = 'pear' | 'egg';
/** The sign in the studio has opinions. */
const SIGNS = ['Please do not feed them.', 'No peeking.', 'Genius takes a minute.', 'If it drips, it is art.', 'Applause only on request.', 'Every hand here is a crab.'];
const IDLE: Record<Who, string[]> = {
  pear: ['Is that a hat or a storm?', 'Too much blue. Or not enough.', 'I sat still for two years.', 'Nobody sneeze.', 'That one has feet now.', 'Somebody is drawing me. I can tell.', 'In my day we had one colour.'],
  egg: ['Marvellous. What is it?', 'I see a horse. I always do.', 'More paint! It is free.', 'Bold. Very bold. Why?', 'A good frame helps.', 'This side is my better side.', 'I smell a masterpiece. Or glue.'],
};
const DONE: Record<Who, string[]> = {
  pear: ['$ has signed it. Brave.', 'Look up, $. It drips.', '$ is done. I have questions.', 'It is up. It is crooked.'],
  egg: ['$ is done! Bravo.', 'Nobody lift the cloth.', 'Still wet! Mind your head, $.', 'Hang it high, $.'],
};
const LAST: Record<Who, string> = { pear: 'We can wait. We are paintings.', egg: 'No rush. Well, a bit.' };
const SAY = 3.3, PAUSE = 8, PAINT = [RED, GOLD, TEAL, '#7a4fc0', LEAF], EYES = 0.8;
const SPOT: Record<Who, number> = { pear: 196, egg: 1724 }, FACE_Y = 284;

/** One colour of paint on its way down. */
interface Drop { id: Pid; x: number; y: number; to: number; v: number; grow: number; color: string }
interface Work { id: Pid; at: number; sway: Spring; drip: number }

export function studio(v: View2D, place: (id: Pid) => { x: number; y: number; h: number }, splat: (id: Pid) => void) {
  const { g, fx } = v, n = v.players.length, size = n > 6 ? 132 : n > 5 ? 144 : 150;
  const sign = goldFrame(520, 196, 34), frame = goldFrame(size, size, 19), folk = { pear: portrait('pear'), egg: portrait('egg') };
  const cloth = new Map(v.players.map((p) => [p.id, velvet(size + 26, size + 22, p.color)]));
  const works: Work[] = [];
  let drops: Drop[] = [], talk: { who: Who; text: string; at: number } | null = null, next = v.clock + 3, turn = v.rng.int(0, 1), paint = 0, waited = false;
  const used = new Set<string>();

  const say = (who: Who, pool: string[], name = '') => {
    let open = pool.filter((t) => !used.has(t)); if (!open.length) { for (const t of pool) used.delete(t); open = pool; }
    const t = v.rng.pick(open); used.add(t);
    talk = { who, text: t.replace('$', name), at: v.clock }; next = v.clock + PAUSE;
  };
  const other = (): Who => (turn++ % 2 ? 'egg' : 'pear');
  const spotOf = (id: Pid) => { const a = place(id); return { x: a.x + 26, y: a.y - a.h - size / 2 - 2 }; };

  function words(s: string, y: number, big: number, max: number, color: string, family: string, bold = false) {
    g.font = font(fitSize(s, max, big, family), family); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, 0, y); if (bold) { g.strokeStyle = color; g.lineWidth = 2; g.strokeText(s, 0, y); }
  }

  /** Chalk marks where the works will hang, and the works themselves. */
  function rail(dt: number, done: readonly Pid[]) {
    for (const p of v.players) {
      const q = spotOf(p.id), k = works.findIndex((w) => w.id === p.id);
      if (k < 0) {
        g.globalAlpha = 0.4; g.strokeStyle = GOLD_HI; g.lineWidth = 4; g.setLineDash([16, 12]); g.beginPath(); g.roundRect(q.x - size / 2, q.y - size / 2, size, size, 8); g.stroke(); g.setLineDash([]);
        g.globalAlpha = 0.85; g.beginPath(); g.arc(q.x, q.y - size / 2, 7, 0, TAU); g.fillStyle = GOLD_HI; g.fill(); g.globalAlpha = 1;
        if (done.includes(p.id)) works.push({ id: p.id, at: v.clock, sway: new Spring(0, 0.8, 0.13), drip: 2.2 });
        continue;
      }
      const w = works[k]!, age = v.clock - w.at, up = ease.outBack(clamp01(age / 0.9)), y = q.y + (1 - up) * 330, turnBy = w.sway.step(0, dt);
      if (age - dt <= 0.9 && age > 0.9) { w.sway.kick(0.55); fx.burst({ x: q.x, y: q.y - size / 2, n: 7, kind: 'smoke', color: ['#e7c9a0', '#c99a78'], speed: 130, size: 30 }); }
      // Hangs on one nail, so it swings about that.
      const nail = y - size / 2 - 44;
      g.save(); g.translate(q.x, nail); g.rotate(turnBy);
      g.lineJoin = 'round'; for (const [c, l] of [[INK, 7], [GOLD, 3.5]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(-size * 0.34, 32); g.lineTo(0, 0); g.lineTo(size * 0.34, 32); g.stroke(); }
      g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fillStyle = GOLD_HI; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
      g.translate(0, size / 2 + 44); hang(g, frame, 0, 0);
      const c = cloth.get(w.id)!; g.drawImage(c, -(size + 66) / 2, -size / 2 - 22, size + 66, size + 72);
      g.beginPath(); shapePath(g, v.player(w.id).shape, size * 0.25, 0, 4); g.fillStyle = PAPER; g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
      g.restore();
      // Wet paint does what it wants.
      if ((w.drip -= dt) < 0 && !drops.length) { w.drip = v.rng.range(6, 11); const a = place(w.id), x = a.x + v.rng.range(-0.05, 0.1) * a.h; drops.push({ id: w.id, x, y: q.y + size / 2 + 30, to: a.y - a.h * 0.9, v: 0, grow: 0, color: PAINT[paint++ % PAINT.length]! }); }
    }
  }
  /** In front of the people it lands on. */
  function wet(dt: number) {
    drops = drops.filter((d) => {
      if (d.grow < 1) d.grow = Math.min(1, d.grow + dt * 1.6); else { d.v += 1500 * dt; d.y += d.v * dt; }
      if (d.y >= d.to) { fx.burst({ x: d.x, y: d.to, n: 9, kind: 'drop', color: d.color, speed: 300, size: 17, gravity: 1300 }); splat(d.id); return false; }
      const r = 11 * ease.outQuad(d.grow); g.beginPath(); g.moveTo(d.x, d.y - r * 2.4); g.quadraticCurveTo(d.x + r * 0.3, d.y - r, d.x + r, d.y); g.arc(d.x, d.y, r, 0, Math.PI); g.quadraticCurveTo(d.x - r * 0.3, d.y - r, d.x, d.y - r * 2.4); g.closePath(); g.fillStyle = d.color; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
      return true;
    });
  }

  function folks() {
    for (const who of ['pear', 'egg'] as const) {
      const x = SPOT[who], on = talk?.who === who && v.clock - talk.at < SAY, look = on ? (who === 'pear' ? 0.9 : -0.9) : Math.sin(v.clock * 0.7 + x) > 0 ? wander(v.clock, x) * 1.4 : who === 'pear' ? 0.9 : -0.9;
      g.save(); g.translate(x, 108); g.rotate(on ? Math.sin((v.clock - talk!.at) * 13) * 0.022 * Math.max(0, 1 - (v.clock - talk!.at) / 1.6) : 0);
      g.drawImage(folk[who], -175 * EYES, 4, 350 * EYES, 430 * EYES); portraitEyes(g, who, 0, FACE_Y - 110, EYES, clamp(look, -1, 1), 0.7, (v.clock + x) % 4.3 < 0.16); g.restore();
    }
    const t = talk ? v.clock - talk.at : 9; if (!talk || t > SAY) return;
    const left = talk.who === 'pear', pop = t < 0.24 ? ease.outBack(t / 0.24) : t > SAY - 0.16 ? (SAY - t) / 0.16 : 1;
    // Between the portrait and the sign, the tail at the speaker's mouth.
    speech(g, talk.text, SPOT[talk.who] + (left ? 92 : -92), 322, { family: 'Gochi Hand', size: 44, maxW: 330, lift: 26, dx: left ? 260 : -260, bounds: { x: left ? 322 : 1258, y: 104, w: 340, h: 400 }, fill: PAPER, stroke: PEN, lw: 5, color: PEN, pop, shadow: 6, shadowColor: 'rgba(44,16,48,.45)' });
  }

  return {
    wall(dt: number, done: readonly Pid[], last: Pid | null) {
      folks();
      hang(g, sign, 960, 246);
      const all = done.length === n, turns = v.clock / 8, open = turns % 1, tilt = clamp01(Math.min(open, 1 - open) * 40);
      g.save(); g.translate(960, 218); words(all ? 'Brushes down!' : 'Artists at work', 0, 84, 476, PEN, 'Cabin Sketch', true); g.restore();
      g.save(); g.translate(960, 290); g.scale(1, last || all ? 1 : tilt); words(all ? 'The gallery opens.' : last ? `Only ${v.player(last).name} is still painting.` : SIGNS[Math.floor(turns) % SIGNS.length]!, 0, 46, 470, '#7a4660', 'Gochi Hand'); g.restore();
      rail(dt, done);
      if (last && !waited) { waited = true; const who = other(); talk = { who, text: LAST[who], at: v.clock }; next = v.clock + PAUSE; } else if (v.clock > next && !all) { const who = other(); say(who, IDLE[who]); }
    },
    wet,
    done(id: Pid) { if (!talk || v.clock - talk.at > 1.6) { const who = other(); say(who, DONE[who], v.player(id).name); } },
  };
}

