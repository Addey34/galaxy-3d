import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/solar-flares.json';
import {
  decodeFlare,
  decodeFlares,
  flareClass,
  flaresOn,
  isFlaring,
  strongestFlares,
  type FlareFile,
  type SunFlare,
} from './sunFlares';

/** LES ÉRUPTIONS DU SOLEIL (lot 60) : le fichier livré, et tout ce que la visite en dit. */
const file = JSON.parse(
  readFileSync('public/assets/sun/flares.json', 'utf8')
) as FlareFile;
const flares = decodeFlares(file);
const on = (iso: string): SunFlare[] => flaresOn(flares, new Date(iso));
const at = (iso: string): SunFlare => {
  const found = flares.filter(({ peakMs }) => peakMs === Date.parse(iso));
  expect(found, iso).toHaveLength(1);
  return found[0]!;
};
/** Ce que dit la légende qui suit ce saut de date, en anglais. */
const captionAt = (date: string): string => {
  const from = TOUR.steps.findIndex(
    (step) => typeof step.date === 'object' && step.date.$date === `${date}:00Z`
  );
  return TOUR.steps.slice(from).find(({ kind }) => kind === 'caption')!.text!
    .en;
};

describe('éruptions du Soleil', () => {
  it('lit une ligne avec et sans place, avec et sans fin', () => {
    const epoch = Date.UTC(1995, 0, 1);
    expect(decodeFlare([100, 10, 0, 32, 0, 0], epoch)).toEqual({
      peakMs: epoch + 6_000_000,
      startMs: epoch + 5_400_000,
      endMs: null,
      size: 32,
      region: 0,
      placedBy: 'none',
      saturated: false,
    });
    expect(
      decodeFlare([100, 10, 5, 2480, 10486, 1, 2810, -190, 1], epoch)
    ).toMatchObject({
      lon: 281,
      lat: -19,
      placedBy: 'ground',
      saturated: true,
    });
  });

  it('écrit la classe comme les astronomes', () => {
    expect(
      [10, 20, 99, 100, 390, 2480].map((size) => flareClass({ size }))
    ).toEqual(['M1.0', 'M2.0', 'M9.9', 'X1', 'X3.9', 'X24.8']);
  });

  it('range le fichier par date, et chaque éruption a une place ou le dit', () => {
    expect(
      flares.every((f, i) => !i || f.peakMs >= flares[i - 1]!.peakMs)
    ).toBe(true);
    expect(Object.values(file.placed).reduce((a, b) => a + b)).toBe(
      flares.length
    );
    for (const { placedBy, lat, lon } of flares)
      expect(placedBy === 'none').toBe(lat === undefined || lon === undefined);
  });

  it('sait laquelle a lieu, même quand personne n’a vu la fin', () => {
    const flare = at('2024-05-10T06:54:00Z');
    expect(isFlaring(flare, flare.peakMs)).toBe(true);
    expect(isFlaring(flare, flare.startMs - 60_000)).toBe(false);
    expect(isFlaring(flare, flare.endMs! + 60_000)).toBe(false);
    const open = { ...flare, endMs: null };
    expect(isFlaring(open, 2 * flare.peakMs - flare.startMs)).toBe(true);
    expect(isFlaring(open, 2 * flare.peakMs - flare.startMs + 1)).toBe(false);
  });

  it('confirme la visite : classes, groupes, records', () => {
    for (const [date, size, region] of [
      ['2024-05-10T06:54', 390, 13664],
      ['2024-10-03T12:18', 890, 13842],
      ['2003-10-28T11:10', 2460, 10486],
      ['2003-11-04T19:52', 2480, 10486],
    ] as const) {
      const flare = at(`${date}:00Z`);
      expect(flare, date).toMatchObject({ size, region });
      expect(captionAt(date)).toContain(flareClass(flare));
      expect(captionAt(date).includes('at least')).toBe(flare.saturated);
    }
    expect(strongestFlares(flares, 1)).toEqual([at('2003-11-04T19:52:00Z')]);
    // « Ten other strong flares » du même groupe.
    expect(
      on('2024-05-10T00:00:00Z').filter(({ region }) => region === 13664)
    ).toHaveLength(11);
  });

  it('confirme la visite : l’année la plus active et le long silence', () => {
    const years = new Map<number, number>();
    for (const { peakMs } of flares) {
      const year = new Date(peakMs).getUTCFullYear();
      years.set(year, (years.get(year) ?? 0) + 1);
    }
    const [year, count] = [...years].sort((a, b) => b[1] - a[1])[0]!;
    expect(year).toBe(2024);
    expect(captionAt('2024-10-03T12:18')).toContain(`${count} strong flares`);
    const quiet = Date.parse('2009-08-15T00:00:00Z');
    const next = flares.findIndex(({ peakMs }) => peakMs > quiet);
    const [before, after] = [flares[next - 1]!.peakMs, flares[next]!.peakMs];
    expect(new Date(before).toISOString().slice(0, 7)).toBe('2008-03');
    expect(new Date(after).toISOString().slice(0, 7)).toBe('2009-12');
    expect(captionAt('2009-08-15T00:00')).toContain(
      `${Math.floor((after - before) / 86_400_000)} days`
    );
  });
});
