/** Crisp canvas lettering in the scene: billboards and flat signs, with an ink edge and an optional panel. */
import * as THREE from 'three';

export interface SignOpts { size?: number; color?: string; bg?: string; font?: string; x?: number; y?: number; z?: number; parent?: THREE.Object3D; billboard?: boolean; outline?: string | false; glow?: boolean }
export type Sign = THREE.Object3D & { setText(t: string): void };

const PX = 112;
interface Tex { t: THREE.CanvasTexture; w: number; h: number; users: number; stamp: number }

export class Signs {
  private cache = new Map<string, Tex>();
  private stamp = 0;
  private mats: THREE.Material[] = [];
  private quad = new THREE.PlaneGeometry(1, 1);

  private texture(text: string, o: SignOpts): Tex {
    const font = o.font ?? 'Bagel Fat One', color = o.color ?? '#ffffff', edge = o.outline ?? '#17122b';
    const key = `${text}|${font}|${color}|${o.bg ?? ''}|${edge}`;
    let e = this.cache.get(key);
    if (!e) {
      const c = document.createElement('canvas');
      let g = c.getContext('2d')!;
      const lines = text.split('\n'), face = `${font === 'Gabarito' ? '800 ' : ''}${PX}px "${font}", "Bagel Fat One", sans-serif`;
      g.font = face;
      const stroke = edge && !o.bg ? PX * 0.2 : 0, padX = o.bg ? PX * 0.42 : stroke * 0.7 + 4, padY = o.bg ? PX * 0.2 : stroke * 0.7 + 4, lh = PX * 1.08;
      const w = Math.max(...lines.map((l) => g.measureText(l).width));
      // Very long texts are drawn smaller instead of asking the GPU for a huge texture.
      const k = Math.min(1, 1900 / (w + padX * 2));
      c.width = Math.ceil((w + padX * 2) * k); c.height = Math.ceil((lines.length * lh + padY * 2) * k);
      g = c.getContext('2d')!;
      g.scale(k, k); g.font = face; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const W = c.width / k, H = c.height / k;
      if (o.bg) {
        g.fillStyle = '#17122b'; g.beginPath(); g.roundRect(1, 1, W - 2, H - 2, PX * 0.3); g.fill();
        g.fillStyle = o.bg; g.beginPath(); g.roundRect(9, 9, W - 18, H - 18, PX * 0.23); g.fill();
      }
      lines.forEach((l, i) => {
        const y = padY + lh * (i + 0.5) + PX * 0.03;
        if (stroke) { g.strokeStyle = edge as string; g.lineWidth = stroke; g.strokeText(l, W / 2, y + PX * 0.025); }
        g.fillStyle = color; g.fillText(l, W / 2, y);
      });
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      e = { t, w: W / PX, h: H / PX, users: 0, stamp: 0 };
      this.cache.set(key, e);
      this.trim();
    }
    e.stamp = ++this.stamp;
    return e;
  }

  /** Counters can run through hundreds of texts: forget the ones nobody shows any more. */
  private trim() {
    if (this.cache.size < 72) return;
    const idle = [...this.cache].filter(([, e]) => e.users === 0).sort((a, b) => a[1].stamp - b[1].stamp);
    for (const [k, e] of idle.slice(0, 24)) { e.t.dispose(); this.cache.delete(k); }
  }

  make(text: string, o: SignOpts = {}): Sign {
    const size = o.size ?? 1, params = { transparent: true, fog: false, premultipliedAlpha: true, depthWrite: false } as const;
    let cur: Tex | null = null, shown = '';
    const obj = (o.billboard === false
      ? new THREE.Mesh(this.quad, new THREE.MeshBasicMaterial({ ...params, side: THREE.DoubleSide }))
      : new THREE.Sprite(new THREE.SpriteMaterial(params))) as unknown as Sign & { material: THREE.MeshBasicMaterial };
    this.mats.push(obj.material);
    obj.renderOrder = 10;
    obj.setText = (t: string) => {
      if (t === shown && cur) return;
      shown = t;
      const e = this.texture(t, o);
      if (cur) cur.users--;
      e.users++; cur = e;
      if (!obj.material.map) obj.material.needsUpdate = true;
      obj.material.map = e.t;
      obj.scale.set(e.w * size, e.h * size, 1);
    };
    obj.setText(text);
    obj.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
    return obj;
  }

  dispose() {
    for (const e of this.cache.values()) e.t.dispose();
    for (const m of this.mats) m.dispose();
    this.cache.clear(); this.mats.length = 0; this.quad.dispose();
  }
}
