/** Calm widgets: pick something, type something, set a value, read something. */
import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { hasKeys, Tap } from '@/engine/device';
import { vibrate } from '@/engine/net';
import { clamp } from '@/shared/math';
import { readNumber, showNumber } from '@/shared/number';
import type { ChoiceOption, Stroke } from '@/shared/types';
import { Button } from '@/ui/Button';
import { Bust, Figure } from '@/ui/Portrait';
import { Shape } from '@/ui/bits';
import { textOn } from '@/ui/color';
import { capture, dropQueue, eyes, feel, type Holder, keepDraft, readDraft, send, useKeys, useLastCall, useLifted, useSent, useSize, type WidgetProps } from './core';
import { canLock } from './hints';
import { Icon } from './icons';
import { paintStrokes } from './ink';
import { accents, wide } from './look';

/** The line under a finished answer. */
export const Done = ({ children = '' }: { children?: string }) => <p class="ct-done" role="status"><Icon name="check" />{children} {eyes()}</p>;

/** Font size for prompts of very different lengths. */
export const promptSize = (text: string) => (text.length < 36 ? 'l' : text.length < 90 ? 'm' : 's');

/* ------------------------------------------------------------------ choice */

const widest = (text: string) => Math.max(...text.split(/[\s-]+/).map(wide)).toFixed(2);
const longest = (o: ChoiceOption[]) => Math.max(0, ...o.map((x) => x.label.length));
function autoLayout(o: ChoiceOption[]): 'list' | 'grid' | 'big' {
  if (o.length <= 2 && longest(o) < 26) return 'big';
  if (o.some((x) => x.char) || (o.length > 4 && longest(o) <= 12)) return 'grid';
  return 'list';
}

export function Choice(p: WidgetProps<'choice'>) {
  const { spec } = p;
  // Without a key, new wording means a new question: an old pick must not be highlighted in it.
  return <ChoiceBody key={spec.key === undefined ? `${spec.prompt}|${spec.options.map((o) => `${o.id}:${o.label}`).join('|')}` : 'k'} {...p} />;
}

function ChoiceBody(p: WidgetProps<'choice'>) {
  const { spec, field } = p, { options } = spec, max = spec.multi ?? 1, multi = max > 1, live = multi && !!spec.live;
  const [mine, setMine] = useState<string[] | null>(null);
  const [sent, mark] = useSent(!multi && !spec.changeable && !!spec.picked?.length);
  const [handed, setHanded] = useState(false); // multi: submitted at least once
  useEffect(() => dropQueue, []);
  const picked = mine ?? spec.picked ?? [];
  const locked = !live && !spec.changeable && (multi ? handed || !!spec.picked?.length && mine === null : sent);
  const same = (v: string[] | undefined) => v && [...v].sort().join('|'), echo = same(spec.picked);
  // The server's word is final, but an echo of an older pick must not flicker over a newer one.
  useEffect(() => { if (mine && echo !== undefined && echo === same(mine)) setMine(null); }, [echo, mine]);
  useEffect(() => { if (!sent && spec.picked && !multi) setMine(null); }, [sent]);

  const submit = () => {
    if (!mine || !(mine.length || spec.clearable) || locked) return;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'choice', v: mine });
    setHanded(true);
  };
  useLastCall(p, () => { if (multi && !live && !handed) submit(); });

  const pick = (o: ChoiceOption) => {
    if (locked || o.disabled) { if (o.disabled) feel('ui_error', 0.4); return; }
    if (multi) {
      feel('ui_toggle', 0.5);
      setHanded(false);
      const next = picked.includes(o.id) ? picked.filter((x) => x !== o.id) : [...picked, o.id].slice(-max);
      setMine(next);
      if (live) send({ k: 'choice', v: next });
      return;
    }
    if (spec.changeable && picked.includes(o.id)) {
      if (!spec.clearable) return;
      feel('ui_toggle', 0.5);
      setMine([]);
      send({ k: 'choice', v: [] });
      return;
    }
    feel(spec.changeable ? 'ui_tap' : 'answer_lock', 0.8, 1, 24);
    setMine([o.id]);
    mark();
    send({ k: 'choice', v: [o.id] });
  };

  useKeys((c, e) => {
    if (c === 'Enter' && multi && !live) { if (!e.repeat) submit(); return true; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    const o = n && options[Number(n[1]) - 1];
    if (!o) return false;
    if (!e.repeat) pick(o);
    return true;
  });

  // Without a deadline nobody waits for an answer: then it is a switch, and a mind is not being changed.
  const other = options.some((o) => !o.disabled && !picked.includes(o.id));
  const may = !multi && !!spec.changeable && spec.endsAt !== undefined;
  const hint = live ? (picked.length ? `${picked.length} of ${max}. ${Tap()} one again to take it back.` : `Pick up to ${max}.`)
    : !may ? '' : spec.clearable ? `${Tap()} it again to take it back.` : `${Tap()} another one to change your mind.`;
  // It has its place from the start, or every key would move at the first tap.
  const early = may && !(picked.length && (spec.clearable || other));

  // Everything closed at once is a moment to wait, not a list of wrong answers: people still want to read it.
  const closed = options.every((o) => o.disabled), letters = options.every((o) => o.label.length < 3 && !o.sub && !o.char && !o.icon);
  const layout = spec.layout ?? autoLayout(options), keys = hasKeys(), tones = accents(field);
  // Few options sit at the bottom, near the thumbs. Many get smaller until all of them are on the screen; what is still too much scrolls.
  const most = widest(options.map((o) => o.label).join(' ')); // one size for all of them; only names shrink on their own
  const root = useRef<HTMLDivElement>(null), [box, w, h] = useSize<HTMLDivElement>();
  const size = `${options.map((o) => `${o.label}~${o.sub ?? ''}`).join('|')}|${spec.prompt ?? ''}`;
  useLayoutEffect(() => {
    const el = box.current!, all = root.current!, full = () => el.scrollHeight > el.clientHeight + 2;
    el.classList.remove('low');
    el.removeAttribute('data-over');
    for (const fit of ['0', '1', '2']) { all.dataset.fit = fit; if (!full()) { el.classList.add('low'); return; } }
    el.dataset.over = '';
  }, [w, h, layout, size]);
  return (
    <div class={`ct-choice${closed ? ' is-closed' : ''}${letters ? ' is-letters' : ''}`} ref={root} data-layout={layout} data-n={options.length} data-many={options.length > 8 ? '' : undefined} style={{ '--cols': options.length > 4 ? Math.ceil(options.length / 2) : options.length } as CSSProperties}>
      {spec.prompt && <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>}
      <div class="ct-options" ref={box} role="group" aria-label={spec.prompt ?? spec.title ?? 'Options'}>
        {options.map((o, i) => {
          const on = picked.includes(o.id), tone = tones[i % tones.length]!;
          const bg = o.color ?? (layout === 'big' ? tone : undefined);
          return (
            <button type="button" key={o.id} class={`ct-opt${on ? ' on' : ''}${locked && !on ? ' dim' : ''}${o.char ? ' face' : ''}`} aria-pressed={on} disabled={o.disabled} aria-disabled={locked && !on ? 'true' : undefined}
              style={{ '--c': bg ?? 'var(--phosphor)', '--t': bg ? textOn(bg) : 'var(--ink)', '--b': o.color ?? tone, '--w': o.char ? widest(o.label) : most } as CSSProperties} onClick={() => pick(o)}>
              <span class="ct-opt-face">
                {o.char ? <Bust char={o.char} color={o.color} class="ct-opt-bust" mood={on ? 'happy' : 'normal'} />
                  : (o.icon || layout !== 'big') && <span class="ct-badge" aria-hidden="true">{o.icon ? <Icon name={o.icon} /> : keys ? i + 1 : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26]}</span>}
                <span class="ct-opt-text"><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</span>
                {keys && (o.char || o.icon || layout === 'big') && i < 9 && <kbd class="ct-cap ct-opt-cap">{i + 1}</kbd>}
                {on && <span class="ct-tickmark"><Icon name="check" /></span>}
              </span>
            </button>
          );
        })}
      </div>
      {multi && !live && !locked && <Button color="yellow" wide disabled={!mine || !(mine.length || spec.clearable)} sound={null} onPress={submit}>{mine?.length || (mine && spec.clearable) ? `Send ${mine.length} of ${max}` : `Pick up to ${max}`}</Button>}
      {locked ? <Done>{multi ? 'Sent.' : 'Locked in.'}</Done> : hint && <p class={`ct-hint${early ? ' is-early' : ''}`} role="status">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ text */

/** A drawing to look at, as large as the room it gets. */
function Sheet({ art }: { art: Stroke[] }) {
  const [box, w, h] = useSize<HTMLDivElement>(), canvas = useRef<HTMLCanvasElement>(null);
  const size = Math.floor(Math.min(w, h));
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c || size < 1) return;
    c.width = c.height = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    paintStrokes(c.getContext('2d')!, art, 0, 0, c.width);
  }, [size, art]);
  return <div class="ct-sheet" ref={box}><canvas ref={canvas} role="img" aria-label="The picture" style={{ width: `${size}px`, height: `${size}px` }} /></div>;
}

export function Text(p: WidgetProps<'text'>) {
  const { spec, player } = p;
  const [v, setV] = useState(() => readDraft<string>(p) ?? '');
  useEffect(() => keepDraft(p, !spec.submitted && v), [v, spec.submitted]);
  const [sent, mark, reopen] = useSent(spec.submitted);
  const [past, setPast] = useState<{ id: number; text: string }[]>([]);
  const [nudge, setNudge] = useState(0);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // Only computers focus by themselves; a phone keyboard popping up unasked hides the question.
  useEffect(() => { if (hasKeys()) field.current?.focus({ preventScroll: true }); }, []);
  // A verdict on an answer that was not taken ("not a word") means: try again.
  useEffect(() => { if (spec.feedback && !spec.feedback.ok && !spec.submitted) reopen(); }, [spec.feedback?.text]);
  const reopened = useRef(spec.submitted);
  useEffect(() => { if (reopened.current && !spec.submitted) { setV(''); if (hasKeys()) field.current?.focus({ preventScroll: true }); } reopened.current = spec.submitted; }, [spec.submitted]);

  const clean = (raw: string) => {
    if (!spec.numeric) return raw.slice(0, spec.maxLen);
    // Only digits count: a million with its commas must not lose a zero where "1000000" fits.
    let digits = 0;
    return raw.replace(/[^\d.,'’ -]/g, '').replace(/(?!^)-/g, '').replace(/\d/g, (d) => (++digits > spec.maxLen ? '' : d));
  };
  // What the server will make of "1.500", and how many zeros these are. Nothing to say about what already looks like that.
  const number = spec.numeric ? readNumber(v) : null, read = number ? showNumber(number) : '', reads = read === v.trim() ? '' : read;
  const ready = spec.numeric ? number !== null : v.trim().length > 0;
  /** `late`: time is up, nobody pressed anything. Then no keyboard jumps up. */
  const submit = (late = false) => {
    if (sent) return;
    if (!ready) { feel('ui_error', 0.5, 1, 30); setNudge((n) => n + 1); field.current?.focus({ preventScroll: true }); return; }
    const text = number ?? v.trim();
    send({ k: 'text', v: text });
    feel(spec.rapid ? 'ui_tap' : 'answer_lock', 0.8, 1, 18);
    if (spec.rapid) { setPast((o) => [...o.slice(-2), { id: Date.now(), text }]); setV(''); if (!late) field.current?.focus({ preventScroll: true }); } else { mark(); field.current?.blur(); }
  };
  useLastCall(p, () => { if (ready && !sent) submit(true); });

  const art = spec.picture, figure = (pose: 'think' | 'cheer', mood: 'focus' | 'happy') => (art ? null : <Figure char={player.char} color={player.color} pose={pose} mood={mood} live={false} class="ct-text-fig" />);
  const beside = (parts: ComponentChildren) => (art ? <div class="ct-art-side">{parts}</div> : parts);
  if (sent && !spec.rapid) {
    return (
      <div class={`ct-text sent${art ? ' has-art' : ''}`}>
        {art && <Sheet art={art} />}
        {beside(<>
          <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>
          {v.trim() && <blockquote class="ct-quote display">{read || v.trim()}</blockquote>}
          <Done>Sent.</Done>
        </>)}
        {figure('cheer', 'happy')}
      </div>
    );
  }
  const left = spec.maxLen - v.length, long = !spec.numeric && spec.maxLen > 44;
  const shared = {
    ref: field, class: 'ct-field', value: v, maxLength: spec.numeric ? undefined : spec.maxLen, 'aria-label': spec.prompt, placeholder: spec.placeholder ?? (spec.numeric ? '0' : 'Type here'),
    autoComplete: 'off', autoCorrect: spec.rapid ? 'off' : 'on', autoCapitalize: spec.rapid ? 'none' : 'sentences', spellcheck: false, enterKeyHint: 'send' as const, 'data-1p-ignore': true, 'data-lpignore': 'true',
    onInput: (e: any) => { const t = clean(e.currentTarget.value); if (t !== e.currentTarget.value) e.currentTarget.value = t; if (t !== v) audio.sfx('ui_type', { vol: 0.25 }); setV(t); },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } },
  };
  return (
    <form class={`ct-text${art ? ' has-art' : ''}`} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {art && <Sheet art={art} />}
      {beside(<>
        {spec.title && <h2 class="ct-kicker">{spec.title}</h2>}
        <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>
        {spec.note && <p class="ct-note">{spec.note}</p>}
        <div class="ct-entry">
          <div class={`ct-box${nudge % 2 ? ' no1' : nudge ? ' no2' : ''}${spec.numeric ? ' num' : ''}${reads ? ' has-reads' : ''}`}>
            {long ? <textarea rows={2} {...(shared as any)} /> : <input type="text" inputMode={spec.numeric ? 'decimal' : 'text'} {...(shared as any)} />}
            {!spec.numeric && <span class={`ct-count${left <= 5 ? ' low' : ''}`} aria-hidden="true">{left}</span>}
            {reads && <span class="ct-reads" role="status">= {reads}</span>}
          </div>
          {/* Keeps the focus in the field, so the keyboard stays open between quick guesses. */}
          <Button type="submit" class="ct-send" color={ready ? 'yellow' : 'phosphor'} sound={null} aria-label={spec.submitLabel ?? 'Send'} onPointerDown={(e: Event) => { if (spec.rapid) e.preventDefault(); }}>
            <span class="ct-send-word">{spec.submitLabel ?? 'Send'}</span><Icon name="send" />
          </Button>
        </div>
      </>)}
      {!spec.rapid && figure('think', 'focus')}
      {spec.rapid && (
        <div class="ct-guesses" role="status">
          {spec.feedback && <p key={spec.feedback.text + past.length} class={`ct-verdict ${spec.feedback.ok ? 'ok' : 'no'}`}><Icon name={spec.feedback.ok ? 'check' : 'cross'} />{spec.feedback.text}</p>}
          {past.length > 0 && <ul aria-hidden="true">{past.slice().reverse().map((g) => <li key={g.id}>{g.text}</li>)}</ul>}
        </div>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ slider */

export function Slider(p: WidgetProps<'slider'>) {
  const { spec, player } = p, { min, max } = spec, range = max - min || 1;
  const step = spec.step ?? (range >= 20 ? 1 : range / 100);
  const places = Math.max(0, Math.min(4, (String(+step.toFixed(4)).split('.')[1] ?? '').length));
  const snap = (x: number) => clamp(+(min + Math.round((x - min) / step) * step).toFixed(places), min, max);
  const [own, setOwn] = useState<number | null>(null);
  const v = own ?? snap(spec.value ?? (min + max) / 2);
  const [sent, mark] = useSent(spec.submitted), lock = canLock(spec);
  const [zone, w] = useSize<HTMLDivElement>();
  const now = useRef(v);
  now.current = v;
  const wire = useRef({ timer: 0, last: NaN });
  const flush = () => { clearTimeout(wire.current.timer); wire.current.timer = 0; if (now.current !== wire.current.last) { wire.current.last = now.current; send({ k: 'slide', v: now.current, final: false }); } };
  const stream = () => { if (spec.live && !wire.current.timer) wire.current.timer = window.setTimeout(flush, 90); };
  useEffect(() => () => clearTimeout(wire.current.timer), []);
  const set = (raw: number) => {
    if (sent) return;
    const n = snap(raw);
    if (n === now.current && own !== null) return;
    // A click per step on coarse scales, about twenty over the whole length on fine ones.
    const cell = Math.max(step, range / 20);
    if (Math.floor((n - min) / cell) !== Math.floor((now.current - min) / cell)) { vibrate([5]); audio.sfx('ui_move', { vol: 0.25, rate: 0.8 + ((n - min) / range) * 0.6 }); }
    now.current = n;
    setOwn(n);
    stream();
  };
  const submit = () => {
    if (sent || !lock) return;
    clearTimeout(wire.current.timer); wire.current.timer = 0;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'slide', v: now.current, final: true });
    mark();
  };
  // A live one has told everything already, up to the last bit of the way: it only makes sure of that, and stays open to the end.
  useLastCall(p, () => { if (own !== null && !sent) { if (spec.live) flush(); else submit(); } });

  const thumb = 64, travel = Math.max(1, w - thumb);
  const at = (e: PointerEvent) => { const b = zone.current!.getBoundingClientRect(); set(min + clamp((e.clientX - b.left - thumb / 2) / travel, 0, 1) * range); };
  // The first finger keeps it: a palm that touches down beside it neither moves the thumb nor lets go of it.
  const dragging = useRef<Holder>(null);
  const letGo = (e: PointerEvent) => { if (e.pointerId === dragging.current) dragging.current = null; };
  useLifted(() => { dragging.current = null; });
  const hold = useRef(0);
  const nudge = (dir: number) => {
    audio.unlock();
    set(now.current + dir * step);
    let wait = 380;
    const again = () => { set(now.current + dir * step); wait = Math.max(45, wait * 0.8); hold.current = window.setTimeout(again, wait); };
    hold.current = window.setTimeout(again, wait);
  };
  const stop = () => clearTimeout(hold.current);
  useEffect(() => stop, []);
  useKeys((c, e) => {
    const d = c === 'ArrowRight' || c === 'ArrowUp' || c === 'KeyD' ? 1 : c === 'ArrowLeft' || c === 'ArrowDown' || c === 'KeyA' ? -1 : 0;
    if (d) { set(now.current + d * step * (e.shiftKey ? 10 : 1)); return true; }
    if (c === 'Home') { set(min); return true; }
    if (c === 'End') { set(max); return true; }
    if (c === 'Enter' && lock) { if (!e.repeat) submit(); return true; }
    return false;
  });

  const f = (v - min) / range, label = `${v.toFixed(places)}${spec.unit ? (spec.unit.length > 1 ? ` ${spec.unit}` : spec.unit) : ''}`;
  return (
    <div class={`ct-slider${sent ? ' locked' : ''}`}>
      {spec.prompt && <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>}
      <div class="ct-slide-main">
        <div class="ct-slide-zone" ref={zone}
          onPointerDown={(e) => { if (sent || dragging.current !== null) return; dragging.current = e.pointerId; capture(e); audio.unlock(); at(e); }} onPointerMove={(e) => { if (e.pointerId === dragging.current) at(e); }}
          onPointerUp={letGo} onPointerCancel={letGo}>
          <div class="ct-track"><i style={{ transform: `scaleX(${f})` }} /></div>
          <div class="ct-thumb" role="slider" tabIndex={0} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-valuetext={label} aria-label={spec.prompt ?? spec.title ?? 'Value'} style={{ transform: `translateX(${f * travel}px)` }}>
            <output class="ct-bubble display" style={{ transform: `translateX(calc(-50% + ${(0.5 - f) * Math.min(64, label.length * 9)}px))` }}>{label}</output>
            <span class="ct-thumb-face"><Shape shape={player.shape} color={player.color} /></span>
          </div>
        </div>
        <div class={`ct-ends${/\S{12}/.test(`${spec.left} ${spec.right}`) ? ' has-long' : ''}`}>
          <button type="button" class="ct-nudge" aria-label="A little less" disabled={sent} onPointerDown={() => nudge(-1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onClick={(e) => { if (e.detail === 0) set(now.current - step); }}><Icon name="minus" /></button>
          <span class="ct-end">{spec.left ?? (spec.right ? '' : min)}</span>
          <span class="ct-end r">{spec.right ?? (spec.left ? '' : max)}</span>
          <button type="button" class="ct-nudge" aria-label="A little more" disabled={sent} onPointerDown={() => nudge(1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onClick={(e) => { if (e.detail === 0) set(now.current + step); }}><Icon name="plus" /></button>
        </div>
      </div>
      {sent ? <Done>Locked in.</Done> : lock && <Button color="yellow" size="m" wide sound={null} onPress={submit}>Lock in</Button>}
    </div>
  );
}

/* ------------------------------------------------------------------ info */

const TONES = {
  good: { mood: 'happy', pose: 'cheer' }, bad: { mood: 'sad', pose: 'sad' }, calm: { mood: 'normal', pose: 'idle' }, secret: { mood: 'smug', pose: 'think' },
} as const;

export function Info({ spec, player }: WidgetProps<'info'>) {
  const tone = spec.tone ?? 'calm', t = TONES[tone];
  return (
    <div class="ct-info" data-tone={tone}>
      <div class="ct-card" role="status">
        {spec.icon && <span class="ct-card-icon"><Icon name={spec.icon} /></span>}
        {spec.title && <h2 class="display">{spec.title}</h2>}
        {spec.body && <p>{spec.body}</p>}
        {spec.note && <p class="ct-card-note">{spec.note}</p>}
      </div>
      <Figure char={player.char} color={player.color} mood={t.mood} pose={t.pose} fill={0.82} wide={0.92} class="ct-info-fig" />
    </div>
  );
}
