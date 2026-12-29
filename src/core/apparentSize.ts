/**
 * CE QUI EST TROP PETIT POUR ÊTRE VU N'EST PAS DESSINÉ (2026-12-29).
 *
 * Saturne a dix-huit lunes nommées près d'elle, Égéon ne fait que 660 mètres : vue de l'arrivée sur la planète, elle couvrirait un
 * millième de pixel. La carte graphique ne l'allume pas, ou allume un pixel au hasard d'une image à l'autre ; mais elle coûte un appel de
 * dessin, comme Saturne. Aucune taille n'est changée : ce qui grandit jusqu'à un quart de pixel réapparaît, à sa vraie taille.
 *
 * Le Soleil n'est jamais retiré : de Sedna il fait moins d'un quart de pixel, et il éblouit encore.
 */
export const SMALLEST_DRAWN_PIXELS = 0.25;

/** Les pixels d'un objet large comme sa distance, au centre d'une vue en perspective : `projection` est l'élément [5] de sa matrice. */
export const pixelsPerUnitAngle = (
  projection: number,
  heightPixels: number
): number => (projection * heightPixels) / 2;

/** Le diamètre d'un disque à l'écran, en pixels. La caméra dedans : sans limite. */
export const apparentPixels = (
  radius: number,
  distance: number,
  perUnitAngle: number
): number =>
  distance <= radius ? Infinity : (2 * radius * perUnitAngle) / distance;

/**
 * En dessous de ce diamètre, une sphère de 24 segments dessine la même image qu'une de 64 : la corde s'écarte du cercle de
 * r (1 - cos 7,5°), un dixième de pixel ici, pour sept fois moins de triangles.
 */
export const LIGHT_SPHERE_PIXELS = 24;
