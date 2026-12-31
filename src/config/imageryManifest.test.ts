import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { REGIONAL_SHORTFALL_TOLERANCE } from '@/core/regionalImagery';
import { TILESET_PRODUCTS } from '@/registry/products';

/**
 * LES MOSAÏQUES CUITES PAR NOUS (lot 66) : trois documents décrivent la même cuisson, et aucun
 * ne doit pouvoir dériver des deux autres sans qu'un test rougisse.
 *
 *   - la RECETTE `scripts/imagery-tile-targets.json` (ce qu'on veut cuire) ;
 *   - le MANIFESTE `public/assets/imagery/<id>/manifest.json`, écrit par `pnpm imagery:bake`
 *     (ce qui a été cuit, avec le hachage du répertoire et le SHA-256 de la source) ;
 *   - la FICHE `src/registry/products/tilesets/` (ce que le moteur demande), dont l'adresse
 *     NOMME ce répertoire haché.
 *
 * Les tuiles elles-mêmes ne sont pas dans le dépôt (36,9 Mo pour Pluton, sur le service de
 * données) : ce test ne peut pas les relire, il tient donc ce que le dépôt connaît. Le téléversement
 * AVANT la livraison est une étape de procédure (`services/galaxy-data/README.md`), pas une garde.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const RECIPE = JSON.parse(
  readFileSync(resolve(ROOT, 'scripts/imagery-tile-targets.json'), 'utf8')
) as {
  targets: Record<
    string,
    {
      body: string;
      /** Une source PDS3 qui ne couvre qu'une emprise : tuiles aux seuls `levels`, là où tout est valide. */
      region?: true;
      levels?: number[];
      /** Perte mesurée d'une pyramide arrêtée sous la largeur de sa source. */
      coarserThanSource?: { lostVariancePercent: number; note: string };
      source: {
        url: string;
        bytes: number;
        sha256?: string;
        width: number;
        height: number;
        channels: number;
      };
      centerLongitude?: 180;
      tileSizePx: number;
      maxLevel: number;
    }
  >;
};

interface Manifest {
  id: string;
  body: string;
  source: {
    url: string;
    bytes: number;
    sha256: string;
    width: number;
    height: number;
    channels: number;
    centerLongitude: number;
    pixelsPerDegree?: number;
    inset?: { pixelsPerDegree: number };
    productId?: string;
  };
  region?: {
    bbox: [number, number, number, number];
    levels: number[];
    tilesPerLevel: Record<string, { written: number; skipped: number }>;
  };
  minLevel?: number;
  matrix: {
    columnsAtLevelZero: number;
    rowsAtLevelZero: number;
    tileSizePx: number;
  };
  maxLevel: number;
  format: string;
  path: string;
  hash: string;
  tileCount: number;
  totalBytes: number;
}

/**
 * Un jeu `pending` est cuit et décrit mais PAS livré : sa fiche, son manifeste et l'inventaire de
 * ses objets sont dans `scripts/pending-publication/<id>/`, hors de ce que l'application charge
 * (`import.meta.glob('./tilesets/*.json')`) et hors de `public/`. L'activer est un déplacement de
 * fichiers décrit par `PUBLICATION.md`, après le téléversement des tuiles.
 */
const PENDING_DIR = resolve(ROOT, 'scripts/pending-publication');
const pendingIds = (): string[] =>
  existsSync(PENDING_DIR)
    ? readdirSync(PENDING_DIR).filter((d) =>
        existsSync(resolve(PENDING_DIR, d, 'manifest.json'))
      )
    : [];

const readManifest = (id: string): Manifest => {
  const published = resolve(ROOT, `public/assets/imagery/${id}/manifest.json`);
  const path = existsSync(published)
    ? published
    : resolve(PENDING_DIR, id, 'manifest.json');
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
};

/** Les fiches dont l'adresse est celle du service de données de Galaxy. */
const OWN_TILESETS = TILESET_PRODUCTS.filter((t) =>
  t.service.template.startsWith(
    'https://galaxy-data.adrianguichard.dev/assets/imagery/'
  )
);

describe('mosaïques cuites : recette, manifeste, fiche', () => {
  it('chaque cible de la recette a son manifeste, fidèle à la recette', () => {
    expect(Object.keys(RECIPE.targets).length).toBeGreaterThan(0);
    for (const [id, target] of Object.entries(RECIPE.targets)) {
      const manifest = readManifest(id);
      expect(manifest.id, id).toBe(id);
      expect(manifest.body, id).toBe(target.body);
      expect(manifest.source.url, id).toBe(target.source.url);
      expect(manifest.source.bytes, id).toBe(target.source.bytes);
      if (target.region) {
        // La géométrie d'une région vient de l'étiquette PDS3 : la recette ne porte que l'identité.
        expect(manifest.source.sha256, id).toBe(target.source.sha256);
        expect(manifest.region?.levels, id).toEqual(target.levels);
        expect(manifest.maxLevel, id).toBe(Math.max(...target.levels!));
      } else {
        expect(manifest.source.width, id).toBe(target.source.width);
        expect(manifest.source.height, id).toBe(target.source.height);
        expect(manifest.source.channels, id).toBe(target.source.channels);
        expect(manifest.source.centerLongitude, id).toBe(
          target.centerLongitude ?? 0
        );
        expect(manifest.maxLevel, id).toBe(target.maxLevel);
      }
      expect(manifest.matrix.tileSizePx, id).toBe(target.tileSizePx);
      expect(manifest.source.sha256, id).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('aucun manifeste n’existe sans cible, et chaque manifeste a sa fiche', () => {
    const dir = resolve(ROOT, 'public/assets/imagery');
    const ids = readdirSync(dir).filter((d) =>
      existsSync(resolve(dir, d, 'manifest.json'))
    );
    expect([...ids, ...pendingIds()].sort()).toEqual(
      Object.keys(RECIPE.targets).sort()
    );
    expect(OWN_TILESETS.map((t) => t.id).sort()).toEqual(ids.sort());
    // Les cibles `pending` de la recette sont exactement les dossiers en attente.
    expect(
      Object.entries(RECIPE.targets)
        .filter(([, t]) => (t as { pending?: true }).pending)
        .map(([id]) => id)
        .sort()
    ).toEqual(pendingIds().sort());
  });

  it('compte exactement les tuiles de la pyramide 2 × 1, 256 px, niveaux 0 à maxLevel', () => {
    for (const id of Object.keys(RECIPE.targets)) {
      const m = readManifest(id);
      if (m.region) {
        // Une région n'écrit que les tuiles entièrement valides : le compte est celui du cuiseur.
        const written = Object.values(m.region.tilesPerLevel).reduce(
          (sum, level) => sum + level.written,
          0
        );
        expect(m.tileCount, id).toBe(written);
        expect(m.totalBytes, id).toBeGreaterThan(m.tileCount * 100);
        continue;
      }
      let expected = 0;
      for (let level = 0; level <= m.maxLevel; level++)
        expected += 2 ** (level + 1) * 2 ** level;
      expect(m.tileCount, id).toBe(expected);
      expect(m.totalBytes, id).toBeGreaterThan(m.tileCount * 100);
    }
  });

  it('chaque fiche régionale cuite annonce les niveaux que son manifeste ÉCRIT, aucun de moins (GAL-MISSION-EXPLORATION-002)', () => {
    // Un niveau annoncé et non écrit fait demander une tuile qui n'existe pas (Gale : un 404 au niveau 8, fiche à 8 et
    // manifeste de 9 à 13). Le moteur ne sert la région qu'à partir de `service.minLevel` (`RegionalSource.firstLevel`).
    const regional = OWN_TILESETS.filter((t) => t.regional);
    expect(regional.length).toBeGreaterThanOrEqual(10);
    for (const tileset of regional) {
      const m = readManifest(tileset.id);
      expect(m.region, tileset.id).toBeDefined();
      expect(tileset.service.minLevel, tileset.id).toBe(
        Math.min(...m.region!.levels!)
      );
      expect(tileset.service.maxLevel, tileset.id).toBe(
        Math.max(...m.region!.levels!)
      );
      // Les niveaux écrits sont CONTIGUS : aucun niveau intermédiaire absent à demander.
      const levels = m.region!.levels!;
      expect(levels, tileset.id).toEqual(levels.map((_, i) => levels[0]! + i));
    }
  });

  it('la pyramide ne sous-échantillonne pas la source de plus d’un facteur 2', () => {
    // Un niveau maximal trop BAS jetterait du détail publié ; un niveau trop HAUT n'en ajoute pas.
    // La borne est celle que la fiche annonce : sa finesse en pixels par degré.
    for (const id of Object.keys(RECIPE.targets)) {
      const m = readManifest(id);
      if (m.region) {
        // Finesse du niveau maximal, en pixels par degré, face à celle de la source.
        const levelPpd =
          (m.matrix.tileSizePx *
            m.matrix.columnsAtLevelZero *
            2 ** m.maxLevel) /
          360;
        // Une image plus fine posée sur la première (Conamara Chaos) fixe la finesse à servir.
        const finest =
          m.source.inset?.pixelsPerDegree ?? m.source.pixelsPerDegree!;
        // Une région peut déclarer UN niveau sous le niveau dérivé (quatre fois moins de tuiles)
        // tant qu'elle garde 95 % de la finesse publiée (`regionalServedLevel`, GAL-REGIONAL-
        // EXPLORATION-001) : NAC niveau 12 = 96,05 %, CTX niveau 13 = 98,3 %.
        expect(levelPpd, id).toBeGreaterThanOrEqual(
          finest * REGIONAL_SHORTFALL_TOLERANCE
        );
        expect(levelPpd, id).toBeLessThan(finest * 2);
        continue;
      }
      const pyramidWidth =
        m.matrix.tileSizePx * m.matrix.columnsAtLevelZero * 2 ** m.maxLevel;
      // Une source plus FLOUE que sa grille (Titan, vu à travers sa brume) peut s'arrêter un niveau plus tôt, si la
      // perte est MESURÉE et sous un millième de la variance.
      const coarser = RECIPE.targets[id]!.coarserThanSource;
      if (coarser) {
        expect(coarser.lostVariancePercent, id).toBeLessThan(0.1);
        expect(pyramidWidth, id).toBeGreaterThan(m.source.width / 2);
        continue;
      }
      expect(pyramidWidth, id).toBeGreaterThanOrEqual(m.source.width);
      expect(pyramidWidth, id).toBeLessThan(m.source.width * 2);
    }
  });

  it('l’adresse de la fiche nomme le répertoire haché du manifeste, et rien d’autre', () => {
    expect(OWN_TILESETS.length).toBeGreaterThan(0);
    const pending = pendingIds().map((id) => {
      const fiche = JSON.parse(
        readFileSync(resolve(PENDING_DIR, id, 'fiche.json'), 'utf8')
      ) as (typeof OWN_TILESETS)[number];
      // Une fiche en attente n'est PAS chargée par l'application : aucune requête, aucune page.
      expect(
        TILESET_PRODUCTS.some((t) => t.id === fiche.id),
        id
      ).toBe(false);
      return fiche;
    });
    for (const tileset of [...OWN_TILESETS, ...pending]) {
      const m = readManifest(tileset.id);
      const { service } = tileset;
      expect(service.template, tileset.id).toBe(
        `https://galaxy-data.adrianguichard.dev/assets/imagery/${m.id}/${m.hash}/` +
          '{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg'
      );
      // Le chemin que le cuiseur écrit est `<style>/<matrice>/…` : c'est ce que la fiche déclare.
      expect(`${service.style}/${service.tileMatrixSet}`, tileset.id).toBe(
        m.path
      );
      expect(service.format, tileset.id).toBe(m.format);
      expect(service.maxLevel, tileset.id).toBe(m.maxLevel);
      if (m.region) {
        // Une région est servie sur la grille de la base à partir du palier que celle-ci laisse.
        expect(service.minLevel, tileset.id).toBeLessThanOrEqual(m.minLevel!);
        const bbox = (tileset as { coverage?: { bbox: number[] } }).coverage
          ?.bbox;
        expect(bbox, tileset.id).toEqual(
          m.region.bbox.map((v) =>
            Number(v.toFixed('fill' in m.region! ? 9 : 6))
          )
        );
      } else expect(service.minLevel, tileset.id).toBe(0);
      expect(service.matrix, tileset.id).toEqual(m.matrix);
      expect(tileset.body, tileset.id).toBe(m.body);
      // Les tuiles sont DÉJÀ à l'orientation de l'application : un `centerLongitude` ici les
      // tournerait d'un demi-tour une seconde fois.
      expect(
        (service as { centerLongitude?: number }).centerLongitude,
        tileset.id
      ).toBeUndefined();
    }
  });

  it('le service de données sert ces tuiles en cache immuable', () => {
    // Le RÉPERTOIRE est haché, donc une adresse ne change jamais d'octets : sans cette règle le
    // navigateur réinterroge le serveur de la VM à chaque visite.
    const caddy = readFileSync(
      resolve(ROOT, 'services/galaxy-data/Caddyfile'),
      'utf8'
    );
    expect(caddy).toMatch(/@imagery path \/assets\/imagery\/\*/);
    expect(caddy).toMatch(
      /header @imagery Cache-Control "public, max-age=31536000, immutable"/
    );
  });
});
