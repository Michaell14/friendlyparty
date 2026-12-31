/** Name and character. Every change goes out at once, so the TV shows people making up their minds. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROSTER, charById } from '@/characters/roster';
import { audio } from '@/engine/audio';
import { me, serverNow, shell, ui, vibrate } from '@/engine/net';
import { NAME_MAX, type RoomPlayer } from '@/shared/protocol';
import { Shape } from '@/ui/bits';
import { Button } from '@/ui/Button';
import { Bust } from '@/ui/Portrait';
import { autoFull, recall, remember } from './device';
import { IconKey, Motif, press, Star, Strap } from './parts';

/** "Sheriff Prickles" → "Prickles", for people who cannot be bothered to type. */
const shortName = (char: string) => charById(char).name.split(' ').at(-1)!;
/** Seats that already got this device's remembered name and character. */
const greeted = new Set<string>();

export function Profile({ done }: { done?: () => void }) {
  const m = me.value!, players = shell.value!.players;
  const [name, setName] = useState(() => m.name || recall('name') || '');
  // Shown before the server confirms, so flicking through the cast feels instant.
  const [want, setWant] = useState<{ char: string; at: number } | null>(null);
  const [dir, setDir] = useState(1);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const char = want && serverNow() - want.at < 1500 ? want.char : m.char;
  const def = charById(char);
  const holder = (id: string): RoomPlayer | undefined => players.find((p) => p.char === id && p.id !== m.id && !p.bot);

  useEffect(() => {
    if (greeted.has(m.id)) return;
    greeted.add(m.id);
    if (m.entered) return;
    const saved = recall('char');
    ui({ a: 'profile', name: name || undefined, char: saved && !holder(saved) ? saved : undefined });
  }, [m.id]);
  useEffect(() => { if (want && m.char === want.char) setWant(null); }, [m.char]);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(''), 3200); return () => clearTimeout(id); }, [note]);

  const choose = (id: string, d = 1) => {
    const by = holder(id);
    if (by) { audio.sfx('ui_error'); setNote(`${by.name || 'Somebody'} already plays ${charById(id).name}.`); return; }
    if (id === char) return;
    setNote(''); setDir(d); setWant({ char: id, at: serverNow() }); setPicked((n) => n + 1);
    remember('char', id);
    ui({ a: 'profile', char: id });
    const v = charById(id).voice;
    for (let i = 0; i < 3; i++) setTimeout(() => audio.babble(v.hz * (1 + (i % 2) * 0.12), v.tone), 60 + i * 110);
  };
  const step = (d: 1 | -1) => {
    const at = ROSTER.findIndex((c) => c.id === char);
    for (let i = 1; i < ROSTER.length; i++) { const c = ROSTER[(at + d * i + ROSTER.length * i) % ROSTER.length]!; if (!holder(c.id)) { choose(c.id, d); return; } }
  };
  const random = () => { const free = ROSTER.filter((c) => c.id !== char && !holder(c.id)); if (free.length) choose(free[Math.floor(Math.random() * free.length)]!.id); };
  const type = (v: string) => { setName(v); remember('name', v); ui({ a: 'profile', name: v }); };
  const enter = () => {
    let final = name.trim();
    if (!final) {
      if (!note.startsWith('No name')) { setNote(`No name yet. Press again to go by ${shortName(char)}.`); input.current?.focus(); audio.sfx('ui_error'); return; }
      final = shortName(char).slice(0, NAME_MAX);
    }
    ui({ a: 'profile', name: final, done: true });
    remember('char', char);
    audio.sfx('join'); vibrate('win');
    input.current?.blur();
    autoFull();
    done?.();
  };

  return (
    <form class="rm-profile" onSubmit={(e) => { e.preventDefault(); enter(); }}>
      <Motif kind="rings" />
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

      <div class="rm-cast" role="radiogroup" aria-label="Characters">
        {ROSTER.map((c) => {
          const by = holder(c.id);
          return (
            <button type="button" role="radio" key={c.id} aria-checked={c.id === char} aria-disabled={!!by} aria-label={by ? `${c.name}, taken by ${by.name || 'another player'}` : c.name} class={by ? 'is-taken' : ''} style={by ? { '--p': by.color } : undefined}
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
          <input ref={input} value={name} maxLength={NAME_MAX} placeholder="Your name" onInput={(e) => type(e.currentTarget.value)} autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck={false} enterkeyhint="done" />
          {name.length > NAME_MAX - 5 && <span class="rm-name-n" aria-hidden="true">{NAME_MAX - name.length}</span>}
        </label>
        <Button size="l" color="yellow" sound="ui_confirm" onPress={enter}>{done ? 'Done' : 'I’m in'}</Button>
        <p class="rm-note" role="status">{note}</p>
      </div>
    </form>
  );
}
