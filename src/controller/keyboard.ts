/**
 * Who gets a key press: the game, or the page. While a controller is on screen its keys belong to the game, even if a
 * button (a reaction, the menu) was clicked just before. Three things keep their keys: text fields, open dialogs, and
 * a button that somebody walked to with Tab.
 */
type Down = (code: string, e: KeyboardEvent) => boolean | void;
export interface KeyUser { down: Down; up?: (code: string) => void }

/** Tab moved the focus last, not a finger or the mouse. */
let walked = false;
const el = (e: Event) => { const t = e.target as Partial<HTMLElement> | null; return typeof t?.closest === 'function' ? (t as HTMLElement) : null; };

/** True if the page should have this key press. */
export function pageKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  const at = el(e);
  if (!at) return false;
  if (at.closest('input:not([type=range]), textarea, select, [contenteditable], [role=dialog]')) return true;
  return walked && (e.code === 'Space' || e.code === 'Enter') && !!at.closest('button, a, [role=button], [role=slider]');
}

const users = new Set<{ readonly current: KeyUser }>();
/** Keys the game has taken and not seen come up yet. */
const taken = new Set<string>();

/** Shortcuts of the page (full screen, menu) that sit in the middle of the playing fingers. They sleep during a game. */
const SLEEPING = new Set(['KeyF', 'KeyM']);

const down = (e: KeyboardEvent) => {
  if (e.code === 'Tab') walked = true;
  if (pageKey(e)) return;
  let used = false;
  for (const u of [...users]) if (u.current.down(e.code, e)) used = true;
  if (SLEEPING.has(e.code)) { e.preventDefault(); e.stopPropagation(); }
  // A button that was clicked keeps the focus: Space would press it once more, even in a game that has no use for Space.
  const button = el(e)?.closest<HTMLElement>('button, a, [role=button]');
  if (!used && !(button && (e.code === 'Space' || e.code === 'Enter'))) return;
  // No scrolling, no click on a button. The page still hears of it: the first key switches the sound on.
  e.preventDefault();
  taken.add(e.code);
  button?.blur();
};
/** Releases are always honoured, even if the focus moved into a text field meanwhile. */
const up = (e: KeyboardEvent) => { if (taken.delete(e.code)) e.preventDefault(); for (const u of [...users]) u.current.up?.(e.code); };
const pointer = () => { walked = false; };

/** Page-wide keys. `down` returns true if it used the key (repeats included; check e.repeat). Returns the way out. */
export function listen(user: { readonly current: KeyUser }): () => void {
  if (!users.size) {
    // First in line, so that everybody after us can see what has been taken.
    addEventListener('keydown', down, true); addEventListener('keyup', up, true); addEventListener('pointerdown', pointer, true);
  }
  users.add(user);
  return () => {
    users.delete(user);
    if (users.size) return;
    removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); removeEventListener('pointerdown', pointer, true);
    taken.clear();
  };
}
