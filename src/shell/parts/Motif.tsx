/** The big test-card shape behind every network screen: one flat colour, a shade away from the field. */
import { useMemo } from 'preact/hooks';

export type MotifKind = 'rings' | 'fan' | 'grid' | 'quarters' | 'card' | 'steps';

function shapes(kind: MotifKind, x: number, y: number): string {
  let d = '';
  const ring = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  switch (kind) {
    case 'rings': for (let r = 1500; r > 0; r -= 150) d += ring(x, y, r); break;
    case 'fan': {
      const n = 14, R = 2600;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, b = a + Math.PI / n;
        d += `M${x} ${y}L${(x + Math.cos(a) * R).toFixed()} ${(y + Math.sin(a) * R).toFixed()}L${(x + Math.cos(b) * R).toFixed()} ${(y + Math.sin(b) * R).toFixed()}z`;
      }
      break;
    }
    case 'grid':
      for (let i = 0; i <= 16; i++) d += `M${i * 120 - 5} 0h10v1080h-10z`;
      for (let i = 0; i <= 9; i++) d += `M0 ${i * 120 - 5}h1920v10h-1920z`;
      break;
    case 'quarters':
      for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) {
        const px = i * 240, py = j * 240, k = (i * 3 + j * 5) % 4;
        const [cx, cy] = [[px, py], [px + 240, py], [px + 240, py + 240], [px, py + 240]][k]!;
        const a = [[px + 240, py], [px + 240, py + 240], [px, py + 240], [px, py]][k]!, b = [[px, py + 240], [px, py], [px + 240, py], [px + 240, py + 240]][k]!;
        if ((i + j) % 2 === 0) d += `M${cx} ${cy}L${a[0]} ${a[1]}A240 240 0 0 1 ${b[0]} ${b[1]}z`;
      }
      break;
    case 'steps': for (let i = 0; i < 9; i++) d += `M${i * 240} ${1080 - i * 130}h240V1080h-240z`; break;
    case 'card':
      for (let i = 0; i <= 16; i++) d += `M${i * 120 - 3} 0h6v1080h-6z`;
      for (let i = 0; i <= 9; i++) d += `M0 ${i * 120 - 3}h1920v6h-1920z`;
      d += ring(x, y, 520) + ring(x, y, 506);
  }
  return d;
}

export function Motif({ kind, color, x = 960, y = 540, class: cls = '' }: { kind: MotifKind; color: string; x?: number; y?: number; class?: string }) {
  const d = useMemo(() => shapes(kind, x, y), [kind, x, y]);
  return <svg class={`motif ${cls}`} viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={d} fill={color} fill-rule="evenodd" /></svg>;
}
