import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import craftFiles from '@/registry/craft/files.json';
import {
  LEAN_IDS,
  TRANSFORMATION,
  leanProblems,
} from '../../scripts/craft-lean.mjs';
import { readGlb } from '../../scripts/glb-dependencies.mjs';
import { CRAFT_MODELS } from './craftModels';

/**
 * LES VARIANTES LÉGÈRES DES MODÈLES D'ENGINS, CONFRONTÉES AU DÉPÔT (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : le registre scelle
 * l'original ET la variante ; la variante dérive de l'original gardé en place ; elle exige `EXT_texture_webp` quand l'original,
 * lui, reste lisible sans WebP (il garde ses PNG de repli) ; et rien de ce qui se voit ne change : géométrie, noeuds, matériaux
 * identiques, chaque texture décodée aux mêmes pixels et aux mêmes dimensions.
 */
const DIR = resolve(process.cwd(), 'public/assets/models/craft');
/** Une variante attend sa publication hors de `public/` ; une fois publiée et déplacée, elle y est (`leanLocation`). */
const PENDING = resolve(
  process.cwd(),
  'scripts/pending-publication/craft-lean-002'
);
const leanPath = (file: string): string =>
  existsSync(join(DIR, `${file}.glb`))
    ? join(DIR, `${file}.glb`)
    : join(PENDING, `${file}.glb`);
const sha256 = (bytes: Buffer): string =>
  createHash('sha256').update(bytes).digest('hex');
type Entry = (typeof craftFiles.files)[keyof typeof craftFiles.files] & {
  lean?: {
    published: boolean;
    file: string;
    bytes: number;
    sha256: string;
    requires: string;
    transformation: string;
    derivedFrom: { sha256: string; bytes: number };
  };
};
const entries = Object.entries(craftFiles.files) as [string, Entry][];
const leans = entries.filter(([, e]) => e.lean);

describe('variantes légères des modèles d’engins', () => {
  it('le registre en déclare exactement la liste du générateur, vingt-deux', () => {
    expect(leans.map(([id]) => id).sort()).toEqual([...LEAN_IDS].sort());
    expect(leans).toHaveLength(22);
  });

  it('chaque variante est dans l’arbre, à l’octet près, distincte de son original, qui reste en place et inchangé', () => {
    for (const [id, entry] of leans) {
      const lean = entry.lean!;
      const bytes = readFileSync(leanPath(lean.file));
      expect(bytes.length, id).toBe(lean.bytes);
      expect(sha256(bytes), id).toBe(lean.sha256);
      expect(lean.sha256, id).not.toBe(entry.sha256);
      const original = readFileSync(join(DIR, `${id}.glb`));
      expect(sha256(original), id).toBe(entry.sha256);
      expect(lean.derivedFrom, id).toEqual({
        sha256: entry.sha256,
        bytes: entry.bytes,
      });
      expect(lean.transformation, id).toBe(TRANSFORMATION);
      // Un gain réel, sinon la variante n'a pas lieu d'être (le moins bon : -39 %).
      expect(lean.bytes, id).toBeLessThan(entry.bytes * 0.7);
    }
  });

  it('la variante exige EXT_texture_webp, l’original ne l’exige pas et garde son repli lisible partout', () => {
    for (const [id, entry] of leans) {
      const lean = readGlb(readFileSync(leanPath(entry.lean!.file)));
      const original = readGlb(readFileSync(join(DIR, `${id}.glb`)));
      expect(lean.json['extensionsRequired'], id).toContain('EXT_texture_webp');
      expect(entry.lean!.requires, id).toBe('EXT_texture_webp');
      expect(original.json['extensionsRequired'] ?? [], id).not.toContain(
        'EXT_texture_webp'
      );
      // Chaque texture de l'original a une source lisible sans WebP : PNG de repli, ou image qui n'est pas du WebP.
      for (const [i, tex] of (original.json.textures ?? []).entries()) {
        const source = tex.source;
        expect(source, `${id} texture ${i}`).toBeDefined();
        expect(original.json.images![source!]!.mimeType, `${id} ${i}`).not.toBe(
          'image/webp'
        );
      }
    }
  });

  it('le chargeur sonde le WebP selon l’ORIGINAL (`webp`), pas selon la variante, quelle que soit la publication', () => {
    for (const model of CRAFT_MODELS) {
      const entry = (craftFiles.files as Record<string, Entry>)[model.id]!;
      const declares = (
        (entry as { extensions?: string[] }).extensions ?? []
      ).includes('EXT_texture_webp');
      expect(model.webp, model.id).toBe(declares);
    }
    // Les fichiers à textures WebP de la NASA portent leur repli PNG : deux témoins.
    for (const id of ['cassini-huygens-a', 'ulysses'])
      expect(CRAFT_MODELS.find((m) => m.id === id)!.webp, id).toBe(true);
    // Un modèle à variante sans WebP d'origine (ExoMars, New Horizons : PNG seuls) ne se sonde que s'il a une variante PUBLIÉE.
    for (const id of ['exomars-tgo', 'new-horizons'])
      expect(CRAFT_MODELS.find((m) => m.id === id)!.webp, id).toBe(false);
  });

  it('un modèle sans texture n’a pas de variante, et le registre des engins la porte jusqu’au modèle servi', () => {
    for (const [id, entry] of entries)
      if (!entry.lean) expect(LEAN_IDS, id).not.toContain(id);
    for (const model of CRAFT_MODELS) {
      const entry = (craftFiles.files as Record<string, Entry>)[model.id]!;
      // Le navigateur ne voit la variante que scellée publiée : jamais une 404 par chargement avant la publication.
      expect(!!model.lean, model.id).toBe(!!entry.lean?.published);
      if (model.lean) {
        expect(model.lean.url).not.toBe(model.url);
        expect(model.lean.sha256).toBe(entry.lean!.sha256);
        expect(model.lean.derivedFrom.sha256).toBe(model.sha256);
      }
    }
  });

  it('rien de ce qui se voit ne change : géométrie, noeuds, matériaux identiques, textures aux mêmes pixels', async () => {
    for (const [id, entry] of leans) {
      const original = readFileSync(join(DIR, `${id}.glb`));
      const lean = readFileSync(leanPath(entry.lean!.file));
      expect(await leanProblems(original, lean), id).toEqual([]);
    }
  }, 120_000);

  it('le garde-fou attrape une texture altérée (falsification)', async () => {
    const [id, entry] = leans.find(([i]) => i === 'parker-solar-probe')!;
    const original = readFileSync(join(DIR, `${id}.glb`));
    const lean = Buffer.from(readFileSync(leanPath(entry.lean!.file)));
    // Altère un octet au milieu des octets d'image : le décodage, ou la comparaison, doit refuser.
    lean[lean.length - 200] = (lean[lean.length - 200]! + 1) & 0xff;
    const problems = await leanProblems(original, lean).catch(() => [
      'illisible',
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('le paquet de publication en attente est égal au registre, et ses fichiers sont ceux qu’il annonce', () => {
    const bundlePath = join(PENDING, 'bundle.json');
    // Après publication, le dossier d'attente disparaît avec ses fichiers : le test n'a plus d'objet.
    if (!existsSync(bundlePath)) {
      for (const [, entry] of leans) {
        expect(existsSync(join(DIR, `${entry.lean!.file}.glb`))).toBe(true);
        expect(entry.lean!.published).toBe(true);
      }
      return;
    }
    const bundle = JSON.parse(readFileSync(bundlePath, 'utf8')) as {
      files: {
        id: string;
        file: string;
        destination: string;
        bytes: number;
        sha256: string;
        derivedFrom: { sha256: string; bytes: number };
      }[];
    };
    // Le paquet ne porte que ce qui reste à publier : les variantes déjà en ligne n'y sont plus.
    expect(bundle.files.map((f) => f.id).sort()).toEqual(
      leans
        .filter(([, entry]) => !entry.lean!.published)
        .map(([id]) => id)
        .sort()
    );
    for (const f of bundle.files) {
      const entry = leans.find(([id]) => id === f.id)![1].lean!;
      expect(f.file).toBe(`${entry.file}.glb`);
      expect(f.destination).toBe(
        `public/assets/models/craft/${entry.file}.glb`
      );
      expect(f.sha256).toBe(entry.sha256);
      expect(f.bytes).toBe(entry.bytes);
      expect(f.derivedFrom).toEqual(entry.derivedFrom);
      const bytes = readFileSync(join(PENDING, f.file));
      expect(bytes.length).toBe(f.bytes);
      expect(sha256(bytes)).toBe(f.sha256);
      // Hors de la build tant que rien n'est publié : une copie dans `public/` serait refusée par `check-asset-origin`.
      expect(existsSync(join(DIR, f.file)), f.file).toBe(false);
      expect(entry.published, f.file).toBe(false);
    }
  });
});
