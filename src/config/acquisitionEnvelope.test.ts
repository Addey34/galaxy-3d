import { describe, expect, it } from 'vitest';

import {
  envelopeOf,
  INDEX_FORMATS,
  splitPdsRow,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/acquisition-envelope.mjs';

/**
 * L'ENVELOPPE D'ACQUISITION est une borne extérieure des images CANDIDATES d'une cible, pas la
 * liste des images d'une mosaïque (GAL-SURFACE-COVERAGE-002). Ces tests fixent ce que le module
 * compte, ce qu'il écarte, et l'arrondi (toujours vers l'extérieur).
 */

const voyager = (
  target: string,
  start: string,
  stop: string,
  sc = 'VOYAGER_1'
) =>
  `"${sc}","JUPITER_ENCOUNTER","${target.padEnd(8)}","0930J1-085",13854.55,"${start}","${stop}","NARROW_ANGLE_CAMERA","1:1"`;
const galileo = (target: string, time: string) =>
  `"03464059.00","GALILEO","SSI","GO-J/JSA-SSI-2-REDR-V1.0","OPN0115","J0GSOPNAV115","REDR","${target.padEnd(10)}","${time}","CLEAR"`;

describe('enveloppe d’acquisition des index PDS', () => {
  it('découpe un champ entre guillemets qui contient des espaces et des barres', () => {
    expect(splitPdsRow('"A  ","GO-J/JSA", 12.5,"x"')).toEqual([
      'A',
      'GO-J/JSA',
      '12.5',
      'x',
    ]);
  });

  it('ne retient que la cible demandée, première et dernière image, par mission', () => {
    const lines = [
      voyager('GANYMEDE', '1979-03-05T12:00:00Z', '1979-03-05T12:30:00Z'),
      voyager(
        'GANYMEDE',
        '1979-07-09T08:00:00Z',
        '1979-07-09T08:10:00Z',
        'VOYAGER_2'
      ),
      voyager('IO', '1978-12-01T00:00:00Z', '1978-12-01T00:10:00Z'),
    ];
    const e = envelopeOf(lines, INDEX_FORMATS.voyager, 'ganymede');
    expect(e.count).toBe(2);
    expect(e.first).toBe('1979-03-05T12:00:00Z');
    expect(e.last).toBe('1979-07-09T08:10:00Z');
    expect(Object.keys(e.byMission).sort()).toEqual(['VOYAGER_1', 'VOYAGER_2']);
  });

  it('arrondit vers l’extérieur à la seconde et lit un instant unique (Galileo)', () => {
    const lines = [
      galileo('GANYMEDE', '1996-06-27T06:00:01.600Z'),
      galileo('GANYMEDE', '2000-12-28T11:59:59.015Z'),
    ];
    const e = envelopeOf(lines, INDEX_FORMATS.galileo, 'GANYMEDE');
    expect(e.first).toBe('1996-06-27T06:00:01Z');
    expect(e.last).toBe('2000-12-28T12:00:00Z');
  });

  it('écarte une ligne sans instant valide et la compte, sans la perdre en silence', () => {
    const lines = [
      galileo('GANYMEDE', 'UNK'),
      galileo('GANYMEDE', '1997-04-05T07:08:09Z'),
    ];
    const e = envelopeOf(lines, INDEX_FORMATS.galileo, 'GANYMEDE');
    expect(e.count).toBe(1);
    expect(e.skipped).toBe(1);
  });

  it('rend une enveloppe vide, pas une date inventée, pour une cible absente', () => {
    const e = envelopeOf(
      [galileo('EUROPA', '1996-12-19T06:00:00Z')],
      INDEX_FORMATS.galileo,
      'GANYMEDE'
    );
    expect(e).toMatchObject({ count: 0, first: null, last: null });
  });
});
