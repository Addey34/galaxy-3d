/**
 * LE CHARGEMENT ANNULABLE D'UNE TEXTURE (GAL-TEXTURE-CANCELLATION-001).
 *
 * Chargé À LA DEMANDE (`import()`) par `TextureSystem.getLODTexture` à la première requête portant un signal,
 * jamais au démarrage. Le chargeur de textures de three n'expose aucun `AbortController` : une requête lancée
 * ne s'annulait pas et une intention périmée gardait sa place (`MAX_LOD_RUNS_IN_FLIGHT`) jusqu'à l'arrivée
 * de ses octets. Ici une requête partagée n'est annulée que lorsque TOUS ses demandeurs ont renoncé et
 * qu'aucun n'est sans signal (déduplication ; un chargement sans signal qui la rejoint la rend permanente).
 *
 * Ce module refait le corps de `TextureSystem.loadTexture` pour les seules requêtes à signal ; une requête
 * sans signal garde son chemin d'origine, intact. Il lit l'état du système (cache, promesses en vol) par
 * `Internals` : mêmes structures, donc même déduplication et même cache.
 */
import * as THREE from 'three';
import Logger from '@/utils/Logger';
import { hasDebugFlag } from '@/utils/debugFlags';
import { decodeTextureOffThread } from './TextureSystem';
import type { TextureSystem } from './TextureSystem';

function abortError(): Error {
  const error = new Error('Texture request aborted');
  error.name = 'AbortError';
  return error;
}

/** Un chargement partagé. */
interface SharedLoad {
  controller: AbortController;
  /** Demandeurs sans signal : ils ne renoncent jamais. */
  permanent: number;
  /** Demandeurs avec signal encore intéressés. */
  signalled: number;
}

/** Ce que ce module lit du système (champs privés de `TextureSystem`, mêmes structures). */
interface Internals {
  config: {
    basePath: string;
    defaultSettings: Record<string, unknown>;
  };
  cache: Map<string, THREE.Texture>;
  loadingPromises: Map<string, Promise<THREE.Texture>>;
  renderer: THREE.WebGLRenderer | null;
  textureLoader: THREE.TextureLoader;
  cancelHooks: { join(path: string): void; abortAll(): void } | null;
  _decodesOffThread(): boolean;
  _evictLeastRecentlyUsed(): void;
  _notifyPending(): void;
  _load(
    path: string,
    onLoad: (texture: THREE.Texture) => void,
    onError: (error: unknown) => void,
    signal?: AbortSignal
  ): void;
}

const loads = new Map<string, SharedLoad>();

/** Les demandeurs d'un chargement partagé ; la requête est annulée quand le dernier signal renonce. */
function join(
  sys: Internals,
  path: string,
  promise: Promise<THREE.Texture>,
  signal: AbortSignal
): Promise<THREE.Texture> {
  const shared = loads.get(path);
  if (!shared) return promise;
  shared.signalled += 1;
  return new Promise<THREE.Texture>((resolve, reject) => {
    let settled = false;
    const onAbort = (): void => {
      if (settled) return;
      settled = true;
      shared.signalled -= 1;
      reject(abortError());
      if (
        shared.signalled <= 0 &&
        shared.permanent <= 0 &&
        loads.get(path) === shared
      ) {
        loads.delete(path);
        sys.loadingPromises.delete(path);
        shared.controller.abort();
        sys._notifyPending();
      }
    };
    signal.addEventListener('abort', onAbort, { once: true });
    const done = (settle: () => void): void => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      settle();
    };
    promise.then(
      (texture) => done(() => resolve(texture)),
      (error) => done(() => reject(error))
    );
  });
}

/**
 * Lecture annulable : décodage hors fil quand le système le fait déjà, sinon `fetch` puis `TextureLoader`
 * sur une URL d'objet (même décodeur que l'ancien chemin : flipY, mipmaps posés par l'appelant).
 */
async function read(
  sys: Internals,
  path: string,
  signal: AbortSignal
): Promise<THREE.Texture> {
  if (sys._decodesOffThread()) return decodeTextureOffThread(path, signal);
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  if (signal.aborted) throw abortError();
  const url = URL.createObjectURL(blob);
  try {
    return await sys.textureLoader.loadAsync(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Le transport annulable existe-t-il ici (API présentes, pas éteint par `?texture-cancel-off`) ? */
function available(): boolean {
  return (
    typeof AbortController !== 'undefined' &&
    typeof fetch === 'function' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function' &&
    !hasDebugFlag('texture-cancel-off')
  );
}

export function loadCancellable(
  system: TextureSystem,
  relativePath: string,
  quality: string,
  colorSpace: THREE.ColorSpace,
  singleChannel: boolean,
  signal: AbortSignal
): Promise<THREE.Texture> {
  const sys = system as unknown as Internals;
  if (!available())
    return system.loadTexture(relativePath, quality, colorSpace, singleChannel);
  if (signal.aborted) return Promise.reject(abortError());
  sys.cancelHooks ??= {
    // Un chargement SANS signal rejoint une requête annulable : elle devient permanente.
    join: (path) => {
      const shared = loads.get(path);
      if (shared) shared.permanent += 1;
    },
    abortAll: () => {
      for (const shared of loads.values()) shared.controller.abort();
      loads.clear();
    },
  };
  const fullPath = `${sys.config.basePath}${relativePath}_${quality}.jpg`;

  const cached = sys.cache.get(fullPath);
  if (cached) {
    // Le plus chaud de la Map (LRU), comme `loadTexture`.
    sys.cache.delete(fullPath);
    sys.cache.set(fullPath, cached);
    return Promise.resolve(cached);
  }
  const existing = sys.loadingPromises.get(fullPath);
  if (existing) return join(sys, fullPath, existing, signal);

  const shared: SharedLoad = {
    controller: new AbortController(),
    permanent: 0,
    signalled: 0,
  };
  loads.set(fullPath, shared);
  const promise = new Promise<THREE.Texture>((resolve, reject) => {
    read(sys, fullPath, shared.controller.signal).then(
      (texture) => {
        // Annulé pendant le décodage : la texture n'entre pas au cache, elle est libérée.
        if (loads.get(fullPath) !== shared) {
          texture.dispose();
          reject(abortError());
          return;
        }
        loads.delete(fullPath);
        Logger.success(`[TextureSystem] Loaded: ${fullPath}`);
        const settings = sys.config.defaultSettings;
        for (const key of Object.keys(settings))
          (texture as unknown as Record<string, unknown>)[key] = settings[key];
        // AVANT le téléversement : il fixe le format de stockage (cf. `core/textureColorSpace.ts`).
        texture.colorSpace = colorSpace;
        if (singleChannel) texture.format = THREE.RedFormat;
        texture.needsUpdate = true;
        try {
          sys.renderer?.initTexture(texture);
        } catch {
          // Contexte WebGL indisponible/perdu : le rendu fera l'upload.
        }
        sys.cache.set(fullPath, texture);
        sys._evictLeastRecentlyUsed();
        sys.loadingPromises.delete(fullPath);
        sys._notifyPending();
        resolve(texture);
      },
      (error: unknown) => {
        // Une lecture annulée n'est ni un échec ni journalisée, et ne touche pas l'entrée d'un successeur.
        if (error instanceof Error && error.name === 'AbortError')
          return reject(error);
        if (loads.get(fullPath) === shared) loads.delete(fullPath);
        Logger.warn(`[TextureSystem] Failed: ${fullPath}`, error);
        if (sys.loadingPromises.get(fullPath) === promise)
          sys.loadingPromises.delete(fullPath);
        sys._notifyPending();
        reject(error);
      }
    );
  });
  sys.loadingPromises.set(fullPath, promise);
  sys._notifyPending();
  return join(sys, fullPath, promise, signal);
}
