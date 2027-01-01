import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANCIENT_LANDS,
  ancientCity,
  ancientPlace,
  GEOLOGIC_PERIODS,
  groundOf,
  mapAge,
  mapPath,
  nearestEdge,
  oldestAge,
  PLATE_PLACES,
  PLATE_PLACE_IDS,
  type AncientEarthFile,
  type PlateFile,
} from './ancientEarth';

/** La Terre d'autrefois et les plaques (lot 63) : le relevé livré, le calcul des lieux, et ce que disent la fiche et la visite. */
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const file = read(
  'public/assets/ancient-earth/ancient.json'
) as AncientEarthFile;
const plates = read('public/assets/ancient-earth/plates.json') as PlateFile;
const city = (name: string) => file.cities.find((c) => c.name === name)!;
const land = (id: string) => file.lands.find((l) => l.id === id)!;
const ages = file.periods.map((_, i) => i * file.step);
const RAD = Math.PI / 180;
const gap = (
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number =>
  Math.acos(
    Math.min(
      1,
      Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
        Math.cos(a.lat * RAD) *
          Math.cos(b.lat * RAD) *
          Math.cos((a.lon - b.lon) * RAD)
    )
  ) / RAD;

describe('la Terre d’autrefois', () => {
  it('a une carte par âge, et une seule', () => {
    expect(oldestAge(file)).toBe(540);
    expect(file.land).toHaveLength(ages.length);
    for (const age of ages)
      expect(existsSync(`public${mapPath(age)}`), String(age)).toBe(true);
    expect(mapAge(file, 252)).toBe(250);
    expect(mapAge(file, -4)).toBe(0);
    expect(mapAge(file, 9999)).toBe(540);
  });

  it('nomme les périodes dans l’ordre du temps', () => {
    const last = file.periods.map((p) => p[0]!);
    expect(last[0]).toBe(GEOLOGIC_PERIODS.indexOf('quaternary'));
    for (let i = 1; i < last.length; i++)
      expect(last[i]!).toBeLessThanOrEqual(last[i - 1]!);
    const at = (age: number) =>
      file.periods[age / file.step]!.map((i) => GEOLOGIC_PERIODS[i]);
    expect(at(250)).toEqual(['permian', 'triassic']);
    expect(at(200)).toEqual(['triassic', 'jurassic']);
    expect(at(65)).toEqual(['cretaceous', 'paleogene']);
    expect(at(150)).toEqual(['jurassic']);
  });

  it('met les lieux là où le service de GPlates les met', () => {
    expect(file.witnesses.length).toBeGreaterThan(50);
    for (const { city: name, age, lat, lon } of file.witnesses)
      expect(
        gap(ancientPlace(file, city(name), age)!, { lat, lon }),
        `${name} ${age}`
      ).toBeLessThan(0.1);
  });

  it('laisse chaque lieu à sa place aujourd’hui, et le fait bouger sans saut', () => {
    for (const c of file.cities)
      expect(gap(ancientPlace(file, c, 0)!, c), c.name).toBeLessThan(0.1);
    // Cinq millions d'années à 25 cm par an, l'Inde au plus vite : 11 degrés. Au-delà, c'est une erreur de lecture.
    for (const c of file.cities)
      for (
        let age = file.step;
        age <= Math.min(c.born, 540);
        age += file.step
      ) {
        const [a, b] = [
          ancientPlace(file, c, age),
          ancientPlace(file, c, age - file.step),
        ];
        if (a && b) expect(gap(a, b), `${c.name} ${age}`).toBeLessThan(20);
      }
  });

  it('montre la Pangée : l’Amérique du Sud contre l’Afrique, l’Inde contre l’Antarctique', () => {
    const apart = (a: string, b: string, age: number) =>
      gap(ancientPlace(file, land(a), age)!, ancientPlace(file, land(b), age)!);
    expect(apart('south-america', 'africa', 255)).toBeLessThan(
      0.5 * apart('south-america', 'africa', 0)
    );
    expect(apart('india', 'antarctica', 255)).toBeLessThan(
      0.3 * apart('india', 'antarctica', 0)
    );
    expect(apart('india', 'china', 90)).toBeGreaterThan(
      2 * apart('india', 'china', 0)
    );
  });

  it('ne place pas un sol avant sa naissance', () => {
    const reykjavik = city('Reykjavík');
    expect(reykjavik.born).toBe(15);
    expect(ancientCity(file, reykjavik, 15)).not.toBeNull();
    expect(ancientCity(file, reykjavik, 20)).toBeNull();
    expect(groundOf(file, reykjavik, 200)).toBe('-');
    for (const c of file.cities) expect(c.ground).toHaveLength(ages.length);
  });

  it('a ses noms de terres et ses plaques', () => {
    expect(file.lands.map(({ id }) => id)).toEqual([...ANCIENT_LANDS]);
    for (const l of file.lands)
      for (const age of ages)
        expect(ancientPlace(file, l, age), `${l.id} ${age}`).not.toBeNull();
    expect(ancientPlace(file, { plate: -1, lat: 0, lon: 0 }, 0)).toBeNull();
  });
});

describe('les plaques d’aujourd’hui', () => {
  it('ont un pas de moins que de points', () => {
    expect(plates.edges.length).toBeGreaterThan(1000);
    for (const { mm, at } of plates.edges)
      expect(at.length).toBe(2 * (mm.length + 1));
  });

  it('ont le bord annoncé à chaque lieu proposé', () => {
    expect(PLATE_PLACES.map(({ id }) => id)).toEqual([...PLATE_PLACE_IDS]);
    for (const place of PLATE_PLACES) {
      const near = nearestEdge(plates, place)!;
      expect(near.km, place.id).toBeLessThan(120);
      for (const kind of ['apart', 'slide', 'close'] as const)
        expect(
          nearestEdge(plates, { ...place, kind })!.km,
          `${place.id} ${kind}`
        ).toBeGreaterThanOrEqual(near.km);
    }
  });

  it('plongent plus vite aux Tonga que partout ailleurs', () => {
    const fastest = Math.max(
      ...plates.edges
        .filter(({ kind }) => kind === 'close')
        .flatMap(({ mm }) => mm)
    );
    const tonga = plates.edges.filter(({ pair }) => /TO.PA/.test(pair));
    expect(Math.max(...tonga.flatMap(({ mm }) => mm))).toBe(fastest);
  });
});

describe('la visite', () => {
  const tour = read('src/registry/tours/drifting-continents.json') as {
    steps: {
      kind: string;
      age?: number;
      city?: string;
      place?: string;
      text?: Record<string, string>;
    }[];
  };
  const after = (i: number): string =>
    tour.steps.slice(i).find(({ text }) => text)!.text!['en']!;

  it('dit ce que disent les cartes et les bords', () => {
    tour.steps.forEach((step, i) => {
      if (step.kind === 'showPlates') {
        const place = PLATE_PLACES.find(({ id }) => id === step.place)!;
        expect(after(i)).toContain(
          `${nearestEdge(plates, place)!.mm / 10} cm a year`
        );
      }
      if (step.kind !== 'showAncientEarth') return;
      expect(after(i)).toContain(`${step.age} million years ago`);
      if (step.city) expect(city(step.city)).toBeDefined();
    });
    // « sous l'eau » il y a 90 millions d'années, « des montagnes, tout près de l'équateur » il y a 300.
    expect(groundOf(file, city('Paris'), 90)).toBe('s');
    expect(groundOf(file, city('Paris'), 300)).toBe('m');
    expect(Math.abs(ancientCity(file, city('Paris'), 300)!.lat)).toBeLessThan(
      5
    );
  });
});
