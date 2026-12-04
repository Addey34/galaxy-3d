import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCraftModels,
  CRAFT_MODELS,
  CRAFT_SATELLITES,
  craftModelFor,
  DRACO_DECODER_DIR,
  isCraftSatelliteTarget,
} from '@/config/craftModels';
import { SPACECRAFT_ORDER } from '@/registry/spacecraft';
import filesFile from './files.json';
import modelsFile from './models.json';

/**
 * LES GARDES DU REGISTRE DES MODÈLES D'ENGINS (GAL-OBJECT-IMMERSION-001) : un modèle n'existe que s'il
 * a sa provenance entière, et le fichier servi est exactement celui que le registre décrit.
 */
const ROOT = resolve(import.meta.dirname, '../../..');
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;

const glbPath = (id: string): string =>
  resolve(ROOT, 'public/assets/models/craft', `${id}.glb`);

function nodeNames(bytes: Buffer): Set<string> {
  const json = JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8')
  ) as { nodes?: { name?: string }[] };
  return new Set((json.nodes ?? []).map((n) => n.name ?? ''));
}

describe('registre des modèles d’engins', () => {
  it('chaque fichier servi a l’empreinte, la taille et la source que le registre déclare', () => {
    expect(CRAFT_MODELS.length).toBeGreaterThanOrEqual(10);
    for (const model of CRAFT_MODELS) {
      const bytes = readFileSync(glbPath(model.file));
      expect(createHash('sha256').update(bytes).digest('hex'), model.id).toBe(
        model.sha256
      );
      expect(bytes.length, model.id).toBe(model.bytes);
      if (model.commit) {
        // Une source épinglée à un commit (40 hexadécimaux), jamais à une branche.
        expect(model.sourceUrl, model.id).toMatch(
          /^https:\/\/raw\.githubusercontent\.com\/nasa\/NASA-3D-Resources\/[0-9a-f]{40}\/3D%20Models\//
        );
        expect(model.sourceUrl, model.id).toContain(model.commit);
        expect(model.repository).toBe('nasa/NASA-3D-Resources');
      } else {
        // Un fichier de science.nasa.gov : pas de commit, donc la page, le crédit et la date de lecture
        // sont obligatoires, et l'empreinte (vérifiée plus haut) tient lieu d'épingle.
        expect(model.sourceUrl, model.id).toMatch(
          /^https:\/\/assets\.science\.nasa\.gov\/content\/dam\/science\//
        );
        expect(model.sourcePage, model.id).toMatch(
          /^https:\/\/science\.nasa\.gov\/resource\//
        );
        expect(model.repository).toBe('science.nasa.gov/3d-resources');
        expect(model.credit, model.id).toContain('NASA');
        expect(model.retrieved, model.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('les noms et les libellés de pièces ont les quatre langues', () => {
    for (const model of modelsFile.models) {
      for (const l of LOCALES)
        expect(
          (model.name as Record<string, string>)[l],
          `${model.id} ${l}`
        ).toBeTruthy();
      for (const part of model.parts)
        for (const l of LOCALES)
          expect(
            (part.label as Record<string, string>)[l],
            `${model.id}/${part.nodes[0]} ${l}`
          ).toBeTruthy();
    }
  });

  it('une dimension documentée a sa grandeur, ses quatre langues et une source lue à une date, jamais le volume du modèle', () => {
    let seen = 0;
    for (const model of modelsFile.models) {
      const dimensions = (
        model as {
          dimensions?: {
            id: string;
            valueM: number;
            label: Record<string, string>;
            source: { name: string; url: string; asOf: string };
          }[];
        }
      ).dimensions;
      if (!dimensions) continue;
      const ids = new Set<string>();
      for (const d of dimensions) {
        seen += 1;
        expect(ids.has(d.id), `${model.id} : ${d.id} en double`).toBe(false);
        ids.add(d.id);
        expect(d.valueM, `${model.id}/${d.id}`).toBeGreaterThan(0);
        for (const l of LOCALES)
          expect(d.label[l], `${model.id}/${d.id} ${l}`).toBeTruthy();
        expect(d.source.url, `${model.id}/${d.id}`).toMatch(/^https:\/\//);
        expect(d.source.asOf, `${model.id}/${d.id}`).toMatch(
          /^\d{4}-\d{2}-\d{2}$/
        );
        expect(d.source.name.trim().length).toBeGreaterThan(10);
      }
    }
    // Sans cette borne, la boucle passerait sur un registre sans dimension.
    expect(seen).toBeGreaterThanOrEqual(3);
  });

  it('une pièce déclarée existe dans le fichier (le nom du noeud est celui de la NASA)', () => {
    for (const model of modelsFile.models) {
      const names = nodeNames(readFileSync(glbPath(model.id)));
      for (const part of model.parts)
        for (const node of part.nodes)
          expect(names.has(node), `${model.id} : noeud « ${node} »`).toBe(true);
    }
  });

  it('chaque cible est une sonde du registre (ou l’ISS) et n’a qu’un modèle', () => {
    const seen = new Set<string>();
    for (const model of CRAFT_MODELS)
      for (const target of model.targets) {
        expect(
          isCraftSatelliteTarget(target) || SPACECRAFT_ORDER.includes(target),
          `cible inconnue : ${target}`
        ).toBe(true);
        expect(seen.has(target), `cible en double : ${target}`).toBe(false);
        seen.add(target);
      }
  });

  it('chaque satellite de la couche qui a un modèle a sa cible au registre, un numéro NORAD unique et ses deux phrases', () => {
    // La table `CRAFT_SATELLITES` est la seule à dire quels objets de la couche des satellites ont un modèle :
    // une ligne sans modèle servirait un bouton mort, un modèle de satellite sans ligne resterait inaccessible.
    const norad = new Set<number>();
    for (const craft of CRAFT_SATELLITES) {
      expect(norad.has(craft.noradId), `NORAD en double ${craft.noradId}`).toBe(
        false
      );
      norad.add(craft.noradId);
      expect(craftModelFor(craft.target), craft.target).not.toBeNull();
      expect(
        SPACECRAFT_ORDER.includes(craft.target),
        `${craft.target} est une sonde du registre : elle n'a pas de ligne ici`
      ).toBe(false);
    }
    // Toute cible qui n'est pas une sonde du registre est un satellite de la table.
    for (const model of CRAFT_MODELS)
      for (const target of model.targets)
        if (!SPACECRAFT_ORDER.includes(target))
          expect(isCraftSatelliteTarget(target), target).toBe(true);
    expect(CRAFT_SATELLITES.map((c) => c.target)).toEqual([
      'iss',
      'hubble',
      'terra',
      'aqua',
    ]);
  });

  it('un modèle sans fichier, un fichier sans modèle ou un doublon sont refusés', () => {
    const files = filesFile as Parameters<typeof buildCraftModels>[1];
    expect(() =>
      buildCraftModels(
        [...modelsFile.models, { ...modelsFile.models[0]!, id: 'fantome' }],
        files
      )
    ).toThrow(/pas de fichier/);
    expect(() => buildCraftModels(modelsFile.models.slice(1), files)).toThrow(
      /fichier sans modèle/
    );
    expect(() =>
      buildCraftModels([...modelsFile.models, modelsFile.models[0]!], files)
    ).toThrow(/doublon/);
  });

  it('le décodeur Draco servi est celui de three, et son dossier porte l’empreinte de son contenu', () => {
    const served = readFileSync(
      resolve(ROOT, `public${DRACO_DECODER_DIR}draco_decoder.js`)
    );
    const origin = readFileSync(
      resolve(
        ROOT,
        'node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js'
      )
    );
    expect(served.equals(origin)).toBe(true);
    const hash = createHash('sha256').update(served).digest('hex').slice(0, 10);
    expect(DRACO_DECODER_DIR).toBe(`/assets/draco/${hash}/`);
  });

  it('la licence Apache 2.0 de Draco est redistribuée avec le décodeur (article 4a), et les mentions le disent', () => {
    const license = readFileSync(
      resolve(ROOT, `public${DRACO_DECODER_DIR}LICENSE`),
      'utf8'
    );
    expect(license).toContain('Apache License');
    expect(license).toContain('Version 2.0, January 2004');
    expect(license).toContain(
      'TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION'
    );
    const notices = readFileSync(
      resolve(ROOT, 'THIRD_PARTY_NOTICES.md'),
      'utf8'
    );
    expect(notices).toContain('public/assets/draco/<hash>/LICENSE');
  });
});
