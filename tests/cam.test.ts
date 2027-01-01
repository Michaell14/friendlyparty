import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Cam } from '@/engine/kit3d/cam';

describe('camera flights', () => {
  const flight = (fps: number) => {
    const lens = new THREE.PerspectiveCamera(42, 16 / 9), cam = new Cam(lens, true);
    cam.set([0, 5, 10], [0, 0, 0]);
    cam.to([60, 5, 10], [60, 0, 0], 2);
    // What the stage does: a picture moves by 0.1 s at most, the flight is told about the rest.
    for (let t = 0; t < 2; t += 1 / fps) { const gone = 1 / fps, dt = Math.min(0.1, gone); if (gone > dt) cam.catchUp(gone - dt); cam.update(dt); }
    return lens.position.x;
  };
  it('arrives in time on a fast and on a very slow screen', () => {
    expect(flight(60)).toBeCloseTo(60, 1);
    expect(flight(2.5)).toBeCloseTo(60, 1);
  });
  it('leaves a camera that stands still alone', () => {
    const lens = new THREE.PerspectiveCamera(42, 16 / 9), cam = new Cam(lens, true);
    cam.set([1, 2, 3], [0, 0, 0]); cam.catchUp(5); cam.update(0.1);
    expect(lens.position.x).toBeCloseTo(1, 2);
  });
});
