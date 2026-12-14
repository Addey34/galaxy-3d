import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  fitDistance,
  fitDistanceToPoints,
  freeWindow,
  FULL_WINDOW,
  HOME_DIRECTION,
  lensShift,
  MIN_FREE_FRACTION,
  TIGHT_FIT_PAD,
  turn,
  zoom,
  FIT_MARGIN,
} from './craftFit';

describe('fitDistance', () => {
  it('place la sphère juste dans le champ : tan(demi-champ) = rayon / distance', () => {
    const d = fitDistance(1, 40, 2);
    // Le champ vertical décide quand l'écran est plus large que haut.
    expect(d).toBeCloseTo(FIT_MARGIN / Math.sin((20 * Math.PI) / 180), 10);
  });

  it('un écran étroit (téléphone en portrait) recule plus qu’un écran large', () => {
    expect(fitDistance(1, 40, 0.5)).toBeGreaterThan(fitDistance(1, 40, 2));
  });

  it('est proportionnelle au rayon', () => {
    expect(fitDistance(3, 40, 1.5)).toBeCloseTo(
      3 * fitDistance(1, 40, 1.5),
      10
    );
  });
});

describe('turn et zoom', () => {
  const pose = { azimuth: 0, polar: 1, distance: 5 };

  it('l’azimut est libre, le pôle ne se retourne jamais', () => {
    expect(turn(pose, 10, 0).azimuth).toBe(10);
    expect(turn(pose, 0, 100).polar).toBeLessThan(Math.PI);
    expect(turn(pose, 0, -100).polar).toBeGreaterThan(0);
  });

  it('le zoom reste dans ses bornes et ne modifie pas la pose reçue', () => {
    expect(zoom(pose, 0.01, 2, 9).distance).toBe(2);
    expect(zoom(pose, 100, 2, 9).distance).toBe(9);
    expect(pose.distance).toBe(5);
  });
});

describe('fitDistanceToPoints (cadrage serré)', () => {
  /** Points pseudo-aléatoires dans une boîte plate et longue (un engin à panneaux). */
  function cloud(n: number): number[] {
    const out: number[] = [];
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    for (let i = 0; i < n; i += 1)
      out.push(rnd() * 2, rnd() * 0.3, rnd() * 1.2);
    return out;
  }

  /** Coordonnées d'écran (-1..1) de chaque point pour une vraie caméra three posée à la distance donnée. */
  function ndcExtent(
    points: number[],
    distance: number,
    fov: number,
    aspect: number
  ): number {
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.01, 1000);
    camera.position
      .set(...HOME_DIRECTION)
      .normalize()
      .multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    let extent = 0;
    const v = new THREE.Vector3();
    for (let i = 0; i < points.length; i += 3) {
      v.set(points[i]!, points[i + 1]!, points[i + 2]!).project(camera);
      extent = Math.max(extent, Math.abs(v.x), Math.abs(v.y));
    }
    return extent;
  }

  it('tous les sommets tiennent dans le champ de la VRAIE caméra, et le plus excentré touche exactement la marge', () => {
    for (const aspect of [0.5, 1, 1.6, 2.4]) {
      const points = cloud(400);
      const d = fitDistanceToPoints(points, HOME_DIRECTION, 38, aspect, 1);
      expect(ndcExtent(points, d, 38, aspect)).toBeCloseTo(
        1 - TIGHT_FIT_PAD,
        4
      );
      // Un peu plus près, quelque chose sort de la marge : le cadrage est serré, pas seulement suffisant.
      expect(ndcExtent(points, d * 0.97, 38, aspect)).toBeGreaterThan(
        1 - TIGHT_FIT_PAD
      );
    }
  });

  it('un écran étroit recule plus qu’un écran large, et ajouter un sommet ne rapproche jamais', () => {
    const points = cloud(200);
    const narrow = fitDistanceToPoints(points, HOME_DIRECTION, 38, 0.6, 1);
    const wide = fitDistanceToPoints(points, HOME_DIRECTION, 38, 1.8, 1);
    expect(narrow).toBeGreaterThan(wide);
    const more = fitDistanceToPoints(
      [...points, 3, 0, 0],
      HOME_DIRECTION,
      38,
      1.8,
      1
    );
    expect(more).toBeGreaterThanOrEqual(wide);
  });

  it('le cas d’école : un point sur l’axe de visée ne demande que sa propre distance, un point de côté demande le champ', () => {
    const dir = HOME_DIRECTION;
    const len = Math.hypot(...dir);
    const onAxis = dir.map((c) => (c / len) * 0.8);
    expect(fitDistanceToPoints(onAxis, dir, 38, 1.5, 1)).toBeCloseTo(0.8, 6);
    // Un point à 1 sur la verticale de l'écran : d - along >= 1 / tan(demi-champ vertical x (1 - marge)).
    const tanV = Math.tan((38 * Math.PI) / 360) * (1 - TIGHT_FIT_PAD);
    const d = fitDistanceToPoints([0, 1, 0], dir, 38, 100, 1);
    const along = (1 * dir[1]) / len;
    // Sa coordonnée verticale d'écran n'est pas 1 (la vue est penchée) : on la relit par la vraie caméra.
    expect(ndcExtent([0, 1, 0], d, 38, 100)).toBeCloseTo(1 - TIGHT_FIT_PAD, 4);
    expect(d).toBeGreaterThan(along);
    expect(tanV).toBeGreaterThan(0);
  });

  it('sans sommet, retombe sur le cadrage par la sphère', () => {
    expect(fitDistanceToPoints([], HOME_DIRECTION, 38, 1.5, 1)).toBe(
      fitDistance(1, 38, 1.5)
    );
  });
});

describe('la fenêtre que le volet laisse libre', () => {
  const viewport = { width: 1280, height: 800 };

  it('sur grand écran le volet est à droite : l’engin est cadré à gauche de lui, centré dans la fenêtre libre', () => {
    const side = { left: 905, top: 56, right: 1268, bottom: 788 };
    const free = freeWindow(viewport, side, 56, 60);
    expect(free.left).toBe(0);
    expect(free.right).toBeCloseTo((905 - 8) / 1280, 6);
    expect(free.top).toBeCloseTo(56 / 800, 6);
    expect(free.bottom).toBeCloseTo(740 / 800, 6);
    const shift = lensShift(free);
    expect(shift.x).toBeLessThan(0);
    expect(shift.x).toBeCloseTo((0 + free.right) / 2 - 0.5, 6);
  });

  it('sur téléphone le volet est une feuille en bas : la fenêtre libre est le haut', () => {
    const phone = { width: 390, height: 844 };
    const side = { left: 8, top: 520, right: 382, bottom: 836 };
    const free = freeWindow(phone, side, 60, 0);
    expect(free.left).toBe(0);
    expect(free.right).toBe(1);
    expect(free.bottom).toBeCloseTo((520 - 8) / 844, 6);
  });

  it('une fenêtre trop petite redonne l’écran entier plutôt qu’un modèle de la taille d’un timbre', () => {
    const side = { left: 300, top: 0, right: 1280, bottom: 800 };
    expect(freeWindow(viewport, side, 0, 0)).toEqual(FULL_WINDOW);
    expect(MIN_FREE_FRACTION).toBeGreaterThan(0.1);
  });

  it('cadrer dans une fenêtre plus étroite recule, et la caméra réelle décentrée y tient entièrement', () => {
    const points: number[] = [];
    for (let i = 0; i < 300; i += 1)
      points.push(
        Math.cos(i) * 1.0,
        Math.sin(i * 1.3) * 0.25,
        Math.sin(i) * 0.5
      );
    const free = { left: 0, top: 0.07, right: 0.7, bottom: 0.93 };
    const full = fitDistanceToPoints(points, HOME_DIRECTION, 38, 1.6, 1);
    const inWindow = fitDistanceToPoints(
      points,
      HOME_DIRECTION,
      38,
      1.6,
      1,
      free
    );
    expect(inWindow).toBeGreaterThan(full);
    // Caméra three décentrée comme le fait `CraftScene.applyLens` : tous les sommets dans la fenêtre libre (en NDC).
    const camera = new THREE.PerspectiveCamera(38, 1.6, 0.01, 1000);
    const shift = lensShift(free);
    camera.setViewOffset(1000, 625, -shift.x * 1000, -shift.y * 625, 1000, 625);
    camera.position
      .set(...HOME_DIRECTION)
      .normalize()
      .multiplyScalar(inWindow);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const v = new THREE.Vector3();
    let minX = 1;
    let maxX = -1;
    let minY = 1;
    let maxY = -1;
    for (let i = 0; i < points.length; i += 3) {
      v.set(points[i]!, points[i + 1]!, points[i + 2]!).project(camera);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    // NDC : x de -1 (gauche) à 1 (droite), y de -1 (bas) à 1 (haut). Fenêtre libre en NDC.
    const ndcRight = free.right * 2 - 1;
    const ndcTop = 1 - free.top * 2;
    const ndcBottom = 1 - free.bottom * 2;
    expect(minX).toBeGreaterThanOrEqual(-1);
    expect(maxX).toBeLessThanOrEqual(ndcRight + 1e-6);
    expect(maxY).toBeLessThanOrEqual(ndcTop + 1e-6);
    expect(minY).toBeGreaterThanOrEqual(ndcBottom - 1e-6);
  });
});
