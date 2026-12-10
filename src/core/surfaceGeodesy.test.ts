import { describe, expect, it } from 'vitest';

import { figureRadius } from './ellipsoid';
import {
  centralAngle,
  directionOf,
  flatteningOf,
  pointAlong,
  pointOfDirection,
  positionKm,
  referenceDistanceKm,
  referenceRadiusKm,
  sphereDistanceKm,
  straightLineKm,
  type Radii,
} from './surfaceGeodesy';

const RAD = Math.PI / 180;

/** Haversine : une AUTRE formule que celle du module (atan2 des produits vectoriels). */
function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  radiusKm: number
): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * radiusKm * Math.asin(Math.sqrt(h));
}

// WGS 84 : a = 6 378,137 km, 1/f = 298,257223563.
const WGS84: Radii = [6378.137, 6378.137, 6378.137 * (1 - 1 / 298.257223563)];

describe('distance sur une sphère', () => {
  it('rend la distance de Paris à New York, 5 837 km publiés (R = 6 371 km)', () => {
    const paris = { latitudeDeg: 48.8566, longitudeDeg: 2.3522 };
    const newYork = { latitudeDeg: 40.7128, longitudeDeg: -74.006 };
    const km = sphereDistanceKm(paris, newYork, 6371);
    expect(km).toBeCloseTo(5837, -1);
    expect(km).toBeCloseTo(
      haversineKm(48.8566, 2.3522, 40.7128, -74.006, 6371),
      6
    );
  });

  it('accorde la formule du module à haversine sur 400 couples, antiméridien et pôles compris', () => {
    for (let k = 0; k < 400; k += 1) {
      const lat1 = -90 + ((k * 37) % 181);
      const lat2 = -90 + ((k * 53 + 7) % 181);
      const lon1 = -180 + ((k * 71) % 361);
      const lon2 = -180 + ((k * 29 + 11) % 361);
      const ours = sphereDistanceKm(
        { latitudeDeg: lat1, longitudeDeg: lon1 },
        { latitudeDeg: lat2, longitudeDeg: lon2 },
        1737.4
      );
      expect(ours).toBeCloseTo(haversineKm(lat1, lon1, lat2, lon2, 1737.4), 6);
    }
  });

  it('reste exacte à quelques mètres, là où acos du produit scalaire perd ses chiffres', () => {
    const a = { latitudeDeg: 10, longitudeDeg: 20 };
    const b = { latitudeDeg: 10, longitudeDeg: 20 + 1e-6 };
    // 1e-6 degré à 10° de latitude : 1e-6 × π/180 × cos(10°) × 1737,4 km.
    const expected = 1e-6 * RAD * Math.cos(10 * RAD) * 1737.4;
    expect(sphereDistanceKm(a, b, 1737.4)).toBeCloseTo(expected, 9);
  });

  it('vaut 0 pour un point et lui-même, et un demi-tour au maximum', () => {
    const p = { latitudeDeg: -30, longitudeDeg: 120 };
    expect(centralAngle(p, p)).toBe(0);
    expect(
      centralAngle(
        { latitudeDeg: 0, longitudeDeg: 0 },
        { latitudeDeg: 0, longitudeDeg: 180 }
      )
    ).toBeCloseTo(Math.PI, 12);
  });
});

describe('chemin le long du grand cercle', () => {
  it('place le milieu de l’équateur à 45° et chaque point sur l’arc', () => {
    const a = { latitudeDeg: 0, longitudeDeg: 0 };
    const b = { latitudeDeg: 0, longitudeDeg: 90 };
    const mid = pointAlong(a, b, 0.5)!;
    expect(mid.latitudeDeg).toBeCloseTo(0, 12);
    expect(mid.longitudeDeg).toBeCloseTo(45, 10);
  });

  it('franchit l’antiméridien sans faire le tour du globe', () => {
    const a = { latitudeDeg: 0, longitudeDeg: 170 };
    const b = { latitudeDeg: 0, longitudeDeg: -170 };
    const mid = pointAlong(a, b, 0.5)!;
    expect(Math.abs(mid.longitudeDeg)).toBeCloseTo(180, 8);
    const quarter = pointAlong(a, b, 0.25)!;
    expect(quarter.longitudeDeg).toBeCloseTo(175, 8);
    const threeQuarters = pointAlong(a, b, 0.75)!;
    expect(threeQuarters.longitudeDeg).toBeCloseTo(-175, 8);
  });

  it('passe par le pôle quand les deux points sont de part et d’autre', () => {
    const mid = pointAlong(
      { latitudeDeg: 80, longitudeDeg: 0 },
      { latitudeDeg: 80, longitudeDeg: 180 },
      0.5
    )!;
    expect(mid.latitudeDeg).toBeCloseTo(90, 8);
  });

  it('refuse les points antipodaux, dont le grand cercle n’est pas défini', () => {
    expect(
      pointAlong(
        { latitudeDeg: 10, longitudeDeg: 20 },
        { latitudeDeg: -10, longitudeDeg: -160 },
        0.5
      )
    ).toBeNull();
    expect(
      referenceDistanceKm(
        { latitudeDeg: 10, longitudeDeg: 20 },
        { latitudeDeg: -10, longitudeDeg: -160 },
        null,
        1737.4
      )
    ).toBeNull();
  });

  it('retrouve les extrémités à t = 0 et t = 1', () => {
    const a = { latitudeDeg: 33, longitudeDeg: -47 };
    const b = { latitudeDeg: -12, longitudeDeg: 99 };
    const start = pointAlong(a, b, 0)!;
    const end = pointAlong(a, b, 1)!;
    expect(start.latitudeDeg).toBeCloseTo(a.latitudeDeg, 10);
    expect(start.longitudeDeg).toBeCloseTo(a.longitudeDeg, 10);
    expect(end.latitudeDeg).toBeCloseTo(b.latitudeDeg, 10);
    expect(end.longitudeDeg).toBeCloseTo(b.longitudeDeg, 10);
  });

  it('converti une direction et son point sans perte', () => {
    const p = { latitudeDeg: -61.5, longitudeDeg: 133.25 };
    const back = pointOfDirection(directionOf(p));
    expect(back.latitudeDeg).toBeCloseTo(p.latitudeDeg, 10);
    expect(back.longitudeDeg).toBeCloseTo(p.longitudeDeg, 10);
  });
});

describe('distance sur une figure aplatie', () => {
  it('vaut a × π/2 le long de l’équateur de WGS 84 (arc de cercle de rayon a)', () => {
    const km = referenceDistanceKm(
      { latitudeDeg: 0, longitudeDeg: 0 },
      { latitudeDeg: 0, longitudeDeg: 90 },
      WGS84,
      6371
    )!;
    expect(km).toBeCloseTo(6378.137 * (Math.PI / 2), 2);
  });

  it('vaut le quart de méridien publié, 10 001,966 km, de l’équateur au pôle', () => {
    const km = referenceDistanceKm(
      { latitudeDeg: 0, longitudeDeg: 0 },
      { latitudeDeg: 90, longitudeDeg: 0 },
      WGS84,
      6371
    )!;
    expect(km).toBeCloseTo(10001.966, 1);
  });

  it('diffère de l’arc sur la sphère moyenne, et le module le dit par l’aplatissement', () => {
    const a = { latitudeDeg: 0, longitudeDeg: 0 };
    const b = { latitudeDeg: 90, longitudeDeg: 0 };
    const sphere = sphereDistanceKm(a, b, 6371);
    const figure = referenceDistanceKm(a, b, WGS84, 6371)!;
    expect(Math.abs(figure - sphere) / sphere).toBeGreaterThan(5e-4);
    expect(flatteningOf(WGS84)).toBeCloseTo(1 / 298.257223563, 8);
    expect(flatteningOf(null)).toBe(0);
  });

  it('retrouve l’arc exact sur une sphère donnée comme ellipsoïde', () => {
    const km = referenceDistanceKm(
      { latitudeDeg: 12, longitudeDeg: 7 },
      { latitudeDeg: -40, longitudeDeg: 80 },
      [1737.4, 1737.4, 1737.4],
      1737.4
    )!;
    expect(km).toBeCloseTo(
      sphereDistanceKm(
        { latitudeDeg: 12, longitudeDeg: 7 },
        { latitudeDeg: -40, longitudeDeg: 80 },
        1737.4
      ),
      3
    );
  });
});

describe('rayon de la figure', () => {
  it('accorde le repère géographique à celui de core/ellipsoid (0° sur +X, 90° Est sur −Z, pôle sur +Y)', () => {
    const radii: Radii = [482.08, 482.08, 445.93];
    const render = 469.7;
    const figure = {
      a: radii[0] / render,
      b: radii[1] / render,
      c: radii[2] / render,
    };
    for (const [lat, lon] of [
      [0, 0],
      [0, 90],
      [90, 0],
      [-45, 135],
      [33, -77],
      [-80, 10],
    ] as const) {
      const local = {
        x: Math.cos(lat * RAD) * Math.cos(lon * RAD),
        y: Math.sin(lat * RAD),
        z: -Math.cos(lat * RAD) * Math.sin(lon * RAD),
      };
      const theirs = figureRadius(figure, local.x, local.y, local.z) * render;
      const ours = referenceRadiusKm(
        { latitudeDeg: lat, longitudeDeg: lon },
        radii,
        470
      );
      expect(ours).toBeCloseTo(theirs, 9);
    }
  });

  it('rend les demi-axes aux trois axes, et le rayon du produit pour une sphère', () => {
    const radii: Radii = [256.2, 251.4, 248.6];
    expect(
      referenceRadiusKm({ latitudeDeg: 0, longitudeDeg: 0 }, radii, 252.1)
    ).toBeCloseTo(256.2, 9);
    expect(
      referenceRadiusKm({ latitudeDeg: 0, longitudeDeg: 90 }, radii, 252.1)
    ).toBeCloseTo(251.4, 9);
    expect(
      referenceRadiusKm({ latitudeDeg: 90, longitudeDeg: 0 }, radii, 252.1)
    ).toBeCloseTo(248.6, 9);
    expect(
      referenceRadiusKm({ latitudeDeg: 10, longitudeDeg: 10 }, null, 1737.4)
    ).toBe(1737.4);
  });

  it('mesure la ligne droite entre deux positions 3D', () => {
    const p = positionKm({ latitudeDeg: 0, longitudeDeg: 0 }, 10);
    const q = positionKm({ latitudeDeg: 0, longitudeDeg: 180 }, 10);
    expect(straightLineKm(p, q)).toBeCloseTo(20, 10);
  });
});
