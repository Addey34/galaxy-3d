import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  busiestMonth,
  byteOf,
  densityOf,
  isLightningWorld,
  LIGHTNING_PLACE_IDS,
  lightningMapPath,
  lightningSum,
  scaleOf,
  stepsOf,
  strikeAt,
  type EarthLightning,
  type JupiterLightning,
} from './lightning';

/** LA FOUDRE (lot 68) : les fichiers livrés, et ce que la fiche et la visite en disent. */
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const earth = json('public/assets/lightning/earth.json') as EarthLightning;
const jupiter = json(
  'public/assets/lightning/jupiter.json'
) as JupiterLightning;
const maps = Array.from({ length: 13 }, (_, month) =>
  Uint8Array.from(readFileSync(`public${lightningMapPath(month)}`))
);
const at = (month: number, lat: number, lon: number): number =>
  densityOf(
    maps[month]![
      Math.floor((lat + 90) * 2) * earth.columns + Math.floor((lon + 180) * 2)
    ]!,
    scaleOf(earth, month)
  );

describe('La foudre de la Terre', () => {
  it('le lac de Maracaibo est le plus foudroyé, puis l’est du Congo', () => {
    const top = maps[0]!.reduce((a, b) => Math.max(a, b), 0);
    expect(maps[0]!.filter((v) => v === top)).toHaveLength(1);
    const cell = maps[0]!.indexOf(top);
    // Le lac est entre 9° et 11° nord, 71° et 72,5° ouest.
    expect(Math.floor(cell / earth.columns) / 2 - 89.75).toBeCloseTo(9.75);
    expect((cell % earth.columns) / 2 - 179.75).toBeCloseTo(-71.75);
    const [first, second] = [...earth.places].sort((a, b) => b.year - a.year);
    expect([first!.id, second!.id]).toEqual(['maracaibo', 'congo']);
  });

  it('chaque endroit dit ce que dit la carte sous lui, l’année et chaque mois', () => {
    expect(earth.places.map(({ id }) => id)).toEqual([...LIGHTNING_PLACE_IDS]);
    for (const place of earth.places) {
      expect(new Set(place.names.map((name) => name.trim())).has('')).toBe(
        false
      );
      const sum = place.months.reduce((a, b) => a + b, 0);
      expect(Math.abs(sum - place.year)).toBeLessThan(0.07);
      if (place.year > 1)
        expect(at(0, place.lat, place.lon) / place.year).toBeCloseTo(1, 1);
      const month = busiestMonth(place);
      if (place.months[month - 1]! > 0.5)
        expect(
          at(month, place.lat, place.lon) / place.months[month - 1]!
        ).toBeCloseTo(1, 1);
    }
  });

  it('les phrases de la visite : trois quarts sur terre, janvier au sud, juillet au nord', () => {
    expect(earth.satellites).toBe(46);
    expect(earth.landShare).toBeGreaterThan(0.72);
    expect(earth.landShare).toBeLessThan(0.78);
    expect(1 - earth.north[0]!).toBeCloseTo(6 / 7, 1);
    expect(earth.north[6]).toBeGreaterThan(0.9);
    // Les antennes en manquent : la fiche le dit.
    expect(earth.perSecond).toBeLessThan(earth.satellites);
  });

  it('les couleurs se suivent et tiennent sur l’échelle', () => {
    for (const month of [0, 7]) {
      const bytes = stepsOf(month).map((s) => byteOf(s, scaleOf(earth, month)));
      expect([...bytes].sort((a, b) => a - b)).toEqual(bytes);
      expect(bytes[0]).toBeGreaterThan(10);
      expect(bytes.at(-1)).toBeLessThan(250);
      expect(
        densityOf(Math.round(bytes[2]!), scaleOf(earth, month)) /
          stepsOf(month)[2]!
      ).toBeCloseTo(1, 1);
    }
  });

  it('les étincelles tirées au hasard suivent la carte', () => {
    const total = lightningSum(
      maps[7]!,
      scaleOf(earth, 7),
      earth.rows,
      earth.columns
    );
    const n = 4000;
    let north = 0;
    for (let i = 0; i < n; i++) {
      const { lat, lon } = strikeAt(
        total,
        earth.columns,
        (i + 0.5) / n,
        0.5,
        0.5
      );
      expect(at(7, lat, lon)).toBeGreaterThan(0);
      if (lat > 0) north++;
    }
    expect(north / n).toBeCloseTo(earth.north[6]!, 1);
    for (const pick of [0, 1]) {
      const { lat, lon } = strikeAt(total, earth.columns, pick, 1, 1);
      expect(Math.abs(lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
    }
  });
});

describe('La foudre de Jupiter', () => {
  const marks = [...jupiter.sferics, ...jupiter.whistlers];
  it('pas plus de marques que d’éclairs entendus, toutes sur la planète', () => {
    expect(jupiter.sferics.length).toBeLessThan(jupiter.heard.sferics);
    expect(jupiter.whistlers.length).toBeLessThan(jupiter.heard.whistlers);
    expect(jupiter.sferics.length).toBeGreaterThan(200);
    expect(jupiter.whistlers.length).toBeGreaterThan(300);
    for (const [lat, lon] of marks) {
      expect(Math.abs(lat)).toBeLessThanOrEqual(90);
      expect(lon).toBeGreaterThanOrEqual(0);
      expect(lon).toBeLessThan(360);
    }
  });

  it('presque toutes loin de l’équateur, comme le dit la visite', () => {
    const far = marks.filter(([lat]) => Math.abs(lat) > 25).length;
    expect(far / marks.length).toBeGreaterThan(0.9);
  });

  it('la figure est bien lue : sa croix isolée au nord de l’équateur est à sa place', () => {
    expect(
      jupiter.whistlers.some(
        ([lat, lon]) => Math.abs(lat - 14.3) < 1 && lon > 100 && lon < 260
      )
    ).toBe(true);
  });
  it('les mondes connus', () => {
    expect(isLightningWorld('jupiter')).toBe(true);
    expect(isLightningWorld('mars')).toBe(false);
  });
});
