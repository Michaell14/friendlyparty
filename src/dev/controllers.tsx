/**
 * Gallery of every controller, with a fake network that shows what would be sent.
 *   /dev/controllers.html                      all presets in phone frames plus a live log (&land=1 for landscape, &only=pad)
 *   /dev/controllers.html?kind=pad&v=1         one preset, filling the window (&w=375&h=667 for a fixed size)
 *     &slot=3  another player colour   &strip=1  the laptop strip   &time=8  seconds until the deadline
 *     &easy=1  easy controls           &left=1   stick on the right
 * Single views expose window.fp: { sent, set(spec), specs } for automated checks.
 */
import '@/styles/fonts.css';
import '@/styles/base.css';
import { signal } from '@preact/signals';
import { render } from 'preact';
import { Controller, easy, keyHints, leftHanded, PadStrip } from '@/controller';
import { ICON_NAMES } from '@/controller/icons';
import { controller, joinParty } from '@/engine/net';
import { PLAYER_COLORS, type RoomPlayer } from '@/shared/protocol';
import type { ControllerKind, ControllerSpec, Stroke } from '@/shared/types';
import { ROSTER } from '@/characters/roster';

const TOAST = [180, 220, 320, 120, 500, 180, 680, 120, 820, 220, 830, 420, 780, 560, 790, 860, 210, 860, 220, 560, 170, 420];
const PEANUT = [120, 520, 160, 330, 300, 250, 450, 320, 560, 340, 690, 250, 850, 330, 900, 520, 840, 700, 700, 760, 560, 660, 450, 660, 300, 760, 160, 690];
const face = (i: number, sub?: string) => ({ id: `p${i}`, label: ROSTER[i]!.name, char: ROSTER[i]!.id, color: PLAYER_COLORS[i]!.color, sub });

/** A cactus in a hat, more or less. */
const DOODLE: Stroke[] = [{ c: '#35d07f', w: 46, p: [500, 860, 500, 380] }, { c: '#35d07f', w: 46, p: [500, 640, 340, 640, 330, 480] }, { c: '#35d07f', w: 46, p: [500, 560, 660, 560, 670, 420] }, { c: '#8a5a33', w: 46, p: [330, 330, 670, 330] }, { c: '#8a5a33', w: 46, p: [420, 290, 430, 190, 570, 190, 580, 290] }, { c: '#17122b', w: 20, p: [470, 430, 472, 432] }, { c: '#17122b', w: 20, p: [535, 430, 537, 432] }, { c: '#17122b', w: 9, p: [460, 490, 500, 515, 540, 490] }, { c: '#ff8b2b', w: 46, p: [380, 870, 620, 870] }];

const SPECS: { [K in ControllerKind]: Extract<ControllerSpec, { kind: K }>[] } = {
  pad: [
    { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP' }] },
    { kind: 'pad', stick: true, title: 'Rocket Boots', note: 'You play up front', buttons: [{ id: 'a', label: 'KICK', icon: 'kick' }, { id: 'b', label: 'DASH', icon: 'dash', cooldown: 0.5, disabled: true }] },
    { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'DRIFT' }, { id: 'b', label: 'ITEM', icon: 'rocket' }, { id: 'c', label: 'HORN' }] },
    { kind: 'pad', stick: 'aim', title: 'You are the boss', buttons: [{ id: 'a', label: 'FAN' }, { id: 'b', label: 'SPIRAL' }, { id: 'c', label: 'WALL', disabled: true, cooldown: 0.75 }, { id: 'd', label: 'LASER' }], secret: { label: 'Your secret order', text: 'Aim for the lime one first' } },
    { kind: 'pad', title: 'Run!', buttons: [{ id: 'a', label: 'LEFT' }, { id: 'b', label: 'RIGHT' }, { id: 'c', label: 'JUMP', icon: 'jump' }] },
    { kind: 'pad', buttons: [{ id: 'a', label: 'STOMP' }, { id: 'b', label: 'CLAP' }, { id: 'c', label: 'SPIN' }, { id: 'd', label: 'BOW' }] },
    { kind: 'pad', stick: 'y', buttons: [{ id: 'a', label: 'PARRY', icon: 'shield' }, { id: 'b', label: 'LONG LABEL' }] },
    { kind: 'pad', stick: true, note: 'Find yourself in the crowd', buttons: [] },
    { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'THROW', press: 'hold' }, { id: 'b', label: 'DUCK', press: 'hold' }] },
    { kind: 'pad', buttons: [{ id: 'a', label: 'Left', icon: 'left', press: 'mash' }, { id: 'b', label: 'Right', icon: 'right', press: 'mash' }, { id: 'c', label: 'Jump', icon: 'jump' }] },
  ],
  tap: [{ kind: 'tap', label: 'DRAW!', note: 'Wait for the bell' }, { kind: 'tap', label: 'FLAP', icon: 'up', endsAt: 30 }, { kind: 'tap', label: 'CHOMP', disabled: true }, { kind: 'tap', label: 'REEL!', icon: 'fish', press: 'mash' }],
  alternate: [{ kind: 'alternate', left: 'LEFT', right: 'RIGHT', title: 'Sprint!' }],
  choice: [
    { kind: 'choice', prompt: 'Which planet spins the wrong way round?', options: ['Venus', 'Neptune', 'Mars', 'The one with the rings'].map((label, i) => ({ id: 'abcd'[i]!, label })), endsAt: 14 },
    { kind: 'choice', prompt: 'Deeper into the dungeon?', options: [{ id: 'on', label: 'Deeper', icon: 'down', sub: '12 gems so far' }, { id: 'home', label: 'Run home', icon: 'home', sub: 'Keep what you have' }], endsAt: 9 },
    { kind: 'choice', title: 'Who is the impostor?', options: [0, 1, 2, 3, 4, 5].map((i) => face(i)), changeable: true, clearable: true, endsAt: 30 },
    { kind: 'choice', prompt: 'Mark what sounds shaky', layout: 'list', multi: 4, live: true, options: ['What did you eat?', 'Who drove?', 'Which animal was awake?', 'What was the weather like?', 'Who lost the map?', 'What did it cost?', 'Who sang?', 'When did you leave?'].map((label, i) => ({ id: `${i}`, label })), endsAt: 30 },
    { kind: 'choice', title: 'Your dial', prompt: 'Set it to what the others shout', layout: 'big', changeable: true, picked: ['2'], options: ['1', '2', '3', '4', '5', '6', '7', '8'].map((label) => ({ id: label, label })) },
    { kind: 'choice', prompt: 'Pick up to three toppings', multi: 3, options: ['Pineapple', 'Socks', 'Regret', 'Glitter', 'Olives', 'More regret'].map((label) => ({ id: label, label })) },
    { kind: 'choice', title: 'Pick a chest', layout: 'grid', options: [{ id: 'a', label: '5 coins', icon: 'chest' }, { id: 'b', label: '3 coins', icon: 'chest' }, { id: 'c', label: '???', icon: 'question' }, { id: 'd', label: 'Cursed', icon: 'skull', disabled: true }] },
    { kind: 'choice', prompt: 'Which one is real?', layout: 'list', options: Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, label: ['Man arrested for impersonating a lamp', 'Town elects goose', 'Scientists discover that naps are good', 'Local pie declared too round'][i % 4]!, sub: i % 3 ? undefined : 'Written in a hurry' })) },
    { kind: 'choice', prompt: 'Truth or lie?', picked: ['t'], options: [{ id: 't', label: 'Truth', color: '#35d07f' }, { id: 'l', label: 'Lie', color: '#ff4438' }] },
  ],
  text: [
    { kind: 'text', prompt: 'Finish the headline: “Mayor apologises after ______ found in town fountain”', maxLen: 40, endsAt: 60 },
    { kind: 'text', prompt: 'What is it?', maxLen: 24, rapid: true, placeholder: 'Guess fast', feedback: { ok: false, text: 'So close!' } },
    { kind: 'text', prompt: 'How many bones does a shark have?', maxLen: 9, numeric: true, submitLabel: 'Lock in' },
    { kind: 'text', prompt: 'What is this?', maxLen: 48, placeholder: 'a ... with a ...', submitLabel: 'Post it', endsAt: 30, picture: DOODLE },
    { kind: 'text', title: 'Prompt 1 of 2', prompt: 'The worst thing to say at a wedding', maxLen: 80, note: 'Make the others laugh.' },
  ],
  draw: [
    { kind: 'draw', prompt: 'A haunted sandwich', endsAt: 60 },
    { kind: 'draw', prompt: 'Draw: volcano', live: true, colors: ['#f4f4ee', '#ffe08a', '#ff9db0', '#9ad8ff', '#a8e6a1'], under: [{ c: '#f4f4ee', w: 20, p: [200, 800, 500, 300, 800, 800] }] },
    { kind: 'draw', prompt: 'Now add one thing', maxStrokes: 4, under: DOODLE, skip: 'Nothing to add' },
  ],
  slider: [
    { kind: 'slider', prompt: 'How many sheep?', min: 0, max: 60, endsAt: 20 },
    { kind: 'slider', prompt: 'Where is “lukewarm soup”?', min: 0, max: 100, left: 'Terrible breakfast', right: 'Perfect breakfast', live: true },
    { kind: 'slider', title: 'Your bet', min: 0, max: 5, step: 0.5, unit: 'kg', value: 2 },
  ],
  swipe: [{ kind: 'swipe', label: 'Copy the puppet' }, { kind: 'swipe', title: 'Pick a pane', dirs: ['left', 'right'], labels: { left: 'Left pane', right: 'Right pane' } }, { kind: 'swipe', labels: { up: 'Star', down: 'Crouch', left: 'Lean left', right: 'Lean right' } }, { kind: 'swipe', labels: { up: 'Star', down: 'Crouch', left: 'Lean left', right: 'Lean right' }, rest: 'STAND' }, { kind: 'swipe', dirs: ['left', 'right'], labels: { left: 'Nope', right: 'Yes' }, rest: 'UNDO', note: 'Swipe the picture away' }],
  sling: [{ kind: 'sling' }, { kind: 'sling', mode: 'up', title: 'Fire at will', label: 'Pull down and let go' }, { kind: 'sling', disabled: true }, { kind: 'sling', disabled: true, wait: 'Next hole soon' }],
  cut: [{ kind: 'cut', prompt: 'Cut it exactly in half', shape: TOAST, endsAt: 20 }, { kind: 'cut', prompt: 'One eye on each side', shape: PEANUT }],
  pin: [{ kind: 'pin', prompt: 'Where is Machu Picchu?', picture: 'world', aspect: 2, endsAt: 30 }, { kind: 'pin', prompt: 'Where is the treasure?', picture: 'grid', aspect: 1.4 }],
  order: [{ kind: 'order', prompt: 'Oldest first', items: ['The fork', 'Sliced bread', 'The pyramids', 'Elevator music', 'Socks with sandals'].map((label) => ({ id: label, label })), endsAt: 30 }],
  lanes: [{ kind: 'lanes', lanes: [{ label: 'Clap', color: '#ffd60a' }, { label: 'Hop', color: '#12d6df' }, { label: 'Spin', color: '#f53d9b' }, { label: 'Bow', color: '#35d07f' }] }, { kind: 'lanes', title: 'Three lanes', lanes: [{ label: '1', color: '#ff4438' }, { label: '2', color: '#ffd60a' }, { label: '3', color: '#3d5bff' }] }],
  tilt: [{ kind: 'tilt', label: 'Roll', title: 'Roll to the goal' }, { kind: 'tilt', buttons: [{ id: 'a', label: 'BOOST' }] }],
  shake: [{ kind: 'shake', label: 'Shake the bottle', note: 'Stop before it pops' }],
  info: [
    { kind: 'info', title: 'Eyes up', body: 'Three others are still writing. Judge them silently.' },
    { kind: 'info', tone: 'good', icon: 'crown', title: 'You made it', body: 'First to the diamond.' },
    { kind: 'info', tone: 'bad', icon: 'skull', title: 'Flattened', body: 'Back in three seconds.' },
    { kind: 'info', tone: 'secret', icon: 'mask', title: 'You are the impostor', body: 'Everyone else got a different question. Blend in.', note: 'Hide your screen.' },
  ],
};

const q = new URLSearchParams(location.search);
const kind = q.get('kind') as ControllerKind | null;
const slot = Number(q.get('slot') ?? 1);
if (q.has('easy')) easy.value = true;
if (q.has('left')) leftHanded.value = true;
const player: RoomPlayer = { id: 'p1', name: 'Priya', char: ROSTER[slot % ROSTER.length]!.id, color: PLAYER_COLORS[slot]!.color, shape: PLAYER_COLORS[slot]!.shape, slot, bot: false, connected: true, entered: true, ready: true, score: 0, wins: 0, rank: 1, prevRank: 1, gained: 0 };

/* ------------------------------------------------------------- one controller */

function single(kind: ControllerKind) {
  const sent: any[] = [];
  /** Stands in for the server connection; answers just enough for net.ts to consider itself online. */
  class Socket {
    static OPEN = 1;
    readyState = 1;
    onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: () => void;
    constructor() { setTimeout(() => this.onopen?.(), 0); }
    send(text: string) {
      const m = JSON.parse(text);
      if (m.t === 'hello') this.onmessage?.({ data: JSON.stringify({ t: 'welcome', code: 'TEST', you: 'p1', token: null, now: Date.now() }) });
      else if (m.t === 'ping') this.onmessage?.({ data: JSON.stringify({ t: 'pong', c: m.c, s: Date.now() }) });
      else { sent.push({ ...m, ms: Math.round(performance.now()), bytes: text.length }); parent.postMessage({ fp: `${kind}${q.get('v') ?? ''}`, m }, '*'); }
    }
    close() { this.readyState = 3; this.onclose?.(); }
  }
  (window as any).WebSocket = Socket;
  joinParty('TEST', false);

  const first = SPECS[kind][Number(q.get('v') ?? 0)] ?? SPECS[kind][0]!;
  const now = signal<ControllerSpec>(q.has('time') ? { ...first, endsAt: Number(q.get('time')) } : first);
  const at = signal(performance.now());
  controller.value = { spec: now.value, time: 0, at: at.value };
  (window as any).fp = { sent, specs: SPECS, icons: ICON_NAMES, set(s: ControllerSpec, time?: number) { now.value = s; if (time !== undefined) at.value = performance.now() - time * 1000; }, get: () => now.value, hints: () => keyHints(now.value) };

  const View = () => (q.has('strip')
    ? <div class="one-strip" style={{ background: player.color }}><PadStrip spec={now.value} player={player} /></div>
    : (
      <div class="one" style={{ background: player.color, width: q.has('w') ? `${q.get('w')}px` : '100%', height: q.has('h') ? `${q.get('h')}px` : '100%' }}>
        <div class="one-bar">{player.name}</div>
        <div class="one-main"><Controller spec={now.value} time={0} at={at.value} player={player} /></div>
      </div>
    ));
  render(<View />, document.getElementById('app')!);
}

/* ------------------------------------------------------------- gallery */

function gallery() {
  const log = signal<{ n: number; from: string; text: string }[]>([]);
  let n = 0;
  addEventListener('message', (e) => { if (e.data?.fp) log.value = [{ n: ++n, from: e.data.fp, text: JSON.stringify(e.data.m.t === 'act' ? e.data.m.act : { x: e.data.m.x, y: e.data.m.y, b: e.data.m.b }) }, ...log.value.slice(0, 79)]; });
  const land = q.has('land'), w = land ? 640 : 340, h = land ? 330 : 620;
  const items = (Object.keys(SPECS) as ControllerKind[]).filter((k) => !q.get('only') || k === q.get('only')).flatMap((k) => SPECS[k].map((_, v) => ({ k, v })));
  const Page = () => (
    <div class="g">
      <h1>Controllers</h1>
      <p>Touch, mouse or keyboard; click a frame first to give it the keys. <a href={land ? '?' : '?land=1'}>{land ? 'Portrait' : 'Landscape'}</a></p>
      <div class="g-list">
        {items.map(({ k, v }, i) => <div class="g-item" key={`${k}${v}`}><p><a href={`?kind=${k}&v=${v}`}>{k} {v}</a></p><iframe loading="lazy" title={`${k} ${v}`} width={w} height={h} src={`?kind=${k}&v=${v}&slot=${i % 8}`} /></div>)}
      </div>
      <div class="g-log" role="log">{log.value.map((l) => <div key={l.n}><b>{l.from}</b> {l.text}</div>)}</div>
    </div>
  );
  render(<Page />, document.getElementById('app')!);
}

if (kind && SPECS[kind]) single(kind); else gallery();
