/**
 * LABORATOIRE DES ÉCHELLES : le calcul, sans état ni DOM (GAL-SCIENCE-LAB-001).
 *
 * Trois lectures d'un même jeu de corps :
 *
 *   - la TAILLE à échelle commune : un seul nombre de pixels par kilomètre pour tous, donc des
 *     rapports de diamètre EXACTS (`commonScale`). Aucun corps n'est grossi : un petit corps
 *     reste petit, et on le retrouve par un ZOOM qui change l'échelle de TOUS, jamais par un
 *     agrandissement d'un seul (`zoomedScale`). Un corps trop petit pour qu'un pixel l'exprime est
 *     marqué (`belowPixel`) pour que la vue lui pose un repère, étiqueté comme tel ;
 *   - les RAPPORTS : de diamètre (R_a/R_b, sans condition) et de VOLUME ((R_a/R_b)³), ce dernier
 *     seulement quand les deux rayons sont ceux d'une sphère de même volume ou publiés sans
 *     qualification. Le rayon équatorial d'un corps aplati, ou la moitié d'un diamètre d'un corps
 *     irrégulier, ne donnent pas son volume : le rapport est alors INDISPONIBLE et la raison dite ;
 *   - la DISTANCE et le TEMPS DE PROPAGATION DE LA LUMIÈRE : d / c, c = 299 792,458 km/s (valeur
 *     exacte, définition du mètre). Pour un corps héliocentrique la distance dépend de la DATE : elle
 *     vient de la position que la scène lui donne (`OrbitalMechanics.heliocentricAU`), pour la date et
 *     la source que la vue DIT. Pour un satellite, c'est sa distance moyenne au parent publiée
 *     (fait du catalogue), qui ne dépend d'aucune date.
 *
 * L'axe LOGARITHMIQUE d'une comparaison de distances (`logPosition`) est une aide de lecture : la
 * vue l'affiche comme tel, et la valeur numérique à côté n'est jamais logarithmique.
 */
import type { RadiusConvention } from '@/core/labFacts';

/** Vitesse de la lumière dans le vide (km/s), exacte par définition du mètre. */
export const SPEED_OF_LIGHT_KM_S = 299_792.458;

/** L'unité astronomique en km, exacte depuis l'UAI 2012 (149 597 870 700 m). */
export const AU_KM = 149_597_870.7;

/** Temps de propagation (s) de la lumière sur `km`. */
export function lightTimeSeconds(km: number): number {
  return km / SPEED_OF_LIGHT_KM_S;
}

/** Rapport de diamètre : celui des rayons de MÊME convention, ici sans condition de forme. */
export function diameterRatio(radiusA: number, radiusB: number): number {
  return radiusA / radiusB;
}

/**
 * Le volume d'un corps se déduit de son rayon seulement si ce rayon est celui d'une sphère de même
 * volume (`volumetric`) ou publié sans qualification (`published`, traité comme une sphère). Les
 * trois autres conventions décrivent une dimension d'une forme qui n'est pas une sphère.
 */
export function volumeRatioJustified(convention: RadiusConvention): boolean {
  return convention === 'volumetric' || convention === 'published';
}

export function volumeRatio(radiusA: number, radiusB: number): number {
  return (radiusA / radiusB) ** 3;
}

export interface DrawnBody {
  readonly radiusKm: number;
  /** Rayon dessiné, en pixels, à l'échelle commune. */
  readonly radiusPx: number;
  /** Moins d'un demi-pixel de rayon : la vue pose un repère étiqueté « pas à l'échelle ». */
  readonly belowPixel: boolean;
  /** Plus grand que le cadre : la vue le dit « hors cadre » au lieu de le déformer. */
  readonly offFrame: boolean;
}

/** Pixels par kilomètre pour que le plus grand rayon tienne dans `maxRadiusPx`. */
export function commonScale(
  radiiKm: readonly number[],
  maxRadiusPx: number
): number {
  const largest = Math.max(...radiiKm);
  return largest > 0 ? maxRadiusPx / largest : 0;
}

/**
 * Pixels par kilomètre quand `focusRadiusKm` doit mesurer `focusRadiusPx` : le ZOOM. Il vaut pour
 * tous les corps, donc les rapports ne changent pas.
 */
export function zoomedScale(
  focusRadiusKm: number,
  focusRadiusPx: number
): number {
  return focusRadiusKm > 0 ? focusRadiusPx / focusRadiusKm : 0;
}

export function drawBodies(
  radiiKm: readonly number[],
  pxPerKm: number,
  frameRadiusPx: number
): DrawnBody[] {
  return radiiKm.map((radiusKm) => {
    const radiusPx = radiusKm * pxPerKm;
    return {
      radiusKm,
      radiusPx,
      belowPixel: radiusPx < 0.5,
      offFrame: radiusPx > frameRadiusPx,
    };
  });
}

/** Longueur (km) que représente une barre de `barPx` pixels à l'échelle donnée. */
export function scaleBarKm(barPx: number, pxPerKm: number): number {
  return pxPerKm > 0 ? barPx / pxPerKm : 0;
}

/**
 * Arrondit une longueur à 1, 2 ou 5 × 10ⁿ (la graduation d'une barre d'échelle), par défaut, pour
 * qu'elle ne dépasse jamais la longueur voulue.
 */
export function niceLength(km: number): number {
  if (!(km > 0)) return 0;
  const exponent = Math.floor(Math.log10(km));
  const base = 10 ** exponent;
  const mantissa = km / base;
  const step = mantissa >= 5 ? 5 : mantissa >= 2 ? 2 : 1;
  return step * base;
}

/** Position 0..1 d'une valeur sur un axe LOGARITHMIQUE borné par `min` et `max` (bornes > 0). */
export function logPosition(value: number, min: number, max: number): number {
  const span = Math.log(max) - Math.log(min);
  return span > 0
    ? Math.min(1, Math.max(0, (Math.log(value) - Math.log(min)) / span))
    : 0;
}

/** Position 0..1 sur un axe LINÉAIRE de 0 à `max`. */
export function linearPosition(value: number, max: number): number {
  return max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
}

/** Vecteur en UA, repère scène. */
export type Vec3 = readonly [number, number, number];

export function distanceAU(a: Vec3, b: Vec3 = [0, 0, 0]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
