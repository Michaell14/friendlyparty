/**
 * Contact sheets for the content that is drawn rather than read.
 *   dev/content-words.html?sheet=map[&lon=10&lat=50&zoom=5]
 *   dev/content-words.html?sheet=sketches[&page=0]
 *   dev/content-words.html?sheet=doodles[&page=0]
 */
import { DRAW_PROMPTS, doodleFor } from '@/content/drawPrompts';
import { DRAW_WORDS } from '@/content/drawWords';
import { createRng } from '@/shared/rng';
import { lonLatToMap, worldBorders, worldPath } from '@/content/worldMap';

const q = new URLSearchParams(location.search);
const c = document.querySelector<HTMLCanvasElement>('#c')!;
const g = c.getContext('2d')!;

function map() {
  c.width = 1600; c.height = 800;
  g.fillStyle = '#9fd8ea'; g.fillRect(0, 0, 1600, 800);
  const zoom = Number(q.get('zoom') ?? 1), at = lonLatToMap(Number(q.get('lon') ?? 0), Number(q.get('lat') ?? 0));
  const w = 1600 * zoom, h = w / 2, x = 800 - at.x * w, y = 400 - at.y * h;
  g.lineJoin = 'round';
  const t = performance.now();
  worldPath(g, x, y, w, h);
  g.fillStyle = '#f4e3b5'; g.fill();
  g.strokeStyle = '#17122b'; g.lineWidth = 2; g.stroke();
  worldBorders(g, x, y, w, h);
  g.strokeStyle = 'rgba(23,18,43,.35)'; g.lineWidth = 1.2; g.stroke();
  document.title = `map drawn in ${(performance.now() - t).toFixed(1)} ms`;
}

function grid(items: { label: string; strokes: number[][] }[], cols: number, cell: number) {
  c.width = cols * cell; c.height = Math.ceil(items.length / cols) * (cell + 22);
  g.fillStyle = '#f6f7ff'; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.font = '700 15px Gabarito, system-ui, sans-serif';
  items.forEach(({ label, strokes }, i) => {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + 22), k = (cell - 12) / 1000;
    g.strokeStyle = '#d5d7e8'; g.lineWidth = 1; g.strokeRect(x + 6, y + 6, cell - 12, cell - 12);
    g.strokeStyle = '#17122b'; g.lineWidth = Math.max(2, 14 * k);
    for (const s of strokes) { g.beginPath(); for (let j = 0; j < s.length; j += 2) g.lineTo(x + 6 + s[j]! * k, y + 6 + s[j + 1]! * k); g.stroke(); }
    g.fillStyle = '#17122b'; g.fillText(`${label} (${strokes.length})`, x + cell / 2, y + cell + 10);
  });
}

const page = Number(q.get('page') ?? 0);
switch (q.get('sheet')) {
  case 'sketches': grid(DRAW_WORDS.filter((w) => w.sketch).slice(page * 48, page * 48 + 48).map((w) => ({ label: w.word, strokes: w.sketch! })), 8, 198); break;
  case 'doodles': grid(DRAW_PROMPTS.slice(page * 40, page * 40 + 40).map((d) => ({ label: d.text.replace(/^an? /, '').slice(0, 26), strokes: doodleFor(d, createRng(7)) ?? [] })), 8, 198); break;
  default: map();
}
document.body.dataset.ready = '1';
