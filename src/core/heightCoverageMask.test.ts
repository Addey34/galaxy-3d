import { describe, expect, it } from 'vitest';
import { coverageAt, decodeCoverageMask } from './heightCoverageMask';

/** Un masque de cellules de 90° (4 colonnes, 2 rangées), états écrits comme le cuiseur : 2 bits par cellule. */
function raw(states: number[], overrides: Record<string, unknown> = {}) {
  const bytes = new Uint8Array(Math.ceil(states.length / 4));
  states.forEach((s, k) => {
    bytes[k >> 2]! |= s << ((k & 3) * 2);
  });
  return {
    cellDeg: 90,
    columns: 4,
    rows: 2,
    westDeg: -180,
    northDeg: 90,
    data: btoa(String.fromCharCode(...bytes)),
    ...overrides,
  };
}

describe('le masque de couverture d’un relief partiel', () => {
  // Nord : mesuré, bord, sans mesure, mesuré (de −180° à 180°) ; sud : tout sans mesure.
  const mask = decodeCoverageMask(raw([0, 1, 2, 0, 2, 2, 2, 2]));

  it('rend l’état de la cellule, rangées du nord au sud, longitudes Est de −180° à 180°', () => {
    expect(coverageAt(mask, 45, -135)).toBe('measured');
    expect(coverageAt(mask, 45, -45)).toBe('edge');
    expect(coverageAt(mask, 45, 45)).toBe('none');
    expect(coverageAt(mask, 45, 135)).toBe('measured');
    expect(coverageAt(mask, -45, -135)).toBe('none');
  });

  it('enroule les longitudes et borne les latitudes (180° et −180° sont la même cellule voisine, les pôles existent)', () => {
    expect(coverageAt(mask, 45, 225)).toBe('measured');
    expect(coverageAt(mask, 45, -270)).toBe('measured');
    expect(coverageAt(mask, 90, -135)).toBe('measured');
    expect(coverageAt(mask, -90, 0)).toBe('none');
  });

  it('refuse un masque qui ne couvre pas le globe, tronqué ou à l’état inconnu : un masque à moitié lu mentirait', () => {
    expect(() =>
      decodeCoverageMask(raw([0, 0, 0, 0, 0, 0, 0, 0], { columns: 5 }))
    ).toThrow(/ne couvrent pas le globe/);
    expect(() =>
      decodeCoverageMask(
        raw([0, 0, 0, 0, 0, 0, 0, 0], { data: btoa('\u0000') })
      )
    ).toThrow(/octets/);
    expect(() => decodeCoverageMask(raw([3, 0, 0, 0, 0, 0, 0, 0]))).toThrow(
      /état inconnu/
    );
    expect(() => decodeCoverageMask(undefined)).toThrow();
  });
});
