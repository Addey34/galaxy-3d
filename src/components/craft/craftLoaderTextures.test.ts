import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { craftModelById } from '@/config/craftModels';
import {
  stubImageElements,
  texturedGlb,
  type ImageWorld,
  type Mark,
} from './craftTextureFixtures';

/**
 * UNE TEXTURE ILLISIBLE NE FAIT PAS UN MODÈLE ACCEPTÉ (GAL-SPACECRAFT-ASSET-EXCELLENCE-002, consolidation, AC1 et AC3).
 *
 * Le VRAI `GLTFLoader` de three, son VRAI `TextureLoader`, de vrais glTF texturés : seul l'élément `<img>` est remplacé. three
 * avale les erreurs d'image (`loadTextureImage` rend `null`) : sans le garde de `craftLoader`, la variante dont une texture est
 * illisible serait ACCEPTÉE, sans carte, et le repli ne se déclencherait jamais. Les variantes sont ici publiées (registre copié,
 * drapeau levé) ; le monde non publié est celui de `craftLoaderCompat.test.ts`.
 */
const support = vi.hoisted(() => ({ supported: true }));
vi.mock('@/core/webpSupport', () => ({
  webpSupport: async () => ({ supported: support.supported, features: {} }),
}));
vi.mock('@/registry/craft/files.json', async (importOriginal) => {
  const original = (await importOriginal()) as {
    default: { files: Record<string, { lean?: { published: boolean } }> };
  };
  const copy = structuredClone(original.default);
  for (const entry of Object.values(copy.files))
    if (entry.lean) entry.lean.published = true;
  return { default: copy };
});

const {
  AbortedCraftLoad,
  disposeCraftObject,
  loadCraftModel,
  resetCraftVariants,
} = await import('./craftLoader');
const { MissingTexturesError } = await import('./textureGuard');

const rosetta = craftModelById('rosetta')!;
let world: ImageWorld;
let requested: string[] = [];
let files: Record<string, ArrayBuffer> = {};

const original = (webp: [Mark, Mark], png: [Mark, Mark] = ['GPNG', 'GPNG']) =>
  texturedGlb({ kind: 'original', webp, png });
const lean = (webp: [Mark, Mark]) => texturedGlb({ kind: 'lean', webp });

beforeEach(() => {
  requested = [];
  support.supported = true;
  resetCraftVariants();
  world = stubImageElements();
  vi.stubGlobal(
    'Request',
    class {
      constructor(public url: string) {}
    }
  );
  vi.stubGlobal(
    'ProgressEvent',
    class {
      constructor(
        public type: string,
        public init: object = {}
      ) {}
    }
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      requested.push(input);
      const body = files[input];
      return body
        ? new Response(body.slice(0))
        : new Response('absent', { status: 404 });
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const settle = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 20));
};
const closed = (): boolean[] => world.images.map((i) => i.closed);

describe('texture illisible : le garde de craftLoader', () => {
  it('variante valide : acceptée entière, aucun repli, deux textures décodées en WebP', async () => {
    files = { [rosetta.lean!.url]: lean(['GWEB', 'GWEB']) };
    const scene = await loadCraftModel(rosetta.url).promise;
    expect(requested).toEqual([rosetta.lean!.url]);
    expect(world.decoded).toEqual(['GWEB', 'GWEB']);
    expect(closed().every((c) => !c)).toBe(true);
    disposeCraftObject(scene);
  });

  it('SANS le garde, l’original illisible serait accepté sans sa texture (reproduction du défaut de three)', async () => {
    // Ce que three fait SEUL : `GLTFLoader` nu, sans notre garde. Une image illisible ne fait pas échouer l'analyse.
    const { GLTFLoader } =
      await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(lean(['GWEB', 'BAD!']).slice(0), '');
    const material = (
      gltf.scene.children[0] as unknown as {
        material: { map: unknown; emissiveMap: unknown };
      }
    ).material;
    expect(material.map).not.toBeNull();
    expect(material.emissiveMap).toBeNull();
  });

  it('une texture de la variante est illisible : UN seul repli sur l’original, rendu complet, ressources de la variante libérées', async () => {
    files = {
      [rosetta.lean!.url]: lean(['GWEB', 'BAD!']),
      [rosetta.url]: original(['GWEB', 'GWEB']),
    };
    const scene = await loadCraftModel(rosetta.url).promise;
    expect(requested).toEqual([rosetta.lean!.url, rosetta.url]);
    // L'original est complet : ses deux textures sont décodées (la variante en a décodé une, la bonne).
    expect(world.decoded).toEqual(['GWEB', 'GWEB', 'GWEB']);
    await settle();
    // La texture que la variante avait décodée est libérée (fermée) ; celles de l'original, posées, ne le sont pas.
    const [leanGood, leanBad, ...keptImages] = world.images;
    expect(leanGood!.closed).toBe(true);
    expect(leanBad!.closed).toBe(false); // jamais décodée : rien à fermer
    expect(keptImages.length).toBe(2);
    expect(keptImages.every((i) => !i.closed)).toBe(true);
    const material = (
      scene.children[0] as unknown as {
        material: { map: unknown; emissiveMap: unknown };
      }
    ).material;
    expect(material.map).not.toBeNull();
    expect(material.emissiveMap).not.toBeNull();
    // La variante n'est plus tentée dans la session.
    disposeCraftObject(scene);
    requested = [];
    files[rosetta.url] = original(['GWEB', 'GWEB']);
    disposeCraftObject(await loadCraftModel(rosetta.url).promise);
    expect(requested).toEqual([rosetta.url]);
  });

  it('original valide, navigateur sans WebP : le repli PNG, rendu complet, aucune image WebP décodée', async () => {
    support.supported = false;
    files = { [rosetta.url]: original(['BAD!', 'BAD!'], ['GPNG', 'GPNG']) };
    const scene = await loadCraftModel(rosetta.url).promise;
    expect(requested).toEqual([rosetta.url]);
    expect(world.decoded).toEqual(['GPNG', 'GPNG']);
    disposeCraftObject(scene);
  });

  it('double échec (variante et original illisibles) : erreur EXPLICITE, deux requêtes, tout libéré', async () => {
    files = {
      [rosetta.lean!.url]: lean(['GWEB', 'BAD!']),
      [rosetta.url]: original(['GWEB', 'BAD!']),
    };
    await expect(loadCraftModel(rosetta.url).promise).rejects.toBeInstanceOf(
      MissingTexturesError
    );
    await settle();
    expect(requested).toEqual([rosetta.lean!.url, rosetta.url]);
    // Chaque image décodée avec succès a été fermée ; aucune ne reste posée.
    for (const image of world.images)
      if (image.mark !== 'BAD!') expect(image.closed).toBe(true);
  });

  it('l’original lui-même, seul, avec une texture illisible : refusé, pas accepté sans carte', async () => {
    support.supported = false;
    const iss = craftModelById('iss-b')!;
    files = { [iss.url]: original(['BAD!', 'BAD!'], ['GPNG', 'BAD!']) };
    await expect(loadCraftModel(iss.url).promise).rejects.toThrow(/texture/);
    expect(requested).toEqual([iss.url]);
  });

  it('annulé pendant le décodage des textures : aucun repli, rien de posé, ressources libérées une fois le décodage fini', async () => {
    files = { [rosetta.lean!.url]: lean(['GWEB', 'GWEB']) };
    world.hold();
    const load = loadCraftModel(rosetta.url);
    const outcome = load.promise.then(
      () => 'resolved',
      (error: unknown) =>
        error instanceof AbortedCraftLoad ? 'aborted' : 'error'
    );
    await vi.waitFor(() => expect(world.images.length).toBe(2));
    load.abort();
    expect(await outcome).toBe('aborted');
    world.release();
    await settle();
    expect(requested).toEqual([rosetta.lean!.url]);
    // Les textures décodées après l'annulation sont libérées : aucune image ouverte ne reste.
    expect(world.images.every((i) => i.closed || i.mark === 'BAD!')).toBe(true);
    // Une annulation n'est pas un échec de la variante : elle reste permise.
    requested = [];
    disposeCraftObject(await loadCraftModel(rosetta.url).promise);
    expect(requested).toEqual([rosetta.lean!.url]);
  });
});
