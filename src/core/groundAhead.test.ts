import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pointAhead } from './groundAhead';

const centre = new THREE.Vector3(10, 0, 0);
const camera = new THREE.Vector3(10, 0, 101);
const at = (view: THREE.Vector3, altitude = 1, max = 3) =>
  pointAhead(camera, centre, view.normalize(), altitude, max);

describe('pointAhead', () => {
  it('reste à la verticale quand on regarde droit vers le bas', () => {
    expect(at(new THREE.Vector3(0, 0, -1)).toArray()).toEqual(camera.toArray());
  });
  it('avance d’une altitude quand on regarde à 45 degrés', () => {
    const p = at(new THREE.Vector3(1, 0, -1));
    expect(p.x).toBeCloseTo(11, 9);
    expect(p.z).toBeCloseTo(101, 9);
  });
  it('s’arrête à la limite, y compris au-dessus de l’horizon', () => {
    expect(at(new THREE.Vector3(1, 0, -0.01)).x).toBeCloseTo(13, 9);
    expect(at(new THREE.Vector3(1, 0, 0.5)).x).toBeCloseTo(13, 9);
  });
  it('ne bouge pas sans altitude', () => {
    expect(at(new THREE.Vector3(1, 0, -1), 0).toArray()).toEqual(
      camera.toArray()
    );
  });
});
