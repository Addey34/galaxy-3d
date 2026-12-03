/**
 * LE CHARGEUR DES MODÈLES D'ENGINS, PARTAGÉ (GAL-SPACECRAFT-EXPLORATION-001) : l'inspection 3D
 * (`CraftScene`) et la présence dans la scène astronomique (`ui/craftPresence`) lisent le même
 * fichier par le même chemin, avec le même décodeur et les mêmes garde-fous. Rien n'est dupliqué.
 *
 * Le fichier de la NASA est compressé en Draco. Le décodeur est la version JavaScript de three
 * (`public/assets/draco/<empreinte>/draco_decoder.js`), pas la version WebAssembly : la politique de
 * sécurité du site (`script-src 'self'`) ne déclare pas `wasm-unsafe-eval`, et seule la variante
 * JavaScript est DÉMONTRÉE sous cette politique (`e2e/built-craftInspector.spec.ts`).
 *
 * Un chargement est ANNULABLE, et ce qui l'est VRAIMENT est dit ici :
 *  - la logique : `abort()` rejette la promesse tout de suite (`AbortedCraftLoad`), un résultat arrivé
 *    tard est libéré sans être rendu ;
 *  - le téléchargement : lu par `fetch` avec un `AbortController` (le `FileLoader` de three n'a pas de
 *    signal), donc réellement interrompu ;
 *  - le décodage Draco : le décodeur est terminé (`DRACOLoader.dispose()` termine ses workers), donc réellement
 *    interrompu ;
 *  - PAS interrompu : le décodage des textures embarquées par le navigateur (une balise image sur un `blob:`),
 *    qui va à son terme puis est ignoré et jamais gardé. Il est borné par construction : un seul chargement
 *    à la fois par commande, et au plus `MAX_CONCURRENT_LOADS` en cours (les suivants attendent leur tour,
 *    un chargement annulé en attente ne démarre jamais).
 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACO_DECODER_DIR } from '@/config/craftModels';
import { acquireLoadSlot, activeLoadCount } from '@/core/loadGate';

const DECODER_PATH = `${import.meta.env.BASE_URL}${DRACO_DECODER_DIR.replace(/^\//, '')}`;

/** Libère géométries, matériaux et textures sous `root` (un `ImageBitmap` est fermé avec sa texture). */
export function disposeCraftObject(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const m of materials) {
      for (const value of Object.values(m))
        if (value && (value as THREE.Texture).isTexture)
          textures.add(value as THREE.Texture);
      m.dispose();
    }
  });
  for (const t of textures) {
    const image = t.image as { close?: () => void } | undefined;
    t.dispose();
    image?.close?.();
  }
}

/** Nombre de maillages et de triangles sous `root` (garde contre un fichier vide ou substitué). */
export function countCraftGeometry(root: THREE.Object3D): {
  meshes: number;
  triangles: number;
} {
  let meshes = 0;
  let triangles = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const g = mesh.geometry;
    triangles +=
      (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return { meshes, triangles };
}

export interface CraftLoad {
  /** Résout avec la scène glTF, ou rejette (fichier illisible, vide, ou chargement annulé). */
  promise: Promise<THREE.Object3D>;
  /** Annule : la promesse rejette avec `AbortedCraftLoad`, tout ce qui a été créé est libéré. */
  abort(): void;
}

/** Le rejet d'un chargement annulé : l'appelant le distingue d'un échec réel et reste muet. */
export class AbortedCraftLoad extends Error {
  constructor() {
    super('chargement du modèle annulé');
    this.name = 'AbortedCraftLoad';
  }
}

/** Chargements de modèles d'engins en cours (téléchargement ou décodage), pour les mesures et les tests. */
export const activeCraftLoads = activeLoadCount;

/** Lit un modèle d'engin. Le décodeur est créé pour ce chargement et terminé à son terme ou à son abandon. */
export function loadCraftModel(url: string): CraftLoad {
  const controller = new AbortController();
  let aborted = false;
  let settled = false;
  let draco: DRACOLoader | null = null;
  let rejectAbort: (reason: Error) => void = () => undefined;
  const abortion = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  // Évite un « unhandled rejection » si personne n'attend plus la promesse.
  abortion.catch(() => undefined);

  const work = async (): Promise<THREE.Object3D> => {
    const release = await acquireLoadSlot(() => aborted);
    try {
      if (aborted) throw new AbortedCraftLoad();
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
      const data = await response.arrayBuffer();
      if (aborted) throw new AbortedCraftLoad();
      draco = new DRACOLoader();
      draco.setDecoderPath(DECODER_PATH);
      draco.setDecoderConfig({ type: 'js' });
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      // Les textures embarquées passent par un `blob:`. L'`ImageBitmapLoader` que three choisit dans Chromium le LIT par
      // `fetch`, donc par `connect-src`, qui ne déclare pas `blob:` (mesuré sous la politique de production le
      // 2026-11-24 : six violations pour New Horizons). Le `TextureLoader` le lit par une balise image, donc par
      // `img-src`, qui l'autorise : c'est ce que three utilise déjà dans Safari et Firefox anciens.
      loader.register((parser) => {
        parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
        return { name: 'GALAXY_blob_texture_loader' };
      });
      const gltf = await loader.parseAsync(
        data,
        THREE.LoaderUtils.extractUrlBase(url)
      );
      if (aborted) {
        disposeCraftObject(gltf.scene);
        throw new AbortedCraftLoad();
      }
      const { meshes } = countCraftGeometry(gltf.scene);
      if (meshes === 0) {
        disposeCraftObject(gltf.scene);
        throw new Error('glTF sans maillage');
      }
      return gltf.scene;
    } finally {
      draco?.dispose();
      draco = null;
      settled = true;
      release();
    }
  };

  const running = work();
  const promise = Promise.race([running, abortion]).catch((error: unknown) => {
    // Une annulation mal typée (un `fetch` interrompu rejette `AbortError`) reste une annulation.
    if (aborted) throw new AbortedCraftLoad();
    throw error;
  });
  // Un résultat qui arrive APRÈS l'annulation (le décodage a fini avant la terminaison) est libéré ici.
  void running.then(
    (object) => {
      if (aborted) disposeCraftObject(object);
    },
    () => undefined
  );
  return {
    promise,
    abort: () => {
      if (aborted || settled) return;
      aborted = true;
      controller.abort();
      // Termine les workers de décodage : un décodage Draco en cours s'arrête, il ne se termine pas pour rien.
      draco?.dispose();
      rejectAbort(new AbortedCraftLoad());
    },
  };
}
