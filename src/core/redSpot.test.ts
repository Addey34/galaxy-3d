import { describe, expect, it } from 'vitest';
import {
  earthsAcross,
  jupiterKmPerDegree,
  RED_SPOT,
  RED_SPOT_IDS,
  redSpotPlace,
  redSpotSize,
} from './redSpot';

describe('la Grande Tache rouge qui rétrécit', () => {
  it('porte toutes ses dates, dans l’ordre, de plus de trois Terres à une seule', () => {
    expect(RED_SPOT.sizes.map(({ id }) => id)).toEqual([...RED_SPOT_IDS]);
    expect(earthsAcross(redSpotSize('late1800s')!.km)).toBe(3.2);
    expect(earthsAcross(redSpotSize('1979')!.km)).toBe(1.8);
    const last = redSpotSize('2025')!.km;
    expect(last).toBeGreaterThan(RED_SPOT.earthKm);
    expect(last).toBeLessThan(RED_SPOT.earthKm * 1.15);
  });

  it('dit les kilomètres de la NASA, à l’arrondi près', () => {
    // 41 000, 23 300, 20 950 et 17 910 km dans le communiqué de 2014.
    for (const [id, km] of [
      ['late1800s', 41_000],
      ['1979', 23_300],
      ['1995', 20_950],
      ['2009', 17_910],
    ] as const)
      expect(Math.abs(redSpotSize(id)!.km - km)).toBeLessThanOrEqual(50);
  });

  it('place la Tache sur la carte affichée, toujours vers 22 degrés sud', () => {
    for (const { edition, lat } of RED_SPOT.sizes)
      if (edition) {
        expect(redSpotPlace(edition).lat).toBe(lat);
        expect(Math.abs(lat! + 22.5)).toBeLessThan(1);
      }
    expect(redSpotPlace(undefined)).toEqual(
      redSpotPlace(redSpotSize('2025')!.edition)
    );
    expect(redSpotPlace('opal_2015a_natural')).not.toEqual(
      redSpotPlace('opal_2020a_natural')
    );
  });

  it('compte les kilomètres d’un degré sur une planète aplatie', () => {
    expect(jupiterKmPerDegree(0)).toBeCloseTo((Math.PI / 180) * 71492, 6);
    expect(jupiterKmPerDegree(-22.5)).toBeGreaterThan(
      (Math.PI / 180) * 71492 * Math.cos((22.5 * Math.PI) / 180)
    );
  });
});
