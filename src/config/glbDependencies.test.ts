import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  dropExternalTextures,
  glbDependencies,
  readGlb,
  writeGlb,
} from '../../scripts/glb-dependencies.mjs';
import { CRAFT_MODELS } from './craftModels';
import craftFiles from '@/registry/craft/files.json';

/**
 * LES DÉPENDANCES D'UN GLB (GAL-ENGINE-ADAPTIVE-001, AC3). Un modèle servi ne réclame rien hors de lui-même :
 * le Terra de la NASA référençait deux `.tga` que personne ne publie, d'où des 404 et une erreur de console en
 * production que ni la suite ni la CI ne voyaient.
 */
const MODELS = resolve(process.cwd(), 'public/assets/models');

/** Un GLB minimal : `images` et `textures` au gré du test, un bloc binaire de 4 octets. */
function glb(json: Record<string, unknown>): Buffer {
  return writeGlb({ asset: { version: '2.0' }, ...json }, Buffer.alloc(4, 7));
}

const WITH_EXTERNAL = {
  images: [{ uri: '..\\Fbm\\a.tga' }, { bufferView: 0, mimeType: 'image/png' }],
  textures: [
    { source: 0, sampler: 0 },
    { source: 1, sampler: 0 },
  ],
  samplers: [{}],
  materials: [
    {
      name: 'a',
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        baseColorFactor: [0.1, 0.2, 0.3, 1],
      },
    },
    { name: 'b', normalTexture: { index: 1, scale: 2 } },
  ],
};

describe('dépendances GLB : le constat', () => {
  it('un fichier sans image externe est autonome', () => {
    const deps = glbDependencies(
      glb({
        images: [{ bufferView: 0 }, { uri: 'data:image/png;base64,AAAA' }],
      })
    );
    expect(deps.selfContained).toBe(true);
    expect(deps.external).toEqual([]);
  });

  it('une image à uri de fichier, ou un tampon à uri, est une dépendance externe', () => {
    const deps = glbDependencies(
      glb({ ...WITH_EXTERNAL, buffers: [{ byteLength: 4, uri: 'a.bin' }] })
    );
    expect(deps.selfContained).toBe(false);
    expect(deps.external.map((d) => `${d.kind}:${d.uri}`)).toEqual([
      'image:..\\Fbm\\a.tga',
      'buffer:a.bin',
    ]);
    expect(deps.texturesAffected).toEqual([0]);
  });

  it('refuse ce qui n’est pas un GLB, une version autre que 2, une longueur fausse', () => {
    expect(() => readGlb(Buffer.from('pas un glb du tout, vraiment'))).toThrow(
      /signature/
    );
    const ok = glb({});
    const truncated = Buffer.from(ok.subarray(0, ok.length - 4));
    expect(() => readGlb(truncated)).toThrow(/longueur/);
    const v1 = Buffer.from(ok);
    v1.writeUInt32LE(1, 4);
    expect(() => readGlb(v1)).toThrow(/version/);
  });
});

describe('dépendances GLB : le retrait', () => {
  it('retire l’image externe, sa texture et les renvois des matériaux, et remappe le reste', () => {
    const out = dropExternalTextures(glb(WITH_EXTERNAL));
    expect(out.removed).toEqual({
      images: ['..\\Fbm\\a.tga'],
      textures: 1,
      references: 1,
    });
    const { json, bin } = readGlb(out.bytes);
    expect(glbDependencies(out.bytes).selfContained).toBe(true);
    expect(json.images).toEqual([{ bufferView: 0, mimeType: 'image/png' }]);
    expect(json.textures).toEqual([{ source: 0, sampler: 0 }]);
    // Le matériau « a » perd son motif et GARDE sa couleur ; « b » suit le nouvel indice.
    expect(json.materials[0].pbrMetallicRoughness).toEqual({
      baseColorFactor: [0.1, 0.2, 0.3, 1],
    });
    expect(json.materials[1].normalTexture).toEqual({ index: 0, scale: 2 });
    // Le bloc binaire est recopié tel quel.
    expect([...bin]).toEqual([7, 7, 7, 7]);
  });

  it('un fichier autonome revient avec les mêmes octets', () => {
    const own = glb({ images: [{ bufferView: 0 }], textures: [{ source: 0 }] });
    const out = dropExternalTextures(own);
    expect(out.removed).toBeNull();
    expect(out.bytes.equals(own)).toBe(true);
  });

  it('un tampon externe ne se répare pas : refus, on ne fabrique rien', () => {
    expect(() =>
      dropExternalTextures(glb({ buffers: [{ byteLength: 4, uri: 'a.bin' }] }))
    ).toThrow(/tampon externe/);
  });

  it('retirer toutes les textures ne laisse ni images, ni textures, ni échantillonneurs vides', () => {
    const out = dropExternalTextures(
      glb({
        images: [{ uri: 'x.tga' }],
        textures: [{ source: 0, sampler: 0 }],
        samplers: [{}],
        materials: [{ emissiveTexture: { index: 0 } }],
      })
    );
    const { json } = readGlb(out.bytes);
    expect(json.images).toBeUndefined();
    expect(json.textures).toBeUndefined();
    expect(json.samplers).toBeUndefined();
    expect(json.materials[0]).toEqual({});
  });
});

function glbFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...glbFiles(p));
    else if (name.endsWith('.glb')) out.push(p);
  }
  return out;
}

describe('dépendances GLB : ce que le site sert', () => {
  it('chaque modèle d’engin SERVI est autonome, et l’original non autonome n’est jamais servi', () => {
    for (const model of CRAFT_MODELS) {
      const served = readFileSync(join(MODELS, 'craft', `${model.file}.glb`));
      expect(glbDependencies(served).external, model.id).toEqual([]);
    }
    const original = readFileSync(join(MODELS, 'craft', 'terra.glb'));
    // Le témoin : la garde MORD sur le fichier d'origine de la NASA (deux .tga introuvables).
    const deps = glbDependencies(original);
    expect(deps.selfContained).toBe(false);
    expect(deps.external.map((d) => d.uri)).toEqual([
      '..\\Terra.fbm\\Side_Panels_TERRA.tga',
      '..\\Terra.fbm\\solarpanels.tga',
    ]);
    const terra = CRAFT_MODELS.find((m) => m.id === 'terra');
    expect(terra?.file).toBe('terra-standalone');
    expect(terra?.url).toContain('terra-standalone.glb');
    expect(terra?.derivedFrom?.sha256).toBe(craftFiles.files.terra.sha256);
  });

  it('tout original du registre non autonome a son dérivé, reproductible octet pour octet', () => {
    for (const [id, entry] of Object.entries(craftFiles.files)) {
      const original = readFileSync(join(MODELS, 'craft', `${id}.glb`));
      const deps = glbDependencies(original);
      const standalone = (
        entry as { standalone?: { file: string; sha256: string } }
      ).standalone;
      if (deps.selfContained) {
        expect(standalone, `${id} autonome : pas de dérivé`).toBeUndefined();
        continue;
      }
      expect(standalone, `${id} : dérivé manquant`).toBeDefined();
      const derived = readFileSync(
        join(MODELS, 'craft', `${standalone!.file}.glb`)
      );
      expect(derived.equals(dropExternalTextures(original).bytes), id).toBe(
        true
      );
      expect(glbDependencies(derived).selfContained, id).toBe(true);
      // La géométrie est celle de l'original : même bloc binaire, octet pour octet.
      expect(readGlb(derived).bin!.equals(readGlb(original).bin!), id).toBe(
        true
      );
    }
  });

  it('chaque modèle de forme publié dans le dépôt est autonome', () => {
    const shapes = glbFiles(MODELS).filter(
      (p) => !p.includes(`${join('models', 'craft')}`)
    );
    expect(shapes.length).toBeGreaterThan(50);
    for (const file of shapes)
      expect(glbDependencies(readFileSync(file)).external, file).toEqual([]);
  });
});
