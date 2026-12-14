import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { craftModelById } from '@/config/craftModels';

/**
 * LE CHOIX ENTRE LA VARIANTE LÉGÈRE ET LE FICHIER DE RÉFÉRENCE (GAL-SPACECRAFT-ASSET-EXCELLENCE-002).
 *
 * Les VRAIS `GLTFLoader` de three tournent, sur un glTF minimal (un triangle) ; seuls le réseau (`fetch`) et le verdict du
 * sondage WebP (`core/webpSupport`, testé à part contre de vraies images) sont remplacés. Chaque cas compte les fichiers
 * RÉELLEMENT demandés : en fonctionnement normal, un seul ; en cas d'échec de la variante, un repli et un seul.
 */
const support = vi.hoisted(() => ({ supported: true, calls: 0 }));
vi.mock('@/core/webpSupport', () => ({
  webpSupport: async () => {
    support.calls += 1;
    return { supported: support.supported, features: {} };
  },
}));

// Les variantes ne sont visibles du chargeur qu'une fois `published` : ce test joue le monde PUBLIÉ (copie du registre, drapeau levé).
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
  countCraftGeometry,
  craftVariantEvents,
  disposeCraftObject,
  loadCraftModel,
  resetCraftVariants,
} = await import('./craftLoader');

/** Un glTF binaire minimal : un maillage, un triangle. */
function triangleGlb(): ArrayBuffer {
  const bin = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: bin.byteLength }],
    buffers: [{ byteLength: bin.byteLength }],
  });
  const jsonBytes = new TextEncoder().encode(json);
  const jsonLength = (jsonBytes.length + 3) & ~3;
  const total = 12 + 8 + jsonLength + 8 + bin.byteLength;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(jsonBytes, 20);
  view.setUint32(20 + jsonLength, bin.byteLength, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true);
  bytes.set(new Uint8Array(bin.buffer), 28 + jsonLength);
  return out;
}

const rosetta = craftModelById('rosetta')!;
const iss = craftModelById('iss-b')!;
type Reply = 'ok' | '404' | 'garbage' | 'hang';
let requested: string[] = [];
let leanReply: Reply = 'ok';
let compatReply: Reply = 'ok';

const replyFor = (url: string, signal?: AbortSignal): Promise<Response> => {
  const mode = url === rosetta.lean?.url ? leanReply : compatReply;
  if (mode === '404') return Promise.resolve(new Response('', { status: 404 }));
  if (mode === 'garbage')
    return Promise.resolve(new Response(new Uint8Array([1, 2, 3, 4])));
  if (mode === 'hang')
    return new Promise<Response>((_, reject) => {
      signal?.addEventListener('abort', () =>
        reject(new DOMException('aborted', 'AbortError'))
      );
    });
  return Promise.resolve(new Response(triangleGlb().slice(0)));
};

beforeEach(() => {
  requested = [];
  leanReply = 'ok';
  compatReply = 'ok';
  support.supported = true;
  support.calls = 0;
  resetCraftVariants();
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
    vi.fn(async (input: string, init?: { signal?: AbortSignal }) => {
      requested.push(input);
      return replyFor(input, init?.signal);
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const run = async (url: string): Promise<void> => {
  const scene = await loadCraftModel(url).promise;
  expect(countCraftGeometry(scene).meshes).toBe(1);
  disposeCraftObject(scene);
};

describe('loadCraftModel : variante légère ou fichier de référence', () => {
  it('le registre porte une variante pour Rosetta et aucune pour l’ISS (sans texture)', () => {
    expect(rosetta.lean?.url).not.toBe(rosetta.url);
    expect(rosetta.lean?.requires).toBe('EXT_texture_webp');
    expect(iss.lean).toBeUndefined();
  });

  it('navigateur qui décode le WebP : UN seul fichier est demandé, la variante', async () => {
    await run(rosetta.url);
    expect(requested).toEqual([rosetta.lean!.url]);
    expect(craftVariantEvents().at(-1)).toMatchObject({
      model: 'rosetta',
      variant: 'lean',
    });
  });

  it('navigateur sans WebP : UN seul fichier est demandé, la référence, sans qu’aucune requête vise la variante', async () => {
    support.supported = false;
    await run(rosetta.url);
    expect(requested).toEqual([rosetta.url]);
    expect(craftVariantEvents().at(-1)).toMatchObject({
      variant: 'compat',
    });
  });

  it('variante absente de l’origine (404) : repli UNIQUE sur la référence, puis la variante n’est plus retentée', async () => {
    leanReply = '404';
    await run(rosetta.url);
    expect(requested).toEqual([rosetta.lean!.url, rosetta.url]);
    requested = [];
    await run(rosetta.url);
    await run(rosetta.url);
    // La session se souvient : aucun nouvel essai de la variante, un seul fichier par chargement.
    expect(requested).toEqual([rosetta.url, rosetta.url]);
  });

  it('variante illisible (échec de décodage) : repli sur la référence, une fois', async () => {
    leanReply = 'garbage';
    await run(rosetta.url);
    expect(requested).toEqual([rosetta.lean!.url, rosetta.url]);
    expect(craftVariantEvents().at(-1)?.reason).toMatch(/^repli/);
  });

  it('variante ET référence en échec : l’erreur de la référence est rendue, exactement deux requêtes', async () => {
    leanReply = '404';
    compatReply = '404';
    await expect(loadCraftModel(rosetta.url).promise).rejects.toThrow(
      new RegExp(`HTTP 404 .*${rosetta.file}\\.glb`)
    );
    expect(requested).toEqual([rosetta.lean!.url, rosetta.url]);
  });

  it('annulé pendant la lecture de la variante : aucun repli, aucune seconde requête', async () => {
    leanReply = 'hang';
    const load = loadCraftModel(rosetta.url);
    const outcome = load.promise.then(
      () => 'resolved',
      (error: unknown) =>
        error instanceof AbortedCraftLoad ? 'aborted' : 'error'
    );
    await vi.waitFor(() => expect(requested.length).toBe(1));
    load.abort();
    expect(await outcome).toBe('aborted');
    await new Promise((r) => setTimeout(r, 20));
    expect(requested).toEqual([rosetta.lean!.url]);
    // Une annulation n'est pas un échec de la variante : elle reste permise ensuite.
    leanReply = 'ok';
    await run(rosetta.url);
    expect(requested.at(-1)).toBe(rosetta.lean!.url);
  });

  it('un modèle sans variante ne sonde pas le navigateur et demande son seul fichier', async () => {
    await run(iss.url);
    expect(requested).toEqual([iss.url]);
    expect(support.calls).toBe(0);
  });

  it('chargements enchaînés de deux modèles : chacun son fichier, aucun mélange', async () => {
    await run(rosetta.url);
    await run(iss.url);
    await run(rosetta.url);
    expect(requested).toEqual([rosetta.lean!.url, iss.url, rosetta.lean!.url]);
  });
});
