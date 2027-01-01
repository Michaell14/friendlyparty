/** The pictures people post: a poster of your character with place, points and awards, and prints from the album. Loaded at the finale only. */
import { charById } from '@/characters/roster';
import { paintBust, paintChar } from '@/characters/paint';
import { placeOf } from '@/shared/night';
import { PLAYER_COLORS, type ShellState } from '@/shared/protocol';
import type { Pid } from '@/shared/types';
import { splitCaption } from '@/shell/albumPrint';
import { ordinal } from './words';

const W = 1080, H = 1350, INK = '#17122b', PHOSPHOR = '#f6f7ff', BARS = ['#ffd60a', '#12d6df', '#35d07f', '#f53d9b', '#ff4438', '#3d5bff'];

export async function drawCard(s: ShellState, pid: Pid): Promise<File> {
  const m = s.players.find((p) => p.id === pid)!, order = s.finale!.order, place = placeOf(s.finale!, pid);
  const awards = s.finale!.awards.filter((a) => a.pid === pid);
  await Promise.all([document.fonts.load('40px "Bagel Fat One"', 'Aé'), document.fonts.load('700 40px Gabarito', 'Aé')]).catch(() => {});
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const display = (px: number) => { g.font = `${px}px "Bagel Fat One", sans-serif`; };
  const body = (px: number, w = 700) => { g.font = `${w} ${px}px Gabarito, sans-serif`; };
  /** Largest size that keeps `text` inside `max` px. */
  const fitted = (text: string, px: number, max: number) => { display(px); const w = g.measureText(text).width; if (w > max) display(Math.floor((px * max) / w)); };
  const panel = (x: number, y: number, w: number, h: number, fill: string, r = 34) => {
    g.fillStyle = INK; g.beginPath(); g.roundRect(x, y + 12, w, h, r); g.fill();
    g.fillStyle = fill; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke();
  };

  const { color } = PLAYER_COLORS[m.slot]!;
  g.fillStyle = color; g.fillRect(0, 0, W, H);
  g.strokeStyle = INK; g.globalAlpha = 0.1; g.lineWidth = 62;
  for (let r = 150; r < 1100; r += 140) { g.beginPath(); g.arc(W * 0.5, 610, r, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;

  // Masthead
  g.fillStyle = INK; g.fillRect(0, 0, W, 132);
  g.fillStyle = PHOSPHOR; g.textBaseline = 'middle'; display(62); g.fillText('Friendly Party', 54, 68);
  body(30); g.textAlign = 'right'; g.fillText('It was friendly when we started.', W - 54, 70); g.textAlign = 'left';
  BARS.forEach((b, i) => { g.fillStyle = b; g.fillRect((i * W) / 6, 132, W / 6 + 1, 20); });

  // The place, as big as a channel number, with the star stepping in front of its tail.
  g.fillStyle = PHOSPHOR; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineWidth = 26;
  display(300); const big = ordinal(place);
  g.strokeText(big, 34, 322); g.fillText(big, 34, 322);
  paintChar(g, m.char, { x: 752, y: 1000, h: 640, color: m.color, pose: 'cheer', mood: 'happy', t: 0.35, face: -1 });

  // Caption strap
  panel(54, 930, 700, 132, PHOSPHOR); g.fillStyle = INK; fitted(m.name, 92, 630); g.fillText(m.name, 90, 1000);
  g.fillStyle = INK; g.beginPath(); g.roundRect(54, 1052, 560, 64, [0, 0, 26, 26]); g.fill();
  g.fillStyle = PHOSPHOR; body(32); g.fillText(charById(m.char).show, 90, 1084, 500);

  panel(786, 950, 240, 160, BARS[0]!); g.fillStyle = INK; g.textAlign = 'center'; display(88); g.fillText(String(m.score), 906, 1016); body(30, 800); g.fillText(m.score === 1 ? 'point' : 'points', 906, 1078); g.textAlign = 'left';

  // Bottom row: awards if there are any, otherwise the cast.
  if (awards.length) {
    const w = (W - 108 - (awards.length - 1) * 24) / awards.length;
    awards.forEach((a, i) => { const x = 54 + i * (w + 24); panel(x, 1160, w, 130, PHOSPHOR, 28); g.fillStyle = INK; fitted(a.title, 46, w - 56); g.fillText(a.title, x + 28, 1208); body(28, 600); g.fillText(a.blurb, x + 28, 1256, w - 56); });
  } else {
    const list = order.map((id) => s.players.find((p) => p.id === id)!).filter(Boolean), step = Math.min(124, (W - 108) / list.length);
    panel(54, 1160, W - 108, 130, PHOSPHOR, 28);
    list.forEach((p, i) => { const x = 54 + (W - 108) / 2 + (i - (list.length - 1) / 2) * (step - 6); paintBust(g, p.char, { x, y: 1226, size: 100, color: p.color, t: 0.4 }); });
  }

  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
  return new File([blob], `friendly-party-${ordinal(place)}.png`, { type: 'image/png' });
}

/** A photo from tonight's album as a print to keep: taped to a card in the network's colours. */
export async function drawPrint(photo: string, caption: string, color: string, no: number): Promise<File> {
  const S = 1080, img = new Image(), [game, text] = splitCaption(caption);
  img.src = photo;
  await Promise.all([img.decode(), document.fonts.load('40px "Bagel Fat One"', 'Aé'), document.fonts.load('800 40px Gabarito', 'Aé')]);
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d')!;
  const body = (px: number, w: number) => { g.font = `${w} ${px}px Gabarito, sans-serif`; };
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  g.strokeStyle = INK; g.globalAlpha = 0.1; g.lineWidth = 62;
  for (let r = 90; r < 1000; r += 140) { g.beginPath(); g.arc(S / 2, 610, r, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;
  g.fillStyle = INK; g.fillRect(0, 0, S, 132);
  g.fillStyle = PHOSPHOR; g.textBaseline = 'middle'; g.font = '62px "Bagel Fat One", sans-serif'; g.fillText('Friendly Party', 54, 68);
  body(30, 700); g.textAlign = 'right'; g.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), S - 54, 70);
  BARS.forEach((b, i) => { g.fillStyle = b; g.fillRect((i * S) / 6, 132, S / 6 + 1, 20); });

  // The print, a little crooked, as if somebody had stuck it on by hand
  const w = 984, pw = 924, ph = Math.round((pw * 9) / 16), h = ph + 232;
  g.translate(S / 2, 622); g.rotate((no % 2 ? -1 : 1) * 0.018);
  g.fillStyle = INK; g.beginPath(); g.roundRect(-w / 2, -h / 2 + 14, w, h, 18); g.fill();
  g.fillStyle = PHOSPHOR; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.fill(); g.stroke();
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, -pw / 2, -h / 2 + 30, pw, ph); g.lineWidth = 7; g.strokeRect(-pw / 2, -h / 2 + 30, pw, ph);
  g.textAlign = 'center'; g.fillStyle = '#5d5680'; body(34, 700);
  const foot = -h / 2 + 30 + ph;
  // One line if it fits in a good size, two otherwise
  const words = text.split(' '); let size = 50, lines = [text];
  body(size, 800);
  if (g.measureText(text).width > pw) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) { const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], wide = Math.max(...two.map((x) => g.measureText(x).width)); if (wide < best) { best = wide; lines = two; } }
    if (best > pw) size = Math.floor((size * pw) / best);
  }
  body(34, 700); g.fillText(game, 0, foot + (lines.length > 1 ? 42 : 66));
  g.fillStyle = INK; body(size, 800); lines.forEach((x, i) => g.fillText(x, 0, foot + (lines.length > 1 ? 96 : 128) + i * 54));
  g.rotate(-0.035); g.fillStyle = color === BARS[0] ? BARS[1]! : BARS[0]!; g.strokeStyle = INK; g.lineWidth = 7; g.fillRect(-120, -h / 2 - 30, 240, 58); g.strokeRect(-120, -h / 2 - 30, 240, 58);

  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/jpeg', 0.92));
  return new File([blob], `friendly-party-photo-${no}.jpg`, { type: 'image/jpeg' });
}

export async function shareCard(file: File, text: string): Promise<'shared' | 'saved'> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(file);
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
