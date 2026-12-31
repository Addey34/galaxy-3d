import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { collectInventory } from '@/inventory/collect';
import { renderInventory } from '@/inventory/render';
import { REGION_GAPS, RELIEF_GAPS, TEXTURE_CEILINGS } from './surfaceGaps';

const inventory = collectInventory(
  resolve(dirname(fileURLToPath(import.meta.url)), '../..')
);

it('chaque monde à la surface cartographiée a un relief, une forme, ou une raison écrite', () => {
  const without = inventory.rows
    .filter(
      (row) =>
        row.family === 'body' &&
        (row.kind === 'planet' || row.kind === 'moon') &&
        !row.illustrativeSurface &&
        row.textures.some((t) => t.layer === 'surface') &&
        row.shape === null &&
        row.heightfield === null
    )
    .map((row) => row.id);
  expect(RELIEF_GAPS.map((gap) => gap.body).sort()).toEqual(without.sort());
});

it('chaque texture plafonnée par sa source dit pourquoi on n’a pas mieux', () => {
  const capped = inventory.rows
    .filter((row) =>
      row.textures.some((t) => t.refusedAbove?.kind === 'above-source')
    )
    .map((row) => row.id);
  expect(Object.keys(TEXTURE_CEILINGS).sort()).toEqual(capped.sort());
});

it('un monde qu’Horizons ne sert pas a une orbite publiée et son écart', () => {
  const published = inventory.rows.filter((row) => row.position.published);
  expect(published.length).toBeGreaterThan(20);
  for (const row of published)
    expect(row.position.published!.meanKm, row.id).toBeGreaterThan(0);
  expect(
    inventory.rows
      .filter((row) => row.absent.includes('position'))
      .map((row) => row.id)
  ).toEqual([]);
});

it('l’inventaire imprime chaque raison', () => {
  const text = renderInventory(inventory);
  for (const gap of RELIEF_GAPS) expect(text).toContain(gap.detail);
  for (const gap of REGION_GAPS) expect(text).toContain(gap.place);
  for (const why of Object.values(TEXTURE_CEILINGS))
    expect(text).toContain(why);
});
