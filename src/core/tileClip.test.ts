import { describe, expect, it } from 'vitest';
import { clipTriangles, uncoveredBuckets } from './tileClip';
import type { TileBounds } from './tilePyramid';
import { buildTilePatch } from './tilePatch';

const own = { west: 0, east: 8, south: 0, north: 8 };

/** Les triangles restants d'un carreau plat, en coordonnées de texture. */
function clip(segments: number, covers: TileBounds[], skirtDepth = 0) {
  const patch = buildTilePatch({
    bounds: own,
    radius: 1,
    segments,
    ...(skirtDepth
      ? {
          skirtDepth,
          heights: { segments, values: new Float32Array((segments + 3) ** 2) },
        }
      : {}),
  });
  const out = new Uint32Array(patch.indices.length);
  const kept = clipTriangles(
    patch.indices,
    patch.uvs,
    uncoveredBuckets(own, covers),
    out
  );
  const triangles: number[][] = [];
  for (let i = 0; i < kept; i += 3)
    triangles.push(
      [out[i]!, out[i + 1]!, out[i + 2]!].flatMap((n) => [
        patch.uvs[n * 2]!,
        patch.uvs[n * 2 + 1]!,
      ])
    );
  return { kept, total: patch.indices.length, triangles };
}

/** Le point (u, v) est-il dans le triangle, bords compris ? */
function contains(t: number[], u: number, v: number): boolean {
  const [ax, ay, bx, by, cx, cy] = t as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-12) return false;
  const s = ((u - ax) * (cy - ay) - (v - ay) * (cx - ax)) / area;
  const r = ((bx - ax) * (v - ay) - (by - ay) * (u - ax)) / area;
  return s >= -1e-9 && r >= -1e-9 && s + r <= 1 + 1e-9;
}

describe('le carreau le plus fin gagne', () => {
  it('sans recouvrement, rien ne part', () => {
    expect(uncoveredBuckets(own, [])).toBeNull();
    expect(
      uncoveredBuckets(own, [{ west: 9, east: 10, south: 0, north: 8 }])
    ).toBeNull();
    const { kept, total } = clip(8, []);
    expect(kept).toBe(total);
  });

  it('un quart recouvert : un quart des triangles part, et le bon (nord-ouest)', () => {
    const { kept, total, triangles } = clip(32, [
      { west: 0, east: 4, south: 4, north: 8 },
    ]);
    expect(kept).toBe((total * 3) / 4);
    expect(triangles.some((t) => contains(t, 0.25, 0.75))).toBe(false);
    expect(triangles.some((t) => contains(t, 0.25, 0.25))).toBe(true);
  });

  it('entièrement recouvert par plusieurs carreaux, bords communs hors grille compris : plus rien', () => {
    expect(
      clip(8, [
        { west: 0, east: 2.7, south: 0, north: 8 },
        { west: 2.7, east: 8, south: 0, north: 8 },
      ]).kept
    ).toBe(0);
  });

  it('des carreaux BIEN PLUS PETITS qu’un triangle ne l’ôtent pas (le sol se trouait)', () => {
    // Un petit recouvrement au milieu de chaque cellule d'une grille fine : presque rien n'est couvert.
    const specks: TileBounds[] = [];
    for (let x = 0; x < 64; x += 1)
      for (let y = 0; y < 64; y += 1)
        specks.push({
          west: (x + 0.4) / 8,
          east: (x + 0.6) / 8,
          south: (y + 0.4) / 8,
          north: (y + 0.6) / 8,
        });
    const { kept, total } = clip(8, specks);
    expect(kept).toBe(total);
  });

  it('les jupes suivent leur bord : ôtées sous un recouvrement, gardées ailleurs', () => {
    const withSkirt = (covers: TileBounds[]) => clip(8, covers, 0.01);
    const whole = withSkirt([]);
    expect(withSkirt([{ west: 0, east: 8, south: 0, north: 8 }]).kept).toBe(0);
    const westHalf = withSkirt([{ west: 0, east: 4, south: 0, north: 8 }]);
    // La jupe de l'ouest part entière, celle de l'est reste, celles du nord et du sud pour moitié.
    expect(westHalf.kept).toBe(whole.kept / 2);
  });

  it('AUCUN TROU : tout point hors des recouvrements reste dans un triangle dessiné', () => {
    let seed = 7;
    const random = (): number =>
      (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 40; run += 1) {
      const covers = Array.from(
        { length: 1 + Math.floor(random() * 30) },
        () => {
          const size = 8 * 2 ** -Math.floor(random() * 6);
          const west = Math.floor((random() * 8) / size) * size;
          const south = Math.floor((random() * 8) / size) * size;
          return { west, east: west + size, south, north: south + size };
        }
      );
      const { triangles } = clip(8, covers);
      for (let p = 0; p < 300; p += 1) {
        const u = random();
        const v = random();
        const covered = covers.some(
          (c) =>
            u * 8 >= c.west &&
            u * 8 <= c.east &&
            v * 8 >= c.south &&
            v * 8 <= c.north
        );
        if (!covered)
          expect(
            triangles.some((t) => contains(t, u, v)),
            `trou en ${u};${v} (essai ${run})`
          ).toBe(true);
      }
    }
  });
});
