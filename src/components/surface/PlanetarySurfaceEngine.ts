/**
 * MOTEUR D'IMAGERIE DE SURFACE — le quadtree, le budget et les chargements annulables
 * (lot 9, phase 9C). Aucune hauteur : la phase 9D s'en charge, et le plan interdit d'employer
 * une image de relief comme géométrie.
 *
 * Il ne connaît AUCUN nom de corps, aucun gabarit et aucun niveau : tout vient de la fiche
 * (`config/surfaceTilesets.ts` → `src/registry/products/tilesets/*.json`). C'est le test de la
 * décision 3 du plan, que la phase 9E rejouera en ajoutant Mars par une fiche seule.
 *
 * Trois propriétés qui ne sont pas des détails :
 *
 *  - **il prend la caméra qu'on lui passe**, jamais `CameraSystem` : `AnimationSystem` n'appelle
 *    pas `CameraSystem.update()` pendant une session WebXR, et un moteur qui en dépendrait s'y
 *    figerait ;
 *  - **il annule ce qu'il a demandé** dès qu'un carreau sort du champ ou que la cible change
 *    (`AbortController`), parce qu'un vol d'approche traverse des dizaines de cadrages et que
 *    Trek ne publie aucune limite de débit ;
 *  - **éteint, il ne demande rien du tout** : `attach` n'est appelé que par la couche UI, et
 *    `detach` annule la file avant de détruire les carreaux.
 *
 * DEUX DÉFAUTS MESURÉS le 2026-09-21, corrigés ici, et tous deux invisibles à la relecture :
 *
 *  1. **une boucle de rétroaction entre le plancher d'approche et le niveau servi.** La finesse
 *     déclarée au corps venait du niveau COURAMMENT peint : les carreaux arrivent, le plancher
 *     descend, la caméra descend, le niveau monte, les carreaux du niveau précédent sont jetés,
 *     la finesse retombe à zéro, le plancher remonte et repousse la caméra. Mesuré : altitude
 *     alternant entre 128,0 et 32,0 km à chaque image, et 47 tuiles redemandées par seconde,
 *     indéfiniment. La finesse déclarée est donc celle du niveau MAXIMAL de la fiche, qui ne
 *     dépend d'aucune image : « jusqu'où puis-je descendre » est une propriété de la SOURCE,
 *     pas de l'image courante ;
 *  2. **le changement de niveau vidait tout d'un coup.** Le sol disparaissait le temps du
 *     rechargement, et chaque aller-retour de niveau redemandait la couverture entière. Les
 *     carreaux d'un autre niveau sont maintenant retirés SEULEMENT quand le nouveau niveau est
 *     complet.
 */
import type { AcquiredBasis } from '@/core/imageryProvenance';
import { tileToneRatio } from '@/config/tileGain';
import { shouldReveal } from '@/core/tileReveal';
import type { Figure } from '@/core/ellipsoid';
import type { OceanMatch } from '@/core/oceanMatch';
import { coverageEdges } from '@/core/coverageFeather';
import {
  STALE_CROSS_GRID_MAX_MS,
  keepStaleUnderMissing,
} from '@/core/staleCoverage';
import { parseRetryAfter, RATE_LIMIT_FLOOR_MS } from '@/core/fetchRetry';
import {
  loadDeadline,
  LoadTimeoutError,
  withDeadline,
} from '@/core/loadDeadline';
import { ProviderHealth, providerOf } from '@/core/providerHealth';
import {
  ancestorAt,
  coverageIndex,
  coarseGroup,
  fallbackAncestors,
} from '@/core/tileFallback';
import * as THREE from 'three';

import {
  groundResolutionKm,
  oversamplingFactor,
  pyramidWidthPx,
  tileBounds,
  type TileBounds,
  tileIndexAt,
  tileMatrix,
  type TileIndex,
  type TileMatrixShape,
} from '@/core/tilePyramid';
import {
  selectTiles,
  tileBudgetForSize,
  type TileView,
} from '@/core/tileSelection';
import { geographicToLocalDirection } from '@/core/frames';
import { mercatorTileUrl, tileUrl, type TileService } from '@/core/tileUrl';
import { mercatorPieces } from '@/core/webMercator';
import { regionalTint, TONE_CELL_BASE_PX } from '@/core/toneMatch';
import {
  baseTones,
  composeMercator,
  isWhiteSomewhere,
  tinted,
  toneMatched,
} from './regionalImage';
import {
  maxLevelFor,
  finestRegional,
  servingRegional,
  regionalMaxLevel,
  regionalServedLevel,
  baseCrop,
  servedByRegion,
  type RegionalSource,
} from '@/core/regionalImagery';
import { screenPixelsPerKm } from '@/core/surfaceApproach';
import {
  areaNameUnder,
  heightTileFor,
  heightWindow,
  patchSegments,
  sameGrid,
  type HeightCoverageEntry,
} from '@/core/heightPyramid';
import {
  decodeHeightTile,
  heightMetresAt,
  type HeightTile,
} from '@/core/heightTile';
import type { PatchHeights } from '@/core/tilePatch';
import type { SurfaceTileset } from '@/config/surfaceTilesets';
import {
  heightTilePath,
  type HeightManifest,
  type SurfaceHeightSet,
} from '@/config/surfaceHeights';
import Logger from '@/utils/Logger';
import {
  TILE_ENGINE_ENTER_RADII,
  TILE_ENGINE_EXIT_RADII,
} from '@/core/layerDistances';
import { prefersReducedMotion } from '@/utils/reducedMotion';

import { tileTone } from './tileTone';
import { SurfaceTile } from './SurfaceTile';
import { hasDebugFlag } from '@/utils/debugFlags';
import { isTileRetryPending } from '@/core/tileRetry';
import { coverageAt, type CoverageState } from '@/core/heightCoverageMask';

/** Ce que le moteur demande d'un corps. Plus petit qu'un `CelestialObject`, et c'est écrit. */
export interface SurfaceHost {
  readonly name: string;
  /** Rayon LOCAL des couches, avant le facteur d'échelle de scène. */
  readonly layerRadius: number;
  /**
   * L'ellipsoïde publié du corps (`core/ellipsoid`), ou `null` pour une sphère. Un carreau sans
   * hauteurs s'y pose ; l'enveloppe abaissée sous le relief en tient compte.
   */
  readonly figure?: Figure | null;
  readonly group: THREE.Object3D;
  attachSpinningChild(object: THREE.Object3D): void;
  /**
   * Un matériau pour UN carreau. `tile` dit lequel (indice et grille) : le sol n'en a pas besoin, une
   * couche qui échantillonne une carte mondiale (le masque d'eau des nuages) en tire l'emprise du carreau.
   */
  createSurfaceOverlayMaterial(
    oceanMatch?: OceanMatch,
    tile?: { index: TileIndex; shape: TileMatrixShape }
  ): THREE.Material;
  /** Le corps a-t-il un masque d'eau (la carte `spec` de sa surface) ? */
  hasOceanMask?(): boolean;
  releaseSurfaceOverlayMaterial(material: THREE.Material): void;
  worldPointToGeographic(worldPoint: THREE.Vector3): {
    latitudeDeg: number;
    longitudeDeg: number;
  };
  setStreamedImageryWidth(widthPx: number): boolean;
  /** Finesse de la texture LIVRÉE du corps, en pixels sur 360°. */
  shippedSurfaceWidthPx(): number;
  /**
   * Met la sphère LIVRÉE du corps à une fraction de son rayon, ou la rétablit (1).
   *
   * C'est ce qui permet au relief de se voir : les hauteurs sont rapportées au rayon de
   * référence du modèle d'élévation, et la moitié de la Lune est SOUS ce rayon (les mers
   * descendent à 2 ou 3 km en dessous, le minimum mesuré est à 9,1 km). La sphère livrée
   * masquerait donc tous les fonds. On la descend au minimum MESURÉ du jeu de hauteurs :
   * elle reste une borne inférieure de la surface réelle, elle ne montre jamais rien que la
   * donnée ne porte pas, et elle est rétablie dès que le relief se retire.
   */
  setSurfaceShellScale(factor: number): void;
  /**
   * Rayon du sol MESURÉ sous la visée, en km, ou `null` (lot 48) : la caméra en tient compte pour
   * ne jamais passer sous le relief. Optionnel : un hôte d'essai peut l'ignorer.
   */
  setMeasuredGroundRadiusKm?(km: number | null): void;
  /** La clarté de l'image sous la visée (`tileTone`), lue seulement pour un monde sans air (`airless`). */
  setGroundTone?(tone: number | null): void;
  readonly airless?: boolean;
  /**
   * OBSERVÉE AUSSI DE L'INTÉRIEUR (GAL-EARTH-ATMOSPHERE-003) : une coque posée AU-DESSUS d'un sol (les
   * nuages) se voit encore quand la caméra passe dessous. L'hôte rend alors le rayon de ce sol en rapport
   * au rayon RENDU de la coque (moins de 1) ; le moteur continue de sélectionner tant que la caméra est
   * au-dessus de ce sol, avec l'horizon du sol vu de l'intérieur. Absent (le sol, tous les corps) : rien
   * ne change, la caméra sous la sphère servie détache tout.
   */
  interiorGroundRatio?(): number;
}

/** Un jeu de hauteurs prêt à l'emploi : la fiche, et son manifeste déjà lu. */
export interface AttachedHeights {
  set: SurfaceHeightSet;
  manifest: HeightManifest;
}

/**
 * UN MORCEAU DE SOL QUE LE MOTEUR NE PEINT PAS LUI-MÊME (lot 10) : une calotte polaire, sur sa propre grille. Le moteur n'y peint
 * rien tant qu'elle est posée, et lit d'elle le sol sous la visée et la finesse qu'elle montre.
 */
export interface GroundPatch {
  /** Cette emprise est-elle entièrement sous le morceau posé ? Le moteur n'y garde que le carreau du nadir. */
  covers(bounds: TileBounds): boolean;
  /** Rayon du sol à cet endroit, en km ; `null` hors du morceau. */
  groundRadiusKm(centre: {
    latitudeDeg: number;
    longitudeDeg: number;
  }): number | null;
  /** Finesse montrée sous la visée, en pixels sur 360° ; 0 quand la visée est ailleurs. */
  readonly widthPx: number;
}

/** Ce que la mesure du relief lit du moteur (`heightSource`) : le jeu attaché et la lecture de ses tuiles. */
export interface HeightMeasureSource {
  setId: string;
  title: string;
  credit: string;
  acquired: { from: number; to: number };
  model: HeightManifest;
  tile(index: TileIndex): Promise<HeightTile | null>;
  peek(index: TileIndex): HeightTile | undefined;
  isCurrent(): boolean;
  /**
   * L'IDENTITÉ de cet attachement de relief : le signal du jeton d'annulation que le moteur remplace à chaque
   * changement de relief et au détachement (et abandonne alors). Le même objet tant que le relief est le même ;
   * `heightSource()` construit une façade neuve à chaque appel, donc ce sont ces identités qu'on compare, jamais
   * les façades. Il s'abandonne au moment du changement : on peut s'en faire prévenir.
   */
  attachment: AbortSignal;
}

/** Budget d'un profil de qualité : « ne pas charger » vaut mieux que « charger puis optimiser ». */
export interface TileBudget {
  /** Carreaux du niveau courant affichés au plus. */
  maxTiles: number;
  /** Requêtes simultanées vers le service. */
  maxConcurrentLoads: number;
}

/** Ce que le bandeau de provenance affiche, et ce que l'e2e mesure. */
export interface SurfaceImageryState {
  body: string;
  tilesetId: string;
  title: string;
  mission: string;
  instrument: string;
  credit: string;
  /** Niveau réellement servi. */
  level: number;
  /** Finesse servie, en mètres par pixel au sol à l'équateur. */
  groundResolutionM: number;
  /** Largeur de la mosaïque à ce niveau, en pixels sur 360°. */
  widthPx: number;
  /** > 1 : le niveau agrandit la mosaïque publiée. */
  oversampling: number;
  /** Carreaux demandés et carreaux effectivement peints, au niveau courant. */
  requested: number;
  painted: number;
  /** Carreaux posés TOUS niveaux confondus : plus grand que `painted` pendant un changement. */
  attached: number;
  /** Intervalle décrit par la mosaïque. */
  acquired: { from: number; to: number };
  /** Nature de l'intervalle : `null` = celui que la source déclare (cas général). */
  acquiredBasis: AcquiredBasis | null;
  /** Résolution effective déclarée par la fiche, ou `null` (rien de plus que l'échantillonnage). */
  effectiveResolution: 'varies-gap-filled' | null;
  /** Jour d'une couche datée (`AAAA-MM-JJ`), ou `null` pour une mosaïque. */
  day: string | null;
  publishedPixelsPerDegree: number;
  /** Relief RÉELLEMENT posé sous les carreaux peints, ou `null` s'il n'y en a pas. */
  relief: SurfaceReliefState | null;
  /** Année d'une édition annuelle (lot 50), ou `null`. */
  edition: number | null;
  /** L'océan de la mosaïque est-il ramené à celui de la base ? Le bandeau le dit (retouche). */
  oceanMatched: boolean;
  /** La couleur de cette photo grise vient-elle de la carte générale (`core/toneMatch`) ? Le bandeau le dit. */
  tintFromBase: boolean;
  /** L'absence de mesure laisse-t-elle voir le globe (`core/missingData`) ? Le bandeau le dit : ce n'est pas l'image du jour. */
  gapsShowBase: boolean;
  /**
   * L'édition COMPARÉE, peinte à gauche du rideau (lot 50, pas 2), ou `null` sans rideau. Son
   * attribution est exigée au même titre que celle de l'édition principale.
   */
  compare: SurfaceCompareState | null;
  /**
   * Les AUTRES jeux visibles en même temps que celui que le titre nomme (l'ancien jour encore à l'écran sous la
   * mosaïque, la base autour d'une orthophoto) : leur nom, leur date et leur crédit sont dus comme les siens.
   */
  others: readonly SurfaceSourceState[];
}

/** Un jeu visible à côté de celui du titre. */
export interface SurfaceSourceState {
  tilesetId: string;
  title: string;
  credit: string;
  acquired: { from: number; to: number };
  acquiredBasis: AcquiredBasis | null;
  day: string | null;
}

/** Ce que le bandeau et le rideau disent de l'édition comparée. */
interface SurfaceCompareState {
  tilesetId: string;
  title: string;
  credit: string;
  acquired: { from: number; to: number };
  edition: number | null;
}

/** Ce que le bandeau dit du relief, quand il y en a un sous les carreaux peints. */
export interface SurfaceReliefState {
  setId: string;
  title: string;
  credit: string;
  /** Niveau de hauteurs servi (le plus fin employé par les carreaux peints). */
  level: number;
  /** Finesse des hauteurs servies, en mètres au sol à l'équateur. */
  groundResolutionM: number;
  /** Nom publié de l'aire, quand le relief vient d'une aire nommée. */
  areaName: string | null;
  /** Part comblée faute de mesure, déclarée par le manifeste pour cette entrée (`null` : tout est mesuré). */
  filledFraction: number | null;
  /**
   * Couverture d'un relief partiellement mesuré (Pluton, Charon : une grille globale n'est pas une couverture
   * complète) : les parts du globe, et ce que le sol est SOUS LA VISÉE (`null` : tout le globe est mesuré).
   */
  measurement: {
    measuredFraction: number;
    edgeFraction: number;
    noneFraction: number;
    transitionKm: number;
    here: CoverageState;
  } | null;
  /** Intervalle d'acquisition du modèle d'élévation, et sa nature quand la fiche la déclare. */
  acquired: { from: number; to: number };
  acquiredBasis: AcquiredBasis | null;
  /**
   * Altitude MESURÉE du sol sous la caméra, en mètres au-dessus du rayon de référence, ou
   * `null` si la tuile qui la porte n'est pas encore là.
   *
   * Ce n'est pas une décoration : le plancher d'approche est une altitude au-dessus du RAYON DE
   * RÉFÉRENCE, pas au-dessus du sol. Au-dessus d'un massif, la caméra descend donc plus près du
   * sol que le plancher ne le laisse croire, et `?debug-surface` doit pouvoir le dire.
   */
  groundElevationM: number | null;
}

/**
 * Segments du maillage d'un carreau PORTANT DU RELIEF. 32 par côté, soit 2 048 triangles par
 * carreau et 131 072 pour une couverture de 64 : les sommets tombent alors exactement sur des
 * échantillons de hauteur (division par puissance de deux), donc deux carreaux voisins gardent
 * le même bord et aucune hauteur n'est interpolée. En donner plus aux carreaux accidentés (jusqu'à 128)
 * n'a rien changé à l'écran, à Grenoble comme à Innsbruck (essayé le 2026-12-30) : la limite est la donnée.
 */
const MAX_TILE_SEGMENTS = 32;

/**
 * Tuiles de hauteurs gardées en mémoire au plus. Une vue en emploie de une à quatre (une tuile
 * de socle couvre 256 carreaux du niveau 8), et chacune pèse 132 Ko : 32 plafonnent le cache à
 * environ 4 Mo tout en couvrant largement les allers-retours d'une descente.
 */
const MAX_CACHED_HEIGHT_TILES = 32;
/** Cadence à laquelle les carreaux posés plats redemandent leurs hauteurs (le retard par tuile reste le sien). */
const FLAT_RETRY_CHECK_MS = 1000;

/** Récupération d'une tuile : isolée pour que les tests puissent la remplacer. */
/** Une imagerie régionale branchée sur le corps : sa fiche et sa couverture. */
export interface RegionalBinding {
  readonly tileset: SurfaceTileset;
  readonly source: RegionalSource;
}

export type TileFetcher = (
  url: string,
  signal: AbortSignal,
  /** À appeler quand la réponse commence à arriver : le délai du corps et du décodage part de là. */
  onHeaders?: () => void
) => Promise<ImageBitmap>;

/** Récupération d'une tuile de hauteurs : isolée pour la même raison. */
export type HeightFetcher = (
  url: string,
  signal: AbortSignal,
  onHeaders?: () => void
) => Promise<ArrayBuffer>;

/**
 * Une tuile que le service refuse : le code HTTP est PORTÉ, parce qu'un 404 d'une imagerie
 * régionale veut dire « la mosaïque n'a rien ici » (Trek, hors de son emprise de données), ce qui
 * se traite par le repli sur la base, alors qu'un 429 ou un 5xx se redemande.
 */
export class TileHttpError extends Error {
  constructor(
    readonly status: number,
    url: string,
    /** Le `Retry-After` de la réponse, quand il est lisible (`core/fetchRetry`). */
    readonly retryAfterMs: number | null = null
  ) {
    super(`tuile ${status} : ${url}`);
    this.name = 'TileHttpError';
  }
}

/** Y a-t-il un pixel non opaque dans cette image ? Un trou de la mosaïque, jamais une surface. */
export type TileHoleDetector = (bitmap: ImageBitmap) => boolean;

/** Un contexte 2D capable de relire les pixels d'une image : hors écran si possible, sinon un canevas du document. */
type PixelReader = {
  draw(bitmap: ImageBitmap): void;
  alpha(width: number, height: number): Uint8ClampedArray;
};

function pixelReader(width: number, height: number): PixelReader | null {
  let context:
    OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;
  if (typeof OffscreenCanvas !== 'undefined') {
    context = new OffscreenCanvas(width, height).getContext('2d', {
      willReadFrequently: true,
    });
  } else if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    context = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!context) return null;
  const ctx = context;
  return {
    draw: (bitmap) => ctx.drawImage(bitmap, 0, 0),
    alpha: (w, h) => ctx.getImageData(0, 0, w, h).data,
  };
}

/** Un pixel non opaque dans ces octets RGBA ? (testé sur de vrais octets, pas sur un double) */
export function rgbaHasHoles(data: ArrayLike<number>): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true;
  return false;
}

/**
 * Détecteur par défaut : une copie de la tuile sur un canevas, dont le canal alpha est lu en
 * entier. Sans `OffscreenCanvas`, un canevas du document ; sans aucun contexte 2D ou si la lecture
 * échoue, AUCUN trou n'est signalé (le 404 reste traité, la limite est écrite dans l'architecture).
 */
export const defaultHoleDetector: TileHoleDetector = (bitmap) => {
  try {
    const reader = pixelReader(bitmap.width, bitmap.height);
    if (!reader) return false;
    reader.draw(bitmap);
    return rgbaHasHoles(reader.alpha(bitmap.width, bitmap.height));
  } catch {
    return false;
  }
};

/** Une grille de teintes pèse 49 ko (64 x 64 cases) ; une vue proche du sol en croise une vingtaine, et leurs voisines. */
const MAX_BASE_TONES = 96;

/** Un manque d'imagerie régionale : la tuile se montre avec l'image de la base. */
class RegionalMiss extends Error {}

function httpError(response: Response, url: string): TileHttpError {
  return new TileHttpError(
    response.status,
    url,
    parseRetryAfter(response.headers?.get?.('retry-after'), Date.now())
  );
}

export const defaultFetcher: TileFetcher = async (url, signal, onHeaders) => {
  const response = await fetch(url, {
    signal,
    mode: 'cors',
    credentials: 'omit',
  });
  onHeaders?.();
  if (!response.ok) {
    throw httpError(response, url);
  }
  // `imageOrientation: 'flipY'` n'est PAS cosmétique : Three.js ignore `Texture.flipY` pour un
  // ImageBitmap (l'orientation doit être décidée à la création, pas à l'envoi au GPU). Sans
  // cela le carreau afficherait son image tête en bas, donc le mauvais hémisphère, sans la
  // moindre erreur.
  return createImageBitmap(await response.blob(), {
    imageOrientation: 'flipY',
  });
};

const defaultHeightFetcher: HeightFetcher = async (url, signal, onHeaders) => {
  const response = await fetch(url, { signal, credentials: 'omit' });
  onHeaders?.();
  if (!response.ok) {
    throw httpError(response, url);
  }
  return response.arrayBuffer();
};

/** Délai entre deux relèvements du plancher d'approche à la sortie d'une couverture régionale. */
const FLOOR_DECAY_MS = 600;

/**
 * Borne dure de la couverture de secours d'une AUTRE grille (`core/staleCoverage.ts`) : pour un changement de jour
 * sur la même grille l'ancienne image ressemble à la nouvelle et peut attendre aussi longtemps qu'il faut ; entre
 * deux sources elle ne lui ressemble pas. Elle ne part plus au bout de 2,5 s sous une feuille qui TARDE (une
 * latence n'est pas une absence) : seulement sous une feuille dont l'absence est AVÉRÉE, ou à cette borne.
 */
const STALE_CROSS_GRID_MS = STALE_CROSS_GRID_MAX_MS;

/** Carreaux en échec gardés en mémoire (le plus ancien est oublié au-delà) : borne la Map. */
const MAX_TRACKED_FAILURES = 2048;

export class PlanetarySurfaceEngine {
  private _host: SurfaceHost | null = null;
  private _tileset: SurfaceTileset | null = null;
  /**
   * L'imagerie RÉGIONALE du corps (lot 53, pas 4), plus fine que la base dans sa seule
   * couverture : elle sert les niveaux au-delà de la base (`core/regionalImagery.ts`). Ignorée
   * pendant une comparaison, dont les deux images doivent rester de la même source.
   */
  private _regionals: readonly RegionalBinding[] = [];
  /**
   * Carreaux que l'imagerie régionale n'a PAS pu servir (404 du service, ou un pixel non opaque :
   * un trou de la mosaïque, qui serait peint en noir) : ils montrent l'image de la base. Une
   * mosaïque de Trek est un rectangle de données qui peut avoir des trous à l'intérieur (mesuré sur
   * le Mars d'Olympus Mons). Vidé avec les échecs, à chaque changement de corps ou de jeu.
   */
  private readonly _unserved = new Set<string>();
  /** Couleurs moyennes des images de base déjà lues, par tuile (`core/toneMatch`). */
  private readonly _baseTones = new Map<string, Float32Array>();
  /**
   * CE QUE CHAQUE CARREAU MONTRE VRAIMENT : la source régionale qui l'a servi (ou la base) et le
   * niveau de la DONNÉE, qui n'est pas celui du carreau : un carreau de niveau 13 dont la région a
   * répondu 404 montre un morceau de l'image du niveau 8 de la base (`baseCrop`). Le bandeau et le
   * plancher d'approche lisent cela, jamais le niveau de la sélection (GAL-IMMERSION-003B).
   */
  private readonly _served = new WeakMap<
    SurfaceTile,
    {
      regional: RegionalBinding | null;
      dataLevel: number;
      /** Le jeu dont l'image est posée sur le carreau (une région : sa fiche, sur la grille de la base). */
      tileset: SurfaceTileset;
    }
  >();
  /** Silences et `Retry-After` de chaque hôte de tuiles : survit aux changements de corps et de jeu. */
  private readonly _health = new ProviderHealth();
  /** L'hôte de chaque chargement en vol, pour compter ses places. */
  private readonly _providerOfLoad = new WeakMap<AbortController, string>();
  /** Ce qui était visible au dernier calcul des recouvrements : rien à refaire tant que c'est pareil. */
  private _coverSignature = '';
  /** Niveau de finesse que le plancher d'approche a déclaré au corps (jamais subi à la baisse d'un coup). */
  private _floorLevel = 0;
  private _floorDecayAtMs = 0;
  private _radiusKm = 0;
  /**
   * GÉNÉRATION des carreaux d'imagerie (lot 48). Elle change quand le jeu attaché change sur le
   * MÊME corps, typiquement le jour d'une couche datée : les carreaux de la génération
   * précédente restent peints jusqu'à ce que la nouvelle couvre le champ, comme lors d'un
   * changement de niveau, au lieu de laisser le sol disparaître à chaque jour.
   */
  private _generation = 0;
  /** Jeu des carreaux de la génération précédente encore peints, ou `null`. */
  private _staleTileset: SurfaceTileset | null = null;
  /** Instant (`performance.now`) après lequel la génération précédente est jetée, ou `Infinity`. */
  private _staleDeadlineMs = Number.POSITIVE_INFINITY;
  /**
   * Édition COMPARÉE (rideau avant/après, lot 50) : chaque carreau porte aussi son image, sur la
   * même grille. Elle fait partie de la génération : la changer en ouvre une nouvelle.
   */
  private _compare: SurfaceTileset | null = null;
  private _staleCompare: SurfaceTileset | null = null;

  private readonly _tiles = new Map<string, SurfaceTile>();
  private readonly _fallbackLevels: number;
  private readonly _groupReveal: boolean;
  /**
   * Feuilles voulues ABSENTES mais couvertes par un carreau plus grossier du jeu courant, posé et franc : ce
   * sol est PEINT et le bandeau le compte. Sans cela un ancêtre de repli, qui cesse d'être voulu dès qu'il
   * couvre ses feuilles, restait à l'écran sans que le bandeau apparaisse avant la première feuille (CI de
   * `main` après #588 : bandeau absent 30 s sur un processeur lent).
   */
  private _leavesUnderAncestor = 0;
  /** Carreaux en fondu d'entrée : évite de parcourir `_tiles` à chaque image au repos. */
  private _fadingTiles = 0;
  /** Carreaux posés mais retenus, révélés ensemble (`core/tileReveal.ts`). */
  private readonly _held = new Set<SurfaceTile>();
  private _heldSinceMs: number | null = null;
  /** Carreaux voulus pas encore posés, à la dernière passe de `update`. */
  private _missing = 0;
  private readonly _pending = new Map<string, AbortController>();
  private readonly _queue: TileIndex[] = [];
  /**
   * Carreaux dont le chargement a échoué : instant du dernier échec (`performance.now()`) et
   * nombre d'échecs CONSÉCUTIFS. Un échec passager (limite de débit d'un service, coupure) ne doit
   * pas laisser un trou définitif où la texture de loin reste visible de près : la tuile est
   * redemandée, après un retard qui double à chaque échec jusqu'à un plafond (`core/tileRetry.ts`).
   * Un succès (carreau posé ou retenu) ou un changement de corps ou de jeu remettent le compte à
   * zéro ; le retour du réseau ne remet à zéro que l'ÉCHÉANCE (`retryFailedNow`), le compte reste.
   */
  private readonly _failed = new Map<
    string,
    {
      at: number;
      failures: number;
      confirmed: boolean;
      /** Parmi les échecs, les échéances sans réponse. */
      silences: number;
      /** Jamais avant cet instant (`Retry-After`). */
      holdUntil: number;
    }
  >();

  private _state: SurfaceImageryState | null = null;

  /** Jeu de hauteurs attaché, s'il y en a un pour ce corps. */
  private _heights: AttachedHeights | null = null;
  /** Clé de cet exemplaire dans `window.__surfaceRetained` : la coque de nuages a son propre moteur. */
  private readonly _probeKey = `engine-${engineSequence++}`;

  /**
   * Mesure seulement (`?debug-surface`) : par cellule de la grille courante, le meilleur niveau déjà MONTRÉ
   * (carreau franc), pour compter les cellules qui retombent sous lui (GAL-SURFACE-MONOTONIC-LOD-001).
   */
  private readonly _bestShown = new Map<string, number>();
  private _bestShownPrefix = '';
  private readonly _heightTiles = new Map<string, HeightTile>();
  private readonly _heightPending = new Map<string, Promise<HeightTile>>();
  /** Les tuiles de hauteurs en échec : l'instant et le compte, pour un retard qui double (`core/tileRetry`). */
  private readonly _heightFailed = new Map<
    string,
    { at: number; failures: number; silences: number; holdUntil: number }
  >();
  /** Vrai une fois la caméra entrée : la frontière de SORTIE est alors plus lointaine (hystérésis). */
  private _engaged = false;
  /**
   * Les tuiles de hauteurs sont PARTAGÉES par des dizaines de carreaux d'imagerie (une tuile de
   * socle couvre 256 carreaux au niveau 8). Leur annulation ne peut donc pas suivre celle d'un
   * carreau : elle suit l'attachement.
   */
  private _heightAbort: AbortController | null = null;
  private _shellScaled = false;
  /** Carreaux posés PLATS alors que le relief les couvre : leurs hauteurs sont encore dues. */
  private readonly _flat = new Map<string, TileIndex>();
  private readonly _upgrading = new Set<string>();
  private _flatCheckedAt = -Infinity;
  /** Relief effectivement posé, par carreau peint : ce que le bandeau publie. */
  private readonly _relief = new Map<
    string,
    { level: number; entry: HeightCoverageEntry }
  >();

  private readonly _budget: TileBudget;
  /** Ramène le budget à la taille du carreau servi (`tileBudgetForSize`) : faux en rendu logiciel. */
  private readonly _scaleBudgetToTileSize: boolean;
  private readonly _fetchTile: TileFetcher;
  private readonly _hasHoles: TileHoleDetector;
  private readonly _fetchHeights: HeightFetcher;
  private readonly _onTimeout: () => void;
  private readonly _onState: (state: SurfaceImageryState | null) => void;
  private readonly _onImageryWidthChanged: () => void;

  private readonly _cameraLocal = new THREE.Vector3();
  private readonly _bodyWorld = new THREE.Vector3();
  private readonly _frustum = new THREE.Frustum();
  private readonly _projScreen = new THREE.Matrix4();
  private readonly _sphere = new THREE.Sphere();
  /** Objet vide accroché au groupe en rotation : le repère des carreaux, pour `_tileView`. */
  private _anchor: THREE.Object3D | null = null;
  /** Dernier rayon du sol mesuré sous la caméra, en km (l'horizon se compte depuis lui). */
  private _measuredGroundKm: number | null = null;
  private readonly _decorate: ((material: THREE.Material) => void) | undefined;
  private _patch: GroundPatch | null = null;

  /** Pose ou retire le morceau de sol tenu par un autre (`GroundPatch`). */
  setPatch(patch: GroundPatch | null): void {
    this._patch = patch;
  }

  /**
   * Le relief est POSÉ et la sphère livrée abaissée sous lui. Ce fait-là, et non le relief annoncé au bandeau : la calotte polaire
   * posée, le globe redemande dessous des carreaux grossiers, n'annonce plus de relief le temps qu'ils arrivent, et la calotte
   * se retirait puis revenait à chaque image (Mercure, 2026-12-30 : 4 243 requêtes annulées en 30 s, l'image restait floue).
   */
  get reliefIsPosed(): boolean {
    return this._shellScaled;
  }

  /** Rayon du sol sous la visée, en km : mesuré, sinon celui de référence. */
  get groundRadiusKm(): number {
    return this._measuredGroundKm ?? this._radiusKm;
  }

  /** Les maillages du sol posé, relief compris : ce qui porte une ombre. */
  *groundMeshes(): Generator<THREE.Mesh> {
    for (const tile of this._tiles.values())
      if (tile.hasHeights && !tile.clippedAway) yield tile.mesh;
  }
  /** Clés des carreaux voulus à la dernière passe. */
  private _wanted = new Set<string>();
  /**
   * CARREAUX RETENUS (2026-11-01) : un carreau que la vue quitte n'est plus détruit sur-le-champ, il
   * est MASQUÉ et gardé. En bougeant, un carreau quitté puis retrouvé (un va-et-vient, un virage) se
   * rechargeait et se refondait, d'où l'effet « activé, désactivé » vu en navigation rapprochée.
   * Borné en nombre (`retainedLimit`) et en durée (`RETAIN_MS`) : la mémoire GPU ne dérive pas.
   */
  private readonly _retained = new Map<
    string,
    {
      tile: SurfaceTile;
      relief: { level: number; entry: HeightCoverageEntry } | undefined;
      atMs: number;
    }
  >();

  constructor(options: {
    budget: TileBudget;
    scaleBudgetToTileSize?: boolean;
    onState?: (state: SurfaceImageryState | null) => void;
    onImageryWidthChanged?: () => void;
    fetchTile?: TileFetcher;
    hasHoles?: TileHoleDetector;
    fetchHeights?: HeightFetcher;
    /** Une tuile d'imagerie a expiré sans réponse (`core/loadDeadline`). */
    onTimeout?: () => void;
    /** Retouche du matériau de chaque carreau, avant sa pose (les ombres du sol, `GroundShadow.install`). */
    decorate?: (material: THREE.Material) => void;
    /**
     * Niveaux au-dessus d'une feuille découverte où chercher son ancêtre de repli (0 : aucun) ; défaut
     * `FALLBACK_LEVELS` (3, ou `?surface-fallback=` dans l'adresse). Les essais d'un AUTRE mécanisme
     * (reprises, générations, couronnes) qui comptent les requêtes à l'unité le coupent.
     */
    fallbackLevels?: number;
    /**
     * Retenir les carreaux jusqu'à ce que le groupe voulu soit là (`core/tileReveal`) ; vrai par défaut.
     * Faux pour une couche sans rien dessous pendant qu'elle attend (les nuages régionaux, quand la couche
     * mondiale s'est effacée) : la retenir laisserait un ciel vide pendant toute une descente.
     */
    groupReveal?: boolean;
  }) {
    this._groupReveal = options.groupReveal ?? true;
    this._budget = options.budget;
    this._fallbackLevels = options.fallbackLevels ?? FALLBACK_LEVELS;
    this._scaleBudgetToTileSize = options.scaleBudgetToTileSize ?? false;
    this._fetchTile = options.fetchTile ?? defaultFetcher;
    this._hasHoles = options.hasHoles ?? defaultHoleDetector;
    this._fetchHeights = options.fetchHeights ?? defaultHeightFetcher;
    this._onTimeout = options.onTimeout ?? (() => undefined);
    this._decorate = options.decorate;
    this._onState = options.onState ?? (() => undefined);
    this._onImageryWidthChanged =
      options.onImageryWidthChanged ?? (() => undefined);
  }

  /** Les carreaux en échec redeviennent demandables à la prochaine passe ; leur compte reste. */
  retryFailedNow(): void {
    for (const entry of this._failed.values()) entry.at = -Infinity;
  }

  private readonly _onOnline = (): void => this.retryFailedNow();

  get state(): SurfaceImageryState | null {
    return this._state;
  }

  /** Branche l'imagerie régionale du corps attaché, ou la retire (`null`). */
  setRegional(regionals: readonly RegionalBinding[] | null): void {
    // Rappelé à CHAQUE image par l'hôte : les mêmes régions ne remettent pas le plancher d'approche à zéro. Elles le faisaient, et la
    // caméra remontait dès qu'un niveau fin manquait un instant (lot 44).
    if (
      regionals === this._regionals ||
      (!regionals && !this._regionals.length)
    )
      return;
    this._regionals = regionals ?? [];
    this._floorLevel = 0;
  }

  /** Les sources régionales actives : aucune pendant une comparaison. */
  private _activeRegionals(): readonly RegionalBinding[] {
    return this._compare ? [] : this._regionals;
  }

  /**
   * L'imagerie régionale qui SERT cette tuile, ou `null` : celle dont la couverture la contient
   * entièrement (jamais une tuile à cheval sur un bord), sauf si le service a déjà refusé cette
   * tuile ou y a laissé un trou (`_unserved`). Une seule source (la Terre) : pas de choix à faire,
   * et le chemin chaud de la sélection reste celui d'avant.
   */
  private _servingRegional(
    index: TileIndex,
    tileset: SurfaceTileset
  ): RegionalBinding | null {
    const regionals = this._activeRegionals();
    if (regionals.length === 0) return null;
    const entry =
      regionals.length === 1
        ? regionals[0]!
        : servingRegional(regionals, index, tileset.matrix);
    if (
      !entry ||
      !servedByRegion(index, tileset.matrix, tileset.maxLevel, entry.source)
    )
      return null;
    return this._unserved.has(this._key(index)) ? null : entry;
  }

  /** Corps couvert aujourd'hui, ou `null`. */
  get attachedBody(): string | null {
    return this._host?.name ?? null;
  }

  /** Des carreaux sont retenus (ou posés) : un retour rapide les remontre sans requête. */
  get hasTiles(): boolean {
    return this._retained.size > 0 || this._tiles.size > 0;
  }

  /**
   * La caméra est loin du corps : plus de couverture annoncée ni de chargement, les carreaux posés sont RETENUS
   * (bornés en durée et en octets), le moteur reste attaché. Le panneau l'appelle au-delà de sa distance de
   * chargement pendant `SURFACE_PANEL_RELEASE_MS`, puis détache.
   */
  suspend(): void {
    this._suspend();
  }

  attach(
    host: SurfaceHost,
    tileset: SurfaceTileset,
    radiusKm: number,
    heights: AttachedHeights | null = null,
    compare: SurfaceTileset | null = null
  ): void {
    // Une édition comparée sur une AUTRE grille serait posée à côté de son image : refusée.
    if (compare && !sameGrid(compare.matrix, tileset.matrix)) {
      Logger.warn(
        `[Surface] comparaison ${compare.id} ignorée : sa grille n'est pas celle de ${tileset.id}`
      );
      compare = null;
    }
    if (
      this._host === host &&
      this._tileset === tileset &&
      this._compare === compare &&
      this._heights?.set === heights?.set
    )
      return;
    // Même corps, autre jeu : on CHANGE de jeu sans détacher. Un détachement remettrait la
    // finesse déclarée à zéro, donc le plancher d'approche à celui de la texture livrée, et la
    // caméra remonterait toute seule à chaque changement de jour.
    //
    // Cela vaut AUSSI quand le relief change (GAL-EARTH-CLOUD-IMMERSION-001) : le relief est cuit
    // sur la grille de l'imagerie, donc passer de l'image du jour (VIIRS, grille de 512 px) à la
    // mosaïque annuelle (Sentinel-2, 256 px) change de relief. Cette condition-là détachait tout,
    // et la caméra, repoussée au plancher de la texture livrée (1,073 rayon, mesuré 464 km,
    // journal de bascule 2026-11-24 : r 1,0118 puis 1,0728 seize millisecondes plus tard),
    // oscillait de part et d'autre de la bascule. C'est pour l'éviter que la bascule du fond de loin
    // restait à 1,3 rayon, très au-dessus de ce plancher.
    if (this._host === host && this._tileset !== null) {
      if (this._heights?.set !== heights?.set) {
        if (heights && !sameGrid(heights.manifest.matrix, tileset.matrix)) {
          Logger.warn(
            `[Surface] relief ${heights.set.id} ignoré : sa grille n'est pas celle de ${tileset.id}`
          );
          heights = null;
        }
        // Les carreaux de hauteur sont indexés par leur indice sur la grille DU RELIEF : ceux de
        // l'ancien relief ne valent rien pour le nouveau. Les carreaux d'imagerie déjà peints gardent
        // leur géométrie (ils la portent), et partent avec la génération précédente.
        this._heightAbort?.abort();
        this._heights = heights;
        this._heightAbort = heights ? new AbortController() : null;
        this._heightTiles.clear();
        this._heightPending.clear();
        this._heightFailed.clear();
        this._flat.clear();
        this._measuredGroundKm = null;
      }
      this._swapTileset(tileset, compare);
      return;
    }
    this.detach();
    // Un relief cuit sur une AUTRE grille que l'imagerie serait posé à côté de son image : les
    // deux ne se rejoignent que par l'indice de tuile. Mieux vaut des carreaux plats, et le dire.
    if (heights && !sameGrid(heights.manifest.matrix, tileset.matrix)) {
      Logger.warn(
        `[Surface] relief ${heights.set.id} ignoré : sa grille n'est pas celle de ${tileset.id}`
      );
      heights = null;
    }
    this._host = host;
    this._tileset = tileset;
    this._compare = compare;
    this._radiusKm = radiusKm;
    this._heights = heights;
    this._heightAbort = heights ? new AbortController() : null;
    // Le retour du réseau rend tout de suite leur chance aux carreaux en attente de reprise.
    // Branché À L'ATTACHEMENT et retiré au détachement : un moteur sans corps n'écoute rien.
    // Le même écouteur (même référence) ne s'ajoute qu'une fois.
    if (typeof window !== 'undefined')
      window.addEventListener('online', this._onOnline);
  }

  /**
   * Passe à un autre jeu sur le même corps. Les carreaux peints deviennent la génération
   * PRÉCÉDENTE, gardée jusqu'à ce que la nouvelle soit complète ; on n'en garde qu'UNE : si la
   * génération courante n'avait pas fini (dates qui défilent plus vite que le réseau), ses
   * carreaux partiels sont jetés et l'ancienne génération complète reste en place. Sans cette
   * borne, chaque jour traversé laisserait ses carreaux en mémoire.
   */
  private _swapTileset(
    tileset: SurfaceTileset,
    compare: SurfaceTileset | null
  ): void {
    for (const controller of this._pending.values()) controller.abort();
    this._pending.clear();
    this._queue.length = 0;
    this._failed.clear();
    this._unserved.clear();
    this._floorLevel = 0;
    const current = this._prefix();
    const hasStale = [...this._tiles.keys()].some(
      (key) => !key.startsWith(current)
    );
    if (hasStale) {
      for (const [key, tile] of this._tiles)
        if (key.startsWith(current)) {
          this._held.delete(tile);
          tile.dispose();
          this._tiles.delete(key);
          this._relief.delete(key);
        }
    } else if (this._tiles.size > 0) {
      this._staleTileset = this._tileset;
      this._staleCompare = this._compare;
    }
    // Le délai dépend de la grille RÉELLEMENT conservée (`_staleTileset`), pas du jeu qui vient de
    // s'achever : A (grille 1), B (grille 2) puis C (grille 2) garde A, incompatible avec C, et ne doit
    // pas devenir infini ; A, B (grille 2) puis C (grille 1) garde A, compatible avec C. Un délai déjà
    // lancé pour la même ancienne génération n'est jamais prolongé.
    const kept = this._staleTileset;
    if (!kept || sameGrid(kept.matrix, tileset.matrix))
      this._staleDeadlineMs = Number.POSITIVE_INFINITY;
    else if (!hasStale || !Number.isFinite(this._staleDeadlineMs))
      this._staleDeadlineMs = performance.now() + STALE_CROSS_GRID_MS;
    this._generation += 1;
    this._tileset = tileset;
    this._compare = compare;
  }

  /** Préfixe des clés de la génération courante. */
  private _prefix(): string {
    return `${this._generation}|`;
  }

  /** Clé d'un carreau d'imagerie de la génération courante. */
  private _key(index: TileIndex): string {
    return `${this._prefix()}${tileKey(index)}`;
  }

  /**
   * Déclare au corps, UNE FOIS et pour de bon, la finesse que la source rend atteignable.
   *
   * Deux règles, chacune payée par une mesure :
   *  - c'est le niveau MAXIMAL de la fiche, pas celui peint à cette image, sinon plancher et
   *    niveau s'entraînent l'un l'autre (défaut 1 du docblock de tête) ;
   *  - mais seulement APRÈS qu'un carreau a été peint pour de bon. Annoncer la descente sur la
   *    foi d'une fiche laisserait un visiteur hors ligne, ou face à un service en panne,
   *    descendre seize fois plus bas que ce que son écran peut montrer : à 8 km d'altitude, la
   *    texture 8k livrée vaut 1 024 pixels d'écran par texel, c'est-à-dire du gris uniforme
   *    (relevé de la phase 9B).
   *
   * Le verrou ne se relâche qu'au détachement, ce qui le rend MONOTONE : une tuile qui
   * disparaît du champ ne referme pas le plancher sous la caméra.
   */
  private _declareImageryWidth(
    centre: { latitudeDeg: number; longitudeDeg: number },
    servedLevel: number
  ): void {
    const host = this._host;
    const tileset = this._tileset;
    if (!host || !tileset) return;
    // Un carreau du jeu COURANT : ceux d'une génération précédente ne prouvent rien sur le
    // service qu'on vient de choisir, qui peut être en panne.
    const current = this._prefix();
    if (![...this._tiles.keys()].some((key) => key.startsWith(current))) return;
    // Si la VISÉE est dans une tuile que la source régionale SERT au niveau le plus fin, le
    // plancher suit la source régionale, UN NIVEAU au-delà de celui déjà servi sous la caméra :
    // il se relâche à mesure que la descente fait subdiviser, et s'arrête de lui-même là où le
    // budget de carreaux ne subdivise plus. Deux échecs mesurés l'ont décidé (lot 53) : calculé
    // pour la base, il arrêtait la caméra à 46,9 km au-dessus de Paris, où l'IGN n'était jamais
    // demandée (run 38985771615) ; calculé pour la finesse MAXIMALE de l'IGN, il la laissait
    // descendre à 23 m du sol, où 64 carreaux n'atteignent que le niveau 12 sous elle : une
    // bouillie verte à l'écran.
    // Le niveau de DONNÉE réellement peint sous la caméra par une région : la sélection subdivise
    // aussi quand la région répond 404, n'a pas répondu ou répond 503, et ce niveau-là ne prouve
    // rien (GAL-IMMERSION-003B). Sans tuile régionale peinte, la base est à son niveau maximal.
    const shown = this._shownUnder(centre, servedLevel);
    const servedData = shown?.regional ? shown.dataLevel : tileset.maxLevel;
    let target = tileset.maxLevel;
    // Des régions emboîtées (50 cm dans 5 m) se relaient sous la visée : la plus fine dit jusqu'où descendre, la plus large par quel
    // niveau commencer.
    let deepest = tileset.maxLevel;
    let first = Infinity;
    const servedAt = (level: number, source: RegionalSource): boolean =>
      servedByRegion(
        tileIndexAt(
          level,
          centre.latitudeDeg,
          centre.longitudeDeg,
          tileset.matrix
        ),
        tileset.matrix,
        tileset.maxLevel,
        source
      );
    for (const entry of this._activeRegionals()) {
      const regionalMax = regionalServedLevel(
        tileset.matrix,
        entry.source.publishedPixelsPerDegree,
        entry.tileset.maxLevel
      );
      if (!servedAt(regionalMax, entry.source)) continue;
      // Sans tuile régionale peinte, le premier pas est le PREMIER niveau que la région sert
      // sous la visée : une emprise plus étroite que les tuiles des niveaux suivant la base n'en
      // sert aucune avant un niveau plus fin (Apollo 11 : le 11 ; sans cela le plancher restait
      // au niveau de la base plus un, et la région n'était jamais demandée).
      let level = tileset.maxLevel + 1;
      while (level < regionalMax && !servedAt(level, entry.source)) level += 1;
      deepest = Math.max(deepest, regionalMax);
      first = Math.min(first, level);
    }
    if (deepest > tileset.maxLevel)
      target = Math.min(
        deepest,
        servedData > tileset.maxLevel ? servedData + 1 : first
      );
    // Le plancher ne se relâche QUE par du peint, et ne se referme jamais d'un coup : un niveau
    // fin qui disparaît un instant (tuile voisine pas encore arrivée) le garde, et la sortie de la
    // couverture le relève d'un niveau à la fois, sans repousser la caméra de seize fois sa hauteur.
    const now = performance.now();
    if (this._floorLevel === 0 || target >= this._floorLevel) {
      this._floorLevel = target;
      this._floorDecayAtMs = now;
    } else if (
      target <= tileset.maxLevel &&
      now - this._floorDecayAtMs >= FLOOR_DECAY_MS
    ) {
      this._floorLevel -= 1;
      this._floorDecayAtMs = now;
    }
    const finest = Math.max(this._floorLevel, target);
    if (
      host.setStreamedImageryWidth(
        Math.max(
          pyramidWidthPx(finest, tileset.matrix),
          this._patch?.widthPx ?? 0
        )
      )
    )
      this._onImageryWidthChanged();
  }

  /** Vide tout : requêtes en vol, carreaux, état, et la finesse déclarée au corps. */
  detach(): void {
    if (typeof window !== 'undefined')
      window.removeEventListener('online', this._onOnline);
    const host = this._host;
    host?.setMeasuredGroundRadiusKm?.(null);
    this._measuredGroundKm = null;
    this._anchor?.removeFromParent();
    this._anchor = null;
    this._dropEverything();
    this._heightAbort?.abort();
    this._heightAbort = null;
    this._heights = null;
    this._heightTiles.clear();
    this._heightPending.clear();
    this._heightFailed.clear();
    this._host = null;
    this._tileset = null;
    this._compare = null;
    this._radiusKm = 0;
    if (host?.setStreamedImageryWidth(0)) this._onImageryWidthChanged();
    if (this._state !== null) {
      this._state = null;
      this._onState(null);
    }
  }

  dispose(): void {
    this.detach();
  }

  /**
   * Une passe : choisir le niveau, la couverture, puis ne demander que la différence.
   *
   * `viewportHeightPx` vient du canevas rendu, pas de `window` : en capture et en XR ce ne sont
   * pas les mêmes, et le niveau servi doit suivre ce qui est réellement dessiné.
   */
  update(camera: THREE.PerspectiveCamera, viewportHeightPx: number): void {
    this._advanceFades();
    this._advanceFeather();
    this._upgradeFlatTiles();
    const host = this._host;
    const tileset = this._tileset;
    if (!host || !tileset || this._radiusKm <= 0) return;

    host.group.getWorldPosition(this._bodyWorld);
    const distanceUnits = camera.position.distanceTo(this._bodyWorld);
    // Rayon RENDU (le morph Éduc↔Explo le fait varier), d'où l'échelle courante : la même
    // arithmétique que `ui/surfaceProbe.ts`, et elle ne suppose pas le mode.
    const renderedRadius =
      (host.group.userData['radius'] as number | undefined) ?? host.layerRadius;
    if (renderedRadius <= 0) return;

    const radii = distanceUnits / renderedRadius;
    // Trop loin, ou caméra sous la surface : dans les deux cas il n'y a pas de sol à recouvrir.
    // Le second cas arrive à la toute première image, avant que le vol d'approche n'ait placé
    // la caméra, et demandait sinon une couverture entière au niveau maximal. « Sous la surface »
    // se compte depuis le plus petit demi-axe de l'ellipsoïde, et le sol mesuré s'il est plus
    // bas : à Paris l'ellipsoïde passe 4,9 km SOUS la sphère moyenne, et compter depuis la
    // sphère détachait tout dès que la caméra y descendait (lot 53).
    const figure = host.figure;
    const lowest = Math.min(
      figure ? Math.min(figure.a, figure.b, figure.c) : 1,
      this._measuredGroundKm !== null
        ? this._measuredGroundKm / this._radiusKm
        : 1
    );
    // Sous la sphère servie, seule une coque qui le DÉCLARE (`interiorGroundRatio`) reste servie, et
    // seulement tant que la caméra est au-dessus de son sol.
    const interiorGround =
      radii <= lowest ? (host.interiorGroundRatio?.() ?? null) : null;
    // HYSTÉRÉSIS : une fois en service, la sortie est plus lointaine que l'entrée. Trop loin, les carreaux
    // sont RETENUS (masqués, bornés comme les autres retenus) : le retour ne redemande rien. Seul « sous la
    // surface » détruit tout, comme avant.
    if (
      radii > (this._engaged ? TILE_ENGINE_EXIT_RADII : TILE_ENGINE_ENTER_RADII)
    ) {
      this._suspend();
      return;
    }
    if (
      radii <= lowest &&
      (interiorGround === null || !(radii > interiorGround))
    ) {
      this._clear();
      return;
    }
    this._engaged = true;

    const kmPerUnit = this._radiusKm / renderedRadius;
    const centre = host.worldPointToGeographic(
      this._cameraLocal.copy(camera.position)
    );

    // Le premier niveau PEINT : jamais sous le minimum de la fiche, et jamais aussi grossier que
    // la texture livrée. Mesuré le 2026-09-21 à 1 541 km d'altitude sur la Lune : niveau 3
    // servi, 2,67 km/px, contre 1,33 km/px pour la texture 8k du catalogue. Peindre ces
    // carreaux dégrade la vue au lieu de l'améliorer ; plus grossiers, ils se subdivisent.
    let firstDrawableLevel = tileset.minLevel;
    while (
      firstDrawableLevel <= tileset.maxLevel &&
      pyramidWidthPx(firstDrawableLevel, tileset.matrix) <=
        host.shippedSurfaceWidthPx()
    )
      firstDrawableLevel += 1;

    // UN QUADTREE, plus une fenêtre d'un seul niveau (lot 48, pas 5) : la caméra regarde
    // l'horizon près du sol, et le sol visible va de quelques kilomètres à quelques centaines.
    // La règle de subdivision et ce qui l'a décidée vivent dans `core/tileSelection.ts`.
    const regionals = this._activeRegionals();
    // Le niveau maximal de CHAQUE imagerie régionale, dérivé de sa finesse publiée et de la grille.
    const regionalLevels = new Map(
      regionals.map((entry) => [
        entry,
        regionalServedLevel(
          tileset.matrix,
          entry.source.publishedPixelsPerDegree,
          entry.tileset.maxLevel
        ),
      ])
    );
    const regionalMax = Math.max(tileset.maxLevel, ...regionalLevels.values());
    const tiles = selectTiles(
      this._tileView(
        camera,
        viewportHeightPx,
        centre,
        kmPerUnit,
        interiorGround !== null ? { groundRatio: interiorGround, radii } : null
      ),
      {
        shape: tileset.matrix,
        maxLevel: regionalMax,
        firstDrawableLevel,
        maxTiles: this._scaleBudgetToTileSize
          ? tileBudgetForSize(this._budget.maxTiles, tileset.matrix.tileSizePx)
          : this._budget.maxTiles,
        ...(regionals.length > 0 || this._patch
          ? {
              maxLevelAt: (index: TileIndex) => {
                // Sous la calotte posée, rien à affiner : ces carreaux-là ne se voient plus.
                if (this._patch?.covers(tileBounds(index, tileset.matrix)))
                  return Math.min(firstDrawableLevel, tileset.maxLevel);
                if (regionals.length === 0) return tileset.maxLevel;
                const entry =
                  regionals.length === 1
                    ? regionals[0]!
                    : finestRegional(regionals, index, tileset.matrix);
                return entry
                  ? maxLevelFor(
                      index,
                      tileset.matrix,
                      tileset.maxLevel,
                      entry.source,
                      regionalLevels.get(entry)!
                    )
                  : tileset.maxLevel;
              },
            }
          : {}),
      }
    );
    // Aucun carreau à peindre (la vue est devenue plus grossière que la texture livrée) : même sortie que
    // « trop loin », les carreaux posés sont retenus. C'est LE franchissement courant d'un recul : tout
    // détruire ici redemandait la couverture entière au moindre aller-retour de molette.
    if (tiles.length === 0) {
      this._suspend();
      return;
    }
    // Le niveau ANNONCÉ est celui du carreau sous la caméra : c'est là que le plancher lit le
    // sol. Le carreau du nadir est toujours retenu (cf. `_tileView`), le repli ne sert qu'en
    // cas de budget épuisé avant lui.
    const under = tiles.find((index) =>
      boundsContain(tileBounds(index, tileset.matrix), centre)
    );
    const level = (under ?? tiles[0]!).level;

    // LES ANCÊTRES DE REPLI (GAL-SURFACE-MULTILOD-001) : un carreau voulu, absent, et qu'aucun carreau posé
    // ne couvre laisse voir la texture globale (le trou mesuré pendant une descente). Son ancêtre
    // `fallbackLevels` niveaux plus haut (jamais plus grossier que le premier niveau peint) le couvre, ainsi
    // que ses voisins : il est demandé AVANT les feuilles, ou rendu tout de suite s'il est retenu. Il ne
    // reste voulu que tant qu'une feuille qu'il couvre manque ; borné par `MAX_FALLBACK_TILES`.
    const fallback = this._fallbackFor(tiles, firstDrawableLevel);
    this._revealCoarse(tiles, firstDrawableLevel);
    const wanted = new Set(
      [...tiles, ...fallback].map((index) => this._key(index))
    );
    this._wanted = wanted;
    // Un carreau qui n'est plus voulu reste en place tant qu'il couvre du sol VOULU et pas encore
    // peint : sans cela le sol disparaît à chaque changement de niveau (défaut 2 du docblock).
    // Et seulement dans ce cas : le quadtree bouge à chaque image, la couverture n'est presque
    // jamais « complète », et la règle d'avant (garder tout tant qu'elle ne l'est pas) aurait
    // laissé les carreaux s'accumuler. Ceux d'une génération précédente (un autre jour d'une
    // couche datée) restent, eux, jusqu'à ce que la nouvelle soit complète.
    // Un carreau voulu et RETENU revient tel quel : ni requête, ni fondu.
    for (const index of tiles) {
      const key = this._key(index);
      if (!this._tiles.has(key)) this._revive(key);
    }
    for (const index of fallback) {
      const key = this._key(index);
      if (!this._tiles.has(key)) this._revive(key);
    }
    // Des carreaux revenus d'une sortie lointaine : la coque est abaissée de nouveau sous leur relief
    // (idempotent), sans quoi ils la traverseraient.
    if (this._relief.size > 0) this._applyShellScale();
    const missing = tiles.filter((index) => !this._tiles.has(this._key(index)));
    this._missing = missing.length;
    if (missing.length === 0 && this._held.size === 0) this._heldSinceMs = null;
    // CE QUI EST POSÉ N'EST PAS CE QUI EST VISIBLE (GAL-SURFACE-MONOTONIC-LOD-001). Un carreau qui vient
    // d'arriver est d'abord RETENU à l'opacité 0 (révélation groupée, jusqu'à `REVEAL_MAX_WAIT_MS`) puis
    // fond sur `TILE_FADE_MS` : il est dans `_tiles` sans rien montrer. Tout ce qui décide de RETIRER un
    // carreau plus grossier (ou d'une génération précédente) se juge donc sur les feuilles voulues qui ne
    // sont pas encore FRANCHES (absentes, retenues ou en fondu), jamais sur les seules absentes : retirer le
    // parent dès que l'enfant est posé laissait voir la sphère livrée pendant tout le fondu, et jusqu'à 8 s
    // sous un groupe retenu. Borné : un fondu dure 400 ms, une rétention de groupe 8 s au plus.
    const unshown = tiles.filter((index) => {
      const painted = this._tiles.get(this._key(index));
      return !painted || painted.fading;
    });
    const settled = unshown.length === 0;
    // Mesure seulement : les emprises (degrés) des carreaux francs d'une AUTRE génération, pour compter la
    // couverture visible INDÉPENDAMMENT de la génération et de la grille.
    const staleSolidBounds: TileBounds[] = [];
    if (DEBUG_SURFACE_COVERAGE && this._staleTileset) {
      const staleShape = this._staleTileset.matrix;
      for (const [key, tile] of this._tiles) {
        if (key.startsWith(this._prefix()) || tile.fading) continue;
        const index = indexOfKey(key);
        if (index) staleSolidBounds.push(tileBounds(index, staleShape));
      }
    }
    debugCoverage(
      this._tiles,
      tiles,
      missing,
      unshown,
      level,
      this._pending.size,
      firstDrawableLevel,
      this._prefix(),
      tileset.matrix,
      centre,
      this._probeKey,
      tileset.id,
      this._bestShown,
      this._bestShownPrefix !== this._prefix()
        ? (this._bestShownPrefix = this._prefix())
        : null,
      staleSolidBounds
    );
    const current = this._prefix();
    // Une tuile d'une génération PRÉCÉDENTE ne reste que là où une tuile voulue n'est pas encore
    // franche (absente, ou en fondu : l'ancienne image sert de fond au fondu). Avant, une seule
    // tuile manquante gardait TOUTE l'ancienne génération, et sur une bascule entre deux grilles
    // (l'image du jour, puis la mosaïque annuelle) des plaques de l'ancienne image restaient
    // posées sur la nouvelle, loin de toute tuile manquante (GAL-EARTH-CLOUD-IMMERSION-001). Les
    // emprises se comparent en degrés : les deux générations n'ont pas la même grille.
    let uncoveredBounds: TileBounds[] | null = null;
    const staleMatrix = this._staleTileset?.matrix ?? this._tileset?.matrix;
    // L'ancienne image reste sous les feuilles ARRIVÉES et encore invisibles (leur retard est borné par la
    // révélation et le fondu), et sous celles qui TARDENT ou ont échoué une fois (latence, échec transitoire).
    // Elle part sous celles dont l'absence est AVÉRÉE (404, 410, échec répété), et partout à la borne dure
    // (`core/staleCoverage.ts`) : les plaques d'une autre source ne restent pas sur un sol net.
    const nowMs = performance.now();
    const pastDeadline = nowMs >= this._staleDeadlineMs;
    const awaited = (key: string): boolean =>
      keepStaleUnderMissing({
        failure: this._failed.get(key),
        sinceSwapMs: pastDeadline
          ? STALE_CROSS_GRID_MAX_MS
          : Number.isFinite(this._staleDeadlineMs)
            ? STALE_CROSS_GRID_MAX_MS - (this._staleDeadlineMs - nowMs)
            : 0,
      });
    const staleStillCovers = (key: string): boolean => {
      const staleIndex = indexOfKey(key);
      if (staleIndex === null || !staleMatrix || !this._tileset)
        return !pastDeadline;
      uncoveredBounds ??= tiles
        .filter((index) => {
          const painted = this._tiles.get(this._key(index));
          return painted ? painted.fading : awaited(this._key(index));
        })
        .map((index) => tileBounds(index, this._tileset!.matrix));
      const own = tileBounds(staleIndex, staleMatrix);
      return uncoveredBounds.some(
        (b) =>
          b.west < own.east - 1e-9 &&
          b.east > own.west + 1e-9 &&
          b.south < own.north - 1e-9 &&
          b.north > own.south + 1e-9
      );
    };
    for (const [key, tile] of this._tiles) {
      if (wanted.has(key)) continue;
      const stale = !key.startsWith(current);
      const index = stale ? null : indexOfKey(key);
      const needed = stale
        ? !settled && staleStillCovers(key)
        : index !== null && unshown.some((m) => overlaps(m, index));
      if (!needed) {
        this._held.delete(tile);
        this._tiles.delete(key);
        const relief = this._relief.get(key);
        this._relief.delete(key);
        // Un carreau encore en fondu est RETENU lui aussi, une fois son fondu terminé d'un coup :
        // l'image est décodée, le détruire jetait un téléchargement et un décodage que le retour
        // de la caméra refaisait (mesuré : mêmes carreaux détruits puis rechargés d'un glissement
        // à l'autre). Seul un carreau d'une autre génération part.
        if (stale) {
          debugTileLog('stale', key);
          tile.dispose();
        } else {
          if (tile.fading) {
            debugTileLog('fading-retained', key);
            tile.finishFade();
          }
          this._retain(key, tile, relief);
        }
      }
    }
    this._trimRetained();
    if (settled) {
      this._staleTileset = null;
      this._staleCompare = null;
      this._staleDeadlineMs = Number.POSITIVE_INFINITY;
    }
    this._queue.length = 0;
    // Les ancêtres de repli d'abord (un carreau grossier couvre plusieurs feuilles), puis les feuilles dans
    // l'ordre de la sélection. Mesuré : les feuilles fines d'abord, ou le plus grossier d'abord, faisaient moins
    // bien (plus de trous, netteté égale ou moindre) ; cf. ARCHITECTURE.
    for (const index of [...fallback, ...tiles]) {
      const key = this._key(index);
      if (
        this._tiles.has(key) ||
        this._pending.has(key) ||
        this._isFailedRecently(key) ||
        this._health.held(this._providerFor(index), nowMs)
      )
        continue;
      this._queue.push(index);
    }
    // Un chargement en vol que la vue n'a plus n'est ANNULÉ que dans la mesure où il faut libérer
    // des créneaux aux tuiles voulues (le plus ancien d'abord) ; les autres vont au bout et seront
    // retenus. Mesuré : ~30 % des requêtes d'un va-et-vient étaient des téléchargements commencés
    // puis jetés, puis refaits au retour.
    const slots = this._budget.maxConcurrentLoads;
    let toFree =
      Math.min(this._queue.length, slots) - (slots - this._pending.size);
    for (const [key, controller] of this._pending) {
      if (toFree <= 0) break;
      if (wanted.has(key)) continue;
      debugTileLog('abort-pending', key);
      controller.abort();
      this._pending.delete(key);
      toFree -= 1;
    }
    this._pump();

    this._updateClipping();
    this._declareImageryWidth(centre, level);
    this._publishState(tileset, level, tiles.length, centre);
    this._updateCoverageFeather(tileset);
  }

  /** Les carreaux visibles au dernier calcul de la couverture : rien à refaire tant qu'ils sont les mêmes. */
  private _featherSignature = '';

  /** Instant de la dernière avance du fondu de bord, pour son lissage temporel. */
  private _featherAt = 0;

  /**
   * Le fondu de la FRONTIÈRE EXTÉRIEURE de la couverture (`core/coverageFeather`), pour les jeux qui le
   * demandent : chaque tuile visible apprend vers quels côtés et coins aucune autre tuile visible (tous
   * niveaux) ne la prolonge. Les autres jeux (autres corps, nuages régionaux) ne sont pas touchés.
   */
  private _updateCoverageFeather(tileset: SurfaceTileset): void {
    if (!tileset.coverageFeather) return;
    const visible = [...this._tiles.values()].filter(
      (tile) => tile.mesh.visible && !tile.held
    );
    // Recalculé seulement quand l'ensemble des carreaux visibles CHANGE : la comparaison de chaque carreau
    // à tous les autres coûte, et la couverture ne bouge pas d'une image à l'autre au repos.
    const signature = visible.map((tile) => tile.mesh.name).join('|');
    if (signature === this._featherSignature) return;
    this._featherSignature = signature;
    for (const tile of visible) {
      const others = visible
        .filter((other) => other !== tile)
        .map((other) => other.bounds);
      tile.setEdgeTarget(coverageEdges(tile.bounds, others));
    }
  }

  /** Lisse les poids du fondu de bord vers leur cible (mouvement réduit : d'un coup). */
  private _advanceFeather(): void {
    const now = performance.now();
    const dt = prefersReducedMotion()
      ? Number.POSITIVE_INFINITY
      : this._featherAt === 0
        ? 0
        : now - this._featherAt;
    this._featherAt = now;
    for (const tile of this._tiles.values()) tile.advanceEdges(dt);
  }

  /**
   * Remplace le gain de la BASE, déjà dans la couleur du matériau, par celui mesuré sur la
   * mosaïque (`config/tileGain.ts`) : la règle « luminosité = albédo publié » vaut pour l'image
   * qu'on affiche, pas pour celle qu'on recouvre. Sans cela, Mercure montrait ses carreaux 3,5 fois
   * plus sombres que la texture livrée autour (2026-10-30).
   */
  private _toneMatched(material: THREE.Material, body: string): THREE.Material {
    const color = (material as THREE.MeshStandardMaterial).color;
    if (color) color.multiplyScalar(tileToneRatio(body));
    return material;
  }

  /**
   * La finesse de ce qu'un carreau MONTRE, en degrés par pixel : son échantillonnage, borné par la finesse que la
   * source publie (un niveau qui agrandit la mosaïque n'ajoute aucun détail).
   */
  private _shownDegPerPx(tile: SurfaceTile): number {
    const served = this._served.get(tile);
    if (!served) return Number.POSITIVE_INFINITY;
    return Math.max(
      360 / pyramidWidthPx(served.dataLevel, served.tileset.matrix),
      1 / served.tileset.publishedPixelsPerDegree
    );
  }

  /**
   * LE PLUS FIN GAGNE (`core/tileClip`) : chaque carreau cesse de dessiner ce que des carreaux visibles, opaques et
   * plus fins recouvrent. À finesse égale, le jeu courant l'emporte sur l'ancien, puis le niveau le plus profond.
   */
  private _updateClipping(): void {
    // Ne recouvre que ce qui cache : visible et fondu fini. Un bord qui s'efface (`core/coverageFeather`) compte
    // aussi : il ne s'efface que là où aucune tuile visible ne prolonge la couverture, et l'écarter laissait les
    // deux reliefs se disputer la profondeur en plaques dentelées (mesuré à l'écran, Rome, 300 à 1 200 km).
    const hides = (tile: SurfaceTile): boolean =>
      !tile.fading && tile.mesh.visible;
    let signature = this._prefix();
    for (const tile of this._tiles.values())
      signature += `${tile.mesh.id}${hides(tile) ? '+' : '-'}`;
    if (signature === this._coverSignature) return;
    this._coverSignature = signature;
    const current = this._prefix();
    const entries = [...this._tiles].map(([key, tile]) => ({
      tile,
      degPerPx: this._shownDegPerPx(tile),
      current: key.startsWith(current),
    }));
    const solid = entries
      .filter((e) => hides(e.tile))
      .sort((a, b) => a.degPerPx - b.degPerPx);
    for (const target of entries) {
      const covers: SurfaceTile[] = [];
      const own = target.tile.bounds;
      for (const cover of solid) {
        if (cover.degPerPx > target.degPerPx * (1 + 1e-9)) break;
        if (cover === target) continue;
        // Un carreau PLAT est à l'altitude de référence, à des kilomètres du sol mesuré : il ne découpe jamais
        // un carreau qui porte le relief.
        if (target.tile.hasHeights && !cover.tile.hasHeights) continue;
        const wins =
          cover.degPerPx < target.degPerPx * (1 - 1e-9) ||
          (cover.current !== target.current
            ? cover.current
            : cover.tile.level > target.tile.level);
        const b = cover.tile.bounds;
        if (
          wins &&
          b.west < own.east - 1e-9 &&
          b.east > own.west + 1e-9 &&
          b.south < own.north - 1e-9 &&
          b.north > own.south + 1e-9
        )
          covers.push(cover.tile);
      }
      target.tile.setCover(
        covers.map((tile) => tile.mesh.id).join(','),
        covers.map((tile) => tile.bounds)
      );
    }
  }

  /** La clarté du carreau posé le plus fin sous ce point, ou `null`. */
  private _toneAt(
    centre: { latitudeDeg: number; longitudeDeg: number },
    tileset: SurfaceTileset,
    level: number
  ): number | null {
    for (let l = level; l >= 0; l -= 1) {
      const index = tileIndexAt(
        l,
        centre.latitudeDeg,
        centre.longitudeDeg,
        tileset.matrix
      );
      const tone = this._tiles.get(this._key(index))?.tone;
      if (tone !== undefined && tone !== null) return tone;
    }
    return null;
  }

  private _publishState(
    tileset: SurfaceTileset,
    level: number,
    requested: number,
    centre: { latitudeDeg: number; longitudeDeg: number }
  ): void {
    // Le sol sous la visée, à CHAQUE passe : l'état publié ne change qu'avec le niveau ou les
    // carreaux, et la caméra a besoin du sol courant pour ne pas descendre dessous.
    const ground = this._heights
      ? this._groundElevationAt(centre, level)
      : null;
    this._measuredGroundKm =
      this._patch?.groundRadiusKm(centre) ??
      (ground === null || !this._heights
        ? null
        : this._heights.manifest.datumRadiusKm + ground / 1000);
    this._host?.setMeasuredGroundRadiusKm?.(this._measuredGroundKm);
    if (this._host?.airless)
      this._host.setGroundTone?.(this._toneAt(centre, tileset, level));
    // Les carreaux VOULUS déjà peints (plusieurs niveaux depuis le quadtree) ; à défaut, ceux
    // de la génération précédente encore en place.
    let painted = 0;
    for (const key of this._wanted) if (this._tiles.has(key)) painted += 1;
    painted += this._leavesUnderAncestor;
    if (painted === 0 && this._staleTileset)
      for (const key of this._tiles.keys())
        if (!key.startsWith(this._prefix())) painted += 1;

    // Le bandeau dit ce qui se VOIT : les carreaux francs (visibles, opaques, pas entièrement recouverts), des
    // deux générations. Un carreau retenu à l'opacité 0 ou en fondu ne montre pas encore sa source : la nommer
    // annonçait la mosaïque nette quand tout l'écran portait encore l'ancienne image.
    const current = this._prefix();
    const visible = [...this._tiles].flatMap(([key, tile]) => {
      const served = this._served.get(tile);
      return served && !tile.fading && tile.mesh.visible && !tile.clippedAway
        ? [
            {
              tile,
              served,
              current: key.startsWith(current),
              degPerPx: this._shownDegPerPx(tile),
            },
          ]
        : [];
    });
    // Le titre : le plus fin sous la visée ; à défaut, le plus GROSSIER de ceux qui se voient, pour ne jamais
    // annoncer plus fin que l'image.
    const under = visible
      .filter((e) => boundsContain(e.tile.bounds, centre))
      .sort(
        (a, b) =>
          a.degPerPx - b.degPerPx || Number(b.current) - Number(a.current)
      );
    const shown =
      under[0] ?? [...visible].sort((a, b) => b.degPerPx - a.degPerPx)[0];
    let compare = this._compare;
    let regional = false;
    if (shown) {
      if (!shown.current) compare = this._staleCompare;
      tileset = shown.served.tileset;
      level = shown.served.dataLevel;
      regional = shown.served.regional !== null;
    } else {
      // Rien n'est encore FRANC (le tout premier fondu, où l'on ne voit que la sphère livrée) : le jeu et le niveau
      // des carreaux posés, qui sont en train d'apparaître.
      if (
        ![...this._wanted].some((key) => this._tiles.has(key)) &&
        this._staleTileset
      ) {
        tileset = this._staleTileset;
        compare = this._staleCompare;
      }
      const posed = painted > 0 ? this._shownUnder(centre, level) : null;
      if (posed?.regional) {
        tileset = posed.tileset;
        regional = true;
      }
      level = posed ? posed.dataLevel : level;
    }
    // Une région sert au-delà de la base ; une mosaïque jamais au-delà de son niveau maximal.
    if (!regional) level = Math.min(level, tileset.maxLevel);
    const others = new Map<string, SurfaceSourceState>();
    for (const { served } of visible) {
      const set = served.tileset;
      const id = `${set.id}|${set.day ?? ''}`;
      if (set.id === tileset.id && set.day === tileset.day) continue;
      others.set(id, {
        tilesetId: set.id,
        title: set.title,
        credit: set.credit,
        acquired: set.acquired,
        acquiredBasis: set.acquiredBasis ?? null,
        day: set.day ?? null,
      });
    }
    const next: SurfaceImageryState = {
      body: tileset.body,
      tilesetId: tileset.id,
      title: tileset.title,
      mission: tileset.mission,
      instrument: tileset.instrument,
      credit: tileset.credit,
      level,
      groundResolutionM:
        groundResolutionKm(level, this._radiusKm, tileset.matrix) * 1000,
      widthPx: pyramidWidthPx(level, tileset.matrix),
      oversampling: oversamplingFactor(
        level,
        tileset.publishedPixelsPerDegree,
        tileset.matrix
      ),
      requested,
      painted,
      attached: this._tiles.size,
      acquired: tileset.acquired,
      acquiredBasis: tileset.acquiredBasis ?? null,
      effectiveResolution: tileset.effectiveResolution ?? null,
      day: tileset.day ?? null,
      publishedPixelsPerDegree: tileset.publishedPixelsPerDegree,
      relief: this._reliefState(level, centre),
      edition: tileset.edition ?? null,
      oceanMatched:
        (tileset.oceanMatch !== undefined || !!tileset.waterFromBase) &&
        (this._host?.hasOceanMask?.() ?? false),
      tintFromBase: !!tileset.tintFromBase,
      gapsShowBase: tileset.noData !== undefined,
      compare: compare
        ? {
            tilesetId: compare.id,
            title: compare.title,
            credit: compare.credit,
            acquired: compare.acquired,
            edition: compare.edition ?? null,
          }
        : null,
      others: [...others.keys()].sort().map((id) => others.get(id)!),
    };
    const sourcesOf = (state: SurfaceImageryState): string =>
      state.others.map((o) => `${o.tilesetId}|${o.day ?? ''}`).join(';');
    if (
      this._state &&
      this._state.tilesetId === next.tilesetId &&
      this._state.day === next.day &&
      sourcesOf(this._state) === sourcesOf(next) &&
      this._state.level === next.level &&
      this._state.painted === next.painted &&
      this._state.requested === next.requested &&
      this._state.attached === next.attached &&
      this._state.compare?.tilesetId === next.compare?.tilesetId &&
      this._state.relief?.level === next.relief?.level &&
      this._state.relief?.areaName === next.relief?.areaName
    )
      return;
    this._state = next;
    this._onState(next);
  }

  /**
   * Ce que montre RÉELLEMENT l'image sous la visée : le carreau peint, VISIBLE et le plus fin de
   * la génération courante qui contient le point visé, du niveau le plus fin que le jeu et ses
   * régions déclarent vers le niveau minimal. `null` si rien n'est peint là.
   *
   * On ne part PAS du niveau voulu `fromLevel` : au dézoom, les carreaux fins restent à l'écran
   * (ils couvrent du sol voulu pas encore peint) alors que le niveau voulu a baissé, et les
   * ignorer ferait annoncer une image plus grossière que celle que l'on voit
   * (GAL-IMMERSION-003B-UNBLOCK, lot D).
   */
  private _shownUnder(
    centre: { latitudeDeg: number; longitudeDeg: number },
    fromLevel: number
  ): {
    regional: RegionalBinding | null;
    dataLevel: number;
    tileset: SurfaceTileset;
  } | null {
    const tileset = this._tileset;
    if (!tileset) return null;
    let finest = Math.max(fromLevel, tileset.maxLevel);
    for (const entry of this._activeRegionals())
      finest = Math.max(
        finest,
        regionalServedLevel(
          tileset.matrix,
          entry.source.publishedPixelsPerDegree,
          entry.tileset.maxLevel
        )
      );
    for (let level = finest; level >= tileset.minLevel; level -= 1) {
      const tile = this._tiles.get(
        this._key(
          tileIndexAt(
            level,
            centre.latitudeDeg,
            centre.longitudeDeg,
            tileset.matrix
          )
        )
      );
      const served = tile ? this._served.get(tile) : undefined;
      if (served) return served;
    }
    return null;
  }

  /**
   * Ce que le bandeau doit dire du relief : le niveau de hauteurs le plus FIN réellement posé
   * sous les carreaux du niveau peint, et l'aire nommée d'où il vient, s'il y en a une.
   *
   * On lit les carreaux POSÉS, jamais la fiche : annoncer un relief qu'un service en panne ou
   * un cache vide n'a pas rendu serait le même mensonge que d'annoncer une imagerie absente.
   */
  private _reliefState(
    level: number,
    centre: { latitudeDeg: number; longitudeDeg: number }
  ): SurfaceReliefState | null {
    const heights = this._heights;
    if (!heights || this._relief.size === 0) return null;
    // Le plus fin posé SOUS LA VISÉE, s'il y en a un : l'aire nommée affichée est celle que le visiteur regarde,
    // pas une aire voisine dont un carreau de bord est dans le champ (Hillary Montes affichée au-dessus de
    // Sputnik Planitia, vu à la première plongée sur Pluton). À défaut, le plus fin du champ.
    const under = (entry: HeightCoverageEntry): boolean => {
      const b = entry.bounds;
      return (
        !b ||
        (centre.latitudeDeg >= b.south &&
          centre.latitudeDeg <= b.north &&
          centre.longitudeDeg >= b.west &&
          centre.longitudeDeg <= b.east)
      );
    };
    let best: { level: number; entry: HeightCoverageEntry } | null = null;
    let bestHere: { level: number; entry: HeightCoverageEntry } | null = null;
    for (const [key, relief] of this._relief) {
      if (!this._wanted.has(key) || !this._tiles.has(key)) continue;
      if (!best || relief.level > best.level) best = relief;
      if (under(relief.entry) && (!bestHere || relief.level > bestHere.level))
        bestHere = relief;
    }
    best = bestHere ?? best;
    if (!best) return null;
    // Le socle porte la couverture ; une aire nommée au-dessus de lui garde la même vérité sous la visée.
    const partial = heights.manifest.coverage.find(
      (e) => e.measurement
    )?.measurement;
    return {
      groundElevationM: this._groundElevationAt(centre, level),
      setId: heights.set.id,
      title: heights.set.title,
      credit: heights.set.credit,
      level: best.level,
      // Sur la grille du RELIEF : celle de Trek par défaut annonçait 1 222 m par échantillon
      // pour le niveau 6 de GIBS, qui en vaut 1 955 (lot 48).
      groundResolutionM:
        groundResolutionKm(
          best.level,
          this._radiusKm,
          heights.manifest.matrix
        ) * 1000,
      areaName: areaNameUnder(best.entry, centre, this._radiusKm),
      filledFraction: best.entry.filledFraction ?? null,
      measurement: partial
        ? {
            measuredFraction: partial.measuredFraction,
            edgeFraction: partial.edgeFraction,
            noneFraction: partial.noneFraction,
            transitionKm: partial.transitionKm,
            here: coverageAt(
              partial.mask,
              centre.latitudeDeg,
              centre.longitudeDeg
            ),
          }
        : null,
      acquired: heights.set.acquired,
      acquiredBasis: heights.set.acquiredBasis ?? null,
    };
  }

  /** Jette carreaux et requêtes, sans détacher le corps ni toucher la finesse déclarée. */
  /**
   * Ce que `core/tileSelection.ts` demande d'un carreau, calculé dans la vue de CETTE image.
   *
   * Les points d'un carreau sont posés comme ses sommets (`geographicToLocalDirection` au rayon
   * local des couches) dans le repère de l'ancre, un objet vide accroché au groupe qui porte la
   * rotation diurne : le même repère que les carreaux eux-mêmes, pôle et phase compris.
   *
   *  - **visible** : un point du carreau au-dessus de l'horizon (sol sous la caméra, plus le
   *    relief le plus haut du système solaire, qui dépasse l'horizon géométrique), ET sa sphère
   *    englobante dans le champ. Le carreau SOUS la caméra est toujours visible : la caméra
   *    regarde l'horizon et ne voit plus son nadir, mais c'est là que le plancher lit le sol ;
   *  - **grossissement** : un texel du niveau, en pixels d'écran, au point du carreau le plus
   *    proche du nadir.
   */
  private _tileView(
    camera: THREE.PerspectiveCamera,
    viewportHeightPx: number,
    centre: { latitudeDeg: number; longitudeDeg: number },
    kmPerUnit: number,
    interior: { groundRatio: number; radii: number } | null = null
  ): TileView {
    const host = this._host!;
    const tileset = this._tileset!;
    if (!this._anchor || this._anchor.parent === null) {
      this._anchor = new THREE.Object3D();
      host.attachSpinningChild(this._anchor);
    }
    this._anchor.updateWorldMatrix(true, false);
    const toWorld = this._anchor.matrixWorld;
    camera.updateMatrixWorld();
    this._frustum.setFromProjectionMatrix(
      this._projScreen.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
    );
    const radius = host.layerRadius;
    const point = (latitudeDeg: number, longitudeDeg: number) =>
      geographicToLocalDirection(latitudeDeg, longitudeDeg, new THREE.Vector3())
        .multiplyScalar(radius)
        .applyMatrix4(toWorld);

    const cameraKm = camera.position.distanceTo(this._bodyWorld) * kmPerUnit;
    const groundKm = Math.min(
      this._measuredGroundKm ?? this._radiusKm,
      cameraKm
    );
    // De l'INTÉRIEUR d'une coque (`interiorGroundRatio`) : la coque n'est cachée que par le SOL. Le rayon
    // rasant le sol touche la coque à acos(g/d) + acos(g/R) du nadir (g sol, d caméra, R coque = 1), en
    // rayons rendus de la coque ; un relief qui dépasse le sol ne cache pas plus loin, il est ignoré.
    const horizon = interior
      ? Math.acos(Math.min(1, interior.groundRatio / interior.radii)) +
        Math.acos(Math.min(1, interior.groundRatio))
      : Math.acos(Math.min(1, groundKm / cameraKm)) +
        Math.acos(groundKm / (groundKm + HIGHEST_RELIEF_KM));
    const pxPerKm = (distanceKm: number) =>
      screenPixelsPerKm({
        altitudeKm: Math.max(distanceKm, 1e-6),
        fovDeg: camera.fov,
        viewportHeightPx: Math.max(1, viewportHeightPx),
      });
    const reliefUnits = HIGHEST_RELIEF_KM / kmPerUnit;
    // Rapport du rayon du sol mesuré sous la visée au rayon de la sphère rendue (1 sans relief posé).
    const groundLift =
      this._measuredGroundKm !== null && this._radiusKm > 0
        ? this._measuredGroundKm / this._radiusKm
        : 1;

    /** Rayon du sol posé en ce point, en rayons de la sphère rendue ; `null` tant que sa tuile de hauteurs n'est pas là. */
    const measuredLift = (
      latitudeDeg: number,
      longitudeDeg: number,
      level: number
    ): number | null => {
      if (!this._heights || this._radiusKm <= 0) return null;
      const metres = this._groundElevationAt(
        { latitudeDeg, longitudeDeg },
        level
      );
      return metres === null
        ? null
        : (this._heights.manifest.datumRadiusKm + metres / 1000) /
            this._radiusKm;
    };

    const nearest = (index: TileIndex) => {
      const b = tileBounds(index, tileset.matrix);
      // La longitude de la caméra ramenée au tour le plus proche du carreau.
      const mid = (b.west + b.east) / 2;
      const lon =
        centre.longitudeDeg +
        360 * Math.round((mid - centre.longitudeDeg) / 360);
      return {
        bounds: b,
        latitudeDeg: Math.min(b.north, Math.max(b.south, centre.latitudeDeg)),
        longitudeDeg: Math.min(b.east, Math.max(b.west, lon)),
        contains:
          centre.latitudeDeg >= b.south &&
          centre.latitudeDeg <= b.north &&
          lon >= b.west &&
          lon <= b.east,
      };
    };

    return {
      visible: (index) => {
        const n = nearest(index);
        if (n.contains) return true;
        // Sous la calotte posée, rien à peindre, donc rien à compter dans le budget : au pôle, ces carreaux étroits l'épuisaient à eux seuls.
        if (this._patch?.covers(n.bounds)) return false;
        if (angularDistance(centre, n.latitudeDeg, n.longitudeDeg) > horizon)
          return false;
        const b = n.bounds;
        const [latitudeDeg, longitudeDeg] = [
          (b.north + b.south) / 2,
          (b.west + b.east) / 2,
        ];
        const middle = point(latitudeDeg, longitudeDeg);
        let r = 0;
        for (const la of [b.north, (b.north + b.south) / 2, b.south])
          for (const lo of [b.west, (b.west + b.east) / 2, b.east])
            r = Math.max(r, middle.distanceTo(point(la, lo)));
        // Le relief du carreau est lu : il s'écarte de son centre d'au plus sa propre taille (une pente de 45°). Sans lui, la plus haute
        // montagne de tous les mondes : à 300 m du sol, cette marge de 22 km donnait le budget à des carreaux hors champ, et un
        // téléphone gardait une image quatre fois trop grossière des sites d'Apollo (lot 44).
        const lift = measuredLift(latitudeDeg, longitudeDeg, index.level);
        if (lift !== null)
          middle.sub(this._bodyWorld).multiplyScalar(lift).add(this._bodyWorld);
        this._sphere.center.copy(middle);
        this._sphere.radius =
          lift === null
            ? r + reliefUnits
            : Math.min(r * Math.SQRT2, r + reliefUnits);
        return this._frustum.intersectsSphere(this._sphere);
      },
      pixelsPerTexel: (index) => {
        const n = nearest(index);
        // Distance au SOL, pas à la sphère moyenne : sur l'Olympus Mons (sol à 19,9 km de la sphère)
        // la caméra à 7,5 km du sol se croyait à 27 km, voyait 0,57 pixel par texel et ne subdivisait
        // jamais plus fin que le niveau 11 (mesuré 2026-11-20). L'altitude est celle du relief posé
        // sous CE point quand sa tuile de hauteurs est chargée ; à défaut, celle du sol sous la visée.
        const lift =
          measuredLift(n.latitudeDeg, n.longitudeDeg, index.level) ??
          groundLift;
        const lifted = point(n.latitudeDeg, n.longitudeDeg).sub(
          this._bodyWorld
        );
        lifted.multiplyScalar(lift).add(this._bodyWorld);
        const distanceKm = camera.position.distanceTo(lifted) * kmPerUnit;
        return (
          groundResolutionKm(index.level, this._radiusKm, tileset.matrix) *
          pxPerKm(distanceKm)
        );
      },
    };
  }

  /** Octets GPU ESTIMÉS d'une image de carreau avec ses mipmaps (RGBA, +1/3). */
  private get _tileBytes(): number {
    const size = this._tileset?.matrix.tileSizePx ?? 256;
    return size * size * 4 * (4 / 3);
  }

  /** Nombre de carreaux masqués gardés : le budget de carreaux du palier, borné. */
  private get _retainedLimit(): number {
    const byBytes = Math.floor(RETAIN_BYTES / this._tileBytes);
    return Math.max(12, Math.min(byBytes, 4 * this._budget.maxTiles));
  }

  /** Les carreaux retenus et leur estimation en octets, pour la mesure (`?debug-surface` seulement). */
  private _publishRetained(): void {
    debugRetained(
      this._probeKey,
      this._tileset?.id ?? null,
      this._retained.size,
      this._retained.size * this._tileBytes
    );
  }

  private _retain(
    key: string,
    tile: SurfaceTile,
    relief: { level: number; entry: HeightCoverageEntry } | undefined
  ): void {
    tile.mesh.visible = false;
    this._retained.set(key, { tile, relief, atMs: performance.now() });
  }

  /** Remet un carreau retenu en place ; faux s'il n'y en a pas (ou plus). */
  /** Les ancêtres de repli des feuilles voulues qu'aucun carreau posé ne couvre (cf. `update`). */
  private _fallbackFor(
    tiles: readonly TileIndex[],
    firstDrawableLevel: number
  ): TileIndex[] {
    const solid: TileIndex[] = [];
    const prefix = this._prefix();
    // Ce qui est posé sans être franc (retenu, en fondu) ou en vol : un ancêtre qui s'y trouve est gardé.
    const standing: TileIndex[] = [];
    for (const [key, tile] of this._tiles) {
      if (!key.startsWith(prefix)) continue;
      const index = indexOfKey(key);
      if (index) (tile.fading ? standing : solid).push(index);
    }
    for (const key of this._pending.keys()) {
      const index = key.startsWith(prefix) ? indexOfKey(key) : null;
      if (index) standing.push(index);
    }
    const covered = coverageIndex(solid, firstDrawableLevel);
    this._leavesUnderAncestor = 0;
    for (const leaf of tiles) {
      if (this._tiles.has(this._key(leaf))) continue;
      const level = covered.coarserOrSelf(leaf);
      if (level !== null && level < leaf.level) this._leavesUnderAncestor += 1;
    }
    if (this._fallbackLevels <= 0) return [];
    const tileset = this._tileset;
    return fallbackAncestors({
      // Sous une feuille régionale, la mosaïque de BASE d'abord : elle couvre même si la région se tait.
      ...(tileset && this._activeRegionals().length > 0
        ? {
            coverLevelAt: (leaf: TileIndex) =>
              this._servingRegional(leaf, tileset) ? tileset.maxLevel : null,
          }
        : {}),
      leaves: tiles,
      painted: (index) => this._tiles.has(this._key(index)),
      solid,
      firstDrawableLevel,
      levels: this._fallbackLevels,
      standing,
      relayGap: this._fallbackLevels + RELAY_MARGIN,
      max: MAX_FALLBACK_TILES,
    });
  }

  private _revive(key: string): boolean {
    const kept = this._retained.get(key);
    if (!kept) return false;
    this._retained.delete(key);
    kept.tile.mesh.visible = true;
    this._tiles.set(key, kept.tile);
    if (kept.relief) this._relief.set(key, kept.relief);
    this._publishRetained();
    return true;
  }

  /** Détruit les retenus trop anciens, d'une autre génération, ou au-delà de la limite (plus vieux d'abord). */
  private _trimRetained(): void {
    if (this._retained.size === 0) return;
    const now = performance.now();
    const current = this._prefix();
    for (const [key, kept] of this._retained) {
      if (!key.startsWith(current) || now - kept.atMs > RETAIN_MS) {
        debugTileLog('retained-expired', key);
        kept.tile.dispose();
        this._retained.delete(key);
      }
    }
    // L'ordre d'insertion d'une Map est l'ordre de sortie : le plus ancien d'abord.
    for (const [key, kept] of this._retained) {
      if (this._retained.size <= this._retainedLimit) break;
      debugTileLog('retained-limit', key);
      kept.tile.dispose();
      this._retained.delete(key);
    }
    this._publishRetained();
  }

  /**
   * La caméra est sortie au-delà de la frontière du moteur : plus de couverture annoncée, plus aucun
   * chargement, mais les carreaux POSÉS sont retenus (masqués) au lieu d'être détruits. Ils sont décodés et
   * sur le GPU : le retour les remontre sans requête, tant que la rétention le permet (`RETAIN_MS`,
   * `RETAIN_BYTES`, `_trimRetained`). Les comptes d'échecs restent : un hôte en panne n'est pas rappelé
   * à chaque va-et-vient.
   */
  private _suspend(): void {
    this._engaged = false;
    this._host?.setMeasuredGroundRadiusKm?.(null);
    this._measuredGroundKm = null;
    this._wanted = new Set();
    if (this._tiles.size > 0 || this._pending.size > 0 || this._state) {
      for (const controller of this._pending.values()) controller.abort();
      this._pending.clear();
      this._queue.length = 0;
      const current = this._prefix();
      for (const [key, tile] of this._tiles) {
        // Une autre génération (un autre jour) ne revient pas : détruite.
        if (!key.startsWith(current)) {
          tile.dispose();
          continue;
        }
        if (tile.fading) tile.finishFade();
        this._retain(key, tile, this._relief.get(key));
      }
      this._tiles.clear();
      this._relief.clear();
      this._held.clear();
      this._heldSinceMs = null;
      this._fadingTiles = 0;
      this._leavesUnderAncestor = 0;
      this._floorLevel = 0;
      this._staleTileset = null;
      this._staleCompare = null;
      this._staleDeadlineMs = Number.POSITIVE_INFINITY;
      if (this._shellScaled) {
        this._host?.setSurfaceShellScale(1);
        this._shellScaled = false;
      }
      if (this._state !== null) {
        this._state = null;
        this._onState(null);
      }
    }
    this._trimRetained();
  }

  private _clear(): void {
    this._engaged = false;
    this._host?.setMeasuredGroundRadiusKm?.(null);
    this._measuredGroundKm = null;
    this._wanted = new Set();
    if (
      this._tiles.size === 0 &&
      this._retained.size === 0 &&
      this._pending.size === 0 &&
      !this._state
    )
      return;
    this._dropEverything();
    if (this._state !== null) {
      this._state = null;
      this._onState(null);
    }
  }

  /**
   * UN CARREAU PLAT REPREND SON RELIEF quand le fournisseur de hauteurs répond de nouveau : sans
   * cela il restait à l'altitude de référence tant qu'il n'était pas détruit puis redemandé, c'est-à-dire
   * aussi longtemps que la vue ne le quittait pas.
   */
  private _upgradeFlatTiles(): void {
    if (!this._heights || this._flat.size === 0) return;
    const now = performance.now();
    if (now - this._flatCheckedAt < FLAT_RETRY_CHECK_MS) return;
    this._flatCheckedAt = now;
    for (const [key, index] of this._flat) {
      const tile = this._tiles.get(key);
      if (!tile) {
        // Gardé pour le retour de la vue : repris à ce moment-là. Parti pour de bon : oublié.
        if (!this._retained.has(key) && !this._pending.has(key))
          this._flat.delete(key);
        continue;
      }
      if (!this._upgrading.has(key)) void this._upgradeTile(key, index, tile);
    }
  }

  private async _upgradeTile(
    key: string,
    index: TileIndex,
    tile: SurfaceTile
  ): Promise<void> {
    this._upgrading.add(key);
    const token = this._heightAbort;
    const relief = await this._reliefFor(index);
    this._upgrading.delete(key);
    // Le relief a changé, ou le carreau n'est plus celui-là : la réponse ne le concerne plus.
    if (!relief || this._heightAbort !== token || this._tiles.get(key) !== tile)
      return;
    tile.applyHeights(relief.heights, relief.skirtDepth);
    this._flat.delete(key);
    this._relief.set(key, { level: relief.level, entry: relief.entry });
    // Un carreau qui porte le relief n'est plus découpé par un plat : la découpe est à refaire.
    this._coverSignature = '';
    this._applyShellScale();
  }

  private _dropEverything(): void {
    this._flat.clear();
    this._upgrading.clear();
    for (const controller of this._pending.values()) controller.abort();
    this._pending.clear();
    this._queue.length = 0;
    this._failed.clear();
    this._unserved.clear();
    this._floorLevel = 0;
    for (const tile of this._tiles.values()) tile.dispose();
    this._tiles.clear();
    for (const kept of this._retained.values()) kept.tile.dispose();
    this._retained.clear();
    this._publishRetained();
    this._fadingTiles = 0;
    this._leavesUnderAncestor = 0;
    this._held.clear();
    this._heldSinceMs = null;
    this._relief.clear();
    this._staleTileset = null;
    this._staleCompare = null;
    this._staleDeadlineMs = Number.POSITIVE_INFINITY;
    // Plus un seul carreau de relief : la sphère livrée reprend sa taille, sinon le corps
    // resterait rétréci de son altitude minimale une fois les carreaux partis.
    if (this._shellScaled) {
      this._host?.setSurfaceShellScale(1);
      this._shellScaled = false;
    }
  }

  /**
   * Hauteurs d'un carreau, prêtes pour `core/tilePatch.ts`, ou `null`.
   *
   * Les altitudes sont converties en unités LOCALES du corps ici, parce que c'est ici qu'on
   * connaît les deux rayons : celui de la sphère RENDUE (le catalogue) et celui de la sphère de
   * référence du modèle d'élévation (le manifeste). Les confondre poserait le relief de la Lune
   * décalé de leur différence, silencieusement.
   */
  private async _reliefFor(imagery: TileIndex): Promise<{
    heights: PatchHeights;
    skirtDepth: number;
    level: number;
    entry: HeightCoverageEntry;
  } | null> {
    const heights = this._heights;
    const host = this._host;
    if (!heights || !host || this._radiusKm <= 0) return null;
    const source = heightTileFor(
      imagery,
      heights.manifest.coverage,
      heights.manifest.matrix
    );
    if (!source) {
      // Le socle est global par construction : n'arriver ici signale une couverture
      // incomplète dans le manifeste, pas une situation normale.
      Logger.warn(
        `[Surface] aucune hauteur pour ${imagery.level}/${imagery.row}/${imagery.column}`
      );
      return null;
    }
    const window = heightWindow(
      imagery,
      source.index,
      heights.manifest.samples
    );
    if (!window) return null;
    const tile = await this._heightUnlessSilent(source.index);
    if (!tile) return null;

    const segments = patchSegments(window.span, MAX_TILE_SEGMENTS);
    const step = window.span / segments;
    // Un carreau collé au bord de sa tuile de hauteurs a besoin de la VOISINE pour sa couronne,
    // sinon sa pente de bord est fausse et une ligne de lumière traverse l'écran. Les voisines
    // sont partagées par tous les carreaux du même bord : on les attend une fois.
    await this._loadNeighbours(source.index, window, tile.samples);
    const apron = segments + 3;
    const unitsPerKm = host.layerRadius / this._radiusKm;
    // Décalage de référentiel : le modèle rapporte ses altitudes à SON rayon, la sphère rendue
    // emploie celui du catalogue. Sur la Lune les deux valent 1737,4 km et le terme est nul ;
    // ailleurs il ne l'est pas, et il ne doit pas être oublié.
    const datumOffsetKm = heights.manifest.datumRadiusKm - this._radiusKm;
    const values = new Float32Array(apron * apron);
    let lowest = Number.POSITIVE_INFINITY;
    let highest = Number.NEGATIVE_INFINITY;
    for (let j = -1; j <= segments + 1; j += 1) {
      for (let i = -1; i <= segments + 1; i += 1) {
        const metres = this._sampleBetween(
          source.index,
          tile,
          window.x0 + i * step,
          window.y0 + j * step
        );
        const displacement = (datumOffsetKm + metres / 1000) * unitsPerKm;
        values[(j + 1) * apron + (i + 1)] = displacement;
        if (displacement < lowest) lowest = displacement;
        if (displacement > highest) highest = displacement;
      }
    }

    // PROFONDEUR DE LA JUPE : le dénivelé du carreau, et rien de plus.
    //
    // Première version : descendre jusqu'à la sphère abaissée, pour ne jamais voir à travers.
    // Mesuré à l'écran le 2026-09-21 : sur la Lune cela fait des murs de dix kilomètres sous
    // CHAQUE carreau, et le bord de chacun se dessine en noir sur toute la vue — le sol
    // ressemblait à un carrelage. Une jupe n'a pas à combler le vide jusqu'au socle : elle
    // n'existe que pour boucher la fissure entre deux carreaux de niveaux voisins, et cette
    // fissure est bornée par le dénivelé du carreau lui-même.
    return {
      heights: { values, segments },
      skirtDepth: Math.max(0, highest - lowest),
      level: source.index.level,
      entry: source.entry,
    };
  }

  /** Charge les tuiles de hauteurs voisines dont la couronne d'un carreau de bord a besoin. */
  private async _loadNeighbours(
    index: TileIndex,
    window: { x0: number; y0: number; span: number },
    samples: number
  ): Promise<void> {
    const last = samples - 1;
    const columns: number[] = [0];
    const rows: number[] = [0];
    if (window.x0 === 0) columns.push(-1);
    if (window.x0 + window.span === last) columns.push(1);
    if (window.y0 === 0) rows.push(-1);
    if (window.y0 + window.span === last) rows.push(1);
    if (columns.length === 1 && rows.length === 1) return;

    const coverage = this._heights?.manifest.coverage ?? [];
    const shape = this._heights?.manifest.matrix;
    const matrix = tileMatrix(index.level, shape);
    const wanted: TileIndex[] = [];
    for (const dRow of rows)
      for (const dColumn of columns) {
        if (dRow === 0 && dColumn === 0) continue;
        const row = index.row + dRow;
        if (row < 0 || row >= matrix.rows) continue;
        const neighbour = {
          level: index.level,
          row,
          column: (index.column + dColumn + matrix.columns) % matrix.columns,
        };
        // Une aire nommée s'arrête quelque part : au-delà de son emprise, la tuile n'a jamais
        // été cuite. La demander reviendrait à recevoir la page de l'application en HTTP 200,
        // donc un avertissement par carreau de bord pour rien. On ne demande que ce que le
        // manifeste DÉCLARE à ce niveau.
        if (
          heightTileFor(neighbour, coverage, shape)?.index.level !== index.level
        )
          continue;
        wanted.push(neighbour);
      }
    await Promise.all(
      wanted.map((neighbour) => this._heightUnlessSilent(neighbour))
    );
  }

  /**
   * L'altitude à une position quelconque de la tuile : entre deux échantillons (un carreau plus fin qu'eux),
   * l'interpolation des quatre voisins.
   */
  private _sampleBetween(
    index: TileIndex,
    tile: HeightTile,
    x: number,
    y: number
  ): number {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    if (fx === 0 && fy === 0) return this._sampleAcrossTiles(index, tile, x, y);
    const at = (column: number, row: number): number =>
      this._sampleAcrossTiles(index, tile, column, row);
    const upper = at(left, top) * (1 - fx) + at(left + 1, top) * fx;
    const lower = at(left, top + 1) * (1 - fx) + at(left + 1, top + 1) * fx;
    return upper * (1 - fy) + lower * fy;
  }

  /**
   * Échantillon de hauteur, en traversant la frontière d'une tuile quand il le faut.
   *
   * La couronne d'un carreau collé au bord de sa tuile de hauteurs tombe DANS LA TUILE
   * VOISINE. Sans cette traversée, `heightMetresAt` borne sur le bord, la pente calculée là y
   * est fausse, et l'éclairage dessine une ligne nette sur toute la largeur de l'écran à chaque
   * frontière de tuile de socle — vu à l'écran le 2026-09-21, et invisible à la relecture.
   *
   * Les colonnes S'ENROULENT (l'antiméridien n'est pas un bord du corps), les lignes NON (il n'y
   * a rien au-delà d'un pôle). Faute de voisine chargée, on borne comme avant : une ligne de
   * lumière vaut mieux qu'une requête de plus au milieu du rendu.
   */
  private _sampleAcrossTiles(
    index: TileIndex,
    tile: HeightTile,
    x: number,
    y: number
  ): number {
    const last = tile.samples - 1;
    if (x >= 0 && x <= last && y >= 0 && y <= last)
      return heightMetresAt(tile, x, y);

    // La grille des hauteurs est celle que le manifeste déclare (celle de l'imagerie du corps,
    // vérifiée à l'attachement) ; ses tuiles ont leurs propres échantillons.
    const matrix = tileMatrix(index.level, this._heights?.manifest.matrix);
    let column = index.column;
    let row = index.row;
    let localX = x;
    let localY = y;
    // Le bord d'une tuile EST la dernière colonne de sa voisine (registre GRILLE) : l'indice
    // global d'un échantillon vaut `colonne × (S − 1) + x`, donc l'échantillon −1 de l'une est
    // l'avant-dernier de l'autre, et le premier au-delà du bord est le DEUXIÈME de la suivante.
    // Un décalage d'un seul échantillon ici empire la couture au lieu de la supprimer — mesuré.
    if (x < 0) {
      column = (column - 1 + matrix.columns) % matrix.columns;
      localX = last + x;
    } else if (x > last) {
      column = (column + 1) % matrix.columns;
      localX = x - last;
    }
    if (y < 0) {
      if (row === 0) return heightMetresAt(tile, x, y);
      row -= 1;
      localY = last + y;
    } else if (y > last) {
      if (row >= matrix.rows - 1) return heightMetresAt(tile, x, y);
      row += 1;
      localY = y - last;
    }
    const neighbour = this._heightTiles.get(
      tileKey({ level: index.level, row, column })
    );
    if (!neighbour) return heightMetresAt(tile, x, y);
    return heightMetresAt(neighbour, localX, localY);
  }

  /**
   * Altitude du sol sous un point visé, lue dans les tuiles DÉJÀ chargées (jamais une requête
   * de plus : cette lecture sert un panneau de diagnostic, pas le rendu).
   */
  private _groundElevationAt(
    centre: { latitudeDeg: number; longitudeDeg: number },
    level: number
  ): number | null {
    const heights = this._heights;
    const tileset = this._tileset;
    if (!heights || !tileset) return null;
    const imagery = tileIndexAt(
      level,
      centre.latitudeDeg,
      centre.longitudeDeg,
      tileset.matrix
    );
    const source = heightTileFor(
      imagery,
      heights.manifest.coverage,
      heights.manifest.matrix
    );
    if (!source) return null;
    const tile = this._heightTiles.get(tileKey(source.index));
    if (!tile) return null;
    const bounds = tileBounds(source.index, heights.manifest.matrix);
    const x =
      ((centre.longitudeDeg - bounds.west) / (bounds.east - bounds.west)) *
      (tile.samples - 1);
    const y =
      ((bounds.north - centre.latitudeDeg) / (bounds.north - bounds.south)) *
      (tile.samples - 1);
    return heightMetresAt(tile, Math.round(x), Math.round(y));
  }

  /**
   * LE RELIEF ATTACHÉ, OFFERT À LA MESURE (GAL-SURFACE-SCIENCE-001). Rien de nouveau : la mesure lit les tuiles
   * par `_heightTile`, donc par le CACHE BORNÉ (32 tuiles), le dédoublonnage des requêtes en vol, le retard des
   * échecs et l'annulation à l'attachement que le rendu emploie déjà. `isCurrent` devient faux dès que le relief
   * attaché change ou se détache : une mesure en vol sait alors qu'elle est périmée. `null` sans relief.
   */
  heightSource(): HeightMeasureSource | null {
    const heights = this._heights;
    const token = this._heightAbort;
    if (!heights || !token) return null;
    return {
      setId: heights.set.id,
      title: heights.set.title,
      credit: heights.set.credit,
      acquired: heights.set.acquired,
      model: heights.manifest,
      tile: (index) => this._heightTile(index),
      peek: (index) => this._heightTiles.get(tileKey(index)),
      isCurrent: () => this._heights === heights && this._heightAbort === token,
      attachment: token.signal,
    };
  }

  /**
   * La hauteur qu'un carreau d'IMAGERIE attend. Une tuile de hauteurs qui s'est déjà tue est redemandée sans
   * qu'il l'attende : sinon chaque reprise gardait toutes les places d'imagerie jusqu'à l'échéance.
   */
  private _heightUnlessSilent(index: TileIndex): Promise<HeightTile | null> {
    const key = tileKey(index);
    if ((this._heightFailed.get(key)?.silences ?? 0) === 0)
      return this._heightTile(index);
    void this._heightTile(index);
    return Promise.resolve(this._heightTiles.get(key) ?? null);
  }

  /** Une tuile de hauteurs, du cache ou du réseau. `null` si elle a échoué. */
  private async _heightTile(index: TileIndex): Promise<HeightTile | null> {
    const heights = this._heights;
    if (!heights) return null;
    // Le JETON de cet attachement de relief : le contrôleur d'annulation, remplacé à chaque changement
    // de relief et au détachement. Une réponse qui revient après un changement n'appartient plus à
    // ce relief : elle ne nourrit pas le cache du nouveau et ne marque pas une clé en échec.
    const token = this._heightAbort;
    const key = tileKey(index);
    const cached = this._heightTiles.get(key);
    if (cached) return cached;
    const failure = this._heightFailed.get(key);
    if (
      failure &&
      (performance.now() < failure.holdUntil ||
        isTileRetryPending(failure.at, failure.failures, performance.now()))
    )
      return null;
    let pending = this._heightPending.get(key);
    if (!pending) {
      const signal = token!.signal;
      const url = heightTilePath(heights.manifest, index);
      pending = withDeadline(
        signal,
        loadDeadline(failure?.silences ?? 0),
        (child, onHeaders) => this._fetchHeights(url, child, onHeaders)
      ).then((bytes) => decodeHeightTile(bytes, index));
      // Un échec est celui de la REQUÊTE, compté ici UNE fois, quel que soit le nombre de
      // consommateurs qui attendent la même promesse (sinon trois attentes triplaient le
      // décompte : le retard de 8 s passait à 32 s dès le premier échec).
      pending.catch((error: unknown) => {
        if (
          (error as Error)?.name === 'AbortError' ||
          this._heightAbort !== token
        )
          return;
        const previous = this._heightFailed.get(key);
        const now = performance.now();
        this._heightFailed.set(key, {
          at: now,
          failures: (previous?.failures ?? 0) + 1,
          silences:
            (previous?.silences ?? 0) +
            (error instanceof LoadTimeoutError ? 1 : 0),
          holdUntil:
            error instanceof TileHttpError && error.retryAfterMs !== null
              ? now + error.retryAfterMs
              : -Infinity,
        });
        Logger.warn(
          `[Surface] hauteurs non chargées : ${(error as Error)?.message}`
        );
      });
      this._heightPending.set(key, pending);
    }
    const mine = pending;
    try {
      const tile = await mine;
      if (this._heightAbort !== token) return null;
      this._heightFailed.delete(key);
      const already = this._heightTiles.get(key);
      if (already) return already;
      // Cache BORNÉ : une descente n'emploie qu'une poignée de tuiles, mais une session qui
      // approche le même corps vingt fois de suite finirait par garder le socle entier en
      // mémoire (512 tuiles de 132 Ko sur la Lune). La plus anciennement posée s'en va.
      if (this._heightTiles.size >= MAX_CACHED_HEIGHT_TILES) {
        const oldest = this._heightTiles.keys().next().value;
        if (oldest !== undefined) this._heightTiles.delete(oldest);
      }
      this._heightTiles.set(key, tile);
      return tile;
    } catch {
      // L'échec (ou l'annulation) est déjà traité, une fois, à la création de la promesse.
      return null;
    } finally {
      // Seulement SA propre entrée : celle d'un relief plus récent, de même clé, reste.
      if (this._heightPending.get(key) === mine)
        this._heightPending.delete(key);
    }
  }

  /**
   * Abaisse l'enveloppe livrée sous le relief, une seule fois par attachement, du facteur que le
   * cuiseur a MESURÉ contre le globe rendu (`figureFloorRatio`, ligne 45.3). L'ancienne règle
   * (minimum des hauteurs rapporté à une sphère) aurait rétréci le globe de Cérès de 8 % : son
   * relief est cuit contre une sphère de 470 km alors que son globe est aplati.
   */
  private _applyShellScale(): void {
    const heights = this._heights;
    const host = this._host;
    if (!heights || !host || this._shellScaled) return;
    const factor = heights.manifest.figureFloorRatio;
    if (!(factor > 0) || factor >= 1) return;
    host.setSurfaceShellScale(factor);
    this._shellScaled = true;
  }

  /** Fait avancer le fondu d'entrée de chaque carreau qui apparaît (`core/tileFade.ts`). */
  private _advanceFades(): void {
    if (this._fadingTiles === 0) return;
    const now = performance.now();
    this._revealHeld(now);
    let fading = 0;
    for (const tile of this._tiles.values()) {
      if (tile.advanceFade(now)) fading += 1;
    }
    this._fadingTiles = fading;
  }

  /** Montre ensemble les ancêtres déjà décodés, sans attendre les feuilles (`core/tileFallback.coarseGroup`). */
  private _revealCoarse(
    leaves: readonly TileIndex[],
    firstDrawableLevel: number
  ): void {
    if (this._fallbackLevels <= 0 || this._held.size === 0) return;
    const prefix = this._prefix();
    const shown: TileIndex[] = [];
    const held: TileIndex[] = [];
    for (const [key, tile] of this._tiles) {
      if (!key.startsWith(prefix)) continue;
      const index = indexOfKey(key);
      if (index) (tile.held ? held : shown).push(index);
    }
    const now = performance.now();
    for (const index of coarseGroup({
      leaves,
      shown,
      held,
      firstDrawableLevel,
      relayGap: this._fallbackLevels + RELAY_MARGIN,
    })) {
      const tile = this._tiles.get(this._key(index));
      if (!tile?.held) continue;
      tile.startFade(now);
      this._held.delete(tile);
    }
    // L'horloge des feuilles continue : montrer le sol grossier ne doit pas retarder la netteté d'autant.
  }

  /**
   * Montre d'un coup les carreaux retenus quand `shouldReveal` le décide : le même instant de
   * départ pour tous, donc un fondu commun et non une surface qui pousse carreau par carreau.
   */
  private _revealHeld(nowMs: number): void {
    if (this._held.size === 0 || this._heldSinceMs === null) return;
    if (
      !shouldReveal({
        heldSinceMs: this._heldSinceMs,
        nowMs,
        missing: this._missing,
        inFlight: this._pending.size + this._queue.length,
      })
    )
      return;
    for (const tile of this._held) tile.startFade(nowMs);
    this._held.clear();
    this._heldSinceMs = null;
  }

  /**
   * Ce que la surface a encore à faire : carreaux en vol, et carreaux en train d'apparaître.
   * Publié sur le canvas (`data-surface-busy`) pour que les tests attendent la scène FINIE ;
   * `data-textures-loading` ne couvre pas ces carreaux, qui ne passent pas par `TextureSystem`.
   */
  get busyCount(): number {
    return this._pending.size + this._queue.length + this._fadingTiles;
  }

  /**
   * Un échec récent se retient ; passé le retard (`tileRetryDelayMs`) la tuile redevient
   * demandable. L'entrée RESTE : son compte d'échecs fait doubler le retard au prochain échec.
   */
  private _isFailedRecently(key: string): boolean {
    const entry = this._failed.get(key);
    if (entry === undefined) return false;
    const now = performance.now();
    return (
      now < entry.holdUntil || isTileRetryPending(entry.at, entry.failures, now)
    );
  }

  /** L'hôte qui sert cette tuile : la région qui la couvre, sinon le jeu de base. */
  private _providerFor(index: TileIndex): string {
    const tileset = this._tileset;
    if (!tileset) return '';
    const serving = this._servingRegional(index, tileset);
    return providerOf((serving?.tileset ?? tileset).service.template);
  }

  /**
   * Remplit les places libres, dans l'ordre de la file, en sautant les tuiles d'un hôte qui occupe déjà sa part
   * (un hôte muet n'en garde qu'un tiers, `core/providerHealth`) ou qui a demandé d'attendre.
   */
  private _pump(): void {
    const max = this._budget.maxConcurrentLoads;
    const now = performance.now();
    while (this._pending.size < max && this._queue.length > 0) {
      const busy = new Map<string, number>();
      for (const controller of this._pending.values()) {
        const provider = this._providerOfLoad.get(controller) ?? '';
        busy.set(provider, (busy.get(provider) ?? 0) + 1);
      }
      const at = this._queue.findIndex((index) => {
        const provider = this._providerFor(index);
        return (
          !this._health.held(provider, now) &&
          (busy.get(provider) ?? 0) < this._health.slots(provider, max)
        );
      });
      if (at < 0) return;
      void this._load(this._queue.splice(at, 1)[0]!);
    }
  }

  /**
   * Une tuile d'imagerie sous échéance : réseau, corps et décodage. Ce que l'hôte a fait (répondu, rien dit,
   * demandé d'attendre) est retenu pour les suivantes.
   */
  private _fetchBounded(
    url: string,
    signal: AbortSignal,
    silences: number
  ): Promise<ImageBitmap> {
    const provider = providerOf(url);
    const startedAt = performance.now();
    return withDeadline(
      signal,
      loadDeadline(Math.max(silences, this._health.silences(provider))),
      (child, onHeaders) => this._fetchTile(url, child, onHeaders),
      (late) => late.close?.()
    ).then(
      (image) => {
        this._health.answered(provider);
        return image;
      },
      (error: unknown) => {
        const now = performance.now();
        if (error instanceof LoadTimeoutError) {
          this._health.silent(provider, startedAt, now);
          this._onTimeout();
        } else if (error instanceof TileHttpError) {
          this._health.answered(provider);
          const wait =
            error.retryAfterMs ??
            (error.status === 429 ? RATE_LIMIT_FLOOR_MS : null);
          if (wait !== null) this._health.hold(provider, now + wait);
        }
        throw error;
      }
    );
  }

  /**
   * Les couleurs de l'image de base sous une photo aérienne nationale, ou `null` si la photo ne les demande pas, si
   * la base est trop grossière pour en donner au moins deux cases par côté à la tuile la plus fine, ou si elle manque :
   * la photo se montre alors telle quelle.
   */
  private async _baseTonesFor(
    index: TileIndex,
    base: SurfaceTileset,
    entry: RegionalBinding,
    signal: AbortSignal,
    silences: number
  ): Promise<Float32Array | null> {
    const { waterFromBase, tintFromBase } = entry.tileset;
    if (!waterFromBase && !tintFromBase) return null;
    const finest = regionalMaxLevel(
      base.matrix,
      entry.source.publishedPixelsPerDegree
    );
    const cells =
      base.matrix.tileSizePx /
      TONE_CELL_BASE_PX /
      2 ** (finest - base.maxLevel);
    if (waterFromBase && cells < 2) return null;
    const { ancestor } = baseCrop(index, base.maxLevel)!;
    const means = (at: TileIndex): Promise<Float32Array | null> =>
      this._rememberedTones(tileUrl(base.service, at), async (url) => {
        const image = await this._fetchBounded(url, signal, silences);
        const tones = baseTones(image);
        image.close?.();
        return tones;
      });
    try {
      const own = await means(ancestor);
      if (!own || !tintFromBase) return own;
      return await this._rememberedTones(
        `teinte ${tileUrl(base.service, ancestor)}`,
        async () => {
          const { columns, rows } = tileMatrix(ancestor.level, base.matrix);
          // Les images arrivent tête en bas : la première rangée est celle du SUD.
          const around = [1, 0, -1].flatMap((south) =>
            [-1, 0, 1].map((east) => ({
              level: ancestor.level,
              row: ancestor.row + south,
              column: (ancestor.column + east + columns) % columns,
            }))
          );
          return regionalTint(
            await Promise.all(
              around.map((at, i) =>
                i === 4
                  ? own
                  : at.row < 0 || at.row >= rows
                    ? null
                    : means(at).catch((error: unknown) => {
                        if (signal.aborted) throw error;
                        return null;
                      })
              )
            )
          );
        }
      );
    } catch (error) {
      if (signal.aborted) throw error;
      return null;
    }
  }

  /** Des couleurs de la base déjà calculées, ou calculées maintenant et gardées (les plus anciennes s'en vont). */
  private async _rememberedTones(
    key: string,
    read: (key: string) => Promise<Float32Array | null>
  ): Promise<Float32Array | null> {
    const known = this._baseTones.get(key);
    if (known) return known;
    const tones = await read(key);
    if (tones) {
      this._baseTones.set(key, tones);
      if (this._baseTones.size > MAX_BASE_TONES)
        this._baseTones.delete(this._baseTones.keys().next().value!);
    }
    return tones;
  }

  /** L'image d'une tuile : une adresse, ou les carreaux Web Mercator qui la composent. */
  private async _fetchImage(
    service: TileService,
    index: TileIndex,
    signal: AbortSignal,
    silences: number
  ): Promise<ImageBitmap> {
    if (!service.webMercator)
      return this._fetchBounded(tileUrl(service, index), signal, silences);
    const sizePx = service.matrix!.tileSizePx;
    const pieces = mercatorPieces(
      tileBounds(index, service.matrix),
      sizePx,
      service.webMercator.maxZoom
    );
    const images = await Promise.allSettled(
      pieces.map((piece) =>
        this._fetchBounded(mercatorTileUrl(service, piece), signal, silences)
      )
    );
    try {
      const failed = images.find((image) => image.status === 'rejected');
      if (failed) throw failed.reason;
      return await composeMercator(
        pieces,
        images.map(
          (image) => (image as PromiseFulfilledResult<ImageBitmap>).value
        ),
        sizePx
      );
    } finally {
      for (const image of images)
        if (image.status === 'fulfilled') image.value.close?.();
    }
  }

  private async _load(index: TileIndex): Promise<void> {
    const tileset = this._tileset;
    const compareSet = this._compare;
    const host = this._host;
    if (!tileset || !host) return;
    const key = this._key(index);
    const controller = new AbortController();
    this._providerOfLoad.set(controller, this._providerFor(index));
    this._pending.set(key, controller);
    const silences = this._failed.get(key)?.silences ?? 0;
    const bitmaps: ImageBitmap[] = [];
    const release = () => {
      for (const image of bitmaps) image.close?.();
    };

    try {
      // Avec un rideau, les DEUX images de la tuile : le carreau ne se montre qu'avec les deux,
      // sans quoi un côté de la ligne afficherait l'autre année sans le dire.
      // Au-delà de la base, la source régionale sert la tuile, demandée sur la grille de la base.
      // Un carreau au-delà de la base que la région ne sert pas (à cheval sur sa frontière) montre
      // son morceau de l'image de son ancêtre au niveau maximal de la base (`baseCrop`).
      const serving = this._servingRegional(index, tileset);
      const load = async (entry: RegionalBinding | null) => {
        const primary = entry
          ? {
              ...entry.tileset,
              service: { ...entry.tileset.service, matrix: tileset.matrix },
            }
          : tileset;
        const crop = entry ? null : baseCrop(index, tileset.maxLevel);
        const asked = crop?.ancestor ?? index;
        const [image, compareImage] = await Promise.all(
          [primary, ...(compareSet ? [compareSet] : [])].map((set) =>
            this._fetchImage(
              set.service,
              asked,
              controller.signal,
              silences
            ).then((loaded) => {
              bitmaps.push(loaded);
              return loaded;
            })
          )
        );
        return { primary, crop, image, compareImage, entry };
      };
      let loaded: Awaited<ReturnType<typeof load>>;
      if (serving) {
        try {
          loaded = await load(serving);
          // Un pixel non opaque est un TROU de la mosaïque, que le GPU peindrait en noir : la tuile
          // montre l'image de la base. Seul un PNG peut en porter un (le JPEG est toujours opaque).
          if (
            (serving.tileset.service.template.endsWith('.png') ||
              serving.tileset.service.webMercator) &&
            this._hasHoles(loaded.image)
          )
            throw new RegionalMiss(`trou dans ${serving.tileset.id}`);
          if (
            serving.tileset.whiteWhereMissing &&
            isWhiteSomewhere(loaded.image!)
          )
            throw new RegionalMiss(`pas de photo dans ${serving.tileset.id}`);
          const tones = await this._baseTonesFor(
            index,
            tileset,
            serving,
            controller.signal,
            silences
          );
          if (tones) {
            const matched = await (
              serving.tileset.tintFromBase ? tinted : toneMatched
            )(loaded.image!, tones, baseCrop(index, tileset.maxLevel)!);
            if (matched !== loaded.image) {
              loaded.image!.close?.();
              bitmaps[bitmaps.indexOf(loaded.image!)] = matched;
              // Son eau a maintenant la couleur de celle de la base : elle reçoit la même mise à l'océan.
              loaded = {
                ...loaded,
                image: matched,
                primary: serving.tileset.waterFromBase
                  ? { ...loaded.primary, oceanMatch: tileset.oceanMatch }
                  : loaded.primary,
              };
            }
          }
        } catch (error) {
          const missing =
            error instanceof RegionalMiss ||
            (error instanceof TileHttpError && error.status === 404);
          if (!missing) throw error;
          // Une réponse devenue obsolète (tuile abandonnée, corps quitté) ne laisse aucune trace :
          // elle ne doit pas marquer manquante une tuile d'une vue ou d'un corps à venir.
          if (this._pending.get(key) !== controller || this._host !== host) {
            release();
            return;
          }
          // L'image écartée ne servira à rien : la mémoire qu'elle tient est rendue tout de suite.
          for (const dropped of bitmaps.splice(0)) dropped.close?.();
          this._unserved.add(key);
          if (this._unserved.size > MAX_TRACKED_FAILURES) {
            const oldest = this._unserved.values().next().value;
            if (oldest !== undefined) this._unserved.delete(oldest);
          }
          loaded = await load(null);
        }
      } else loaded = await load(null);
      const {
        primary,
        crop,
        image: bitmap,
        compareImage: compareBitmap,
        entry: usedRegional,
      } = loaded;
      // La cible a pu changer pendant le vol : ne rien poser sur un corps qu'on a quitté, ni
      // un carreau qu'on vient d'abandonner.
      if (this._pending.get(key) !== controller || this._host !== host) {
        release();
        return;
      }
      // Le relief est demandé APRÈS l'image : une tuile de hauteurs sert des dizaines de
      // carreaux, donc seul le premier attend le réseau. Un échec de hauteurs ne retire pas
      // l'imagerie — le carreau est alors posé plat, et le bandeau ne parle pas de relief.
      const relief = await this._reliefFor(index);
      if (this._pending.get(key) !== controller || this._host !== host) {
        release();
        return;
      }
      // L'image est déjà retournée dans le bitmap (cf. `defaultFetcher`) : ne pas la retourner
      // une seconde fois. Three ignore ce drapeau pour un ImageBitmap, on le pose pour que le
      // code dise la même chose que le GPU.
      const textureOf = (image: ImageBitmap) => {
        const texture = new THREE.Texture();
        texture.image = image;
        texture.flipY = false;
        return texture;
      };
      const texture = textureOf(bitmap!);
      if (crop) {
        texture.offset.set(crop.offset[0], crop.offset[1]);
        texture.repeat.set(crop.repeat, crop.repeat);
      }
      const tile = new SurfaceTile({
        index,
        radius: host.layerRadius,
        figure: host.figure ?? null,
        shape: tileset.matrix,
        material: this._toneMatched(
          host.createSurfaceOverlayMaterial(primary.oceanMatch, {
            index,
            shape: tileset.matrix,
          }),
          tileset.body
        ),
        releaseMaterial: (material) =>
          host.releaseSurfaceOverlayMaterial(material),
        ...(relief
          ? { heights: relief.heights, skirtDepth: relief.skirtDepth }
          : {}),
        ...(tileset.coverageFeather ? { coverageFeather: true } : {}),
        ...(primary.noData ? { noData: primary.noData } : {}),
      });
      this._decorate?.(tile.mesh.material as THREE.Material);
      // Arrivé après que la vue l'a quitté : posé SANS fondu, masqué, gardé pour le retour.
      const stillWanted = this._wanted.has(key);
      if (host.airless && host.setGroundTone) tile.tone = tileTone(bitmap!);
      tile.setTexture(
        texture,
        compareBitmap ? textureOf(compareBitmap) : undefined,
        stillWanted && !prefersReducedMotion()
          ? this._groupReveal
            ? 'hold'
            : performance.now()
          : undefined
      );
      this._served.set(tile, {
        regional: usedRegional,
        // Le niveau de la donnée : celui de l'ancêtre de la base quand la tuile en montre un morceau.
        dataLevel: usedRegional || !crop ? index.level : tileset.maxLevel,
        tileset: primary,
      });
      host.attachSpinningChild(tile.mesh);
      // Plat faute de réponse, et non faute de couverture : les hauteurs seront redemandées.
      const heightsDue =
        !relief &&
        this._heights !== null &&
        heightTileFor(
          index,
          this._heights.manifest.coverage,
          this._heights.manifest.matrix
        ) !== null;
      if (heightsDue) this._flat.set(key, index);
      else this._flat.delete(key);
      if (!stillWanted) {
        this._retain(
          key,
          tile,
          relief ? { level: relief.level, entry: relief.entry } : undefined
        );
        // Réussite : carreau construit, posé et retenu pour le retour de la vue.
        this._failed.delete(key);
        return;
      }
      this._tiles.set(key, tile);
      if (tile.fading) this._fadingTiles += 1;
      if (tile.held) {
        this._held.add(tile);
        this._heldSinceMs ??= performance.now();
      }
      if (relief) {
        this._relief.set(key, { level: relief.level, entry: relief.entry });
        this._applyShellScale();
      }
      // Réussite : carreau construit, posé et rattaché. Pas avant : si la pose échoue, le retard
      // doit continuer de croître au lieu de repartir de 8 s. Une réponse obsolète, une erreur
      // ou une annulation ne solde rien.
      this._failed.delete(key);
    } catch (error) {
      // L'autre image de la paire, encore en vol, ne servirait plus à rien.
      controller.abort();
      release();
      if ((error as Error)?.name === 'AbortError') return;
      // Un échec se RETIENT : sans cela la même tuile serait redemandée à chaque frame, et
      // un service en panne recevrait soixante requêtes par seconde.
      const previous = this._failed.get(key);
      const failures = (previous?.failures ?? 0) + 1;
      const now = performance.now();
      const wait = error instanceof TileHttpError ? error.retryAfterMs : null;
      // 404 et 410 : le service dit que la tuile n'existe pas, ce n'est plus une latence (`core/staleCoverage.ts`).
      const confirmed =
        error instanceof TileHttpError &&
        (error.status === 404 || error.status === 410);
      this._failed.delete(key);
      this._failed.set(key, {
        at: now,
        failures,
        confirmed,
        silences:
          (previous?.silences ?? 0) +
          (error instanceof LoadTimeoutError ? 1 : 0),
        holdUntil: wait === null ? -Infinity : now + wait,
      });
      if (this._failed.size > MAX_TRACKED_FAILURES) {
        const oldest = this._failed.keys().next().value;
        if (oldest !== undefined) this._failed.delete(oldest);
      }
      Logger.warn(`[Surface] tuile non chargée : ${(error as Error)?.message}`);
    } finally {
      if (this._pending.get(key) === controller) this._pending.delete(key);
      this._pump();
    }
  }
}

/** Durée maximale de rétention d'un carreau masqué, en ms. */
const RETAIN_MS = 45_000;

/**
 * LA COUVERTURE RÉELLE, pour la mesure (`?debug-surface` seulement, GAL-SURFACE-MULTILOD-001) : à chaque
 * passe, les carreaux voulus, ceux qui manquent, et ceux qui manquent SANS qu'aucun carreau posé ne
 * les couvre (un parent gardé, un enfant déjà là) : là, c'est la texture globale qui se voit. Cumul des
 * passes dans `window.__surfaceCoverage` (bornée), lu par `scripts/measure-surface-continuity.mjs`.
 */
function debugCoverage(
  painted: ReadonlyMap<string, { fading: boolean }>,
  wanted: readonly TileIndex[],
  missing: readonly TileIndex[],
  unshown: readonly TileIndex[],
  level: number,
  inFlight: number,
  firstDrawableLevel: number,
  prefix: string,
  matrix: TileMatrixShape,
  centre: { latitudeDeg: number; longitudeDeg: number },
  engine: string,
  tilesetId: string,
  bestShown: Map<string, number>,
  newGeneration: string | null,
  staleSolidBounds: readonly TileBounds[]
): void {
  if (!DEBUG_SURFACE_COVERAGE) return;
  // Une nouvelle génération (autre jeu) repart de zéro : l'ancienne se voyait encore dessous, ce n'est pas un recul.
  if (newGeneration !== null) bestShown.clear();
  const solid: TileIndex[] = [];
  for (const [key, tile] of painted) {
    if (tile.fading || !key.startsWith(prefix)) continue;
    const index = indexOfKey(key);
    if (index) solid.push(index);
  }
  // Le niveau RÉELLEMENT MONTRÉ sous la caméra : le carreau franc (visible et opaque) le plus fin qui couvre le
  // point visé, 0 si seule la sphère livrée se voit (GAL-SURFACE-MONOTONIC-LOD-001).
  let shownLevel = 0;
  for (const index of solid)
    if (
      index.level > shownLevel &&
      boundsContain(tileBounds(index, matrix), centre)
    )
      shownLevel = index.level;
  // Le DÉFICIT de finesse d'un carreau voulu absent : les niveaux entre lui et ce qui se voit à sa place
  // (son ancêtre posé le plus fin ; à défaut, la texture globale, un cran sous le premier niveau peint).
  // Un enfant déjà posé le couvre en partie : déficit compté nul.
  let uncovered = 0;
  let deficit = 0;
  // Même index que le repli (temps proportionnel à carreaux × profondeur, pas au produit des listes).
  const covered = coverageIndex(solid, firstDrawableLevel);
  // Ce qui n'est pas FRANC (absent, retenu à l'opacité 0 ou en fondu) : un carreau posé mais invisible ne couvre
  // rien, et seule sa mesure fait voir un recul (le journal ne regardait que les absents).
  for (const m of unshown) {
    const self = covered.coarserOrSelf(m);
    const finer = self === m.level || covered.hasFiner(m);
    const best = self !== null && self < m.level ? self : null;
    if (finer) continue;
    if (best === null) {
      uncovered += 1;
      deficit += m.level - (firstDrawableLevel - 1);
    } else deficit += m.level - best;
  }
  // LES RECULS PAR CELLULE : pour chaque feuille voulue, le niveau du carreau franc qui la couvre (le sien, un
  // ancêtre, ou un descendant ; 0 = la sphère livrée). Une cellule (ancêtre de la feuille au plus au niveau
  // `premier peint + 2`) garde le meilleur niveau montré ; elle RECULE quand le meilleur de ses feuilles passe
  // sous lui. Un parent retiré avant que son enfant soit visible se lit ici, pas dans `uncovered`.
  let regressedCells = 0;
  let regressedDepth = 0;
  const cellBest = new Map<string, number>();
  for (const leaf of wanted) {
    const self = covered.coarserOrSelf(leaf);
    const shown =
      self !== null ? self : covered.hasFiner(leaf) ? leaf.level : 0;
    const cell = ancestorAt(leaf, Math.min(leaf.level, firstDrawableLevel + 2));
    const key = tileKey(cell);
    cellBest.set(key, Math.max(cellBest.get(key) ?? 0, shown));
  }
  for (const [key, shown] of cellBest) {
    const before = bestShown.get(key) ?? 0;
    if (shown < before) {
      regressedCells += 1;
      regressedDepth = Math.max(regressedDepth, before - shown);
    } else bestShown.set(key, shown);
  }
  if (bestShown.size > 4096) bestShown.clear();
  // La couverture VISIBLE, toutes générations et toutes grilles confondues : une feuille voulue n'est découverte
  // que si ni un carreau franc de la génération courante (le sien, un ancêtre, un descendant) ni un carreau
  // franc de l'ancienne ne la recouvre. Le suivi par cellule ci-dessus repart de zéro à chaque génération ; celui-ci non.
  let uncoveredAnyGen = 0;
  for (const leaf of wanted) {
    if (covered.coarserOrSelf(leaf) !== null || covered.hasFiner(leaf))
      continue;
    const own = tileBounds(leaf, matrix);
    const underStale = staleSolidBounds.some(
      (b) =>
        b.west < own.east - 1e-9 &&
        b.east > own.west + 1e-9 &&
        b.south < own.north - 1e-9 &&
        b.north > own.south + 1e-9
    );
    if (!underStale) uncoveredAnyGen += 1;
  }
  const w = window as unknown as {
    __surfaceCoverage?: {
      t: number;
      wanted: number;
      regressedCells: number;
      regressedDepth: number;
      uncoveredAnyGen: number;
      engine: string;
      tileset: string;
      missing: number;
      unshown: number;
      shownLevel: number;
      uncovered: number;
      deficit: number;
      resident: number;
      level: number;
      inFlight: number;
    }[];
  };
  const log = (w.__surfaceCoverage ??= []);
  log.push({
    t: Math.round(performance.now()),
    wanted: wanted.length,
    // Le journal est commun à tous les exemplaires du moteur (la surface, la coque de nuages) : sans leur nom,
    // leurs passes s'entrelacent et un niveau montré par l'un se lit comme un recul de l'autre.
    engine,
    tileset: tilesetId,
    regressedCells,
    regressedDepth,
    uncoveredAnyGen,
    missing: missing.length,
    unshown: unshown.length,
    shownLevel,
    uncovered,
    deficit,
    resident: painted.size,
    level,
    inFlight,
  });
  if (log.length > 20000) log.splice(0, log.length - 20000);
}

/**
 * Niveaux au-dessus d'une feuille découverte où chercher son ancêtre de repli : 3, fixé par la mesure
 * (GAL-SURFACE-MULTILOD-001). `?surface-fallback=0` coupe le repli : retour arrière immédiat et mesure A/B
 * sur le même build (`scripts/measure-surface-continuity.mjs --query surface-fallback=0`).
 */
const SURFACE_PARAMS =
  typeof location === 'undefined'
    ? new URLSearchParams()
    : new URLSearchParams(location.search);
const FALLBACK_LEVELS = Number(SURFACE_PARAMS.get('surface-fallback') ?? '3');
/**
 * Le relais (`core/tileFallback`, `relayGap`) : une feuille redemande un ancêtre plus proche quand ce qui la couvre est
 * plus grossier qu'elle de plus de tant de niveaux EN PLUS du repli. À 1, chaque relais gagne au moins deux niveaux.
 */
const RELAY_MARGIN = 1;
/** Au plus tant d'ancêtres de repli à la fois : la mémoire graphique reste bornée. */
const MAX_FALLBACK_TILES = 24;
/** La mesure de couverture (`?debug-surface`), lue une fois : un essai peut remplacer `window` sans `location`. */
const DEBUG_SURFACE_COVERAGE = SURFACE_PARAMS.has('debug-surface');

/** Journal des libérations de carreaux (`?debug-surface` seulement) : `window.__tileLog`. */
function debugTileLog(
  reason: string,
  key: string,
  extra?: Record<string, number>
): void {
  if (!hasDebugFlag('debug-surface')) return;
  const w = window as unknown as { __tileLog?: unknown[] };
  (w.__tileLog ??= []).push({
    t: Math.round(performance.now()),
    reason,
    key,
    ...extra,
  });
}
/** Compteur d'exemplaires du moteur (un par corps peint, plus un par coque de nuages). */
let engineSequence = 0;

/**
 * Les carreaux retenus à l'instant, UN enregistrement par exemplaire du moteur, pour la mesure
 * (`?debug-surface` seulement) : `window.__surfaceRetained[clé]`. `estimatedBytes` est une ESTIMATION du
 * cache (nombre × octets d'une image RGBA avec mipmaps), pas une mesure du pilote : celle-ci vient du
 * registre de `?debug-perf` (`core/gpuLedger.ts`).
 */
function debugRetained(
  key: string,
  tileset: string | null,
  count: number,
  estimatedBytes: number
): void {
  if (!DEBUG_SURFACE_COVERAGE) return;
  const w = window as unknown as {
    __surfaceRetained?: Record<
      string,
      {
        t: number;
        tileset: string | null;
        count: number;
        estimatedBytes: number;
      }
    >;
  };
  (w.__surfaceRetained ??= {})[key] = {
    t: Math.round(performance.now()),
    tileset,
    count,
    estimatedBytes: Math.round(estimatedBytes),
  };
}
/** Mémoire d'images que les carreaux masqués ont le droit de garder (hors relief). */
const RETAIN_BYTES = 64 * 1024 * 1024;

function tileKey(index: TileIndex): string {
  return `${index.level}/${index.row}/${index.column}`;
}

/**
 * Le plus haut relief du système solaire au-dessus de son sol moyen, en km (Olympus Mons, ~22 km) :
 * un sommet dépasse l'horizon géométrique, et le carreau qui le porte doit rester candidat. Une
 * borne commune à tous les corps, plutôt qu'une valeur par corps à entretenir : elle ne coûte que
 * quelques carreaux GROSSIERS au-delà de l'horizon, qu'aucun grossissement ne fait subdiviser.
 */
const HIGHEST_RELIEF_KM = 22;

/** Angle au centre entre la visée et un point géographique, en radians. */
function angularDistance(
  from: { latitudeDeg: number; longitudeDeg: number },
  latitudeDeg: number,
  longitudeDeg: number
): number {
  const rad = Math.PI / 180;
  const c =
    Math.sin(from.latitudeDeg * rad) * Math.sin(latitudeDeg * rad) +
    Math.cos(from.latitudeDeg * rad) *
      Math.cos(latitudeDeg * rad) *
      Math.cos((longitudeDeg - from.longitudeDeg) * rad);
  return Math.acos(Math.min(1, Math.max(-1, c)));
}

/** L'indice d'un carreau, relu dans sa clé (`génération|niveau/ligne/colonne`). */
function indexOfKey(key: string): TileIndex | null {
  const match = /\|(\d+)\/(\d+)\/(\d+)$/.exec(key);
  if (!match) return null;
  return {
    level: Number(match[1]),
    row: Number(match[2]),
    column: Number(match[3]),
  };
}

/** Deux carreaux de la même grille se recouvrent-ils (l'un contient l'autre, ou égaux) ? */
function overlaps(a: TileIndex, b: TileIndex): boolean {
  const [coarse, fine] = a.level <= b.level ? [a, b] : [b, a];
  const k = 2 ** (fine.level - coarse.level);
  return (
    Math.floor(fine.row / k) === coarse.row &&
    Math.floor(fine.column / k) === coarse.column
  );
}

/** Le point géographique tombe-t-il dans ces bornes ? */
function boundsContain(
  bounds: { west: number; east: number; south: number; north: number },
  point: { latitudeDeg: number; longitudeDeg: number }
): boolean {
  const lon = ((((point.longitudeDeg + 180) % 360) + 360) % 360) - 180;
  return (
    point.latitudeDeg >= bounds.south &&
    point.latitudeDeg <= bounds.north &&
    lon >= bounds.west &&
    lon < bounds.east
  );
}
