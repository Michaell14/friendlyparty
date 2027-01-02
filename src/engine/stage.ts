/**
 * Hosts one minigame view on a page: canvases, render loop, automatic quality, particles, tags.
 * Three.js is only downloaded when a 3D game is about to start.
 */
import type { GameEvent } from '@/shared/runner';
import type { GameMeta, Pid, PlayerInfo } from '@/shared/types';
import { createRng } from '@/shared/rng';
import { paintChar } from '@/characters/paint';
import type { CharStyle2D, CharStyle3D, HudState } from '@/shared/types';
import { audio } from './audio';
import { calmNow } from './calm';
import { createFx2D } from './fx2d';
import { Tags } from './tag';
import { SnapshotBuffer } from './snapshots';
import { Governor, MIN_GAP_MS } from './governor';
import { H, W, type GameView, type Quality, type View2D, type View3D, type ViewFactory } from './view';

/** Looks over the stage's shoulder and photographs the good moments, see shell/albumShutter.ts. */
export interface Shutter {
  event(ev: GameEvent): void;
  hud(h: HudState): void;
  /** Right after a frame was drawn, in the same task: later a WebGL canvas has lost its pixels. `clock` in seconds; `struggling`: frames come too slowly already. */
  frame(base: HTMLCanvasElement, over: HTMLCanvasElement | null, clock: number, struggling: boolean): void;
}

export interface StageOpts {
  meta: GameMeta;
  players: PlayerInfo[];
  teams: Pid[][];
  solo: Pid | null;
  factory: ViewFactory<any>;
  /** Banner and HUD live in the shell's DOM. */
  onBanner?: (ev: Extract<GameEvent, { e: 'banner' }>) => void;
  onHud?: (hud: any) => void;
  onError?: (err: unknown) => void;
  calm?: boolean;
  shutter?: Shutter;
  /** Harness: no rAF loop, the caller drives frames. */
  manual?: boolean;
}

export interface FrameStats { frameMs: number; fps: number; quality: Quality; scale: number; drawCalls: number; triangles: number }

export class Stage {
  readonly el: HTMLDivElement;
  readonly buffer: SnapshotBuffer;
  readonly stats: FrameStats = { frameMs: 0, fps: 60, quality: 'high', scale: 1, drawCalls: 0, triangles: 0 };
  private opts: StageOpts;
  private base: HTMLCanvasElement;
  private over: HTMLCanvasElement | null = null;
  private view: GameView<any> | null = null;
  private tags: Tags | null = null;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private dead = false;
  private cssW = 0;
  private cssH = 0;
  private ro: ResizeObserver;
  private lastHud: any = null;
  private resizeGl: ((w: number, h: number, scale: number) => void) | null = null;
  private renderFrame: (dt: number, state: any) => void = () => {};
  private catchUp: ((sec: number) => void) | null = null;
  private disposers: (() => void)[] = [];
  private governor = new Governor(this.stats);
  private failures = 0;
  /** Whether the view has drawn anything yet, and whether it has been told who won. */
  private drawn = false;
  private ended = false;

  constructor(parent: HTMLElement, opts: StageOpts) {
    this.opts = opts;
    this.buffer = new SnapshotBuffer(opts.meta);
    this.el = document.createElement('div');
    this.el.className = 'stage';
    this.el.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#000;contain:strict';
    this.base = this.canvas();
    this.base.style.visibility = 'hidden'; // the canvas of the 3D games still holds the last picture of the one before
    parent.appendChild(this.el);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);
  }

  private canvas() {
    const c = document.createElement('canvas');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.el.appendChild(c);
    return c;
  }

  async start(): Promise<void> {
    const { meta, players, teams, solo, factory } = this.opts;
    const byId = new Map(players.map((p) => [p.id, p]));
    const calm = this.opts.calm ?? calmNow();
    const tags = this.tags = new Tags(calm);
    // Six or more people make enough sparks by themselves.
    const density = (players.length >= 6 ? 0.7 : 1) * (calm ? 0.5 : 1);
    const self = this;
    const common = {
      meta, players, teams, solo, calm,
      player: (pid: Pid) => byId.get(pid)!,
      get time() { return self.buffer.time; },
      get clock() { return self.clock; },
      get quality() { return self.stats.quality; },
      rng: createRng(0xf00d),
      sfx: (name: any, o?: any) => audio.sfx(name, o),
    };
    // Canvas text silently falls back if a font is not ready, so wait for the ones in use, accents included.
    await Promise.all(['400 40px "Bagel Fat One"', '800 40px Gabarito', ...(factory.fonts ?? []).map((f) => `400 40px "${f}"`)].map((f) => document.fonts.load(f, 'Aé').catch(() => null)));
    if (this.dead) return;
    if (factory.kind === '2d') {
      const g = this.base.getContext('2d', { alpha: false })!;
      const fx = createFx2D(g, { calm, density, quality: () => self.stats.quality });
      const v: View2D = {
        ...common, g, fx,
        get time() { return self.buffer.time; }, get clock() { return self.clock; }, get quality() { return self.stats.quality; },
        tag: (pid, x, y, o) => tags.draw(g, byId.get(pid)!, x, y, o),
        char: (pid, o) => { const p = byId.get(pid)!; paintChar(g, p.char, { style: meta.charStyle as CharStyle2D, color: p.color, t: self.clock + p.slot * 0.37, ...o }); },
      };
      this.view = await factory.create(v);
      this.renderFrame = (dt, state) => {
        const k = this.base.width / W;
        fx.begin(dt);
        g.setTransform(k, 0, 0, k, 0, 0);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
        if (fx.offset.x || fx.offset.y || fx.offset.rot) { g.translate(W / 2 + fx.offset.x, H / 2 + fx.offset.y); g.rotate(fx.offset.rot); g.scale(1.03, 1.03); g.translate(-W / 2, -H / 2); }
        g.save();
        this.view!.frame(state, dt * fx.timeScale);
        g.restore();
        fx.end();
      };
      this.catchUp = fx.late;
      this.disposers.push(() => fx.clear());
    } else {
      const three = await import('./stage3d');
      if (this.dead) return;
      this.over = this.canvas();
      const g = this.over.getContext('2d')!;
      const fx = createFx2D(g, { calm, density, quality: () => self.stats.quality });
      const world = three.createWorld(this.base, { calm, density, quality: () => self.stats.quality });
      this.base = world.renderer.domElement; // it took the place of the plain canvas
      const spot = { x: 0, y: 0, visible: false };
      const v: View3D = {
        ...common, g, fx, scene: world.scene, camera: world.camera, renderer: world.renderer, kit: world.kit,
        get time() { return self.buffer.time; }, get clock() { return self.clock; }, get quality() { return self.stats.quality; },
        tag: (pid, x, y, o) => tags.draw(g, byId.get(pid)!, x, y, o),
        char: (pid, o) => { const p = byId.get(pid)!; return world.char(p.char, { style: meta.charStyle as CharStyle3D, color: p.color, ...o }); },
        project: (p) => world.project(p),
        tag3: (pid, p, o) => { const q = world.project(p, spot); if (q.visible) tags.draw(g, byId.get(pid)!, q.x, q.y, o); },
      };
      this.resizeGl = world.resize; this.catchUp = (sec) => { world.kit.catchUp(sec); fx.late(sec); };
      this.disposers.push(() => { fx.clear(); world.dispose(); });
      this.view = await factory.create(v);
      this.renderFrame = (dt, state) => {
        const k = this.over!.width / W;
        fx.begin(dt);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, this.over!.width, this.over!.height);
        g.setTransform(k, 0, 0, k, 0, 0);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        const d = dt * fx.timeScale;
        world.before(d);
        g.save();
        this.view!.frame(state, d);
        g.restore();
        fx.end();
        world.render(d, this.blind);
        this.stats.drawCalls = world.renderer.info.render.calls;
        this.stats.triangles = world.renderer.info.render.triangles;
      };
    }
    if (this.dead) { this.dispose(); return; }
    this.resize();
    if (!this.opts.manual) {
      this.last = performance.now();
      const loop = (now: number) => {
        if (this.dead) return;
        this.raf = requestAnimationFrame(loop);
        if (now - this.last < MIN_GAP_MS) return;
        const gone = Math.min(1, (now - this.last) / 1000), dt = Math.min(0.1, gone);
        this.last = now;
        if (gone > dt) this.catchUp?.(gone - dt);
        // First the size, then the picture: a canvas that gets a new size is empty until something is drawn on it.
        this.govern(dt);
        this.tick(dt);
      };
      this.raf = requestAnimationFrame(loop);
    }
  }

  /** Screenshots only: run everything but skip the GPU work of frames nobody will see. */
  blind = false;

  /** Advance and draw one frame. */
  tick(dt: number) {
    if (!this.view || !this.buffer.ready) return;
    this.clock += dt;
    const t0 = performance.now();
    const due = this.buffer.advance(dt);
    const state = this.buffer.sample();
    if (state._hud !== this.lastHud) { this.lastHud = state._hud; this.opts.onHud?.(state._hud); this.opts.shutter?.hud(state._hud ?? {}); }
    // Somebody who switches on in the middle of it: the scene is set up before anything happens in it.
    if (!this.drawn && due.length) { this.safe(() => this.renderFrame(dt, state)); this.show(); }
    for (const ev of due) {
      if (ev.e === 'fx' && ev.name === 'finish') {
        // The server says it again with every complete picture, for screens that come on late.
        if (this.ended) continue;
        this.ended = true;
      }
      this.opts.shutter?.event(ev);
      if (ev.e === 'sfx') audio.sfx(ev.name, ev);
      else if (ev.e === 'banner') this.opts.onBanner?.(ev);
      else { if (ev.name === 'finish') this.tags?.encore(); this.safe(() => this.view!.event?.(ev.name, ev.data, state)); }
    }
    this.tags?.frame(dt, this.buffer.time);
    this.safe(() => this.renderFrame(dt, state));
    if (!this.drawn) this.show();
    if (!this.blind && this.buffer.time > 0) this.opts.shutter?.frame(this.base, this.over, this.clock, this.governor.slowFor > 0.4 || dt > 0.05);
    this.stats.frameMs += (performance.now() - t0 - this.stats.frameMs) * 0.08;
  }

  private show() { this.drawn = true; this.base.style.visibility = ''; }

  private safe(fn: () => void) {
    try { fn(); } catch (err) {
      if (this.failures++ < 5) { console.error(`[view ${this.opts.meta.id}]`, err); this.opts.onError?.(err); }
    }
  }

  private govern(dt: number) {
    if (document.hidden || dt > 0.09) return;
    if (this.governor.frame(dt)) this.resize();
    this.stats.fps = 1000 / this.governor.emaMs;
  }

  private resize() {
    if (this.dead) return;
    this.cssW = this.el.clientWidth || 1280;
    this.cssH = this.el.clientHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = this.stats.scale;
    // 2D and overlay never need more than 1080p; 3D fill rate is the expensive part, so it is capped lower.
    const flat = Math.min(W, Math.round(this.cssW * dpr)) * (this.over ? Math.max(0.62, s) : s);
    const target = this.over ?? this.base;
    const w = Math.max(320, Math.round(flat)), h = Math.round((w * H) / W);
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    this.resizeGl?.(this.cssW, this.cssH, Math.min(dpr, 1600 / this.cssW, 1.75) * s);
  }

  /** Force a quality level (settings menu, tests). */
  setQuality(q: Quality, scale = q === 'high' ? 1 : q === 'medium' ? 0.8 : 0.6) { this.stats.quality = q; this.stats.scale = scale; this.governor.chosen(); this.resize(); }

  /** Somebody has sat down in place of a computer player: same character, and from now on their name over it. */
  rename(now: readonly { id: Pid; name: string }[]) { for (const p of this.opts.players) p.name = now.find((q) => q.id === p.id)?.name || p.name; }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    try { this.view?.dispose?.(); } catch (err) { console.error(err); }
    for (const d of this.disposers.splice(0)) d();
    this.view = null;
    this.el.remove();
  }
}
