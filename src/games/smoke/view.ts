import { defineView2D } from '@/engine/view';
export default defineView2D<any>((v) => ({ frame(s) { v.g.fillStyle = '#12d6df'; v.g.fillRect(0, 0, 1920, 1080); for (const p of s.ps) { v.char(p.id, { x: p.x, y: p.y, h: 180 }); v.tag(p.id, p.x, p.y - 190); } } }));
