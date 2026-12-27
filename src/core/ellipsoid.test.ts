import { describe, expect, it } from 'vitest';
import {
  deformToFigure,
  figureNormal,
  figureRadius,
  isSphere,
  lobeContact,
  type Figure,
} from './ellipsoid';
import { geographicToLocalDirection } from './frames';

// Saturne rapportée à son rayon équatorial : a = b = 1, c = 54 364 / 60 268.
const SATURN: Figure = { a: 1, b: 1, c: 54_364 / 60_268 };
// Un triaxial franc, pour distinguer les trois axes.
const TRIAXIAL: Figure = { a: 1.3, b: 1.1, c: 0.9 };

describe('l’ellipsoïde publié, dans le repère local du globe', () => {
  it('porte a vers la longitude 0, b vers 90° Est, c vers le pôle', () => {
    const at = (lat: number, lon: number): number => {
      const d = geographicToLocalDirection(lat, lon);
      return figureRadius(TRIAXIAL, d.x, d.y, d.z);
    };
    expect(at(0, 0)).toBeCloseTo(1.3, 12);
    expect(at(0, 180)).toBeCloseTo(1.3, 12);
    expect(at(0, 90)).toBeCloseTo(1.1, 12);
    expect(at(0, -90)).toBeCloseTo(1.1, 12);
    expect(at(90, 0)).toBeCloseTo(0.9, 12);
    expect(at(-90, 0)).toBeCloseTo(0.9, 12);
  });

  it('rend un point SUR l’ellipsoïde, dans toutes les directions', () => {
    for (const [lat, lon] of [
      [12, 34],
      [-61, 170],
      [45, -100],
    ] as const) {
      const d = geographicToLocalDirection(lat, lon);
      const r = figureRadius(TRIAXIAL, d.x, d.y, d.z);
      const x = d.x * r;
      const y = d.y * r;
      const z = d.z * r;
      expect(
        (x / TRIAXIAL.a) ** 2 + (z / TRIAXIAL.b) ** 2 + (y / TRIAXIAL.c) ** 2
      ).toBeCloseTo(1, 12);
    }
  });

  it('donne une normale perpendiculaire à la surface, qui n’est pas la direction', () => {
    // À 45° sur Saturne, la normale s'écarte de la direction de plus de 5° vers le pôle.
    const d = geographicToLocalDirection(45, 0);
    const n = figureNormal(SATURN, d.x, d.y, d.z);
    const angle =
      (Math.acos(n.x * d.x + n.y * d.y + n.z * d.z) * 180) / Math.PI;
    expect(angle).toBeGreaterThan(5);
    expect(n.y).toBeGreaterThan(d.y);
    // Perpendiculaire à une petite corde le long du méridien.
    const step = (lat: number) => {
      const u = geographicToLocalDirection(lat, 0);
      const r = figureRadius(SATURN, u.x, u.y, u.z);
      return [u.x * r, u.y * r, u.z * r] as const;
    };
    const p = step(45.001);
    const q = step(44.999);
    const chord = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const dot = n.x * chord[0]! + n.y * chord[1]! + n.z * chord[2]!;
    expect(Math.abs(dot) / Math.hypot(...chord)).toBeLessThan(1e-6);
  });

  it('pousse chaque sommet LE LONG de sa direction : la latitude reste planétocentrique', () => {
    const d = geographicToLocalDirection(45, 30);
    const positions = new Float32Array([d.x * 2, d.y * 2, d.z * 2]);
    const normals = new Float32Array(3);
    deformToFigure(positions, normals, 2, SATURN);
    const length = Math.hypot(positions[0]!, positions[1]!, positions[2]!);
    expect(positions[0]! / length).toBeCloseTo(d.x, 6);
    expect(positions[1]! / length).toBeCloseTo(d.y, 6);
    expect(positions[2]! / length).toBeCloseTo(d.z, 6);
    expect(length).toBeCloseTo(2 * figureRadius(SATURN, d.x, d.y, d.z), 5);
    expect(Math.hypot(normals[0]!, normals[1]!, normals[2]!)).toBeCloseTo(1, 6);
  });

  it('reconnaît une sphère', () => {
    expect(isSphere({ a: 1, b: 1, c: 1 })).toBe(true);
    expect(isSphere(SATURN)).toBe(false);
  });
});

describe('deux lobes qui se touchent', () => {
  // Deux boules inégales et un œuf : assez pour distinguer les axes et les côtés.
  const lobes: readonly [Figure, Figure] = [
    { a: 0.6, b: 0.5, c: 0.4 },
    { a: 0.8, b: 0.7, c: 0.6 },
  ];
  const figure: Figure = { a: 1.4, b: 0.7, c: 0.6, lobes };
  const contact = lobeContact(lobes);
  const directions: number[] = [];
  for (let lat = -80; lat <= 80; lat += 10)
    for (let lon = -175; lon < 180; lon += 10) {
      const d = geographicToLocalDirection(lat, lon);
      directions.push(d.x, d.y, d.z);
    }
  const positions = [...directions];
  const normals = [...directions];
  deformToFigure(positions, normals, 2, figure);

  it('pose chaque sommet sur le lobe de son côté, avec la normale de ce lobe', () => {
    for (let i = 0; i < positions.length; i += 3) {
      const near = directions[i]! > 0;
      const { a, b, c } = lobes[near ? 0 : 1];
      const x = positions[i]! / 2 - contact - (near ? a : -a);
      const y = positions[i + 1]! / 2;
      const z = positions[i + 2]! / 2;
      expect((x / a) ** 2 + (y / c) ** 2 + (z / b) ** 2).toBeCloseTo(1, 9);
      const gradient = [x / a ** 2, y / c ** 2, z / b ** 2];
      const size = Math.hypot(...gradient);
      const dot = gradient.reduce((s, g, k) => s + g * normals[i + k]!, 0);
      expect(dot / size).toBeCloseTo(1, 9);
    }
  });

  it('a le centre de son volume à l’origine : c’est lui que suit l’orbite', () => {
    const volumes = lobes.map(({ a, b, c }) => a * b * c);
    const centres = [contact + lobes[0].a, contact - lobes[1].a];
    expect(volumes[0]! * centres[0]! + volumes[1]! * centres[1]!).toBeCloseTo(
      0,
      12
    );
  });

  it('se referme au point de contact, sans nombre illisible', () => {
    const ring = [0, 1, 0, 0, 0, 1, 1e-12, 0.6, 0.8];
    const sides = [...ring];
    deformToFigure(ring, sides, 2, figure);
    for (let i = 0; i < ring.length; i += 3) {
      expect(ring[i]).toBeCloseTo(2 * contact, 6);
      expect(Math.hypot(ring[i + 1]!, ring[i + 2]!)).toBeCloseTo(0, 6);
      expect(Math.hypot(...sides.slice(i, i + 3))).toBeCloseTo(1, 9);
    }
  });
});

describe('la toupie de Dinkinesh, exposant polaire 1,35', () => {
  const TOP: Figure = { a: 0.4, b: 0.4, c: 0.35, polarExponent: 1.35 };
  const directions = [-89, -60, -20, -1, 0, 0.5, 7, 35, 72, 90].flatMap((lat) =>
    [0, 40, 133, -110].map((lon) => geographicToLocalDirection(lat, lon))
  );

  it('pose chaque point sur la surface que l’article écrit', () => {
    for (const d of directions) {
      const r = figureRadius(TOP, d.x, d.y, d.z);
      expect(
        ((d.x * r) / 0.4) ** 2 +
          ((d.z * r) / 0.4) ** 2 +
          Math.abs((d.y * r) / 0.35) ** 1.35
      ).toBeCloseTo(1, 12);
    }
  });

  it('tient dans l’ellipsoïde des mêmes demi-axes, qu’elle touche aux pôles et à l’équateur', () => {
    const egg: Figure = { a: 0.4, b: 0.4, c: 0.35 };
    for (const d of directions)
      expect(figureRadius(TOP, d.x, d.y, d.z)).toBeLessThanOrEqual(
        figureRadius(egg, d.x, d.y, d.z) + 1e-12
      );
    expect(figureRadius(TOP, 0, 1, 0)).toBeCloseTo(0.35, 12);
    expect(figureRadius(TOP, 1, 0, 0)).toBeCloseTo(0.4, 12);
    // Sur les flancs, elle est nettement plus creuse : une toupie, pas un œuf.
    const flank = geographicToLocalDirection(35, 0);
    expect(
      figureRadius(TOP, flank.x, flank.y, flank.z) /
        figureRadius(egg, flank.x, flank.y, flank.z)
    ).toBeLessThan(0.93);
  });

  it('a une normale perpendiculaire à la surface, et l’exposant 2 redonne l’ellipsoïde', () => {
    const at = (lat: number, lon: number): number[] => {
      const d = geographicToLocalDirection(lat, lon);
      const r = figureRadius(TOP, d.x, d.y, d.z);
      return [d.x * r, d.y * r, d.z * r];
    };
    for (const lat of [-70, -33, 12, 58]) {
      const d = geographicToLocalDirection(lat, 25);
      const n = figureNormal(TOP, d.x, d.y, d.z);
      expect(n.x * d.x + n.y * d.y + n.z * d.z).toBeGreaterThan(0.5);
      for (const [p, q] of [
        [at(lat - 1e-3, 25), at(lat + 1e-3, 25)],
        [at(lat, 25 - 1e-3), at(lat, 25 + 1e-3)],
      ] as const) {
        const chord = p.map((v, k) => q[k]! - v);
        const slip =
          (n.x * chord[0]! + n.y * chord[1]! + n.z * chord[2]!) /
          Math.hypot(...chord);
        expect(Math.abs(slip)).toBeLessThan(1e-5);
      }
      const round = { ...TRIAXIAL, polarExponent: 2 };
      const same = figureNormal(round, d.x, d.y, d.z);
      const egg = figureNormal(TRIAXIAL, d.x, d.y, d.z);
      expect(same.y).toBeCloseTo(egg.y, 12);
      expect(figureRadius(round, d.x, d.y, d.z)).toBeCloseTo(
        figureRadius(TRIAXIAL, d.x, d.y, d.z),
        12
      );
    }
  });
});
