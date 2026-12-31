import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * Text that shrinks until it fits its box: names and titles come in every length and must never be cut off.
 * One line by default; with `lines` it may wrap and shrinks until it fits the box's height.
 */
export function Fit({ text, class: cls = '', lines = 1, as: Tag = 'span' }: { text: string; class?: string; lines?: number; as?: 'span' | 'h1' | 'h2' | 'h3' | 'p' }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    let dead = false;
    const fit = () => {
      if (dead || !el.clientWidth) return;
      const inner = el.firstElementChild as HTMLElement;
      inner.style.fontSize = '';
      if (lines === 1) {
        const k = el.clientWidth / inner.scrollWidth;
        if (k < 1) inner.style.fontSize = `${Math.max(0.3, k * 0.985)}em`;
        return;
      }
      for (let k = 1; k > 0.36; k -= 0.04) {
        inner.style.fontSize = `${k}em`;
        // A single long word can be wider than the box even though the height is fine.
        if (inner.offsetHeight <= el.clientHeight + 1 && inner.scrollWidth <= el.clientWidth + 1 && inner.offsetHeight <= k * lines * parseFloat(getComputedStyle(el).fontSize) * 1.12) break;
      }
    };
    fit();
    void document.fonts?.ready.then(fit);
    // One frame later: resizing text inside the observer's own callback would make the browser report a loop.
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); });
    ro.observe(el);
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
  }, [text, lines]);
  const T = Tag as 'span';
  return (
    <T ref={ref as never} class={`fit ${cls}`} style={{ display: lines === 1 ? 'block' : 'flex', overflow: 'visible', minWidth: 0 }}>
      <span style={{ display: lines === 1 ? 'inline-block' : 'block', whiteSpace: lines === 1 ? 'nowrap' : 'normal', maxWidth: lines === 1 ? undefined : '100%' }}>{text}</span>
    </T>
  );
}
