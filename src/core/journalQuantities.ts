/**
 * LES GRANDEURS QUE LE JOURNAL CALCULE (GAL-INSTRUMENTAL-EXPLORATION-001). Pur. Ce que le relevé publie
 * (distance, vitesse, altitude) est montré tel quel ; ce qui est calculé ici est de la géométrie élémentaire
 * sur ces valeurs et sur des positions d'éphémérides, et s'affiche comme CALCULÉ.
 *
 * Aucune mesure instrumentale n'est simulée : on dit ce qu'une sonde à cette distance voyait comme taille
 * apparente, pas ce que ses caméras ont enregistré.
 */
import { KM_PER_AU } from './ScaleService';

/** Temps de parcours de la lumière sur une unité astronomique, en secondes (UA de l'UAI 2012 / c). */
export const LIGHT_SECONDS_PER_AU = 149_597_870.7 / 299_792.458;

const DEG = 180 / Math.PI;

/** Diamètre apparent d'une sphère de rayon `radiusKm` vue de `distanceKm` de son centre ; `null` si l'on est dedans. */
export function apparentDiameterDeg(
  radiusKm: number,
  distanceKm: number
): number | null {
  if (!(radiusKm > 0) || !(distanceKm > radiusKm)) return null;
  return 2 * Math.asin(radiusKm / distanceKm) * DEG;
}

/** Combien de fois le flux solaire à 1 UA on reçoit à cette distance (loi en carré inverse). */
export function sunlightRatio(distanceKm: number): number | null {
  if (!(distanceKm > 0)) return null;
  const au = distanceKm / KM_PER_AU;
  return 1 / (au * au);
}

export const lightSeconds = (distanceAU: number): number =>
  distanceAU * LIGHT_SECONDS_PER_AU;
