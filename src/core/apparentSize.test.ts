import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  apparentPixels,
  LIGHT_SPHERE_PIXELS,
  pixelsPerUnitAngle,
  SMALLEST_DRAWN_PIXELS,
} from './apparentSize';
import { SHAPE_PROXY_SEGMENTS } from '@/config/layerConfig';

const fillsAPixel = (radius: number, distance: number, scale: number) =>
  apparentPixels(radius, distance, scale) >= SMALLEST_DRAWN_PIXELS;

describe('ce qui est trop petit pour être vu', () => {
  const HEIGHT = 720;
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 1e6);
  const scale = pixelsPerUnitAngle(
    camera.projectionMatrix.elements[5]!,
    HEIGHT
  );

  it('compte les pixels comme la projection de la caméra', () => {
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld();
    const top = new THREE.Vector3(0, 3, -500).project(camera).y;
    const bottom = new THREE.Vector3(0, -3, -500).project(camera).y;
    expect((6 * scale) / 500).toBeCloseTo(((top - bottom) * HEIGHT) / 2, 6);
  });

  it('retire Égéon vue de l’arrivée sur Saturne, garde Mimas', () => {
    const km = 250_000;
    expect(fillsAPixel(0.33, km, scale)).toBe(false);
    expect(fillsAPixel(198.2, km, scale)).toBe(true);
  });

  it('bascule au quart de pixel', () => {
    const at = (pixels: number): number => (2 * scale) / pixels;
    expect(fillsAPixel(1, at(SMALLEST_DRAWN_PIXELS * 1.01), scale)).toBe(true);
    expect(fillsAPixel(1, at(SMALLEST_DRAWN_PIXELS * 0.99), scale)).toBe(false);
  });

  it('la sphère légère reste à moins d’un huitième de pixel du cercle', () => {
    const sag = 1 - Math.cos(Math.PI / SHAPE_PROXY_SEGMENTS);
    expect((LIGHT_SPHERE_PIXELS / 2) * sag).toBeLessThan(1 / 8);
  });

  it('dessine toujours dans un casque, et quand la caméra est dedans', () => {
    expect(fillsAPixel(1e-9, 1e9, Infinity)).toBe(true);
    expect(fillsAPixel(5, 0, scale)).toBe(true);
  });
});
