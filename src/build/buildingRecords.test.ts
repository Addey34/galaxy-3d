import { describe, expect, it } from 'vitest';
import {
  featureOfLine,
  heightOf,
  isStoreyCount,
  linesOf,
  meshCodes,
  numberOf,
  parsePlateau,
  toRecord,
  touchesBox,
} from '../../scripts/lib/building-records.mjs';

const square = (lon: number, lat: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [lon, lat],
      [lon + 1, lat],
      [lon + 1, lat + 1],
      [lon, lat],
    ],
  ],
});

describe('la lecture des jeux officiels de bâtiments', () => {
  it('ne prend pas une case vide pour zéro', () => {
    expect(numberOf('468')).toBe(468);
    expect(numberOf('')).toBeNull();
    expect(numberOf(null)).toBeNull();
    expect(numberOf('n/a')).toBeNull();
  });

  it('retire le sol au toit, avec le premier champ de sol rempli', () => {
    const rule = { field: 'toit', minus: ['sol', 'pied'] };
    expect(heightOf({ toit: 30, sol: null, pied: 12 }, rule)).toBe(18);
    expect(heightOf({ toit: 30 }, rule)).toBeNull();
    expect(heightOf({ toit: 10, sol: 12 }, rule)).toBeNull();
  });

  it('convertit les pieds en mètres', () => {
    expect(heightOf({ h: 100 }, { field: 'h', scale: 0.3048 })).toBeCloseTo(
      30.48,
      9
    );
  });

  it('écarte une géométrie sans anneau, comme il y en a à Boston', () => {
    expect(
      touchesBox({ type: 'MultiPolygon', coordinates: [[]] }, [0, 0, 1, 1])
    ).toBe(false);
    expect(touchesBox(null, [0, 0, 1, 1])).toBe(false);
  });

  it('garde ce que la recette garde, dans la boîte, avec sa méthode', () => {
    const recipe = {
      keep: { type: ['maison'] },
      height: { field: 'h', methodField: 'source' },
    };
    const read = (properties: object, lon = 0) =>
      toRecord({ properties, geometry: square(lon, 0) }, recipe, [0, 0, 2, 2]);
    expect(read({ type: 'maison', h: 8, source: 'lidar' })?.properties).toEqual(
      { hauteur: 8, methode: 'lidar' }
    );
    expect(read({ type: 'maison' })?.properties).toEqual({
      hauteur: null,
      methode: 'none',
    });
    expect(read({ type: 'pont', h: 8 })).toBeNull();
    expect(read({ type: 'maison', h: 8 }, 50)).toBeNull();
  });

  it('lit un multiple exact d’une hauteur d’étage comme un compte, pas une mesure', () => {
    // 11.2 et 19.6 tels que la source les écrit, au dernier chiffre d'un double près.
    expect(isStoreyCount(11.199999999999999, 2.8)).toBe(true);
    expect(isStoreyCount(19.600000000000001, 2.8)).toBe(true);
    expect(isStoreyCount(3.5, 2.8)).toBe(false);
    expect(isStoreyCount(5.6, undefined)).toBe(false);
  });

  it('nomme les mailles japonaises : la gare de Tokyo est dans la 53394611', () => {
    expect(meshCodes([139.7626, 35.6751, 139.7749, 35.6833])).toEqual([
      '53394611',
    ]);
    expect(meshCodes([139.75, 35.675, 139.775, 35.6916])).toHaveLength(4);
  });

  it('lit un bâtiment de PLATEAU, et ne prend pas −9999 pour une hauteur', () => {
    const building = (height: number) =>
      `<bldg:Building gml:id="a"><bldg:measuredHeight uom="m">${height}</bldg:measuredHeight>` +
      '<bldg:lod0RoofEdge><gml:exterior><gml:posList>35 139 5 35 140 5 36 140 5 35 139 5' +
      '</gml:posList></gml:exterior></bldg:lod0RoofEdge></bldg:Building>';
    const { features, withoutGround } = parsePlateau(
      `<x>${building(12.5)}${building(-9999)}<bldg:Building gml:id="b"></bldg:Building></x>`
    );
    expect(withoutGround).toBe(1);
    expect(features[0]?.geometry.coordinates[0]?.[0]).toEqual([139, 35]);
    expect(features.map((f) => f.properties)).toEqual([
      { hauteur: 12.5, methode: 'measured' },
      { hauteur: null, methode: 'none' },
    ]);
  });

  it('lit un fichier ligne à ligne, même coupé au milieu d’un caractère', async () => {
    const bytes = new TextEncoder().encode(
      '[\n{"type":"Feature","n":"é"},\n{"type":"Feature","n":"b"}\n]'
    );
    const cut = bytes.indexOf(0xc3) + 1;
    async function* stream() {
      yield bytes.slice(0, cut);
      yield bytes.slice(cut);
    }
    const names = [];
    for await (const line of linesOf(stream()))
      names.push(featureOfLine(line)?.n);
    expect(names).toEqual([undefined, 'é', 'b', undefined]);
  });
});
