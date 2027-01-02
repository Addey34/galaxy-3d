import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, expect, test } from 'vitest';
import {
  HOLE_DOBSON,
  lastOzoneYear,
  OZONE_VIEWS,
  ozoneArea,
  ozoneAt,
  ozoneDay,
  ozoneMap,
  ozoneYear,
  type Ozone,
  type OzoneFile,
} from './ozoneHole';

const file = JSON.parse(
  readFileSync('public/assets/ozone-hole/index.json', 'utf8')
) as OzoneFile;
let ozone: Ozone;
beforeAll(async () => {
  const { data, info } = await sharp('public/assets/ozone-hole/years.webp')
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([
    file.columns,
    file.rows * file.count,
  ]);
  ozone = { file, maps: new Uint8Array(data) };
});
const pole = (view: (typeof OZONE_VIEWS)[number]): number =>
  ozoneAt(ozone, -72, 0, ozoneMap(file, view))!;

test('le trou se creuse au-dessus du pôle Sud, pas ailleurs', () => {
  expect(pole('before')).toBeGreaterThan(HOLE_DOBSON);
  for (const view of ['alarm', 'record', 'now'] as const)
    expect(pole(view)).toBeLessThan(HOLE_DOBSON);
  for (const view of OZONE_VIEWS)
    expect(ozoneAt(ozone, 48, 2, ozoneMap(file, view))).toBeGreaterThan(
      HOLE_DOBSON
    );
});

test('le 24 septembre 2002, il y a deux trous, et de l’ozone entre eux', () => {
  const split = ozoneMap(file, 'split');
  const ring = Array.from({ length: 72 }, (_, k) =>
    Array.from({ length: 7 }, (_, j) =>
      ozoneAt(ozone, -58 - j * 3, k * 5 - 180, split)
    ).some((v) => v !== null && v < HOLE_DOBSON)
  );
  const edges = ring.filter((hole, k) => hole !== ring.at(k - 1)).length;
  expect(edges).toBe(4);
});

test('ce que racontent la fiche et la visite tient à la table de la NASA', () => {
  const area = (view: (typeof OZONE_VIEWS)[number]): number =>
    ozoneArea(file, ozoneMap(file, view))!;
  expect(area('before')).toBeLessThan(0.5);
  // Presque l'Afrique, 30 millions de km².
  expect(area('record')).toBeGreaterThan(29);
  expect(area('record')).toBeLessThan(30);
  // 2019 : moins de la moitié de l'année d'avant et de celle d'après.
  const of = (year: number): number => ozoneArea(file, year - file.first)!;
  expect(area('small')).toBeLessThan(Math.min(of(2018), of(2020)) / 2);
  // La dernière année est encore un grand trou : on ne dit pas qu'il se referme chaque année.
  expect(area('now')).toBeGreaterThan(20);
  // Mais depuis 2000, aucun jour n'a fait mieux.
  const most = file.years.map((year) => year?.most ?? 0);
  expect(most.indexOf(Math.max(...most))).toBe(2000 - file.first);
  expect(file.years[1995 - file.first]).toBeNull();
  // Il y reste un peu plus d'ozone qu'il y a vingt ans, et les dix dernières années font un trou plus petit que les dix d'autour de 2000.
  const over = (from: number, key: 'mean' | 'depth'): number =>
    Array.from(
      { length: 10 },
      (_, k) => file.years[from + k - file.first]![key]
    ).reduce((sum, value) => sum + value, 0) / 10;
  const last = lastOzoneYear(file);
  expect(file.years.at(-1)!.depth).toBeGreaterThan(
    file.years[2006 - file.first]!.depth * 1.15
  );
  expect(over(last - 9, 'depth')).toBeGreaterThan(over(1998, 'depth'));
  expect(over(last - 9, 'mean')).toBeLessThan(over(1998, 'mean'));
});

test('chaque moment tombe sur sa carte', () => {
  expect(ozoneYear(file, ozoneMap(file, 'before'))).toBe(1979);
  expect(ozoneYear(file, ozoneMap(file, 'split'))).toBe(2002);
  expect(ozoneDay(file, ozoneMap(file, 'record'))).toBe('record');
  expect(ozoneYear(file, ozoneMap(file, 'now'))).toBe(lastOzoneYear(file));
});
