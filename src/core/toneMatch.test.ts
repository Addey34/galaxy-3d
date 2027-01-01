import { describe, expect, it } from 'vitest';
import {
  cellMeans,
  cropCells,
  hasWhiteCell,
  matchTone,
  regionalTint,
  tintGrey,
} from './toneMatch';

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

describe('la photo grise teintée par la carte générale', () => {
  const whole = { offset: [0, 0] as const, repeat: 1 };
  const red = (cells: number) =>
    cellMeans(
      image(cells * 4, () => [180, 110, 90]),
      cells * 4,
      cells
    );
  const luma = (at: ArrayLike<number>) =>
    0.2126 * at[0]! + 0.7152 * at[1]! + 0.0722 * at[2]!;

  it('garde la clarté de chaque pixel et prend la teinte de la base', () => {
    const photo = image(16, (x) => [60 + x * 7, 60 + x * 7, 60 + x * 7]);
    tintGrey(photo, 16, red(4), whole);
    for (let x = 0; x < 16; x += 1) {
      const pixel = photo.slice(x * 4, x * 4 + 3);
      expect(Math.abs(luma(pixel) - (60 + x * 7))).toBeLessThan(1);
      expect(pixel[0]! / pixel[2]!).toBeCloseTo(2, 1);
    }
  });

  it('ne touche pas un pixel qui a déjà sa couleur', () => {
    const photo = image(16, () => [150, 100, 80]);
    tintGrey(photo, 16, red(4), whole);
    expect([...photo.slice(0, 3)]).toEqual([150, 100, 80]);
  });

  it('un pixel presque blanc perd de la teinte, jamais de la clarté', () => {
    const photo = image(16, () => [240, 240, 240]);
    tintGrey(photo, 16, red(4), whole);
    expect(photo[0]).toBe(255);
    expect(Math.abs(luma(photo) - 240)).toBeLessThan(1);
  });

  it('lit la base à la place de la tuile dans son ancêtre', () => {
    // Base : bleue dans sa première moitié, rouge dans la seconde.
    const base = cellMeans(
      image(64, (x) => (x < 32 ? [90, 110, 180] : [180, 110, 90])),
      64,
      16
    );
    const photo = image(16, () => [100, 100, 100]);
    tintGrey(photo, 16, base, { offset: [0.75, 0], repeat: 0.25 });
    expect(photo[0]!).toBeGreaterThan(photo[2]! + 50);
  });

  it('une ombre saturée ne colore pas ses environs', () => {
    const size = 128;
    const base = cellMeans(
      image(size, (x, y) =>
        x >= 56 && x < 72 && y >= 56 && y < 72 ? [60, 10, 5] : [180, 130, 110]
      ),
      size,
      32
    );
    const at = (16 * 32 + 16) * 3;
    expect(base[at]! / base[at + 2]!).toBeCloseTo(12, 0);
    const nobody = [null, null, null, null];
    const tint = regionalTint([...nobody, base, ...nobody]);
    expect(tint[at]! / tint[at + 2]!).toBeLessThan(1.75);
  });

  it('passe d’un carreau de la base à son voisin sans frontière', () => {
    const plain = (colour: readonly [number, number, number]) =>
      Float32Array.from({ length: 32 * 32 * 3 }, (_, i) => colour[i % 3]!);
    const [west, east] = [plain([180, 130, 110]), plain([110, 100, 130])];
    const tintOf = (tiles: (Float32Array | null)[]) =>
      regionalTint([null, null, null, ...tiles, null, null, null]);
    const left = tintOf([null, west, east]);
    const right = tintOf([west, east, null]);
    const row = 10 * 32 * 3;
    // La dernière case de l'un et la première de l'autre : un dix-septième de l'écart, pas l'écart entier.
    expect(left[row + 31 * 3]! - right[row]!).toBeCloseTo(70 / 17, 3);
    // Au bord ouest, le voisin manque : la couleur ne s'assombrit pas.
    expect(left[row]!).toBeCloseTo(180, 3);
  });
});
