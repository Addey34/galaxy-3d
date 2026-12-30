import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { collectInventory } from '@/inventory/collect';
import { renderInventory } from '@/inventory/render';
import { REGION_GAPS, RELIEF_GAPS } from './surfaceGaps';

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

it('l’inventaire imprime chaque raison', () => {
  const text = renderInventory(inventory);
  for (const gap of RELIEF_GAPS) expect(text).toContain(gap.detail);
  for (const gap of REGION_GAPS) expect(text).toContain(gap.place);
});
