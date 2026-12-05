/**
 * LA POLITIQUE DE REMPLACEMENT D'UNE TEXTURE DE BASE (GAL-SURFACE-CONTINUITY-002).
 *
 * Une texture de corps se charge par paliers (1k, 2k, 4k, 8k) choisis sur la taille du disque à
 * l'écran. Trois règles décident de ce qui remplace quoi, pures et testées, parce que ce sont elles,
 * et non le réseau, qui ont fait reculer la netteté d'un corps dont la caméra n'avait pas bougé :
 *
 *  - un chargement ne REMPLACE un palier posé par un palier plus grossier que si la caméra le veut
 *    encore à son arrivée (un résultat en retard ne décide pas) ; le chargement INITIAL, lancé à la
 *    création au palier le plus léger, ne remplace jamais un palier plus fin que lui ;
 *  - la descente d'un palier a une HYSTÉRÉSIS : tant que la distance reste à moins de
 *    `TIER_DOWNGRADE_MARGIN` fois le seuil, le palier fin est gardé. Un recul d'un pixel au-dessus
 *    d'un seuil libérait la texture fine (dispose), qu'il fallait retélécharger au retour ;
 *  - la montée n'a PAS de marge : approcher réclame la finesse tout de suite.
 *
 * Aucune dépendance : les largeurs sont celles que l'appelant lit dans sa table de paliers.
 */

/** Rapport de distance au-delà du seuil d'un palier avant de le quitter vers un palier plus grossier. */
export const TIER_DOWNGRADE_MARGIN = 1.25;

/**
 * Chargements de palier simultanés d'UN corps : le périmé qui attend encore ses octets et le courant. Deux, pas
 * plus : une intention plus récente ne doit pas attendre une requête lente (GAL-ENGINE-ADAPTIVE-002), mais la
 * concurrence et la mémoire restent bornées (un troisième changement d'intention attend la fin d'un des deux).
 */
export const MAX_LOD_RUNS_IN_FLIGHT = 2;

/** Qui apporte la texture : le chargement lancé à la création, ou le LOD qui suit la caméra. */
export type TextureOrigin = 'initial' | 'lod';

/**
 * Une texture qui vient d'arriver doit-elle être posée ?
 * Largeurs en pixels ; une largeur inconnue (≤ 0) ne bloque rien.
 */
export function acceptLoadedTier(options: {
  appliedPx: number;
  loadedPx: number;
  wantedPx: number;
  origin: TextureOrigin;
}): boolean {
  const { appliedPx, loadedPx, wantedPx, origin } = options;
  if (!(appliedPx > 0) || !(loadedPx > 0) || loadedPx >= appliedPx) return true;
  // Un palier plus GROSSIER que celui qui est posé.
  if (origin === 'initial') return false;
  return wantedPx <= loadedPx;
}

/**
 * Garde-t-on le palier posé, malgré un palier nominal plus grossier ? Vrai quand la descente n'est
 * pas encore franche : à la distance ramenée de la marge, le palier posé serait encore servi.
 */
export function keepFinerTier(options: {
  currentPx: number;
  nominalPx: number;
  atMarginPx: number;
}): boolean {
  const { currentPx, nominalPx, atMarginPx } = options;
  if (!(currentPx > 0) || !(nominalPx > 0)) return false;
  return nominalPx < currentPx && atMarginPx >= currentPx;
}
