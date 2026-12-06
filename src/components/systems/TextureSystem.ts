/**
 * Chargement, cache et sélection de résolution (LOD) des textures.
 *
 * Singleton partagé par toute l'application : le cache et la déduplication des requêtes
 * en vol garantissent qu'un même fichier n'est jamais téléchargé ni décodé deux fois.
 * `getLODTexture` choisit la résolution selon la distance caméra (plafonnée sur mobile).
 */
import * as THREE from 'three';
import { hasDebugFlag } from '@/utils/debugFlags';
import { isDataTexture, isSingleChannel } from '@/core/textureColorSpace';
import { isSoftwareRenderer } from './rendererKind';
import type { CelestialBodyConfig, TextureQuality } from '@/types';
import type {
  PerformanceSettings,
  TextureDefaultSettings,
} from '@/config/engine';
import { allBodies, flattenBodies, texturePath } from '@/config/catalog';
import {
  assertSafeTexturePath,
  assertSafeTextureQuality,
} from '@/config/catalogValidation';
import { t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import Logger from '@/utils/Logger';

/** Données d'initialisation du TextureSystem (chemins, réglages par défaut, corps). */
export interface TextureQualityThreshold {
  distance: number;
  quality: string;
}

/**
 * Pixel size represented by the quality suffix used by the local texture assets.
 *
 * Exportée parce que le plancher d'approche (`core/surfaceApproach.ts`) se dérive de la
 * finesse de l'image affichée : cette table est la seule à savoir ce que vaut un suffixe,
 * et une seconde copie ailleurs serait la divergence habituelle.
 */
export const TEXTURE_QUALITY_PIXELS: Readonly<Record<string, number>> = {
  '1k': 1024,
  '2k': 2048,
  '4k': 4096,
  '8k': 8192,
};
function fitsMaxTextureSize(quality: string, maxTextureSize: number): boolean {
  return (
    (TEXTURE_QUALITY_PIXELS[quality] ?? Number.POSITIVE_INFINITY) <=
    maxTextureSize
  );
}
export function chooseTextureQuality(
  levels: readonly TextureQualityThreshold[],
  resolutions: readonly string[],
  normalizedDistance: number,
  maxTextureSize = Number.POSITIVE_INFINITY
): string {
  for (const level of levels) {
    if (
      normalizedDistance <= level.distance &&
      resolutions.includes(level.quality) &&
      fitsMaxTextureSize(level.quality, maxTextureSize)
    )
      return level.quality;
  }
  const supportedFallback = [...resolutions]
    .reverse()
    .find((quality) => fitsMaxTextureSize(quality, maxTextureSize));
  if (supportedFallback) return supportedFallback;
  return resolutions[resolutions.length - 1];
}

export interface TextureSystemConfig {
  basePath: string;
  defaultSettings: TextureDefaultSettings;
  bodies: Record<string, CelestialBodyConfig>;
  performance: PerformanceSettings;
}

/**
 * Singleton : une seule instance partagée par toute l'application.
 * Cela garantit qu'une même texture (ex. earthSurface_8k.jpg) n'est jamais
 * chargée deux fois, même si CelestialObject et updateLODTextures la demandent
 * simultanément — la Map `loadingPromises` déduplique les requêtes en vol.
 */
// Plafond souple du cache : au-delà, l'entrée la moins récemment consultée est retirée
// de la Map (LRU). On ne dispose() JAMAIS la texture évincée ici : un mesh peut encore la
// référencer via `material.map`. L'éviction ne fait donc que renoncer à la dédup pour
// l'entrée la plus froide — au pire un futur re-fetch réseau, jamais une texture GPU
// invalidée sous les pieds d'un matériau actif. Protège les sessions longues (visite de
// tout le catalogue en zoom max) contre une croissance mémoire sans borne du cache.
const MAX_CACHE_ENTRIES = 64;

/**
 * Une texture décodée HORS du fil principal (`createImageBitmap`), retournée au décodage pour
 * donner au GPU les mêmes octets que `TextureLoader` (cf. `TextureSystem.decodeOffThread`).
 * Exportée pour que la sonde `?debug-perf` compare CE chemin à l'ancien, même là où le rendu
 * logiciel le laisse inactif (`e2e/textureDecode.spec.ts`).
 */
export async function decodeTextureOffThread(
  path: string,
  signal?: AbortSignal
): Promise<THREE.Texture> {
  const response = await fetch(path, signal ? { signal } : undefined);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  // Annulé pendant la lecture du corps : on ne décode pas (GAL-TEXTURE-CANCELLATION-001).
  if (signal?.aborted) throw abortError();
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'default',
  });
  const texture = new THREE.Texture(bitmap);
  texture.flipY = false;
  // Une ImageBitmap tient sa mémoire hors du tas JavaScript : elle se ferme avec la texture.
  texture.addEventListener('dispose', () => bitmap.close());
  return texture;
}

/** Erreur d'une lecture annulée : jamais comptée comme un échec réseau. */
export function abortError(): Error {
  const error = new Error('Texture request aborted');
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Lecture ANNULABLE d'une texture pour le chemin sans décodage hors fil (rendu logiciel, Safari < 17) :
 * `fetch` (annulable) puis `TextureLoader` sur une URL d'objet. Même décodeur que l'ancien chemin, donc mêmes
 * octets (flipY, espace de couleur, mipmaps posés par l'appelant).
 */
async function loadViaBlobUrl(
  loader: THREE.TextureLoader,
  path: string,
  signal: AbortSignal
): Promise<THREE.Texture> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  if (signal.aborted) throw abortError();
  const url = URL.createObjectURL(blob);
  try {
    return await loader.loadAsync(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Un chargement partagé : son annulation n'a lieu que lorsque TOUS ses demandeurs ont renoncé. */
interface SharedLoad {
  controller: AbortController | null;
  /** Demandeurs sans signal : ils ne renoncent jamais, le chargement va donc à son terme. */
  permanent: number;
  /** Demandeurs avec signal encore intéressés. */
  signalled: number;
}

export class TextureSystem {
  static #instance: TextureSystem | undefined;

  private readonly textureLoader = new THREE.TextureLoader();

  /**
   * DÉCODER HORS DU FIL PRINCIPAL (lot 54). Par `TextureLoader`, une `<img>` est décodée au
   * téléversement, sur le fil principal : mesuré le 2026-10-17 sur une RTX 5070 Ti, la texture 8k
   * de la Terre y bloquait 244 ms (966 ms sous frein CPU × 4), contre 38 ms (108 ms) par
   * `createImageBitmap`, qui décode en parallèle. Les octets donnés au GPU sont les mêmes :
   * retournée au décodage (`imageOrientation: 'flipY'`, puis `flipY = false`), sans prémultiplier
   * l'alpha, avec la conversion de couleur par défaut du navigateur, exactement ce que faisait
   * l'ancien chemin. Safari avant 17 et Firefox avant 98 ignorent ces options (image à l'envers) :
   * ils gardent `TextureLoader`, la règle même du chargeur glTF de Three.js.
   *
   * EN RENDU MATÉRIEL SEULEMENT (`_decodesOffThread`). En rendu LOGICIEL (SwiftShader, celui de
   * la CI et des machines sans GPU), les fils de décodage concurrencent ceux qui rastérisent :
   * deux runs de CI SIMULTANÉS, à un détail près, ont rendu l'ancien chemin SAIN et le nouveau
   * NON SAIN (un shard rouge, des dizaines de réessais ; runs 39012234411 et 39012235825).
   */
  private readonly decodeOffThread = ((): boolean => {
    if (
      typeof createImageBitmap !== 'function' ||
      typeof navigator === 'undefined'
    )
      return false;
    // L'ancien chemin, à la demande : un A/B se mesure sur le MÊME build (`scripts/measure-perf.mjs`).
    if (hasDebugFlag('debug-decode-img')) return false;
    const ua = navigator.userAgent;
    const safari = /^((?!chrome|android).)*safari/i.test(ua)
      ? Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0)
      : null;
    const firefox = /Firefox\/(\d+)/.exec(ua);
    if (safari !== null && safari < 17) return false;
    if (firefox && Number(firefox[1]) < 98) return false;
    return true;
  })();

  /** Rendu matériel ? Lu une fois, au premier chargement après le branchement du moteur. */
  private _hardware: boolean | null = null;

  private _decodesOffThread(): boolean {
    if (!this.decodeOffThread || !this.renderer) return false;
    if (this._hardware === null)
      this._hardware = !isSoftwareRenderer(this.renderer);
    return this._hardware;
  }

  private _load(
    path: string,
    onLoad: (texture: THREE.Texture) => void,
    onError: (error: unknown) => void,
    signal?: AbortSignal
  ): void {
    if (signal) {
      // Transport annulable : le chargeur de textures de three n'expose aucun `AbortController`.
      if (this._decodesOffThread()) {
        decodeTextureOffThread(path, signal).then(onLoad, onError);
      } else {
        loadViaBlobUrl(this.textureLoader, path, signal).then(onLoad, onError);
      }
      return;
    }
    if (!this._decodesOffThread()) {
      this.textureLoader.load(path, onLoad, undefined, onError);
      return;
    }
    decodeTextureOffThread(path).then(onLoad, onError);
  }

  /**
   * Transport annulable disponible ? `AbortController` + `fetch` + `URL.createObjectURL`. Éteint par
   * `?texture-cancel-off` (A/B sur le MÊME build) ; sans lui, l'ancien comportement (requête non annulable).
   */
  private readonly cancellable = ((): boolean => {
    if (
      typeof AbortController === 'undefined' ||
      typeof fetch !== 'function' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    )
      return false;
    return !hasDebugFlag('texture-cancel-off');
  })();
  private readonly sharedLoads = new Map<string, SharedLoad>();
  private readonly config: TextureSystemConfig;
  private readonly cache = new Map<string, THREE.Texture>();

  /** Les textures en cache et leur chemin : lu par la sonde de performance (`?debug-perf`). */
  cachedEntries(): IterableIterator<[string, THREE.Texture]> {
    return this.cache.entries();
  }
  private readonly loadingPromises = new Map<string, Promise<THREE.Texture>>();
  private readonly _pendingListeners = new Set<(pending: number) => void>();

  // Renderer optionnel, branché après la création de la scène. Sert à uploader la texture
  // au GPU (initTexture) DÈS son décodage, hors de la boucle de rendu — sinon le premier
  // renderer.render() qui suit un changement de LOD paie l'upload synchrone (un pic de
  // frame-time = le micro-freeze ressenti au déplacement caméra). Absent avant le boot scène.
  private renderer: THREE.WebGLRenderer | null = null;
  // Limite materielle du contexte WebGL. Certains mobiles refusent les maps 4K alors que
  // le profil medium les autorise ; le LOD doit respecter la limite reelle du GPU.
  private maxTextureSize = Number.POSITIVE_INFINITY;

  // Table nom → config (satellites inclus), construite une fois — évite un scan linéaire à chaque LOD.
  private readonly _bodyByName: Map<string, CelestialBodyConfig>;

  // Niveaux de qualité triés par distance croissante, calculés une fois au démarrage
  // puis réutilisés à chaque sélection LOD (_chooseQuality).
  private readonly _sortedQuality: { distance: number; quality: string }[];

  private constructor(config: TextureSystemConfig) {
    this.config = config;
    this._bodyByName = flattenBodies({ bodies: config.bodies });
    this._sortedQuality = (
      Object.values(config.performance.textureQuality) as {
        distance: number;
        quality: string;
      }[]
    ).sort((a, b) => a.distance - b.distance);
    Logger.info('[TextureSystem] Instance created ✅');
  }

  static getInstance(config: TextureSystemConfig): TextureSystem {
    if (!TextureSystem.#instance) {
      TextureSystem.#instance = new TextureSystem(config);
    }
    return TextureSystem.#instance;
  }

  /**
   * Branche le renderer une fois la scène créée, pour uploader les textures au GPU hors
   * de la boucle de rendu (cf. champ `renderer`). Appelé par `SolarSystemApp` après
   * `SceneSystem.init()`. Idempotent.
   */
  setRenderer(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    this.maxTextureSize = renderer.capabilities.maxTextureSize;
  }

  /**
   * NOMBRE DE CHARGEMENTS EN VOL (ligne 44.3, 2026-10-02). Chacun se termine par un décodage et
   * un upload GPU synchrones (`initTexture`) : en rendu logiciel, celui des coureurs de CI, chaque
   * couche de la Terre au gros plan fige une image 2,5 à 5 s, une couche après l'autre, pendant
   * ~23 s après l'arrivée. `ui/textureLoadState.ts` publie ce nombre sur le canvas, et la suite
   * e2e attend qu'il retombe à zéro avant de déclarer le thread calme.
   */
  get pendingLoads(): number {
    return this.loadingPromises.size;
  }

  /** Abonne `listener` aux changements de `pendingLoads` ; rend la fonction de désabonnement. */
  onPendingLoadsChange(listener: (pending: number) => void): () => void {
    this._pendingListeners.add(listener);
    return () => this._pendingListeners.delete(listener);
  }

  private _notifyPending(): void {
    for (const listener of this._pendingListeners) listener(this.pendingLoads);
  }

  /**
   * Charge une texture (ou la renvoie depuis le cache). Si un chargement du même fichier
   * est déjà en cours, renvoie la promesse existante au lieu d'en lancer un second.
   */
  async loadTexture(
    relativePath: string,
    quality: TextureQuality | string,
    /** L'espace de couleur à téléverser : `NoColorSpace` pour une carte de données. */
    colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
    /** Un seul canal (R8) : cf. `core/textureColorSpace.ts`. */
    singleChannel = false,
    /**
     * Renoncer à ce chargement (GAL-TEXTURE-CANCELLATION-001). La requête n'est réellement annulée que si
     * TOUS ses demandeurs ont renoncé (déduplication) et qu'aucun n'est sans signal ; ce demandeur-ci
     * reçoit alors une `AbortError`, jamais une texture.
     */
    signal?: AbortSignal
  ): Promise<THREE.Texture> {
    assertSafeTexturePath(relativePath, 'TextureSystem asset path');
    assertSafeTextureQuality(String(quality), 'TextureSystem quality');
    const fullPath = `${this.config.basePath}${relativePath}_${quality}.jpg`;

    if (signal?.aborted) throw abortError();
    const cached = this.cache.get(fullPath);
    if (cached) {
      Logger.debug(`[TextureSystem] Cache hit: ${fullPath}`);
      // Bump vers la fin de la Map (le plus "chaud") : l'ordre d'itération sert de LRU.
      this.cache.delete(fullPath);
      this.cache.set(fullPath, cached);
      return cached;
    }

    // Si un chargement est déjà en cours pour ce chemin, on retourne la même promesse
    // plutôt que de démarrer un second fetch parallèle vers le même fichier.
    const existing = this.loadingPromises.get(fullPath);
    if (existing) return this._joinShared(fullPath, existing, signal);

    Logger.debug(`[TextureSystem] Loading: ${fullPath}`);

    const shared: SharedLoad = {
      controller:
        signal !== undefined && this.cancellable ? new AbortController() : null,
      permanent: signal === undefined ? 1 : 0,
      signalled: 0,
    };
    this.sharedLoads.set(fullPath, shared);
    const promise = new Promise<THREE.Texture>((resolve, reject) => {
      this._load(
        fullPath,
        (texture) => {
          Logger.success(`[TextureSystem] Loaded: ${fullPath}`);
          const settings = this.config.defaultSettings;
          (Object.keys(settings) as (keyof TextureDefaultSettings)[]).forEach(
            (key) => {
              (texture as unknown as Record<string, unknown>)[key] =
                settings[key];
            }
          );
          // AVANT le téléversement : il fixe le format de stockage (cf. `core/textureColorSpace.ts`).
          texture.colorSpace = colorSpace;
          if (singleChannel) texture.format = THREE.RedFormat;
          texture.needsUpdate = true;
          // Upload GPU immédiat, hors boucle de rendu : sans ça, le premier render()
          // après un changement de LOD paie l'upload synchrone (pic de frame-time =
          // micro-freeze au déplacement caméra). initTexture décode + transfère la
          // texture maintenant, pendant qu'on est déjà hors du chemin critique.
          try {
            this.renderer?.initTexture(texture);
          } catch {
            // Contexte WebGL indisponible/perdu : on laisse le rendu faire l'upload.
          }
          // Annulé pendant le décodage : la texture n'entre pas au cache, elle est libérée.
          if (this.sharedLoads.get(fullPath) !== shared) {
            texture.dispose();
            reject(abortError());
            return;
          }
          this.sharedLoads.delete(fullPath);
          this.cache.set(fullPath, texture);
          this._evictLeastRecentlyUsed();
          this.loadingPromises.delete(fullPath);
          this._notifyPending();
          resolve(texture);
        },
        (err) => {
          if (isAbortError(err)) {
            reject(err);
            return;
          }
          Logger.warn(`[TextureSystem] Failed: ${fullPath}`, err);
          if (this.sharedLoads.get(fullPath) === shared)
            this.sharedLoads.delete(fullPath);
          if (this.loadingPromises.get(fullPath) === promise)
            this.loadingPromises.delete(fullPath);
          this._notifyPending();
          reject(err);
        },
        shared.controller?.signal
      );
    });

    this.loadingPromises.set(fullPath, promise);
    this._notifyPending();
    return signal ? this._joinShared(fullPath, promise, signal) : promise;
  }

  /**
   * Un demandeur de plus sur un chargement partagé. Sans signal : permanent (le chargement ira à son terme).
   * Avec signal : il peut renoncer ; quand le dernier demandeur a renoncé et qu'aucun n'est permanent, la
   * requête est RÉELLEMENT annulée et son entrée retirée (un demandeur suivant relance une requête neuve).
   */
  private _joinShared(
    fullPath: string,
    promise: Promise<THREE.Texture>,
    signal: AbortSignal | undefined
  ): Promise<THREE.Texture> {
    const shared = this.sharedLoads.get(fullPath);
    if (!shared) return promise;
    if (!signal) {
      shared.permanent += 1;
      return promise;
    }
    if (signal.aborted) return Promise.reject(abortError());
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
          this.sharedLoads.get(fullPath) === shared
        ) {
          this.sharedLoads.delete(fullPath);
          this.loadingPromises.delete(fullPath);
          shared.controller?.abort();
          this._notifyPending();
        }
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (texture) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve(texture);
        },
        (error) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          reject(error);
        }
      );
    });
  }

  /**
   * Précharge uniquement une surface légère par corps prioritaire. Les couches secondaires
   * et les hautes résolutions arrivent ensuite via le LOD, sans bloquer le premier rendu.
   */
  async preloadCriticalTextures(
    progressCallback: (percent: number, msg: string) => void = () => {}
  ): Promise<void> {
    const lowQuality = this.config.performance.textureQuality.low.quality;
    const preloadTasks = allBodies({ bodies: this.config.bodies })
      .filter(({ config }) => config.loadPriority !== undefined)
      .sort((a, b) => a.config.loadPriority! - b.config.loadPriority!)
      .flatMap(({ name: bodyName, config }) => {
        const resolutions = config.textureResolutions.surface;
        if (!resolutions?.length) return [];
        const textureBasePath =
          config.textures?.surface ?? texturePath(bodyName, 'surface');
        const quality = resolutions.includes(lowQuality)
          ? lowQuality
          : resolutions[resolutions.length - 1];
        return [{ bodyName, textureBasePath, quality }];
      });
    const total = preloadTasks.length;
    let loaded = 0;

    Logger.info(
      '[TextureSystem] Preloading ' + total + ' lightweight surface textures'
    );
    if (total === 0) {
      progressCallback(1, t('loader.texturesDone'));
      return;
    }

    for (const { bodyName, textureBasePath, quality } of preloadTasks) {
      progressCallback(
        loaded / total,
        t('loader.loadingBody', { body: bodyDisplayName(bodyName) })
      );
      try {
        await this.loadTexture(textureBasePath, quality);
      } catch {
        Logger.warn(
          '[TextureSystem] Failed preload: ' + textureBasePath + '_' + quality
        );
      }
      loaded++;
      progressCallback(
        loaded / total,
        t('loader.loadingBody', { body: bodyDisplayName(bodyName) })
      );
    }

    progressCallback(1, t('loader.texturesDone'));
    Logger.success('[TextureSystem] Lightweight surface textures loaded');
  }

  async getRingLODTexture(
    textureBasePath: string,
    resolutions: TextureQuality[],
    normalizedDistance: number
  ): Promise<THREE.Texture> {
    const chosenQuality = this._chooseQuality(
      normalizedDistance,
      resolutions
    ) as TextureQuality;
    return this.loadTexture(textureBasePath, chosenQuality);
  }

  /**
   * Palier de qualité (`ultra`/`high`/…) que servirait la couche `surface` d'un corps à cette
   * distance normalisée — SANS rien charger. Sert au LOD à ne relancer un chargement que lorsque
   * le palier CHANGE réellement (cf. hystérésis dans CelestialObject), au lieu de recharger à
   * chaque petit déplacement caméra. Renvoie une chaîne opaque (quelconque marqueur de palier).
   */
  resolveSurfaceQuality(bodyName: string, distance: number): string | null {
    return this.resolveLayerQuality(bodyName, 'surface', distance);
  }

  /**
   * Le palier que servirait UNE couche à cette distance, sans rien charger. Le LOD compare ce palier
   * à celui qu'il a posé : il décide ainsi de remplacer, de garder ou de jeter une texture arrivée.
   */
  resolveLayerQuality(
    bodyName: string,
    textureKey: string,
    distance: number
  ): string | null {
    const resolutions =
      this._resolveBodyConfig(bodyName)?.textureResolutions[
        textureKey as keyof CelestialBodyConfig['textureResolutions']
      ];
    if (!resolutions?.length) return null;
    return this._chooseQuality(distance, resolutions);
  }

  /** Renvoie la texture d'un corps à la résolution adaptée à la distance caméra. */
  async getLODTexture(
    bodyName: string,
    textureKey: string,
    distance: number,
    signal?: AbortSignal
  ): Promise<THREE.Texture> {
    const bodyConfig = this._resolveBodyConfig(bodyName);
    if (!bodyConfig) throw new Error(`Unknown body: ${bodyName}`);

    const resolutions =
      bodyConfig.textureResolutions[
        textureKey as keyof typeof bodyConfig.textureResolutions
      ];
    if (!resolutions) {
      throw new Error(
        `Texture key "${textureKey}" not found for body "${bodyName}"`
      );
    }
    const textureBasePath =
      bodyConfig.textures?.[textureKey as keyof typeof bodyConfig.textures] ??
      texturePath(bodyName, textureKey);

    const chosenQuality = this._chooseQuality(distance, resolutions);
    Logger.debug(
      `[TextureSystem] LOD ${bodyName}:${textureKey} -> ${chosenQuality} (dist: ${distance.toFixed(1)})`
    );
    return this.loadTexture(
      textureBasePath,
      chosenQuality,
      isDataTexture(textureKey) ? THREE.NoColorSpace : THREE.SRGBColorSpace,
      isSingleChannel(textureKey),
      signal
    );
  }

  private _resolveBodyConfig(
    bodyName: string
  ): CelestialBodyConfig | undefined {
    return this._bodyByName.get(bodyName);
  }

  /** Retire l'entrée la plus froide (première de la Map) une fois le plafond dépassé. */
  private _evictLeastRecentlyUsed(): void {
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) break;
      Logger.debug(`[TextureSystem] LRU evict: ${oldestKey}`);
      // Pas de dispose() ici : voir le commentaire sur MAX_CACHE_ENTRIES.
      this.cache.delete(oldestKey);
    }
  }

  private _chooseQuality(distance: number, resolutions: string[]): string {
    return chooseTextureQuality(
      this._sortedQuality,
      resolutions,
      distance,
      this.maxTextureSize
    );
  }

  /**
   * Libère une variante devenue inutile après un changement de LOD.
   * Le cache appartient à TextureSystem : les meshes ne disposent jamais directement les textures.
   */
  releaseCachedTexture(texture: THREE.Texture): void {
    for (const [key, cached] of this.cache) {
      if (cached === texture) this.cache.delete(key);
    }
    texture.dispose();
  }

  dispose(): void {
    Logger.warn('[TextureSystem] Disposing textures cache...');
    this.cache.forEach((texture) => texture.dispose());
    this.cache.clear();
    this.loadingPromises.clear();
    for (const shared of this.sharedLoads.values()) shared.controller?.abort();
    this.sharedLoads.clear();
    // Réinitialise le singleton pour autoriser une nouvelle instance après dispose
    TextureSystem.#instance = undefined;
    Logger.success('[TextureSystem] Cleanup complete');
  }
}
