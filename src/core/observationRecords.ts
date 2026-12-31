/**
 * CE QU'UNE OBSERVATION LIVRÉE DIT D'ELLE-MÊME (GAL-INSTRUMENTAL-EXPLORATION-001). Module PUR : le greffon du
 * build (Node) et les tests l'appellent sur les fiches produits et les profils atmosphériques réels ; le
 * navigateur ne reçoit que le résultat (`virtual:observation-records`), jamais les fiches.
 *
 * Les dates ne sont JAMAIS recopiées dans un second catalogue : intervalle d'acquisition de la fiche pour une
 * mosaïque ou un relief, jours ISO écrits dans la résolution de source d'une texture, instants des segments d'un
 * profil. Une fiche sans date rend `null` : une observation « non datée », qui se dit.
 */

import type { AcquiredBasis } from './imageryProvenance';

export type ObservationType = 'tileset' | 'heightfield' | 'texture' | 'profile';

export interface ObservationRecord {
  /** L'identifiant de la fiche produit, ou `profile-{corps}`. */
  readonly id: string;
  readonly type: ObservationType;
  readonly body: string;
  /** Le texte que la fiche (ou le profil) écrit pour l'instrument ; `null` si elle n'a pas ce champ. */
  readonly instrument: string | null;
  readonly from: string | null;
  readonly to: string | null;
  /** Mosaïque que le visiteur active lui-même (`optIn`). */
  readonly optIn?: true;
  /** Une image rapprochée, qui ne montre qu'un lieu du monde. */
  readonly regional?: true;
  /** Nature de l'intervalle, si la fiche la déclare ; absente : la période d'acquisition de la source. */
  readonly basis?: AcquiredBasis;
  /** La fiche cite PLUSIEURS missions : son intervalle les couvre toutes, il n'est celui d'aucune. */
  readonly mixed?: true;
  /** DOI du jeu de données, pour un profil. */
  readonly doi?: string;
}

/** Les champs d'une fiche produit que cette dérivation lit. */
export interface ProductSource {
  id: string;
  type: string;
  body: string;
  instrument?: string;
  mission?: string;
  optIn?: boolean;
  regional?: boolean;
  acquired?: { interval: (string | null)[][]; basis?: AcquiredBasis };
  providers?: { name: string }[];
  review?: { sourceResolution?: string };
}

export interface ProfileSource {
  body: string;
  instrument: string;
  bundle: { doi?: string };
  segments: { start?: string | null; stop?: string | null }[];
}

/** Les jours ISO écrits dans un texte, dans l'ordre chronologique. */
export function isoDaysIn(text: string): string[] {
  return [...text.matchAll(/\b(19|20)\d{2}-\d{2}-\d{2}\b/g)]
    .map((m) => m[0])
    .sort();
}

/** Le texte d'une fiche où une preuve d'instrument peut se lire. */
export function evidenceText(product: ProductSource): string {
  return [
    product.instrument ?? '',
    ...(product.providers ?? []).map((p) => p.name),
    product.review?.sourceResolution ?? '',
  ].join(' | ');
}

export function productRecord(product: ProductSource): ObservationRecord {
  if (
    product.type !== 'tileset' &&
    product.type !== 'heightfield' &&
    product.type !== 'texture'
  )
    throw new Error(`fiche produit inattendue : ${product.id}`);
  const interval = product.acquired?.interval[0];
  // Une texture n'a pas d'intervalle : ses jours sont ceux qu'écrit sa résolution de source.
  const days = interval
    ? []
    : isoDaysIn(product.review?.sourceResolution ?? '');
  return {
    id: product.id,
    type: product.type,
    body: product.body,
    instrument: product.instrument ?? null,
    from: interval?.[0] ?? (days[0] ? `${days[0]}T00:00:00Z` : null),
    to: interval
      ? (interval[1] ?? null)
      : days.length
        ? `${days[days.length - 1]}T00:00:00Z`
        : null,
    ...(product.acquired?.basis ? { basis: product.acquired.basis } : {}),
    ...(product.optIn ? { optIn: true as const } : {}),
    ...(product.regional ? { regional: true as const } : {}),
    ...(product.mission?.includes(',') ? { mixed: true as const } : {}),
  };
}

export function profileRecord(profile: ProfileSource): ObservationRecord {
  const instants = profile.segments
    .flatMap((s) => [s.start, s.stop])
    .filter((x): x is string => typeof x === 'string')
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  return {
    id: `profile-${profile.body}`,
    type: 'profile',
    body: profile.body,
    instrument: profile.instrument,
    from: instants[0] ?? null,
    to: instants[instants.length - 1] ?? null,
    ...(profile.bundle.doi ? { doi: profile.bundle.doi } : {}),
  };
}

/**
 * Les observations nommées par les relations : une fiche pour chaque produit relié, un profil pour chaque corps
 * relié à une sonde atmosphérique. Lève sur une relation sans fiche : le build échoue plutôt que d'afficher une
 * relation vide.
 */
export function buildObservationRecords(
  products: readonly ProductSource[],
  profiles: readonly ProfileSource[],
  linkedProducts: readonly string[],
  linkedProfiles: readonly string[]
): ObservationRecord[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const byBody = new Map(profiles.map((p) => [p.body, p]));
  const out: ObservationRecord[] = [];
  for (const id of [...new Set(linkedProducts)]) {
    const product = byId.get(id);
    if (!product) throw new Error(`relation vers une fiche absente : ${id}`);
    out.push(productRecord(product));
  }
  for (const body of linkedProfiles) {
    const profile = byBody.get(body);
    if (!profile) throw new Error(`relation vers un profil absent : ${body}`);
    out.push(profileRecord(profile));
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
