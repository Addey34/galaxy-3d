/**
 * OÙ VA LE VOLET DES VUES STELLAIRES (voisinage, système planétaire, espace profond), une seule règle pour les trois
 * (2026-12-24). Un écran étroit le met EN BAS ; un téléphone couché n'a pas la hauteur pour cela, quelle que soit sa
 * largeur : à 640 x 360 le volet du bas ne laissait que 67 px à la scène. Les feuilles de style portent les mêmes
 * conditions, `stellarScreen.test.ts` les compare.
 */
export const SHEET_BELOW =
  '(max-width: 640px) and (orientation: portrait), (max-width: 640px) and (min-height: 481px)';

/** Un téléphone couché : le volet reste à droite, l'en-tête se resserre, la scène se centre dessous. */
export const SHORT_SCREEN = '(max-height: 480px) and (orientation: landscape)';
