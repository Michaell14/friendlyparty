/** The colours of the network for code that cannot use the tokens of base.css, and the arithmetic with #rrggbb. */

export const INK = '#17122b', PHOSPHOR = '#f6f7ff';
/** The six bars, in order. */
export const BARS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];

export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** Ink or phosphor, whichever reads better on this colour. Games pick their own colours, so it has to be computed. */
export const textOn = (hex: string) => ((luminance(hex) + 0.05) / 0.058 >= 1.02 / (luminance(hex) + 0.05) ? INK : PHOSPHOR);
