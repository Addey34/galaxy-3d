import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildAuroraGeometry } from './AuroraShell';

describe('coques des aurores', () => {
  const geometry = buildAuroraGeometry(10, 6371, null);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');

  it('garde les axes et les longitudes de la sphère du sol', () => {
    // Même longitude, même latitude, même direction que la sphère de Three qui porte la carte.
    const ground = new THREE.SphereGeometry(1, 96, 180);
    const gp = ground.getAttribute('position');
    const guv = ground.getAttribute('uv');
    const byUv = new Map<string, THREE.Vector3>();
    for (let i = 0; i < gp.count; i++)
      byUv.set(
        `${guv.getX(i).toFixed(4)},${guv.getY(i).toFixed(4)}`,
        new THREE.Vector3().fromBufferAttribute(gp, i)
      );
    let compared = 0;
    const p = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const want = byUv.get(
        `${uv.getX(i).toFixed(4)},${uv.getY(i).toFixed(4)}`
      );
      // Au pôle, Three décale les UV d'un demi-segment : aucune longitude n'y a de sens.
      if (!want || Math.abs(want.y) > 0.9999) continue;
      p.fromBufferAttribute(position, i).normalize();
      expect(p.distanceTo(want)).toBeLessThan(1e-4);
      compared += 1;
    }
    expect(compared).toBeGreaterThan(1000);
  });

  it('place les coques entre 120 et 330 km, au-delà de 30 degrés de latitude', () => {
    const p = new THREE.Vector3();
    let low = Infinity;
    let high = 0;
    let latitude = 90;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const km = (p.length() / 10 - 1) * 6371;
      low = Math.min(low, km);
      high = Math.max(high, km);
      latitude = Math.min(
        latitude,
        Math.abs(THREE.MathUtils.radToDeg(Math.asin(p.y / p.length())))
      );
    }
    expect(low).toBeCloseTo(120, 1);
    expect(high).toBeCloseTo(330, 1);
    expect(latitude).toBeCloseTo(30, 3);
  });
});
