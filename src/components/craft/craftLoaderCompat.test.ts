import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { craftModelById } from '@/config/craftModels';
import {
  stubImageElements,
  texturedGlb,
  type ImageWorld,
} from './craftTextureFixtures';

/**
 * LA COMPATIBILITÉ DE L'ORIGINAL NE DÉPEND PAS DE LA VARIANTE (GAL-SPACECRAFT-ASSET-EXCELLENCE-002, consolidation, AC2).
 *
 * Le registre RÉEL ramené à l'état « variantes non publiées » (`published: false`, copie du registre : c'est l'état de retour arrière,
 * et celui de tout frontend dont le registre ne les déclare pas) : le chargeur n'en voit aucune. Le choix entre
 * l'image WebP et le repli PNG de l'ORIGINAL (three 0.176 ne le fait pas seul) se joue pourtant, par le sondage du WebP, pour
 * tout modèle dont l'original porte des textures WebP.
 */
const support = vi.hoisted(() => ({ supported: true, calls: 0 }));
vi.mock('@/core/webpSupport', () => ({
  webpSupport: async () => {
    support.calls += 1;
    return { supported: support.supported, features: {} };
  },
}));

vi.mock('@/registry/craft/files.json', async (importOriginal) => {
  const original = (await importOriginal()) as {
    default: { files: Record<string, { lean?: { published: boolean } }> };
  };
  const copy = structuredClone(original.default);
  for (const entry of Object.values(copy.files))
    if (entry.lean) entry.lean.published = false;
  return { default: copy };
});

const { disposeCraftObject, loadCraftModel, resetCraftVariants } =
  await import('./craftLoader');

const rosetta = craftModelById('rosetta')!;
const iss = craftModelById('iss-b')!;
const exomars = craftModelById('exomars-tgo')!;
let world: ImageWorld;
let requested: string[] = [];

beforeEach(() => {
  requested = [];
  support.supported = true;
  support.calls = 0;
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
      return new Response(
        texturedGlb({
          kind: 'original',
          webp: ['GWEB', 'GWEB'],
          png: ['GPNG', 'GPNG'],
        }).slice(0)
      );
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('variantes non publiées : l’original reste compatible', () => {
  it('le registre réel ne montre aucune variante au chargeur', () => {
    expect(rosetta.lean).toBeUndefined();
    expect(exomars.lean).toBeUndefined();
    expect(rosetta.webp).toBe(true);
    expect(iss.webp).toBe(false);
    expect(exomars.webp).toBe(false);
  });

  it('navigateur SANS WebP : l’original seul est demandé, ses images PNG de repli sont lues, jamais le WebP', async () => {
    support.supported = false;
    disposeCraftObject(await loadCraftModel(rosetta.url).promise);
    expect(requested).toEqual([rosetta.url]);
    expect(requested.some((u) => u.includes('-lean'))).toBe(false);
    expect(world.decoded).toEqual(['GPNG', 'GPNG']);
    expect(support.calls).toBe(1);
  });

  it('navigateur compatible : l’original seul est demandé, ses images WebP sont lues, aucune variante', async () => {
    disposeCraftObject(await loadCraftModel(rosetta.url).promise);
    expect(requested).toEqual([rosetta.url]);
    expect(world.decoded).toEqual(['GWEB', 'GWEB']);
    expect(support.calls).toBe(1);
  });

  it('un modèle sans texture WebP ne déclenche AUCUN sondage, même quand une variante existe au registre (ExoMars)', async () => {
    disposeCraftObject(await loadCraftModel(iss.url).promise);
    disposeCraftObject(await loadCraftModel(exomars.url).promise);
    expect(support.calls).toBe(0);
    expect(requested).toEqual([iss.url, exomars.url]);
  });
});
