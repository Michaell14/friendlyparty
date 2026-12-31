/** Body parts every cast member is assembled from: eyes, brows, mouths, hands, legs, shoes and the odd dizzy star. */
import { INK, K, mix, type D, type Limb, type Pen, type Sh } from './pen';
import { rad, type Arm, type Face, type Foot, type Hand, type Rig } from './rig';

/** Everything a character function needs. Single letters because the drawing code reads like notation. */
export interface Cx {
  p: Pen; r: Rig; f: Face;
  /** Palette: main, dark, light, accent, detail; player colour and its shadow. */
  m: string; d: string; l: string; a: string; e: string; c: string; cd: string;
  /** View flags. */
  side: boolean; back: boolean;
  /** Legs of a seated figure, drawn last because they stick out towards us. */
  lap: Sh[];
}

export const DARK = '#241a3d', WHITE = '#f6f7ff', MOUTH = '#6d1436', TONGUE = '#ff6b81';

/* ---------------------------------------------------------------- faces */

export interface EyeOpts {
  /** Lid colour. */
  lid: string;
  iris?: string;
  /** Pupil radius as a share of the eye. */
  pr?: number;
  white?: string;
  /** Ink for closed eyes and crosses (light on dark masks). */
  ink?: string;
  brow?: { c?: string; w?: number; up?: number; len?: number } | null;
  /** Upper lash flick length. */
  lash?: number;
  w?: number;
  /** The only eye in the face: it stays open when happy, because one big closed arc looks like a frown. */
  one?: boolean;
}

/** One eye. `s` is -1 for the eye away from the facing direction, 1 for the leading one, 0 for a single eye. */
export function eye(x: Cx, cx: number, cy: number, rx: number, ry: number, s: number, o: EyeOpts) {
  const { p } = x, f: Face = o.one && x.f.sp === 'arc' ? { ...x.f, sp: '', low: 0.16, lid: 0, pup: 1.14, ly: -0.2 } : x.f, ink = o.ink ?? INK, w = 2.5;
  rx *= f.wide; ry *= f.wide;
  if (f.sp === 'x') { const q = Math.min(rx, ry) * 0.72; p.l(p.arc([cx - q, cy - q, cx + q, cy + q]), w * 1.1, ink).eye = true; p.l(p.arc([cx + q, cy - q, cx - q, cy + q]), w * 1.1, ink).eye = true; }
  else if (f.sp === 'heart') { p.f(p.heart(cx, cy, Math.max(rx, ry) * 1.12), '#ff3b6b', { w: 0.8, eye: true }); p.h(p.ell(cx - rx * 0.45, cy - ry * 0.45, rx * 0.2, ry * 0.16, -0.5)); }
  else if (f.sp === 'arc') p.l(p.arc([cx - rx, cy + ry * 0.3, cx - rx * 0.55, cy - ry * 0.4, cx, cy - ry * 0.62, cx + rx * 0.55, cy - ry * 0.4, cx + rx, cy + ry * 0.3]), w * 1.1, ink).eye = true;
  else if (f.sp === 'shut' && f.ba > 0) p.l(p.poly([cx - (s || 1) * -rx * 0.8, cy - ry * 0.55, cx - (s || 1) * rx * 0.7, cy + ry * 0.05, cx - (s || 1) * -rx * 0.8, cy + ry * 0.6], 0.6, false), w * 1.1, ink).eye = true;
  else if (f.sp === 'shut') p.l(p.arc([cx - rx * 0.95, cy, cx - rx * 0.4, cy + ry * 0.42, cx + rx * 0.4, cy + ry * 0.42, cx + rx * 0.95, cy]), w, ink).eye = true;
  else {
    const shut = f.lid >= 0.95;
    p.f(p.ell(cx, cy, rx, ry), shut ? o.lid : (o.white ?? WHITE), { w: o.w ?? 0.8, s: shut ? undefined : null, eye: true });
    if (shut) p.kl(p.arc([cx - rx, cy + ry * 0.18, cx, cy + ry * 0.62, cx + rx, cy + ry * 0.18]), w * 0.9, INK);
    else if (f.sp === 'spiral') {
      const q: number[] = [];
      for (let i = 0; i < 16; i++) { const a = i * 0.75 + x.r.o * (s || 1), k = (i / 15) * 0.86; q.push(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); }
      p.kl(p.arc(q), 1.7, INK);
    } else {
      const pr = (o.pr ?? 0.62) * f.pup, px = cx + f.lx * rx * 0.34 + rx * (x.side ? 0.24 : s ? 0.13 : 0), py = cy + f.ly * ry * 0.34 + ry * 0.05, q = Math.min(rx, ry);
      if (o.iris) { p.k(p.ell(px, py, q * pr * 1.12, q * pr * 1.12), o.iris).eye = true; p.k(p.ell(px, py, q * pr * 0.62, q * pr * 0.62), INK).eye = true; }
      else p.k(p.ell(px, py, rx * pr, ry * pr), INK).eye = true;
      p.k(p.ell(px - q * pr * 0.34, py - q * pr * 0.42, q * pr * 0.34), '#ffffff').eye = true;
      if (p.fine) p.k(p.ell(px + q * pr * 0.34, py + q * pr * 0.4, q * pr * 0.15), '#ffffff', 0.9);
      const inner = -(s || 0), raise = f.as && s > 0 ? 0.16 : 0;
      if (f.lid > 0.02) {
        const yl = cy - ry + 2 * ry * (f.lid - raise), k = f.ba * ry * 0.42, yi = yl + (s ? k : 0), yo = yl - (s ? k * 0.5 : 0), L = inner < 0 ? yi : yo, R = inner < 0 ? yo : yi;
        p.k(p.poly([cx - rx * 1.3, cy - ry * 1.4, cx + rx * 1.3, cy - ry * 1.4, cx + rx * 1.3, R, cx - rx * 1.3, L]), o.lid);
        p.kl(p.arc([cx - rx * 1.2, L, cx, (L + R) / 2 + ry * 0.06, cx + rx * 1.2, R]), 1.9, INK);
      }
      if (f.low > 0.02) { const yb = cy + ry - 2 * ry * f.low * 0.7; p.k(p.blob([cx - rx * 1.2, yb + ry * 0.35, cx, yb - ry * 0.12, cx + rx * 1.2, yb + ry * 0.35, cx + rx * 1.2, cy + ry * 1.6, cx - rx * 1.2, cy + ry * 1.6]), o.lid); p.kl(p.arc([cx - rx * 1.1, yb + ry * 0.3, cx, yb - ry * 0.12, cx + rx * 1.1, yb + ry * 0.3]), 1.5, INK); }
    }
    if (o.lash) { const e = s || 1, k = o.lash; p.l(p.arc([cx + e * rx * 0.72, cy - ry * 0.72, cx + e * (rx + k * 0.5), cy - ry * 0.8 - k * 0.3, cx + e * (rx + k), cy - ry - k * 0.55]), 2, INK); }
  }
  if (o.brow !== null) brow(x, cx, cy - ry, rx, s || 1, o.brow ?? {});
  if (f.tear && s > 0) { const t = p.f(p.blob([K + cx + rx * 0.5, cy + ry * 0.75, cx + rx * 0.5 + 2.6, cy + ry * 0.75 + 5, cx + rx * 0.5, cy + ry * 0.75 + 7.4, cx + rx * 0.5 - 2.6, cy + ry * 0.75 + 5]), '#6fd3ff', { w: 0.7, s: null }); p.into(t); p.h(p.ell(cx + rx * 0.5 - 0.8, cy + ry * 0.75 + 4.8, 0.7, 1.2), 0.9); }
}

export function brow(x: Cx, cx: number, top: number, rx: number, s: number, o: { c?: string; w?: number; up?: number; len?: number }) {
  const { p, f } = x, y = top - (o.up ?? 2.6) - f.by * 2.6 - (f.as && s > 0 ? 2.4 : 0), k = (o.len ?? 1) * rx, a = f.ba * 2.8;
  p.l(p.arc([cx - s * k * 0.85, y + a + 0.9, cx + s * k * 0.1, y - 1 - f.by * 0.4, cx + s * k, y - a * 0.55 + 1.2]), o.w ?? 2.4, o.c ?? INK);
}

export interface MouthOpts { teeth?: 'row' | 'shark' | 'buck' | 'fang' | 'fangs'; c?: string; tongue?: string; ink?: string; lw?: number; ticks?: boolean }
/** `w` is half the width at rest. */
export function mouth(x: Cx, cx: number, cy: number, w: number, o: MouthOpts = {}) {
  const { p, f } = x, ink = o.ink ?? INK, lw = o.lw ?? 2.2, mc = f.mc, as = f.as * 0.14;
  w *= f.mw;
  const yl = cy - mc * w * (0.32 - as), yr = cy - mc * w * (0.32 + as), ym = cy + mc * w * 0.2;
  if (f.mo < 0.08) {
    p.l(p.arc([cx - w, yl, cx - w * 0.5, (yl + ym) / 2 + mc * w * 0.1, cx, ym, cx + w * 0.5, (yr + ym) / 2 + mc * w * 0.1, cx + w, yr]), lw, ink);
    if (o.ticks !== false && mc > 0.4 && p.fine) { p.l(p.arc([cx - w - 1.4, yl + 0.9, cx - w - 0.4, yl - 1.3]), lw * 0.85, ink); p.l(p.arc([cx + w + 0.4, yr - 1.3, cx + w + 1.4, yr + 0.9]), lw * 0.85, ink); }
    if (o.teeth === 'fang' || o.teeth === 'fangs') { p.f(p.poly([cx + w * 0.3, cy + mc * w * 0.08, cx + w * 0.72, cy - mc * w * 0.06, K + cx + w * 0.54, cy + w * 0.5], 0.4), WHITE, { w: 0.7, s: null }); if (o.teeth === 'fangs') p.f(p.poly([cx - w * 0.72, cy - mc * w * 0.06, cx - w * 0.3, cy + mc * w * 0.08, K + cx - w * 0.54, cy + w * 0.5], 0.4), WHITE, { w: 0.7, s: null }); }
    return;
  }
  const h = f.mo * w * 1.15, up = f.mc < 0.2 ? h * 0.3 : 0, smile = Math.max(0, mc), top = mc < 0 ? cy - h * 0.35 : cy + mc * w * 0.1 - up, bot = cy + h * 0.72 + smile * w * 0.2;
  const round = Math.abs(mc) < 0.35;
  const d: D = round ? p.ell(cx, cy + h * 0.12, w * 0.9, h * 0.62) : mc > 0
    ? p.blob([K + cx - w, yl, cx - w * 0.5, (yl + top) / 2 + 0.5, cx, top, cx + w * 0.5, (yr + top) / 2 + 0.5, K + cx + w, yr, cx + w * 0.62, bot - h * 0.28, cx, bot, cx - w * 0.62, bot - h * 0.28])
    : p.blob([cx - w * 0.95, cy + h * 0.42, cx - w * 0.6, top, cx, top - h * 0.12, cx + w * 0.6, top, cx + w * 0.95, cy + h * 0.42, cx, cy + h * 0.3]);
  p.f(d, o.c ?? MOUTH, { w: 0.85, s: null });
  if (f.teeth || o.teeth === 'row') {
    p.k(p.poly([cx - w * 1.1, top - h, cx + w * 1.1, top - h, cx + w * 1.1, top + h * (f.teeth ? 0.4 : 0.26), cx - w * 1.1, top + h * (f.teeth ? 0.4 : 0.26)]), WHITE);
    if (f.teeth) { p.k(p.poly([cx - w * 1.1, bot, cx + w * 1.1, bot, cx + w * 1.1, top + h * 0.52, cx - w * 1.1, top + h * 0.52]), WHITE); if (p.fine) for (const k of [-0.5, 0, 0.5]) p.kl(p.arc([cx + w * k, top - h, cx + w * k, bot + h]), 0.9, INK, 0.5); }
  }
  if (o.teeth === 'shark') for (let i = -2; i <= 2; i++) p.k(p.poly([cx + (i - 0.5) * w * 0.4, top - h * 0.5, cx + (i + 0.5) * w * 0.4, top - h * 0.5, cx + i * w * 0.4, top + h * 0.42]), WHITE);
  if (!f.teeth) {
    if (o.teeth === 'buck') { p.k(p.rr(cx - w * 0.42, top - h * 0.6, w * 0.4, h * 0.6 + w * 0.36, 0.8), WHITE); p.k(p.rr(cx + w * 0.02, top - h * 0.6, w * 0.4, h * 0.6 + w * 0.36, 0.8), WHITE); }
    if (o.teeth === 'fang' || o.teeth === 'fangs') { p.k(p.poly([cx + w * 0.3, top - h * 0.4, cx + w * 0.78, top - h * 0.4, cx + w * 0.54, top + h * 0.5 + 1], 0.3), WHITE); if (o.teeth === 'fangs') p.k(p.poly([cx - w * 0.78, top - h * 0.4, cx - w * 0.3, top - h * 0.4, cx - w * 0.54, top + h * 0.5 + 1], 0.3), WHITE); }
    p.k(p.ell(cx + w * 0.05, bot + h * 0.08, w * 0.55, h * 0.36), o.tongue ?? TONGUE);
  }
  if (f.tongue) { p.f(p.blob([cx + w * 0.1, cy + h * 0.25, cx + w * 0.62, cy + h * 0.25, cx + w * 0.72, cy + h * 0.6 + w * 0.5, cx + w * 0.36, cy + h * 0.6 + w * 0.78, cx, cy + h * 0.6 + w * 0.5]), o.tongue ?? TONGUE, { w: 0.75 }); p.kl(p.arc([cx + w * 0.36, cy + h * 0.3, cx + w * 0.36, cy + h * 0.6 + w * 0.35]), 1.1, '#c93a58'); }
}

export const blush = (x: Cx, cx: number, cy: number, r: number, c: string, a = 0.55) => x.p.k(x.p.ell(cx, cy, r * 1.25, r * 0.8), c, a);

/* ---------------------------------------------------------------- arms and hands */

/** Arm axis from a shoulder. Returns the limb so callers can add cuffs. */
export function armLimb(p: Pen, a: Arm, sx: number, sy: number, len: number, w0: number, w1: number, bulge = 0): Limb {
  const t = rad(a.a), R = len * a.r, dx = Math.sin(t), dy = Math.cos(t), hx = sx + dx * R, hy = sy + dy * R, k = a.b * len * (0.16 + Math.max(0, 1 - a.r) * 0.95), px = dy * k, py = -dx * k;
  return p.limb(sx, sy, sx + dx * R * 0.35 + px, sy + dy * R * 0.35 + py, sx + dx * R * 0.72 + px, sy + dy * R * 0.72 + py, hx, hy, w0, w1, bulge);
}
/** Which way the thumb points for this arm: towards the body when hanging, towards the head when raised. */
export const thumb = (x: Cx, first: boolean, a: Arm) => (x.side ? (Math.abs(a.a) > 125 ? -1 : 1) : (first ? 1 : -1) * (Math.abs(a.a) > 100 ? -1 : 1) * (x.back ? -1 : 1));

export function hand(x: Cx, l: { x: number; y: number; r: number }, q: number, kind: Hand, th: number, c: string, closed = false) {
  const { p } = x;
  p.at(l.x, l.y, l.r, th * q, q, () => {
    const put = (pts: number[]) => p.f(p.blob(pts), c, closed ? {} : { o: p.arc(pts) });
    const fold = mix(c, INK, 0.62);
    if (kind === 3) { put([-0.55, -0.45, -0.85, 0.3, -1.2, 1.15, -0.84, 1.5, -0.42, 1, -0.36, 1.78, 0.08, 1.9, 0.26, 1, 0.62, 1.62, 1, 1.36, 0.76, 0.62, 1.4, 0.72, 1.5, 0.28, 0.78, -0.2, 0.5, -0.45]); return; }
    if (kind === 2) p.f(p.blob([-0.72, 0.6, -0.72, 1.9, -0.42, 2.28, -0.1, 1.9, -0.06, 0.6]), c);
    if (kind === 4) { p.f(p.blob([-0.92, 0.6, -1.05, 1.75, -0.76, 2.05, -0.46, 1.75, -0.36, 0.6]), c); p.f(p.blob([0.4, 0.6, 0.5, 1.9, 0.78, 2.2, 1.08, 1.85, 0.94, 0.5]), c); }
    if (kind === 0) {
      p.f(p.ell(0.92, 0.42, 0.42, 0.68, -0.5), c);
      put([-0.55, -0.45, -0.94, 0.4, -0.66, 1.28, 0.04, 1.55, 0.68, 1.22, 0.9, 0.4, 0.5, -0.45]);
    } else {
      put([-0.55, -0.45, -1, 0.35, -0.82, 1.1, 0, 1.38, 0.82, 1.1, 1, 0.35, 0.5, -0.45]);
      if (p.fine) { p.kl(p.arc([-0.3, 1.5, -0.26, 0.85]), 1.3, fold); p.kl(p.arc([0.24, 1.5, 0.24, 0.85]), 1.3, fold); }
      p.f(p.ell(0.62, 0.5, 0.4, 0.66, 0.9), c, { w: 0.85 });
    }
  });
}
/** Band around a limb end: cuffs, wristbands, glove rims. */
export function cuff(p: Pen, l: Limb, w: number, h: number, c: string, back = 0) {
  p.at(l.x, l.y, l.r, 1, 1, () => p.f(p.rr(-w, -h - back, w * 2, h, Math.min(h * 0.45, 1.6)), c, {}));
}

/* ---------------------------------------------------------------- legs */

export interface LegSpec {
  /** Hip in body space, resting foot x, ankle height. */
  hx: number; hy: number; fx: number; ah: number;
  w0: number; w1: number; c: string;
  /** Shoe in a frame with the ankle at 0,0, the sole at y = ah and the toe towards +x. */
  shoe: () => void;
}
/** Hips move with the body, feet stay where the pose planted them, and the leg stretches between like a rubber hose. */
export function leg(x: Cx, ft: Foot, hipY: number, l: LegSpec) {
  if (x.r.ghost) return;
  const { p, r } = x, co = Math.cos(r.r), si = Math.sin(r.r), oy = l.hy - hipY;
  const hx = r.x + co * r.sx * l.hx - si * r.sy * oy, hy = hipY + r.y + si * r.sx * l.hx + co * r.sy * oy;
  // A pitched foot stands on its toe or heel, so the ankle has to come up or the shoe would sink into the floor.
  const toe = Math.max(10.5 * Math.sin(ft.a), -5 * Math.sin(ft.a)) + l.ah * Math.cos(ft.a), ax = l.fx + ft.x, ay = r.w ? -l.ah + ft.y : Math.min(-l.ah + ft.y, -toe), rest = Math.abs(l.hy) - l.ah, dist = Math.hypot(ax - hx, ay - hy), knee = Math.min(7, Math.max(0, rest * 1.12 - dist) * 0.75) * (x.back ? -0.5 : 1) + Math.max(0, -ft.y) * 0.28;
  const b = p.limb(hx, hy, hx + (ax - hx) * 0.3 + knee, hy + (ay - hy) * 0.35, hx + (ax - hx) * 0.72 + knee, hy + (ay - hy) * 0.7, ax, ay, l.w0, l.w1);
  const from = p.out.length;
  p.f(b.d, l.c, { o: b.o });
  p.at(ax, ay, ft.a, x.side ? 1 : 0.86, 1, l.shoe);
  if (r.sit && !x.back) x.lap.push(...p.out.splice(from));
}

/** Rounded shoe with a sole. `n` is length, `ah` ankle height. */
export function shoe(p: Pen, n: number, ah: number, c: string, sole: string | null = null, w = 4.4) {
  p.f(p.blob([-w, -1.5, -w - 0.9, ah * 0.55, K - w - 0.6, ah, K + n * 0.98, ah, n + 0.6, ah * 0.55, n * 0.6, ah * 0.06, w * 0.75, -1.5]), c);
  if (sole) p.k(p.rr(-w - 3, ah - 1.9, n + w + 6, 4, 0), sole);
  p.h(p.ell(n * 0.62, ah * 0.36, n * 0.16, 0.9, 0.35), 0.6);
}

/* ---------------------------------------------------------------- symbols */

export function dizzyStars(x: Cx, cx: number, cy: number, rx: number) {
  const { p, r } = x;
  for (const back of [true, false]) for (let i = 0; i < 4; i++) {
    const a = r.o + (i * Math.PI) / 2, s = Math.sin(a);
    if (s < 0 !== back) continue;
    p.f(p.star(cx + Math.cos(a) * rx, cy + s * rx * 0.24, 5.4 + s * 1.1, 5, 0.5, r.o + i, 0.5), i % 2 ? '#ffd60a' : '#fff3a0', { w: 0.8, s: null });
  }
}
export function zzz(x: Cx, cx: number, cy: number) {
  const { p, r } = x, u = r.o / (Math.PI * 2);
  for (let i = 0; i < 3; i++) {
    const t = (u + i / 3) % 1, q = 2.2 + t * 3.4, X = cx + t * 13 + Math.sin(t * 6) * 1.5, Y = cy - t * 21, a = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
    p.l(p.poly([X - q, Y - q, X + q, Y - q, X - q, Y + q, X + q, Y + q], 0, false), 4.4, INK, a); p.l(p.poly([X - q, Y - q, X + q, Y - q, X - q, Y + q, X + q, Y + q], 0, false), 2, '#ffffff', a);
  }
}
