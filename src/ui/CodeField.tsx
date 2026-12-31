/**
 * Four big letters over one real text field, on the front page and on the phone's join page. Nearly every wrong code is wrong in one
 * letter, so nothing typed is ever thrown away: a tap picks a single letter, and the next key replaces just that one.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

const LINK = /\/([a-z]{4})\/?(?:[?#].*)?$/i;
const letters = (s: string) => s.replace(/[^a-z]/gi, '').toUpperCase();
/** A whole code or link in one go: pasted, or put in by the keyboard's clipboard key. */
const whole = (s: string) => { const l = LINK.exec(s.trim()); return l ? l[1]!.toUpperCase() : letters(s).length === 4 ? letters(s) : null; };

/** What the field holds after an edit, and where the next letter goes. A full code is typed over, not pushed along. */
export function edit(old: string, raw: string, caret: number): { code: string; at: number } {
  let code = letters(raw), at = letters(raw.slice(0, caret)).length;
  if (old.length === 4 && code.length > 4) code = at > 4 ? old : code.slice(0, at) + code.slice(at + code.length - 4);
  code = code.slice(0, 4);
  return { code, at: Math.min(at, code.length) };
}
/** The four boxes. A letter taken out of the middle leaves its box empty instead of closing the gap. */
export function boxes(code: string, at: number): string[] {
  const gap = 4 - code.length, i = Math.min(at, code.length);
  return [...code.slice(0, i), ...Array<string>(gap).fill(''), ...code.slice(i)];
}

interface Props {
  code: string;
  /** `fixed`: a letter of a complete code was changed, so there may be more to come. */
  onCode: (code: string, fixed: boolean) => void;
  class: string;
  /** Goes up when the code turned out to be wrong: the first letter is picked, ready to be typed over. */
  again?: number;
  field?: RefObject<HTMLInputElement | null>;
  id?: string; label?: string; help?: string; wrong?: boolean;
}

export function CodeField({ code, onCode, class: cls, again = 0, field, id, label, help, wrong }: Props) {
  const own = useRef<HTMLInputElement>(null), input = field ?? own;
  const [at, setAt] = useState(code.length), full = useRef(code.length === 4), tapped = useRef(false);

  /** Picks one letter; behind the last one it just waits for the next. */
  const pick = (i: number, text = code) => {
    const el = input.current;
    if (!el) return;
    const n = Math.max(0, Math.min(i, text.length));
    if (document.activeElement === el) el.setSelectionRange(n, text.length === 4 ? Math.min(4, n + 1) : n);
    setAt(n);
  };
  const take = (next: string, i: number) => {
    const el = input.current!;
    if (el.value !== next) el.value = next;
    pick(i, next);
    if (next === code) return;
    onCode(next, full.current);
    full.current = next.length === 4 || (full.current && next.length > 0);
  };
  const type = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
    const el = e.currentTarget, all = whole(e.data ?? '') ?? (LINK.test(el.value.trim()) ? whole(el.value) : null);
    if (all) { full.current = false; take(all, 4); return; }
    const next = edit(code, el.value, el.selectionStart ?? el.value.length);
    take(next.code, next.at);
  };
  const paste = (e: ClipboardEvent) => { const all = whole(e.clipboardData?.getData('text') ?? ''); if (all) { e.preventDefault(); full.current = false; take(all, 4); } };
  const tap = (e: MouseEvent & { currentTarget: HTMLInputElement }) => {
    const r = e.currentTarget.getBoundingClientRect(), box = Math.max(0, Math.min(3, Math.floor(((e.clientX - r.left) / r.width) * 4)));
    const gap = 4 - code.length, i = box < at ? box : Math.max(at, box - gap), value = code;
    tapped.current = false;
    pick(i);
    // iPhones put their own cursor in place a moment after the tap.
    setTimeout(() => { if (input.current?.value === value) pick(i, value); }, 60);
  };

  /** The keyboard takes half the window, and on some phones it covers the very field it is for. */
  const reveal = () => {
    const show = () => { if (document.activeElement === input.current) input.current?.scrollIntoView({ block: 'center' }); };
    if (!matchMedia('(pointer: coarse)').matches) return;
    setTimeout(show, 350);
    visualViewport?.addEventListener('resize', show, { once: true });
  };

  useEffect(() => { if (again) { input.current?.focus({ preventScroll: true }); pick(0); } }, [again]);

  const show = boxes(code, at);
  return (
    <span class={cls}>
      {show.map((c, i) => <i key={i} class={`display${i === Math.min(at, 3) ? ' is-next' : ''}${c === 'Q' ? ' is-q' : ''}`} aria-hidden="true">{c}</i>)}
      <input ref={input} id={id} value={code} onInput={type} onPaste={paste} onClick={tap}
        onPointerDown={() => { tapped.current = true; }} onFocus={() => { reveal(); if (!tapped.current) pick(code.length === 4 ? 0 : code.length); }}
        onSelect={(e) => setAt(e.currentTarget.selectionStart ?? code.length)}
        autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} inputMode="text" enterkeyhint="go" aria-label={label} aria-describedby={help} aria-invalid={wrong} />
    </span>
  );
}
