import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { RAIN_PLACES, RiverGrid, type RiverFile } from './rivers';

const DATA = 'public/assets/rivers';
const FILE = JSON.parse(
  readFileSync(`${DATA}/index.json`, 'utf8')
) as RiverFile;
const bytes = async (name: string): Promise<Uint8Array> =>
  new Uint8Array(
    await sharp(`${DATA}/${name}`, { limitInputPixels: false })
      .extractChannel(0)
      .raw()
      .toBuffer()
  );
let flow: Uint8Array;
let bed: Uint8Array;
let rivers: RiverGrid;
beforeAll(async () => {
  [flow, bed] = await Promise.all([bytes('flow.webp'), bytes('bed.webp')]);
  rivers = new RiverGrid(FILE, flow, bed);
});
/** Les mers où finissent les gouttes d'un endroit raconté. */
const ends = (id: string): (string | undefined)[] =>
  FILE.places
    .find((place) => place.id === id)!
    .drops.map(([lat, lon]) => {
      const { sea } = rivers.follow(lat, lon)!;
      return sea === null ? undefined : FILE.seas[sea]![1];
    });
const names = (lat: number, lon: number): string[] =>
  rivers.follow(lat, lon)!.rivers.map(({ river }) => FILE.rivers[river]![0]);

describe('une goutte de pluie jusqu’à la mer', () => {
  it('chaque endroit raconté est dans le fichier, et la moyenne est celle des images', () => {
    expect(FILE.places.map(({ id }) => id)).toEqual([...RAIN_PLACES]);
    for (const [k, image] of [flow, bed].entries()) {
      let sum = 0;
      for (const value of image) sum += value;
      expect(sum / image.length).toBeCloseTo(FILE.grid.means[k]!, 2);
    }
  });

  it('quatre gouttes des Alpes vont à quatre mers, trois du Montana à trois océans', () => {
    expect(ends('alps')).toEqual([
      'North Sea',
      'Mediterranean Sea',
      'Adriatic Sea',
      'Black Sea',
    ]);
    const oceans = FILE.places
      .find(({ id }) => id === 'montana')!
      .drops.map(([lat, lon]) => rivers.follow(lat, lon)!.ocean);
    expect(oceans).toEqual(['pacific', 'arctic', 'atlantic']);
  });

  it('elle suit les fleuves que l’on connaît, sans sauter à un bras', () => {
    expect(names(46.62, 8.63).slice(0, 2)).toEqual(['Reuss', 'Rhine']);
    expect(names(47.21, -95.21)).toEqual(['Mississippi']);
    expect(names(55.79, 37.54)).toEqual(['Moskva', 'Oka', 'Volga']);
  });

  it('de Moscou, elle finit dans la Caspienne, qui ne se vide nulle part', () => {
    const { ocean, sea } = rivers.follow(55.79, 37.54)!;
    expect(ocean).toBe('closed');
    expect(FILE.seas[sea!]![1]).toBe('Caspian Sea');
  });

  it('le Mississippi a sa longueur publiée, à un dixième près', () => {
    const length = rivers.follow(47.21, -95.21)!.km.at(-1)!;
    expect(Math.abs(length / 3782 - 1)).toBeLessThan(0.1);
  });

  it('l’Amazone draine près de six millions de km², le plus grand bassin du monde', () => {
    const { basinKm2, end } = rivers.follow(-15.46, -71.71)!;
    expect(basinKm2 / 1e6).toBeGreaterThan(5.7);
    expect(basinKm2 / 1e6).toBeLessThan(7);
    expect(rivers.area.reduce((a, b) => Math.max(a, b), 0)).toBe(basinKm2);
    const inside = rivers.basin(end);
    expect(inside[rivers.cellAt(-3.1, -60)!]).toBe(1);
    expect(inside[rivers.cellAt(48.86, 2.35)!]).toBe(0);
  });

  it('en mer, pas de goutte à suivre ; les deux bords de la carte se touchent', () => {
    expect(rivers.follow(30, -40)).toBeNull();
    expect(rivers.follow(-75, 0)).toBeNull();
    expect(rivers.cellAt(66.5, 179.99)).not.toBe(rivers.cellAt(66.5, -179.99));
    expect(rivers.cellAt(66.5, 180)).toBe(rivers.cellAt(66.5, -180));
  });

  it('une image brouillée de quelques points donne le même chemin', () => {
    const noisy = flow.map((v, i) =>
      v ? Math.min(255, v + ((i * 7) % 19) - 9) : v
    );
    const other = new RiverGrid(FILE, noisy, bed);
    expect(other.follow(46.62, 8.63)).toEqual(rivers.follow(46.62, 8.63));
  });
});
