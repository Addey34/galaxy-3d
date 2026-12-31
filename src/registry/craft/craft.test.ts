import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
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

interface GlbJson {
  nodes?: {
    name?: string;
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }[];
  scenes: { nodes: number[] }[];
  scene?: number;
  meshes: {
    primitives: { attributes: { POSITION: number }; indices?: number }[];
  }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
}

function glbJson(id: string): GlbJson {
  const bytes = readFileSync(glbPath(id));
  return JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8')
  ) as GlbJson;
}

/** Boîtes MONDE et triangles de chaque noeud à maillage, lus dans le JSON du fichier (les accesseurs Draco portent min/max). */
function meshNodes(id: string): {
  name: string;
  box: THREE.Box3;
  triangles: number;
}[] {
  const json = glbJson(id);
  const out: { name: string; box: THREE.Box3; triangles: number }[] = [];
  const walk = (index: number, parent: THREE.Matrix4): void => {
    const node = json.nodes![index]!;
    const local = new THREE.Matrix4();
    if (node.matrix) local.fromArray(node.matrix);
    else
      local.compose(
        new THREE.Vector3(
          ...((node.translation ?? [0, 0, 0]) as [number, number, number])
        ),
        new THREE.Quaternion(
          ...((node.rotation ?? [0, 0, 0, 1]) as [
            number,
            number,
            number,
            number,
          ])
        ),
        new THREE.Vector3(
          ...((node.scale ?? [1, 1, 1]) as [number, number, number])
        )
      );
    const world = parent.clone().multiply(local);
    if (node.mesh !== undefined) {
      const box = new THREE.Box3();
      let triangles = 0;
      for (const primitive of json.meshes[node.mesh]!.primitives) {
        const position = json.accessors[primitive.attributes.POSITION]!;
        box.union(
          new THREE.Box3(
            new THREE.Vector3(...(position.min as [number, number, number])),
            new THREE.Vector3(...(position.max as [number, number, number]))
          ).applyMatrix4(world)
        );
        if (primitive.indices !== undefined)
          triangles += json.accessors[primitive.indices]!.count / 3;
      }
      out.push({ name: node.name ?? '', box, triangles });
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0]!.nodes)
    walk(root, new THREE.Matrix4());
  return out;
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

  it('une pièce écartée de la présentation existe, est DÉTACHÉE du reste de l’engin (mesure sur les boîtes du fichier) et son compte de triangles est celui du fichier', () => {
    let seen = 0;
    for (const model of CRAFT_MODELS) {
      if (!model.presentation) continue;
      seen += 1;
      const nodes = meshNodes(model.id);
      const omit = new Set(model.presentation.omitNodes);
      const dropped = nodes.filter((n) => omit.has(n.name));
      expect(dropped.length, `${model.id} : noeuds écartés trouvés`).toBe(
        omit.size
      );
      expect(
        dropped.reduce((sum, n) => sum + n.triangles, 0),
        `${model.id} : triangles écartés`
      ).toBe(model.presentation.omittedTriangles);
      const kept = nodes.filter((n) => !omit.has(n.name));
      expect(kept.length, `${model.id} : il reste un engin`).toBeGreaterThan(0);
      const boxOf = (list: typeof nodes): THREE.Box3 =>
        list.reduce((b, n) => b.union(n.box), new THREE.Box3());
      const strayBox = boxOf(dropped);
      const keptBox = boxOf(kept);
      const extent = Math.max(
        ...keptBox.getSize(new THREE.Vector3()).toArray()
      );
      // Écart entre les deux boîtes : zéro si elles se touchent ou se recouvrent.
      const gap = Math.sqrt(
        (['x', 'y', 'z'] as const).reduce((sum, axis) => {
          const d = Math.max(
            keptBox.min[axis] - strayBox.max[axis],
            strayBox.min[axis] - keptBox.max[axis],
            0
          );
          return sum + d * d;
        }, 0)
      );
      // « Détachée » veut dire : loin de tout le reste (le quart de la plus grande dimension de l'engin), et petite.
      expect(gap / extent, `${model.id} : écart relatif`).toBeGreaterThan(0.25);
      expect(
        Math.max(...strayBox.getSize(new THREE.Vector3()).toArray()) / extent,
        `${model.id} : taille relative de la grappe`
      ).toBeLessThan(0.25);
      // Et le fichier servi n'a pas été retouché : l'empreinte du registre est celle du fichier de la NASA.
      expect(model.derivedFrom, model.id).toBeUndefined();
    }
    expect(seen).toBeGreaterThanOrEqual(1);
  });

  it('la face tournée vers le Soleil est bien celle du bouclier : dans le fichier, la pièce exposée est devant la pièce abritée', () => {
    /** Boîtes des primitives d'un fichier à un seul maillage (Webb), rangées par nom de matériau. */
    const byMaterial = (id: string, name: string): THREE.Box3 => {
      const json = glbJson(id) as unknown as {
        meshes: {
          primitives: { material: number; attributes: { POSITION: number } }[];
        }[];
        materials: { name: string }[];
        accessors: { min: number[]; max: number[] }[];
      };
      const p = json.meshes[0]!.primitives.find(
        (q) => json.materials[q.material]!.name === name
      )!;
      const a = json.accessors[p.attributes.POSITION]!;
      return new THREE.Box3(
        new THREE.Vector3().fromArray(a.min),
        new THREE.Vector3().fromArray(a.max)
      );
    };
    const byNode = (id: string, name: string): THREE.Box3 =>
      meshNodes(id).find((n) => n.name === name)!.box;
    // [pièce au soleil, pièce à l'ombre]
    const pieces: Record<string, [THREE.Box3, THREE.Box3]> = {
      'jwst-b': [
        byMaterial('jwst-b', 'JWST-SolarPanel-22'),
        byMaterial('jwst-b', 'JWST-mirror-sm'),
      ],
      messenger: [
        byNode('messenger', 'AO_heatshield'),
        byNode('messenger', 'Foil_gold'),
      ],
      'parker-solar-probe': [
        byNode('parker-solar-probe', 'heatShield_Mounting'),
        byNode('parker-solar-probe', 'boom'),
      ],
      // Les ouvertures des télescopes devant, les antennes tournées vers la Terre derrière.
      sdo: [byMaterial('sdo', 'SDO-instr-img5'), byMaterial('sdo', 'SDO-dish')],
      // Les instruments du pont au Soleil devant, la jupe de l'anneau de lancement derrière.
      ace: [
        byMaterial('ace', 'ACE-mainbodyTopINST2'),
        byMaterial('ace', 'ACE-mainbottomskirt'),
      ],
      // Le bouclier devant, les antennes qui regardent le ciel froid derrière.
      wmap: [
        byMaterial('wmap', 'MAP-BigBaseBottom'),
        byMaterial('wmap', 'dish'),
      ],
    };
    const facing = CRAFT_MODELS.filter((m) => m.sunFacing);
    expect(facing.map((m) => m.id).sort()).toEqual(Object.keys(pieces).sort());
    for (const model of facing) {
      const { axis, source } = model.sunFacing!;
      const direction = new THREE.Vector3(...axis);
      expect(direction.length(), model.id).toBeCloseTo(1, 9);
      expect(source.url, model.id).toMatch(/^https:\/\//);
      expect(source.asOf, model.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const [lit, sheltered] = pieces[model.id]!.map((b) =>
        b.getCenter(new THREE.Vector3()).dot(direction)
      ) as [number, number];
      expect(lit, model.id).toBeGreaterThan(sheltered);
    }
  });

  it('les noeuds écartés ne partagent ni maillage, ni matériau, ni texture avec ce qui est gardé (leur libération ne touche à rien d’en service)', () => {
    type Raw = {
      nodes: { name?: string; children?: number[]; mesh?: number }[];
      meshes: { primitives: { material?: number }[] }[];
      materials?: Record<string, { index?: number } | unknown>[];
    };
    for (const model of CRAFT_MODELS) {
      if (!model.presentation) continue;
      const json = glbJson(model.id) as unknown as Raw;
      const omit = new Set(model.presentation.omitNodes);
      const below = (i: number, acc: number[] = []): number[] => {
        acc.push(i);
        for (const c of json.nodes[i]!.children ?? []) below(c, acc);
        return acc;
      };
      const dropped = new Set(
        json.nodes.flatMap((n, i) => (omit.has(n.name ?? '') ? below(i) : []))
      );
      const used = (
        indices: number[]
      ): { meshes: Set<number>; materials: Set<number> } => {
        const meshes = new Set<number>();
        const materials = new Set<number>();
        for (const i of indices) {
          const mesh = json.nodes[i]!.mesh;
          if (mesh === undefined) continue;
          meshes.add(mesh);
          for (const p of json.meshes[mesh]!.primitives)
            if (p.material !== undefined) materials.add(p.material);
        }
        return { meshes, materials };
      };
      const all = json.nodes.map((_, i) => i);
      const droppedUse = used([...dropped]);
      const keptUse = used(all.filter((i) => !dropped.has(i)));
      expect(
        [...droppedUse.meshes].filter((m) => keptUse.meshes.has(m)),
        `${model.id} : maillages communs`
      ).toEqual([]);
      expect(
        [...droppedUse.materials].filter((m) => keptUse.materials.has(m)),
        `${model.id} : matériaux communs`
      ).toEqual([]);
      // Aucune texture ne peut être partagée si ni les uns ni les autres n'en portent : le fichier de l'ISS n'en a pas.
      expect(
        (json as unknown as { textures?: unknown[] }).textures ?? [],
        `${model.id} : textures (à confronter ligne à ligne si un jour le fichier en a)`
      ).toEqual([]);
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
