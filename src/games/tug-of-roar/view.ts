import * as THREE from 'three';
import { defineView3D } from '@/engine/view';
import { musicBeat, syncMusic } from '@/engine/audio';
import { textWidth } from '@/engine/draw2d';
import { clamp, damp } from '@/shared/math';
import type { Pid } from '@/shared/types';
import { bendyRope, button, hoop } from './felt';
import { BEAT, LEAD, type State } from './logic';
import { buildMonster, HEAD, type Mood } from './monster';
import { buildTheatre } from './theatre';

const EDGE = 2.65, ROPE_Z = 0.75, TRAVEL = 1.7;
const TARGET = 0.66, LOOK = 2.35;
/** Where the winners stand in the end, and how tall they are up there. */
const PERCH = HEAD + 3.05, CHAMP = 2.9;
/** The crown of the head falls away to the sides. */
const slope = (px: number) => PERCH - Math.abs(px) ** 1.5 * 0.26;

interface Actor {
  id: Pid; n: number; team: 0 | 1; s: -1 | 1; place: number;
  rig: ReturnType<import('@/engine/view').View3D['char']>;
  size: number; home: THREE.Vector3;
  /** Springs and timers: jolt away from the pit, hop, stumble. */
  kick: number; hop: number; miss: number;
  /** A flight from one place to another; `t` counts up from a negative delay. */
  fly: { t: number; sec: number; from: THREE.Vector3; to: THREE.Vector3; high: number; s0: number; s1: number; end: 'eaten' | 'back' | 'perch' | 'plate' } | null;
  at: 'rope' | 'eaten' | 'perch' | 'plate';
}

export default defineView3D<State>((v) => {
  const { kit, scene } = v, big = Math.max(...v.teams.map((t) => t.length));
  const colors: [string, string] = [v.meta.color, v.meta.color2];
  const TALL = big <= 2 ? 3.4 : big === 3 ? 3.2 : 3, GAP = big <= 2 ? 1.9 : big === 3 ? 1.5 : 1.14, FIRST = EDGE + 1.75, ROPE_Y = TALL * 0.37;
  kit.env('studio', { top: '#2c7c84', bottom: '#2c7c84', low: '#33183c', fog: '#2c7c84', fogNear: 60, fogFar: 120, horizon: 'none', below: 'none', clouds: false, stars: false, ground: -3.2, shadowArea: 12, sun: [-0.45, 1, 0.8], sunPower: 1.05 });

  const set = buildTheatre(kit, scene, EDGE, colors, ROPE_Z), monster = buildMonster(kit, scene, EDGE);
  const half = FIRST + GAP * (big - 1) + 2.6, last = half - 1.9;
  const rope = bendyRope(kit, half, 0.13, ['#f6e3b8', '#d9a35e']);
  rope.g.position.z = ROPE_Z; scene.add(rope.g);
  // The knot in the middle: a big sewing button, and hoops that close on it.
  const knot = button(kit, TARGET, '#ffd45c', { rim: '#fff1d6', thread: '#c22f45', hole: '#5a2a2a', parent: scene });

  const byId = new Map<Pid, Actor>();
  /** They sit close together on the rope: nobody's tag is wider than 200 units, so it never lies over the next one. */
  const label = new Map<Pid, string>(v.players.map((p) => { let k = p.name.length; const cut = () => (k < p.name.length ? `${p.name.slice(0, k).trimEnd()}…` : p.name); while (k > 2 && textWidth(cut(), 30, 'Gabarito', 800) > 134) k--; return [p.id, cut()]; }));
  const actors: Actor[] = v.players.map((p, n) => {
    const team = (v.teams[0]!.includes(p.id) ? 0 : 1) as 0 | 1, place = v.teams[team]!.indexOf(p.id), s = team ? 1 : -1;
    const rig = v.char(p.id), size = Math.min(TALL / rig.height, TALL / 1.5);
    rig.group.scale.setScalar(size); scene.add(rig.group);
    const home = new THREE.Vector3(s * (FIRST + place * GAP), 0, ROPE_Z + (place % 2 ? 0.55 : -0.5));
    const a: Actor = { id: p.id, n, team, s, place, rig, size, home, kick: 0, hop: 0, miss: 0, fly: null, at: 'rope' };
    byId.set(p.id, a);
    return a;
  });

  let x = 0, pluck = 0, slack = 0, thump = 0, flash = 0, act = 'pull' as 'pull' | 'eat' | 'over', chew = 0, gape = 0, burp = 0, sneeze = 0, tense = 0, cx = 0, zoom = 1, held = false, dusk = false, spot = false, release = 0, lastTap = 0, heard = 0, fresh = true, told = 0;
  const mouth = new THREE.Vector3(0, HEAD + 0.2, -0.75), look: Mood = { x: 0, y: 0, open: 0.1, lid: 0.2, brow: 0, nose: 0, nod: 0 };
  const DIST = big <= 2 ? 15 : big === 3 ? 16.4 : 17.8;
  /** Where the camera watches the monster eat. */
  const MEAL: [[number, number, number], [number, number, number], number] = [[0, 3.9, big > 3 ? 17.2 : big > 2 ? 16.2 : 15.4], [0, 2.6, 0], 36];

  const head = (a: Actor) => v.project({ x: a.rig.group.position.x, y: a.rig.group.position.y + TALL * 0.8, z: a.rig.group.position.z });
  const say = (a: Actor, text: string, color: string, size: number) => { const q = head(a); v.fx.text(q.x, Math.max(150, q.y - (a.place % 2) * 50), text, { color, size, life: 0.5 }); };

  function rest(a: Actor, dt: number) {
    const g = a.rig.group;
    a.kick = damp(a.kick, 0, 7, dt); a.hop = Math.max(0, a.hop - dt); a.miss -= dt;
    g.position.set(a.home.x + x * TRAVEL + a.s * a.kick * 0.32, Math.sin((a.hop / 0.3) * Math.PI) * 0.5, a.home.z);
    g.rotation.set(0, -a.s * 0.9, 0); g.scale.setScalar(a.size);
  }

  /** Moves along an arc; true on arrival. */
  function flight(a: Actor, dt: number): boolean {
    const f = a.fly!, g = a.rig.group;
    f.t += dt;
    const k = clamp(f.t / f.sec, 0, 1);
    if (f.t < 0) return false;
    g.position.lerpVectors(f.from, f.to, k); g.position.y += Math.sin(k * Math.PI) * f.high;
    g.scale.setScalar(a.size * (f.s0 + (f.s1 - f.s0) * k));
    g.rotation.z = -a.s * Math.sin(k * Math.PI) * 0.9; g.visible = true;
    return k >= 1;
  }

  function finish(winner: number | null) {
    act = 'over'; held = true;
    const champs = actors.filter((a) => a.team === winner), others = actors.filter((a) => a.team !== winner);
    if (!champs.length) return;
    // Winners on top of the monster, losers between its teeth. Nobody is hurt, only damp.
    const wide = Math.min(2.1, 5.4 / champs.length);
    champs.forEach((a, i) => {
      const px = (i - (champs.length - 1) / 2) * wide;
      a.fly = { t: -0.15 - i * 0.12, sec: 0.65, from: a.rig.group.position.clone(), to: new THREE.Vector3(px, slope(px), -1.9 + (i % 2) * 0.35), high: 2, s0: 1, s1: CHAMP / TALL, end: 'perch' };
    });
    others.forEach((a, i) => { const px = (i - (others.length - 1) / 2) * Math.min(1.05, 3 / others.length); a.at = 'plate'; a.fly = null; a.rig.group.visible = true; a.rig.group.position.set(px, HEAD - 0.12, -0.3 - Math.abs(px) * 0.22); a.rig.group.scale.setScalar(a.size * 0.56); a.rig.group.rotation.set(0, -px * 0.15, 0); });
    kit.dim(1, 0.6);
    kit.cam.to([0, 4.4, 13.5], [0, 4.75, -0.6], 1.2, 35);
    kit.fx.burst({ x: 0, y: 5.5, z: -0.5 }, { n: 60, kind: 'confetti', speed: 9, up: 1, color: [colors[winner!]!, '#fff1d6', '#f0b93e'] });
  }

  return {
    frame(s, dt) {
      const t = v.clock, song = musicBeat() ?? v.time / BEAT, pulling = s.pull.phase === 'pull';
      // The rings are the beat: hold the track to game time, except while the clock stands still.
      if (v.time > heard) syncMusic(v.time);
      heard = v.time;
      while (told < s.pull.won.length) { set.win(told + 1, s.pull.won[told]!); told++; }
      // A screen that comes on in the middle of the meal finds their places empty.
      if (fresh && s.pull.phase === 'eat' && act === 'pull') {
        act = 'eat'; held = true; x = s.rope.x; kit.cam.set(...MEAL);
        for (const a of actors) if (a.team === s.pull.loser) { a.at = 'eaten'; a.rig.group.visible = false; }
      }
      fresh = false;
      // Match point: evening. Last pull: the sun is down and the spotlights come on.
      if (s.pull.no === 2 && !dusk) { dusk = true; kit.dim(0.88, 1, '#ffe2c4'); }
      if (s.pull.no === 3 && !spot) {
        spot = true; kit.dim(0.74, 1, '#ffd8c0');
        for (const q of [-1, 1]) kit.beam({ from: [q * 8, 12, 5], to: [q * (FIRST + GAP), 0, ROPE_Z], r: 3, width: 0.4, color: '#fff0c8', power: 0.55 });
      }
      if (act === 'pull') x = damp(x, s.pull.phase === 'ready' ? 0 : s.rope.x, 16, dt);
      else x = damp(x, 0, 2.2, dt);
      if (release > 0 && (release -= dt) <= 0) { held = false; cx = 0; zoom = 1; }
      pluck = damp(pluck, 0, 6, dt); thump = damp(thump, 0, 9, dt); flash = damp(flash, 0, 5, dt); sneeze = Math.max(0, sneeze - dt); burp = Math.max(0, burp - dt);
      slack = damp(slack, act === 'pull' ? 0 : 1, act === 'pull' ? 6 : 9, dt);
      const danger = Math.abs(x), trap = !!s.trap;

      // ---- The rope and its hoops ----
      rope.g.position.x = x * TRAVEL;
      rope.bend((q) => {
        const over = Math.max(0, Math.abs(q) - last), taut = ROPE_Y - over ** 1.4 * 0.62 + Math.sin(q * 2.4 - t * 34) * 0.07 * pluck * Math.max(0, 1 - Math.abs(q) / 7);
        const w = q + x * TRAVEL, loose = Math.abs(w) < EDGE ? -0.5 * Math.cos((w / EDGE) * Math.PI / 2) + 0.12 : 0.14 + Math.sin(q * 1.7) * 0.02;
        return Math.max(taut, 0.13) * (1 - slack) + loose * slack;
      });
      knot.g.visible = act === 'pull';
      knot.g.position.set(x * TRAVEL, ROPE_Y + Math.sin(-t * 34) * 0.07 * pluck, ROPE_Z + 0.3);
      knot.g.scale.setScalar((1 + thump * 0.28) * (1 - slack));
      knot.g.rotation.z = -x * 1.2 + Math.sin(t * 1.4) * 0.05;
      knot.face.material = kit.mat(trap ? '#d8433f' : flash > 0.35 ? '#fff6cf' : '#ffd45c');
      if (act === 'pull') {
        const c = v.project(knot.g.position), unit = v.project({ x: knot.g.position.x, y: knot.g.position.y + 1, z: knot.g.position.z }), px = Math.abs(unit.y - c.y);
        for (const p of s.pulses) {
          const left = p.t - v.time;
          if (left > LEAD || left < -0.04) continue;
          const bad = s.trap && p.t >= s.trap[0] && p.t <= s.trap[1], grow = Math.min(1, (LEAD - left) / 0.35);
          hoop(v.g, c.x, c.y, px * (TARGET + (Math.max(0, left) / LEAD) * 2.5), (p.gold ? 20 : 13) * (0.5 + grow * 0.5), bad ? '#ff5a4a' : p.gold ? '#ffc52e' : '#fff6df', grow);
        }
      }

      const mash = act === 'pull' && !!s.mash && v.time >= s.mash[0];
      if (mash && Math.floor(v.time / BEAT) !== lastTap) {
        lastTap = Math.floor(v.time / BEAT); thump = 1;
        const q = v.project(knot.g.position); v.fx.text(q.x, q.y + 200, 'TAP!', { color: lastTap % 2 ? '#ffd45c' : '#fff6df', size: 120, life: 0.42 });
      }

      // ---- The monster ----
      chew = Math.max(0, chew - dt); gape = Math.max(0, gape - dt);
      look.x = pulling ? clamp(-Math.sign(x) * Math.min(1, danger * 1.5) + Math.sin(t * 0.9) * 0.15, -1, 1) : Math.sin(t * 0.8) * 0.4;
      look.y = 0; look.lid = 0.16; look.brow = danger * 0.6; look.nod = 0; look.nose = 0;
      look.open = 0.1 + danger * 0.42 + thump * 0.08;
      if (trap) { look.open = 0.5; look.lid = 0.75; look.brow = -1; look.nose = 1; look.nod = -0.9 - Math.sin(t * 30) * 0.05; look.x = 0; }
      if (sneeze > 0) { look.open = 1; look.lid = 1; look.brow = 0.9; look.nod = 1.2; look.nose = 0; look.x = 0; }
      if (act === 'eat') {
        look.x = 0; look.brow = 0.3;
        if (gape > 0) { look.open = 1; look.nod = 0.15; look.lid = 0; } else if (chew > 0) { look.open = 0.13 + 0.13 * Math.sin(t * 19); look.lid = 0.9; look.brow = -0.3; } else { look.open = 0.03; look.lid = 0.55; }
      }
      if (burp > 0) { look.x = 0; look.open = 0.95; look.lid = 1; look.nod = 0.5; }
      if (act === 'over') { look.x = 0; look.y = 0.8; look.open = 0.6; look.lid = 0.1; look.brow = -0.6; look.nod = 0; }
      monster.update(look, t, song, dt);
      set.update(t, song, dt, clamp((t - 0.2) / 1.1, 0.05, 1) ** 0.6);

      // ---- The teams ----
      for (const a of actors) {
        const rig = a.rig, g = rig.group;
        if (a.fly) {
          if (!flight(a, dt)) { rig.play('skydive'); rig.mood('shock'); continue; }
          const end = a.fly.end; a.fly = null; g.rotation.z = 0;
          if (end === 'eaten') { a.at = 'eaten'; g.visible = false; monster.jolt(0.5); } else if (end === 'back') { a.at = 'rope'; rig.squash(0.8); a.miss = 0.9; } else { a.at = end; rig.squash(0.7); monster.jolt(0.35); }
        }
        if (a.at === 'eaten') continue;
        if (a.at === 'perch') { rig.play(a.place % 2 ? 'cheer' : 'armsup'); rig.mood('happy'); g.rotation.y = 0; g.position.y = slope(g.position.x) + monster.head.parent!.position.y; continue; }
        if (a.at === 'plate') { rig.play('sit'); rig.mood(a.place % 2 ? 'sad' : 'angry'); continue; }
        rest(a, dt);
        const c = s.crew[a.n]!, losing = (a.team ? -x : x);
        if (act !== 'pull') { rig.play(a.place % 2 ? 'cheer' : 'armsup'); rig.mood('happy'); g.rotation.y = -a.s * 0.45; g.position.y = Math.abs(Math.sin(t * 7 + a.n)) * 0.22; continue; }
        if (c.st === 'slip') { rig.play('sit'); rig.mood('dead'); g.rotation.y = -a.s * 0.6; continue; }
        if (trap && pulling) { rig.play('crouchwide'); rig.mood('shock'); rig.look(-a.s * 0.4, 0.5); continue; }
        if (!pulling && a.miss > 0) { rig.play('dizzy'); rig.mood('dead'); continue; }
        rig.play('tug', { speed: pulling ? 0.75 : 0.45 });
        rig.mood(losing > 0.55 ? 'shock' : a.miss > 0 ? 'sad' : losing < -0.45 ? 'happy' : 'angry');
        rig.look(0, 0);
        // Heels ploughing through the felt.
        if (Math.abs(s.rope.x - x) > 0.05 && losing > 0 && v.rng.chance(dt * 5)) kit.fx.dust({ x: g.position.x - a.s * 0.3, y: 0.05, z: g.position.z }, { n: 2, color: '#fff1d6', size: 0.13 });
      }

      // ---- Name tags ----
      if (act === 'pull') for (const a of actors) if (!a.fly) v.tag3(a.id, { x: a.rig.group.position.x, y: (big > 2 && a.place % 2 ? -1.28 : -0.72), z: set.front + 0.3 }, { size: 30, text: label.get(a.id), fixed: true });
      if (act === 'over') for (const a of actors) if (a.at === 'perch') { const p = a.rig.group.position; v.tag3(a.id, { x: p.x, y: p.y + CHAMP + 0.1, z: p.z }, { size: 34 }); }

      tense = damp(tense, pulling ? danger : 0, 3, dt); cx = damp(cx, x * (big > 3 ? 0.6 : 0.35), 3, dt); zoom = damp(zoom, 1 - tense * (big > 3 ? 0.02 : 0.06), 3, dt);
      if (!held) kit.cam.set([cx * 0.7, LOOK + 2.4, DIST * zoom + ROPE_Z], [cx, LOOK, 0], 36);
    },

    event(name, d, s) {
      const a = byId.get(d?.id);
      switch (name) {
        case 'count': thump = 0.6; break;
        case 'pulse': thump = 1; kit.fx.ring({ x: knot.g.position.x, y: 0.02, z: ROPE_Z }, { color: d.gold ? '#ffd45c' : '#fff1d6', to: 1.6, life: 0.3, width: 0.12 }); break;
        case 'heave': {
          if (d.g === 0) { a!.miss = 0.35; a!.kick = -0.35; break; }
          a!.kick = d.g === 3 ? 1.1 : d.g === 2 ? 0.7 : 0.45; pluck = Math.min(1.4, pluck + (d.g === 3 ? 0.6 : 0.3)); flash = d.g === 3 ? 1 : 0.5;
          a!.rig.play('tug', { restart: true, speed: 1.5 }); a!.rig.squash(d.g === 3 ? -0.5 : -0.25);
          if (d.g === 3) { say(a!, 'PERFECT', '#ffe07a', big > 3 ? 32 : 40); kit.fx.burst({ x: a!.rig.group.position.x, y: ROPE_Y, z: ROPE_Z + 0.4 }, { n: 5, kind: 'star', color: ['#ffd45c', '#fff6df'], speed: 4, size: 0.16 }); } else if (d.g === 2) say(a!, d.late ? 'late' : 'early', '#ffffff', big > 3 ? 31 : 36);
          break;
        }
        case 'sync': {
          const q = v.project({ x: (d.team ? 1 : -1) * (FIRST + GAP * (v.teams[d.team]!.length - 1) / 2) + x * TRAVEL, y: TALL + 1.75, z: ROPE_Z });
          v.fx.text(q.x, Math.max(190, q.y), 'HEAVE!', { color: d.gold ? '#ffd45c' : colors[d.team as 0 | 1], size: d.gold ? 110 : 84, life: 0.7 });
          if (d.gold) kit.cam.shake(0.3, 0.25);
          break;
        }
        case 'miss': for (const id of d.ids) byId.get(id)!.miss = 0.5; break;
        case 'slip': a!.hop = 0.3; a!.rig.squash(0.6); a!.rig.flash(0.1); say(a!, 'SLIPPED!', '#ff8a7a', 46); kit.fx.burst({ x: a!.rig.group.position.x, y: 0.3, z: a!.home.z }, { n: 8, kind: 'smoke', color: '#fff1d6', speed: 2.5, size: 0.3 }); break;
        case 'inhale': { const q = v.project({ x: 0, y: 4.9, z: -1 }); v.fx.text(q.x, Math.max(230, q.y), 'AAAH...  HANDS OFF!', { color: '#ff8a7a', size: 88, life: 1.7 }); break; }
        case 'sneeze': {
          sneeze = 0.45; set.gust(1.3); monster.jolt(0.6);
          const q = v.project({ x: 0, y: 4.9, z: -1 }); v.fx.text(q.x, Math.max(230, q.y), 'TCHOOO!', { color: '#d8ff8a', size: 120, life: 0.9 });
          kit.fx.burst({ x: 0, y: 1.8, z: 0.8 }, { n: v.quality === 'high' ? 40 : 18, kind: 'drop', color: ['#c9f08a', '#e8ffd0'], speed: 11, size: 0.24 });
          kit.fx.burst({ x: 0, y: 1.8, z: 0.8 }, { n: 24, kind: 'confetti', color: ['#c9f08a', '#fff6df', '#8fd46a'], speed: 12, size: 0.3 });
          kit.cam.shake(0.7, 0.5); v.fx.hitstop(0.06);
          for (const q2 of actors) { q2.kick = 0.9; q2.rig.squash(0.35); }
          break;
        }
        case 'hungry': {
          const q = v.project({ x: 0, y: 4.9, z: -1 }); v.fx.text(q.x, Math.max(230, q.y), "I'M HUNGRY!", { color: '#ffb27a', size: 100, life: 0.9 });
          monster.jolt(0.7); kit.cam.shake(0.4, 0.4);
          break;
        }
        case 'eat': {
          act = 'eat'; held = true; x = s.rope.x || x;
          const lunch = actors.filter((q) => q.team === d.team).sort((p, q) => p.place - q.place);
          lunch.forEach((q, i) => { q.fly = { t: -i * 0.2, sec: 0.62, from: q.rig.group.position.clone(), to: mouth.clone(), high: 2.4 + i * 0.25, s0: 1, s1: 0.5, end: 'eaten' }; });
          gape = 0.62 + (lunch.length - 1) * 0.2; chew = gape + 1.0;
          kit.cam.to(MEAL[0], MEAL[1], 0.8, 36); kit.cam.shake(0.5, 0.4); v.fx.hitstop(0.08);
          break;
        }
        case 'burp': {
          burp = 0.7; monster.jolt(0.8); set.gust(0.6);
          const q = v.project({ x: d.team ? 4 : -4, y: 3.7, z: 0.6 }); v.fx.text(q.x, q.y, 'BUUURP', /* to the side that is still empty, clear of the best face in the theatre */ { color: '#ffd45c', size: 100, life: 0.9 });
          kit.fx.burst({ x: 0, y: 1.8, z: 0.6 }, { n: 26, kind: 'confetti', color: ['#c9f08a', '#fff6df', colors[d.team as 0 | 1]], speed: 9, size: 0.26 });
          const back = actors.filter((p) => p.team === d.team).sort((p, r) => r.place - p.place);
          x = 0;
          back.forEach((p, i) => { p.at = 'rope'; p.fly = { t: -0.05 - i * 0.1, sec: 0.6, from: mouth.clone(), to: p.home.clone(), high: 2.6, s0: 0.5, s1: 1, end: 'back' }; });
          kit.cam.to([0, LOOK + 2.4, DIST + ROPE_Z], [0, LOOK, 0], 0.8, 36);
          act = 'pull'; release = 0.85;
          break;
        }
        case 'finish': finish(d.winner); break;
      }
    },
  };
});
