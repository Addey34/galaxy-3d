import { describe, expect, it } from 'vitest';
import {
  ancestorAt,
  coarseGroup,
  COARSE_READY_SHARE,
  coverageIndex,
  fallbackAncestors,
  tilesOverlap,
} from './tileFallback';
import type { TileIndex } from './tilePyramid';

const t = (level: number, row: number, column: number): TileIndex => ({
  level,
  row,
  column,
});

const base = {
  painted: () => false,
  solid: [] as TileIndex[],
  firstDrawableLevel: 4,
  levels: 3,
  max: 24,
};

describe('les ancêtres de repli', () => {
  it('une feuille découverte demande son ancêtre trois niveaux plus haut, une seule fois pour ses voisines', () => {
    const leaves = [t(10, 80, 160), t(10, 81, 161), t(10, 87, 167)];
    expect(fallbackAncestors({ ...base, leaves })).toEqual([t(7, 10, 20)]);
  });

  it('jamais plus grossier que le premier niveau peint', () => {
    expect(fallbackAncestors({ ...base, leaves: [t(5, 3, 3)] })).toEqual([
      t(4, 1, 1),
    ]);
    expect(fallbackAncestors({ ...base, leaves: [t(4, 3, 3)] })).toEqual([]);
  });

  it("une feuille posée, ou couverte par un parent ou un enfant franc, n'en demande pas", () => {
    const leaf = t(10, 80, 160);
    expect(
      fallbackAncestors({ ...base, leaves: [leaf], painted: () => true })
    ).toEqual([]);
    expect(
      fallbackAncestors({ ...base, leaves: [leaf], solid: [t(9, 40, 80)] })
    ).toEqual([]);
    expect(
      fallbackAncestors({ ...base, leaves: [leaf], solid: [t(11, 160, 320)] })
    ).toEqual([]);
  });

  it("un ancêtre qui est déjà une feuille voulue n'est pas compté deux fois ; borné par max", () => {
    expect(
      fallbackAncestors({ ...base, leaves: [t(7, 10, 20), t(10, 80, 160)] })
    ).toEqual([t(4, 1, 2)]);
    const many = Array.from({ length: 50 }, (_, i) => t(10, i * 8, 0));
    expect(fallbackAncestors({ ...base, leaves: many, max: 5 })).toHaveLength(
      5
    );
  });

  it('garde l’ancêtre déjà en route quand le zoom fait monter le niveau des feuilles', () => {
    const asked = fallbackAncestors({ ...base, leaves: [t(10, 80, 160)] });
    expect(asked).toEqual([t(7, 10, 20)]);
    // Un cran plus près : sans `standing`, l'ancêtre changerait (niveau 8) avant d'être arrivé.
    const closer = [t(11, 160, 320)];
    expect(fallbackAncestors({ ...base, leaves: closer })).toEqual([
      t(8, 20, 40),
    ]);
    expect(
      fallbackAncestors({ ...base, leaves: closer, standing: asked })
    ).toEqual(asked);
  });

  it('au-delà du plafond, demande plus grossier plutôt que de laisser des feuilles sans repli', () => {
    const leaves = Array.from({ length: 32 }, (_, i) => t(10, i * 8, 0));
    const asked = fallbackAncestors({ ...base, leaves, max: 10 });
    expect(asked.length).toBeLessThanOrEqual(10);
    for (const leaf of leaves)
      expect(asked.some((a) => tilesOverlap(a, leaf))).toBe(true);
  });

  it('relais : une feuille trop en avance sur sa couverture demande un ancêtre plus proche, sinon rien', () => {
    const leaves = [t(10, 80, 160)];
    const under = (level: number) =>
      fallbackAncestors({
        ...base,
        leaves,
        solid: [ancestorAt(leaves[0]!, level)],
        relayGap: 4,
      });
    expect(under(6)).toEqual([]);
    expect(under(5)).toEqual([t(7, 10, 20)]);
    // Celui qui est déjà en route ne sert de relais que s'il fait mieux que ce qui se voit.
    expect(
      fallbackAncestors({
        ...base,
        leaves,
        solid: [ancestorAt(leaves[0]!, 5)],
        standing: [ancestorAt(leaves[0]!, 5)],
        relayGap: 4,
      })
    ).toEqual([t(7, 10, 20)]);
  });

  it('aucun repli quand il est coupé (levels 0)', () => {
    expect(
      fallbackAncestors({ ...base, leaves: [t(10, 1, 1)], levels: 0 })
    ).toEqual([]);
  });

  it('géométrie : ancêtre et recouvrement', () => {
    expect(ancestorAt(t(10, 81, 161), 7)).toEqual(t(7, 10, 20));
    expect(tilesOverlap(t(7, 10, 20), t(10, 87, 167))).toBe(true);
    expect(tilesOverlap(t(7, 10, 20), t(10, 88, 167))).toBe(false);
  });
});

describe("l'index de couverture (sans produit des listes)", () => {
  it('répond exactement comme la comparaison carreau à carreau, sur des tirages aléatoires', () => {
    let seed = 7;
    const rand = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let trial = 0; trial < 40; trial += 1) {
      const pick = (): TileIndex => {
        const level = 4 + rand(6);
        return t(level, rand(2 ** (level - 2)), rand(2 ** (level - 1)));
      };
      const solid = Array.from({ length: 60 }, pick);
      const probes = Array.from({ length: 120 }, pick);
      const index = coverageIndex(solid, 4);
      for (const m of probes) {
        const coarser = solid
          .filter((p) => p.level <= m.level && tilesOverlap(m, p))
          .map((p) => p.level);
        const expected = coarser.length ? Math.max(...coarser) : null;
        expect(index.coarserOrSelf(m)).toBe(expected);
        expect(index.hasFiner(m)).toBe(
          solid.some((p) => p.level > m.level && tilesOverlap(m, p))
        );
      }
    }
  });
});

describe('la couverture d’une autre source', () => {
  it('se demande AVANT l’ancêtre ordinaire, et seulement sous une feuille découverte', () => {
    const leaf = t(16, 800, 1600);
    const coverLevelAt = () => 13;
    expect(
      fallbackAncestors({ ...base, leaves: [leaf], coverLevelAt })
    ).toEqual([t(13, 100, 200)]);
    expect(
      fallbackAncestors({ ...base, leaves: [t(17, 1600, 3200)], coverLevelAt })
    ).toEqual([t(13, 100, 200), t(14, 200, 400)]);
    expect(
      fallbackAncestors({
        ...base,
        leaves: [leaf],
        coverLevelAt,
        solid: [t(13, 100, 200)],
      })
    ).toEqual([]);
    expect(
      fallbackAncestors({
        ...base,
        leaves: [leaf],
        coverLevelAt: () => null,
      })
    ).toEqual([t(13, 100, 200)]);
  });
});

describe('le sol grossier d’abord (`coarseGroup`)', () => {
  /** Dix feuilles de niveau 10, chacune sous un ancêtre de niveau 7 différent. */
  const leaves = Array.from({ length: 10 }, (_, i) => t(10, 80, 160 + i * 8));
  const parents = leaves.map((leaf) => ancestorAt(leaf, 7));
  const keys = (tiles: TileIndex[]): string[] =>
    tiles.map((i) => `${i.level}/${i.row}/${i.column}`).sort();
  const group = (
    held: TileIndex[],
    more: Partial<Parameters<typeof coarseGroup>[0]> = {}
  ): string[] =>
    keys(
      coarseGroup({
        leaves,
        shown: [],
        held,
        firstDrawableLevel: 4,
        ...more,
      })
    );

  it('montre les ancêtres ensemble, sans attendre une seule feuille', () => {
    expect(group(parents)).toEqual(keys(parents));
  });

  it('attend tant que trop de sol resterait nu, jamais un îlot seul', () => {
    const enough = Math.ceil(leaves.length * COARSE_READY_SHARE);
    expect(group(parents.slice(0, enough - 1))).toEqual([]);
    expect(group(parents.slice(0, enough))).toEqual(
      keys(parents.slice(0, enough))
    );
    expect(group([])).toEqual([]);
  });

  it('préfère l’ancêtre à la feuille retenue : une feuille montrée seule ferait un îlot net', () => {
    expect(group([...parents, leaves[0]!])).toEqual(keys(parents));
  });

  it('n’attend pas l’horizon (déjà au niveau le plus grossier), mais le montre avec le groupe', () => {
    const far = [t(4, 0, 0), t(4, 0, 1)];
    const wide = { leaves: [...leaves, ...far] };
    expect(group(parents, wide)).toEqual(keys(parents));
    expect(group([...parents, far[0]!], wide)).toEqual(
      keys([...parents, far[0]!])
    );
    // Seul, l'horizon attend la révélation groupée ordinaire.
    expect(group([far[0]!], { leaves: far })).toEqual([]);
  });

  it('le relais remplace une couverture trop grossière, et laisse les feuilles proches tranquilles', () => {
    const shown = leaves.map((leaf) => ancestorAt(leaf, 5));
    expect(group(parents, { shown, relayGap: 4 })).toEqual(keys(parents));
    expect(group(parents, { shown, relayGap: 5 })).toEqual([]);
    expect(group(parents, { shown })).toEqual([]);
    // Ce qui est retenu ne fait pas mieux que ce qui se voit : rien à montrer.
    expect(group(shown, { shown, relayGap: 4 })).toEqual([]);
  });
});
