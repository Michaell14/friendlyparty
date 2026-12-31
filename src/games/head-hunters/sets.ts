/** One painted set per channel, in the style of its crowd. Kept paler or darker than the suspects, with a single idea each. */
import { fillTexture, halftoneFade, rand, ridgePath, sunburst, tornPath, wobblyLine, type G } from '@/engine/draw2d';
import { TAU } from '@/shared/math';
import type { KindId } from './crowd';

const INK = '#17122b';
const band = (g: G, y: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(0, y, 1920, h); };

export const SETS: Record<KindId, (g: G) => void> = {
  /** Rows of seats in a mint-green breakfast studio. */
  audience(g) {
    band(g, 0, 1080, '#8edccb');
    sunburst(g, 960, 120, 1300, 26, '#9fe6d6');
    for (let x = 60; x < 1920; x += 200) { g.fillStyle = INK; g.fillRect(x + 46, 0, 8, 96); g.beginPath(); g.arc(x + 50, 118, 40, Math.PI, TAU); g.fill(); g.fillStyle = '#fff2b0'; g.beginPath(); g.ellipse(x + 50, 119, 32, 11, 0, 0, TAU); g.fill(); }
    for (let r = 0; r < 6; r++) {
      const y = 236 + r * 142;
      band(g, y, 150, r % 2 ? '#5fbfb0' : '#6ccbbb'); band(g, y, 9, '#3f9f94');
      for (let x = (r % 2) * -70; x < 1920; x += 140) { g.fillStyle = r % 2 ? '#46a89c' : '#50b3a6'; g.beginPath(); g.roundRect(x + 10, y + 30, 120, 118, 28); g.fill(); g.fillStyle = r % 2 ? '#55b6a9' : '#5fc1b3'; g.beginPath(); g.roundRect(x + 20, y + 38, 100, 60, 20); g.fill(); }
    }
  },
  /** Layered strips of torn paper: sky, houses, five pavements. */
  street(g) {
    band(g, 0, 1080, '#bfe3ee');
    fillTexture(g, 'grain', 0, 0, 1920, 1080);
    const cut = (c: string, y: number, seed: number) => { g.save(); g.fillStyle = 'rgba(60,40,70,.18)'; g.beginPath(); tornPath(g, -20, y - 4, 1960, 1200, 8, seed, 't'); g.fill(); g.fillStyle = c; g.beginPath(); tornPath(g, -20, y + 6, 1960, 1200, 8, seed, 't'); g.fill(); g.restore(); };
    for (let i = 0, x = -20; x < 1920; i++) {
      const w = 130 + rand(i, 3) * 90, h = 90 + rand(i, 4) * 90, c = ['#f3b8a4', '#f6d98f', '#a9c9a4', '#c9b3dc', '#f0a6b4'][i % 5]!;
      g.fillStyle = 'rgba(60,40,70,.16)'; g.fillRect(x + 7, 262 - h, w, h + 40); g.fillStyle = c; g.fillRect(x, 256 - h, w, h + 40);
      g.beginPath(); g.moveTo(x - 10, 258 - h); g.lineTo(x + w / 2, 200 - h); g.lineTo(x + w + 10, 258 - h); g.fillStyle = '#8d6a78'; g.fill();
      g.fillStyle = '#fff6df'; for (let k = 0; k < 2; k++) g.fillRect(x + 22 + k * (w - 78), 284 - h, 34, 40);
      x += w + 14;
    }
    ['#f4e3c4', '#ead2ad', '#f4e3c4', '#ead2ad', '#f4e3c4', '#ead2ad'].forEach((c, i) => cut(c, 262 + i * 140, i + 2));
    g.fillStyle = 'rgba(160,120,90,.35)';
    for (let r = 0; r < 6; r++) for (let x = r % 2 ? 40 : 110; x < 1920; x += 140) g.fillRect(x, 386 + r * 140, 62, 7);
  },
  /** A museum floor, only ever seen by torchlight. */
  dark(g) {
    band(g, 0, 1080, '#7d8fdc');
    for (let y = 0, r = 0; y < 1080; y += 90, r++) for (let x = 0, c = 0; x < 1920; x += 120, c++) if ((r + c) % 2) { g.fillStyle = '#8c9de6'; g.fillRect(x, y, 120, 90); }
    for (let i = 0; i < 6; i++) { const x = 160 + i * 320; g.fillStyle = '#ffd98a'; g.fillRect(x - 80, 96, 160, 110); g.fillStyle = ['#ff8a75', '#8fe0c8', '#c9a6ff', '#ffb3d0', '#9fd2ff', '#ffe08a'][i]!; g.fillRect(x - 66, 110, 132, 82); g.fillStyle = 'rgba(23,18,43,.35)'; g.beginPath(); ridgePath(g, x - 66, 132, 160, 18, 192, i + 3, 60); g.fill(); }
  },
  /** A page from a squared exercise book, with a height chart. */
  lineup(g) {
    band(g, 0, 1080, '#f3f6f8');
    g.lineWidth = 2; g.strokeStyle = '#d3e3ee'; g.beginPath();
    for (let x = 20; x < 1920; x += 45) { g.moveTo(x, 0); g.lineTo(x, 1080); } for (let y = 25; y < 1080; y += 45) { g.moveTo(0, y); g.lineTo(1920, y); } g.stroke();
    g.strokeStyle = '#f0a0a6'; g.lineWidth = 4; g.beginPath(); g.moveTo(130, 0); g.lineTo(130, 1080); g.stroke();
    g.strokeStyle = '#b9c6d2'; g.lineWidth = 5; g.lineCap = 'round';
    for (let r = 0; r < 5; r++) { g.beginPath(); wobblyLine(g, 0, 276 + r * 156, 1920, 276 + r * 156, 5, r + 1); wobblyLine(g, 0, 286 + r * 156, 1920, 284 + r * 156, 4, r + 20); g.stroke(); }
    g.fillStyle = '#aab8c6'; g.font = '44px "Gochi Hand"'; for (let r = 0; r < 5; r++) g.fillText(`${190 - r * 10}`, 1846, 262 + r * 156);
    g.font = '40px "Gochi Hand"'; g.fillStyle = '#c2ccd6'; ['must return this book', 'was not me', '7 x 8 = 54?'].forEach((t, i) => g.fillText(t, 260 + i * 560, 180 - (i % 2) * 22));
  },
  /** A console landscape at dusk: every lane is a ledge. */
  tiny(g) {
    const px = 6; g.imageSmoothingEnabled = false;
    ['#38246b', '#4a2f7f', '#643b8f', '#87499a', '#b05d9c'].forEach((c, i) => band(g, i * 60, 1080, c));
    g.fillStyle = '#ffd98a'; for (let i = 0; i < 40; i++) g.fillRect(Math.round((rand(i, 1) * 1920) / px) * px, 100 + Math.round((rand(i, 2) * 100) / px) * px, px, px);
    band(g, 300, 800, '#5b3a86');
    for (let i = 0; i < 26; i++) { const x = Math.round((rand(i, 5) * 1900) / px) * px, h = 60 + Math.round((rand(i, 6) * 90) / px) * px; g.fillStyle = i % 2 ? '#52337c' : '#4a2d73'; g.fillRect(x, 300 - h, 96, h + 10); }
    for (let r = 0; r < 9; r++) {
      const y = TOPS + r * 86.4;
      band(g, y, 87, r % 2 ? '#4f327a' : '#573884'); band(g, y + 70, 18, '#2f9e6d'); band(g, y + 70, px, '#5fd68f');
      g.fillStyle = '#23805a'; for (let x = (r % 3) * 24; x < 1920; x += 48) g.fillRect(x, y + 82, 24, px);
    }
  },
  /** A dance floor in dots. */
  pair(g) {
    band(g, 0, 1080, '#ffd54a');
    sunburst(g, 960, 640, 1400, 22, '#ffc42e');
    halftoneFade(g, 0, 90, 1920, 420, '#ff9f3d', { gap: 26, dir: -Math.PI / 2, from: 0.05, to: 0.75 });
    halftoneFade(g, 0, 700, 1920, 380, '#ff8f6a', { gap: 26, dir: Math.PI / 2, from: 0, to: 0.6 });
    g.fillStyle = INK; for (let i = 0; i < 9; i++) { const x = 90 + i * 220; g.fillRect(x - 3, 88, 6, 30 + (i % 3) * 22); g.beginPath(); g.arc(x, 138 + (i % 3) * 22, 26, 0, TAU); g.fill(); g.fillStyle = ['#ff5f8f', '#29c2e8', '#ffffff'][i % 3]!; g.beginPath(); g.arc(x, 138 + (i % 3) * 22, 20, 0, TAU); g.fill(); g.fillStyle = INK; }
  },
  /** An empty motorway at night, all lines. */
  rush(g) {
    band(g, 0, 1080, '#100c2c');
    g.strokeStyle = '#2f2470'; g.lineWidth = 3; g.beginPath();
    for (let i = -20; i <= 20; i++) { g.moveTo(960 + i * 40, 190); g.lineTo(960 + i * 260, 1080); }
    for (let k = 0; k < 14; k++) { const y = 190 + 890 * (k / 13) ** 2.1; g.moveTo(0, y); g.lineTo(1920, y); }
    g.stroke();
    const sun = g.createLinearGradient(0, 40, 0, 200); sun.addColorStop(0, '#6b2f8f'); sun.addColorStop(1, '#a83a78');
    g.fillStyle = sun; g.beginPath(); g.arc(960, 210, 150, Math.PI, TAU); g.fill();
    g.fillStyle = '#100c2c'; for (let k = 0; k < 5; k++) g.fillRect(780, 118 + k * 20, 360, 4 + k * 1.6);
    g.strokeStyle = '#8a3f9f'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 210); g.lineTo(1920, 210); g.stroke();
  },
};
/** Top of the first ledge on the console channel; lanes are spaced like the crowd. */
const TOPS = 262;
