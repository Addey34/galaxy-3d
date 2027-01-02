import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/heavier-lighter.json';
import {
  GRAVITY_INKS,
  GRAVITY_PLACES,
  GRAVITY_WORLDS,
  gramsAt,
  gramsOf,
  PERSON_KG,
  type GravityFile,
  type GravityMap,
  type GravityPlaceId,
  type GravityWorld,
} from './gravityMap';

const DATA = 'public/assets/gravity';
const FILE = JSON.parse(
  readFileSync(`${DATA}/index.json`, 'utf8')
) as GravityFile;
const maps = {} as Record<GravityWorld, GravityMap>;
beforeAll(async () => {
  for (const world of GRAVITY_WORLDS)
    maps[world] = {
      world,
      file: FILE.worlds[world],
      retrieved: FILE.retrieved,
      bytes: new Uint8Array(
        await sharp(`${DATA}/${world}.webp`).extractChannel(0).raw().toBuffer()
      ),
    };
});
const grams = (world: GravityWorld, id: GravityPlaceId): number => {
  const { lat, lon } = FILE.worlds[world].places.find(
    (place) => place.id === id
  )!;
  return gramsAt(maps[world], lat, lon);
};
/** La moyenne sur un cercle autour d'un lieu, en grammes. */
const ring = (
  world: GravityWorld,
  lat: number,
  lon: number,
  degrees: number
): number => {
  let sum = 0;
  for (let k = 0; k < 36; k++) {
    const turn = (k * Math.PI) / 18;
    sum += gramsAt(
      maps[world],
      lat + degrees * Math.sin(turn),
      lon + (degrees * Math.cos(turn)) / Math.cos((lat * Math.PI) / 180)
    );
  }
  return sum / 36;
};
const caption = (words: string): string =>
  TOUR.steps
    .flatMap((step) => ('text' in step && step.text ? [step.text.en] : []))
    .find((text) => text.includes(words))!;

describe('plus lourd ici, plus léger là', () => {
  it('livre une carte par monde, et tous ses lieux', () => {
    for (const world of GRAVITY_WORLDS) {
      const { columns, rows, count } = FILE.worlds[world];
      expect(maps[world].bytes.length).toBe(columns * rows * count);
    }
    expect(
      GRAVITY_WORLDS.flatMap((world) =>
        FILE.worlds[world].places.map(({ id }) => id)
      )
    ).toEqual([...GRAVITY_PLACES]);
  });

  it('retrouve l’attraction moyenne de chaque monde', () => {
    // 1,62 m/s² sur la Lune, 3,71 sur Mars.
    expect(FILE.worlds.moon.averageMgal / 1e5).toBeCloseTo(1.62, 2);
    expect(FILE.worlds.mars.averageMgal / 1e5).toBeCloseTo(3.71, 2);
    expect(gramsOf(FILE.worlds.moon, 128)).toBe(0);
  });

  it('tient les nombres de la visite', () => {
    expect(caption('round seas')).toContain('about 130 grams');
    expect(grams('moon', 'serenity')).toBeCloseTo(130, -1);
    expect(caption('giant volcano')).toContain('more than 500 grams');
    expect(grams('mars', 'olympus')).toBeGreaterThan(500);
    expect(caption('great canyon')).toContain('130 grams less');
    expect(grams('mars', 'valles')).toBeCloseTo(-130, -1);
    expect(grams('mars', 'isidis')).toBeGreaterThan(40);
  });

  it('dessine une cible à la Mer Orientale, et un anneau léger autour des Crises', () => {
    const { lat, lon } = FILE.worlds.moon.places.find(
      ({ id }) => id === 'orientale'
    )!;
    const centre = grams('moon', 'orientale');
    const light = ring('moon', lat, lon, 9);
    const outer = Math.max(
      ...[13, 15, 17, 19].map((away) => ring('moon', lat, lon, away))
    );
    expect(centre).toBeGreaterThan(60);
    expect(light).toBeLessThan(-20);
    expect(outer).toBeGreaterThan(10);
    expect(ring('moon', 16.2, 59.1, 11)).toBeLessThan(-20);
  });

  it('allège quand même le sommet d’Olympus Mons', () => {
    // À 21 km au-dessus du reste, l'éloignement du centre retire plus que la montagne n'ajoute.
    const away = (2 * 21 * PERSON_KG * 1000) / 3396;
    expect(grams('mars', 'olympus')).toBeLessThan(away);
  });

  it('range ses couleurs du plus léger au plus lourd, avec zéro au gris', () => {
    for (const world of GRAVITY_WORLDS) {
      const stops = GRAVITY_INKS[world].map(([value]) => value);
      expect(stops).toEqual([...stops].sort((a, b) => a - b));
      expect(stops).toContain(0);
    }
  });
});
