/** Three.js half of the stage. Loaded on demand; see stage.ts. */
import * as THREE from 'three';
import { createCharRig, type CharRig, type CharRigOpts } from '@/characters/model3d';
import { createKit3D } from './kit3d';
import { H, W, type Quality } from './view';

// One WebGL context for the whole session: creating a new one per game leaks memory and stutters.
let shared: { renderer: THREE.WebGLRenderer; canvas: HTMLCanvasElement } | null = null;

export function createWorld(placeholder: HTMLCanvasElement, env: { calm: boolean; quality: () => Quality; density?: number }) {
  if (!shared) {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = true;
    shared = { renderer, canvas };
  }
  const { renderer, canvas } = shared;
  canvas.style.cssText = placeholder.style.cssText;
  placeholder.replaceWith(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 400);
  camera.position.set(0, 9, 12);
  camera.lookAt(0, 0, 0);
  const kit = createKit3D({ scene, camera, renderer, calm: env.calm, quality: env.quality, density: env.density });
  const rigs = new Set<CharRig>();
  const v = new THREE.Vector3();
  let lastQ: Quality | null = null;

  return {
    scene, camera, renderer, kit,
    char(id: string, o?: CharRigOpts): CharRig {
      const rig = createCharRig(id, o);
      const free = rig.dispose.bind(rig);
      rig.dispose = () => { rigs.delete(rig); rig.group.removeFromParent(); free(); };
      rigs.add(rig);
      return rig;
    },
    /** `out` is filled and returned when given, for callers that ask every frame. */
    project(p: { x: number; y: number; z: number }, out = { x: 0, y: 0, visible: false }) {
      v.set(p.x, p.y, p.z).project(camera);
      out.x = (v.x * 0.5 + 0.5) * W; out.y = (0.5 - v.y * 0.5) * H; out.visible = v.z < 1;
      return out;
    },
    resize(w: number, h: number, ratio: number) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    before(dt: number) {
      const q = env.quality();
      if (q !== lastQ) { lastQ = q; renderer.shadowMap.enabled = q !== 'low'; kit.setQuality(q); }
      for (const r of rigs) r.update(dt);
    },
    render(dt: number, blind = false) { kit.update(dt); if (!blind) renderer.render(scene, camera); },
    dispose() {
      for (const r of [...rigs]) r.dispose();
      kit.dispose();
      scene.traverse((o: any) => {
        o.geometry?.dispose?.();
        const m = o.material;
        for (const x of Array.isArray(m) ? m : m ? [m] : []) x.dispose?.();
        if (o.isInstancedMesh) o.dispose();
      });
      scene.clear();
      renderer.renderLists.dispose();
      canvas.remove();
    },
  };
}
