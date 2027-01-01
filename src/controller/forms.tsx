/** Calm widgets: pick something, type something, set a value, read something. */
import type { CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/engine/audio';
import { vibrate } from '@/engine/net';
import type { ChoiceOption } from '@/shared/types';
import { Button } from '@/ui/Button';
import { Bust, Figure } from '@/ui/Portrait';
import { Shape } from '@/ui/bits';
import { accents, capture, clamp, dropQueue, eyes, feel, hasKeys, send, Tap, textOn, useKeys, useLastCall, useSent, useSize, type WidgetProps } from './core';
import { Icon } from './icons';

/** The line under a finished answer. */
export const Done = ({ children = '' }: { children?: string }) => <p class="ct-done" role="status"><Icon name="check" />{children} {eyes()}</p>;

/** Font size for prompts of very different lengths. */
export const promptSize = (text: string) => (text.length < 36 ? 'l' : text.length < 90 ? 'm' : 's');

/* ------------------------------------------------------------------ choice */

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
  const { spec, field } = p, { options } = spec, max = spec.multi ?? 1, multi = max > 1;
  const [mine, setMine] = useState<string[] | null>(null);
  const [sent, mark] = useSent(!multi && !spec.changeable && !!spec.picked?.length);
  const [handed, setHanded] = useState(false); // multi: submitted at least once
  useEffect(() => dropQueue, []);
  const picked = mine ?? spec.picked ?? [];
  const locked = !spec.changeable && (multi ? handed || !!spec.picked?.length && mine === null : sent);
  const echo = spec.picked?.join('|');
  // The server's word is final, but an echo of an older pick must not flicker over a newer one.
  useEffect(() => { if (mine && echo !== undefined && echo === mine.join('|')) setMine(null); }, [echo, mine]);
  useEffect(() => { if (!sent && spec.picked && !multi) setMine(null); }, [sent]);

  const submit = () => {
    if (!mine?.length || locked) return;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'choice', v: mine });
    setHanded(true);
  };
  useLastCall(p, () => { if (multi && mine?.length && !handed) submit(); });

  const pick = (o: ChoiceOption) => {
    if (locked || o.disabled) { if (o.disabled) feel('ui_error', 0.4); return; }
    if (multi) {
      feel('ui_toggle', 0.5);
      setHanded(false);
      setMine(picked.includes(o.id) ? picked.filter((x) => x !== o.id) : [...picked, o.id].slice(-max));
      return;
    }
    if (spec.changeable && picked.includes(o.id)) return;
    feel(spec.changeable ? 'ui_tap' : 'answer_lock', 0.8, 1, 24);
    setMine([o.id]);
    mark();
    send({ k: 'choice', v: [o.id] });
  };

  useKeys((c, e) => {
    if (c === 'Enter' && multi) { if (!e.repeat) submit(); return true; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    const o = n && options[Number(n[1]) - 1];
    if (!o) return false;
    if (!e.repeat) pick(o);
    return true;
  });

  // Everything closed at once is a moment to wait, not a list of wrong answers: people still want to read it.
  const closed = options.every((o) => o.disabled), letters = options.every((o) => o.label.length < 3 && !o.sub && !o.char && !o.icon);
  const layout = spec.layout ?? autoLayout(options), keys = hasKeys(), tones = accents(field);
  // Few options sit at the bottom, near the thumbs. Many start at the top and scroll.
  const [box, w, h] = useSize<HTMLDivElement>();
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = box.current!;
    el.classList.remove('low');
    const o = el.scrollHeight > el.clientHeight + 2;
    if (!o) el.classList.add('low');
    setOver(o);
  }, [w, h, layout, options.length]);
  return (
    <div class={`ct-choice${closed ? ' is-closed' : ''}${letters ? ' is-letters' : ''}`} data-layout={layout} data-n={options.length}>
      {spec.prompt && <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>}
      <div class="ct-options" ref={box} data-over={over ? '' : undefined} role="group" aria-label={spec.prompt ?? spec.title ?? 'Options'}>
        {options.map((o, i) => {
          const on = picked.includes(o.id), tone = tones[i % tones.length]!;
          const bg = o.color ?? (layout === 'big' ? tone : undefined);
          return (
            <button type="button" key={o.id} class={`ct-opt${on ? ' on' : ''}${locked && !on ? ' dim' : ''}${o.char ? ' face' : ''}`} aria-pressed={on} disabled={o.disabled} aria-disabled={locked && !on ? 'true' : undefined}
              style={{ '--c': bg ?? 'var(--phosphor)', '--t': bg ? textOn(bg) : 'var(--ink)', '--b': o.color ?? tone } as CSSProperties} onClick={() => pick(o)}>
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
      {multi && !locked && <Button color="yellow" wide disabled={!mine?.length} sound={null} onPress={submit}>{mine?.length ? `Send ${mine.length} of ${max}` : `Pick up to ${max}`}</Button>}
      {locked ? <Done>{multi ? 'Sent.' : 'Locked in.'}</Done> : spec.changeable && picked.length > 0 && <p class="ct-hint" role="status">{Tap()} another one to change your mind.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ text */

export function Text(p: WidgetProps<'text'>) {
  const { spec, player } = p;
  const [v, setV] = useState('');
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
    const t = raw.replace(/[^\d.,-]/g, '').replace(/(?!^)-/g, '');
    const i = t.search(/[.,]/);
    return (i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/[.,]/g, '')).slice(0, spec.maxLen);
  };
  const ready = spec.numeric ? /\d/.test(v) : v.trim().length > 0;
  const submit = () => {
    if (sent) return;
    if (!ready) { feel('ui_error', 0.5, 1, 30); setNudge((n) => n + 1); field.current?.focus({ preventScroll: true }); return; }
    const text = spec.numeric ? v.replace(',', '.').replace(/\.$/, '') : v.trim();
    send({ k: 'text', v: text });
    feel(spec.rapid ? 'ui_tap' : 'answer_lock', 0.8, 1, 18);
    if (spec.rapid) { setPast((o) => [...o.slice(-2), { id: Date.now(), text }]); setV(''); field.current?.focus({ preventScroll: true }); } else { mark(); field.current?.blur(); }
  };
  useLastCall(p, () => { if (ready && !sent && !spec.rapid) submit(); });

  if (sent && !spec.rapid) {
    return (
      <div class="ct-text sent">
        <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>
        {v.trim() && <blockquote class="ct-quote display">{v.trim()}</blockquote>}
        <Done>Sent.</Done>
        <Figure char={player.char} color={player.color} pose="cheer" mood="happy" live={false} class="ct-text-fig" />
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
    <form class="ct-text" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {spec.title && <h2 class="ct-kicker">{spec.title}</h2>}
      <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>
      {spec.note && <p class="ct-note">{spec.note}</p>}
      <div class="ct-entry">
        <div class={`ct-box${nudge % 2 ? ' no1' : nudge ? ' no2' : ''}${spec.numeric ? ' num' : ''}`}>
          {long ? <textarea rows={2} {...(shared as any)} /> : <input type="text" inputMode={spec.numeric ? 'decimal' : 'text'} {...(shared as any)} />}
          {!spec.numeric && <span class={`ct-count${left <= 5 ? ' low' : ''}`} aria-hidden="true">{left}</span>}
        </div>
        {/* Keeps the focus in the field, so the keyboard stays open between quick guesses. */}
        <Button type="submit" class="ct-send" color={ready ? 'yellow' : 'phosphor'} sound={null} aria-label={spec.submitLabel ?? 'Send'} onPointerDown={(e: Event) => { if (spec.rapid) e.preventDefault(); }}>
          <span class="ct-send-word">{spec.submitLabel ?? 'Send'}</span><Icon name="send" />
        </Button>
      </div>
      {!spec.rapid && <Figure char={player.char} color={player.color} pose="think" mood="focus" live={false} class="ct-text-fig" />}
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
  const [sent, mark] = useSent(spec.submitted);
  const [zone, w] = useSize<HTMLDivElement>();
  const now = useRef(v);
  now.current = v;
  const wire = useRef({ timer: 0, last: NaN });
  const stream = () => {
    if (!spec.live || wire.current.timer) return;
    wire.current.timer = window.setTimeout(() => { wire.current.timer = 0; if (now.current !== wire.current.last) { wire.current.last = now.current; send({ k: 'slide', v: now.current, final: false }); } }, 90);
  };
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
    if (sent) return;
    clearTimeout(wire.current.timer); wire.current.timer = 0;
    feel('answer_lock', 0.8, 1, 24);
    send({ k: 'slide', v: now.current, final: true });
    mark();
  };
  useLastCall(p, () => { if (own !== null && !sent) submit(); });

  const thumb = 64, travel = Math.max(1, w - thumb);
  const at = (e: PointerEvent) => { const b = zone.current!.getBoundingClientRect(); set(min + clamp((e.clientX - b.left - thumb / 2) / travel, 0, 1) * range); };
  const dragging = useRef(-1);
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
    if (c === 'Enter') { if (!e.repeat) submit(); return true; }
    return false;
  });

  const f = (v - min) / range, label = `${v.toFixed(places)}${spec.unit ? (spec.unit.length > 1 ? ` ${spec.unit}` : spec.unit) : ''}`;
  return (
    <div class={`ct-slider${sent ? ' locked' : ''}`}>
      {spec.prompt && <p class={`ct-prompt ${promptSize(spec.prompt)}`}>{spec.prompt}</p>}
      <div class="ct-slide-main">
        <div class="ct-slide-zone" ref={zone}
          onPointerDown={(e) => { if (sent) return; dragging.current = e.pointerId; capture(e); audio.unlock(); at(e); }} onPointerMove={(e) => { if (e.pointerId === dragging.current) at(e); }}
          onPointerUp={() => { dragging.current = -1; }} onPointerCancel={() => { dragging.current = -1; }}>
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
      {sent ? <Done>Locked in.</Done> : <Button color="yellow" size="m" wide sound={null} onPress={submit}>Lock in</Button>}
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
      <Figure char={player.char} color={player.color} mood={t.mood} pose={t.pose} class="ct-info-fig" />
    </div>
  );
}
