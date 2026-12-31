/** The two painted surfaces: the facade behind the pegs and the city behind the building. Drawn once. */
import { bake, mix, noise1, rand, withAlpha } from '@/engine/draw2d';
import { TAU } from '@/shared/math';

/** Deco sunburst on midnight blue, or in violet for the last dive. Quiet on purpose: the players fall in front of it. */
export function facade(late = false): HTMLCanvasElement {
  const w = 1728, h = 896, hue = (c: string) => (late ? mix(c, '#a5189a', 0.52) : c);
  return bake(w, h, (g) => {
    g.fillStyle = hue('#2a37a0'); g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 1.08;
    for (let i = 0; i < 30; i++) {
      const a0 = Math.PI + (i / 30) * Math.PI, a1 = a0 + Math.PI / 60;
      g.fillStyle = hue('#3443b4'); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 1500, a0, a1); g.fill();
    }
    // Stepped arches, like the crown of an old skyscraper.
    for (const [r, c] of [[860, '#27339a'], [700, '#3a4abe'], [668, '#2a37a0'], [520, '#3a4abe'], [496, '#26318f'], [330, '#4053c6'], [308, '#2a37a0']] as const) { g.fillStyle = withAlpha(hue(c), 0.75); g.beginPath(); g.arc(cx, cy, r, Math.PI, TAU); g.fill(); }
    g.lineWidth = 5;
    for (const [i, side] of [-1, 1].entries()) {
      for (let k = 0; k < 4; k++) {
        const x = cx + side * (470 + k * 100), top = 150 + k * 95;
        g.fillStyle = hue(k % 2 ? '#232d8a' : '#1f297d'); g.fillRect(x - 38, top, 76, h - top);
        g.beginPath(); g.moveTo(x - 38, top); g.lineTo(x, top - 52); g.lineTo(x + 38, top); g.fill();
        for (let y = top + 24; y < h - 20; y += 34) for (let c = 0; c < 2; c++) if (rand(y * 3 + c + k * 77, i + 4) > 0.45) { g.fillStyle = late && rand(y + c, k) > 0.7 ? '#ffb347' : hue(rand(y + c, k) > 0.7 ? '#5c74d6' : '#3a4ab4'); g.fillRect(x - 24 + c * 28, y, 18, 18); }
      }
    }
    // Small diamonds in the free spaces between the rays.
    g.fillStyle = hue('#5a6de0');
    for (let i = 0; i < 46; i++) { const x = rand(i, 1) * w, y = rand(i, 2) * h * 0.6, r = 4 + rand(i, 3) * 6; g.beginPath(); g.moveTo(x, y - r * 1.7); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.7); g.lineTo(x - r, y); g.fill(); }
    g.strokeStyle = '#c99a2c'; g.lineWidth = 6; g.strokeRect(22, 18, w - 44, h - 36);
    g.strokeStyle = '#6d6a86'; g.lineWidth = 3; g.strokeRect(38, 34, w - 76, h - 68);
  });
}

export function city(): HTMLCanvasElement {
  const w = 1600, h = 900;
  return bake(w, h, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#150f3d'); sky.addColorStop(0.5, '#3b1f6b'); sky.addColorStop(1, '#a0386f');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe9b8';
    for (let i = 0; i < 90; i++) { g.globalAlpha = 0.3 + rand(i, 9) * 0.6; g.beginPath(); g.arc(rand(i, 1) * w, rand(i, 2) * h * 0.45, 1 + rand(i, 3) * 2.2, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    for (const [layer, c, win, base] of [[0, '#3a2170', '#8a4f9e', 330], [1, '#231552', '#ffc75a', 420]] as const) {
      for (let x = -20, i = 0; x < w; i++) {
        const bw = 70 + rand(i, layer + 5) * 90, top = base - rand(i, layer + 6) * 260 + noise1(i, layer) * 30;
        g.fillStyle = c; g.fillRect(x, top, bw - 8, h);
        if (rand(i, layer + 7) > 0.6) { g.fillRect(x + bw / 2 - 8, top - 60, 8, 60); g.fillStyle = '#ff5d7d'; g.beginPath(); g.arc(x + bw / 2 - 4, top - 64, 7, 0, TAU); g.fill(); }
        for (let y = top + 18; y < h; y += 26) for (let k = 10; k < bw - 24; k += 22) if (rand(Math.round(x + k), Math.round(y)) > 0.55) { g.fillStyle = rand(Math.round(k), Math.round(y) + 1) > 0.88 ? '#62e6ff' : win; g.fillRect(x + k, y, 11, 14); }
        x += bw;
      }
    }
  });
}
