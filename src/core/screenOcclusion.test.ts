import { describe, expect, it } from 'vitest';
import { ScreenOcclusion, segmentBlockedBySphere } from './screenOcclusion';
import { quantizeViewKey, SIGNATURE_QUANTUM } from './viewKey';

const MARS = { name: 'mars', x: 0, y: 0, z: 0, radius: 1 };
const CAMERA = { x: 0, y: 0, z: 1.3 };

describe('un marqueur derrière un corps (ligne 45.8)', () => {
  it('est caché quand le corps est entre la caméra et lui', () => {
    expect(segmentBlockedBySphere(0, 0, 1.3, 0.2, 0.1, -50, 0, 0, 0, 1)).toBe(
      true
    );
  });

  it('reste visible quand le corps est derrière LUI, ou à côté de la ligne de visée', () => {
    // Entre la caméra et la planète.
    expect(segmentBlockedBySphere(0, 0, 1.3, 0, 0, 1.1, 0, 0, 0, 1)).toBe(
      false
    );
    // La droite passe à 1,30 du centre, au-dessus de la surface.
    expect(segmentBlockedBySphere(0, 0, 1.3, 50, 0, 0, 0, 0, 0, 1)).toBe(false);
  });

  it('cache un point SOUS la surface, et pas un point juste au-dessus du limbe', () => {
    expect(segmentBlockedBySphere(0, 0, 3, 0, 0, 0.5, 0, 0, 0, 1)).toBe(true);
    // Rasant le limbe, du bon côté : le segment passe à 1,01 du centre.
    expect(segmentBlockedBySphere(-5, 1.01, 0, 5, 1.01, 0, 0, 0, 0, 1)).toBe(
      false
    );
  });

  it('ne retient que les corps assez grands à l’écran, et ignore un corps qui contient la caméra', () => {
    const occlusion = new ScreenOcclusion();
    occlusion.set(CAMERA, [
      MARS,
      { name: 'ceres', x: 1e6, y: 0, z: 0, radius: 1 },
      { name: 'inside', x: 0, y: 0, z: 1.2, radius: 0.5 },
    ]);
    expect(occlusion.size).toBe(1);
    expect(occlusion.hides(0, 0, -100)).toBe(true);
    expect(occlusion.hides(0, 100, 0)).toBe(false);
  });

  it('cache encore ce qui est sous le sol quand la caméra est dans un creux, sous le globe moyen', () => {
    // Apollo 11 : un sol à 0,9989 rayon, la caméra 240 m plus haut. Un astéroïde à l'antipode, un autre au zénith.
    const set = (ground: number | null, z: number) => {
      const occlusion = new ScreenOcclusion();
      occlusion.set({ x: 0, y: 0, z }, [
        { ...MARS, groundRadius: () => ground },
      ]);
      return occlusion;
    };
    const low = set(0.9989, 0.99904);
    expect(low.hides(3, 2, -50)).toBe(true);
    expect(low.hides(0, 0, 50)).toBe(false);
    expect(low.hides(50, 0, 1)).toBe(false);
    // Sol inconnu, ou caméra sous le sol : rien n'est caché, comme avant.
    expect(set(null, 0.99904).size).toBe(0);
    expect(set(0.9989, 0.998).size).toBe(0);
  });

  it('sa signature suit une approche de quelques kilomètres vers un monde de 900 m, loin du Soleil', () => {
    // Une unité de scène vaut 1/35 UA : Ryugu à 1 UA, vu de 8 km puis de 2 km.
    const km = 35 / 149_597_870.7;
    const ryugu = { name: 'ryugu', x: 35, y: 0, z: 0, radius: 0.448 * km };
    const seenFrom = (distanceKm: number): number => {
      const occlusion = new ScreenOcclusion();
      occlusion.set({ x: 35, y: 0, z: distanceKm * km }, [ryugu]);
      return quantizeViewKey([occlusion.signature], SIGNATURE_QUANTUM)[0]!;
    };
    expect(seenFrom(2)).not.toBe(seenFrom(8));
    expect(seenFrom(7.9)).not.toBe(seenFrom(8));
    expect(seenFrom(8)).toBe(seenFrom(8.0001));
  });

  it('cache selon l’ellipsoïde orienté, pas selon la sphère inscrite', () => {
    // Un corps trois fois plus long que large, allongé selon X, vu de face par la caméra de `CAMERA`.
    const long = {
      name: 'eros',
      x: 0,
      y: 0,
      z: 0,
      radius: 1,
      toUnitSphere: () => [1 / 3, 0, 0, 0, 1, 0, 0, 0, 1],
    };
    const camera = { x: 0, y: 0, z: 30 };
    const occlusion = new ScreenOcclusion();
    occlusion.set(camera, [long]);
    expect(occlusion.hides(5, 0, -30)).toBe(true);
    expect(occlusion.hides(0, 5, -30)).toBe(false);
    expect(occlusion.hides(8, 0, -30)).toBe(false);
    // Tourné d'un quart de tour, il ne cache plus le même point, et la couche doit se repeindre.
    const before = occlusion.signature;
    occlusion.set(camera, [
      { ...long, toUnitSphere: () => [0, 0, -1 / 3, 0, 1, 0, 1, 0, 0] },
    ]);
    expect(occlusion.hides(5, 0, -30)).toBe(false);
    expect(Math.abs(occlusion.signature - before)).toBeGreaterThan(
      SIGNATURE_QUANTUM
    );
  });

  it('ne cache pas le repère du corps lui-même', () => {
    const occlusion = new ScreenOcclusion();
    occlusion.set(CAMERA, [MARS]);
    // Le centre de Mars est derrière sa propre surface : seul `except` le laisse visible.
    expect(occlusion.hides(0, 0, 0)).toBe(true);
    expect(occlusion.hides(0, 0, 0, 'mars')).toBe(false);
  });
});
