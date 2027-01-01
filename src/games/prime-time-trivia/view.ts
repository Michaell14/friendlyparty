import * as THREE from 'three';
import { fitSize, font, INK, shapePath, starPath } from '@/engine/draw2d';
import { defineView3D, type View3D } from '@/engine/view';
import { clamp, clamp01, damp, ease, TAU } from '@/shared/math';
import type { Pid } from '@/shared/types';
import type { Stand, State } from './logic';
import { Board, Bounce, Host, Podium, studio, Wheel, CORAL, DEEP, GOLD, IVORY, JADE, type Panel } from './scenery';
import { ANSWER, BASE, catName, PRIME, ROUNDS, SPEED, wheelAngle } from './show';

const LOW = 1.35, FRONT = 2;
interface Actor {
  id: Pid; rig: ReturnType<View3D['char']>; size: number; x: number; pod: Podium; /** Light behind a player: own colour once locked in, gold when right. */ glow: [THREE.Object3D, THREE.Object3D];
  h: Bounce; /** jolt on top of the height the score gives */ jolt: number;
  /** Character in the air above a podium that has just dropped away. */ air: number; vy: number;
  good: boolean | null; at: number; shown: [number, number];
}
interface Chip { from: Actor; to: Actor; at: number; home: number | null; won: boolean }

export default defineView3D<State>((v) => {
  const { kit, scene } = v, n = v.players.length, wide = Math.min(4, 16.2 / n), scale = n <= 4 ? 1.26 : n <= 6 ? 1.16 : 1.02;
  kit.env('studio', { top: '#0a3b32', bottom: '#0e5a4a', low: '#06241f', horizon: 'none', below: 'none', sun: [-0.4, 1, 0.85], sunColor: '#ffeccb', sunPower: 1.15, ambient: 1.15, shadowArea: 11, fogNear: 60, fogFar: 140, ground: 0 });
  const { wall, late, foot } = studio(kit, scene), board = new Board(kit, scene), wheel = new Wheel(kit, scene), host = new Host(kit, scene);
  kit.crowd({ width: 19, rows: 3, y: 1.1, z: -2.6, rise: 0.75, shade: 0.36, colors: [JADE, '#2c8f79', '#3f7d6c', '#c98a3a', '#d9c9a0'], stand: '#0a3b32', scale: 1.15 });

  const actors = v.players.map((p, i): Actor => {
    const rig = v.char(p.id), size = Math.min(1.12, 1.95 / rig.height) * scale; rig.group.scale.setScalar(size); scene.add(rig.group);
    const pod = new Podium(kit, scene, p), x = (i - (n - 1) / 2) * wide; pod.group.scale.setScalar(scale); pod.group.rotation.y = -Math.atan2(x, 18.5);
    return { id: p.id, rig, size, x, pod, glow: [kit.halo(2.1 * scale, p.color), kit.halo(2.5 * scale, '#ffd05a')], h: new Bounce(LOW * scale, 90, 11), jolt: 0, air: 0, vy: 0, good: null, at: 0, shown: [0, 0] };
  });
  const by = new Map(actors.map((a) => [a.id, a]));
  const HOME = [[0, 5.1, 20.5], [0, 3.9, 0], 29] as const;
  kit.cam.set([0, 5.4, 23.5], [0, 4.3, 0], 29); kit.cam.drift(0.25);

  /** Loud news on the board, for a moment, and the points of somebody who alone knew. */
  let shout: { kicker: string; text: string } | null = null, until = 0, solo: { a: Actor; at: number; text: string } | null = null;
  let light = 1, want = 1, party = 0, over = false, winners: Pid[] = [], opened = false;
  const chips: Chip[] = [], pos = new THREE.Vector3();
  const above = (a: Actor, dy: number) => v.project(pos.set(a.x, a.h.x + dy, FRONT + 0.2));
  /** The podiums rise with the score. While there is something to read they duck, so that nobody stands in front of an answer. */
  let duck = 1;
  const heightOf = (s: Stand, top: number) => LOW + (n <= 4 ? 1.1 : 1.35) * duck * clamp01(s.pts / Math.max(500, top));

  /** What the little screen on a podium says. */
  function panel(s: Stand, st: State): Panel {
    if (st.phase === 'end') return { t: 'text', text: String(s.pts), ok: winners.includes(s.id) };
    if ((st.phase === 'duel' || st.phase === 'stakes') && s.stake !== null) return !s.turned ? { t: 'stake', text: s.stake >= Math.max(300, s.pts) ? 'ALL IN' : String(s.stake), all: s.stake >= Math.max(300, s.pts) } : s.pick === null ? { t: 'late' } : { t: 'pick', i: s.pick, ok: s.pick === st.ans };
    if (s.pick !== null) return { t: 'pick', i: s.pick, ok: st.ans === null ? null : s.pick === st.ans };
    if (s.locked) return { t: 'locked' };
    return st.phase === 'show' || (st.phase === 'roll' && st.p.some((x) => x.pick !== null)) ? { t: 'late' } : { t: 'idle', streak: s.streak };
  }
  function sayBoard(s: State) {
    const double = s.n >= PRIME && s.n < ROUNDS, count = s.n === ROUNDS ? 'Last question' : `Question ${s.n}`;
    if (shout && v.clock < until) board.say({ ...shout, tone: 'gold', big: true });
    else if (s.phase === 'intro') board.say({ kicker: '', text: 'PRIME TIME TRIVIA', tone: 'title' });
    else if (s.phase === 'wheel') board.say(s.cat ? { kicker: count, text: `${catName(s.cat)}!`, tone: 'gold' } : { kicker: count, text: s.wheel.stop === null ? `${v.player(s.wheel.who!).name}, stop the wheel!` : 'And the subject is...', tone: double ? 'gold' : 'ink' });
    else if (s.phase === 'bet') board.say({ kicker: count, cat: s.cat, text: `${catName(s.cat!)}. How sure are you?`, tone: 'gold' });
    else if (s.phase === 'end') board.say({ kicker: '', text: '', tone: 'title' });
    else if (s.spot && !s.p.find((x) => x.id === s.spot)!.turned) board.say({ kicker: count, cat: s.cat, text: `And ${v.player(s.spot).name}?`, tone: 'gold' });
    else if (s.ans !== null && s.fact) board.say({ kicker: 'Good to know', cat: s.cat, text: s.fact, tone: 'ink' });
    else if (s.q) board.say({ kicker: `${count} · ${catName(s.cat!)}`, cat: s.cat, text: s.q.text, tone: s.n === ROUNDS ? 'gold' : 'ink' });
  }

  function pose(a: Actor, s: Stand, st: State, t: number) {
    const { rig } = a, i = a.x * 1.7;
    if (over) { const w = winners.includes(a.id); rig.play(w ? 'dance2' : t - a.at < 1.6 ? 'sad' : 'cheer', { speed: w ? 1.2 : 0.85 }); rig.mood(w ? 'happy' : t - a.at < 1.6 ? 'sad' : 'normal'); rig.look(0, 0); return; }
    if (a.air > 0.02) { rig.play('fall', { speed: 1.4 }); rig.mood('shock'); return; }
    if ((st.phase === 'show' || st.phase === 'duel') && a.good !== null) { rig.play(a.good ? (i % 2 < 1 ? 'cheer' : 'dance') : t - a.at < 1.1 ? 'dizzy' : 'shrug'); rig.mood(a.good ? 'happy' : 'sad'); rig.look(0, 0); return; }
    if (st.phase === 'roll' || st.phase === 'stakes' || st.phase === 'duel') { rig.play('balance', { speed: 0.7 }); rig.mood('shock'); rig.look(Math.sin(t * 3 + i) * 0.7, 0.5); return; }
    if (st.phase === 'wheel') { const mine = st.wheel.who === a.id && st.wheel.stop === null; rig.play(mine ? 'point' : 'idle'); rig.mood(mine ? 'focus' : 'normal'); rig.look(clamp(-a.x * 0.1, -1, 1), 0.7); return; }
    if (s.locked) { rig.play(s.doubt ? 'cheer' : 'idle', { speed: 0.6 }); rig.mood('smug'); const r = s.doubt ? by.get(s.doubt)! : null; rig.look(r ? Math.sign(a.x - r.x) * -0.9 : 0, 0); return; }
    if (st.phase === 'intro') { rig.play('cheer', { speed: 0.8 }); rig.mood('happy'); return; }
    const late = st.phase === 'ask' && st.ends - v.time < st.think * 0.3;
    rig.play(late ? 'balance' : 'idle'); rig.mood(late ? 'shock' : 'normal'); rig.look(clamp(-a.x * 0.1, -1, 1), 0.9);
  }

  function drawChip(x: number, y: number, r: number, of: Actor, spin: number) {
    const g = v.g, p = v.player(of.id); g.save(); g.translate(x, y); g.rotate(spin);
    g.beginPath(); g.arc(0, 0, r + 3, 0, TAU); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = p.color; g.fill();
    g.strokeStyle = IVORY; g.lineWidth = r * 0.26; g.setLineDash([r * 0.42, r * 0.363]); g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.stroke(); g.setLineDash([]);
    g.rotate(-spin); g.beginPath(); shapePath(g, p.shape, r * 0.44); g.fillStyle = INK; g.fill(); g.restore();
  }
  /** Bets are chips: they fly to the rival's podium, sit on its rim, and fly home if the bet was good. */
  function drawChips(t: number) {
    const seat = new Map<Actor, number>(), r = n > 6 ? 19 : 23;
    for (let i = chips.length; i--;) if (chips[i]!.home !== null && t - chips[i]!.home! > 0.65) { const c = chips[i]!; if (c.won) { const q = above(c.from, c.from.rig.height * c.from.size * 0.55); v.fx.burst({ x: q.x, y: q.y, n: 6, kind: 'coin', color: GOLD, speed: 260, size: 22 }); } chips.splice(i, 1); }
    for (const c of chips) {
      const k = seat.get(c.to) ?? 0; seat.set(c.to, k + 1);
      const total = chips.filter((o) => o.to === c.to).length, a = above(c.from, 1.1), b = above(c.to, -0.12), bx = b.x + (k - (total - 1) / 2) * r * 1.5, by2 = b.y;
      const u = c.home === null ? clamp01((t - c.at) / 0.55) : c.won ? 1 - clamp01((t - c.home) / 0.65) : 1, e = ease.inOutQuad(u), sink = c.home !== null && !c.won ? clamp01((t - c.home) / 0.4) : 0;
      drawChip(a.x + (bx - a.x) * e, a.y + (by2 - a.y) * e - Math.sin(e * Math.PI) * 150 + sink * 40, r * (1 - sink), c.from, (1 - u) * 9);
    }
  }

  /** A screen that comes on in the middle of the show: answers, light, camera, bets and who was right are all in the state. */
  function arrive(s: State) {
    const near = s.n === ROUNDS || s.phase === 'roll' || s.phase === 'show', t = v.clock;
    if (near) kit.cam.set([0, 4.9, n > 6 ? 20 : 19.2], [0, 3.9, 0], HOME[2]); else kit.cam.set([...HOME[0]], [...HOME[1]], HOME[2]);
    if (s.q && s.phase !== 'end') board.answers(s.q.a);
    if (s.ans !== null && s.phase !== 'end') board.right(s.ans);
    if (s.phase === 'roll') board.worth(String(BASE * (s.n >= PRIME ? 2 : 1)), 'points');
    [want, party] = [s.phase === 'roll' ? 0.4 : s.phase === 'duel' ? 0.6 : s.phase === 'stakes' || s.phase === 'bet' ? 0.75 : 1, 0]; light = want; kit.dim(want < 1 ? 0.45 + want * 0.4 : 1, 0.1);
    for (const q of s.p) {
      const a = by.get(q.id)!; a.at = t - 9;
      if (s.phase === 'show' || q.turned) a.good = q.pick === s.ans;
      if (q.doubt && (s.phase === 'ask' || s.phase === 'roll')) chips.push({ from: a, to: by.get(q.doubt)!, at: t - 9, home: null, won: false });
    }
  }

  const loud = (text: string, kicker: string, sec: number) => { shout = { text, kicker }; until = v.clock + sec; };
  /** Stays with the player while the camera moves in. */
  function drawSolo(t: number) {
    if (!solo) return; const age = t - solo.at; if (age > 2.2) { solo = null; return; }
    const g = v.g, a = solo.a, p = above(a, a.rig.height * a.size * 0.12), k = ease.outBack(clamp01(age / 0.25)) * (1 - ease.inQuad(clamp01((age - 1.95) / 0.25)));
    g.save(); g.translate(p.x, p.y); g.scale(k, k); g.font = font(104, 'Bagel Fat One'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 22; g.strokeText(solo.text, 0, 0); g.fillStyle = GOLD; g.fillText(solo.text, 0, 0); g.restore();
  }

  /** The caption under the winner, like at the end of a live show. */
  function caption(s: State, since: number) {
    const u = ease.outBack(clamp01((since - 0.35) / 0.5)); if (u <= 0) return;
    const g = v.g, one = winners.length === 1, text = one ? `${v.player(winners[0]!).name} wins!` : 'A tie for the ages!', sub = `${s.p.find((x) => x.id === winners[0])!.pts} points`;
    // One flat line, so that the podium with its number stays in the picture.
    const size = fitSize(text, 900, 88, 'Bagel Fat One'); g.font = font(size, 'Bagel Fat One'); const w1 = g.measureText(text).width; g.font = font(50, 'Gabarito', 800); const w2 = g.measureText(sub).width, w = w1 + w2 + 260;
    g.save(); g.translate(960, 998); g.scale(u, u);
    for (const [grow, color] of [[14, INK], [8, GOLD], [0, DEEP]] as const) { g.fillStyle = color; g.beginPath(); g.roundRect(-w / 2 - grow, -60 - grow, w + grow * 2, 120 + grow * 2, 36 + grow); g.fill(); }
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = GOLD; g.fillText(sub, -w / 2 + 150 + w1, 6); g.fillStyle = IVORY; g.font = font(size, 'Bagel Fat One'); g.fillText(text, -w / 2 + 110, 4); g.fillStyle = GOLD;
    for (const k of [-1, 1]) { g.beginPath(); starPath(g, k * (w / 2 - 56), 0, 30, 0.5, since * 1.5 * k); g.fill(); }
    g.restore();
  }

  return {
    frame(s, dt) {
      const t = v.clock, top = Math.max(...s.p.map((x) => x.pts)), asking = s.phase === 'ask' || s.phase === 'bet', left = asking ? clamp01((s.ends - v.time) / s.think) : 0;
      if (!opened && s.phase !== 'intro') { opened = true; arrive(s); }
      if (!opened) { opened = true; kit.cam.to([...HOME[0]], [...HOME[1]], 2.2, HOME[2]); }
      party -= dt; light = damp(light, want, 7, dt); wall.light(0.35 + 0.65 * light); late.light(0.35 + 0.65 * light);
      if (s.n >= PRIME && late.mat.opacity < 1) { late.mesh.visible = true; late.mat.opacity = Math.min(1, late.mat.opacity + dt * 0.8); }
      sayBoard(s); board.update(dt, t, left, over || party > 0 ? 'party' : asking ? 'time' : s.phase === 'roll' || s.phase === 'stakes' || s.phase === 'duel' ? 'chase' : 'calm', light);
      const k = s.n >= PRIME ? 2 : 1; duck = damp(duck, s.phase === 'ask' || s.phase === 'roll' || s.phase === 'stakes' || (s.phase === 'wheel' && !!s.cat) ? (n <= 4 ? 0.25 : 0.55) : s.phase === 'duel' || s.phase === 'show' ? 0.8 : 1, 2.6, dt);
      if (s.phase === 'ask' && s.n < ROUNDS) board.worth(String((BASE + Math.round((SPEED * left) / 10) * 10) * k), 'points'); else if (s.n === ROUNDS && s.phase !== 'end') board.worth('All in?', ''); else if (s.phase === 'wheel' || s.phase === 'intro') board.worth(k > 1 ? 'x2' : '?');
      wheel.update(dt, wheelAngle(s.wheel, v.time), s.phase === 'wheel' || s.phase === 'intro', light); host.update(dt, t, light); foot(t, over || party > 0 ? 'party' : light < 0.6 ? 'dark' : 'calm');

      s.p.forEach((q) => {
        const a = by.get(q.id)!, goal = (over ? (winners.includes(a.id) ? 3.1 : LOW) : heightOf(q, top)) * scale - a.jolt, was = a.h.x; a.jolt = damp(a.jolt, 0, 2.2, dt); a.h.to(goal, dt);
        // The podium falls away first, the player a moment later.
        if (a.air > 0 || was - a.h.x > 0.09) { a.vy -= 17 * dt; a.air = Math.max(0, a.air + (was - a.h.x) + a.vy * dt); if (a.air <= 0) { if (a.vy < -2) { a.rig.squash(0.55); kit.fx.dust({ x: a.x, y: a.h.x, z: FRONT }, { n: 5, color: IVORY, size: 0.35 }); v.sfx('land', { vol: 0.35 }); } a.vy = 0; } }
        a.pod.group.position.set(a.x, a.h.x, FRONT); a.pod.show(panel(q, s)); a.pod.update(dt, light);
        a.rig.group.position.set(a.x, a.h.x + 0.02 + a.air, FRONT + 0.05); a.rig.group.rotation.y = damp(a.rig.group.rotation.y, over ? 0 : -a.x * 0.03, 6, dt); pose(a, q, s, t);
        const gold = over ? winners.includes(a.id) : s.phase === 'show' || s.phase === 'duel' ? !!a.good : false, own = !gold && !over && (q.locked && s.phase !== 'show' && s.phase !== 'duel' || s.spot === a.id && !q.turned || (s.phase === 'wheel' && s.wheel.who === a.id));
        a.shown[0] = damp(a.shown[0], own ? 1 : 0, 9, dt); a.shown[1] = damp(a.shown[1], gold ? 1 + Math.sin(t * 5) * 0.06 : 0, 9, dt);
        a.glow.forEach((m, i) => { const k = a.shown[i as 0 | 1]; m.visible = k > 0.03; m.scale.setScalar(Math.max(0.01, k)); m.position.set(a.x, a.h.x + 0.95 * scale, FRONT - 0.95); });
        if (v.time < 4) v.tag3(a.id, { x: a.x, y: a.h.x + a.air + a.rig.height * a.size + 0.1, z: FRONT }, { size: n > 6 ? 27 : 32 });
      });
      drawChips(t); drawSolo(t); if (over) caption(s, t - actors[0]!.at);
    },

    // Events may arrive a moment before the state that belongs to them, so each one brings its own facts.
    event(name, d, s) {
      const t = v.clock;
      if (name === 'spin') { want = 1; kit.dim(1, 0.4); for (const a of actors) a.good = null; board.answers(null); chips.length = 0; host.mood('happy', 1.2); if (d.n === PRIME) { loud('PRIME TIME!', 'Everything counts double', 1.7); party = 1.7; } if (d.n > 1) kit.cam.to([...HOME[0]], [...HOME[1]], 0.9, HOME[2]); }
      else if (name === 'land') { host.mood('happy', 0.8); kit.fx.burst({ x: 0, y: 7.4, z: 0.4 }, { n: 16, kind: 'star', color: [GOLD, IVORY], speed: 6, size: 0.3 }); kit.cam.punch(0.15); }
      else if (name === 'ask') { want = 1; kit.dim(1, 0.3); board.answers(d.a); host.mood('happy', 2.2); for (const a of actors) a.good = null; }
      else if (name === 'locked') { const a = by.get(d.id)!; a.rig.squash(0.8); a.h.v -= 1.4; const q = above(a, -0.8); v.fx.ring(q.x, q.y, { color: v.player(a.id).color, to: 110, width: 9 }); }
      else if (name === 'doubt') { const from = by.get(d.from)!, to = by.get(d.to)!; chips.push({ from, to, at: t, home: null, won: false }); from.rig.play('throw', { restart: true }); }
      else if (name === 'roll') { want = 0.4; kit.dim(0.55, 0.35); host.mood('smug'); kit.cam.to([0, 4.9, n > 6 ? 20 : 19.2], [0, 3.9, 0], 2, HOME[2]); }
      else if (name === 'flip') { for (const a of actors) a.rig.squash(1.12); }
      else if (name === 'stakes') { want = 0.7; kit.dim(0.8, 0.3); host.mood(d.all.length ? 'shock' : 'smug', 1.2); for (const id of d.all as Pid[]) { const a = by.get(id)!; a.h.v = 3; a.rig.squash(1.25); const p = above(a, -0.8); v.fx.ring(p.x, p.y, { color: CORAL, to: 130, width: 12 }); } }
      else if (name === 'spot') { const a = by.get(d.id)!; want = 0.45; kit.dim(0.6, 0.4); kit.cam.to([a.x * 0.62, 4.5, 16.2], [a.x * 0.78, 4.1, 0], 1.5, HOME[2]); host.mood('shock'); }
      else if (name === 'reveal') {
        want = 1; kit.dim(1, 0.15); party = 1.4; board.right(d.ans); let any = 0;
        for (const a of actors) {
          const row: number | undefined = d.good[a.id]; a.good = row !== undefined; a.at = t;
          if (!a.good) { a.jolt = 0.75; a.h.v = -9; a.vy = 2.2; a.air = 0.05; continue; }
          any++; a.h.v = 4.5; a.rig.squash(1.3); const p = above(a, a.rig.height * a.size * 0.2), only = d.only === a.id;
          if (only) { solo = { a, at: t, text: `+${d.gain[a.id]}` }; loud(`Only ${v.player(a.id).name} knew!`, `Question ${s.n}`, 1.6); } else v.fx.text(p.x, p.y, `+${d.gain[a.id]}`, { color: '#ffffff', size: n > 6 ? 58 : 70, life: 1.5, rise: 16 });
          if (row! >= 3 && !only) v.fx.text(p.x, p.y + 62, `${row} in a row`, { color: GOLD, size: 38, life: 1.5, rise: 16 });
          if (only) kit.cam.to([a.x * 0.4, 4.5, 17], [a.x * 0.42, 4.2, 0], 0.9, HOME[2]);
          kit.fx.burst({ x: a.x, y: a.h.x + 1.4, z: FRONT + 0.4 }, { n: only ? 34 : 9, kind: 'confetti', color: [GOLD, IVORY, ANSWER[d.ans]!], speed: only ? 9 : 6, up: 1.3, size: 0.24 });
        }
        for (const c of chips) { const b = (d.bets as { from: Pid; won: boolean }[]).find((x) => x.from === c.from.id); c.home = t + 0.7; c.won = !!b?.won; }
        if (!any) loud('Nobody knew!', `Question ${s.n}`, 1.4);
        host.mood(any ? 'happy' : 'shock', 1.6); if (any) host.cheer(1.2); kit.cheer(d.only ? 1 : (any / n) * 0.7, 1.5); kit.cam.punch(0.25);
      } else if (name === 'bet') { loud('LAST QUESTION', 'Win your stake, or lose it', 1.8); want = 0.75; kit.dim(0.8, 0.4); board.answers(null); for (const a of actors) a.good = null; host.mood('smug', 2); }
      else if (name === 'answer') { want = 0.6; kit.dim(0.72, 0.3); board.right(d.ans); kit.cam.punch(0.2); host.mood('shock'); }
      else if (name === 'turn') {
        const a = by.get(d.id)!; a.good = d.ok; a.at = t; if (d.last) { want = 1; kit.dim(1, 0.15); party = 2; } const p = above(a, d.ok ? a.rig.height * a.size * 0.2 : -0.5);
        v.fx.text(p.x, p.y, d.sum ? `${d.sum > 0 ? '+' : ''}${d.sum}` : 'Phew', { color: d.ok ? GOLD : CORAL, size: n > 6 ? 66 : 82, life: 1.6, rise: 16 }); if (d.all) v.fx.text(p.x, p.y + 70, 'All in', { color: '#ffffff', size: 40, life: 1.6, rise: 16 });
        if (d.ok) { a.h.v = 7; a.rig.squash(1.35); kit.fx.burst({ x: a.x, y: a.h.x + 1.2, z: FRONT + 0.4 }, { n: d.all ? 30 : 14, kind: 'confetti', color: [GOLD, IVORY], speed: 8, up: 1.4, size: 0.24 }); kit.cheer(0.6, 0.8); } else { a.jolt = 0.8; a.h.v = -10; a.vy = 2.4; a.air = 0.05; kit.cam.shake(0.25); }
      } else if (name === 'finish') {
        over = true; winners = d.winners; want = 1; kit.dim(1, 0.2); kit.cheer(1, 4); host.mood('happy', 3); host.cheer(4); board.answers(null); board.worth('WOW');
        for (const a of actors) a.at = t;
        for (const id of winners) { const a = by.get(id)!; a.h.v = 8; a.rig.wear(kit.prop('crown', { scale: 0.62 })); a.rig.squash(1.4); }
        const a = by.get(winners[0]!)!, x = winners.length === 1 ? a.x : 0; const up = 3.45 * scale; kit.cam.to([x * 0.84, up + 0.5, 2 + (winners.length === 1 ? 10.4 : 13) * scale], [x * 0.99, up, 0], 1.2, HOME[2]);
        for (let i = 0; i < 4; i++) setBurst(a.x + (i % 2 ? 1 : -1) * 1.8, 3 + i * 1.1);
      }
    },
    dispose() { wall.dispose(); late.dispose(); board.dispose(); wheel.dispose(); host.dispose(); for (const a of actors) a.pod.dispose(); },
  };

  function setBurst(x: number, y: number) { kit.fx.burst({ x, y, z: FRONT }, { n: 26, kind: 'confetti', color: [GOLD, IVORY, CORAL, '#2cc3c9'], speed: 10, up: 1.4, size: 0.28 }); }
});
