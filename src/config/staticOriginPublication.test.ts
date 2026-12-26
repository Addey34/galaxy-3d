import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import publication from '../../scripts/static-origin-publication.json';
import surfaceEditions from 'virtual:surface-edition-catalogue';
import { allBodies, flattenBodies, modelPath, texturePath } from './catalog';
import { CELESTIAL_CONFIG } from './bodies';
import craftFiles from '@/registry/craft/files.json';
import type { TextureResolutions } from '@/types';

/**
 * LA PUBLICATION ADDITIVE DÉCLARÉE (GAL-CATALOG-EXCELLENCE-001), confrontée au dépôt : chaque fichier neuf
 * attendu est dans l'arbre à l'octet près ET demandé par le catalogue ; un fichier gardé en ligne pour le
 * retour arrière n'est plus dans l'arbre (sinon il n'aurait pas besoin d'être gardé) ; aucun chemin n'est
 * dans les deux listes. Le préflight (`scripts/static-origin-publish.mjs`) vérifie le côté en ligne.
 */
const PUBLIC = resolve(process.cwd(), 'public');
const sha256 = (bytes: Buffer): string =>
  createHash('sha256').update(bytes).digest('hex');

/** Les fichiers de texture que le catalogue demande, en chemins publiés. */
function catalogueTextureFiles(): Set<string> {
  const files = new Set<string>();
  for (const { config } of allBodies(CELESTIAL_CONFIG))
    for (const [layer, base] of Object.entries(config.textures ?? {})) {
      const tiers =
        config.textureResolutions[layer as keyof TextureResolutions];
      for (const tier of tiers ?? [])
        files.add(`assets/textures/${base}_${tier}.jpg`);
    }
  for (const [body, cat] of Object.entries(surfaceEditions))
    for (const e of cat.editions)
      for (const tier of e.tiers)
        files.add(
          `assets/textures/${texturePath(body, cat.layer, e.edition)}_${tier}.jpg`
        );
  return files;
}

/**
 * Les niveaux de modèles de forme que le catalogue demande, en chemins publiés (GAL-OBJECT-COVERAGE-001) :
 * même source que `CelestialObject` (`catalog.modelPath`), jamais un chemin saisi.
 */
function catalogueModelFiles(): Set<string> {
  const files = new Set<string>();
  for (const [name, cfg] of flattenBodies(CELESTIAL_CONFIG))
    for (const tier of cfg.model?.resolutions ?? [])
      files.add(modelPath(name, tier, cfg.model?.edition).replace(/^\//, ''));
  return files;
}

/** Tout ce que le catalogue peut demander à l'origine des gros fichiers par `add` : textures et modèles de forme. */
const catalogueFiles = (): Set<string> =>
  new Set([...catalogueTextureFiles(), ...catalogueModelFiles()]);

describe('publication additive sur galaxy-static', () => {
  it('chaque fichier neuf est dans le dépôt, à la taille et au SHA-256 déclarés', () => {
    expect(publication.add.length).toBeGreaterThan(0);
    for (const f of publication.add) {
      const bytes = readFileSync(join(PUBLIC, f.path));
      expect(bytes.length, f.path).toBe(f.bytes);
      expect(sha256(bytes), f.path).toBe(f.sha256);
    }
  });

  it('chaque fichier neuf est demandé par le catalogue (texture, édition du registre ou modèle de forme)', () => {
    const wanted = catalogueFiles();
    for (const f of publication.add)
      expect(wanted.has(f.path), f.path).toBe(true);
  });

  it('les modèles de forme neufs sont déclarés, et un modèle de forme ne se range pas hors de assets/models/<corps>/', () => {
    const models = publication.add.filter((f) =>
      f.path.startsWith('assets/models/')
    );
    // Sans cette borne, la boucle passerait sur un manifeste sans modèle.
    expect(models.length).toBeGreaterThanOrEqual(4);
    const wanted = catalogueModelFiles();
    for (const f of models) {
      expect(wanted.has(f.path), f.path).toBe(true);
      expect(f.path, f.path).toMatch(
        /^assets\/models\/([a-z0-9-]+)\/\1_shape(__[a-z0-9_]+)?_(1k|2k|4k|8k)\.glb$/
      );
    }
  });

  it('les modèles d’engins ne sont jamais dans `add` : le registre des engins est leur seule source, et chacun existe à l’octet près', () => {
    for (const f of publication.add)
      expect(f.path.startsWith('assets/models/craft/'), f.path).toBe(false);
    for (const [id, f] of Object.entries(craftFiles.files)) {
      const bytes = readFileSync(
        join(PUBLIC, 'assets/models/craft', `${id}.glb`)
      );
      expect(bytes.length, id).toBe(f.bytes);
      expect(sha256(bytes), id).toBe(f.sha256);
      // Le fichier dérivé (GAL-ENGINE-ADAPTIVE-001) existe aussi à l'octet près, à côté de son original conservé.
      const standalone = (
        f as { standalone?: { file: string; bytes: number; sha256: string } }
      ).standalone;
      if (standalone) {
        const derived = readFileSync(
          join(PUBLIC, 'assets/models/craft', `${standalone.file}.glb`)
        );
        expect(derived.length, standalone.file).toBe(standalone.bytes);
        expect(sha256(derived), standalone.file).toBe(standalone.sha256);
        expect(standalone.sha256, standalone.file).not.toBe(f.sha256);
      }
      // La variante légère (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) s'ajoute de même à son original conservé.
      const lean = (
        f as { lean?: { file: string; bytes: number; sha256: string } }
      ).lean;
      if (lean) {
        // En attente de publication hors de `public/` (donc hors de la build), ou déplacée dans `public/` après.
        const published = join(
          PUBLIC,
          'assets/models/craft',
          `${lean.file}.glb`
        );
        const derived = readFileSync(
          existsSync(published)
            ? published
            : join(
                process.cwd(),
                'scripts/pending-publication/craft-lean-002',
                `${lean.file}.glb`
              )
        );
        expect(derived.length, lean.file).toBe(lean.bytes);
        expect(sha256(derived), lean.file).toBe(lean.sha256);
        expect(lean.sha256, lean.file).not.toBe(f.sha256);
      }
    }
  });

  it("un fichier gardé n'est plus dans l'arbre ni demandé par le catalogue", () => {
    const wanted = catalogueFiles();
    for (const f of publication.retain) {
      expect(existsSync(join(PUBLIC, f.path)), f.path).toBe(false);
      expect(wanted.has(f.path), f.path).toBe(false);
    }
  });

  it('aucun chemin dans les deux listes, un commit de retour arrière complet', () => {
    const added = new Set(publication.add.map((f) => f.path));
    for (const f of publication.retain) expect(added.has(f.path)).toBe(false);
    expect(publication.rollback.commit).toMatch(/^[0-9a-f]{40}$/);
  });
});
