import { useLayoutEffect, useRef } from 'preact/hooks';

/** Nobody can read anything smaller from the sofa, in 1/1920 of the picture's width (docs/UX.md, 2.2). */
const FLOOR = 30;

/**
 * Text that shrinks until it fits its box: names and titles come in every length. It stops at a size people can still read;
 * what does not fit then ends in "…". One line by default; with `lines` it may wrap and shrinks until it fits the box's height.
 */
export function Fit({ text, class: cls = '', lines = 1, as: Tag = 'span', min = FLOOR }: { text: string; class?: string; lines?: number; as?: 'span' | 'h1' | 'h2' | 'h3' | 'p'; min?: number }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    let dead = false;
    const fit = () => {
      if (dead || !el.clientWidth) return;
      const inner = el.firstElementChild as HTMLElement, st = inner.style;
      const u = (el.closest('.tv-frame')?.clientWidth ?? innerWidth) / 1920, css = getComputedStyle(el), base = parseFloat(css.fontSize), least = Math.min(1, (min * u) / base);
      st.fontSize = st.overflow = st.textOverflow = st.verticalAlign = st.padding = st.margin = st.webkitLineClamp = '';
      st.display = lines === 1 ? 'inline-block' : 'block';
      st.maxWidth = lines === 1 ? '' : '100%';
      if (lines === 1) {
        const k = ((el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) / inner.scrollWidth) * 0.985;
        if (k >= 0.985) return;
        st.fontSize = `${Math.max(least, k)}em`;
        if (k >= least) return;
        // The padding keeps what hangs below the line; the margin gives the room back.
        Object.assign(st, { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'middle', padding: '0.35em 0', margin: '-0.35em 0' });
        return;
      }
      for (let k = 1; ; k = Math.max(least, k - 0.04)) {
        st.fontSize = `${k}em`;
        // A single long word can be wider than the box even though the height is fine.
        if (inner.offsetHeight <= el.clientHeight + 1 && inner.scrollWidth <= el.clientWidth + 1 && inner.offsetHeight <= k * lines * base * 1.12) return;
        if (k === least) break;
      }
      const line = parseFloat(getComputedStyle(inner).lineHeight) || least * base * 1.2;
      Object.assign(st, { display: '-webkit-box', webkitBoxOrient: 'vertical', webkitLineClamp: String(Math.max(1, Math.floor((el.clientHeight + 1) / line))), overflow: 'hidden' });
    };
    fit();
    // The lettering can still be on its way when this screen is the first one somebody sees.
    document.fonts?.addEventListener('loadingdone', fit);
    // One frame later: resizing text inside the observer's own callback would make the browser report a loop.
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); });
    ro.observe(el);
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); document.fonts?.removeEventListener('loadingdone', fit); };
  }, [text, lines, min]);
  const T = Tag as 'span';
  return (
    <T ref={ref as never} class={`fit ${cls}`} style={{ display: lines === 1 ? 'block' : 'flex', overflow: 'visible', minWidth: 0 }}>
      <span style={{ display: lines === 1 ? 'inline-block' : 'block', whiteSpace: lines === 1 ? 'nowrap' : 'normal', maxWidth: lines === 1 ? undefined : '100%' }}>{text}</span>
    </T>
  );
}
