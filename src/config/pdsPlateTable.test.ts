import { describe, expect, it } from 'vitest';
// @ts-expect-error module .mjs de script, sans déclaration de types
import { parseCountedPlateTable } from '../../scripts/pds-plate-table.mjs';

/**
 * LES LECTEURS DES TABLES « SOMMETS / PLAQUES » DU SBN (GAL-OBJECT-COVERAGE-001). Une unité, un repère
 * ou une base d'indices fausse donne un corps à la mauvaise échelle ou en miroir, sans la moindre
 * erreur : chaque variante est jouée sur une table minuscule dont la réponse se calcule à la main.
 */
type Parsed = {
  pos: Float32Array;
  index: Uint32Array;
  fillVertices: number;
};
const parse = (
  lines: string[],
  variant: { flaggedMetres?: boolean; planetocentric?: boolean } = {}
): Parsed => {
  const first = lines[0]!.split(/\s+/).map(Number);
  return parseCountedPlateTable('essai.tab', lines, first, variant) as Parsed;
};
const near = (a: ArrayLike<number>, b: number[], digits = 5): void =>
  b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, digits));

describe('table « x y z drapeau » en mètres (Wild 2)', () => {
  // Un tétraèdre de 1 km d'arête environ, écrit en MÈTRES, deux sommets sur quatre de remplissage.
  const lines = [
    '4 4',
    '1000 0 0 0',
    '0 2000 0 0',
    '0 0 3000 1',
    '-500 -500 -500 1',
    '0 1 2 0',
    '0 3 1 0',
    '0 2 3 2',
    '1 3 2 1',
  ];
  it('convertit les mètres en kilomètres', () => {
    const { pos } = parse(lines, { flaggedMetres: true });
    near(pos, [1, 0, 0, 0, 2, 0, 0, 0, 3, -0.5, -0.5, -0.5]);
  });
  it("compte les sommets de l'ellipsoïde de remplissage (drapeau 1) et pas les autres", () => {
    expect(parse(lines, { flaggedMetres: true }).fillVertices).toBe(2);
  });
  it('lit les trois premiers champs des plaques (le drapeau de plaque est ignoré) à base 0', () => {
    expect([...parse(lines, { flaggedMetres: true }).index]).toEqual([
      0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2,
    ]);
  });
  it('lit à base 1 quand le plus petit indice est 1', () => {
    const shifted = lines.map((l, i) =>
      i >= 5
        ? l
            .split(' ')
            .map((v, k) => (k < 3 ? String(Number(v) + 1) : v))
            .join(' ')
        : l
    );
    expect([...parse(shifted, { flaggedMetres: true }).index]).toEqual([
      0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2,
    ]);
  });
  it('refuse un sommet qui ne porte pas quatre champs (lu en km, il serait mille fois trop grand)', () => {
    const bad = [...lines];
    bad[1] = '1000 0 0';
    expect(() => parse(bad, { flaggedMetres: true })).toThrow(/illisible/);
  });
});

describe('table « lat lon rayon » (Hartley 2)', () => {
  const lines = [
    '4 2',
    '90 0 2 2',
    '0 0 1 1',
    '0 90 3 1',
    '-90 180 0.5 3',
    '0 1 2',
    '1 3 2',
  ];
  it('convertit degrés, kilomètres et longitude Est en cartésien, pôle sur Z', () => {
    const { pos } = parse(lines, { planetocentric: true });
    // pôle Nord, rayon 2 ; méridien d'origine, rayon 1 ; longitude 90° Est, rayon 3 ; pôle Sud.
    near(pos, [0, 0, 2, 1, 0, 0, 0, 3, 0, 0, 0, -0.5]);
  });
  it('un pôle est un point unique quelle que soit la longitude écrite', () => {
    const a = parse(lines, { planetocentric: true }).pos;
    const b = parse(['4 2', '90 137 2 2', ...lines.slice(2)], {
      planetocentric: true,
    }).pos;
    near(b.slice(0, 3), Array.from(a.slice(0, 3)));
  });
  it('lit les plaques « a b c » et en refuse un autre nombre de champs', () => {
    expect([...parse(lines, { planetocentric: true }).index]).toEqual([
      0, 1, 2, 1, 3, 2,
    ]);
    const bad = [...lines.slice(0, 5), '1 3 2 7'];
    expect(() => parse(bad, { planetocentric: true })).toThrow(/3/);
  });
  it('refuse une latitude hors de [-90, 90] (colonnes lues dans le mauvais ordre)', () => {
    expect(() =>
      parse(['4 2', '120 0 1 1', ...lines.slice(2)], { planetocentric: true })
    ).toThrow(/illisible/);
  });
  it('refuse deux variantes à la fois', () => {
    expect(() =>
      parse(lines, { planetocentric: true, flaggedMetres: true })
    ).toThrow(/deux variantes/);
  });
});

describe('tables PDS3 et PDS4 en kilomètres', () => {
  it('PDS3 : « id x y z » puis « id a b c », indices depuis 1', () => {
    const { pos, index } = parse([
      '3 1',
      '1 1.5 0 0',
      '2 0 2.5 0',
      '3 0 0 3.5',
      '1 1 2 3',
    ]);
    near(pos, [1.5, 0, 0, 0, 2.5, 0, 0, 0, 3.5]);
    expect([...index]).toEqual([0, 1, 2]);
  });
  it('PDS4 : « x y z » puis « a b c », indices depuis 0', () => {
    const { pos, index } = parse([
      '3 1',
      '1.5 0 0',
      '0 2.5 0',
      '0 0 3.5',
      '0 1 2',
    ]);
    near(pos, [1.5, 0, 0, 0, 2.5, 0, 0, 0, 3.5]);
    expect([...index]).toEqual([0, 1, 2]);
  });
  it('refuse un plus petit indice ni 0 ni 1, et un indice hors des sommets', () => {
    expect(() => parse(['3 1', '1 0 0', '0 1 0', '0 0 1', '2 3 4'])).toThrow(
      /ni 0 ni 1/
    );
    expect(() => parse(['3 1', '1 0 0', '0 1 0', '0 0 1', '0 1 5'])).toThrow(
      /hors des 3 sommets/
    );
  });
});
