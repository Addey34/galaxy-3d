/**
 * LES MODÈLES 3D D'ENGINS DISPONIBLES POUR L'INSPECTION (GAL-OBJECT-IMMERSION-001).
 *
 * Deux fichiers du registre, jointure par `id` : `registry/craft/models.json` (à qui sert le modèle,
 * son nom, ses pièces nommées) et `registry/craft/files.json` (écrit par `scripts/import-craft-models.mjs` :
 * adresse exacte de la source à un commit épinglé, empreinte, taille, triangles). Un modèle sans
 * fichier, ou un fichier sans modèle, est une erreur au chargement : la provenance n'a pas de trou.
 *
 * Importé seulement par le morceau des blocs de fiche et par l'inspecteur, jamais par le démarrage.
 */
import filesFile from '@/registry/craft/files.json';
import modelsFile from '@/registry/craft/models.json';
import type { CardMessageKey } from '@/i18n/dict-card-en';
import type { LocalizedText } from '@/types';
import { heavyAssetUrl } from './assetOrigin';

export interface CraftPart {
  /** Noeuds du fichier NASA qui forment la pièce (leurs descendants comptent avec eux). */
  nodes: readonly string[];
  label: LocalizedText;
}

/**
 * UNE DIMENSION DOCUMENTÉE de l'engin, lue chez une source nommée (GAL-OBJECT-COVERAGE-001). Jamais tirée du
 * fichier glTF : le volume englobant d'un modèle n'est pas une source de dimension physique, et le modèle est
 * montré à une échelle de présentation agrandie qui n'est pas celle-ci.
 */
export interface CraftDimension {
  /** Identifiant stable de la grandeur (`length`, `diameter`…). */
  id: string;
  /** Valeur en mètres, telle que la source la publie (conversion d'unité comprise, dite dans le nom de la source). */
  valueM: number;
  label: LocalizedText;
  source: { name: string; url: string; asOf: string };
}

/**
 * UNE CORRECTION DE PRÉSENTATION, déclarée et vérifiable (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : des noeuds du fichier
 * de la NASA qui ne font pas partie de l'engin (une grappe détachée, mesurée par `registry/craft/craft.test.ts` sur les
 * boîtes déclarées par le fichier) ne sont PAS posés dans la scène. Le fichier servi reste celui de la NASA, octet pour
 * octet ; le retrait se fait au chargement (`components/craft/craftLoader`), pour l'inspection comme pour la présence.
 */
export interface CraftPresentation {
  /** Noms de noeuds du fichier (un noeud écarté emporte ses descendants). */
  omitNodes: readonly string[];
  /** Triangles de ces noeuds dans le fichier : le compte du fichier moins celui-ci est le compte de la scène. */
  omittedTriangles: number;
}

/**
 * LA VARIANTE LÉGÈRE d'un modèle (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : dérivée de l'original par `scripts/craft-lean.mjs`
 * (images dédoublonnées, PNG de repli retirés, PNG retranscodés en WebP SANS PERTE, pixels identiques vérifiés), servie
 * seulement aux navigateurs qui décodent le WebP (`core/webpSupport`). L'original reste le fichier de référence et le repli.
 */
export interface CraftLean {
  /** Où le navigateur lit la variante (origine des gros fichiers). */
  url: string;
  file: string;
  sha256: string;
  bytes: number;
  triangles: number;
  /** Extension glTF que la variante exige. */
  requires: string;
  /** Empreinte et taille de l'original dont elle dérive. */
  derivedFrom: { sha256: string; bytes: number };
  transformation: string;
}

/**
 * LA FACE QUE L'ENGIN TOURNE VERS LE SOLEIL, quand son bouclier l'y oblige toujours (Webb, MESSENGER, Parker) : un axe du
 * fichier de la NASA et la source qui publie cette règle. Posé dans la scène sans elle, le parasol de Webb se présentait
 * par la tranche : on n'en voyait que la face noire sur le ciel noir. Le roulis autour de cet axe reste illustratif.
 */
export interface CraftSunFacing {
  /** Vecteur unitaire du repère du modèle, du modèle vers le Soleil. */
  axis: readonly [number, number, number];
  source: { name: string; url: string; asOf: string };
}

export interface CraftModel {
  id: string;
  /** Les engins servis : ids du registre des sondes, ou `iss`. */
  targets: readonly string[];
  name: LocalizedText;
  parts: readonly CraftPart[];
  /** Dimensions documentées (source nommée et lue à une date), absentes tant qu'aucune n'a été lue à la source. */
  dimensions?: readonly CraftDimension[];
  /** Noeuds du fichier qui ne sont pas posés (absent quand tout le fichier est l'engin). */
  presentation?: CraftPresentation;
  /** La face toujours tournée vers le Soleil (absente quand l'engin n'a pas cette règle). */
  sunFacing?: CraftSunFacing;
  /** Où le navigateur lit le fichier de RÉFÉRENCE, lisible partout (origine des gros fichiers). */
  url: string;
  /**
   * Vrai quand l'original porte des textures `EXT_texture_webp` (avec leur repli PNG) : le chargeur sonde alors le décodage du
   * WebP pour choisir l'image, QUE la variante légère soit publiée ou non (la compatibilité de l'original ne dépend pas de
   * l'activation d'une optimisation).
   */
  webp: boolean;
  /** La variante légère, absente tant qu'aucune n'a été démontrée sans perte pour ce modèle. */
  lean?: CraftLean;
  sourceUrl: string;
  repository: string;
  /** Le commit épinglé (dépôt GitHub de la NASA), ou `''` pour un fichier de `science.nasa.gov` scellé par son empreinte. */
  commit: string;
  /** La page de la NASA qui publie le fichier (`science.nasa.gov`), absente pour le dépôt GitHub. */
  sourcePage?: string;
  /** Le crédit de la page source, tel que la NASA le donne. */
  credit?: string;
  /** Date de lecture du fichier (`science.nasa.gov`), ISO 8601. */
  retrieved?: string;
  /** Le fichier servi : `<file>.glb` dans `CRAFT_MODEL_DIR` (l'id du modèle, sauf fichier dérivé). */
  file: string;
  /** Empreinte et taille du fichier SERVI (ce que le navigateur télécharge et que les gardes confrontent). */
  sha256: string;
  bytes: number;
  triangles: number;
  /**
   * Présent quand le fichier servi est DÉRIVÉ de celui de la NASA (références externes introuvables retirées,
   * `scripts/craft-standalone.mjs`) : l'empreinte de l'original, conservé tel quel, et ce qui a été retiré.
   */
  derivedFrom?: {
    sha256: string;
    bytes: number;
    removedImages: readonly string[];
  };
}

interface FileEntry {
  sourceUrl: string;
  repository?: string;
  sourcePage?: string;
  credit?: string;
  retrieved?: string;
  bytes: number;
  sha256: string;
  triangles: number;
  /** Extensions glTF que le fichier déclare (`import-craft-models.mjs`). */
  extensions?: readonly string[];
  /** Variante légère (cf. `CraftLean`), absente pour un modèle sans texture ou sans gain démontré. */
  lean?: {
    file: string;
    bytes: number;
    sha256: string;
    triangles: number;
    requires: string;
    /** Vrai seulement quand le Worker sert le fichier ET qu'il est dans `public/` : le chargeur ne la demande pas avant. */
    published: boolean;
    derivedFrom: { sha256: string; bytes: number };
    transformation: string;
  };
  /** Fichier autonome dérivé de l'original (cf. `CraftModel.derivedFrom`), absent quand l'original l'est déjà. */
  standalone?: {
    file: string;
    bytes: number;
    sha256: string;
    triangles: number;
    removedImages: readonly string[];
  };
}

export const CRAFT_MODEL_DIR = '/assets/models/craft';

/**
 * Le dossier du décodeur Draco JavaScript de three, NOMMÉ PAR L'EMPREINTE de son contenu (dix premiers
 * hexadécimaux du SHA-256) : `/assets/**` est servi « immutable » un an, un nom stable resterait donc
 * périmé chez les visiteurs si three le changeait. Un test confronte le nom au contenu.
 */
export const DRACO_DECODER_DIR = '/assets/draco/8625489da7/';

export function buildCraftModels(
  models: typeof modelsFile.models,
  files: {
    repository: string;
    commit: string;
    files: Record<string, FileEntry>;
  }
): CraftModel[] {
  const ids = new Set<string>();
  const out = models.map((model) => {
    const file = files.files[model.id];
    if (!file)
      throw new Error(`registre craft : pas de fichier pour ${model.id}`);
    if (ids.has(model.id))
      throw new Error(`registre craft : doublon ${model.id}`);
    ids.add(model.id);
    return {
      id: model.id,
      targets: model.targets,
      name: model.name as LocalizedText,
      parts: model.parts as CraftPart[],
      ...('dimensions' in model && model.dimensions
        ? { dimensions: model.dimensions as CraftDimension[] }
        : {}),
      ...('presentation' in model && model.presentation
        ? { presentation: model.presentation as CraftPresentation }
        : {}),
      ...('sunFacing' in model && model.sunFacing
        ? { sunFacing: model.sunFacing as unknown as CraftSunFacing }
        : {}),
      url: heavyAssetUrl(
        `${CRAFT_MODEL_DIR}/${file.standalone?.file ?? model.id}.glb`
      ),
      webp: (file.extensions ?? []).includes('EXT_texture_webp'),
      // La variante n'existe pour le navigateur que SCELLÉE `published` : tant que le Worker ne la sert pas, le registre la
      // déclare (fichier, empreinte) sans que le chargeur la demande (un 404 par chargement). `craft-lean.mjs --publish` la lève.
      ...(file.lean?.published
        ? {
            lean: {
              url: heavyAssetUrl(`${CRAFT_MODEL_DIR}/${file.lean.file}.glb`),
              file: file.lean.file,
              sha256: file.lean.sha256,
              bytes: file.lean.bytes,
              triangles: file.lean.triangles,
              requires: file.lean.requires,
              derivedFrom: file.lean.derivedFrom,
              transformation: file.lean.transformation,
            },
          }
        : {}),
      sourceUrl: file.sourceUrl,
      repository: file.repository ?? files.repository,
      // Un fichier qui a sa propre source (page de science.nasa.gov) n'a pas de commit : son empreinte le scelle.
      commit: file.repository ? '' : files.commit,
      ...(file.sourcePage ? { sourcePage: file.sourcePage } : {}),
      ...(file.credit ? { credit: file.credit } : {}),
      ...(file.retrieved ? { retrieved: file.retrieved } : {}),
      file: file.standalone?.file ?? model.id,
      sha256: file.standalone?.sha256 ?? file.sha256,
      bytes: file.standalone?.bytes ?? file.bytes,
      triangles: file.standalone?.triangles ?? file.triangles,
      ...(file.standalone
        ? {
            derivedFrom: {
              sha256: file.sha256,
              bytes: file.bytes,
              removedImages: file.standalone.removedImages,
            },
          }
        : {}),
    };
  });
  for (const id of Object.keys(files.files))
    if (!ids.has(id))
      throw new Error(`registre craft : fichier sans modèle ${id}`);
  return out;
}

export const CRAFT_MODELS: readonly CraftModel[] = buildCraftModels(
  modelsFile.models,
  filesFile as Parameters<typeof buildCraftModels>[1]
);

/** Le modèle de cet engin (id de sonde ou `iss`), ou `null` : l'appelant dit alors qu'il n'y en a pas. */
export function craftModelFor(target: string): CraftModel | null {
  return CRAFT_MODELS.find((m) => m.targets.includes(target)) ?? null;
}

/** Le modèle servi à cette adresse (celle que `loadCraftModel` reçoit), ou `null` pour un fichier hors registre. */
export function craftModelByUrl(url: string): CraftModel | null {
  return CRAFT_MODELS.find((m) => m.url === url) ?? null;
}

export function craftModelById(id: string): CraftModel | null {
  return CRAFT_MODELS.find((m) => m.id === id) ?? null;
}

/**
 * LES SATELLITES DE LA COUCHE (CelesTrak) DONT L'ENGIN A UN MODÈLE : le numéro NORAD qui relie un objet de
 * la couche à la cible du registre, et les deux phrases (bouton, note de fiche) qui le nomment. L'ISS
 * l'était seule, en dur, dans trois modules ; Hubble, Terra et Aqua le sont depuis GAL-OBJECT-COVERAGE-001. Ajouter un
 * satellite à modèle = une ligne ici, sa cible dans `registry/craft/models.json` et ses deux phrases.
 * `registry/craft/craft.test.ts` confronte chaque ligne au registre (cible, modèle, numéros uniques).
 */
export interface CraftSatellite {
  /** Numéro NORAD de l'objet dans le fichier d'éléments de la couche. */
  readonly noradId: number;
  /** La cible du registre des modèles (`models.json`, `targets`) : jamais une sonde du registre. */
  readonly target: string;
  readonly buttonKey: CardMessageKey;
  readonly noteKey: CardMessageKey;
}

export const CRAFT_SATELLITES: readonly CraftSatellite[] = [
  {
    noradId: 25544,
    target: 'iss',
    buttonKey: 'craft.issButton',
    noteKey: 'sat.model.iss',
  },
  {
    noradId: 20580,
    target: 'hubble',
    buttonKey: 'craft.hubbleButton',
    noteKey: 'sat.model.hubble',
  },
  {
    noradId: 25994,
    target: 'terra',
    buttonKey: 'craft.terraButton',
    noteKey: 'sat.model.terra',
  },
  {
    noradId: 27424,
    target: 'aqua',
    buttonKey: 'craft.aquaButton',
    noteKey: 'sat.model.aqua',
  },
];

export function craftSatelliteByNorad(noradId: number): CraftSatellite | null {
  return CRAFT_SATELLITES.find((s) => s.noradId === noradId) ?? null;
}

/** Vrai pour une cible qui est un satellite de la couche (et non une sonde du registre des engins). */
export function isCraftSatelliteTarget(target: string): boolean {
  return CRAFT_SATELLITES.some((s) => s.target === target);
}
