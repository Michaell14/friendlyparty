/**
 * What the oldest browsers we support are missing, see src/shared/browsers.ts. Must be the first import of a page.
 * Nothing here runs in a current browser beyond asking.
 */
const add = (to: object, name: string, value: unknown) => { if (!(name in to)) Object.defineProperty(to, name, { value, writable: true, configurable: true }); };

// Chrome 92 and 97, both newer than the TV browsers of 2022
export function at(this: ArrayLike<unknown>, i: number) { const n = Math.trunc(i) || 0; return this[n < 0 ? this.length + n : n]; }
export function findLast(this: unknown[], ok: (v: any, i: number, all: unknown[]) => unknown, self?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (ok.call(self, this[i], i, this)) return this[i];
}
export const hasOwn = (o: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(o, key);
for (const list of [Array.prototype, String.prototype, Object.getPrototypeOf(Uint8Array.prototype)]) add(list, 'at', at);
add(Array.prototype, 'findLast', findLast);
add(Object, 'hasOwn', hasOwn);

/** iOS 16, Chrome 99. Nearly every game draws with it. */
export function roundRect(this: Pick<CanvasPath, 'moveTo' | 'arcTo' | 'closePath'>, x: number, y: number, w: number, h: number, radii: number | number[] = 0) {
  const list = typeof radii === 'number' ? [radii] : radii, [a = 0, b = a, c = a, d = b] = list;
  // Corners that do not fit shrink together, as in CSS.
  const W = Math.abs(w), H = Math.abs(h), k = Math.min(1, W / (a + b || 1), W / (c + d || 1), H / (b + c || 1), H / (a + d || 1));
  const r = x + w, s = y + h;
  this.moveTo(x + Math.sign(w) * a * k, y);
  this.arcTo(r, y, r, s, b * k); this.arcTo(r, s, x, s, c * k); this.arcTo(x, s, x, y, d * k); this.arcTo(x, y, r, y, a * k);
  this.closePath();
}
for (const C of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'Path2D']) { const c = (globalThis as any)[C]; if (c) add(c.prototype, 'roundRect', roundRect); }

/** Whether a size query such as `(max-height: 24rem) and (min-aspect-ratio: 5/4)` holds for a box. */
export const holds = (query: string, w: number, h: number, rem: number) => [...query.matchAll(/\((min|max)-(width|height|aspect-ratio):\s*([\d.]+)(rem|px)?(?:\s*\/\s*([\d.]+))?\)/g)]
  .every(([, side, what, n, unit, over]) => {
    const limit = Number(n) * (unit === 'rem' ? rem : 1) / Number(over ?? 1), is = what === 'width' ? w : what === 'height' ? h : w / h;
    return side === 'min' ? is >= limit : is <= limit;
  });

/**
 * The remote's layout follows the size of its own box: a phone with the keyboard open, the panel next to a laptop's picture. Before iOS 16 and
 * Chrome 105 CSS could only ask for the window, and that is what the build writes down for them. This puts in the answers for the box.
 */
export function followBox(box: HTMLElement): () => void {
  if (CSS.supports('container-type', 'size')) return () => {};
  const asked = new WeakMap<CSSMediaRule, string>();
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!w || !h) return;
    box.style.setProperty('--cqw', `${w / 100}px`); box.style.setProperty('--cqh', `${h / 100}px`);
    for (const sheet of Array.from(document.styleSheets)) for (const block of Array.from(sheet.cssRules)) {
      if (!(block instanceof CSSSupportsRule) || !block.conditionText.includes('container-type')) continue;
      for (const rule of Array.from(block.cssRules)) if (rule instanceof CSSMediaRule) {
        if (!asked.has(rule)) asked.set(rule, rule.media.mediaText);
        const now = holds(asked.get(rule)!, w, h, rem) ? 'all' : 'not all';
        if (rule.media.mediaText !== now) rule.media.mediaText = now;
      }
    }
  };
  const ro = new ResizeObserver(fit);
  ro.observe(box);
  document.addEventListener('load', fit, true); // the styles of a screen that came later
  return () => { ro.disconnect(); document.removeEventListener('load', fit, true); };
}
