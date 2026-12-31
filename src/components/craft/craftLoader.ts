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
 *    interrompu. MAIS three 0.176 ne règle jamais les promesses des tâches qu'il a ainsi interrompues : sans
 *    précaution `parseAsync` resterait suspendu et la place de la porte ne serait jamais rendue (reproduit dans un
 *    navigateur, deux annulations saturaient les deux places). `CancellableDracoLoader` rejette ces tâches au
 *    `dispose()` et termine tout worker créé après lui ;
 *  - PAS interrompu : le décodage des textures embarquées par le navigateur (une balise image sur un `blob:`),
 *    qui va à son terme puis est ignoré et jamais gardé. Il est borné par construction : un seul chargement
 *    à la fois par commande, et au plus `MAX_CONCURRENT_LOADS` en cours (les suivants attendent leur tour,
 *    un chargement annulé en attente ne démarre jamais). La place d'un chargement annulé n'est rendue qu'une fois ces
 *    décodages de textures terminés (`createBusyTracker`, plafond `TEXTURE_SETTLE_CAP_MS`) : pas de place libre
 *    pendant que du travail réel continue.
 */
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { craftModelByUrl, DRACO_DECODER_DIR } from '@/config/craftModels';
import { webpSupport } from '@/core/webpSupport';
import { webpTexturePlugin } from './webpTexturePlugin';
import { createTextureGuard, MissingTexturesError } from './textureGuard';
import Logger from '@/utils/Logger';
import { sunOnlyMetalness } from '@/core/craftPresentation';
import {
  acquireLoadSlot,
  activeLoadCount,
  createBusyTracker,
  type BusyTracker,
} from '@/core/loadGate';

/** Plafond d'attente des textures en vol à la restitution d'une place : un filet, jamais atteint par un navigateur sain. */
export const TEXTURE_SETTLE_CAP_MS = 20_000;

const DECODER_PATH = `${import.meta.env.BASE_URL}${DRACO_DECODER_DIR.replace(/^\//, '')}`;

/** Ce que les parties CONSERVÉES d'un modèle référencent encore : on n'y touche pas en libérant une partie retirée. */
interface CraftResources {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
  /** Les sources d'image : deux textures distinctes peuvent partager le même `ImageBitmap`. */
  sources: Set<unknown>;
}

function craftResourcesOf(root: THREE.Object3D): CraftResources {
  const out: CraftResources = {
    geometries: new Set(),
    materials: new Set(),
    textures: new Set(),
    sources: new Set(),
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    out.geometries.add(mesh.geometry);
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const m of materials) {
      out.materials.add(m);
      for (const value of Object.values(m))
        if (value && (value as THREE.Texture).isTexture) {
          const texture = value as THREE.Texture;
          out.textures.add(texture);
          out.sources.add(texture.source);
        }
    }
  });
  return out;
}

/**
 * Libère géométries, matériaux et textures sous `root` (un `ImageBitmap` est fermé avec sa texture).
 * `keep` : la racine de ce qui RESTE en service (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) ; une géométrie, un matériau,
 * une texture ou une image que cette racine référence encore n'est PAS libéré (glTF partage les ressources entre
 * nœuds : libérer celles d'un nœud retiré libérait celles d'une partie gardée, fermait son `ImageBitmap` et la laissait
 * sans image).
 */
export function disposeCraftObject(
  root: THREE.Object3D,
  keep?: THREE.Object3D
): void {
  const kept = keep ? craftResourcesOf(keep) : null;
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!kept?.geometries.has(mesh.geometry)) mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const m of materials) {
      for (const value of Object.values(m))
        if (value && (value as THREE.Texture).isTexture) {
          const texture = value as THREE.Texture;
          if (!kept?.textures.has(texture)) textures.add(texture);
        }
      if (!kept?.materials.has(m)) m.dispose();
    }
  });
  for (const t of textures) {
    const image = t.image as { close?: () => void } | undefined;
    t.dispose();
    // L'image n'est fermée que si aucune texture conservée ne partage sa source.
    if (!kept?.sources.has(t.source)) image?.close?.();
  }
}

/** Ce que `omitCraftNodes` a écarté, rangé sur la racine (`userData`) : l'inspection le lit pour confronter ses comptes. */
export interface CraftOmitted {
  nodes: string[];
  triangles: number;
}

const OMITTED_KEY = 'craftOmitted';

/** Les noeuds écartés de ce modèle au chargement, ou `null` quand rien ne l'a été. */
export function craftOmitted(root: THREE.Object3D): CraftOmitted | null {
  return (root.userData[OMITTED_KEY] as CraftOmitted | undefined) ?? null;
}

/**
 * Retire de la scène les noeuds que le registre déclare étrangers à l'engin (`CraftPresentation`) : ils sortent du
 * graphe (donc de la boîte englobante, du cadrage, des comptes et du rendu) et sont libérés. Un nom absent du fichier
 * est ignoré : c'est `registry/craft/craft.test.ts` qui confronte les noms au fichier, pas le navigateur d'un visiteur.
 */
export function omitCraftNodes(
  root: THREE.Object3D,
  names: readonly string[]
): CraftOmitted {
  const omitted: CraftOmitted = { nodes: [], triangles: 0 };
  for (const name of names) {
    const node = root.getObjectByName(name);
    if (!node || !node.parent) continue;
    omitted.triangles += countCraftGeometry(node).triangles;
    omitted.nodes.push(name);
    node.parent.remove(node);
    // Ce que les parties gardées référencent encore (géométrie, matériau, texture, image) n'est pas libéré.
    disposeCraftObject(node, root);
  }
  root.userData[OMITTED_KEY] = omitted;
  return omitted;
}

const PHYSICAL_METALNESS_KEY = 'craftPhysicalMetalness';

function eachStandardMaterial(
  root: THREE.Object3D,
  fn: (m: THREE.MeshStandardMaterial) => void
): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list)
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial)
        fn(m as THREE.MeshStandardMaterial);
  });
}

/**
 * Quatre fichiers de la NASA (LADEE, Spitzer, SOHO, SDO ; mesuré le 2026-12-31) portent des normales opposées au sens de leurs faces :
 * leur côté au Soleil y était noir, et l'autre éclairé. Une géométrie dont la plus grande part de l'aire est dans ce cas voit ses normales
 * retournées ; les autres ne sont pas touchées. Rend le nombre de géométries reprises.
 */
export function turnInwardNormals(root: THREE.Object3D): number {
  const seen = new Set<THREE.BufferGeometry>();
  let turned = 0;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  root.traverse((o) => {
    const geometry = (o as THREE.Mesh).isMesh
      ? (o as THREE.Mesh).geometry
      : null;
    if (!geometry || seen.has(geometry)) return;
    seen.add(geometry);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    if (!position || !normal) return;
    const index = geometry.index;
    const corner = (i: number): number => (index ? index.getX(i) : i);
    const corners = index?.count ?? position.count;
    // Un échantillon de faces suffit : c'est tout le fichier qui est à l'envers, pas une face.
    const stride = 3 * Math.max(1, Math.floor(corners / 3 / 500));
    let outward = 0;
    for (let i = 0; i + 2 < corners; i += stride) {
      a.fromBufferAttribute(position, corner(i));
      b.fromBufferAttribute(position, corner(i + 1)).sub(a);
      c.fromBufferAttribute(position, corner(i + 2)).sub(a);
      // Le produit vectoriel vaut deux fois l'aire : une grande face pèse plus qu'une petite.
      outward += b.cross(c).dot(n.fromBufferAttribute(normal, corner(i)));
    }
    if (outward >= 0) return;
    for (let i = 0; i < normal.count; i += 1)
      normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    normal.needsUpdate = true;
    turned += 1;
  });
  return turned;
}

/**
 * Sous la seule lumière du Soleil (scène astronomique, pas d'environnement), plafonne la `metalness` de chaque matériau
 * (`core/craftPresentation`, aide à la lecture NON physique, mesurée). La valeur du fichier est gardée sur le matériau
 * pour que `restorePhysicalMaterials` la rende ; appliquer deux fois est sans effet de plus.
 */
export function applySunOnlyMaterials(root: THREE.Object3D): void {
  eachStandardMaterial(root, (m) => {
    if (m.userData[PHYSICAL_METALNESS_KEY] === undefined)
      m.userData[PHYSICAL_METALNESS_KEY] = m.metalness;
    m.metalness = sunOnlyMetalness(
      m.userData[PHYSICAL_METALNESS_KEY] as number
    );
  });
}

/** Rend aux matériaux la `metalness` du fichier (l'inspection a son environnement : un métal y est un métal). */
export function restorePhysicalMaterials(root: THREE.Object3D): void {
  eachStandardMaterial(root, (m) => {
    const physical = m.userData[PHYSICAL_METALNESS_KEY] as number | undefined;
    if (physical === undefined) return;
    m.metalness = physical;
    delete m.userData[PHYSICAL_METALNESS_KEY];
  });
}

/**
 * ESTIMATION des octets qu'un modèle occupe : tampons de géométrie (attributs et indices) et textures décodées
 * (largeur x hauteur x 4 octets, plus un tiers pour les niveaux de détail). C'est une ESTIMATION faite sans pilote
 * (la rétention en a besoin pour son plafond, `core/craftRetention`), jamais une mesure de mémoire GPU : seule la
 * sonde `?debug-perf` (`core/gpuLedger`) lit ce que le pilote a alloué. Chaque tampon et chaque texture partagés
 * ne sont comptés qu'une fois.
 */
export function estimateCraftBytes(root: THREE.Object3D): number {
  const seen = new Set<unknown>();
  let total = 0;
  const count = (key: unknown, bytes: number): void => {
    if (seen.has(key)) return;
    seen.add(key);
    total += bytes;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    for (const attribute of Object.values(geometry.attributes)) {
      const array = (attribute as THREE.BufferAttribute).array;
      count(array, array.byteLength);
    }
    if (geometry.index)
      count(geometry.index.array, geometry.index.array.byteLength);
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const m of materials)
      for (const value of Object.values(m)) {
        const texture = value as THREE.Texture | null;
        if (!texture || !texture.isTexture) continue;
        const image = texture.image as {
          width?: number;
          height?: number;
        } | null;
        if (image?.width && image?.height)
          count(texture, Math.round(image.width * image.height * 4 * (4 / 3)));
      }
  });
  return total;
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

interface DracoInternals {
  decodeGeometry(
    buffer: ArrayBuffer,
    config: object
  ): Promise<THREE.BufferGeometry>;
  _getWorker(taskID: number, taskCost: number): Promise<unknown>;
}
const dracoProto = DRACOLoader.prototype as unknown as DracoInternals;

/**
 * Le décodeur Draco de three 0.176 dont `dispose()` TERMINE les tâches : celles en attente sont rejetées avec
 * `AbortedCraftLoad` (le `DRACOLoader` d'origine termine les workers sans régler leurs promesses), et un décodage demandé
 * ou un worker créé après `dispose()` est refusé puis terminé. Le reste est celui de three, inchangé.
 */
export class CancellableDracoLoader extends DRACOLoader {
  private disposed = false;
  private readonly pendingTasks = new Set<(reason: Error) => void>();

  decodeGeometry(
    buffer: ArrayBuffer,
    config: object
  ): Promise<THREE.BufferGeometry> {
    if (this.disposed) return Promise.reject(new AbortedCraftLoad());
    const inner = dracoProto.decodeGeometry.call(this, buffer, config);
    return new Promise((resolve, reject) => {
      this.pendingTasks.add(reject);
      inner.then(
        (geometry) => {
          this.pendingTasks.delete(reject);
          resolve(geometry);
        },
        (error: unknown) => {
          this.pendingTasks.delete(reject);
          reject(error);
        }
      );
    });
  }

  _getWorker(taskID: number, taskCost: number): Promise<unknown> {
    return dracoProto._getWorker.call(this, taskID, taskCost).then((worker) => {
      // `dispose()` est arrivé pendant le chargement du décodeur : le worker vient d'être créé, on le termine.
      if (this.disposed) {
        super.dispose();
        throw new AbortedCraftLoad();
      }
      return worker;
    });
  }

  dispose(): this {
    this.disposed = true;
    super.dispose();
    const reason = new AbortedCraftLoad();
    const pending = [...this.pendingTasks];
    this.pendingTasks.clear();
    for (const reject of pending) reject(reason);
    return this;
  }
}

/** Un `TextureLoader` qui compte ses lectures en vol (le navigateur ne sait pas les interrompre). */
function countingTextureLoader(
  manager: THREE.LoadingManager,
  tracker: BusyTracker
): THREE.TextureLoader {
  const loader = new THREE.TextureLoader(manager);
  const load = loader.load.bind(loader);
  loader.load = (url, onLoad, onProgress, onError) => {
    tracker.begin();
    return load(
      url,
      (texture) => {
        tracker.end();
        onLoad?.(texture);
      },
      onProgress,
      (error) => {
        tracker.end();
        onError?.(error);
      }
    );
  };
  return loader;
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

/** Les modèles dont la variante légère a échoué dans cette session : ils ne la retentent plus (repli borné à un essai). */
const leanBroken = new Set<string>();

/** Quel fichier a servi chaque chargement (les 40 derniers) : lu par les bancs et les tests, jamais par l'interface. */
export interface CraftVariantEvent {
  model: string;
  variant: 'lean' | 'compat';
  reason: string;
}
const variantEvents: CraftVariantEvent[] = [];
function recordVariant(
  model: string,
  variant: 'lean' | 'compat',
  reason: string
): void {
  variantEvents.push({ model, variant, reason });
  if (variantEvents.length > 40) variantEvents.shift();
}
export const craftVariantEvents = (): readonly CraftVariantEvent[] =>
  variantEvents;
/** Remet à zéro l'état de session (tests). */
export function resetCraftVariants(): void {
  leanBroken.clear();
  variantEvents.length = 0;
}

/** Lit un modèle d'engin. Le décodeur est créé pour ce chargement et terminé à son terme ou à son abandon. */
export function loadCraftModel(url: string): CraftLoad {
  const controller = new AbortController();
  let aborted = false;
  let settled = false;
  let draco: DRACOLoader | null = null;
  const textures = createBusyTracker();
  let rejectAbort: (reason: Error) => void = () => undefined;
  const abortion = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  // Évite un « unhandled rejection » si personne n'attend plus la promesse.
  abortion.catch(() => undefined);

  /** Lit, décode et prépare UN fichier. Le décodeur Draco est créé pour cette lecture et terminé à son terme. */
  const read = async (
    sourceUrl: string,
    webpDecodes: boolean
  ): Promise<THREE.Object3D> => {
    try {
      const response = await fetch(sourceUrl, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${sourceUrl}`);
      const data = await response.arrayBuffer();
      if (aborted) throw new AbortedCraftLoad();
      draco = new CancellableDracoLoader();
      draco.setDecoderPath(DECODER_PATH);
      draco.setDecoderConfig({ type: 'js' });
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      // Les textures embarquées passent par un `blob:`. L'`ImageBitmapLoader` que three choisit dans Chromium le LIT par
      // `fetch`, donc par `connect-src`, qui ne déclare pas `blob:` (mesuré sous la politique de production le
      // 2026-11-24 : six violations pour New Horizons). Le `TextureLoader` le lit par une balise image, donc par
      // `img-src`, qui l'autorise : c'est ce que three utilise déjà dans Safari et Firefox anciens.
      loader.register((parser) => {
        parser.textureLoader = countingTextureLoader(
          parser.options.manager,
          textures
        );
        return { name: 'GALAXY_blob_texture_loader' };
      });
      // Remplace l'extension WebP de three, qui ignore le repli PNG (voir `webpTexturePlugin`).
      loader.register(webpTexturePlugin(webpDecodes));
      // three AVALE les erreurs de texture (`loadTextureImage` rend `null`) : sans ce garde, un modèle sans sa texture serait accepté.
      const guard = createTextureGuard();
      loader.register(guard.plugin);
      const gltf = await loader.parseAsync(
        data,
        THREE.LoaderUtils.extractUrlBase(sourceUrl)
      );
      if (aborted) {
        disposeCraftObject(gltf.scene);
        throw new AbortedCraftLoad();
      }
      const missing = guard.missing();
      if (missing.length > 0) {
        // Rien n'est posé : ce que cette lecture a créé (géométries, matériaux, textures déjà décodées) est libéré, et seulement
        // cela, car chaque lecture a son parseur, sa scène et ses ressources ; l'erreur déclenche le repli, ou devient l'erreur finale.
        disposeCraftObject(gltf.scene);
        throw new MissingTexturesError(missing);
      }
      const { meshes } = countCraftGeometry(gltf.scene);
      if (meshes === 0) {
        disposeCraftObject(gltf.scene);
        throw new Error('glTF sans maillage');
      }
      // La présentation que le registre déclare pour CE fichier (noeuds étrangers à l'engin), puis les matériaux pour la
      // lumière du Soleil seule : l'inspection, qui a son environnement, rend les valeurs du fichier. La variante légère
      // garde les noeuds de l'original : la présentation se cherche par l'adresse de RÉFÉRENCE.
      const presentation = craftModelByUrl(url)?.presentation;
      if (presentation) omitCraftNodes(gltf.scene, presentation.omitNodes);
      turnInwardNormals(gltf.scene);
      applySunOnlyMaterials(gltf.scene);
      return gltf.scene;
    } finally {
      draco?.dispose();
      draco = null;
    }
  };

  const work = async (): Promise<THREE.Object3D> => {
    const release = await acquireLoadSlot(() => aborted);
    try {
      if (aborted) throw new AbortedCraftLoad();
      // UN seul fichier est demandé en fonctionnement normal : la variante légère si le navigateur décode réellement le
      // WebP et qu'elle n'a pas déjà échoué dans cette session, sinon le fichier de référence. Le sondage n'a lieu qu'ici,
      // au premier chargement d'un modèle (jamais au démarrage).
      const model = craftModelByUrl(url);
      // Deux questions SÉPARÉES. (1) Ce navigateur décode-t-il le WebP ? Elle se pose pour tout modèle dont l'original porte des
      // textures WebP (`model.webp`), que la variante légère soit publiée ou non : c'est elle qui choisit entre l'image WebP et
      // le repli PNG de l'original. Sondage paresseux et mémorisé, jamais pour un modèle sans texture WebP. (2) La variante
      // légère est-elle disponible (`model.lean`, scellée publiée) et permise (WebP décodé, pas déjà échouée) ?
      const webpDecodes =
        model?.webp || model?.lean ? (await webpSupport()).supported : true;
      const lean =
        model?.lean && webpDecodes && !leanBroken.has(model.id)
          ? model.lean
          : null;
      if (aborted) throw new AbortedCraftLoad();
      if (!lean) {
        recordVariant(
          model?.id ?? url,
          'compat',
          !model?.lean
            ? 'sans-variante'
            : webpDecodes
              ? 'variante-déjà-échouée'
              : 'webp-absent'
        );
        return await read(url, webpDecodes);
      }
      try {
        const object = await read(lean.url, true);
        recordVariant(model!.id, 'lean', 'ok');
        return object;
      } catch (error) {
        if (aborted || error instanceof AbortedCraftLoad) throw error;
        // Échec de la variante (fichier absent de l'origine, décodage, texture) : UN repli, sur le fichier de référence, puis la
        // variante n'est plus tentée dans cette session. Si le repli échoue aussi, son erreur est celle que l'appelant voit.
        leanBroken.add(model!.id);
        recordVariant(
          model!.id,
          'compat',
          `repli : ${String(error).slice(0, 120)}`
        );
        Logger.warn(
          `[craftLoader] variante légère de ${model!.id} refusée, repli sur le fichier de référence`,
          error
        );
        return await read(url, true);
      }
    } finally {
      settled = true;
      // La place ne se rend qu'une fois les décodages de textures, non interruptibles, réellement terminés.
      void textures.whenIdle(TEXTURE_SETTLE_CAP_MS).then(release);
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
