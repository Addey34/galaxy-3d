/**
 * Les cartes de surface livrées tournées d'un DEMI-TOUR : le sud en haut, l'Est vers la gauche, le méridien 0 toujours au
 * centre. Vénus seule. Mesuré le 2026-12-24 contre la mosaïque Magellan de la NASA, dans les quatre
 * orientations possibles : corrélation 0,61 au demi-tour, sans décalage, contre 0,20 au plus pour les trois autres.
 *
 * L'image n'est pas réécrite : la scène et les vignettes de partage la tournent en la posant. Jusque-là c'est l'axe de
 * Vénus qui était inversé pour compenser : le globe était juste, mais les noms de lieux et les carreaux détaillés,
 * posés dans le repère de l'UAI, tombaient à l'opposé de leur vraie place.
 */
export const HALF_TURN_SURFACE_MAPS: ReadonlySet<string> = new Set(['venus']);
