import type { Lifespan } from '@/core/lifespan';
import type { SkyScatteringModelId } from '@/core/atmosphereScattering';
import type { AerialCompileContext } from '@/components/celestial/aerialPrecompile';
import type { ModelQuality } from '@/core/modelLod';
/**
 * Interfaces TypeScript partagées par toute l'application : configuration des corps
 * célestes, de leurs textures et de leurs anneaux, données astronomiques réelles, et le
 * contrat `IUpdatable` des objets mis à jour à chaque frame.
 */
import type * as THREE from 'three';
import type { Body } from 'astronomy-engine';
import type { OrbitalElements } from './core/kepler';
import type { Locale } from './i18n/locales';

export type { OrbitalElements };

/** Résolutions de texture disponibles (du plus léger au plus détaillé). */
export type TextureQuality = '1k' | '2k' | '4k' | '8k';

/**
 * Catégorie d'un corps — remplace les tests par nom (`name === 'sun'`…).
 * Les petits corps (`asteroid` / `comet` / `dwarf`) sont positionnés par éléments orbitaux
 * (cf. `orbitalElements`). Ceux qui disposent d'une texture ont un mesh ; les autres restent
 * des marqueurs, conformément à l'invariant de vraie taille du mode Exploration.
 */
export type BodyKind =
  | 'star'
  | 'planet'
  | 'moon'
  | 'skybox'
  | 'asteroid'
  | 'comet'
  | 'dwarf'
  /**
   * Objets de la COUCHE INSTRUMENT : sondes et objets interstellaires. Ils ne vivent pas dans
   * `CELESTIAL_CONFIG` (cf. `config/navigable.ts`) — aucun mesh, aucune orbite fermée, aucune
   * page — mais portent une catégorie pour que l'interface les groupe et les nomme sans tester
   * leur nom, comme pour tous les autres corps.
   */
  | 'spacecraft'
  | 'interstellar';

/** Catégories portées par la couche instrument, jamais par le catalogue de la scène. */
export const INSTRUMENT_KINDS: ReadonlySet<BodyKind> = new Set<BodyKind>([
  'spacecraft',
  'interstellar',
]);

/** Catégories de petits corps — positionnés par éléments orbitaux, hors barre de navigation. */
export const SMALL_BODY_KINDS: ReadonlySet<BodyKind> = new Set<BodyKind>([
  'asteroid',
  'comet',
  'dwarf',
]);

/** Référentiel de position d'un corps. */
type OrbitFrame = 'heliocentric' | 'parentRelative';

/** Corps jovien supporté par le modèle d'éphémérides astronomy-engine. */
export type JupiterMoonKey = 'io' | 'europa' | 'ganymede' | 'callisto';

/** Source d'une position relative fournie par une éphéméride spécialisée. */
type RelativeEphemerisSource =
  | { kind: 'jupiterMoon'; moon: JupiterMoonKey }
  | { kind: 'horizonsParentRelative' };

/** Distance de visite caméra par mode d'affichage (unités scène). */
export interface CameraDistance {
  educ: number;
  explo: number;
}

export interface TextureConfig {
  surface?: string;
  normalMap?: string;
  bump?: string;
  /** Carte de hauteur pour le displacement vertex réel (relief géométrique). */
  displacement?: string;
  spec?: string;
  specularMap?: string;
  clouds?: string;
  atmosphere?: string;
  lights?: string;
}

export interface TextureResolutions {
  surface?: TextureQuality[];
  normalMap?: TextureQuality[];
  bump?: TextureQuality[];
  displacement?: TextureQuality[];
  spec?: TextureQuality[];
  specularMap?: TextureQuality[];
  clouds?: TextureQuality[];
  atmosphere?: TextureQuality[];
  lights?: TextureQuality[];
}

/**
 * Modèle de forme 3D d'un corps irrégulier (astéroïde, noyau cométaire).
 *
 * Une sphère texturée ne dit rien de vrai d'un corps de quelques centaines de mètres : ce qui
 * distingue Bennu, c'est sa forme de toupie, pas sa couleur. Le maillage vient d'un modèle de
 * forme scientifique décimé par `scripts/decimate-shape-model.mjs`.
 *
 * Deux conventions que le fichier DOIT respecter, tenues par `config/shapeModels.test.ts` :
 *   - **le pôle sur +Y** (la scène fait tourner chaque corps autour de son Y local ; les
 *     produits PDS portent le pôle sur Z — `decimate-shape-model.mjs --z-up` le déplace) ;
 *   - **un volume qui retrouve le rayon moyen du catalogue** : le modèle est mis à l'échelle par
 *     son rayon ÉQUIVALENT-VOLUME et centré sur son centre de masse (`core/modelFit.ts`).
 *
 * **La sphère reste construite** même quand un modèle est déclaré : elle est simplement masquée
 * quand le maillage arrive. Le repli n'est donc pas un cas particulier à écrire, c'est l'état
 * par défaut — réseau coupé, fichier absent, glTF illisible, appareil qui abandonne : le corps
 * reste visible et rond, jamais absent.
 */
export interface ModelConfig {
  /**
   * Niveaux de détail livrés, du plus fin au plus léger. Les chemins en DÉRIVENT
   * (`catalog.modelPath`, `/assets/models/{corps}/{corps}_shape_{niveau}.glb`) : aucun chemin
   * n'est écrit à la main, comme pour les textures. Un niveau n'est livré que si la source
   * scientifique contient assez de détail pour lui (Ida : pas de 4k).
   */
  resolutions: readonly ModelQuality[];
  /**
   * Crédit à afficher. Obligatoire : un maillage tiers sans provenance ne doit pas entrer dans
   * le dépôt (le registre `src/registry/products/` tient la même règle pour les textures).
   */
  credit: LocalizedText;
  /**
   * Rayon MAXIMAL du maillage rapporté à son rayon équivalent-volume (celui du catalogue),
   * mesuré sur le fichier livré et tenu par `shapeModels.test.ts`. Sert à la caméra : elle
   * s'arrête à `rayon × extentRatio × facteur`, sinon approcher un corps irrégulier « à 1,15
   * rayon » met l'objectif DEDANS — Éros et Ida dépassent le double de leur rayon moyen, et
   * l'écran devient noir sans la moindre erreur.
   */
  extentRatio: number;
  /**
   * Albédo géométrique PUBLIÉ (bande V), avec sa référence dans `albedoSource`. Il fixe la
   * luminosité moyenne cuite dans le modèle par `scripts/bake-shape-colour.mjs`, à la convention
   * d'affichage mesurée sur la texture lunaire — `shapeModels.test.ts` le vérifie sur chaque
   * niveau livré.
   *
   * ABSENT pour un corps qui a une texture de surface : son modèle est alors DRAPÉ de cette
   * texture (`core/modelUv.ts`), et c'est elle qui porte sa couleur et sa luminosité. Le test
   * exige l'un ou l'autre, jamais les deux.
   */
  albedo?: number;
  albedoSource?: string;
  /**
   * Carte de mission d'où viennent les CONTRASTES et la couleur, ou `null` si aucune carte
   * globale n'existe : le corps reçoit alors une couleur uniforme à son albédo, sans rien inventer.
   * Absent pour un modèle drapé, comme `albedo`.
   */
  colourSource?: LocalizedText | null;
  /**
   * Raison ÉCRITE pour laquelle le rayon équivalent-volume du maillage s'écarte du rayon publié
   * au-delà de son incertitude. Réservé au cas où les deux sont des grandeurs publiées DIFFÉRENTES
   * (Mathilde : diamètre de la SBDB contre volume d'un modèle à moitié vu), jamais à
   * masquer un fichier faux ; `shapeModels.test.ts` borne l'écart même déclaré.
   */
  radiusMismatch?: string;
  /**
   * Le modèle porte un ATLAS de texture (`TEXCOORD_0`, partagé par tous ses niveaux) au lieu
   * d'être drapé par direction : pour un corps dont plusieurs surfaces partagent une direction
   * (le cou de 67P). Sa texture de surface est alors dans cet atlas, et la sphère de repli n'en
   * lit que la pastille d'albédo moyen (`core/modelUv.ts`, `ATLAS_CHART_TOP`).
   */
  atlas?: boolean;
  /** Édition du fichier, dans son nom (`catalog.modelPath`) : Arrokoth, dont le modèle a reçu son atlas le 2026-12-26. */
  edition?: string;
}

interface RingConfig {
  bodyName: string;
  innerRadius: number;
  outerRadius: number;
  /** Identifiant d'une structure publiée (`config/ringStructures`) : l'anneau est généré, aucun n'est une image. */
  profile: string;
  /** Assez opaque pour avoir une face sombre : la caméra arrive du côté que le Soleil éclaire. */
  dense?: boolean;
}

/**
 * Chaîne localisée (contenu catalogue). L'anglais sert de repli.
 *
 * LES QUATRE LANGUES SONT OBLIGATOIRES depuis la phase 20B du lot 20. Les rendre optionnelles
 * produirait une application « traduite » où une fiche sur deux parle anglais sans que rien ne le
 * dise : le compilateur NOMME donc chaque manque, et les schémas Zod du registre refusent une
 * fiche incomplète au chargement. 186 champs localisés sont remplis dans les quatre langues,
 * comptés par `node scripts/localized-fields.mjs --check`.
 */
export interface LocalizedText {
  en: string;
  fr: string;
  es: string;
  'pt-BR': string;
}

export interface CelestialBodyConfig {
  /** Catégorie — pilote le traitement (rendu, orbite, hiérarchie de scène). */
  kind: BodyKind;
  /**
   * Nom d'affichage localisé. Absent → nom capitalisé depuis la clé du catalogue (correct en
   * anglais pour tous les corps actuels). Renseigner par langue seulement là où le nom diffère
   * de la clé capitalisée (français : Terre, Soleil, Vénus…).
   */
  displayName?: Partial<Record<Locale, string>>;
  radius: number;
  rotationSpeed: number;
  orbitalColor: number;
  textureResolutions: TextureResolutions;
  /** Édition d'une couche, dans le nom de ses fichiers (`catalog.texturePath`) ; absente = nom historique. */
  textureEditions?: Partial<Record<keyof TextureResolutions, string>>;
  /**
   * Chemins de texture par couche. Normalement **dérivé** de la clé du corps +
   * `textureResolutions` (voir `catalog.deriveTextures`, peuplé au chargement) ; ne l'écrire
   * à la main que pour un override rare. Optionnel dans la définition brute du catalogue,
   * toujours peuplé après initialisation (`bodies.ts` appelle `deriveTextures`).
   */
  textures?: TextureConfig;
  /** Couleur de secours pour représenter un corps sans texture locale. */
  fallbackColor?: number;
  /**
   * Une image au relief IMAGINÉ existe pour ce corps en teinte unie. Jamais montrée d'office : le visiteur la demande depuis
   * la fiche, qui la dit imaginée (`ui/imaginedReliefBlock`). Son chemin : `catalog.imaginedReliefPath`.
   */
  imaginedRelief?: true;
  /** Modèle de forme 3D — remplace la sphère quand il charge. Voir `ModelConfig`. */
  model?: ModelConfig;
  /** Teinte du halo atmosphérique (Fresnel). Défaut : bleu ciel. */
  atmosphereColor?: number;
  /** Modèle publié de diffusion de l'air : un ciel calculé au lieu du halo (`core/atmosphereScattering.ts`). */
  skyScattering?: SkyScatteringModelId;
  /**
   * Classe d'atmosphère DÉCLARÉE : `gas-giant` = une géante dont le NSSDCA publie la fiche « au niveau
   * de 1 bar » (les six champs `temperature1BarK` à `windSpeedMs`) ; `terrestrial` = un corps à
   * surface dont la fiche publie l'atmosphère AU SOL (`surfacePressureBar`, `surfaceDensityKgM3`,
   * hauteur d'échelle, masse molaire). Absente, ces faits ne s'appliquent pas au corps
   * (`core/bodyFacts.ts::notApplicableFacts`) : la pression à 1 bar de Jupiter n'est pas la
   * pression de surface de Vénus, ce n'est pas la même grandeur.
   */
  atmosphereClass?: 'gas-giant' | 'terrestrial';
  ring?: RingConfig;
  satellites?: Record<string, CelestialBodyConfig>;
  /** Distance (UA) et rayon affiché de la lune tardive qui fixe l'écartement Éducatif (`core/educationalScale.ts`). Écrit à la construction. */
  tightestMoon?: readonly [distanceAU: number, radius: number];
  /** Données astronomiques réelles — utilisées par OrbitalMechanics en mode Explo. */
  realData?: RealData;
  /** Enum astronomy-engine pour les positions réelles. Absent = pas d'éphéméride (étoile fixe, skybox). */
  astroBody?: Body;
  /** Corps dont le pôle de rotation sert de repère aux satellites synchrones. */
  rotationBody?: Body;
  /**
   * Corps astronomy-engine utilisé pour la POSITION héliocentrique, si différent d'`astroBody`.
   * Cas Terre : `Body.EMB` (barycentre Terre-Lune) → supprime le ballant lunaire réel
   * (~4700 km, période ~27 j) qui, à vraie échelle et à vitesse max, se voit comme une
   * oscillation. `astroBody` reste `Body.Earth` pour l'axe de rotation / le jour-nuit.
   * Sert aussi de référence parent pour les satellites `parentRelative`. Défaut : `astroBody`.
   */
  positionBody?: Body;
  /**
   * Source d'éphéméride relative spécialisée, par exemple les lunes joviennes.
   * Le corps doit vivre dans un parent avec frame parentRelative.
   */
  relativeEphemeris?: RelativeEphemerisSource;
  /**
   * Keplerian orbital elements expressed in the parent body's reference frame. Used for
   * regular satellites without a dedicated astronomy-engine ephemeris.
   */
  relativeOrbitalElements?: OrbitalElements;
  /**
   * Horizons ne sert pas ce corps : ses éléments suivent l'éphéméride d'un ARTICLE, à cet écart moyen près entre ces deux jours
   * (`config/publishedOrbits.json`, mesuré par `scripts/generate-published-orbits.mjs`).
   */
  publishedOrbit?: {
    article: string;
    from: string;
    to: string;
    meanKm: number;
    /** L'article ne publie pas de positions : la place vient de l'heure de ses éclipses (Selam), et `meanKm` en est la marge. */
    eclipses?: true;
    /** Aucune position publiée : la place est mesurée par Galaxy sur ce nombre de photos de la sonde `article` (Dactyle). */
    photos?: number;
  };
  /**
   * Éléments orbitaux képlériens — source de position alternative à `astroBody`, pour les
   * corps absents d'astronomy-engine (astéroïdes, comètes, géocroiseurs, planètes naines).
   * Utilisés seulement si `astroBody` est absent. Propagés par `OrbitalElementsService`.
   */
  orbitalElements?: OrbitalElements;
  /** Le monde n'existe qu'entre ces dates : hors d'elles, ni place, ni dessin, ni nom (`core/lifespan.ts`). */
  lifespan?: Lifespan;
  /** Référentiel de position : héliocentrique (planètes) ou relatif au parent (lunes).
   *  Défaut heliocentric. */
  frame?: OrbitFrame;
  /** Distance de visite caméra par mode. Absent = fallback générique. */
  cameraDistance?: CameraDistance;
  /** Rang de préchargement des textures (croissant, 0 = en premier). Absent = non prioritaire. */
  loadPriority?: number;
}

export interface CelestialConfig {
  bodies: Record<string, CelestialBodyConfig>;
}

/** Données astronomiques réelles d'un corps. */
export interface RealData {
  /** Rayon physique en km — utilisé pour la vraie échelle en mode Explo. */
  radiusKm?: number;
  /** Distance en UA depuis le Soleil (ou la Terre pour la Lune) — référence documentaire. */
  distanceAU?: number;
  /** Période orbitale en jours — utilisée pour calculer les points d'orbite 3D. */
  orbitPeriodDays?: number;
  /** Inclinaison orbitale en radians (angle du plan orbital par rapport à l'écliptique). */
  orbitalInclination?: number;
  /** Longitude du nœud ascendant en radians (rotation du plan orbital autour du pôle écliptique). */
  ascendingNode?: number;
  /** Obliquité en radians — inclinaison de l'axe par rapport au **plan orbital** du corps.
   *  L'orientation précise de l'axe (obliquité + azimut dans le repère écliptique) est
   *  dérivée du modèle IAU via EphemerisService.getNorthPoleDirection ; ce champ sert
   *  au fallback initial et au test rétrograde :
   *  > 90° = rotation rétrograde (Vénus ≈ 177°, Uranus ≈ 98°). */
  axialTilt?: number;

  // ── Champs documentaires (fiche d'info, `ui/bodyInfo`) — non utilisés par la simulation. ──
  /** Masse en kg. */
  massKg?: number;
  /** Gravité de surface en m/s². */
  gravity?: number;
  /** Température moyenne de surface en °C (sommet des nuages pour les géantes gazeuses). */
  meanTempC?: number;
  /** Nombre de satellites naturels connus. */
  moonCount?: number;
  // ── Atmosphère d'une géante (lot 51) : les POINTS que publie la fiche du NSSDCA. ──────────
  // Un intervalle publié (« 19.1 - 20.3 km », Neptune) reste un intervalle `[min, max]` : son
  // milieu serait un nombre que la source n'écrit pas.
  /** Température au niveau de pression de 1 bar, en kelvins (« Temperature at 1 bar »). */
  temperature1BarK?: number;
  /** Température au niveau de pression de 0,1 bar, en kelvins. */
  temperature01BarK?: number;
  /** Masse volumique au niveau de 1 bar, en kg/m³. */
  density1BarKgM3?: number;
  // ── Atmosphère au sol d'un corps à surface (2026-10-28) : Vénus, la Terre, Mars. ──────────
  /** Pression à la surface, en bar (« Surface pressure » ; Mars à son rayon moyen). */
  surfacePressureBar?: number;
  /** Masse volumique de l'air à la surface, en kg/m³ (« Surface density »). */
  surfaceDensityKgM3?: number;
  /** Hauteur d'échelle, en km. */
  scaleHeightKm?: number | readonly [number, number];
  /** Masse molaire moyenne, en g/mol (« Mean molecular weight »). */
  meanMolecularWeight?: number | readonly [number, number];
  /**
   * Vents, en m/s, dans l'une des DEUX écritures de la source : une plage (« 0-250 m/s », Uranus)
   * ou deux maxima de part et d'autre d'une latitude (« Up to 150 m/s (<30 degrees latitude) »,
   * Jupiter).
   */
  windSpeedMs?: readonly [number, number] | WindBands;
  // ── Objets de la couche instrument (`config/navigable.ts`) ────────────────────────────────
  // Ces champs ne décrivent AUCUN corps du catalogue : une planète n'a pas de date de
  // lancement, et l'excentricité d'une orbite fermée n'est pas une grandeur que Galaxy publie.
  // Ils vivent ici parce qu'une sonde et un objet interstellaire portent le même
  // `CelestialBodyConfig` que le reste (voir `config/navigable.ts`), et `core/bodyFacts.ts`
  // déclare lesquels s'appliquent à quel `kind`.
  /** Date de lancement d'une sonde, `AAAA-MM-JJ`. */
  launchDate?: string;
  /** Première observation retenue par la solution d'orbite, `AAAA-MM-JJ`. */
  firstObservation?: string;
  /** Excentricité de l'orbite — publiée pour les seuls interstellaires, où elle dépasse 1. */
  eccentricity?: number;
  /** Distance de périhélie en UA. */
  perihelionAU?: number;
  /** Lanceur d'une sonde, nom propre recopié tel que la source l'écrit. */
  launchVehicle?: string;
  /** Site de lancement d'une sonde, nom propre recopié tel que la source l'écrit. */
  launchSite?: string;
  /** Magnitude absolue H d'un interstellaire (pas M1, la magnitude totale d'une comète). */
  absoluteMagnitude?: number;

  /** Courte description grand public, localisée (FR/EN). Affichée par `ui/bodyInfo`. */
  description?: LocalizedText;
  /** Lien « En savoir plus » par langue (article Wikipédia dédié). Affiché par `ui/bodyInfo`. */
  wiki?: LocalizedText;

  /**
   * PROVENANCE de chaque fait affiché : source primaire, méthode, date de validité. La valeur
   * reste dans son champ historique (`radiusKm`…), que la simulation lit ; la provenance vit à
   * côté, champ par champ, pour que la migration se fasse corps par corps sans rien casser.
   *
   * Un fait affiché SANS provenance n'est pas affiché comme un fait : `core/bodyFacts.ts` le
   * rend « pas encore sourcé », et `config/factProvenance.test.ts` refuse le catalogue qui en
   * contient un. Détail et exemples dans `config/factSources.ts`.
   */
  sources?: Partial<Record<FactField, FactProvenance>>;

  /**
   * Champs dont on n'AFFICHE pas de valeur, avec la raison, localisée.
   *
   * Un champ simplement absent est ambigu : l'utilisateur ne peut pas distinguer « la science
   * ne donne pas ce chiffre » de « le catalogue l'a oublié ». La fiche d'information affiche
   * donc ces champs avec une marque « n/a » et la raison en infobulle, plutôt que de faire
   * disparaître la ligne.
   *
   * Deux cas, distingués par `unsourced` :
   *   - absent : aucune valeur publiée unique n'existe (une plage, une limite supérieure) ;
   *   - `unsourced: true` : une valeur existe peut-être, mais Galaxy ne l'a pas encore rattachée
   *     à une source primaire. Le champ peut alors garder la valeur dont la SIMULATION a besoin
   *     (obliquité 0 d'une lune synchrone, rayon de rendu) : elle n'est simplement pas publiée.
   *
   * Ne PAS confondre avec une donnée non applicable : le Soleil n'a pas de période orbitale
   * parce qu'il est l'origine du repère, ce n'est pas une inconnue. Ce cas-là se déduit du
   * `kind` et ne se déclare pas ici.
   *
   * Renseigner une moyenne inventee pour combler une case serait pire que la case vide :
   * rien ne distinguerait alors une valeur mesuree d'une valeur fabriquee.
   */
  unknown?: Partial<Record<UnknownableField, UnknownReason>>;
}

/**
 * Un texte que la fiche écrit ELLE-MÊME dans les quatre langues, ou une CLÉ de dictionnaire.
 *
 * Les deux formes ont chacune leur raison d'être, et le lot 35 est ce qui les a séparées. Un
 * texte propre à une fiche reste dans la fiche — c'est du JSON, et le greffon
 * `deriveRegistryText` en sort les langues inactives au build. Un texte RÉCURRENT, écrit une
 * fois dans un module `.ts` et partagé par des dizaines de fiches, n'a lui aucun greffon : les
 * quatre langues partent dans la clôture statique et tout le monde les paie. Il prend donc la
 * seconde forme. Résolu par `i18n/localizedOrKey`.
 */
export interface MessageRef {
  /** Une clé de `MessageKey` — typée `string` ici, parce que `@/types` ne dépend pas de l'i18n. */
  readonly message: string;
}
export type LocalizedOrKey = LocalizedText | MessageRef;

/** Raison d'une valeur non affichée — voir `RealData.unknown`. */
export type UnknownReason = LocalizedOrKey & {
  /** Vrai : la valeur n'est pas encore rattachée à une source primaire (≠ non publiée). */
  readonly unsourced?: boolean;
};

/**
 * Faits documentaires qu'affichent la fiche d'un corps et sa page publique. `rotationPeriod`
 * n'a pas de champ dans `RealData` : il se lit dans `rotationSpeed`, que la simulation utilise.
 *
 * Les sept derniers ne concernent QUE la couche instrument (sondes, interstellaires) ;
 * `core/bodyFacts.notApplicableFacts` dit lesquels s'appliquent à quel `kind`, de sorte
 * qu'aucune fiche ne montre une ligne vide pour un fait qui n'a pas de sens chez elle.
 */
export type FactField =
  | 'radiusKm'
  | 'massKg'
  | 'gravity'
  | 'meanTempC'
  | 'moonCount'
  | 'axialTilt'
  | 'distanceAU'
  | 'orbitPeriodDays'
  | 'rotationPeriod'
  | 'launchDate'
  | 'firstObservation'
  | 'eccentricity'
  | 'perihelionAU'
  | 'launchVehicle'
  | 'launchSite'
  | 'absoluteMagnitude'
  | 'temperature1BarK'
  | 'temperature01BarK'
  | 'density1BarKgM3'
  | 'scaleHeightKm'
  | 'meanMolecularWeight'
  | 'windSpeedMs'
  | 'surfacePressureBar'
  | 'surfaceDensityKgM3';

/** Deux maxima de vent de part et d'autre d'une latitude, tels que la source les publie. */
export interface WindBands {
  readonly belowLatDeg: number;
  readonly belowMaxMs: number;
  readonly aboveMaxMs: number;
}

/** Champs documentaires qui peuvent n'avoir aucune valeur affichée (cf. `RealData.unknown`). */
export type UnknownableField = FactField;

/**
 * Comment la valeur a été obtenue :
 *   - `measured` : la valeur est celle que la source publie, à l'arrondi près ;
 *   - `derived` : calculée à partir de valeurs publiées par la source (masse = GM/G, gravité
 *     = GM/R², rayon = diamètre/2, obliquité depuis le pôle publié…) ;
 *   - `illustrative` : valeur de présentation, jamais une mesure. Affichée comme telle.
 */
export type FactMethod = 'measured' | 'derived' | 'illustrative';

/** Provenance d'un fait affiché. */
export interface FactProvenance {
  /** Identifiant dans le registre `FACT_SOURCES` (`config/factSourceRegistry.ts`). */
  source: string;
  method: FactMethod;
  /**
   * Date à laquelle la valeur est valable, `AAAA-MM` ou `AAAA-MM-JJ`. OBLIGATOIRE pour un fait
   * qui évolue (nombre de lunes connues) : « 115 lunes » n'est vrai qu'à une date.
   */
  asOf?: string;
  /** Incertitude à 1 σ publiée par la source, dans l'unité du champ (radians pour `axialTilt`). */
  uncertainty?: number;
  /** Ce que la source mesure exactement, quand le libellé affiché est plus large. */
  detail?: LocalizedOrKey;
  /** Référence originale citée par une base de données (SBDB : « Park et al. 2025 »…). */
  citation?: string;
}

/**
 * Contrat partagé entre AnimationSystem et tous les objets mis à jour chaque frame.
 *
 * - `group` est optionnel : AnimationSystem l'utilise pour le frustum culling
 *   centralisé ; les objets sans rendu 3D peuvent implémenter IUpdatable sans group.
 * - `visible` est passé par AnimationSystem plutôt que calculé dans chaque objet
 *   pour éviter de recalculer le frustum N fois par frame (une seule passe centralisée).
 * - `updateLODTextures` est optionnel : tous les objets n'ont pas de textures LOD
 *   (ex. la skybox des étoiles utilise toujours la même résolution).
 */
export interface IUpdatable {
  group?: THREE.Group;
  update(
    delta: number,
    sunWorldPosition: THREE.Vector3 | null,
    visible: boolean,
    cameraPosition?: THREE.Vector3,
    moonWorldPosition?: THREE.Vector3 | null,
    /** Contexte de rendu, pour précompiler sans bloquer (`aerialPrecompile.ts`). Absent : pas de précompilation. */
    compileContext?: AerialCompileContext
  ): void;
  /**
   * Le nombre de pixels que couvrirait un objet large comme sa distance à la caméra : ce qui ne remplit pas un quart de pixel n'est
   * pas dessiné (`core/apparentSize.ts`). `Infinity` : tout dessiner.
   */
  drawAtScale?(pixelsPerUnitAngle: number, distance: number): void;
  updateLODTextures?(
    camera: THREE.Camera,
    maxDistance: number,
    threshold: number
  ): Promise<void>;
}
