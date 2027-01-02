/**
 * Un corps céleste (planète, satellite, Soleil) et toutes ses couches visuelles.
 *
 * Chaque corps est un graphe de Groups imbriqués :
 *   group      → translation (position orbitale, posée par OrbitalMechanics)
 *     _tiltGroup  → orientation de l'axe de rotation (obliquité + azimut réels, fixe dans l'espace)
 *       _meshGroup  → rotation propre (jour/nuit) ; porte les couches :
 *         surface · clouds · atmosphere · lights (shader jour/nuit) · ring
 *
 * Gère aussi le LOD des textures (résolution selon la distance caméra) et le passage
 * Éducatif ↔ Explo (taille de base vs vraie taille physique via radiusKm).
 */
import { heavyAssetUrl } from '@/config/assetOrigin';
import {
  educArrivalDistance,
  RELIEF_TESSELLATION_ENTER_RADII,
  RELIEF_TESSELLATION_EXIT_RADII,
  SKY_LOAD_RADII,
} from '@/core/layerDistances';
import * as THREE from 'three';
import { hasReadingLight } from '@/config/readingLight';
import {
  buildLayers,
  createSurfaceLayerMaterial,
  layerFigure,
} from '@/components/celestial/celestialLayers';
import { figureRadius, type Figure } from '@/core/ellipsoid';
import {
  applyRealCloudsMap,
  applyTexture,
} from '@/components/celestial/celestialTextures';
import { KM_PER_AU, SQRT_K } from '@/core/ScaleService';
import { fitScale, meshVolume, volumeEquivalentRadius } from '@/core/modelFit';
import { ATLAS_SWATCH_UV, drapeEquirectangular } from '@/core/modelUv';
import {
  markGlowOccluder,
  occludeGlowAtSize,
} from '@/components/systems/glowSelection';
import {
  GEOMETRY_SEGMENTS_HI,
  SHAPE_PROXY_SEGMENTS,
  createSphereGeometry,
  cloudDim,
  createColoredOverlayMaterial,
  MODEL_OVERLAY_FADES_WITH_MAGNIFICATION,
  MODEL_OVERLAY_IS_COLOR_PALETTE,
  getCloudShadowUniforms,
  getEclipseShadowUniforms,
  getMoonlightUniforms,
  getOverlaySunUniform,
  getPrecipUniforms,
  getRealCloudsUniforms,
  type RealCloudsUniforms,
  getRingShadowUniforms,
  getLayerTwilightWrap,
  getThermalUniforms,
  LAYER_RADIUS_SCALE,
  LAYER_TERMINATOR_WRAP,
  type EclipseShadowUniforms,
  type PrecipUniforms,
  type ThermalUniforms,
  removeSpecular,
  setMaterialLightAttenuation,
  type CloudShadowUniforms,
  type MoonlightUniforms,
  type RingShadowUniforms,
} from '@/config/layerConfig';
import {
  BOOT_QUALITY_PROFILE,
  PRECIP_SETTINGS,
  REALTIME_CLOUDS_SETTINGS,
  SHADER_SETTINGS,
} from '@/config/engine';
import { approachFloorRadiusFactor } from '@/core/surfaceApproach';
import { modelPath } from '@/config/catalog';
import { HALF_TURN_SURFACE_MAPS } from '@/config/mapOrientation';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import {
  chooseModelQuality,
  isNearView,
  shouldLoadShapeModel,
  lightestModelQuality,
  type ModelQuality,
} from '@/core/modelLod';
import { textureLodDistance } from '@/core/textureLod';
import {
  acceptLoadedTier,
  keepFinerTier,
  MAX_LOD_RUNS_IN_FLIGHT,
  TIER_DOWNGRADE_MARGIN,
  type TextureOrigin,
} from '@/core/lodTexturePolicy';
import { isTileRetryPending } from '@/core/tileRetry';
import type {
  CameraDistance,
  CelestialBodyConfig,
  TextureQuality,
} from '@/types';
import * as NightLightsShader from '@/shaders/NightLightsShader';
import { meshRadiusAlong } from '@/core/meshRadius';
import { loadShapeGltf } from './shapeModelLoader';
import Logger from '@/utils/Logger';
import type { DenseRing } from './denseRing';
import type { DustRing } from './dustRing';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import {
  apparentPixels,
  LIGHT_SPHERE_PIXELS,
  SMALLEST_DRAWN_PIXELS,
} from '@/core/apparentSize';
import { TEXTURE_QUALITY_PIXELS } from '@/components/systems/TextureSystem';
import type { TextureSystem } from '@/components/systems/TextureSystem';
import type { PlainSurface } from './imaginedRelief';
import type { MeteoRenderDiagnostics } from '@/core/meteoDiagnostics';
import { whenIdle } from '@/utils/idleCallback';
import { displayGain } from '@/config/displayAlbedo';
import { installOceanMatch } from '@/config/layerConfig';
import type { OceanMatch } from '@/core/oceanMatch';
import type {
  AerialCompileContext,
  AerialPrecompile,
} from '@/components/celestial/aerialPrecompile';
import type { SkyScatteringModelId } from '@/core/atmosphereScattering';

/**
 * Images visibles rendues avec la perspective aérienne avant de libérer les copies de
 * précompilation : les vrais matériaux ont alors pris leurs programmes (compteur d'usage du moteur).
 */
const PRECOMPILE_RELEASE_FRAMES = 3;
const CLOUDS_ROTATION_FACTOR = 0.1;
// Opacité de l'ombre portée des nuages sur la surface (0 = aucune, 1 = noir).
const CLOUD_SHADOW_STRENGTH = 0.35;
// Intensité maximale du clair de Lune (pleine Lune, point face à la Lune). Faible :
// la nuit reste sombre, la Lune ne fait que déposer une lueur subtile sur les mers/sol.
const MOONLIGHT_MAX_STRENGTH = 0.12;

// Durée du fondu enchaîné entre deux frames de pluie IMERG (transition douce, sans
// clignotement au changement de demi-heure). Piloté par le temps réel (delta).
const PRECIP_FADE_SECONDS = 0.6;
// Vecteurs de travail (calcul de phase lunaire) — évite d'allouer chaque frame.
const _tmpMoonVecA = new THREE.Vector3();
const _tmpMoonVecB = new THREE.Vector3();
const _tmpWorldQuaternion = new THREE.Quaternion();

// Orientation initiale (fallback) de l'axe : simple obliquité penchée vers -Z. Remplacée
// dès le premier sync par setAxisDirection(), qui oriente l'axe le long du vrai pôle nord
// IAU (obliquité + azimut réels). Ce fallback ne sert qu'entre la création et ce sync.
const TILT_AXIS = new THREE.Vector3(1, 0, 0); // on penche autour de +X → l'axe Y bascule vers ∓Z
// Axe de spin local du _meshGroup (= +Y) qu'on aligne sur la direction réelle du pôle.
const LOCAL_UP = new THREE.Vector3(0, 1, 0);

export default class CelestialObject {
  readonly group: THREE.Group;
  // _tiltGroup : porte l'obliquité (fixe dans l'espace car group ne fait que translater).
  // _meshGroup : enfant de _tiltGroup, tourne sur l'axe penché (rotation diurne).
  /**
   * Matériaux POSÉS SUR la surface par un moteur extérieur (carreaux d'imagerie streamée).
   * Ils ne sont pas des couches du corps — leur cycle de vie appartient au moteur — mais ils
   * doivent recevoir la même irradiance et la même occultation à chaque frame.
   */
  private readonly _overlayMaterials = new Set<THREE.Material>();
  /** Dernière atténuation appliquée, pour un carreau créé entre deux passes. */
  private _lightAttenuation = 1;
  /** Finesse de l'imagerie streamée qui recouvre la surface, en px sur 360° (0 = aucune). */
  private _streamedImageryWidthPx = 0;
  private readonly _tiltGroup: THREE.Group;
  private readonly _meshGroup: THREE.Group;
  private readonly layers: Map<string, THREE.Mesh>;

  private readonly rotationSpeed: number;

  // Facteur d'échelle visuel : 1 en Éducatif, vraie taille physique en Explo.
  private _scaleFactor = 1;

  private lastLODNormalizedDistance = Infinity;
  /** Génération des éditions de couche (GAL-ATMOSPHERES-001) : un chargement d'une autre édition est jeté. */
  private _editionGeneration = 0;
  /**
   * La carte RÉELLEMENT posée par couche (chemin de base et paliers) : ce que la scène montre, pas ce qui est
   * demandé. C'est le SEUL repli d'un changement d'édition qui échoue : jamais une demande intermédiaire.
   */
  private readonly _applied = new Map<
    string,
    { base: string; tiers: TextureQuality[] }
  >();

  /** Chemin de base de la carte posée pour une couche (GAL-ATMOSPHERES-001 : ce que la scène montre). */
  appliedTextureBase(layer: string): string | undefined {
    return this._applied.get(layer)?.base;
  }

  /**
   * La surface d'un corps en TEINTE UNIE et le chargeur d'images : ce que lit `imaginedRelief.ts`. Un modèle de forme la porte
   * aussi quand un relief imaginé existe (`_drapeSurface`) ; sinon sa couleur est cuite dans ses sommets.
   */
  plainSurface(): PlainSurface | null {
    const material = this.layers.get('surface')?.material;
    return !this._hasTextures &&
      (!this.config.model || this.config.imaginedRelief) &&
      material instanceof THREE.MeshStandardMaterial
      ? { material, textures: this.textureSystem }
      : null;
  }

  /** Note la configuration COURANTE d'une couche comme celle de la carte qui vient d'être posée. */
  private _recordApplied(layer: string): void {
    const base = (this.config.textures as Record<string, string | undefined>)[
      layer
    ];
    const tiers = (
      this.config.textureResolutions as Record<
        string,
        TextureQuality[] | undefined
      >
    )[layer];
    if (base && tiers) this._applied.set(layer, { base, tiers: [...tiers] });
  }
  // Dernier palier de qualité surface effectivement chargé (ultra/high/…). Le LOD ne
  // relance un chargement que lorsque ce palier CHANGE, pas à chaque petit déplacement
  // caméra : évite le « thrash » d'oscillation entre deux résolutions autour d'un seuil.
  // Posé SEULEMENT quand tout le palier est arrivé et posé : un échec ou une texture jetée le laisse en
  // l'état, et le tick suivant redemande (il était posé avant le chargement : un échec ne se rejouait jamais).
  private _lastLODQuality: string | null = null;
  private _lodPending = false;
  /** Jeton de la DERNIÈRE intention de palier : un chargement plus ancien devient périmé quand il change. */
  private _lodRun = 0;
  /** Palier visé par le chargement le plus récent (déduplication d'une même intention). */
  private _lodInflightQuality: string | null = null;
  /** Chargements de palier en vol (au plus 2 : le périmé qui attend ses octets, et le courant). */
  private _lodRunsInFlight = 0;
  /** Annule la requête du chargement le plus récent quand une intention neuve le périme (GAL-TEXTURE-CANCELLATION-001). */
  private _lodAbort: AbortController | null = null;
  /** Le palier posé PAR COUCHE : ce que la scène montre, que le LOD compare à ce qu'une arrivée apporte. */
  private readonly _appliedQuality = new Map<string, string>();
  /** La distance de texture du dernier tick, lue même quand un chargement est en vol : ce que la caméra veut MAINTENANT. */
  private _wantedTextureDistance = Number.POSITIVE_INFINITY;
  /** Dernier échec du LOD : le palier demandé, son instant, et le nombre d'échecs consécutifs. */
  private _lodFailure: {
    quality: string | null;
    at: number;
    failures: number;
  } | null = null;
  private _disposed = false;
  private readonly _lodWorldPos = new THREE.Vector3();
  private readonly _hasTextures: boolean;
  // Géométrie surface haute densité active (pour le displacement au gros plan) :
  // évite de reconstruire la sphère à chaque frame, seulement sur transition.
  private _hiResSurfaceActive = false;
  // Les deux géométries de surface (standard + hi-res) sont construites une seule fois,
  // à la première demande, puis conservées et simplement RÉ-ASSIGNÉES sur transition —
  // au lieu d'être reconstruites + dispose() à chaque franchissement de seuil (alloc +
  // upload GPU = freeze ponctuel à l'approche). Disposées ensemble dans dispose().
  private _surfaceGeoStd: THREE.BufferGeometry | null = null;
  private _surfaceGeoHi: THREE.BufferGeometry | null = null;
  private _surfaceGeoLight: THREE.BufferGeometry | null = null;
  // Dernière texture appliquée par clé — évite de re-uploader au GPU une résolution
  // identique (getLODTexture renvoie le même objet depuis le cache).
  private readonly _appliedTextures = new Map<string, THREE.Texture>();
  /** Texture d'anneau procédurale, détenue par cet objet (voir `_loadRing`). */
  private _proceduralRing?: THREE.DataTexture;
  /** Anneau de poussière rendu par diffusion (`dustRing`) : détenu et libéré par cet objet. */
  private _dustRing?: DustRing;
  /** Anneau dense rendu depuis des mesures (`denseRing`) : détenu et libéré par cet objet. */
  private _denseRing?: DenseRing;
  private _proceduralRingPending?: Promise<void>;
  // Uniforms d'ombre nuageuse du matériau surface (si présent) : la cloud map y
  // est partagée pour projeter l'ombre des nuages, et l'offset suit leur dérive.
  private _cloudShadow?: CloudShadowUniforms;
  // Uniforms d'ombre portée de la planète sur son anneau (Saturne).
  private _ringShadow?: RingShadowUniforms;
  // Modèle de forme d'un corps irrégulier. Propriété EXPLICITE : ces maillages ne passent pas
  // par `layers` (qui suppose une couche = un mesh nommé, itérée par les textures et le morph
  // d'échelle), donc rien ne les libérerait sans cette référence. Disposés dans dispose().
  private _modelRoot: THREE.Group | null = null;
  private _modelMeshes: THREE.Mesh[] = [];
  /** Les rayons déjà lus sur le modèle affiché, par latitude et longitude (`surfacePointToWorld`). */
  private readonly _modelGround = new Map<string, number | null>();
  /** Vrai quand les maillages du modèle portent le matériau PARTAGÉ de la sphère (drapé). */
  private _modelDraped = false;
  /** Niveau du modèle affiché, et celui en cours de chargement (un seul à la fois). */
  private _modelQuality: ModelQuality | null = null;
  private _modelLoading: ModelQuality | null = null;
  private readonly _modelNdc = new THREE.Vector3();
  /** La sphère ordinaire a remplacé la sphère légère d'un corps modélisé (le maillage n'est pas venu). */
  private _fullSphere = false;
  private readonly _ringWorldPos = new THREE.Vector3();
  // Uniforms de clair de Lune du matériau surface (Terre) : la face nuit reçoit
  // une lueur diffuse selon la position réelle de la Lune (réflecteur).
  private _moonlight?: MoonlightUniforms;
  // Uniforms « clair de Lune » du matériau NUAGES : on n'exploite que sa position Soleil
  // (uMoonSunPos) pour le fondu jour/nuit des nuages (disparition côté nuit). Le glow lunaire
  // reste inerte (strength jamais alimentée pour les nuages).
  private _cloudsMoonlight?: MoonlightUniforms;
  // Uniforms d'ombre d'éclipse PAR FRAGMENT du matériau surface (Terre uniquement, cf.
  // config/layerConfig.ts option eclipseShadow) : bande d'ombre réelle Soleil/Lune au gros
  // plan, alimentée chaque frame par setEclipseShadowSource (appelé depuis AnimationSystem).
  private _eclipseShadow?: EclipseShadowUniforms;
  // Uniforms de la couche pluie (Terre) : position du Soleil pour l'éclairage jour/nuit.
  private _precip?: PrecipUniforms;
  private _precipMat?: THREE.MeshBasicMaterial;
  // Couche température de surface (Terre, MODIS LST) : mesh + uniforms + activité (toggle).

  private _thermalMat?: THREE.MeshBasicMaterial;
  private _thermal?: ThermalUniforms;
  // Matériaux d'overlay de DONNÉE PRÉ-COLORÉE (famille B modèle : température/pluie sur grille),
  // un par couche cible (`thermal`, `precip`). Le mesh cible bascule sur ce matériau dédié quand la
  // donnée modèle est active (le matériau GIBS/IMERG d'origine est MÉMORISÉ, pas disposé, pour
  // pouvoir revenir au satellite/GIBS). Couches modèle et satellite/GIBS sont exclusives sur un
  // même mesh, mais réversibles.
  private readonly _dataOverlayMats = new Map<
    string,
    THREE.MeshBasicMaterial
  >();
  private readonly _originalLayerMats = new Map<string, THREE.Material>();
  // Fondu enchaîné pluie : durée écoulée (s) de la transition en cours (< 0 = inactive).
  private _precipFadeElapsed = -1;
  private _precipFadeTarget: THREE.Texture | null = null;
  private readonly _selfWorldPos = new THREE.Vector3();
  // Nuages géoréférencés réels (GIBS) : quand actif, on suspend la dérive continue
  // de la couche nuages (qui simule des nuages fictifs) — une vraie image satellite
  // doit rester alignée sur sa longitude. La Terre continue de tourner (_meshGroup).
  private _realCloudDrift = true;
  // Vrai dès que la phase de rotation du corps est imposée depuis la date plutôt qu'intégrée
  // frame par frame (cf. setSurfaceRotation) — la Terre (temps sidéral) et les corps de
  // `config/datedRotation` (Lune, Mars : méridien origine IAU).
  private _surfaceRotationDriven = false;
  /** Sens de `+rotationSpeed` autour du +Y local : −1 pour un corps qui tourne en main gauche autour de son nord. */
  private _spinSign: 1 | -1 = 1;
  // Vrai dès qu'une couverture nuageuse réelle (GIBS) est appliquée : le LOD de
  // textures ne doit alors PLUS toucher la couche `clouds` (sinon il réécrit la
  // cloud map statique par-dessus l'image satellite à chaque changement de distance
  // caméra — c'était la cause de « nuages statiques / absents »).
  private _realCloudsActive = false;
  /** Le comblement par le modèle a-t-il été demandé pour l'image de nuages posée ? Faux = vide honnête. */
  private _syntheticFill = false;
  // Carte statique complète, conservée comme secours uniquement pour les pixels polaires sans donnée NASA.
  private _staticCloudTexture: THREE.Texture | null = null;

  /**
   * L'ellipsoïde publié du corps (ligne 45.3), rapporté à son rayon de rendu, ou `null` pour une
   * sphère. Toutes les couches en forme de globe le portent, et les carreaux sans hauteurs aussi.
   */
  readonly figure: Figure | null;

  constructor(
    private readonly textureSystem: TextureSystem,
    private readonly config: CelestialBodyConfig,
    readonly name: string,
    private readonly animationSystem: AnimationSystem
  ) {
    this.figure = layerFigure(config, name);
    this.group = new THREE.Group();
    this.group.name = name;

    this._tiltGroup = new THREE.Group();
    this._tiltGroup.name = `${name}_tilt`;
    // Obliquité : on penche l'axe de spin de -tilt autour de +X (axe Y → vers -Z).
    this._tiltGroup.rotateOnAxis(TILT_AXIS, -(config.realData?.axialTilt ?? 0));
    this.group.add(this._tiltGroup);

    this._meshGroup = new THREE.Group();
    this._meshGroup.name = `${name}_mesh`;
    this._tiltGroup.add(this._meshGroup);

    this.rotationSpeed = config.rotationSpeed ?? 0;
    this._hasTextures = Object.keys(config.textures ?? {}).length > 0;

    this.layers = buildLayers(config, name);
    this.layers.forEach((mesh) => this._meshGroup.add(mesh));
    const surface = this.layers.get('surface');
    if (surface && !Array.isArray(surface.material)) {
      this._cloudShadow = getCloudShadowUniforms(surface.material);
      this._moonlight = getMoonlightUniforms(surface.material);
      this._eclipseShadow = getEclipseShadowUniforms(surface.material);
    }
    const clouds = this.layers.get('clouds');
    if (clouds && !Array.isArray(clouds.material)) {
      this._cloudsMoonlight = getMoonlightUniforms(clouds.material);
    }
    const precip = this.layers.get('precip');
    if (precip && !Array.isArray(precip.material)) {
      this._precipMat = precip.material as THREE.MeshBasicMaterial;
      this._precip = getPrecipUniforms(precip.material);
    }
    const thermal = this.layers.get('thermal');
    if (thermal && !Array.isArray(thermal.material)) {
      this._thermalMat = thermal.material as THREE.MeshBasicMaterial;
      this._thermal = getThermalUniforms(thermal.material);
    }
    const ring = this.layers.get('ring');
    if (ring && !Array.isArray(ring.material))
      this._ringShadow = getRingShadowUniforms(ring.material);
    // Un anneau généré n'a pas de carte avant l'import de son morceau : tant qu'elle manque, le maillage reste caché et
    // ne compile aucune variante de matériau « nue » que la carte d'alpha remplacerait aussitôt (mesuré en CI :
    // 4 programmes d'anneau compilés tôt dans `jupiter-educ`, dont 2 sans carte, absents de `main`).
    // Demandé une fois la rafale du démarrage passée : la vue d'ensemble ne montre pas encore les anneaux.
    if (ring) {
      ring.visible = false;
      whenIdle(() => void this._loadRing());
    }
    // Le LOD (updateLODTextures) monte le niveau des textures quand la caméra approche.
    // Un corps à ATLAS : sa texture n'a de sens que sur son modèle. La sphère qui le précède (ou
    // le remplace s'il échoue) lit la pastille d'albédo moyen, uniforme, et rien d'autre.
    if (this.config.model?.atlas && surface) {
      const uv = surface.geometry.getAttribute('uv');
      if (uv) {
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, ATLAS_SWATCH_UV[0], ATLAS_SWATCH_UV[1]);
        uv.needsUpdate = true;
      }
    }
    // Le maillage ne part PLUS à la création (GAL-ENGINE-HEADROOM-001) : la sphère tient lieu de corps
    // lointain, et `_updateModelLOD` charge le plus léger quand la caméra franchit `MODEL_LOAD_DISTANCE`
    // (ou `prepareForApproach` quand on cible le corps).

    // Les corps sans loadPriority (astéroïdes/comètes du catalogue, hors couche instrument
    // 2D) ne sont pas sur le chemin critique du boot : repousser leur texture après la
    // rafale d'initialisation évite qu'ils se disputent la bande passante/le thread principal
    // avec les corps réellement affichés d'entrée (Soleil, planètes, Lune). Mesuré via
    // Lighthouse : ces textures apparaissaient dans la même fenêtre que le Total Blocking
    // Time du boot sans bénéfice visuel immédiat, la caméra ne les regardant jamais au
    // premier rendu (vue d'ensemble, corps minuscules ou hors-champ).
    if (this.config.loadPriority === undefined) {
      whenIdle(() => void this._loadAllTextures());
    } else {
      void this._loadAllTextures();
    }
    this._registerForUpdates();

    Logger.info(`[CelestialObject] Created "${name}"`);
  }

  /** L'anneau de poussière rendu par diffusion, s'il y en a un (`ui/ringBlock` en lit le relevé). */
  get dustRing(): DustRing | undefined {
    return this._dustRing;
  }

  /** L'anneau rendu depuis des mesures, une fois chargé (lu par la fiche d'Hauméa). */
  get denseRing(): DenseRing | undefined {
    return this._denseRing;
  }

  /** Distance de visite caméra par mode (source : catalogue). */
  get cameraDistance(): CameraDistance | undefined {
    const configured = this.config.cameraDistance;
    if (!configured) return undefined;
    // Éduc : jamais plus près que le seuil des couches de surface (`core/layerDistances.ts`).
    return {
      ...configured,
      educ: educArrivalDistance(configured.educ, this.config.radius),
    };
  }

  // ============================================================================
  // TEXTURE LOADING
  // ============================================================================

  /** Largeur (px) d'un palier ; 0 si inconnu. */
  private _widthOf(quality: string | null | undefined): number {
    return (quality ? TEXTURE_QUALITY_PIXELS[quality] : 0) ?? 0;
  }

  /**
   * Chaque couche dont on connaît le palier posé l'est-elle au palier que servirait la caméra ? Une
   * couche sans palier connu ne compte pas (elle n'a pas été posée par le LOD) : seul l'écart
   * observable d'une transition partielle fait refaire un passage.
   */
  private _layersAtWantedTier(textureDistance: number): boolean {
    for (const [textureKey, applied] of this._appliedQuality) {
      if (textureKey === 'clouds' && this._realCloudsActive) continue;
      const wanted = this.textureSystem.resolveLayerQuality(
        this.name,
        textureKey,
        textureDistance
      );
      if (wanted && wanted !== applied) return false;
    }
    return true;
  }

  /** Jette une texture arrivée qu'on ne pose pas : sauf si c'est celle qui est posée. */
  private _discard(textureKey: string, texture: THREE.Texture): void {
    if (this._appliedTextures.get(textureKey) !== texture)
      this.textureSystem.releaseCachedTexture(texture);
  }

  /**
   * Pose une texture arrivée, sauf si elle ferait RECULER la couche sans que la caméra le veuille
   * (`core/lodTexturePolicy`). Rend vrai si elle est posée ou déjà posée, faux si elle est jetée.
   */
  private _applyLoadedTexture(
    textureKey: string,
    texture: THREE.Texture,
    quality: string | null = null,
    origin: TextureOrigin = 'lod'
  ): boolean {
    // Une observation GIBS active remplace la carte statique : ne la réinstalle pas
    // lorsqu’un chargement LOD commencé avant l’observation se termine plus tard.
    if (textureKey === 'clouds' && this._realCloudsActive) {
      this.textureSystem.releaseCachedTexture(texture);
      return false;
    }

    const previous = this._appliedTextures.get(textureKey);
    if (previous === texture) return true;
    if (
      !acceptLoadedTier({
        appliedPx: this._widthOf(this._appliedQuality.get(textureKey)),
        loadedPx: this._widthOf(quality),
        wantedPx: this._widthOf(
          this.textureSystem.resolveLayerQuality(
            this.name,
            textureKey,
            this._wantedTextureDistance
          )
        ),
        origin,
      })
    ) {
      this._discard(textureKey, texture);
      return false;
    }
    if (quality) this._appliedQuality.set(textureKey, quality);
    else this._appliedQuality.delete(textureKey);
    if (textureKey === 'clouds') this._staticCloudTexture = texture;
    if (textureKey === 'surface' && HALF_TURN_SURFACE_MAPS.has(this.name)) {
      texture.center.set(0.5, 0.5);
      texture.rotation = Math.PI;
    }
    applyTexture(this.layers, textureKey, texture);
    // Les carreaux déjà posés lisent le masque d'eau par cette référence : le palier de `spec` change, ils suivent.
    if (
      this._oceanMask.value &&
      (textureKey === 'spec' || textureKey === 'specularMap')
    )
      this._oceanMask.value = texture;
    if (textureKey === 'clouds') this._refreshRealCloudStaticFallback();
    this._refreshRealCloudOceanMask();
    this._bindCloudShadow(textureKey, texture);
    this._appliedTextures.set(textureKey, texture);

    // Le nouveau palier est maintenant attaché au mesh : l’ancienne variante peut
    // être libérée, ce qui évite de conserver simultanément 1K + 2K + 4K du même layer.
    if (previous && previous !== texture)
      this.textureSystem.releaseCachedTexture(previous);
    return true;
  }

  /**
   * Change l'ÉDITION d'une couche (GAL-ATMOSPHERES-001) : nouveau chemin de base et nouveaux paliers, chargés
   * tout de suite au palier courant par le même `TextureSystem` (cache, libération de la carte précédente).
   * Rend vrai quand la nouvelle carte est posée ; faux si une autre édition a été demandée entre-temps (le
   * chargement tardif est jeté), ou si le chargement échoue : la configuration revient alors à l'édition
   * précédente, et la carte affichée n'a pas changé. Le cadrage n'est pas touché.
   */
  async setLayerEdition(
    layer: string,
    basePath: string,
    tiers: readonly TextureQuality[]
  ): Promise<boolean> {
    const textures = this.config.textures as
      Record<string, string | undefined> | undefined;
    const resolutions = this.config.textureResolutions as Record<
      string,
      TextureQuality[] | undefined
    >;
    const previousBase = textures?.[layer];
    const previousTiers = resolutions[layer];
    if (!textures || !previousBase || !previousTiers) return false;
    const generation = ++this._editionGeneration;
    textures[layer] = basePath;
    resolutions[layer] = [...tiers];
    this._lastLODQuality = null;
    // Les paliers de la nouvelle édition ne se comparent pas à ceux de l'ancienne : la carte posée
    // n'a plus de palier connu, la première arrivée la remplace. Restitué si l'édition échoue.
    const previousQuality = this._appliedQuality.get(layer);
    this._appliedQuality.delete(layer);
    try {
      const distance = Number.isFinite(this.lastLODNormalizedDistance)
        ? this.lastLODNormalizedDistance
        : 100;
      const quality = this.textureSystem.resolveLayerQuality(
        this.name,
        layer,
        distance
      );
      const texture = await this.textureSystem.getLODTexture(
        this.name,
        layer,
        distance
      );
      if (generation !== this._editionGeneration) {
        this._discard(layer, texture);
        return false;
      }
      this._applyLoadedTexture(layer, texture, quality);
      this._applied.set(layer, { base: basePath, tiers: [...tiers] });
      return true;
    } catch {
      // Repli sur la DERNIÈRE carte réellement posée, jamais sur une demande intermédiaire (une édition A
      // demandée, abandonnée pour B qui échoue, ne doit pas devenir la configuration : le LOD suivant la
      // chargerait). Avant toute carte posée, l'état d'avant cet appel.
      if (generation === this._editionGeneration) {
        const last = this._applied.get(layer);
        textures[layer] = last?.base ?? previousBase;
        resolutions[layer] = last ? [...last.tiers] : previousTiers;
        this._lastLODQuality = null;
        if (previousQuality) this._appliedQuality.set(layer, previousQuality);
      }
      return false;
    }
  }

  private async _loadAllTextures(): Promise<void> {
    for (const textureKey of Object.keys(this.config.textures ?? {})) {
      try {
        const texture = await this.textureSystem.getLODTexture(
          this.name,
          textureKey,
          100
        );
        // Origine « initial » : arrivé APRÈS le LOD, ce palier léger ne remplace pas un palier plus fin.
        if (
          this._applyLoadedTexture(
            textureKey,
            texture,
            this.textureSystem.resolveLayerQuality(this.name, textureKey, 100),
            'initial'
          )
        )
          this._recordApplied(textureKey);
      } catch {
        Logger.warn(
          `[CelestialObject] Failed to load ${textureKey} for ${this.name}`
        );
      }
    }
  }

  /**
   * Partage la cloud map avec le matériau surface pour projeter l'ombre des
   * nuages, et active l'effet (strength > 0). Sans clouds, la branche reste inerte.
   */
  private _bindCloudShadow(textureKey: string, texture: THREE.Texture): void {
    if (textureKey !== 'clouds' || !this._cloudShadow) return;
    this._cloudShadow.map.value = texture;
    this._cloudShadow.strength.value = CLOUD_SHADOW_STRENGTH;
  }

  /** Refresh the ocean mask after the satellite image and body textures load in parallel. */
  private _refreshRealCloudStaticFallback(): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    const uniforms = getRealCloudsUniforms(clouds.material);
    if (!uniforms) return;
    uniforms.staticMap.value = this._staticCloudTexture;
    uniforms.hasStaticMap.value = this._staticCloudTexture ? 1 : 0;
  }
  private _refreshRealCloudOceanMask(): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    const uniforms = getRealCloudsUniforms(clouds.material);
    if (!uniforms || uniforms.enabled.value <= 0.5) return;

    const surface = this.layers.get('surface');
    const surfaceMat =
      surface && !Array.isArray(surface.material)
        ? (surface.material as THREE.MeshStandardMaterial)
        : undefined;
    const oceanMask = surfaceMat?.roughnessMap ?? null;
    uniforms.oceanMask.value = oceanMask;
    uniforms.hasOceanMask.value = oceanMask ? 1 : 0;
  }

  /**
   * Applique une couverture nuageuse RÉELLE (image satellite GIBS) à la couche
   * nuages : la texture sert de `map` et son alpha est dérivé par extraction shader
   * (nuages = blanc lumineux désaturé). Aligne l'image (rotation nuages remise à 0),
   * suspend la dérive fictive, et branche l'ombre portée. `opacity`/seuils optionnels
   * surchargent les valeurs par défaut du matériau. Sans couche nuages → no-op.
   */
  setRealCloudsTexture(
    texture: THREE.Texture,
    options: {
      opacity?: number;
      lumLow?: number;
      lumHigh?: number;
      satMax?: number;
      lumLowLand?: number;
      /** Désactive les cartes MODIS/modèle/statique pour le diagnostic True Color brut. */
      supplementalMaps?: boolean;
      /**
       * Comblement SYNTHÉTIQUE des trous de couverture satellite (carte nuages statique
       * versionnée + modèle Open-Meteo 4°). false par défaut : on n'affiche QUE la donnée
       * satellite réelle du jour (True Color + masques MODIS Cloud Fraction Day/Night, eux
       * aussi observés). Là où le satellite n'a pas vu (nuit polaire, trou de fauchée), on
       * laisse un vide honnête plutôt qu'une invention étirée aux pôles. Réactivable par la
       * couche « Nuages (modèle) », explicitement étiquetée comme non observée.
       */
      syntheticFill?: boolean;
    } = {}
  ): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    // À partir d'ici, le LOD de textures ne doit plus écraser la couche nuages.
    this._realCloudsActive = true;
    this._syntheticFill = options.syntheticFill === true;
    // La carte statique n’est plus utilisée dès qu’une observation GIBS est appliquée.
    // On la retire du cache GPU : elle ne sert qu’au fallback hors ligne avant résolution.
    const staticCloudTexture = this._staticCloudTexture;
    this._staticCloudTexture = null;
    this._refreshRealCloudStaticFallback();
    this._appliedTextures.delete('clouds');
    if (staticCloudTexture && staticCloudTexture !== texture)
      this.textureSystem.releaseCachedTexture(staticCloudTexture);
    const mat = clouds.material as THREE.MeshStandardMaterial;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    // L'alpha vient de l'extraction shader (diffuseColor.a) ; l'alphaMap héritée de la couche
    // statique est neutralisée, non retirée (cf. `applyRealCloudsMap`).
    applyRealCloudsMap(mat, texture);
    if (options.opacity !== undefined) mat.opacity = options.opacity;
    mat.needsUpdate = true;

    const uniforms = getRealCloudsUniforms(mat);
    if (uniforms) {
      uniforms.enabled.value = 1;
      if (options.lumLow !== undefined) uniforms.lumLow.value = options.lumLow;
      if (options.lumHigh !== undefined)
        uniforms.lumHigh.value = options.lumHigh;
      if (options.satMax !== undefined) uniforms.satMax.value = options.satMax;
      if (options.lumLowLand !== undefined)
        uniforms.lumLowLand.value = options.lumLowLand;
      if (options.supplementalMaps === false) {
        uniforms.hasDayMap.value = 0;
        uniforms.hasNightMap.value = 0;
        uniforms.hasModelMap.value = 0;
        uniforms.staticStrength.value = 0;
      }
      // Par défaut (syntheticFill non true), on coupe le comblement INVENTÉ (modèle Open-Meteo
      // + carte statique) tout en gardant les masques MODIS Day/Night, qui sont de la vraie
      // observation satellite. Résultat : aucun voile étiré aux pôles, seulement du réel.
      if (options.syntheticFill !== true) {
        uniforms.hasModelMap.value = 0;
        uniforms.staticStrength.value = 0;
      }
      // Carte océan = canal r de la spec map (roughnessMap, R8) de la surface : lève
      // l'ambiguïté sable-clair/nuage (voir REAL_CLOUDS_GLSL). Peut être absente si la
      // spec map n'est pas encore chargée → extraction « terre stricte » partout jusque-là.
      const surface = this.layers.get('surface');
      const surfaceMat =
        surface && !Array.isArray(surface.material)
          ? (surface.material as THREE.MeshStandardMaterial)
          : undefined;
      const oceanMask = surfaceMat?.roughnessMap ?? null;
      uniforms.oceanMask.value = oceanMask;
      uniforms.hasOceanMask.value = oceanMask ? 1 : 0;
      if (options.supplementalMaps !== false)
        uniforms.hasNightMap.value = uniforms.nightMap.value ? 1 : 0;
    }

    // Image géoréférencée : on la fige à sa longitude (fin de la dérive fictive) et
    // on aligne l'ombre portée sur l'orientation courante de la couche.
    clouds.rotation.y = 0;
    this._realCloudDrift = false;
    this._bindCloudShadow('clouds', texture);
    if (this._cloudShadow) this._cloudShadow.offset.value = 0;
  }

  /**
   * Applique une couverture nuageuse MODÉLISÉE (grille Open-Meteo `cloud_cover`, famille B) à la
   * couche nuages. Contrairement à {@link setRealCloudsTexture} (image satellite dont l'alpha est
   * EXTRAIT par shader), ici la donnée EST déjà la couverture : la texture (niveaux de gris) sert
   * d'`alphaMap` (three lit son canal vert) et la couleur blanche vient du matériau. L'extraction
   * shader est donc DÉSACTIVÉE (`uRealClouds = 0`). Avantage produit : couverture globale sans
   * trou (pas de fauchée satellite) + passé/futur. Sans couche nuages → no-op.
   */
  /**
   * Attache la carte MODIS Cloud Fraction Night au shader True Color. Elle est échantillonnée
   * uniquement lorsque le pixel optique est noir (nuit polaire / absence de soleil).
   */
  /**
   * Attache la carte MODIS Cloud Fraction Day au shader nuages. La palette scientifique
   * est dÃ©codÃ©e dans le shader ; l'alpha PNG indique les zones couvertes par le produit.
   */
  setRealCloudsDayTexture(texture: THREE.Texture): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    const uniforms = getRealCloudsUniforms(clouds.material);
    if (!uniforms) return;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.NoColorSpace;
    uniforms.dayMap.value = texture;
    const image = texture.image as
      { width?: number; height?: number } | undefined;
    const width = Math.max(image?.width ?? 1, 1);
    const height = Math.max(image?.height ?? 1, 1);
    uniforms.dayTexelSize.value.set(1 / width, 1 / height);
    uniforms.hasDayMap.value = 1;
  }

  /**
   * Attache la couverture nuageuse modélisée comme secours des produits satellite.
   * Elle n'écrase jamais la texture True Color ni les masques MODIS : le shader ne
   * l'utilise que lorsque ces sources n'ont pas de couverture valide au pixel.
   */
  setRealCloudsModelFallbackTexture(texture: THREE.Texture): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    const uniforms = getRealCloudsUniforms(clouds.material);
    if (!uniforms) return;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.colorSpace = THREE.NoColorSpace;
    uniforms.modelMap.value = texture;
    // Le secours ne s'allume que si l'image de nuages l'a demandé : sinon il comblerait en silence,
    // avec une grille d'une autre heure, les trous d'une couche étiquetée « observée ».
    uniforms.hasModelMap.value = this._syntheticFill ? 1 : 0;
  }
  setRealCloudsNightFallbackTexture(texture: THREE.Texture): void {
    const clouds = this.layers.get('clouds');
    if (!clouds || Array.isArray(clouds.material)) return;
    const uniforms = getRealCloudsUniforms(clouds.material);
    if (!uniforms) return;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.NoColorSpace;
    uniforms.nightMap.value = texture;
    const image = texture.image as
      { width?: number; height?: number } | undefined;
    const width = Math.max(image?.width ?? 1, 1);
    const height = Math.max(image?.height ?? 1, 1);
    uniforms.nightTexelSize.value.set(1 / width, 1 / height);
    uniforms.hasNightMap.value = 1;
  }
  /**
   * Attache un objet 3D au groupe qui porte la rotation diurne (comme la surface/les
   * nuages) : il tourne donc avec le corps. Utilisé par la couche de particules de vent.
   */
  attachSpinningChild(object: THREE.Object3D): void {
    this._meshGroup.add(object);
  }

  /** Normale (monde) de la face éclairée d'un anneau dense (cf. `CameraTarget`). */
  getLitRingNormal(): THREE.Vector3 | null {
    const ring = this.layers.get('ring');
    if (!ring || !this.config.ring?.dense) return null;
    const normal = ring.getWorldDirection(new THREE.Vector3());
    const toSun = this.group.getWorldPosition(new THREE.Vector3()).negate();
    return normal.dot(toSun) < 0 ? normal.negate() : normal;
  }

  /** Orientation mondiale du repère qui tourne avec le corps (cf. `CameraTarget`). */
  getSpinQuaternion(out: THREE.Quaternion): THREE.Quaternion {
    return this._meshGroup.getWorldQuaternion(out);
  }

  /** Part affichée des lumières de nuit vues de l'orbite : près du sol, `NightGlow` prend le relais (`shellShare`). */
  setNightLightsShare(share: number): void {
    const material = this.layers.get('lights')?.material;
    if (!(material instanceof THREE.ShaderMaterial)) return;
    const { intensity } =
      material.uniforms as unknown as NightLightsShader.NightLightsUniforms;
    intensity.value = SHADER_SETTINGS.nightLights.intensity * share;
    // Éteinte, elle ne se dessine plus : ni remplissage, ni halo.
    material.visible = share > 0;
  }

  /**
   * Met la sphère de SURFACE à une fraction de son rayon, ou la rétablit (facteur 1).
   *
   * Employé par le moteur de surface quand il pose du relief mesuré (lot 9, phase 9D) : les
   * altitudes d'un modèle d'élévation sont rapportées à un rayon de référence, et une bonne
   * moitié d'un corps est SOUS ce rayon — les mers lunaires descendent à 2 ou 3 km en dessous.
   * Laissée à sa taille, la sphère livrée masquerait tous les fonds, c'est-à-dire précisément
   * ce que le relief apporte.
   *
   * Elle est donc descendue au minimum MESURÉ du jeu de hauteurs : elle reste une borne
   * inférieure de la surface réelle et ne montre rien que la donnée ne porte pas. Seule la
   * couche `surface` bouge ; nuages, atmosphère et anneaux gardent leur rayon, qui n'a rien à
   * voir avec le relief.
   */
  setSurfaceShellScale(factor: number): void {
    const surface = this.layers.get('surface');
    if (!surface || !(factor > 0)) return;
    surface.scale.setScalar(factor);
  }

  /**
   * Matériau d'une couche POSÉE SUR la surface (carreau d'imagerie streamée, lot 9 phase 9C),
   * construit avec exactement les paramètres de la surface de ce corps.
   *
   * Il est enregistré pour recevoir, comme les couches du corps, l'irradiance et l'occultation
   * de chaque frame : sans cela un carreau resterait à pleine lumière pendant que la sphère
   * qu'il recouvre s'assombrit, et la différence se verrait d'abord à l'éclipse.
   */
  carriesReadingLight(): boolean {
    const surface = this.layers.get('surface');
    return (
      !!surface &&
      !Array.isArray(surface.material) &&
      hasReadingLight(surface.material)
    );
  }

  /** Le masque d'eau lu par les carreaux de surface : suit la carte `spec` de la sphère (cf. `installOceanMatch`). */
  private readonly _oceanMask: { value: THREE.Texture | null } = {
    value: null,
  };

  /** La carte des mers de la base (`spec`, posée en `roughnessMap`), blanche sur l'eau. */
  oceanMap(): THREE.Texture | null {
    const material = this.layers.get('surface')?.material as
      THREE.MeshStandardMaterial | undefined;
    return material?.roughnessMap ?? null;
  }

  hasOceanMask(): boolean {
    return !!this.oceanMap();
  }

  /** Les uniformes des nuages réels de la coque, partagés avec les nuages régionaux, ou `undefined`. */
  realCloudsUniforms(): RealCloudsUniforms | undefined {
    const clouds = this.layers.get('clouds');
    return clouds && !Array.isArray(clouds.material)
      ? getRealCloudsUniforms(clouds.material)
      : undefined;
  }

  /** Rapproche la coque des nuages du sol (facteur sur son rayon construit), ou la rétablit (1). */
  /** Rayon de la coque des nuages VISIBLE (échelle de descente comprise), ou `null` (GAL-EARTH-ATMOSPHERE-002). */
  getNearShellRadius(mode: 'educ' | 'explo'): number | null {
    const clouds = this.layers.get('clouds');
    if (!clouds?.visible) return null;
    return (
      this.getFrameRadius(mode) *
      (LAYER_RADIUS_SCALE['clouds'] ?? 1.01) *
      clouds.scale.x
    );
  }

  setCloudShellScale(factor: number): void {
    this.layers.get('clouds')?.scale.setScalar(factor);
  }

  /** Prend en charge un matériau de recouvrement posé par un autre moteur : éclairage et éclipse. */
  adoptOverlayMaterial(material: THREE.Material): void {
    this._overlayMaterials.add(material);
    setMaterialLightAttenuation(material, this._lightAttenuation);
    this._syncOverlayEclipse(material);
  }

  createSurfaceOverlayMaterial(oceanMatch?: OceanMatch): THREE.Material {
    const material = createSurfaceLayerMaterial(this.config, this.name);
    // L'océan de la mosaïque ramené à celui de la base, par le masque d'eau de la base (la carte
    // `spec`, posée en `roughnessMap`). Sans ce masque, la mosaïque reste telle que publiée.
    const mask = this.oceanMap();
    if (oceanMatch && mask) {
      this._oceanMask.value = mask;
      installOceanMatch(material, oceanMatch, this._oceanMask);
    }
    this._overlayMaterials.add(material);
    // Un carreau qui arrive ENTRE deux passes d'éclairage (une image sur six) prend tout de suite
    // l'état de la sphère : sinon il restait plein jour, sans teinte, jusqu'à la passe suivante.
    setMaterialLightAttenuation(material, this._lightAttenuation);
    this._syncOverlayEclipse(material);
    return material;
  }

  /**
   * Recopie l'ombre d'éclipse de la sphère (source, rayons, teinte cuivrée) dans un carreau posé
   * dessus (2026-10-07). Seule la sphère la recevait : un carreau de la Lune restait SANS teinte
   * pendant une éclipse totale. Invisible tant que l'ombre le laissait presque noir, il est apparu
   * gris dès que la Lune suivie a été compensée (`refractedShadowExposure`), et la garde de
   * `eclipseLanding.spec.ts` a lu 1,36 au lieu de plus de 2,5, deux fois, au premier essai.
   */
  private _syncOverlayEclipse(material: THREE.Material): void {
    const from = this._eclipseShadow;
    const to = getEclipseShadowUniforms(material);
    if (!from || !to || to === from) return;
    to.sunPosition.value.copy(from.sunPosition.value);
    to.sunRadius.value = from.sunRadius.value;
    to.occluderPosition.value.copy(from.occluderPosition.value);
    to.occluderRadius.value = from.occluderRadius.value;
    to.occluderRefracts.value = from.occluderRefracts.value;
    to.umbraTint.value.copy(from.umbraTint.value);
  }

  /**
   * Recopie l'ombre d'éclipse dans les COUCHES du corps qui la calculent aussi (lot 57,
   * 2026-10-18) : les nuages portent le même code d'ombre que la surface, mais rien ne leur
   * envoyait la source, si bien qu'ils restaient en plein jour dans l'ombre de la Lune. Mesuré
   * sur l'éclipse annulaire du 2027-02-06 vue depuis la Lune : la zone que le Soleil ne
   * déborde plus est couverte de nuages, et le disque gardait la même luminance qu'un jour
   * sidéral plus tard. Le matériau est relu à chaque passe, parce qu'une couche météo peut
   * remplacer celui des nuages.
   */
  private _syncLayerEclipse(): void {
    this.layers.forEach((mesh) => {
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) => this._syncOverlayEclipse(material));
    });
  }

  /** Oublie un matériau de recouvrement (l'appelant reste responsable de son `dispose`). */
  releaseSurfaceOverlayMaterial(material: THREE.Material): void {
    this._overlayMaterials.delete(material);
  }

  /**
   * RÉCIPROQUE de `surfacePointToWorld` : la latitude et la longitude du point de surface que
   * vise un point du monde (typiquement la caméra), sur la sphère telle qu'elle est TOURNÉE à
   * l'instant de la scène.
   *
   * Passe par `_meshGroup.worldToLocal`, donc par la chaîne exacte qui oriente la surface. Un
   * second chemin — reconstruire la phase depuis l'axe et la date — redonnerait une longitude
   * indépendante de celle qui est RENDUE, et les carreaux se poseraient à côté des continents.
   */
  worldPointToGeographic(worldPoint: THREE.Vector3): {
    latitudeDeg: number;
    longitudeDeg: number;
  } {
    const local = this._meshGroup.worldToLocal(worldPoint.clone());
    return localDirectionToGeographic(local);
  }

  /**
   * Tourne le globe pour qu'il fasse midi à cette longitude. Seulement un corps dont la phase n'est PAS datée (Jupiter) : elle y est arbitraire,
   * la choisir ne fausse rien. Rend `false` pour les autres, dont la rotation dit l'heure.
   */
  turnToSun(longitudeDeg: number, sunWorld: THREE.Vector3): boolean {
    if (this._surfaceRotationDriven) return false;
    const noon = this.worldPointToGeographic(sunWorld).longitudeDeg;
    this._meshGroup.rotation.y += THREE.MathUtils.degToRad(noon - longitudeDeg);
    this._meshGroup.updateMatrixWorld(true);
    return true;
  }

  /** Rayon local des couches (espace du _meshGroup), avant scaleFactor de scène. */
  get layerRadius(): number {
    return this.config.radius;
  }

  /**
   * Position MONDE d'un point géographique de la surface (degrés, altitude 0).
   *
   * Passe par `_meshGroup.localToWorld`, donc par la chaîne EXACTE qui oriente la surface :
   * translation du `group`, quaternion du `_tiltGroup` (vrai pôle IAU) puis rotation propre du
   * `_meshGroup` — celle que `setSurfaceRotation` recale sur la date à chaque frame. Un
   * marqueur posé ici tombe donc sur la même longitude que les continents de la texture et
   * que le point subsolaire, dans les deux modes d'échelle et pendant le morph.
   *
   * Recalculer ce produit ailleurs, à partir du rayon et de l'axe, redonnerait une phase
   * indépendante de celle qui est RENDUE : c'est précisément la faute que
   * `e2e/subsolar.spec.ts` décrit pour le terminateur.
   */
  surfacePointToWorld(
    latitudeDeg: number,
    longitudeDeg: number,
    out = new THREE.Vector3()
  ): THREE.Vector3 {
    geographicToLocalDirection(latitudeDeg, longitudeDeg, out);
    // Un modèle de forme EST le sol dessiné : le point se pose dessus, depuis l'origine de son fichier (`core/modelUv.ts`).
    const model = this._modelMeshes[0];
    if (model) {
      const key = `${latitudeDeg}|${longitudeDeg}`;
      let ground = this._modelGround.get(key);
      if (ground === undefined) {
        ground = meshRadiusAlong(
          model.geometry.getAttribute('position').array,
          model.geometry.index?.array ?? null,
          out.x,
          out.y,
          out.z
        );
        this._modelGround.set(key, ground);
      }
      if (ground !== null)
        return model.localToWorld(out.multiplyScalar(ground));
    }
    // Sur l'ellipsoïde, pas sur la sphère : le marqueur tombe là où la surface est dessinée.
    const onFigure = this.figure
      ? figureRadius(this.figure, out.x, out.y, out.z)
      : 1;
    out.multiplyScalar(this.config.radius * onFigure);
    return this._meshGroup.localToWorld(out);
  }

  private static _configurePrecipTex(texture: THREE.Texture): void {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  /**
   * Affiche une frame de PRÉCIPITATION (carte IMERG) sur la couche `precip`, avec FONDU
   * ENCHAÎNÉ depuis la frame précédente (pas de clignotement au changement de demi-heure).
   * La première frame est posée directement ; les suivantes fondent en douceur via
   * `_tickPrecipFade` (uniforms map/mapB + mix). `opacity` optionnelle surcharge le défaut.
   * Sans couche precip → no-op.
   */
  setPrecipTexture(
    texture: THREE.Texture,
    options: { opacity?: number } = {}
  ): void {
    const mat = this._precipMat;
    const uniforms = this._precip;
    if (!mat || !uniforms) return;
    CelestialObject._configurePrecipTex(texture);
    if (options.opacity !== undefined) uniforms.opacity.value = options.opacity;
    uniforms.enabled.value = 1;

    // Première frame (aucune map encore) : pose directe, pas de fondu.
    if (!mat.map) {
      mat.map = texture;
      uniforms.mix.value = 0;
      mat.needsUpdate = true;
      return;
    }
    // Même texture déjà en cours d'affichage : rien à faire.
    if (mat.map === texture || this._precipFadeTarget === texture) return;

    // Un fondu est déjà en cours : on le finalise (la cible devient la frame courante)
    // avant d'enchaîner sur la nouvelle → pas de map figée si les frames arrivent vite.
    if (this._precipFadeTarget) {
      mat.map = this._precipFadeTarget;
      this._precipFadeTarget = null;
    }

    // Démarre un fondu map → texture (via mapB).
    uniforms.mapB.value = texture;
    uniforms.mix.value = 0;
    this._precipFadeTarget = texture;
    this._precipFadeElapsed = 0;
    mat.needsUpdate = true;
  }

  /**
   * Applique une carte de TEMPÉRATURE de surface (MODIS LST) sur la couche `thermal`.
   * La texture est colorée (arc-en-ciel) : affichée telle quelle, le fond blanc (pas de
   * donnée) devenant transparent via le shader. Sans couche thermal → no-op.
   */
  setThermalTexture(
    texture: THREE.Texture,
    options: { opacity?: number } = {}
  ): void {
    const mat = this._thermalMat;
    const uniforms = this._thermal;
    if (!mat || !uniforms) return;
    CelestialObject._configurePrecipTex(texture); // même config d'image GIBS équirectangulaire
    if (options.opacity !== undefined) uniforms.opacity.value = options.opacity;
    uniforms.enabled.value = 1;
    mat.map = texture;
    // C'est ICI que la couche devient visible, jamais avant : le matériau naît à opacity 0
    // (cf. createThermalMaterial) parce que sans map il rendrait un voile BLANC opaque sur
    // toute la planète, et observedTextureLayer affiche le mesh dès le clic, avant la fin
    // de la requête. Reporter l'opacité au moment de l'assignation de la map rend
    // « pas de donnée ⇒ rien à l'écran » structurel.
    //
    // Effet de bord corrigé au passage : cette opacité était jusqu'ici morte. Elle n'était
    // stockée que dans userData, qu'aucun shader ne lit (ce matériau n'a pas de
    // onBeforeCompile), donc THERMAL_SETTINGS.opacity était silencieusement ignoré au
    // profit du 0.72 codé en dur dans le constructeur.
    mat.opacity = uniforms.opacity.value;
    mat.needsUpdate = true;
  }

  /**
   * Affiche une texture de DONNÉE PRÉ-COLORÉE (famille B modèle : température/pluie sur grille
   * Open-Meteo, déjà colorée par palette + alpha propre) sur la couche `layerKey` (`thermal` ou
   * `precip`). La première fois, bascule le mesh cible sur un matériau d'overlay dédié qui respecte
   * l'alpha de la texture (le matériau GIBS/IMERG d'origine — recalcul d'alpha / remap de teinte —
   * corromprait nos couleurs) ; ensuite met seulement à jour la `map`. Couche inconnue → no-op.
   */
  setDataOverlay(
    layerKey: string,
    texture: THREE.Texture,
    options: { opacity?: number } = {}
  ): void {
    const mesh = this.layers.get(layerKey);
    if (!mesh || Array.isArray(mesh.material)) return;

    let mat = this._dataOverlayMats.get(layerKey);
    if (!mat) {
      // La largeur du crépuscule vient de la COUCHE, pas de la source de la donnée : une
      // couche modèle et sa jumelle satellite représentent la même chose physique sur le
      // même mesh, elles doivent traverser la nuit ensemble (cf. LAYER_TERMINATOR_WRAP).
      // Absente = couche d'instrument, rendue telle quelle.
      mat = createColoredOverlayMaterial(
        options.opacity ?? 0.85,
        LAYER_TERMINATOR_WRAP[layerKey],
        MODEL_OVERLAY_FADES_WITH_MAGNIFICATION[layerKey] ?? true
      );
      this._dataOverlayMats.set(layerKey, mat);
    }
    // Bascule le mesh sur le matériau d'overlay pré-coloré, en MÉMORISANT l'original (GIBS/IMERG)
    // une seule fois pour pouvoir y revenir (retour au satellite/GIBS).
    if (mesh.material !== mat) {
      if (!this._originalLayerMats.has(layerKey)) {
        this._originalLayerMats.set(layerKey, mesh.material as THREE.Material);
      }
      mesh.material = mat;
    }
    // Notre RGBA est en couleurs d'AFFICHAGE (palette sRGB, celle de la légende) : la texture
    // doit être déclarée sRGB pour être décodée en linéaire à l'échantillonnage, puis ré-encodée
    // à la sortie. En NoColorSpace, les octets étaient lus comme du linéaire et encodés une
    // seconde fois : toutes les teintes sortaient pâlies, donc différentes de la légende.
    //
    // JAMAIS sur une donnée numérique : la texture des nuages modèle (couverture en gris) est
    // PARTAGÉE avec le secours du shader des nuages NASA (`setRealCloudsModelFallbackTexture`,
    // NoColorSpace), qui lit son canal vert comme un facteur. `applyIfVisible` appelle le secours
    // puis cet overlay sur le MÊME objet : le dernier écrit gagnerait.
    texture.colorSpace =
      (MODEL_OVERLAY_IS_COLOR_PALETTE[layerKey] ?? true)
        ? THREE.SRGBColorSpace
        : THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    if (options.opacity !== undefined) mat.opacity = options.opacity;
    mat.map = texture;
    mat.needsUpdate = true;
  }

  /**
   * AJOUTE une sphère de donnée au-dessus de la Terre (lot 7) : végétation, neige, banquise, feux. Elle
   * reprend la géométrie de la couche `thermal`, donc rien de plus en mémoire, et n'existe qu'à partir du
   * premier clic. Invisible tant qu'aucune image n'y est posée (`material.visible`), ce qui évite aussi de
   * compiler un programme sans texture que l'image remplacerait aussitôt. Sans couche `thermal` : rien.
   */
  addOverlayLayer(key: string, renderOrder: number): void {
    const base = this.layers.get('thermal');
    if (!base || this.layers.has(key)) return;
    const material = createColoredOverlayMaterial(0);
    material.visible = false;
    const mesh = new THREE.Mesh(base.geometry, material);
    mesh.name = `${this.name}_${key}`;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    this.layers.set(key, mesh);
    this._meshGroup.add(mesh);
  }

  /** Pose une image déjà colorée, avec son alpha, sur une sphère d'`addOverlayLayer`. */
  setOverlayTexture(
    key: string,
    texture: THREE.Texture,
    opacity: number
  ): void {
    const material = this.layers.get(key)?.material;
    if (!(material instanceof THREE.MeshBasicMaterial)) return;
    CelestialObject._configurePrecipTex(texture); // même image équirectangulaire de GIBS
    material.map = texture;
    material.opacity = opacity;
    material.visible = true;
    material.needsUpdate = true;
  }

  /**
   * Rétablit le matériau d'origine (GIBS/IMERG) de la couche `layerKey` après un overlay de donnée
   * modèle, pour que la couche satellite/GIBS reprenne le mesh. No-op si aucun overlay n'a été posé.
   */
  restoreLayerMaterial(layerKey: string): void {
    const mesh = this.layers.get(layerKey);
    const original = this._originalLayerMats.get(layerKey);
    if (mesh && original && !Array.isArray(mesh.material)) {
      mesh.material = original;
    }
  }

  /**
   * Expose uniquement les invariants de rendu nécessaires au diagnostic météo. Le panneau normal
   * n'appelle jamais cette méthode ; elle sert à relier une donnée reçue au mesh réellement rendu.
   */
  getLayerDiagnostics(key: string): MeteoRenderDiagnostics {
    const mesh = this.layers.get(key);
    if (!mesh) return { exists: false, visible: false };

    const material = Array.isArray(mesh.material) ? undefined : mesh.material;
    const position = mesh.geometry.getAttribute('position');
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const radius = mesh.geometry.boundingSphere?.radius ?? 0;
    const record = material as
      | (THREE.Material & {
          map?: THREE.Texture | null;
          opacity?: number;
        })
      | undefined;
    const texture = record?.map ?? undefined;
    const image = texture?.image as
      { width?: number; height?: number } | undefined;

    return {
      exists: true,
      visible: mesh.visible,
      geometry: {
        type: mesh.geometry.type,
        radius,
        vertexCount: position?.count ?? 0,
        uvCount: mesh.geometry.getAttribute('uv')?.count ?? 0,
      },
      materialType: material?.type,
      materialName: material?.name || undefined,
      opacity: record?.opacity,
      // La largeur du crépuscule RÉELLEMENT appliquée : c'est elle qui divergeait en silence
      // entre une couche satellite et sa jumelle modèle posées sur le même mesh.
      twilightWrap: material ? getLayerTwilightWrap(material) : undefined,
      map: texture
        ? {
            width: image?.width ?? 0,
            height: image?.height ?? 0,
            wrapS:
              texture.wrapS === THREE.RepeatWrapping
                ? 'RepeatWrapping'
                : String(texture.wrapS),
            wrapT:
              texture.wrapT === THREE.ClampToEdgeWrapping
                ? 'ClampToEdgeWrapping'
                : String(texture.wrapT),
            minFilter:
              texture.minFilter === THREE.LinearFilter
                ? 'LinearFilter'
                : String(texture.minFilter),
            magFilter:
              texture.magFilter === THREE.LinearFilter
                ? 'LinearFilter'
                : String(texture.magFilter),
            generateMipmaps: texture.generateMipmaps,
            colorSpace: texture.colorSpace,
          }
        : undefined,
    };
  }
  setLayerVisible(key: string, visible: boolean): void {
    const mesh = this.layers.get(key);
    if (mesh) mesh.visible = visible;
  }

  /**
   * Affiche/masque le corps entier (tous ses calques). Bascule `_tiltGroup`, pas `group` :
   * les satellites sont ajoutés comme enfants de `group` (cf. SceneSystem.setupCelestialBodies),
   * masquer `group` masquerait leurs orbites et leurs propres corps avec.
   */
  setVisible(visible: boolean): void {
    this._shown = visible;
    this._tiltGroup.visible = this._drawn();
  }

  /** Un monde borné dans le temps (`core/lifespan.ts`) : hors de ses dates il n'a ni place, ni dessin, ni nom. */
  setPresent(present: boolean): void {
    this._present = present;
    this._tiltGroup.visible = this._drawn();
  }

  /** Lu par la caméra et par les noms de la scène : ce monde n'existe pas à la date montrée. */
  isNowhere(): boolean {
    return !this._present;
  }

  private _drawn(): boolean {
    return this._shown && this._largeEnough && this._present;
  }

  /** Le choix du visiteur, et la taille à l'écran : les deux doivent dire oui. */
  private _shown = true;
  private _present = true;
  private _largeEnough = true;

  /**
   * Retire du dessin un corps bien plus petit qu'un pixel, anneaux compris, et donne une sphère légère à celui qui n'en couvre que
   * quelques-uns (`core/apparentSize.ts`).
   */
  drawAtScale(pixelsPerUnitAngle: number, distance: number): void {
    if (this.config.kind === 'star') return;
    const radius =
      (this.group.userData['radius'] as number | undefined) ??
      this.config.radius;
    const reach = Math.max(
      this.config.ring?.outerRadius ?? 1,
      this.config.model?.extentRatio ?? 1
    );
    this._largeEnough =
      apparentPixels(radius * reach, distance, pixelsPerUnitAngle) >=
      SMALLEST_DRAWN_PIXELS;
    this._tiltGroup.visible = this._drawn();
    if (!this._tiltGroup.visible) return;
    const pixels = apparentPixels(radius, distance, pixelsPerUnitAngle);
    this._useLightSphere(pixels < LIGHT_SPHERE_PIXELS);
    const surface = this.layers.get('surface');
    if (surface) occludeGlowAtSize(surface, pixels);
  }

  /** Un corps à modèle de forme a déjà une sphère légère ; de près, la sphère dense du relief a la priorité. */
  private _useLightSphere(light: boolean): void {
    const surface = this.layers.get('surface');
    if (!surface || this.config.model || this._hiResSurfaceActive) return;
    this._surfaceGeoStd ??= surface.geometry;
    if (light)
      this._surfaceGeoLight ??= createSphereGeometry(
        this.config.radius,
        'surface',
        SHAPE_PROXY_SEGMENTS,
        this.figure
      );
    surface.geometry =
      (light ? this._surfaceGeoLight : null) ?? this._surfaceGeoStd;
  }

  /**
   * DIAGNOSTIC (?debug-earth) : active/désactive une map du matériau surface (`normalMap`,
   * `displacementMap`, `bumpMap`) sans la détruire, pour isoler visuellement la source d'un
   * artefact de relief. La texture retirée est mémorisée et restaurée au ré-activation.
   * Hors debug, jamais appelé. Renvoie l'état effectif (true = map active).
   */
  private readonly _debugStashedMaps = new Map<string, THREE.Texture | null>();
  debugToggleSurfaceMap(
    key: 'normalMap' | 'displacementMap' | 'bumpMap'
  ): 'on' | 'off' | 'absent' {
    const surface = this.layers.get('surface');
    if (!surface || Array.isArray(surface.material)) return 'absent';
    const mat = surface.material as THREE.MeshStandardMaterial;

    // Map active → on la retire (mémorisée pour restauration).
    if (mat[key]) {
      this._debugStashedMaps.set(key, mat[key]);
      mat[key] = null;
      mat.needsUpdate = true;
      return 'off';
    }
    // Rien à restaurer ET rien n'a jamais été retiré → ce corps n'a pas cette map.
    const stashed = this._debugStashedMaps.get(key);
    if (stashed == null && !this._debugStashedMaps.has(key)) return 'absent';
    mat[key] = stashed ?? null;
    mat.needsUpdate = true;
    return stashed ? 'on' : 'absent';
  }

  /**
   * Applique un FACTEUR d'atténuation (0..1) à l'opacité de base d'une couche `clouds` ou
   * `precip`, sans changer sa visibilité. Sert au panneau météo à estomper les nuages/pluie
   * quand l'overlay température est actif (pour que la donnée thermique reste lisible), puis
   * à les restaurer. La valeur de base vient de la config (via set*Texture) ; on multiplie.
   */
  setLayerOpacityScale(key: string, scale: number): void {
    const s = Math.max(0, Math.min(1, scale));
    if (key === 'clouds') {
      cloudDim.value = s;
      const mesh = this.layers.get('clouds');
      if (mesh && !Array.isArray(mesh.material))
        (mesh.material as THREE.Material).opacity =
          REALTIME_CLOUDS_SETTINGS.opacity * s;
    } else if (key === 'precip' && this._precip) {
      this._precip.opacity.value = PRECIP_SETTINGS.opacity * s;
    }
  }

  /** Avance le fondu enchaîné pluie ; à la fin, promeut mapB en map et réarme. */
  private _tickPrecipFade(delta: number): void {
    if (this._precipFadeElapsed < 0 || !this._precipMat || !this._precip)
      return;
    // `delta` ici est en secondes de SIMULATION (mise à l'échelle par la vitesse) : en
    // accéléré il serait énorme → le fondu se ferait instantanément. On le borne à un pas
    // temps-réel plausible (rawDelta est plafonné à 0.1 s) pour un fondu toujours fluide.
    // |delta| : un fondu est une DURÉE, pas un déplacement dans le temps — il doit se
    // dérouler pareil quand la timebar fait reculer la simulation (delta négatif), sinon
    // il reste figé à mix = 0 tout le temps de la marche arrière.
    this._precipFadeElapsed += Math.min(Math.abs(delta), 0.1);
    const t = Math.min(this._precipFadeElapsed / PRECIP_FADE_SECONDS, 1);
    this._precip.mix.value = t;
    if (t >= 1) {
      // Fin : la cible devient la frame courante (map), on réinitialise le fondu.
      if (this._precipFadeTarget) this._precipMat.map = this._precipFadeTarget;
      this._precip.mix.value = 0;
      this._precip.mapB.value = null;
      this._precipFadeTarget = null;
      this._precipFadeElapsed = -1;
      this._precipMat.needsUpdate = true;
    }
  }

  /**
   * Anneau généré depuis une structure publiée (chunk à la demande, voir `proceduralRing`).
   * PROPRIÉTAIRE de la texture : cet objet. Elle est créée UNE fois (`_proceduralRing`), les appels du LOD et du
   * chargement initial la réutilisent, les appels simultanés partagent la même promesse, un résultat qui arrive
   * après `dispose()` est jeté, et `dispose()` la libère (le `TextureSystem` ne la connaît pas).
   */
  private _loadRing(): Promise<void> {
    const id = this.config.ring?.profile;
    if (!id) return Promise.resolve();
    this._proceduralRingPending ??= this._buildProceduralRing(id).finally(
      () => {
        this._proceduralRingPending = undefined;
      }
    );
    return this._proceduralRingPending;
  }

  /**
   * L'anneau d'un corps SANS texture (Hauméa, en teinte unie) : aucun chargement d'image ne l'entraîne. Il attend que la caméra
   * approche, et un échec se retente à un rythme qui ralentit.
   */
  private _loadRingAlone(camera: THREE.Camera, maxRadii: number): void {
    if (!this.config.ring || this._denseRing || this._proceduralRingPending)
      return;
    const failed = this._ringFailure;
    if (
      failed &&
      isTileRetryPending(failed.at, failed.failures, performance.now())
    )
      return;
    const radius = this.config.radius * this._scaleFactor;
    this.group.getWorldPosition(this._lodWorldPos);
    if (camera.position.distanceTo(this._lodWorldPos) > maxRadii * radius)
      return;
    void this._loadRing();
  }
  private _ringFailure: { at: number; failures: number } | null = null;

  private async _buildProceduralRing(id: string): Promise<void> {
    if (this._proceduralRing || this._dustRing || this._denseRing) return;
    try {
      const { createProceduralRingTexture, ringStructureOf } =
        await import('./proceduralRing');
      if (this._disposed || this._proceduralRing || this._dustRing) return;
      const ringMesh = this.layers.get('ring');
      if (!ringMesh) return;
      const { scattering, measured, planetRadiusKm } = ringStructureOf(id);
      if (measured) {
        const { applyDenseRing } = await import('./denseRing');
        if (this._disposed || this._denseRing) return;
        this._denseRing = applyDenseRing(measured.profile, {
          ring: ringMesh as THREE.Mesh,
          surface: this.layers.get('surface') as THREE.Mesh | undefined,
          radius: this.config.radius,
          radiusKm: planetRadiusKm,
          figure: this.figure,
        });
        ringMesh.visible = true;
        return;
      }
      if (scattering) {
        // Poussière : la lumière diffusée (fonction de phase publiée), pas une carte d'opacité.
        const { applyDustRing } = await import('./dustRing');
        if (this._disposed || this._dustRing) return;
        this._dustRing = applyDustRing(
          ringMesh as THREE.Mesh,
          scattering.table
        );
        ringMesh.visible = true;
        return;
      }
      const { alphaMap, reflectance } = createProceduralRingTexture(id);
      this._proceduralRing = alphaMap;
      const material = ringMesh.material as THREE.MeshStandardMaterial;
      material.alphaMap = alphaMap;
      ringMesh.visible = true;
      material.color = new THREE.Color(reflectance, reflectance, reflectance);
      material.emissive = new THREE.Color(
        reflectance,
        reflectance,
        reflectance
      );
      material.emissiveIntensity = 0.6;
      material.needsUpdate = true;
    } catch {
      this._ringFailure = {
        at: performance.now(),
        failures: (this._ringFailure?.failures ?? 0) + 1,
      };
      Logger.warn(`[CelestialObject] Procedural ring failed for ${this.name}`);
    }
  }

  // ============================================================================
  // UPDATE — called every frame via AnimationSystem
  // ============================================================================

  private _registerForUpdates(): void {
    this.animationSystem.addUpdatable(this);
  }

  /**
   * Mise à jour visuelle uniquement (rotation propre, nuages, shader jour/nuit).
   * La position orbitale, elle, est gérée par OrbitalMechanics.
   * Ignorée quand le corps est hors-champ (visible=false).
   */
  update(
    delta: number,
    sunWorldPosition: THREE.Vector3 | null,
    visible: boolean,
    _cameraPosition?: THREE.Vector3,
    moonWorldPosition?: THREE.Vector3 | null,
    compileContext?: AerialCompileContext
  ): void {
    // AVANT le test de visibilité, délibérément. La rotation propre est une INTÉGRALE : sauter
    // une frame ne la retarde pas d'une frame, il la décale DÉFINITIVEMENT — rien ne la
    // rattrape ensuite. La placer après le `return` hors-champ faisait donc perdre la phase de
    // tout le temps passé hors du frustum, de façon cumulative et invisible : on s'éloigne d'un
    // corps, on y revient, sa face éclairée n'est plus la bonne. Mesuré sur la Terre au
    // démarrage (?debug-solar) : 0,68° puis 2,35° d'erreur de longitude selon la durée, soit
    // exactement le temps simulé écoulé sans intégration — 50× le seuil de e2e/subsolar.spec.ts.
    // Le reste de cette méthode (uniformes de shader) n'a, lui, aucun effet cumulatif : il reste
    // légitimement derrière le test de visibilité.
    this._advanceSpin(delta);
    if (sunWorldPosition) this.sunWorld.copy(sunWorldPosition);
    if (_cameraPosition) this._maybeLoadSky(_cameraPosition, compileContext);
    this._tickPrecompileRelease(visible);
    if (!visible) return;

    const lights = this.layers.get('lights');
    if (lights?.material instanceof THREE.ShaderMaterial && sunWorldPosition) {
      const uniforms = lights.material
        .uniforms as unknown as NightLightsShader.NightLightsUniforms;
      uniforms.sunPosition.value?.copy(sunWorldPosition);
    }

    // Couche pluie : direction du Soleil (éclairage jour/nuit) + fondu enchaîné.
    if (this._precip && sunWorldPosition)
      this._precip.sunPosition.value.copy(sunWorldPosition);

    // Overlays de donnée MODÈLE posés sur une couche d'apparence physique : ils portent le
    // même terminateur que la couche qu'ils remplacent, donc la même position du Soleil.
    if (sunWorldPosition && this._dataOverlayMats.size > 0) {
      for (const overlay of this._dataOverlayMats.values()) {
        getOverlaySunUniform(overlay)?.value.copy(sunWorldPosition);
      }
    }
    this._tickPrecipFade(delta);

    // Le halo Fresnel a besoin de la position du Soleil pour n'illuminer que le
    // côté jour du limbe.
    const atmosphere = this.layers.get('atmosphere');
    if (
      atmosphere?.material instanceof THREE.ShaderMaterial &&
      sunWorldPosition
    ) {
      // Le ciel calculé (`skyScattering`) n'a pas cet uniform : il lit le Soleil juste avant son
      // rendu, dans le repère de la vue (`skyLayer.ts`).
      const uniforms = atmosphere.material.uniforms as unknown as {
        sunPosition?: THREE.IUniform<THREE.Vector3 | null>;
      };
      uniforms.sunPosition?.value?.copy(sunWorldPosition);
    }

    // Ombre portée de la planète sur son anneau : centre + rayon (échelle
    // courante) + direction du Soleil, en coordonnées monde.
    if (this._ringShadow && sunWorldPosition) {
      this.group.getWorldPosition(this._ringWorldPos);
      this._ringShadow.planetCenter.value.copy(this._ringWorldPos);
      this._ringShadow.planetRadius.value =
        this.config.radius * this._scaleFactor;
      this._ringShadow.sunDirection.value
        .subVectors(sunWorldPosition, this._ringWorldPos)
        .normalize();
      this._dustRing?.update(
        _cameraPosition,
        this._ringShadow.sunDirection.value,
        this._ringWorldPos
      );
      this._denseRing?.update();
    }

    // Position monde du Soleil : alimente uMoonSunPos, dont dépendent TROIS masques — le
    // masque nuit du clair de Lune, le fondu jour/nuit des nuages et la coupe de normal map
    // au terminateur. Le shader en dérive sa direction par fragment (cf. fragmentSunDir).
    //
    // Écrit HORS de la condition sur la Lune, délibérément : deux de ces trois masques n'ont
    // rien à voir avec elle, et les faire dépendre de la disponibilité d'une position lunaire
    // les laissait sur l'ancienne valeur par défaut dès que celle-ci manquait — terminateur
    // faux, relief visible sur toute la face nuit. C'était la cause du « relief partout la
    // nuit ». La valeur par défaut est désormais (0,0,0), c'est-à-dire la position RÉELLE du
    // Soleil dans cette scène : même non écrite, elle est juste. Ceinture et bretelles.
    if (this._moonlight && sunWorldPosition) {
      this._moonlight.sunPosition.value.copy(sunWorldPosition);
      this._cloudsMoonlight?.sunPosition.value.copy(sunWorldPosition);
    }

    // Clair de Lune sur la face nuit (Terre) : position de la Lune + intensité
    // selon la phase = fraction éclairée de la Lune vue depuis la Terre ≈
    // (1 + cos(angle Soleil-Lune-Terre)) / 2 : ~1 à la pleine Lune, ~0 à la nouvelle.
    if (this._moonlight && sunWorldPosition && moonWorldPosition) {
      this.group.getWorldPosition(this._selfWorldPos);
      this._moonlight.position.value.copy(moonWorldPosition);

      const toSun = _tmpMoonVecA
        .subVectors(sunWorldPosition, moonWorldPosition)
        .normalize();
      const toEarth = _tmpMoonVecB
        .subVectors(this._selfWorldPos, moonWorldPosition)
        .normalize();
      const phase = (1 + toSun.dot(toEarth)) * 0.5;
      this._moonlight.strength.value = phase * MOONLIGHT_MAX_STRENGTH;
    }
  }

  /**
   * Fait avancer la rotation propre d'une frame. Séparé de `update` parce qu'il doit tourner
   * même hors-champ (cf. l'appel).
   *
   * Un corps dont la phase est PILOTÉE par la date (`setSurfaceRotation`, la Terre) n'intègre
   * pas : sa rotation lui est réassignée en absolu à chaque frame, et l'incrément viendrait
   * s'ajouter par-dessus. Inoffensif au temps réel (~0,004°/frame), catastrophique à 1 an/s où
   * une frame vaut ~6 jours simulés.
   *
   * La dérive PROPRE des nuages, elle, reste incrémentale dans les deux cas : elle est
   * relative au `_meshGroup`, donc indépendante de la façon dont la phase du sol est obtenue.
   */
  private _advanceSpin(delta: number): void {
    if (!this._surfaceRotationDriven)
      this._meshGroup.rotation.y += this._spinSign * this.rotationSpeed * delta;

    const clouds = this.layers.get('clouds');
    if (clouds && this._realCloudDrift) {
      clouds.rotation.y +=
        this._spinSign * this.rotationSpeed * delta * CLOUDS_ROTATION_FACTOR;
      // Suit la dérive des nuages pour aligner l'ombre portée sur la surface :
      // une rotation Y = décalage de longitude = décalage d'UV.x (÷ 2π).
      if (this._cloudShadow)
        this._cloudShadow.offset.value = clouds.rotation.y / (Math.PI * 2);
    }
  }

  /**
   * Impose l'angle de rotation axiale de la surface (Y), calculé depuis la date par
   * `OrbitalMechanics` pour que le point subsolaire tombe sur sa vraie longitude géographique.
   *
   * Appeler cette méthode déclare le corps « à phase pilotée » : il cesse définitivement
   * d'intégrer sa rotation lui-même (cf. `_advanceSpin`). C'est ce qui fait de la phase une
   * grandeur DÉRIVÉE de la date plutôt qu'un cumul — donc insensible aux frames sautées, au
   * culling, à la pause, à un onglet mis en arrière-plan ou à une reprise après éclipse de
   * rendu. Le cumul, lui, ne se rattrapait jamais.
   */
  setSurfaceRotation(radians: number): void {
    this._surfaceRotationDriven = true;
    this._meshGroup.rotation.y = radians;
  }

  /**
   * Applique l'irradiance solaire et l'occultation analytique aux couches PBR.
   * La couche `lights` (lumières de ville) en est exclue : c'est un phénomène de
   * la face nuit, alimenté par les villes — une éclipse (ombre sur la face jour)
   * ne doit pas l'éteindre. Son shader gère lui-même sa visibilité jour/nuit.
   */
  setLightAttenuation(attenuation: number): void {
    const bounded = THREE.MathUtils.clamp(attenuation, 0, 6);
    this._lightAttenuation = bounded;
    this.layers.forEach((mesh, layerName) => {
      if (layerName === 'lights') return;
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) =>
        setMaterialLightAttenuation(material, bounded)
      );
    });
    this._overlayMaterials.forEach((material) =>
      setMaterialLightAttenuation(material, bounded)
    );
  }

  /**
   * Alimente l'ombrage d'éclipse par fragment (Terre uniquement — no-op silencieux sur les
   * autres corps, `_eclipseShadow` y est `undefined`). `occluderPosition: null` ou
   * `occluderRadius <= 0` désactive proprement le calcul pour cette frame (pas de Lune dans
   * la scène) : le shader renvoie alors un facteur neutre (1.0), voir `eclipseShadowAt`.
   */
  /**
   * Vrai si ce corps peut RÉFRACTER la lumière dans son ombre, c'est-à-dire s'il a une
   * atmosphère : c'est ce qui rend cuivrée l'ombre de la Terre sur la Lune, et ce qui laisse
   * neutre celle de la Lune sur la Terre. Lu sur les couches construites depuis le catalogue,
   * jamais sur un nom de corps.
   */
  get refractsLight(): boolean {
    return this.layers.has('atmosphere');
  }

  /**
   * Teinte de l'ombre portée sur ce corps, calculée côté CPU. Sert au mode Éducatif : ses
   * positions comprimées interdisent le calcul par fragment, alors qu'une éclipse de Lune y
   * est justement l'un des deux phénomènes qu'on vient y voir. `null` = pas d'ombre colorée.
   */
  setUmbraTint(tint: readonly [number, number, number] | null): void {
    if (!this._eclipseShadow) return;
    const target = this._eclipseShadow.umbraTint.value;
    if (tint) target.setRGB(tint[0], tint[1], tint[2]);
    else target.setRGB(1, 1, 1);
    this._overlayMaterials.forEach((m) => this._syncOverlayEclipse(m));
    this._syncLayerEclipse();
  }

  setEclipseShadowSource(
    sunPosition: THREE.Vector3,
    sunRadius: number,
    occluderPosition: THREE.Vector3 | null,
    occluderRadius: number,
    occluderRefracts = false
  ): void {
    if (!this._eclipseShadow) return;
    this._eclipseShadow.sunPosition.value.copy(sunPosition);
    this._eclipseShadow.sunRadius.value = sunRadius;
    this._eclipseShadow.occluderRefracts.value = occluderRefracts ? 1 : 0;
    if (occluderPosition && occluderRadius > 0) {
      this._eclipseShadow.occluderPosition.value.copy(occluderPosition);
      this._eclipseShadow.occluderRadius.value = occluderRadius;
    } else {
      this._eclipseShadow.occluderRadius.value = 0;
    }
    this._overlayMaterials.forEach((m) => this._syncOverlayEclipse(m));
    this._syncLayerEclipse();
  }

  /**
   * Oriente l'axe de rotation du corps le long de `sceneNorth` (vecteur unité dans le
   * repère scène = direction du pôle de spin réel, cf. EphemerisService.getNorthPoleDirection).
   * On aligne le +Y local du _tiltGroup (= axe de spin du _meshGroup) sur ce vecteur, ce qui
   * fixe obliquité ET azimut. Le _tiltGroup n'étant porté que par la translation du group,
   * l'axe reste fixe dans l'espace le long de l'orbite → saisons correctes.
   *
   * +Y porte aussi le HAUT de la carte : l'appelant passe donc le pôle nord de l'UAI, et `spinSign` = −1 pour un corps
   * qui tourne en main gauche autour de ce pôle (Uranus), sans quoi sa carte serait posée tête en bas.
   */
  setAxisDirection(sceneNorth: THREE.Vector3, spinSign: 1 | -1 = 1): void {
    this._tiltGroup.quaternion.setFromUnitVectors(LOCAL_UP, sceneNorth);
    this._spinSign = spinSign;
  }

  /**
   * Quaternion monde du `_tiltGroup` : le repère dans lequel `_meshGroup` effectue sa rotation
   * propre. C'est CE repère (aligné sur le vrai pôle IAU, obliquité + azimut) qui est
   * équatorial ; le repère de la scène, lui, est écliptique. Toute grandeur équatoriale
   * (longitude subsolaire = RA − GAST) doit donc être composée ici, pas dans la scène.
   */
  getTiltQuaternion(out = new THREE.Quaternion()): THREE.Quaternion {
    return this._tiltGroup.getWorldQuaternion(out);
  }

  /** Retourne l'axe nord de rotation courant dans le rep�re monde. */
  getAxisDirection(out = new THREE.Vector3()): THREE.Vector3 {
    this._tiltGroup.getWorldQuaternion(_tmpWorldQuaternion);
    return out.copy(LOCAL_UP).applyQuaternion(_tmpWorldQuaternion).normalize();
  }

  /**
   * Facteur d'échelle visuel en mode Explo : vraie taille physique via radiusKm.
   *   (radiusKm / KM_PER_AU × SQRT_K) / config.radius
   * 1 si le corps n'a pas de rayon physique connu (garde la taille de base).
   */
  private _exploScaleFactor(): number {
    const radiusKm = this.config.realData?.radiusKm;
    if (!radiusKm) return 1;
    return ((radiusKm / KM_PER_AU) * SQRT_K) / this.config.radius;
  }

  /** Applique un facteur d'échelle donné aux couches et met à jour le rayon de cadrage. */
  private _applyScaleFactor(factor: number): void {
    this._scaleFactor = factor;
    this._meshGroup.scale.setScalar(factor);
    this.group.userData['radius'] = this.config.radius * factor;
    this._meshGroup.visible = true;
  }

  /**
   * Rayon de cadrage FINAL pour un mode donné, calculé directement (indépendant de
   * `userData['radius']`, qui peut être en cours de morph — cf. `setScaleMorph`). Sert à
   * `CameraSystem.setTarget` pour poser les bornes de zoom sur la taille CIBLE plutôt que sur
   * une valeur transitoire : sans ça, sélectionner un corps pendant que le morph Éduc→Explo
   * est encore en cours (ex. un permalien `?mode=explo&body=...`, où le mode ET le corps sont
   * appliqués dans la même passe synchrone) verrouillait des bornes de zoom calculées sur la
   * taille éducative encore affichée à cet instant, bien plus grosse que la taille physique
   * réelle — jusqu'à ~240× trop permissif sur le zoom arrière une fois le morph terminé.
   */
  /**
   * Rayon à ne pas franchir : celui du modèle de forme le plus saillant, pas le rayon moyen.
   * Un corps irrégulier dépasse largement sa sphère équivalente (Éros : 2,1 fois), donc s'en
   * approcher « à 1,15 rayon » plaçait la caméra à l'intérieur du maillage. Sans modèle, la
   * sphère EST le corps et les deux rayons coïncident.
   */
  getClearanceRadius(mode: 'educ' | 'explo', toward?: THREE.Vector3): number {
    const extent = this.config.model?.extentRatio ?? 1;
    if (!toward) return this.getFrameRadius(mode) * extent;
    // DANS LA DIRECTION DE LA CAMÉRA (lot 48) : l'ellipsoïde rendu, et le sol MESURÉ par le
    // relief quand il est posé. Mesuré sur la Terre sous Sentinel-2 : un plancher de 0,9 km
    // compté depuis la sphère de 6 371 km plaçait la caméra 3,2 km SOUS le sol à 23° de
    // latitude, l'ellipsoïde y passant 3,8 km plus haut et le relief plus haut encore.
    const onFigure = this.figureRatioToward(toward);
    const ground = this.measuredGroundRatio;
    // L'étendue d'un MODÈLE de forme seulement : sans modèle elle vaut 1, la sphère moyenne, et
    // la prendre pour plancher arrêtait la caméra sur la sphère là où l'ellipsoïde passe DESSOUS,
    // c'est-à-dire au-delà de ~35° de latitude : 4,9 km au-dessus du sol de Paris (lot 53).
    // Le sol mesuré REMPLACE l'ellipsoïde, même plus bas : Apollo 11 est 1,9 km sous la sphère moyenne, et la caméra
    // s'arrêtait 2 km au-dessus des pas d'Armstrong (lot 44).
    const shape = this.config.model ? extent : 0;
    return this.getFrameRadius(mode) * Math.max(shape, ground ?? onFigure);
  }

  /**
   * Rayon du sol MESURÉ sous la visée, en km (moteur de surface, relief posé), ou `null` : le
   * dégagement retombe alors sur l'ellipsoïde rendu.
   */
  setMeasuredGroundRadiusKm(km: number | null): void {
    this._measuredGroundKm = km !== null && Number.isFinite(km) ? km : null;
  }

  /** Le même, en rayons du corps. */
  get measuredGroundRatio(): number | null {
    const radiusKm = this.config.realData?.radiusKm;
    return this._measuredGroundKm !== null && radiusKm
      ? this._measuredGroundKm / radiusKm
      : null;
  }

  private _measuredGroundKm: number | null = null;

  /** Aucune couche d'air dessinée : le sol vu de près règle l'exposition à lui seul (`core/adaptiveExposure`). */
  get airless(): boolean {
    return !this.layers.has('atmosphere');
  }

  /** La clarté de l'image sous la caméra (moteur de surface, `tileTone`), ou `null`. */
  groundTone: number | null = null;
  setGroundTone(tone: number | null): void {
    this.groundTone = tone;
  }
  private readonly _towardScratch = new THREE.Vector3();
  /** Position monde du Soleil, la dernière reçue par `update` (le ciel calculé la lit). */
  readonly sunWorld = new THREE.Vector3();
  /** Ciel calculé : 0 absent, 1 en chargement, 2 posé (`skyLayer.ts`). */
  private _sky = 0;
  private readonly _skyScratch = new THREE.Vector3();

  /**
   * Charge le ciel calculé (`skyLayer.ts`, un morceau à part) quand la caméra arrive, EN EXPLO, à
   * moins de `SKY_LOAD_RADII` rayons d'un corps qui déclare un modèle de diffusion ; jamais au
   * démarrage. Mesuré le 2026-10-13 : en Éducatif, regarder la Lune le chargeait (elle y est à
   * moins de 20 rayons terrestres) et recompilait les matériaux de la Terre, ~7 s de thread de
   * plus sous frein × 6, assez pour faire rougir `e2e/places.spec.ts` trois fois sur un EPYC 7763.
   * Un échec se rejoue à l'approche suivante.
   */
  private _maybeLoadSky(
    cameraWorld: THREE.Vector3,
    compileContext?: AerialCompileContext
  ): void {
    const model = this.config.skyScattering;
    const radiusKm = this.config.realData?.radiusKm;
    const atmosphere = this.layers.get('atmosphere');
    // EN EXPLO SEULEMENT (facteur d'échelle 1 = Éducatif) : le planétarium compressé place la
    // Lune à moins de 20 rayons de la Terre, et le ciel s'y chargeait en regardant la Lune.
    if (
      !model ||
      !radiusKm ||
      !atmosphere ||
      this._sky ||
      this._scaleFactor === 1
    )
      return;
    if (
      cameraWorld.distanceTo(this.group.getWorldPosition(this._skyScratch)) >
      this.renderedRadius() * SKY_LOAD_RADII
    )
      return;
    this._sky = 1;
    void this._loadSky(model, radiusKm, atmosphere, compileContext);
  }

  /** La précompilation de la perspective aérienne en attente de libération (au plus UNE par corps). */
  private _aerialPrecompile: AerialPrecompile | null = null;
  /** Images visibles rendues depuis la pose du ciel : les copies sont libérées à la 3e. */
  private _framesSinceSky = 0;

  /**
   * Charge le ciel, et compile avant (hors du fil principal) les programmes qu'il va poser, si le
   * contexte de rendu le permet. `_sky` reste à 1 pendant TOUTE l'opération : une seule à la fois,
   * et un échec, quel qu'il soit, le remet à 0 pour rejouer à l'approche suivante, sans jamais
   * retenter à chaque image (le seuil d'approche n'est testé qu'avec `_sky === 0`).
   */
  private async _loadSky(
    model: SkyScatteringModelId,
    radiusKm: number,
    atmosphere: THREE.Mesh,
    compileContext?: AerialCompileContext
  ): Promise<void> {
    let precompile: AerialPrecompile | null = null;
    try {
      // La précompilation est FACULTATIVE : son morceau qui ne se charge pas ne doit jamais
      // empêcher la pose du ciel (le rendu de référence compile à la première image, comme avant).
      // L'échec est mémorisé : pas de nouvel import à chaque approche.
      const aerialImport =
        compileContext && !this._aerialUnavailable
          ? import('./aerialPrecompile').catch((error: unknown) => {
              this._aerialUnavailable = true;
              Logger.warn(error);
              return null;
            })
          : Promise.resolve(null);
      const [sky, aerial] = await Promise.all([
        import('./skyLayer'),
        aerialImport,
      ]);
      if (this._disposed) return this._abandonSky();
      if (aerial && compileContext) {
        try {
          if (aerial.canPrecompile(compileContext)) {
            precompile = aerial.precompileAerial(
              atmosphere,
              model,
              compileContext
            );
            await precompile.ready;
          }
        } catch (error: unknown) {
          precompile?.release();
          precompile = null;
          Logger.warn(error);
        }
        // Le corps a pu être libéré pendant la compilation.
        if (this._disposed) {
          precompile?.release();
          return this._abandonSky();
        }
      }
      sky.attachSky(this, model, radiusKm, atmosphere);
      this._sky = 2;
      this._aerialPrecompile = precompile;
      this._framesSinceSky = 0;
    } catch (error: unknown) {
      precompile?.release();
      this._sky = 0;
      Logger.warn(error);
    }
  }

  /** Le morceau de précompilation n'a pas pu être importé : on n'essaie plus, le ciel se pose seul. */
  private _aerialUnavailable = false;

  private _abandonSky(): void {
    this._sky = 0;
  }

  /** Libère les copies de précompilation quand les vrais matériaux ont rendu quelques images. */
  private _tickPrecompileRelease(visible: boolean): void {
    if (!this._aerialPrecompile || !visible) return;
    if (++this._framesSinceSky < PRECOMPILE_RELEASE_FRAMES) return;
    this._aerialPrecompile.release();
    this._aerialPrecompile = null;
  }

  /** Rayon RENDU courant (le morph Éduc↔Explo le fait varier). */
  renderedRadius(): number {
    return (
      (this.group.userData['radius'] as number | undefined) ??
      this.config.radius * this._scaleFactor
    );
  }

  /**
   * Rapport du rayon de l'ellipsoïde RENDU au rayon moyen, dans la direction d'un point monde :
   * le niveau de la mer sous ce point. Lu par le plancher d'approche et par le ciel calculé.
   */
  figureRatioToward(worldPoint: THREE.Vector3): number {
    const local = this._meshGroup.worldToLocal(
      this._towardScratch.copy(worldPoint)
    );
    return this.figure && local.lengthSq() > 0
      ? figureRadius(this.figure, ...normalized(local))
      : 1;
  }

  /**
   * La matrice qui ramène à la sphère unité l'ellipsoïde du corps RENDU, pour `core/screenOcclusion.ts` : les dimensions du
   * modèle de forme quand il est affiché, sinon la figure publiée. `null` quand le corps est une sphère.
   */
  figureToUnitSphere(): number[] | null {
    const model = this._modelMeshes[0];
    const node = model ?? this._meshGroup;
    const axes = this._unitAxes;
    if (model) {
      if (!model.geometry.boundingBox) model.geometry.computeBoundingBox();
      model.geometry.boundingBox!.getSize(axes).multiplyScalar(0.5);
    } else if (this.figure) {
      const { a, b, c } = this.figure;
      axes.set(a, c, b).multiplyScalar(this.config.radius);
    } else return null;
    node.updateWorldMatrix(true, false);
    const e = this._unitScratch.copy(node.matrixWorld).invert().elements;
    return axes
      .toArray()
      .flatMap((axis, row) => [0, 4, 8].map((col) => e[row + col]! / axis));
  }
  private readonly _unitAxes = new THREE.Vector3();
  private readonly _unitScratch = new THREE.Matrix4();

  shippedSurfaceWidthPx(): number {
    const served = this.textureSystem.resolveSurfaceQuality(this.name, 0);
    return (served ? TEXTURE_QUALITY_PIXELS[served] : 0) ?? 0;
  }

  getApproachFloorFactor(): number | undefined {
    const textureWidth = this.shippedSurfaceWidthPx();
    // L'imagerie streamée, quand elle peint, EST la finesse servie : au niveau 8 la mosaïque
    // lunaire vaut 131 072 px sur 360°, soit seize fois une texture 8k, et le plancher tombe
    // de 128 à environ 8 km par la même formule, sans la changer (lot 9, phase 9C).
    const widthPx = Math.max(textureWidth, this._streamedImageryWidthPx);
    return widthPx > 0 ? approachFloorRadiusFactor(widthPx) : undefined;
  }

  /**
   * Déclare la finesse de l'imagerie STREAMÉE qui recouvre effectivement la surface, en pixels
   * sur 360° de longitude. 0 remet le corps sur sa seule texture livrée.
   *
   * Renvoie `true` quand la valeur a changé : l'appelant sait alors qu'il doit demander à
   * `CameraSystem` de recalculer ses bornes d'approche, qui ne sont posées qu'à la sélection.
   */
  setStreamedImageryWidth(widthPx: number): boolean {
    const next = Number.isFinite(widthPx) ? Math.max(0, widthPx) : 0;
    if (next === this._streamedImageryWidthPx) return false;
    this._streamedImageryWidthPx = next;
    return true;
  }

  getFrameRadius(mode: 'educ' | 'explo'): number {
    return mode === 'explo'
      ? this.config.radius * this._exploScaleFactor()
      : this.config.radius;
  }

  /**
   * Bascule le mode d'échelle.
   * En Explo : chaque corps est réduit/agrandi à sa vraie taille physique via radiusKm.
   * En Éducatif : retour à la taille de base (scaleFactor = 1).
   */
  setScaleMode(mode: 'educ' | 'explo'): void {
    this._applyScaleFactor(mode === 'explo' ? this._exploScaleFactor() : 1);
  }

  /**
   * Morphe la taille entre Éducatif (`p = 0`, taille de base) et Explo (`p = 1`, vraie
   * taille physique). Sert à la transition animée Éduc↔Explo ; interpolation linéaire du
   * facteur, cohérente avec le morphing des positions dans `OrbitalMechanics`.
   */
  setScaleMorph(p: number): void {
    const explo = this._exploScaleFactor();
    this._applyScaleFactor(1 + (explo - 1) * p);
  }

  /**
   * Ajuste le LOD selon la distance exprimée en rayons apparents. Cette métrique reste
   * cohérente entre tailles pédagogiques et rayons physiques, contrairement aux unités scène.
   * `_lodPending` empêche d'empiler plusieurs chargements concurrents.
   */
  async updateLODTextures(
    camera: THREE.Camera,
    maxNormalizedDistance = 250,
    threshold = 2
  ): Promise<void> {
    // Le modèle de forme a son propre LOD, indépendant des textures : les corps modélisés n'en
    // ont pas, et le garde ci-dessous les aurait privés de tout changement de niveau.
    if (this.config.model && camera && this.group) this._updateModelLOD(camera);
    if (!camera || !this.group) return;
    if (!this._hasTextures) {
      this._loadRingAlone(camera, maxNormalizedDistance);
      return;
    }

    this.group.getWorldPosition(this._lodWorldPos);
    const distance = camera.position.distanceTo(this._lodWorldPos);
    const worldRadius = Math.max(
      (this.group.userData['radius'] as number | undefined) ??
        this.config.radius * this._scaleFactor,
      1e-9
    );
    const normalizedDistance = Math.min(
      distance / worldRadius,
      maxNormalizedDistance
    );
    // La géométrie de relief dépend uniquement de la distance courante et doit pouvoir
    // repasser immédiatement en résolution standard, même si un chargement de texture est
    // encore en vol.
    this._updateSurfaceTessellation(normalizedDistance);

    // Un chargement (async) est déjà en vol : ne pas en empiler un second. Le tick LOD
    // suivant réévaluera une fois celui-ci terminé. Sans ce garde, un corps dont la texture
    // met du temps à décoder (grosse 4k, ex. le Soleil) accumulait des requêtes concurrentes
    // à chaque tick — le garde était décrit en commentaire mais jamais réellement posé.
    // Le palier de texture suit la TAILLE du disque à l'écran, pas la seule distance : le zoom optique
    // rétrécit le champ et grossit le disque sans bouger la caméra (`core/textureLod.ts`). Le
    // relief, lui, reste sur la distance géométrique, plus haut. Lue AVANT le garde : ce que la caméra
    // veut maintenant décide du sort d'une texture qui arrive pendant le vol (`_applyLoadedTexture`).
    const textureDistance =
      camera instanceof THREE.PerspectiveCamera
        ? textureLodDistance(normalizedDistance, camera.fov)
        : normalizedDistance;
    this._wantedTextureDistance = textureDistance;

    // On ne recharge que si le PALIER de qualité change réellement. Comparer la distance
    // brute (± threshold) relançait un chargement au moindre déplacement autour d'un seuil
    // de palier → oscillation entre deux résolutions (« thrash » LOD) et re-décodes inutiles.
    const nextQuality = this.textureSystem.resolveSurfaceQuality(
      this.name,
      textureDistance
    );
    // Garde-fou distance : sous le seuil ET même palier ET toutes les couches posées à ce palier → rien
    // à faire. La dernière condition compte : une transition multicouche partielle (une couche posée
    // au palier bas, les suivantes jetées par un retour de caméra) laisse `_lastLODQuality` au palier
    // fin alors qu'une couche est restée plus grossière ; sans elle, un retour à moins du seuil de
    // distance du recul la laissait ainsi.
    if (
      nextQuality === this._lastLODQuality &&
      Math.abs(textureDistance - this.lastLODNormalizedDistance) < threshold &&
      this._layersAtWantedTier(textureDistance)
    ) {
      return;
    }
    // HYSTÉRÉSIS : le palier posé n'est quitté vers un palier plus grossier qu'une fois la descente
    // franche (`core/lodTexturePolicy`). La montée, elle, part tout de suite.
    const committed = this._lastLODQuality;
    if (
      committed &&
      nextQuality &&
      nextQuality !== committed &&
      keepFinerTier({
        currentPx: this._widthOf(committed),
        nominalPx: this._widthOf(nextQuality),
        atMarginPx: this._widthOf(
          this.textureSystem.resolveSurfaceQuality(
            this.name,
            textureDistance / TIER_DOWNGRADE_MARGIN
          )
        ),
      })
    )
      return;
    // Un échec récent de CE palier se retient (le délai double, plafonné) : un service en panne ne
    // reçoit pas une rafale par image, et un échec passager n'est jamais définitif.
    const failure = this._lodFailure;
    if (
      failure &&
      failure.quality === (nextQuality ?? null) &&
      isTileRetryPending(failure.at, failure.failures, performance.now())
    )
      return;

    // Un chargement est déjà en vol : la MÊME intention n'est pas redemandée, mais une intention PLUS RÉCENTE
    // (autre palier) ne l'attend plus : une requête lente retenait toutes les suivantes (Pluton, 1k retardé de
    // 25 s : le 8k n'était demandé qu'après). Au plus deux chargements : le périmé et le courant.
    if (this._lodPending && (nextQuality ?? null) === this._lodInflightQuality)
      return;
    if (this._lodRunsInFlight >= MAX_LOD_RUNS_IN_FLIGHT) return;

    const run = ++this._lodRun;
    // L'intention précédente est périmée : sa requête (si plus personne ne l'attend) est annulée et sa place rendue.
    this._lodAbort?.abort();
    const abort = (this._lodAbort = new AbortController());
    const superseded = (): boolean => run !== this._lodRun;
    this._lodRunsInFlight += 1;
    this._lodPending = true;
    this._lodInflightQuality = nextQuality ?? null;
    this.lastLODNormalizedDistance = textureDistance;

    const generation = this._editionGeneration;
    // Posé seulement si TOUT le palier est arrivé et posé : un échec ou une texture jetée laisse le
    // palier précédent comme « courant », le tick suivant redemande.
    let complete = true;
    let failed = false;
    try {
      for (const textureKey of Object.keys(this.config.textures ?? {})) {
        // Une intention plus récente a pris le relais : plus aucune requête pour celle-ci.
        if (superseded()) {
          complete = false;
          break;
        }
        // Nuages réels actifs : le LOD ne remplace pas la couche `clouds` (l'image
        // satellite GIBS prime sur la texture statique versionnée).
        if (textureKey === 'clouds' && this._realCloudsActive) continue;
        const quality = this.textureSystem.resolveLayerQuality(
          this.name,
          textureKey,
          textureDistance
        );
        // Déjà posée à ce palier : rien à demander.
        if (quality && this._appliedQuality.get(textureKey) === quality)
          continue;
        try {
          const texture = await this.textureSystem.getLODTexture(
            this.name,
            textureKey,
            textureDistance,
            abort.signal
          );
          // Une autre édition a été choisie pendant le chargement : cette carte décrit l'ancienne.
          if (generation !== this._editionGeneration) {
            this._discard(textureKey, texture);
            complete = false;
            continue;
          }
          // Même génération : la configuration lue est celle qui a été chargée.
          this._recordApplied(textureKey);
          // Le helper ré-vérifie l'état après l'await : une observation peut avoir
          // remplacé les nuages pendant le chargement LOD, et la caméra peut avoir changé de palier.
          if (!this._applyLoadedTexture(textureKey, texture, quality))
            complete = false;
        } catch {
          // Une couche en échec n'arrête pas les autres : la dernière texture valide reste appliquée.
          failed = true;
        }
      }
      if (this.config.ring && !superseded()) await this._loadRing();
    } catch {
      failed = true;
    } finally {
      this._lodRunsInFlight -= 1;
      // Un chargement périmé ne touche ni l'échec retenu ni le palier « courant » : ils sont à l'intention récente.
      if (superseded()) {
        // rien
      } else if (failed) {
        this._lodFailure = {
          quality: nextQuality ?? null,
          at: performance.now(),
          failures:
            this._lodFailure?.quality === nextQuality
              ? this._lodFailure.failures + 1
              : 1,
        };
      } else {
        this._lodFailure = null;
        if (complete) this._lastLODQuality = nextQuality;
      }
      if (!superseded()) this._lodPending = false;
    }
  }

  /**
   * Densifie la géométrie de surface au gros plan pour rendre le displacement
   * (relief géométrique) visible, et revient à la géométrie standard au loin.
   * N'agit que si le corps déclare une carte `displacement` — sinon rien à faire,
   * l'effet reste totalement inerte (aucun coût). Ne reconstruit la sphère que sur
   * transition de seuil (pas à chaque frame).
   */
  private _updateSurfaceTessellation(normalizedDistance: number): void {
    if (!this.config.textures?.displacement) return;
    const surface = this.layers.get('surface');
    if (!surface) return;

    const shouldBeHiRes = this._hiResSurfaceActive
      ? normalizedDistance <= RELIEF_TESSELLATION_EXIT_RADII
      : normalizedDistance <= RELIEF_TESSELLATION_ENTER_RADII;
    if (shouldBeHiRes === this._hiResSurfaceActive) return;

    // Première demande : on mémorise la géométrie standard (déjà en place) et on construit
    // la hi-res une seule fois. Les swaps suivants ne font que ré-assigner la référence.
    if (!this._surfaceGeoStd) this._surfaceGeoStd = surface.geometry;
    if (shouldBeHiRes && !this._surfaceGeoHi) {
      this._surfaceGeoHi = createSphereGeometry(
        this.config.radius,
        'surface',
        GEOMETRY_SEGMENTS_HI,
        this.figure
      );
    }
    const next = shouldBeHiRes ? this._surfaceGeoHi : this._surfaceGeoStd;
    if (next && surface.geometry !== next) surface.geometry = next;
    this._hiResSurfaceActive = shouldBeHiRes;
  }

  // ============================================================================
  // MODÈLE DE FORME (corps irréguliers)
  // ============================================================================

  /**
   * Charge le maillage déclaré par `config.model` et masque la sphère.
   *
   * La sphère n'est jamais supprimée, seulement rendue invisible : tout échec — réseau, 404,
   * glTF illisible — laisse le corps affiché en sphère plutôt qu'en trou noir. Le repli est
   * donc l'état par défaut, pas une branche qu'on aurait pu oublier d'écrire.
   *
   * Le maillage est REDIMENSIONNÉ sur le rayon du catalogue à partir de sa propre sphère
   * englobante : le fichier peut être en kilomètres, en mètres ou en unités arbitraires, la
   * scène n'a pas à le savoir. C'est aussi ce qui garantit qu'un modèle mal exporté ne fasse
   * pas soudain mille fois la taille de sa planète.
   */
  /** Monte ou descend le niveau du modèle selon la distance, sans empiler les chargements. */
  private _updateModelLOD(camera: THREE.Camera): void {
    const model = this.config.model;
    if (!model || this._modelLoading) return;
    this.group.getWorldPosition(this._lodWorldPos);
    const radius = Math.max(
      (this.group.userData['radius'] as number | undefined) ??
        this.config.radius * this._scaleFactor,
      1e-12
    );
    const normalized = camera.position.distanceTo(this._lodWorldPos) / radius;
    // Trop loin pour qu'il se distingue d'une sphère, et rien n'est encore chargé : on ne charge rien.
    // Seulement un corps proche ET près du champ : un maillage ne sert à rien derrière la caméra.
    const ndc = this._modelNdc.copy(this._lodWorldPos).project(camera);
    const nearView = isNearView(ndc.x, ndc.y, ndc.z);
    if (!shouldLoadShapeModel(normalized, this._modelQuality, nearView)) return;
    const next = chooseModelQuality(
      model.resolutions,
      normalized,
      BOOT_QUALITY_PROFILE.maxModelQuality
    );
    if (next && next !== this._modelQuality) void this._loadShapeModel(next);
  }

  /**
   * Le corps vient d'être CIBLÉ (vol de caméra) : son maillage le plus léger part tout de suite, passe
   * devant les autres chargements, et arrive pendant le vol, bien avant qu'il se distingue d'une sphère.
   */
  prepareForApproach(): void {
    const model = this.config.model;
    if (!model || this._modelQuality !== null || this._modelLoading) return;
    const first = lightestModelQuality(model.resolutions);
    if (first) void this._loadShapeModel(first, true);
  }

  /** Rend à la surface la sphère ordinaire : le maillage n'est pas venu, la sphère légère ne suffit plus. */
  private _restoreFullSphere(): void {
    const surface = this.layers.get('surface');
    if (!surface || !this.config.model || this._fullSphere) return;
    this._fullSphere = true;
    const light = surface.geometry;
    surface.geometry = createSphereGeometry(
      this.config.radius,
      'surface',
      undefined,
      this.figure
    );
    light.dispose();
  }

  private async _loadShapeModel(
    quality: ModelQuality,
    urgent = false
  ): Promise<void> {
    const model = this.config.model;
    if (!model || this._modelLoading) return;
    this._modelLoading = quality;
    try {
      const gltf = await loadShapeGltf(
        heavyAssetUrl(
          modelPath(this.name, quality, this.config.model?.edition)
        ),
        urgent
      );
      if (this._disposed) return;

      const meshes: THREE.Mesh[] = [];
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh);
      });
      if (meshes.length === 0)
        throw new Error('glTF sans maillage — on garde la sphère');

      // Recentre sur le CENTRE DE MASSE (c'est lui que l'éphéméride positionne, pas le centre
      // de la boîte) et met à l'échelle par le rayon ÉQUIVALENT-VOLUME, quelle que soit l'unité
      // du fichier : c'est le « rayon moyen » du catalogue. Ajuster le sommet le plus lointain
      // affichait Bennu 15 % trop petit et aurait affiché Éros deux fois trop petit. Le calcul
      // vit dans `core/modelFit.ts`, où il est testé : il a déjà été faux deux fois.
      const world: number[] = [];
      const indices: number[] = [];
      const vertex = new THREE.Vector3();
      for (const mesh of meshes) {
        const attribute = mesh.geometry.getAttribute('position');
        if (!attribute) continue;
        mesh.updateWorldMatrix(true, false);
        const base = world.length / 3;
        for (let i = 0; i < attribute.count; i++) {
          vertex.fromBufferAttribute(attribute as THREE.BufferAttribute, i);
          mesh.localToWorld(vertex);
          world.push(vertex.x, vertex.y, vertex.z);
        }
        const index = mesh.geometry.index;
        if (index)
          for (let i = 0; i < index.count; i++)
            indices.push(base + index.getX(i));
        else for (let i = 0; i < attribute.count; i++) indices.push(base + i);
      }
      const { volume, centroid } = meshVolume(world, indices);
      const scale = fitScale(
        volumeEquivalentRadius(volume),
        this.config.radius
      );
      if (scale === null)
        throw new Error('modèle de volume inexploitable — on garde la sphère');
      gltf.scene.position.set(-centroid[0], -centroid[1], -centroid[2]);
      const root = new THREE.Group();
      root.name = `${this.name}_model`;
      root.add(gltf.scene);
      root.scale.setScalar(scale);

      // Un corps qui a une vraie texture la garde sur sa vraie forme (cf. `core/modelUv.ts`) :
      // même matériau que la sphère, donc mêmes niveaux de texture, ombres et éclipses.
      const draped = this._drapeSurface(meshes);
      // Couleur CUITE (modèle sans texture) : elle a été cuite à la convention de cuisson, le gain
      // la ramène à la règle d'affichage (`core/displayAlbedo.ts`). Drapé, le modèle porte le
      // matériau de la sphère, qui a déjà le sien.
      if (!draped) {
        const gain = displayGain(this.name);
        for (const mesh of meshes)
          for (const m of Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material])
            if (m instanceof THREE.MeshStandardMaterial) {
              m.color.multiplyScalar(gain);
              // Comme toute surface sans océan : la lumière diffusée seule (cf. `createSurfaceMaterial`).
              removeSpecular(m);
            }
      }

      // Un modèle de forme masque un halo comme la sphère qu'il remplace.
      for (const mesh of meshes) markGlowOccluder(mesh);
      // Changement de niveau : le nouveau n'est accroché qu'une fois prêt, l'ancien libéré
      // aussitôt après — jamais d'image sans corps, jamais deux maillages superposés.
      this._disposeShapeModel();
      this._modelRoot = root;
      this._modelMeshes = meshes;
      this._modelDraped = draped;
      this._modelQuality = quality;
      this._meshGroup.add(root);
      const surface = this.layers.get('surface');
      if (surface) surface.visible = false;
      Logger.info(
        `[CelestialObject] Shape model ${quality} loaded for "${this.name}" (${meshes.length} mesh(es))`
      );
    } catch (error) {
      // Volontairement non fatal : la sphère (ou le niveau précédent) reste affichée. Si c'est la sphère
      // légère d'un corps modélisé, elle devient la sphère ordinaire : c'est elle qui le représentera.
      if (this._modelQuality === null) this._restoreFullSphere();
      Logger.warn(
        `[CelestialObject] Shape model ${quality} failed for "${this.name}", keeping what is shown: ${String(error)}`
      );
    } finally {
      this._modelLoading = null;
    }
  }

  /**
   * Donne aux maillages du modèle les coordonnées de la carte équirectangulaire du corps et le
   * matériau de sa sphère. `false` sans texture de surface déclarée : le modèle garde alors la
   * couleur cuite dans ses sommets (Bennu, Éros…), la seule mesure de sa surface qui existe.
   */
  private _drapeSurface(meshes: THREE.Mesh[]): boolean {
    const surface = this.layers.get('surface');
    // Un relief imaginé se pose sur le matériau de la surface : le modèle le porte aussi, d'office en teinte unie.
    if (
      !surface ||
      !(this.config.textures?.surface || this.config.imaginedRelief)
    )
      return false;
    const material = surface.material;
    if (this.config.model?.atlas) {
      // L'atlas est DANS le fichier : on garde la géométrie telle quelle (indexée, normales lisses
      // calculées sur la surface soudée par le script). Un fichier sans coordonnées garde sa
      // propre couleur plutôt qu'une texture qui ne s'y applique pas.
      if (meshes.some((mesh) => !mesh.geometry.getAttribute('uv')))
        throw new Error('modèle déclaré à atlas sans TEXCOORD_0');
      for (const mesh of meshes) {
        const own = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of own) m?.dispose();
        mesh.material = material;
      }
      return true;
    }
    for (const mesh of meshes) {
      const source = mesh.geometry;
      const position = source.getAttribute('position');
      if (!position) continue;
      const indices = source.index
        ? Array.from(source.index.array)
        : Array.from({ length: position.count }, (_, i) => i);
      // Normales LISSES calculées sur le maillage indexé, avant de le déplier : déplié, chaque
      // triangle aurait les siennes et le corps paraîtrait taillé en facettes.
      if (!source.getAttribute('normal')) source.computeVertexNormals();
      const normal = source.getAttribute('normal');
      const draped = drapeEquirectangular(
        position.array as ArrayLike<number>,
        indices
      );
      const normals = new Float32Array(indices.length * 3);
      indices.forEach((vertex, k) => {
        normals[k * 3] = normal.getX(vertex);
        normals[k * 3 + 1] = normal.getY(vertex);
        normals[k * 3 + 2] = normal.getZ(vertex);
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(draped.positions, 3)
      );
      geometry.setAttribute('uv', new THREE.BufferAttribute(draped.uv, 2));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      source.dispose();
      const own = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of own) m?.dispose();
      mesh.geometry = geometry;
      mesh.material = material;
    }
    // Les triangles de la couture lisent u > 1 : la carte doit se répéter horizontalement.
    const map = (material as THREE.MeshStandardMaterial).map;
    if (map && map.wrapS !== THREE.RepeatWrapping) {
      map.wrapS = THREE.RepeatWrapping;
      map.needsUpdate = true;
    }
    return true;
  }

  /** Libère le maillage du modèle affiché (hors de `layers` : libéré ici et nulle part ailleurs). */
  private _disposeShapeModel(): void {
    for (const mesh of this._modelMeshes) {
      mesh.geometry?.dispose();
      // Drapé, le maillage porte le matériau de la sphère : il appartient à `layers`.
      if (this._modelDraped) continue;
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const material of materials) material?.dispose();
    }
    this._modelDraped = false;
    this._modelMeshes = [];
    this._modelGround.clear();
    this._modelRoot?.removeFromParent();
    this._modelRoot = null;
    this._modelQuality = null;
  }

  // ============================================================================
  // CLEANUP
  // ============================================================================

  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    this._lodAbort?.abort();
    this._aerialPrecompile?.release();
    this._aerialPrecompile = null;
    this.animationSystem.removeUpdatable(this);
    this._proceduralRing?.dispose();
    this._proceduralRing = undefined;
    this._dustRing?.dispose();
    this._dustRing = undefined;
    this._denseRing?.dispose();
    this._denseRing = undefined;
    this.layers.forEach((mesh) => {
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      materials.forEach((material) => {
        // TextureSystem owns cached textures. Detach them here, but do not dispose
        // them per mesh: several materials may share one cached GPU resource. Safe today
        // because the catalogue is static and CelestialObjects are never destroyed/recreated
        // mid-session; a future feature that does so would need TextureSystem reference
        // counting before dispose() could safely free the underlying GPU texture too.
        if (material instanceof THREE.MeshStandardMaterial) {
          material.map = null;
          material.normalMap = null;
          material.bumpMap = null;
          material.displacementMap = null;
          material.roughnessMap = null;
          material.alphaMap = null;
          material.emissiveMap = null;
          // Sampler custom de l'ombre nuageuse : détaché du cache partagé.
          const cloudShadow = getCloudShadowUniforms(material);
          if (cloudShadow) cloudShadow.map.value = null;
        }
        if (material instanceof THREE.ShaderMaterial) {
          const uniforms =
            material.uniforms as unknown as NightLightsShader.NightLightsUniforms;
          if (uniforms.lightsMap) uniforms.lightsMap.value = null;
        }
        material.dispose();
      });
    });
    this.layers.clear();
    // Les géométries de surface sont conservées hors du mesh (swap sans reconstruire) :
    // celle actuellement attachée a été disposée ci-dessus, mais les détachées doivent l'être ici
    // pour ne pas fuir. dispose() est idempotent → double appel inoffensif sur l'attachée.
    this._surfaceGeoStd?.dispose();
    this._surfaceGeoHi?.dispose();
    this._surfaceGeoLight?.dispose();
    this._surfaceGeoStd = null;
    this._surfaceGeoHi = null;
    this._surfaceGeoLight = null;
    // Modèle de forme : hors de `layers`, donc libéré ici et nulle part ailleurs.
    this._disposeShapeModel();
    Logger.warn(`[CelestialObject] Disposed "${this.name}"`);
  }
}

/** Les trois composantes d'un vecteur, ramené à une longueur unité. */
function normalized(v: THREE.Vector3): [number, number, number] {
  const length = v.length();
  return [v.x / length, v.y / length, v.z / length];
}
