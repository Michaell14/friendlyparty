/** Contact sheets and benchmark for the 2D cast. See the links at the top of the page. */
import { CHAR_IDS } from '@/characters/roster';
import { clearPaintCache, handOf, loadHost, paintBust, paintChar, paintHost, paintStats, POSE_SEC, type Mood, type Pose } from '@/characters/paint';
import { PLAYER_COLORS } from '@/shared/protocol';
import type { CharStyle2D } from '@/shared/types';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d), list = (k: string, d: string[]) => q.get(k)?.split(',') ?? d;
const c = document.getElementById('c') as HTMLCanvasElement, g = c.getContext('2d')!;
const POSES = Object.keys(POSE_SEC) as Pose[];
const STYLES: CharStyle2D[] = ['toon', 'flat', 'pixel', 'gameboy', 'paper', 'neon', 'ghost', 'chalk', 'shadow', 'blueprint', 'comic', 'sticker', 'sketch', 'stitch', 'glass', 'print'];
const MOODS: Mood[] = ['normal', 'happy', 'angry', 'shock', 'sad', 'smug', 'focus', 'dead', 'love', 'sleepy'];
/** Every style on the kind of background its games use. */
const BG: Record<CharStyle2D, string> = { toon: '#8fd0e8', flat: '#0f5a66', pixel: '#4a6d8c', gameboy: '#9bbc0f', paper: '#7cc7b8', neon: '#140f24', ghost: '#1c2b4f', chalk: '#3a3d42', shadow: '#ff8a3c', blueprint: '#1b4aa8', comic: '#ffd84a', sticker: '#7fd0ff', sketch: '#fbfaf3', stitch: '#7fb069', glass: '#f3e3b0', print: '#efe2c4' };
const colorOf = (i: number) => PLAYER_COLORS[(i + num('col', 1)) % 8]!.color;
const sheet = q.get('sheet') ?? 'chars', chars = list('char', list('chars', CHAR_IDS)), h = num('h', 300), t0 = num('t', 0.6), style = (q.get('style') ?? 'toon') as CharStyle2D, view = (q.get('view') ?? 'front') as 'front' | 'side' | 'back', mood = (q.get('mood') ?? undefined) as Mood | undefined;

document.getElementById('nav')!.innerHTML = ['chars', 'poses&char=axl', 'styles&char=axl', 'styles&chars=axl,honk,zorp', 'moods&char=axl', 'busts', 'bustStyles', 'host', 'silhouettes', 'run', 'live', 'bench'].map((s) => `<a href="?sheet=${s}">${s}</a>`).join('');
if (q.has('bare')) document.getElementById('nav')!.style.display = 'none';

interface Cell { bg: string; draw: (x: number, y: number) => void; label?: string }
/** Bakes are rationed per moment in time, so a still sheet is drawn a few times until every cell has its own drawing. */
async function grid(cells: Cell[], cols: number, cw: number, ch: number, foot = 0.1) {
  c.width = Math.round(cw * Math.min(cols, cells.length)); c.height = Math.round(ch * Math.ceil(cells.length / cols));
  let last = -1;
  while (paintStats().baked !== last) {
    last = paintStats().baked;
    for (let i = 0; i < cells.length; i++) {
      const X = (i % cols) * cw, Y = Math.floor(i / cols) * ch, cell = cells[i]!, before = paintStats().baked;
      g.fillStyle = cell.bg; g.fillRect(X, Y, cw + 1, ch + 1);
      cell.draw(X + cw / 2, Y + ch - h * foot);
      if (cell.label) { g.fillStyle = 'rgba(0,0,0,.55)'; g.font = '600 13px Gabarito, sans-serif'; g.fillText(cell.label, X + 8, Y + 17); }
      if (paintStats().baked !== before) await new Promise((r) => setTimeout(r, 15));
    }
  }
}
const cw = h * num('cw', 1.36), ch = h * num('ch', 1.24);

async function main() {
  const char = (id: string, o: Partial<Parameters<typeof paintChar>[2]>) => (x: number, y: number) => paintChar(g, id, { x, y, h, style, view, color: colorOf(CHAR_IDS.indexOf(id)), t: t0, mood, ...o });
  if (sheet === 'chars') await grid(chars.map((id) => ({ bg: BG[style], draw: char(id, { pose: (q.get('pose') ?? 'idle') as Pose }) })), num('cols', 4), cw, ch);
  else if (sheet === 'poses') await grid(chars.flatMap((id) => list('poses', POSES).map((pose) => ({ bg: BG[style], label: pose, draw: char(id, { pose: pose as Pose }) }))), num('cols', 7), cw, ch);
  else if (sheet === 'styles') await grid(list('styles', STYLES).flatMap((s) => chars.map((id) => ({ bg: BG[s as CharStyle2D], label: s, draw: char(id, { style: s as CharStyle2D, pose: (q.get('pose') ?? 'idle') as Pose }) }))), num('cols', 6), cw, ch);
  else if (sheet === 'moods') await grid(chars.flatMap((id) => MOODS.map((m) => ({ bg: BG[style], label: m, draw: char(id, { mood: m }) }))), num('cols', 10), cw, ch);
  else if (sheet === 'run') await grid(chars.flatMap((id) => { const p = (q.get('pose') ?? 'run') as Pose, n = num('n', 10); return Array.from({ length: n }, (_, i) => ({ bg: BG[style], draw: (x: number, y: number) => { g.fillStyle = '#17122b33'; g.fillRect(x - cw / 2, y, cw, 2); char(id, { pose: p, t: ((i + 0.5) / n) * POSE_SEC[p] + num('t', 0), legs: (q.get('legs') ?? undefined) as 'run' | undefined })(x, y); } })); }), num('n', 10), cw, ch);
  else if (sheet === 'busts') {
    const sizes = list('sizes', ['48', '96', '200']).map(Number), S = Math.max(...sizes) * 1.12;
    await grid(sizes.flatMap((s) => chars.map((id, i) => ({ bg: q.get('bg') ?? colorOf(i + 3), draw: (x: number, y: number) => paintBust(g, id, { x, y: y - S / 2, size: s, style, color: colorOf(CHAR_IDS.indexOf(id)), mood, t: t0 }) }))), chars.length > 6 ? 12 : chars.length, S, S, 0);
  } else if (sheet === 'bustStyles') {
    const s = num('size', 48);
    await grid(STYLES.flatMap((st) => chars.map((id) => ({ bg: BG[st], draw: (x: number, y: number) => paintBust(g, id, { x, y: y - s * 0.55, size: s, style: st, color: colorOf(CHAR_IDS.indexOf(id)), mood, t: t0 }) }))), chars.length * 2, s * 1.1, s * 1.1, 0);
  } else if (sheet === 'silhouettes') {
    const S = num('px', 40), cells = chars.map((id) => ({ bg: '#f6f7ff', draw: (x: number, y: number) => { const k = document.createElement('canvas'); k.width = k.height = S * 2; const kg = k.getContext('2d')!; paintChar(kg, id, { x: S, y: S * 1.6, h: S, t: t0, view, pose: (q.get('pose') ?? 'idle') as Pose }); kg.globalCompositeOperation = 'source-in'; kg.fillStyle = '#17122b'; kg.fillRect(0, 0, S * 2, S * 2); const z = num('zoom', 3); g.imageSmoothingEnabled = false; g.drawImage(k, x - S, y - S * 1.6); g.drawImage(k, x - S * z, y - S * (1.2 + 1.6 * z), S * 2 * z, S * 2 * z); g.imageSmoothingEnabled = true; } }));
    await grid(cells, 6, S * 6, S * 8, (S * 0.6) / h);
  } else if (sheet === 'host') {
    await loadHost();
    const poses = ['stand', 'present', 'mic', 'shrug', 'cheer'] as const, moods = ['happy', 'shock', 'smug', 'wink', 'dead'] as const;
    await grid(poses.map((pose, i) => ({ bg: ['#12d6df', '#f53d9b', '#35d07f', '#3d5bff', '#ffd60a'][i]!, draw: (x: number, y: number) => paintHost(g, { x, y, h, t: t0 + i * 1.3, talking: !q.has('quiet'), pose, mood: (q.get('mood') as 'happy') ?? moods[i] }) })), num('cols', 5), h * num('cw', 0.8), h * 1.12, 0.05);
  } else if (sheet === 'hands') await grid(chars.flatMap((id) => (['aim', 'carry', 'punch', 'run', 'cheer', 'idle'] as Pose[]).map((pose) => ({ bg: BG[style], label: pose, draw: (x: number, y: number) => { const o = { x, y, h, pose, t: t0, view, color: colorOf(0), face: (q.has('left') ? -1 : 1) as 1 | -1 }; paintChar(g, id, o); for (const w of ['lead', 'rear'] as const) { const p = handOf(id, o, w); g.strokeStyle = w === 'lead' ? '#ff0044' : '#0044ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(p.angle) * h * 0.2, p.y + Math.sin(p.angle) * h * 0.2); g.stroke(); } } }))), 6, cw, ch);
  else if (sheet === 'live' || sheet === 'bench') await live(sheet === 'bench');
  document.body.dataset.ready = '1';
}

/** A crowd of 150 in motion; the benchmark prints the cost of cached draws and of baking each style. */
async function live(bench: boolean) {
  c.width = 1920; c.height = 1080; c.style.width = '100vw';
  const crowd = Array.from({ length: num('n', 150) }, (_, i) => ({ id: chars[i % chars.length]!, x: 60 + ((i * 397) % 1800), y: 140 + Math.floor(i / 25) * 170, t: i * 0.37, pose: (['run', 'walk', 'dance', 'idle', 'cheer'] as Pose[])[i % 5]!, style: q.has('style') ? style : STYLES[Math.floor(i / 25) % STYLES.length]! }));
  const frame = (t: number) => { g.fillStyle = '#4a6d8c'; g.fillRect(0, 0, 1920, 1080); for (const p of crowd) paintChar(g, p.id, { x: p.x, y: p.y, h: 110, style: p.style, pose: p.pose, t: t + p.t, color: colorOf(Math.round(p.t / 0.37)), face: p.x % 2 ? 1 : -1 }); };
  if (!bench) { const loop = (now: number) => { frame(now / 1000); requestAnimationFrame(loop); }; requestAnimationFrame(loop); return; }
  const out: string[] = [];
  const small = document.createElement('canvas'); small.width = small.height = 4; const sg = small.getContext('2d', { willReadFrequently: true })!;
  for (const s of STYLES) {
    clearPaintCache(); const n0 = paintStats().baked, a = performance.now();
    for (const id of chars) { paintChar(sg, id, { x: 2, y: 4, h: 200, style: s, pose: 'run', t: 0.01 }); }
    const bakeMs = (performance.now() - a) / Math.max(1, paintStats().baked - n0);
    for (let i = 0; i < 300; i++) paintChar(sg, 'axl', { x: 2, y: 4, h: 200, style: s, pose: 'run', t: 0.01 });
    const b = performance.now(); for (let i = 0; i < 2000; i++) paintChar(sg, 'axl', { x: 2, y: 4, h: 200, style: s, pose: 'run', t: 0.01 });
    out.push(`${s.padEnd(10)} bake ${bakeMs.toFixed(2)} ms   cached ${((performance.now() - b) / 20).toFixed(3)} ms / 100 draws`);
  }
  clearPaintCache(); for (let i = 0; i < 260; i++) { frame(i / 60); await new Promise((r) => setTimeout(r, 1)); }
  const d = performance.now(); for (let i = 0; i < 60; i++) frame(4.4 + i / 60);
  out.push(`crowd of ${crowd.length} moving: ${((performance.now() - d) / 60).toFixed(2)} ms per frame (script side), cache ${(paintStats().bytes / 1e6).toFixed(1)} MB in ${paintStats().frames} drawings, strain ${paintStats().strain}`);
  document.title = 'bench'; document.body.dataset.bench = out.join('\n');
  const pre = document.createElement('pre'); pre.textContent = out.join('\n'); pre.style.cssText = 'padding:14px;font-size:15px'; document.body.prepend(pre); console.log(out.join('\n'));
}
void main();
