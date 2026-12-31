import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queuedLoadCount, MAX_CONCURRENT_LOADS } from '@/core/loadGate';
import * as THREE from 'three';
import {
  turnInwardNormals,
  AbortedCraftLoad,
  activeCraftLoads,
  applySunOnlyMaterials,
  countCraftGeometry,
  craftOmitted,
  disposeCraftObject,
  loadCraftModel,
  omitCraftNodes,
  restorePhysicalMaterials,
} from './craftLoader';
import { SUN_ONLY_METALNESS_CAP } from '@/core/craftPresentation';

/**
 * INTÉGRATION DU CHARGEUR (GAL-SPACECRAFT-EXPLORATION-001, garde finale d'annulation).
 *
 * Les VRAIS `GLTFLoader` et `DRACOLoader` de three (0.176) tournent ; seuls le réseau (`fetch`, `Request`) et les
 * workers de décodage (`Worker`) sont remplacés. Le faux worker reproduit ce que fait un vrai : un décodage en cours
 * ne répond que quand on le lui dit, et `terminate()` le coupe SANS jamais régler ce qu'il devait répondre. C'est
 * exactement le comportement de three qui suspendait `parseAsync` et gardait la place de la porte pour toujours :
 * deux annulations pendant un décodage saturaient les deux places, et le troisième modèle n'était plus jamais chargé.
 */

const BASE = 'http://test.invalid';

/** Un GLB minimal dont le seul maillage est compressé en Draco (le contenu du tampon est sans importance ici). */
function dracoGlb(): ArrayBuffer {
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_draco_mesh_compression'],
    extensionsRequired: ['KHR_draco_mesh_compression'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            indices: 1,
            mode: 4,
            extensions: {
              KHR_draco_mesh_compression: {
                bufferView: 0,
                attributes: { POSITION: 0 },
              },
            },
          },
        ],
      },
    ],
    accessors: [
      {
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 1],
      },
      { componentType: 5125, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 8 }],
    buffers: [{ byteLength: 8 }],
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = Math.ceil(jsonBytes.length / 4) * 4;
  const total = 12 + 8 + jsonLength + 8 + 8;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  view.setUint32(0, 0x46546c67, true); // « glTF »
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // « JSON »
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(jsonBytes, 20);
  view.setUint32(20 + jsonLength, 8, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true); // « BIN »
  return out;
}

interface FakeWorker {
  terminated: boolean;
  decodes: number[];
  /** Répond à un décodage reçu, comme le ferait le vrai décodeur. */
  answer(id: number): void;
}
const workers: FakeWorker[] = [];
let workerMode: 'hang' | 'answer' = 'hang';
let onDecode: (() => void) | null = null;
let decoderGate: Promise<void> = Promise.resolve();

class FakeWorkerImpl implements FakeWorker {
  terminated = false;
  decodes: number[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor() {
    workers.push(this);
  }
  postMessage(message: { type: string; id?: number }): void {
    if (message.type !== 'decode' || message.id === undefined) return;
    this.decodes.push(message.id);
    const hook = onDecode;
    onDecode = null;
    hook?.();
    if (workerMode === 'answer') queueMicrotask(() => this.answer(message.id!));
  }
  answer(id: number): void {
    if (this.terminated) return; // un worker terminé ne répond plus : c'est tout le défaut
    this.onmessage?.({
      data: {
        type: 'decode',
        id,
        geometry: {
          index: { array: new Uint32Array([0, 1, 2]) },
          attributes: [
            { name: 'position', array: new Float32Array(9), itemSize: 3 },
          ],
        },
      },
    });
  }
  terminate(): void {
    this.terminated = true;
  }
}

/** Laisse les micro-tâches et les minuteries à zéro s'écouler. */
const settle = async (ms = 0): Promise<void> => {
  await new Promise((r) => setTimeout(r, ms));
};

beforeEach(() => {
  workers.length = 0;
  workerMode = 'hang';
  onDecode = null;
  decoderGate = Promise.resolve();
  const glb = dracoGlb();
  vi.stubGlobal(
    'Request',
    class {
      constructor(public url: string) {}
    }
  );
  // Le `FileLoader` de three construit un `ProgressEvent` en lisant le corps de la réponse ; Node n'en a pas.
  vi.stubGlobal(
    'ProgressEvent',
    class {
      constructor(
        public type: string,
        public init: object = {}
      ) {}
    }
  );
  vi.stubGlobal('Worker', FakeWorkerImpl);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | { url: string }) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('draco_decoder.js')) {
        await decoderGate;
        return new Response('/* décodeur */');
      }
      if (url.endsWith('.glb')) return new Response(glb.slice(0));
      return new Response('', { status: 404 });
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadCraftModel : annulation pendant le décodage Draco', () => {
  it('un chargement qui aboutit rend sa place et pose un maillage', async () => {
    workerMode = 'answer';
    const load = loadCraftModel(`${BASE}/ok.glb`);
    const scene = await load.promise;
    expect(countCraftGeometry(scene).meshes).toBe(1);
    disposeCraftObject(scene);
    await settle();
    expect(activeCraftLoads()).toBe(0);
    expect(queuedLoadCount()).toBe(0);
  });

  it('deux annulations en plein décodage, puis un troisième chargement : la file revient à zéro et le troisième aboutit', async () => {
    for (const name of ['a', 'b']) {
      const load = loadCraftModel(`${BASE}/${name}.glb`);
      const outcome = load.promise.then(
        () => 'resolved',
        (error: unknown) =>
          error instanceof AbortedCraftLoad ? 'aborted' : 'error'
      );
      // Annule à l'instant où le décodage est envoyé au worker.
      await new Promise<void>((resolve) => {
        onDecode = () => {
          load.abort();
          resolve();
        };
      });
      expect(await outcome).toBe('aborted');
      await settle(5);
      // La place est rendue : sans la correction, `active` valait 1 puis 2 pour toujours.
      expect(activeCraftLoads()).toBe(0);
    }
    expect(queuedLoadCount()).toBe(0);
    // Tous les workers créés ont été terminés, aucun ne reste en veille.
    expect(workers.length).toBeGreaterThan(0);
    expect(workers.every((w) => w.terminated)).toBe(true);

    workerMode = 'answer';
    const third = loadCraftModel(`${BASE}/c.glb`);
    const scene = await third.promise;
    expect(countCraftGeometry(scene).meshes).toBe(1);
    disposeCraftObject(scene);
    await settle();
    expect(activeCraftLoads()).toBe(0);
    expect(queuedLoadCount()).toBe(0);
  });

  it('une annulation pendant le chargement du décodeur ne laisse aucun worker en veille et rend la place', async () => {
    let openDecoder: () => void = () => undefined;
    decoderGate = new Promise<void>((resolve) => (openDecoder = resolve));
    const load = loadCraftModel(`${BASE}/early.glb`);
    const outcome = load.promise.then(
      () => 'resolved',
      (error: unknown) =>
        error instanceof AbortedCraftLoad ? 'aborted' : 'error'
    );
    await settle(20);
    expect(activeCraftLoads()).toBe(1);
    load.abort();
    expect(await outcome).toBe('aborted');
    // Le décodeur arrive APRÈS l'annulation : le worker qu'il fait créer est refusé et terminé.
    openDecoder();
    await settle(30);
    expect(activeCraftLoads()).toBe(0);
    expect(workers.every((w) => w.terminated)).toBe(true);
    expect(workers.every((w) => w.decodes.length === 0)).toBe(true);
  });

  it('une rafale d’annulations ne dépasse jamais la porte et la vide entièrement', async () => {
    let peak = 0;
    const loads = Array.from({ length: 8 }, (_, i) =>
      loadCraftModel(`${BASE}/burst-${i}.glb`)
    );
    const outcomes = loads.map((l) =>
      l.promise.then(
        () => 'resolved',
        () => 'rejected'
      )
    );
    const watch = setInterval(
      () => (peak = Math.max(peak, activeCraftLoads())),
      0
    );
    await settle(20);
    for (const load of loads) load.abort();
    expect(await Promise.all(outcomes)).toEqual(Array(8).fill('rejected'));
    await settle(20);
    clearInterval(watch);
    expect(peak).toBeLessThanOrEqual(MAX_CONCURRENT_LOADS);
    expect(activeCraftLoads()).toBe(0);
    expect(queuedLoadCount()).toBe(0);
  });

  it('un résultat arrivé après l’annulation n’est jamais rendu et ne laisse aucun rejet non traité', async () => {
    const unhandled: unknown[] = [];
    const record = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', record);
    try {
      workerMode = 'answer';
      const load = loadCraftModel(`${BASE}/late.glb`);
      const outcome = load.promise.then(
        () => 'resolved',
        (error: unknown) =>
          error instanceof AbortedCraftLoad ? 'aborted' : 'error'
      );
      load.abort();
      expect(await outcome).toBe('aborted');
      await settle(30);
      expect(unhandled).toEqual([]);
      expect(activeCraftLoads()).toBe(0);
      // Annuler deux fois, ou après coup, est sans effet.
      load.abort();
      expect(activeCraftLoads()).toBe(0);
    } finally {
      process.off('unhandledRejection', record);
    }
  });
});

describe('estimation des octets d un modèle (rétention, AC2)', () => {
  it('compte la géométrie, les indices et les textures décodées, chaque tampon partagé une seule fois', async () => {
    const THREE = await import('three');
    const { estimateCraftBytes } = await import('./craftLoader');
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const texture = new THREE.Texture({ width: 8, height: 8 } as never);
    const material = new THREE.MeshStandardMaterial({ map: texture });
    const root = new THREE.Group();
    root.add(
      new THREE.Mesh(geometry, material),
      new THREE.Mesh(geometry, material)
    );
    const attributes = Object.values(geometry.attributes).reduce(
      (n, a) => n + (a as { array: { byteLength: number } }).array.byteLength,
      0
    );
    const expected =
      attributes +
      geometry.index!.array.byteLength +
      Math.round(8 * 8 * 4 * (4 / 3));
    // Deux maillages, UNE géométrie et UNE texture partagées : comptées une fois.
    expect(estimateCraftBytes(root)).toBe(expected);
    expect(estimateCraftBytes(new THREE.Group())).toBe(0);
  });
});

describe('la présentation des modèles (GAL-SPACECRAFT-TARGET-EXCELLENCE-001)', () => {
  function craftWithStray(): {
    root: THREE.Group;
    stray: THREE.Mesh;
    strayGeometry: THREE.BufferGeometry;
    gold: THREE.MeshStandardMaterial;
  } {
    const gold = new THREE.MeshStandardMaterial({ metalness: 1 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), gold);
    body.name = 'body';
    const strayGeometry = new THREE.BoxGeometry(1, 1, 1);
    const stray = new THREE.Mesh(strayGeometry, gold);
    stray.name = 'stray';
    stray.position.set(0, 40, 0);
    const root = new THREE.Group();
    root.add(body, stray);
    return { root, stray, strayGeometry, gold };
  }

  it('un noeud écarté sort du graphe, de la boîte englobante et des comptes, et est libéré', () => {
    const { root, strayGeometry } = craftWithStray();
    expect(new THREE.Box3().setFromObject(root).max.y).toBeGreaterThan(40);
    const dispose = vi.fn();
    strayGeometry.addEventListener('dispose', dispose);
    const omitted = omitCraftNodes(root, ['stray', 'absent']);
    expect(omitted).toEqual({ nodes: ['stray'], triangles: 12 });
    expect(craftOmitted(root)).toEqual(omitted);
    expect(root.getObjectByName('stray')).toBeUndefined();
    expect(new THREE.Box3().setFromObject(root).max.y).toBeLessThan(2);
    expect(countCraftGeometry(root).triangles).toBe(12);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('rien n’est écarté sans déclaration : le registre est le seul à décider', () => {
    const { root } = craftWithStray();
    expect(omitCraftNodes(root, [])).toEqual({ nodes: [], triangles: 0 });
    expect(root.getObjectByName('stray')).toBeDefined();
  });

  it('sous le Soleil seul le métal est plafonné, l’inspection rend la valeur du fichier, et deux applications valent une', () => {
    const { root, gold } = craftWithStray();
    applySunOnlyMaterials(root);
    expect(gold.metalness).toBe(SUN_ONLY_METALNESS_CAP);
    applySunOnlyMaterials(root);
    expect(gold.metalness).toBe(SUN_ONLY_METALNESS_CAP);
    restorePhysicalMaterials(root);
    expect(gold.metalness).toBe(1);
    expect(gold.userData['craftPhysicalMetalness']).toBeUndefined();
    // Une restitution sans application préalable ne change rien.
    restorePhysicalMaterials(root);
    expect(gold.metalness).toBe(1);
  });

  it('un matériau déjà mat n’est pas touché', () => {
    const matte = new THREE.MeshStandardMaterial({ metalness: 0.1 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matte));
    applySunOnlyMaterials(root);
    expect(matte.metalness).toBe(0.1);
  });
});

describe('omitCraftNodes : les ressources partagées avec une partie conservée ne sont pas libérées (GAL-SPACECRAFT-TARGET-EXCELLENCE-001)', () => {
  function sharing() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const sharedMaterial = new THREE.MeshStandardMaterial();
    const texture = new THREE.Texture();
    const ownMaterial = new THREE.MeshStandardMaterial({ map: texture });
    const keptOwn = new THREE.MeshStandardMaterial({ map: texture });
    const root = new THREE.Group();
    const kept = new THREE.Mesh(geometry, [sharedMaterial, keptOwn]);
    kept.name = 'kept';
    const stray = new THREE.Group();
    stray.name = 'stray';
    // Le nœud retiré réutilise la géométrie, un matériau ET une texture de la partie conservée (comme un glTF).
    stray.add(new THREE.Mesh(geometry, [sharedMaterial, ownMaterial]));
    stray.add(new THREE.Mesh(new THREE.SphereGeometry(1, 4, 4), ownMaterial));
    root.add(kept, stray);
    return { root, geometry, sharedMaterial, texture, ownMaterial, keptOwn };
  }
  const watch = (target: THREE.EventDispatcher<{ dispose: object }>) => {
    const fn = vi.fn();
    target.addEventListener('dispose', fn);
    return fn;
  };

  it('garde géométrie, matériau et texture communs, libère ce qui n’appartient qu’au nœud retiré', () => {
    const r = sharing();
    const geometry = watch(r.geometry);
    const shared = watch(r.sharedMaterial);
    const texture = watch(r.texture);
    const own = watch(r.ownMaterial);
    const close = vi.fn();
    (r.texture as unknown as { image: unknown }).image = { close };
    omitCraftNodes(r.root, ['stray']);
    expect(geometry).not.toHaveBeenCalled();
    expect(shared).not.toHaveBeenCalled();
    expect(texture).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(own).toHaveBeenCalled();
  });

  it('sans partage, tout ce que portait le nœud est libéré, image fermée comprise', () => {
    const texture = new THREE.Texture();
    const close = vi.fn();
    (texture as unknown as { image: unknown }).image = { close };
    const material = new THREE.MeshStandardMaterial({ map: texture });
    const root = new THREE.Group();
    root.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial()
      )
    );
    const stray = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    stray.name = 'stray';
    root.add(stray);
    const dispose = watch(texture);
    omitCraftNodes(root, ['stray']);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('l’image est gardée quand une autre texture conservée en partage la source', () => {
    const image = { close: vi.fn() };
    const dropped = new THREE.Texture();
    (dropped as unknown as { image: unknown }).image = image;
    const keptTexture = new THREE.Texture();
    keptTexture.source = dropped.source;
    const root = new THREE.Group();
    root.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ map: keptTexture })
      )
    );
    const stray = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: dropped })
    );
    stray.name = 'stray';
    root.add(stray);
    omitCraftNodes(root, ['stray']);
    expect(image.close).not.toHaveBeenCalled();
  });
});

describe('des normales publiées à l envers', () => {
  const facing = (inward: boolean): THREE.BufferGeometry => {
    const geometry = new THREE.SphereGeometry(1, 12, 8);
    const normal = geometry.getAttribute('normal');
    if (inward)
      for (let i = 0; i < normal.count; i += 1)
        normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    return geometry;
  };
  const dotAt = (g: THREE.BufferGeometry, i: number): number =>
    new THREE.Vector3()
      .fromBufferAttribute(g.getAttribute('position'), i)
      .dot(
        new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), i)
      );

  it('sont retournées une seule fois, même quand deux pièces partagent la géométrie', () => {
    const geometry = facing(true);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geometry), new THREE.Mesh(geometry));
    expect(dotAt(geometry, 20)).toBeCloseTo(-1, 5);
    expect(turnInwardNormals(root)).toBe(1);
    expect(dotAt(geometry, 20)).toBeCloseTo(1, 5);
    expect(turnInwardNormals(root)).toBe(0);
  });

  it('un fichier juste n est pas touché', () => {
    const geometry = facing(false);
    expect(turnInwardNormals(new THREE.Mesh(geometry))).toBe(0);
    expect(dotAt(geometry, 20)).toBeCloseTo(1, 5);
  });
});
