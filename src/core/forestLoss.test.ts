import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, expect, test } from 'vitest';
import {
  causeAt,
  FOREST_GROUPS,
  FOREST_PLACES,
  forestPlace,
  groupOf,
  historyOf,
  lossOf,
  paintForest,
  type ForestFile,
  type ForestGroup,
  type ForestView,
} from './forestLoss';

const file = JSON.parse(
  readFileSync('public/assets/forest-loss/index.json', 'utf8')
) as ForestFile;
const grid = file.maps[1]!;
let bytes: Uint8Array;
beforeAll(async () => {
  const { data, info } = await sharp(`public/assets/forest-loss/${grid.name}`)
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([
    grid.columns,
    grid.rows * grid.count,
  ]);
  bytes = new Uint8Array(data);
});

const share = (country: string | null, group: ForestGroup): number =>
  lossOf(historyOf(file, country)!).shares[FOREST_GROUPS.indexOf(group)]!;

test('ce que racontent la fiche et la visite tient aux surfaces', () => {
  expect(share('BR', 'farms')).toBeGreaterThan(0.7);
  expect(share('ID', 'farms')).toBeGreaterThan(0.7);
  expect(share('CD', 'shifting')).toBeGreaterThan(0.8);
  expect(share('SE', 'logging')).toBeGreaterThan(0.95);
  expect(share('RU', 'fire')).toBeGreaterThan(0.7);
  // Plus que toute l'Union européenne, 4,2 millions de km².
  expect(lossOf(file.world).total).toBeGreaterThan(5e6);
});

/** La part de chaque groupe dans un cadre de la carte. */
function around(view: ForestView, degrees: number): Record<string, number> {
  const { lat, lon } = forestPlace(view)!;
  const seen: Record<string, number> = {};
  let all = 0;
  for (let y = -degrees; y <= degrees; y += 0.16)
    for (let x = -degrees; x <= degrees; x += 0.16) {
      const cause = causeAt(file, grid, bytes, lat + y, lon + x);
      if (!cause) continue;
      all++;
      seen[groupOf(cause)] = (seen[groupOf(cause)] ?? 0) + 1;
      seen[cause === 'mines' ? 'mines' : ''] =
        (seen[cause === 'mines' ? 'mines' : ''] ?? 0) + 1;
    }
  for (const key of Object.keys(seen)) seen[key]! /= all;
  return seen;
}

test('chaque endroit raconté montre la couleur qu’on en dit', () => {
  for (const [view, group] of [
    ['amazon', 'farms'],
    ['indonesia', 'farms'],
    ['congo', 'shifting'],
    ['sweden', 'logging'],
    ['siberia', 'fire'],
  ] as const)
    expect(around(view, 5)[group], view).toBeGreaterThan(0.45);
  // Les mines d'or du Pérou : bien plus qu'ailleurs.
  expect(around('gold', 0.6)['mines']).toBeGreaterThan(0.15);
});

test('pas d’arbres perdus au Sahara ni en mer', () => {
  expect(causeAt(file, grid, bytes, 23, 10)).toBeNull();
  expect(causeAt(file, grid, bytes, 0, -25)).toBeNull();
  expect(causeAt(file, grid, bytes, -80, 0)).toBeNull();
});

test('les pays sont ceux de la carte des lumières, relue par l’application', () => {
  const lights = JSON.parse(
    readFileSync('public/assets/night-lights/index.json', 'utf8')
  ) as { countries: string[]; lands: object; north: number; south: number };
  expect(file.countries).toEqual(lights.countries);
  expect(file.lands).toEqual({
    ...lights.lands,
    north: lights.north,
    south: lights.south,
  });
  for (const { country } of FOREST_PLACES)
    if (country) expect(file.losses, country).toHaveProperty(country);
});

test('chaque cause va dans le canal de son groupe', () => {
  // Champs plein, mine plein, feu au plus faible, tempête pleine, rien.
  const { main, other } = paintForest(Uint8Array.of(6, 12, 25, 42, 0), 6);
  expect([...main]).toEqual([0xe000, 0, 0x0400, 0, 0]);
  const full = other[2]!;
  expect(full).toBeGreaterThan(230);
  expect([...other]).toEqual([0, 0, full, 0, 0, 0, 0, full, 0, 0]);
});
