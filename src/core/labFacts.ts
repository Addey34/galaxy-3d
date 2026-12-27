/**
 * LE LABORATOIRE (GAL-SCIENCE-LAB-001) LIT LES FAITS DU CATALOGUE, IL N'EN TIENT PAS UN SECOND.
 *
 * Toute grandeur que manipule une expérience vient de `bodyFact` (la règle unique : valeur
 * sourcée, déclarée inconnue, hors sujet, pas encore sourcée). Ce module ne fait que la mettre
 * sous une forme que les expériences partagent :
 *
 *   - une grandeur a une NATURE, et il n'y en a que trois : `measured` (la source la mesure),
 *     `derived` (le registre la déduit d'une autre, `method: 'derived'`, par exemple g = GM/R²)
 *     et `calculated` (le laboratoire la calcule LUI-MÊME, d'après un modèle qu'il énonce). Une
 *     grandeur `calculated` ne se présente jamais comme mesurée, et une valeur `illustrative`
 *     du catalogue n'entre dans aucune comparaison ;
 *   - une grandeur INDISPONIBLE dit pourquoi, et ne se remplace JAMAIS par une valeur déduite
 *     d'ailleurs : un poids dont la gravité est déclarée inconnue reste indisponible, même quand
 *     masse et rayon permettraient d'écrire GM/R² (la fiche a refusé ce chiffre, le laboratoire
 *     ne le republie pas par la bande).
 *
 * Module PUR : ni DOM, ni i18n, ni Three.js.
 */
import { bodyFact, type FactEntry } from '@/core/bodyFacts';
import type {
  CelestialBodyConfig,
  FactField,
  FactMethod,
  LocalizedOrKey,
  UnknownReason,
} from '@/types';

/**
 * Cinq natures, jamais confondues (GAL-SCIENCE-LAB-002 en ajoute deux) : `reference` est une constante PUBLIÉE par
 * une source citée mais absente du catalogue (une inclinaison d'orbite, une constante physique) ; `scenario` est le
 * résultat d'un calcul sur des paramètres HYPOTHÉTIQUES choisis par la personne, jamais un objet publié.
 */
export type LabNature =
  | 'measured'
  | 'derived'
  | 'calculated'
  | 'reference'
  | 'scenario'
  | 'archiveCalculated';

/**
 * La nature d'une valeur lue dans l'instantané de l'archive des exoplanètes (GAL-SURFACE-SCIENCE-001, annexe) : l'archive
 * marque PAR VALEUR celles qu'elle a calculées elle-même à partir d'autres paramètres publiés. Une telle valeur n'est
 * ni une mesure ni un calcul du laboratoire : elle a sa nature, et l'écran ne l'appelle pas « mesurée ».
 */
export function archiveNature(computedByArchive: boolean): LabNature {
  return computedByArchive ? 'archiveCalculated' : 'measured';
}

export interface LabQuantity {
  readonly value: number;
  readonly nature: LabNature;
  /** Identifiant de la source du catalogue (`FACT_SOURCES`), absent pour une grandeur calculée ici. */
  readonly source?: string;
  /** Ce que la source mesure exactement (`detail.…`), quand le libellé nu serait plus large. */
  readonly detail?: LocalizedOrKey;
  /** Incertitude à 1 σ publiée, dans l'unité de la grandeur. */
  readonly uncertainty?: number;
}

export type UnavailableReason =
  /** Le catalogue n'a pas ce fait pour ce corps (ou il n'a pas de sens ici). */
  | 'absent'
  /** Déclaré inconnu : la raison de la fiche est reprise telle quelle. */
  | 'declaredUnknown'
  /** Une valeur existe, sans source primaire : non publiée. */
  | 'unsourced'
  /** Le fait est une valeur d'illustration, jamais une mesure. */
  | 'illustrative'
  /** Une grandeur calculée dont une entrée manque (`missing`). */
  | 'missingInput';

export interface Unavailable {
  readonly reason: UnavailableReason;
  readonly unknown?: UnknownReason;
  readonly missing?: readonly FactField[];
}

export type LabResult =
  | { readonly ok: true; readonly quantity: LabQuantity }
  | { readonly ok: false; readonly why: Unavailable };

function natureOf(method: FactMethod): LabNature | null {
  return method === 'illustrative' ? null : method;
}

function fromEntry(entry: FactEntry): LabResult {
  if (entry.status === 'absent')
    return { ok: false, why: { reason: 'absent' } };
  if (entry.status === 'unknown')
    return {
      ok: false,
      why: {
        reason: entry.reason.unsourced ? 'unsourced' : 'declaredUnknown',
        unknown: entry.reason,
      },
    };
  const nature = natureOf(entry.provenance.method);
  if (nature === null) return { ok: false, why: { reason: 'illustrative' } };
  // Un fait du laboratoire est un nombre : un intervalle, une date, un nom ou des bandes de
  // latitude n'entrent dans aucune formule.
  if (entry.value.kind !== 'number')
    return { ok: false, why: { reason: 'absent' } };
  return {
    ok: true,
    quantity: {
      value: entry.value.value,
      nature,
      source: entry.provenance.source,
      ...(entry.provenance.detail !== undefined
        ? { detail: entry.provenance.detail }
        : {}),
      ...(entry.provenance.uncertainty !== undefined
        ? { uncertainty: entry.provenance.uncertainty }
        : {}),
    },
  };
}

/** Le fait d'un corps, avec sa nature, ou l'indisponibilité qui le remplace. */
export function labFact(cfg: CelestialBodyConfig, field: FactField): LabResult {
  return fromEntry(bodyFact(cfg, field));
}

/**
 * Une grandeur calculée par le laboratoire, ou son indisponibilité si une entrée manque. `inputs`
 * nomme le fait qui nourrit chaque entrée, pour que l'indisponibilité dise lequel manque.
 */
export function calculated(
  inputs: ReadonlyArray<readonly [FactField, LabResult]>,
  formula: (values: readonly number[]) => number
): LabResult {
  const values: number[] = [];
  const missing: FactField[] = [];
  for (const [field, result] of inputs) {
    if (result.ok) values.push(result.quantity.value);
    else missing.push(field);
  }
  if (missing.length > 0)
    return { ok: false, why: { reason: 'missingInput', missing } };
  const value = formula(values);
  if (!Number.isFinite(value))
    return { ok: false, why: { reason: 'missingInput', missing: [] } };
  return { ok: true, quantity: { value, nature: 'calculated' } };
}

/**
 * La CONVENTION du rayon publié. La fiche nomme déjà ce que sa source mesure (`detail`) ; le
 * laboratoire en tire un jeu fermé de cinq libellés, et ne dit « moyen » nulle part où la source
 * ne le dit pas : un rayon sans précision est dit « rayon publié ».
 *
 *   - `equatorial1Bar` : rayon équatorial au niveau de 1 bar d'une géante (pas de sol) ;
 *   - `equatorial`     : moitié du diamètre équatorial publié ;
 *   - `volumetric`     : moitié du diamètre de même volume (un rayon moyen au sens du volume) ;
 *   - `halfDiameter`   : moitié d'un diamètre publié sans autre qualification ;
 *   - `published`      : la source écrit « rayon » sans le qualifier.
 */
export type RadiusConvention =
  'equatorial1Bar' | 'equatorial' | 'volumetric' | 'halfDiameter' | 'published';

export function radiusConventionOf(
  detail: LocalizedOrKey | undefined
): RadiusConvention {
  const key = detail && 'message' in detail ? detail.message : null;
  switch (key) {
    case 'detail.equatorialRadius1Bar':
      return 'equatorial1Bar';
    case 'detail.equatorialRadiusFromDiameter':
      return 'equatorial';
    case 'detail.volumetricRadiusFromDiameter':
    case 'detail.radiusFromVolumeDiameter':
    case 'detail.radiusFromTwoLobes':
    case 'detail.radiusFromShapeModel':
    case 'detail.volumetricRadius':
      return 'volumetric';
    case 'detail.radiusFromDiameter':
      return 'halfDiameter';
    default:
      return 'published';
  }
}

/** Les géantes n'ont pas de sol : leur « surface » est le niveau de 1 bar. */
export function isOneBarReference(detail: LocalizedOrKey | undefined): boolean {
  const messageId = detail && 'message' in detail ? detail.message : null;
  return messageId === 'detail.equatorialRadius1Bar';
}

/** Une grandeur disponible, ou `null`. */
export function valueOf(result: LabResult): number | null {
  return result.ok ? result.quantity.value : null;
}
