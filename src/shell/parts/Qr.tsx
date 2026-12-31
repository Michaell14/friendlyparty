import qrcode from 'qrcode-generator';
import { useMemo } from 'preact/hooks';

/** QR code as one crisp path, ink on phosphor, with the four-module quiet zone scanners need. Styles can size the dark part: width = wanted * var(--q). */
export function Qr({ text, class: cls = '' }: { text: string; class?: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!q.isDark(y, x)) continue;
      let w = 1;
      while (x + w < n && q.isDark(y, x + w)) w++;
      d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`;
      x += w;
    }
    return { n: n + 8, d };
  }, [text]);
  return (
    <svg class={cls} style={{ '--q': n / (n - 8) }} viewBox={`0 0 ${n} ${n}`} shape-rendering="crispEdges" role="img" aria-label={`QR code for ${text}`}>
      <rect width={n} height={n} fill="#f6f7ff" /><path d={d} fill="#17122b" />
    </svg>
  );
}
