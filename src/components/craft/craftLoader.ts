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
 * Un chargement est ANNULABLE : `abort()` rend la main tout de suite, ignore l'arrivée tardive du
 * fichier et libère ce qui a été créé (décodeur, géométries, textures). Rien ne reste attaché.
 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACO_DECODER_DIR } from '@/config/craftModels';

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

/** Lit un modèle d'engin. Le décodeur est créé pour ce chargement et libéré à son terme. */
export function loadCraftModel(url: string): CraftLoad {
  const draco = new DRACOLoader();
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
  let aborted = false;
  let settled = false;
  const finish = (): void => {
    settled = true;
    draco.dispose();
  };
  const promise = loader.loadAsync(url).then(
    (gltf) => {
      finish();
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
    },
    (error: unknown) => {
      finish();
      if (aborted) throw new AbortedCraftLoad();
      throw error;
    }
  );
  return {
    promise,
    abort: () => {
      if (settled) return;
      aborted = true;
    },
  };
}
