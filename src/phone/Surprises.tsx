/**
 * The phone's side of the surprises (rules: shared/surprises.ts, overview: docs/SURPRISES.md). Loaded on its own.
 * Everything here is worked out from the room state and the private note, so a reload in the middle looks the same.
 */
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Mood, Pose } from '@/characters/paint';
import { listen, type KeyUser } from '@/controller/keyboard';
import { fits } from '@/controller/words';
import { audio } from '@/engine/audio';
import { hasKeys } from '@/engine/device';
import { controller, me, note, shell, ui, vibrate } from '@/engine/net';
import type { RoomPlayer } from '@/shared/protocol';
import { WORTH, type Duel, type DuelChoice, type Mission } from '@/shared/surprises';
import { Skull } from '@/shell/parts/Skull';
import { Shape, TimeBar } from '@/ui/bits';
import { Figure } from '@/ui/Portrait';
import { Icon } from './icons';
import { Clock, duelToldAt, HasPicture, Motif, press, Reactions, Star, useMoments, useReacting, useWatch } from './parts';
import './surprises.css';

/** Like the one of the controllers, which would come along with all their keys and sticks. */
function useKeys(down: KeyUser['down']) {
  const user = useRef<KeyUser>({ down });
  user.current = { down: (code, e) => { const used = down(code, e); if (used && !e.repeat) audio.unlock(); return used; } };
  useEffect(() => listen(user), []);
}
/** "Tap to read" is for a finger. */
const said = (text: string) => fits(text, { keys: hasKeys(), picture: false });

const Art = ({ children, class: cls = '' }: { children: ComponentChildren; class?: string }) => <svg class={`rm-art ${cls}`} viewBox="0 0 64 64" aria-hidden="true">{children}</svg>;
const ART = {
  safe: <Art><path class="l" d="M32 32v17a6.500 6.500 0 0 0 13 0" /><path class="w" d="M32 7v5" /><path class="t" d="M6 35a26 24 0 0 1 52 0q-6.500-7-13 0-6.500-7-13 0-6.500-7-13 0-6.500-7-13 0z" /><path class="w" d="M19 35q0-15 13-24 13 9 13 24-6.500-7-13 0-6.500-7-13 0z" /></Art>,
  all: <Art>{[46, 35, 24].map((y, i) => <g key={y}><path class={i % 2 ? 'w' : 'y'} d={`M${9 + i * 2} ${y}v7a21 8 0 0 0 42 0v-7z`} /><path class="n" d={`M${19 + i * 2} ${y + 7}v7M${30 + i * 2} ${y + 8}v7M${41 + i * 2} ${y + 7}v7`} /><ellipse class={i % 2 ? 'w' : 'y'} cx={30 + i * 2} cy={y} rx="21" ry="8" /></g>)}<path class="n" d="M34 20l-4 4 4 4 4-4z" /></Art>,
  split: <Art><path class="y" d="M28 9a23 23 0 0 0 0 46l-4-12 7-8-7-9z" /><path class="y" d="M38 9a23 23 0 0 1 0 46l-4-12 7-8-7-9z" /><path class="s" d="M14 24a16 16 0 0 0 0 16M52 24a16 16 0 0 1 0 16" /></Art>,
  steal: <Art><path class="k" d="M5 27l-3 14M59 27l3 14" /><path class="k" d="M4 24q28-11 56 0 3 21-13 23-9 1-15-9-6 10-15 9Q1 45 4 24z" /><path class="e" d="M13 32q8-6 15 3-8 7-15-3zM51 32q-8-6-15 3 8 7 15-3z" /><circle class="p" cx="23" cy="34" r="2.200" /><circle class="p" cx="43" cy="34" r="2.200" /></Art>,
};

/* ------------------------------------------------------------------ a choice that matters */

interface Option<T> { v: T; name: string; text: string; color: string; art: ComponentChildren }
/** Two big keys. Nothing is final: the last one pressed counts until the time is up. */
function Fates<T extends string>({ label, options, value, pick }: { label: string; options: [Option<T>, Option<T>]; value: T | null; pick: (v: T) => void }) {
  const [want, setWant] = useState<T | null>(null), known = note.value, keys = useContext(HasPicture) && hasKeys();
  // Shown at once; whatever the server says next is the truth.
  useEffect(() => setWant(null), [known]);
  const on = want ?? value;
  const choose = (v: T) => { if (v === on) return; setWant(v); pick(v); };
  useKeys((code, e) => {
    const i = keys && !shell.peek()!.paused ? ['Digit1', 'Digit2'].indexOf(code.replace('Numpad', 'Digit')) : -1;
    if (i < 0) return false;
    if (!e.repeat) press(() => choose(options[i]!.v), 'ui_lock')();
    return true;
  });
  return (
    <div class={`rm-fates${on ? ' has-pick' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button type="button" role="radio" key={o.v} aria-checked={on === o.v} class={`rm-fate${on === o.v ? ' is-on' : ''}`} style={{ '--c': o.color }} onClick={press(() => choose(o.v), 'ui_lock')}>
          <span class="rm-fate-face">{o.art}<b class="display">{o.name}</b><span>{o.text}</span>{keys && <kbd>{i + 1}</kbd>}</span>
          {on === o.v && <i class="rm-fate-ok"><Icon name="check" /></i>}
        </button>
      ))}
    </div>
  );
}

/** All in: stands where the ready key would be, and choosing means ready. */
export function Bets({ sides }: { sides: boolean }) {
  const bet = note.value.bet, m = me.value!;
  return (
    <>
      <Fates label="Play safe or go all in" value={bet} pick={(v) => ui({ a: 'bet', v })} options={[
        { v: 'safe', name: 'Play safe', text: 'Points as usual.', color: 'var(--phosphor)', art: ART.safe },
        { v: 'all', name: 'All in', text: sides ? 'Win: double. Lose: half.' : 'Top half: double. The rest: half.', color: 'var(--magenta)', art: ART.all },
      ]} />
      <p class="rm-fate-note" role="status">{bet && m.ready ? 'Ready. You can still change your mind.' : 'Pick one and you are ready.'}</p>
    </>
  );
}

/* ------------------------------------------------------------------ secret mission */

const OPEN_MS = 7000;
/** Covered until tapped and covered again soon after: the neighbours have eyes. */
export function MissionCard({ m }: { m: Mission }) {
  const [open, setOpen] = useState(false), [read, setRead] = useState(false), timer = useRef(0);
  const hide = () => { clearTimeout(timer.current); setOpen(false); };
  const flip = () => {
    audio.unlock(); audio.sfx(open ? 'card' : 'peel'); vibrate([12]);
    if (open) { hide(); return; }
    setOpen(true); setRead(true); timer.current = window.setTimeout(hide, OPEN_MS);
  };
  useEffect(() => {
    // A phone that is put away or handed round shows nothing.
    const away = () => { if (document.hidden) hide(); };
    document.addEventListener('visibilitychange', away);
    return () => { clearTimeout(timer.current); document.removeEventListener('visibilitychange', away); };
  }, []);
  return (
    <button type="button" class={`rm-mission${open ? ' is-open' : ''}`} aria-expanded={open} aria-label={open ? undefined : `Secret mission, plus ${m.points} points. ${said('Tap to read it.')}`} onClick={flip}>
      <span class="rm-mission-in" aria-live="polite">
        <span class={open ? '' : 'is-hushed'}><b class="display">{m.title}</b><span>{m.text}</span></span><i class={`display${open ? '' : ' is-hushed'}`}>+{m.points}</i>
        {open && <span class="rm-mission-time" aria-hidden="true"><i /></span>}
      </span>
      <span class="rm-mission-cover" aria-hidden="true"><Icon name="mask" /><span><b class="display">Secret mission</b><small>{read ? said('Tap to read it again.') : <>{said('Tap to read.')}<span> Let nobody see.</span></>}</small></span></span>
    </button>
  );
}

/* ------------------------------------------------------------------ pirate broadcast */

/** Loose dashes, like a set without a signal. Painted once; the page only shifts it now and then. */
let snow = '';
function staticTile(): string {
  if (snow) return snow;
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 220;
  for (let y = 4; y < 220; y += 8) for (let x = -20 + Math.random() * 40; x < 220;) {
    const w = 8 + Math.random() * 46, kind = Math.random();
    if (kind < 0.62) { g.fillStyle = kind < 0.34 ? '#17122b' : kind < 0.55 ? '#3a3160' : '#5a4f86'; for (const dx of [-220, 0, 220]) { g.beginPath(); g.roundRect(x + dx, y - 2.5, w, 5, 2.5); g.fill(); } }
    x += w + 6 + Math.random() * 14;
  }
  return (snow = `url(${c.toDataURL()})`);
}

export function Pirate({ children }: { children?: ComponentChildren }) {
  const s = shell.value!;
  return (
    <div class="rm-pirate">
      <div class="rm-static rm-motif" aria-hidden="true"><i style={{ backgroundImage: staticTile() }} /></div>
      <div class="rm-pirate-art" aria-hidden="true">
        <Skull />
      </div>
      <div class="rm-pirate-text" role="status">
        <h1 class="display"><span>This is our</span> <span>channel now</span></h1>
        <p>No title. No rules. Work it out as you play.</p>
        <p class="rm-double display">Double points</p>
      </div>
      {children}
      <div class="rm-pirate-end">
        <p>Nothing to press. It starts by itself.</p>
        <TimeBar startedAt={s.startedAt} endsAt={s.endsAt} paused={!!s.paused} class="rm-time" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ golden antenna */

/**
 * One gold key over the name bar while the antenna flies: wide enough for either thumb, and nothing you play with is covered or moved.
 * `slim` is the narrow column that is left when a laptop player has folded the remote away.
 */
export function GoldenKey({ slim }: { slim?: boolean }) {
  const s = shell.value!, m = me.value!, t = s.twist;
  const [tapped, setTapped] = useState(false), [news, setNews] = useState(false);
  const live = t?.k === 'antenna' && t.state === 'live', seen = useRef(false), kind = controller.value.spec?.kind;
  useEffect(() => {
    if (live) { seen.current = true; setTapped(false); setNews(false); vibrate('hit'); audio.sfx('sparkle', { vol: 0.7 }); return; }
    if (!seen.current) return;
    // What became of it is only news to somebody who saw it.
    seen.current = false;
    if (t?.k !== 'antenna' || t.state !== 'taken') return;
    if (t.by === m.id) { vibrate('win'); audio.sfx('coin_many'); }
    setNews(true);
    const id = setTimeout(() => setNews(false), 1900);
    return () => clearTimeout(id);
  }, [live]);
  const grab = () => { if (tapped || !live) return; setTapped(true); audio.unlock(); audio.sfx('catch'); ui({ a: 'grab' }); };
  // G is free in every controller; while somebody types, useKeys stays out of the way.
  useKeys((code, e) => { if (code !== 'KeyG' || !live || s.paused) return false; if (!e.repeat) grab(); return true; });
  if (t?.k !== 'antenna' || (!live && !news)) return null;
  const by = s.players.find((p) => p.id === t.by), mine = t.by === m.id;
  const name = by?.name ?? 'Somebody', long = !live && !mine && name.length > 9;
  return (
    <div class={`rm-gold${slim ? ' is-slim' : ''}${live ? '' : ' is-over'}${mine ? ' is-mine' : ''}`}>
      <button type="button" class={tapped ? 'is-down' : ''} disabled={!live} onPointerDown={grab} onClick={grab}>
        <Icon name="antenna" /><b class={`display${long ? ' is-long' : ''}`}>{live ? (tapped ? 'Reaching…' : <>Grab&nbsp;<span class="is-wide">the antenna</span><span class="is-short">it</span></>) : mine ? 'You got it' : <><em>{name}</em>&nbsp;was faster</>}</b>
        {(live || mine) && <i class="display">+{WORTH.antenna}</i>}
        {live && hasKeys() && kind !== 'text' && <kbd>G</kbd>}
        {live && <TimeBar startedAt={t.at} endsAt={t.until} paused={!!s.paused} />}
      </button>
      <span class="sr" role="status">{live ? `Golden antenna. The first to grab it gets ${WORTH.antenna} points.` : mine ? 'You got it' : `${name} was faster`}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ split or steal */

export function DuelScreen() {
  const s = shell.value!, d = s.duel, find = (id: string) => s.players.find((p) => p.id === id);
  const a = d && find(d.pids[0]), b = d && find(d.pids[1]), mine = !!d?.pids.includes(me.value!.id);
  const told = useMoments([duelToldAt(s)]) > 0;
  if (!d || !a || !b) return null;
  if (!mine) return <Crowd d={d} a={a} b={b} told={told} />;
  const foe = a.id === me.value!.id ? b : a;
  return d.outcome ? <Verdict d={d} foe={foe} told={told} /> : <Duellist d={d} foe={foe} />;
}

const Tag = ({ p, sub }: { p: RoomPlayer; sub?: string }) => <p class="rm-tag"><b class="display"><em>{p.name}</em><Shape shape={p.shape} color={p.color} /></b>{sub && <span>{sub}</span>}</p>;

function Duellist({ d, foe }: { d: Duel; foe: RoomPlayer }) {
  const s = shell.value!, mine = note.value.duel, done = d.decided.includes(foe.id);
  return (
    <div class="rm-duel">
      <Motif kind="fan" />
      <div class="rm-head"><div><h1 class={`display${foe.name.length > 10 ? ' is-long' : ''}`}>Can you trust {foe.name}?</h1><p>There are {d.pot} points on the table.</p></div><Clock endsAt={s.endsAt} /></div>
      <section class="rm-foe" style={{ '--p': foe.color }}>
        <Figure char={foe.char} color={foe.color} pose={done ? 'idle' : 'think'} mood={done ? 'smug' : 'focus'} fill={0.9} />
        <Tag p={foe} sub={done ? 'has decided' : 'is thinking'} />
      </section>
      <Fates<DuelChoice> label="Split or steal" value={mine} pick={(v) => ui({ a: 'duel', v })} options={[
        { v: 'split', name: 'Split', text: `Both split: ${d.pot / 2} each.`, color: 'var(--green)', art: ART.split },
        { v: 'steal', name: 'Steal', text: `Only you steal: all ${d.pot}.`, color: 'var(--red)', art: ART.steal },
      ]} />
      <p class="rm-fate-note" role="status">{mine ? 'Only you can see this. You can still change it.' : 'If both of you steal, nobody gets anything.'}</p>
    </div>
  );
}

/** How it ended, seen from one of the two chairs. */
function Verdict({ d, foe, told }: { d: Duel; foe: RoomPlayer; told: boolean }) {
  const m = me.value!, o = d.outcome!, react = useReacting(), watch = useWatch();
  const i = o.choices[m.id] === 'steal', they = o.choices[foe.id] === 'steal', got = o.points[m.id] ?? 0;
  const [head, text, pose, mood]: [string, string, Pose, Mood] = i && they ? ['Two thieves', 'You both stole. Nobody gets anything.', 'shrug', 'shock']
    : i ? ['You took it all', `${foe.name} trusted you. On television, too.`, 'cheer', 'smug']
    : they ? [`${foe.name} took it all`, 'You were the nice one. It pays nothing.', 'sad', 'sad']
    : ['Fair and square', `${foe.name} split as well. The producers wanted blood.`, 'cheer', 'happy'];
  useEffect(() => { if (told) vibrate(got ? 'win' : 'lose'); }, [told]);
  return (
    <div class={`rm-result rm-outcome${told ? '' : ' is-held'}${told && got ? ' is-good' : ''}`}>
      <Motif kind="fan" />
      <section class="rm-stage rm-stage-big">
        <Star char={m.char} color={m.color} pose={react ? 'cheer' : told ? pose : 'think'} mood={told ? mood : 'focus'} />
        {told && <p class="rm-gain" aria-label={`${got} points`}><b class="display">+{got}</b><span>points</span></p>}
        {!told && <div class="rm-stage-strap"><div class="rm-strap"><p class="display">{watch.eyes}</p><p class="rm-strap-sub">The cards are turning over</p></div></div>}
      </section>
      <div class="rm-verdict" role="status"><p class={`display is-words${head.length > 20 ? ' is-long' : ''}`}>{told && head}</p><p>{told && text}</p></div>
      <Reactions row />
    </div>
  );
}

const CALLS = { split: { word: 'Split', color: 'var(--green)', art: ART.split }, steal: { word: 'Steal', color: 'var(--red)', art: ART.steal } };

/** Everybody else is the studio audience: loud, partial and armed with signs. */
function Crowd({ d, a, b, told }: { d: Duel; a: RoomPlayer; b: RoomPlayer; told: boolean }) {
  const s = shell.value!, [sign, setSign] = useState<DuelChoice | null>(null), o = d.outcome;
  const won = o ? [a, b].filter((p) => o.points[p.id]) : [], both = o && won.length === 2, lost = o && won.length === 1 ? (won[0] === a ? b : a) : null;
  const [head, sub] = !o ? ['Split or steal?', `${a.name} and ${b.name} can share ${d.pot} points, or rob each other.`]
    : !told ? ['No more talking', 'The cards are turning over.']
    : both ? ['They shared it', `${d.pot / 2} points each. On this channel, of all places.`]
    : lost ? [`${won[0]!.name} took it all`, `${lost.name} will bring this up for years.`] : ['Nobody gets anything', 'Two thieves, one empty pot.'];
  const face = (p: RoomPlayer, dir: 1 | -1) => {
    const got = o?.points[p.id] ?? 0, look: [Pose, Mood] = !o || !told ? [d.decided.includes(p.id) ? 'idle' : 'think', d.decided.includes(p.id) ? 'smug' : 'focus'] : got ? ['cheer', 'happy'] : lost ? ['sad', 'sad'] : ['shrug', 'shock'];
    return (
      <div class="rm-side" style={{ '--p': p.color }}>
        <Figure char={p.char} color={p.color} pose={look[0]} mood={look[1]} face={dir} fill={0.86} />
        {told && <i class="rm-side-card" style={{ '--c': CALLS[o!.choices[p.id]!].color }} aria-hidden="true">{CALLS[o!.choices[p.id]!].art}</i>}
        <Tag p={p} sub={told ? (o!.choices[p.id] === 'steal' ? `stole, +${got}` : `split, +${got}`) : d.decided.includes(p.id) ? 'has decided' : 'is thinking'} />
      </div>
    );
  };
  return (
    <div class="rm-duel rm-crowd">
      <Motif kind="rings" />
      <div class="rm-head" role="status"><div><h1 class="display">{head}</h1><p>{sub}</p></div>{!o && <Clock endsAt={s.endsAt} />}</div>
      <section class="rm-faceoff">{face(a, 1)}{face(b, -1)}{!told && <p class="rm-pot display" aria-hidden="true">{d.pot}</p>}</section>
      {!o && (
        <div class="rm-calls" role="group" aria-label="Hold up a sign">
          <p>Shout it, or hold up a sign:</p>
          <div>{(['split', 'steal'] as const).map((k) => <button type="button" key={k} class="rm-call" style={{ '--c': CALLS[k].color }} onClick={press(() => setSign(k), 'whoosh')}><span>{CALLS[k].art}<b class="display">{CALLS[k].word}</b></span></button>)}</div>
        </div>
      )}
      <Reactions row />
      {sign && !o && <button type="button" class="rm-sign" style={{ '--c': CALLS[sign].color }} aria-label={`Your sign says ${CALLS[sign].word}. ${said('Tap to put it down.')}`} onClick={press(() => setSign(null), 'ui_close')}><span>{CALLS[sign].art}<b class="display" aria-hidden="true">{CALLS[sign].word}</b></span><small>Hold it up high. {said('Tap to put it down.')}</small></button>}
    </div>
  );
}
