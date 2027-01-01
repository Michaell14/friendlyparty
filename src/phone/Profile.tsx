/** Name and character. Every change goes out at once, so the TV shows people making up their minds. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROSTER, charById } from '@/characters/roster';
import { audio } from '@/engine/audio';
import { recall, remember } from '@/engine/device';
import { me, serverNow, shell, ui, vibrate } from '@/engine/net';
import { isLaptop } from '@/route';
import { NAME_MAX, type RoomPlayer } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { autoFull } from './device';
import { IconKey, Motif, press, Star, Strap } from './parts';
import { useLost, WereYou } from './WereYou';

/** "Sheriff Prickles" → "Prickles", for people who cannot be bothered to type. The server does the same. */
const shortName = (char: string) => charById(char).name.split(' ').at(-1)!.slice(0, NAME_MAX);
/** Seats that already got this device's remembered name and character. */
const greeted = new Set<string>();
/** Places at the door whose newcomer has said that they are new. */
const strangers = new Set<string>();

/** At the door: first the one question that saves somebody's evening, if there is a reason to ask it. Then name and character. */
export function Profile({ done }: { done?: () => void }) {
  const id = me.value!.id, lost = useLost();
  const [asking, ask] = useState(!done && lost.length > 0 && !strangers.has(id));
  if (asking && lost.length) return <WereYou lost={lost} fresh={() => { strangers.add(id); ask(false); }} />;
  return <Face done={done} back={!done && lost.length ? () => ask(true) : undefined} />;
}

function Face({ done, back }: { done?: () => void; back?: () => void }) {
  const m = me.value!, players = shell.value!.players;
  const holder = (id: string): RoomPlayer | undefined => players.find((p) => p.char === id && p.id !== m.id && !p.bot);
  // What this device remembers, unless it was lent to somebody and its owner is in the party already.
  const [first] = useState(() => {
    if (m.entered) return { char: m.char, name: m.name, own: m.name !== shortName(m.char) };
    const saved = recall('char'), char = saved && ROSTER.some((c) => c.id === saved) && !holder(saved) ? saved : m.char, known = recall('name')?.trim() ?? '';
    const own = !!known && !players.some((p) => p.id !== m.id && p.name.toLowerCase() === known.toLowerCase());
    return { char, name: own ? known : shortName(char), own };
  });
  const [name, setName] = useState(first.name);
  /** Typed by a person. Until then the name goes with the character. */
  const [own, setOwn] = useState(first.own);
  // Shown before the server confirms, so flicking through the cast feels instant.
  const [want, setWant] = useState<{ char: string; at: number } | null>(null);
  const [dir, setDir] = useState(1);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const char = want && serverNow() - want.at < 1500 ? want.char : m.char;
  const def = charById(char);

  useEffect(() => {
    if (greeted.has(m.id)) return;
    greeted.add(m.id);
    if (!m.entered) ui({ a: 'profile', name: first.name, char: first.char === m.char ? undefined : first.char });
  }, [m.id]);
  // A keyboard that slides up unasked hides half the phone. On a laptop there is one already: type or press Enter.
  useEffect(() => { if (!done && isLaptop()) { input.current?.focus({ preventScroll: true }); input.current?.select(); } }, []);
  useEffect(() => { if (want && m.char === want.char) setWant(null); }, [m.char]);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(''), 3200); return () => clearTimeout(id); }, [note]);

  const choose = (id: string, d = 1) => {
    const by = holder(id);
    if (by) { audio.sfx('ui_error'); setNote(`${by.name || 'Somebody'} already plays ${charById(id).name}.`); return; }
    if (id === char) return;
    setNote(''); setDir(d); setWant({ char: id, at: serverNow() }); setPicked((n) => n + 1);
    remember('char', id);
    if (own) ui({ a: 'profile', char: id }); else { setName(shortName(id)); ui({ a: 'profile', char: id, name: shortName(id) }); }
    const v = charById(id).voice;
    for (let i = 0; i < 3; i++) setTimeout(() => audio.babble(v.hz * (1 + (i % 2) * 0.12), v.tone), 60 + i * 110);
  };
  const step = (d: 1 | -1) => {
    const at = ROSTER.findIndex((c) => c.id === char);
    for (let i = 1; i < ROSTER.length; i++) { const c = ROSTER[(at + d * i + ROSTER.length * i) % ROSTER.length]!; if (!holder(c.id)) { choose(c.id, d); return; } }
  };
  const random = () => { const free = ROSTER.filter((c) => c.id !== char && !holder(c.id)); if (free.length) choose(free[Math.floor(Math.random() * free.length)]!.id); };
  const type = (v: string) => { setName(v); setOwn(!!v.trim()); remember('name', v.trim()); ui({ a: 'profile', name: v }); };
  const enter = () => {
    ui({ a: 'profile', name: name.trim() || shortName(char), done: true });
    remember('char', char);
    audio.sfx('join'); vibrate('win');
    input.current?.blur();
    autoFull();
    done?.();
  };

  return (
    <form class="rm-profile" onSubmit={(e) => { e.preventDefault(); enter(); }}>
      <Motif kind="rings" />
      <h1 class="sr">Pick your character</h1>
      {back && <button type="button" class="rm-wereyou" onClick={press(back)}>Were you here before?</button>}
      <section class="rm-stage" aria-label="Your character"
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => { const s = swipe.current; swipe.current = null; if (!s) return; const dx = e.clientX - s.x; if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.4) step(dx < 0 ? 1 : -1); }}
        onPointerCancel={() => { swipe.current = null; }}>
        <div class="rm-slide" key={char} style={{ '--dir': dir }}><Star char={char} color={m.color} pose={picked ? 'cheer' : 'idle'} mood="happy" /></div>
        <p class="rm-bubble" key={`b${char}`}>{def.catchphrase}</p>
        <IconKey icon="left" label="Previous character" class="rm-stage-l" onPress={() => step(-1)} />
        <IconKey icon="right" label="Next character" class="rm-stage-r" onPress={() => step(1)} />
        <IconKey icon="shuffle" label="Random character" class="rm-stage-x" onPress={random} />
        <div aria-live="polite" class="rm-stage-strap"><Strap top={def.name} bottom={<>{def.show}<span>{def.genre}</span></>} /><p class="rm-bio">{def.bio}</p></div>
      </section>

      <div class="rm-cast" role="radiogroup" aria-label="Characters" onKeyDown={(e) => {
        const d = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0, cast = e.currentTarget;
        if (d) { e.preventDefault(); step(d); setTimeout(() => cast.querySelector<HTMLElement>('[aria-checked=true]')?.focus()); }
      }}>
        {ROSTER.map((c) => {
          const by = holder(c.id);
          return (
            <button type="button" role="radio" key={c.id} tabIndex={c.id === char ? 0 : -1} aria-checked={c.id === char} aria-disabled={!!by} aria-label={by ? `${c.name}, taken by ${by.name || 'another player'}` : c.name} class={by ? 'is-taken' : ''} style={by ? { '--p': by.color } : undefined}
              onClick={press(() => choose(c.id, ROSTER.findIndex((r) => r.id === char) < ROSTER.indexOf(c) ? 1 : -1), 'ui_move')}>
              <Bust char={c.id} color={by?.color ?? m.color} />
              {by && <><Shape shape={by.shape} /><span class="rm-taken"><span>{by.name || '…'}</span></span></>}
            </button>
          );
        })}
      </div>

      <div class="rm-enter">
        <label class="rm-name">
          <Shape shape={m.shape} color={m.color} /><span class="sr">Your name</span>
          <input ref={input} value={name} maxLength={NAME_MAX} placeholder={shortName(char)} onFocus={(e) => { const el = e.currentTarget; el.select(); setTimeout(() => { if (document.activeElement === el && el.selectionStart === el.selectionEnd) el.setSelectionRange(0, el.value.length); }, 60); }} onInput={(e) => type(e.currentTarget.value)} autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck={false} enterkeyhint="done" />
          {own && name.length > NAME_MAX - 5 && <span class="rm-name-n" aria-hidden="true">{NAME_MAX - name.length}</span>}
        </label>
        <Button size="l" color="yellow" sound="ui_confirm" onPress={enter}>{done ? 'Done' : 'I’m in'}</Button>
        <p class="rm-note" role="status">{note}</p>
      </div>
    </form>
  );
}
