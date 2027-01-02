import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/sea-ice.json';
import {
  extentAt,
  ICE_POLES,
  iceCell,
  iceChange,
  icePicture,
  landPicture,
  lastIceYear,
  unfold,
  type IceMonth,
  type IcePole,
  type SeaIce,
  type SeaIceFile,
} from './seaIce';

const DATA = 'public/assets/sea-ice';
let ice: SeaIce;
beforeAll(async () => {
  const file = JSON.parse(
    readFileSync(`${DATA}/index.json`, 'utf8')
  ) as SeaIceFile;
  const bitsOf = async (pole: IcePole): Promise<Uint8Array> => {
    const bytes = new Uint8Array(
      await sharp(`${DATA}/${pole}.webp`).extractChannel(0).raw().toBuffer()
    );
    const { count, mean } = file.poles[pole];
    expect(bytes).toHaveLength(file.image.columns * file.image.rows * count);
    expect(
      bytes.reduce((sum, byte) => sum + byte, 0) / bytes.length
    ).toBeCloseTo(mean, 2);
    return unfold(bytes, file.poles[pole], file.years);
  };
  ice = {
    file,
    bits: { north: await bitsOf('north'), south: await bitsOf('south') },
  };
});
/** Septembre se dit 9 ici, comme dans une visite. */
const at = (month: number, year: number): IceMonth => ({
  month: month - 1,
  year,
});
const frozen = (
  pole: IcePole,
  when: IceMonth,
  lat: number,
  lon: number
): boolean => {
  const grid = ice.file.poles[pole];
  const { column, row } = iceCell(grid, pole, lat, lon);
  return (
    icePicture(ice, pole, when)[
      Math.floor(row) * grid.columns + Math.floor(column)
    ]! > 127
  );
};
const septembers = (): number[] =>
  ice.file.poles.north.extent[8]!.map((value) => value!);

describe('la banquise depuis 1979', () => {
  it('met la glace à sa place : le pôle toujours, le détroit de Béring l’hiver seulement', () => {
    expect(frozen('north', at(9, 1979), 89.5, 0)).toBe(true);
    expect(frozen('north', at(9, 2026), 89.5, 0)).toBe(true);
    expect(frozen('north', at(3, 2025), 65, -169)).toBe(true);
    expect(frozen('north', at(9, 2025), 65, -169)).toBe(false);
    // La baie d'Hudson gèle l'hiver ; la mer de Norvège, jamais.
    expect(frozen('north', at(3, 1985), 60, -86)).toBe(true);
    expect(frozen('north', at(3, 1985), 68, 5)).toBe(false);
    // La mer de Weddell garde sa glace l'été ; au nord de la mer de Ross, elle ne vient que l'hiver.
    expect(frozen('south', at(2, 2023), -74, -55)).toBe(true);
    expect(frozen('south', at(9, 2014), -66, 180)).toBe(true);
    expect(frozen('south', at(2, 2014), -66, 180)).toBe(false);
  });

  it('a perdu au nord-est de la Sibérie la glace de septembre', () => {
    expect(frozen('north', at(9, 1980), 75, 170)).toBe(true);
    expect(frozen('north', at(9, 2012), 75, 170)).toBe(false);
  });

  it('compte la plateforme de Ross comme de la terre, et rien au nord', () => {
    const { columns } = ice.file.poles.south;
    const { column, row } = iceCell(ice.file.poles.south, 'south', -81, -175);
    expect(
      landPicture(ice, 'south')[Math.floor(row) * columns + Math.floor(column)]
    ).toBe(255);
    expect(landPicture(ice, 'north').some((value) => value > 0)).toBe(false);
  });

  it('dit « pas de mesure » pour l’hiver où le satellite s’est tu', () => {
    for (const pole of ICE_POLES) {
      expect(extentAt(ice.file, pole, at(12, 1987))).toBeNull();
      expect(extentAt(ice.file, pole, at(1, 1988))).toBeNull();
      expect(extentAt(ice.file, pole, at(2, 1988))).not.toBeNull();
    }
  });

  it('tient ce que disent la fiche et la visite', () => {
    const { file } = ice;
    const all = septembers();
    const of = (year: number): number => all[year - file.first]!;
    expect(Math.min(...all)).toBe(of(2012));
    expect(of(2012) / of(1979)).toBeCloseTo(0.5, 1);
    // Tous les mois de septembre depuis 2007 sous tous ceux d'avant.
    const turn = 2007 - file.first;
    expect(Math.max(...all.slice(turn))).toBeLessThan(
      Math.min(...all.slice(0, turn))
    );
    expect(iceChange(file, 'north', 8).by).toBeLessThan(-0.3);
    // Septembre est le creux de chaque année, au nord.
    for (let year = file.first; year < file.first + file.years - 1; year++) {
      const months = file.poles.north.extent
        .map((years) => years[year - file.first])
        .filter((value) => typeof value === 'number');
      expect(Math.min(...months), String(year)).toBe(of(year));
    }
    expect(
      extentAt(file, 'north', at(3, 2025))! /
        extentAt(file, 'north', at(9, 2025))!
    ).toBeCloseTo(3, 1);

    const south = file.poles.south.extent;
    const year2025 = south.map((years) => years[2025 - file.first]!);
    expect(Math.round(Math.min(...year2025))).toBe(2);
    expect(Math.round(Math.max(...year2025))).toBe(18);
    const summers = south[1]!
      .map((value, i) => [value!, file.first + i] as const)
      .sort((a, b) => a[0] - b[0]);
    expect(summers[0]![1]).toBe(2023);
    for (const [, year] of summers.slice(0, 6))
      expect(year).toBeGreaterThanOrEqual(2017);
    const peak = Math.max(...south.flat().map((value) => value ?? 0));
    expect(extentAt(file, 'south', at(9, 2014))).toBe(peak);
  });

  it('ne montre dans la visite que des mois mesurés', () => {
    for (const step of TOUR.steps)
      if ('pole' in step)
        expect(
          extentAt(ice.file, step.pole as IcePole, at(step.month!, step.year!))
        ).not.toBeNull();
    expect(lastIceYear(ice.file, 'north', 8)).toBe(
      ice.file.first + ice.file.years - 1
    );
  });
});
