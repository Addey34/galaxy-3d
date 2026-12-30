import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tideModel from '@/config/tideModel.json';
import {
  createTideMap,
  decodeTides,
  tideAt,
  tideCandidate,
  tideHeights,
  tideStep,
} from './tides';

const bytes = readFileSync(`public/${tideModel.file}`);
const model = decodeTides(
  bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer
);

/**
 * Prédictions OFFICIELLES de la NOAA (CO-OPS, domaine public), heure par heure le 1er mars 2035 en temps universel,
 * par rapport au niveau moyen de la mer. Lues le 2026-12-30 ; aucune n'a servi au calcul.
 */
const NOAA: Record<
  string,
  { at: [number, number]; within: number; metres: number[] }
> = {
  Bermudes: {
    at: [32.37, -64.7],
    within: 0.06,
    metres: [
      -0.323, -0.205, -0.052, 0.098, 0.207, 0.254, 0.231, 0.145, 0.016, -0.124,
      -0.241, -0.307, -0.311, -0.256, -0.155, -0.04, 0.056, 0.107, 0.101, 0.041,
      -0.061, -0.18, -0.282, -0.341,
    ],
  },
  Wake: {
    at: [19.29, 166.6],
    within: 0.06,
    metres: [
      -0.139, -0.225, -0.257, -0.23, -0.152, -0.048, 0.051, 0.117, 0.137, 0.111,
      0.046, -0.045, -0.14, -0.212, -0.24, -0.218, -0.149, -0.048, 0.058, 0.142,
      0.185, 0.182, 0.138, 0.06,
    ],
  },
  Kodiak: {
    at: [57.6, -152.2],
    within: 0.12,
    metres: [
      -0.215, 0.121, 0.37, 0.457, 0.375, 0.166, -0.105, -0.381, -0.581, -0.61,
      -0.445, -0.158, 0.189, 0.549, 0.835, 0.956, 0.881, 0.64, 0.295, -0.093,
      -0.459, -0.709, -0.773, -0.687,
    ],
  },
};

describe('la marée calculée', () => {
  it.each(Object.entries(NOAA))(
    'suit la prédiction de la NOAA à %s, neuf ans après',
    (_, { at, within, metres }) => {
      const mine = metres.map((_value, hour) =>
        tideAt(model, new Date(Date.UTC(2035, 2, 1, hour)), ...at)!
      );
      const mean = (list: number[]) =>
        list.reduce((s, v) => s + v, 0) / list.length;
      // Les marées annuelles, absentes du modèle réduit, déplacent la journée entière : on compare le mouvement.
      const a = mean(metres);
      const b = mean(mine);
      const rms = Math.sqrt(
        mean(metres.map((v, i) => (v - a - (mine[i]! - b)) ** 2))
      );
      expect(rms).toBeLessThan(within);
    }
  );

  it('monte aux plus fortes marées du globe, sans estuaire absurde', () => {
    let highest = 0;
    for (let hour = 0; hour < 24 * 15; hour += 3)
      for (const metres of tideHeights(
        model,
        new Date(Date.UTC(2026, 2, 10, hour))
      ))
        highest = Math.max(highest, Math.abs(metres));
    expect(highest).toBeGreaterThan(4);
    expect(highest).toBeLessThan(8);
  });

  it('ne dit rien sur la terre, au-delà de 66 degrés, ni hors de sa période', () => {
    const date = new Date(Date.UTC(2026, 5, 1));
    expect(tideAt(model, date, 47, 2)).toBeNull();
    expect(tideAt(model, date, 80, 0)).toBeNull();
    expect(tideStep(new Date(Date.UTC(1850, 0, 1)))).toBeNull();
    expect(tideCandidate(new Date(Date.UTC(1850, 0, 1))).product).toBeNull();
    expect(tideCandidate(date).product?.kind).toBe('ephemeris');
  });

  it('peint le nord en haut et l’ouest à gauche', () => {
    const map = createTideMap(model);
    const date = new Date(Date.UTC(2026, 5, 1));
    map.paint(tideHeights(model, date));
    const alphaAt = (lat: number, lon: number) =>
      map.data[
        (Math.floor((90 - lat) * 2) * map.width + Math.floor((lon + 180) * 2)) *
          4 +
          3
      ]!;
    // La France, l'Australie et le Brésil sont de la terre ; leurs symétriques sont de la mer.
    for (const [lat, lon] of [
      [47, 2],
      [-25, 135],
      [-10, -50],
    ] as const)
      expect(alphaAt(lat, lon)).toBe(0);
    expect(
      alphaAt(-47, 2) + alphaAt(25, -45) + alphaAt(-30, 90)
    ).toBeGreaterThan(60);
    expect(alphaAt(75, 0)).toBe(0);
  });

  it('refuse un fichier tronqué', () => {
    expect(() => decodeTides(new ArrayBuffer(10))).toThrow(/octets/);
  });
});
