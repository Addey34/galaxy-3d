import { describe, expect, it } from 'vitest';
import { cellMeans, cropCells, hasWhiteCell, matchTone } from './toneMatch';

const image = (
  size: number,
  paint: (x: number, y: number) => [number, number, number]
) => {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1)
      out.set([...paint(x, y), 255], (y * size + x) * 4);
  return out;
};

describe('l’eau de la photo accordée à la base', () => {
  it('rend à une eau verte le bleu de la base, vagues comprises', () => {
    const photo = image(64, (x) => [40 + (x % 2) * 4, 70, 60]);
    matchTone(
      photo,
      64,
      cellMeans(
        image(64, () => [10, 30, 62]),
        64,
        4
      ),
      4
    );
    // La vague (4 niveaux d'un pixel à l'autre) reste, la moyenne devient celle de la base.
    expect([...photo.slice(0, 8)]).toEqual([8, 30, 62, 255, 12, 30, 62, 255]);
  });

  it('ne touche pas une photo qui a déjà les couleurs de la base', () => {
    const photo = image(32, (x, y) => [x * 4, y * 4, 90]);
    const before = photo.slice();
    matchTone(photo, 32, cellMeans(photo, 32, 8), 8);
    expect(photo).toEqual(before);
  });

  it('laisse la terre telle que la photo l’a prise', () => {
    // Une ville : contrastée. Un champ : uni, mais sans bleu sur la base.
    const town = image(64, (x, y) =>
      (x + y) % 2 ? [160, 160, 150] : [70, 70, 66]
    );
    const field = image(64, () => [74, 97, 77]);
    for (const [photo, base] of [
      [town, [20, 30, 60]],
      [field, [12, 34, 13]],
    ] as const) {
      const before = photo.slice();
      matchTone(
        photo,
        64,
        cellMeans(
          image(64, () => [...base]),
          64,
          4
        ),
        4
      );
      expect(photo).toEqual(before);
    }
  });

  it('reconnaît le blanc de l’IGN, pas un toit blanc', () => {
    const shore = image(64, (x) => (x < 40 ? [60, 80, 90] : [255, 255, 255]));
    const roof = image(64, (x, y) =>
      x < 12 && y < 12 ? [255, 255, 255] : [60, 80, 90]
    );
    expect(hasWhiteCell(shore, 64)).toBe(true);
    expect(hasWhiteCell(roof, 64)).toBe(false);
  });

  it('lit la base sous la tuile, pas à côté', () => {
    // Une base de 8 x 8 cases dont le quart sud-est est rouge.
    const grid = cellMeans(
      image(32, (x, y) => (x >= 16 && y >= 16 ? [200, 0, 0] : [0, 0, 0])),
      32,
      8
    );
    expect(new Set(cropCells(grid, 8, 4, 4, 4))).toEqual(new Set([200, 0]));
    expect(new Set(cropCells(grid, 8, 0, 4, 4))).toEqual(new Set([0]));
  });
});
