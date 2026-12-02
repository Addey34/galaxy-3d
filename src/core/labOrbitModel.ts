/**
 * LABORATOIRE ORBITAL : le calcul, sans état ni DOM (GAL-SCIENCE-LAB-001).
 *
 * Le MODÈLE est idéalisé, et la vue le DIT : trois lunes sur des orbites CIRCULAIRES et coplanaires,
 * chacune à vitesse angulaire constante n = 360° / P (mouvement moyen), P étant la période publiée au
 * catalogue. Aucune éphéméride n'y entre, donc aucune date réelle : le modèle n'est PAS une prédiction
 * des positions des lunes, il montre ce que les PÉRIODES seules impliquent. Les phases de départ sont
 * didactiques (voir `RESONANT_START`), pas les positions d'un jour donné. Ce que les éphémérides de la
 * scène donnent à une date réelle reste à la scène.
 *
 * LA RÉSONANCE DE LAPLACE se dit de deux façons qu'il ne faut pas confondre :
 *
 *   1. un RAPPORT DE PÉRIODES voisin de 1 : 2 : 4 (P₂/P₁ ≈ 2, P₃/P₂ ≈ 2). C'est une relation entre
 *      deux nombres ; n'importe quelle triade en a une approchée sans être en résonance ;
 *   2. la LIBRATION de l'angle résonant φ = λ₁ − 3λ₂ + 2λ₃ autour de 180° : l'angle ne dérive pas,
 *      il oscille. Elle est conséquence de l'interaction gravitationnelle des lunes, qui échangent de
 *      l'énergie. Elle IMPLIQUE n₁ − 3n₂ + 2n₃ = 0 en moyenne, mais l'inverse est faux : un modèle
 *      circulaire à périodes fixes peut annuler cette combinaison sans qu'aucune libration n'existe, et
 *      ce modèle ne peut pas la montrer (ses lunes n'exercent aucune force l'une sur l'autre).
 *
 * LES PÉRIODES PUBLIÉES ONT QUATRE CHIFFRES (1,769 ; 3,551 ; 7,155 jours). La combinaison
 * n₁ − 3n₂ + 2n₃ qu'elles donnent est du même ordre que son INCERTITUDE d'arrondi
 * (`laplaceUncertaintyDegPerDay`) : elle est compatible avec zéro, et on ne peut pas dire plus. Le
 * laboratoire propose donc deux jeux, nommés : les périodes PUBLIÉES (l'angle φ y dérive à une vitesse
 * qui n'est que le reste de l'arrondi) et l'accord EXACT (la période de Ganymède est résolue pour
 * annuler la combinaison, `exactGanymedePeriod`, écart de l'ordre de l'arrondi publié).
 */

/** Les corps de l'expérience orbitale : la planète puis les trois lunes de la résonance de Laplace. */
export const LAPLACE_SYSTEM = ['jupiter', 'io', 'europa', 'ganymede'] as const;

/** Le mouvement moyen (°/jour) d'une orbite de période `periodDays`. */
export function meanMotion(periodDays: number): number {
  return 360 / periodDays;
}

/** Ramène un angle en degrés dans [0, 360). */
export function normalizeDeg(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

/** Ramène un angle en degrés dans (−180, 180]. */
export function signedDeg(angle: number): number {
  const a = normalizeDeg(angle);
  return a > 180 ? a - 360 : a;
}

export interface PeriodRatios {
  /** P₂ / P₁ (Europe / Io). */
  readonly p2OverP1: number;
  /** P₃ / P₂ (Ganymède / Europe). */
  readonly p3OverP2: number;
  /** P₃ / P₁ (Ganymède / Io). */
  readonly p3OverP1: number;
}

export function periodRatios(p1: number, p2: number, p3: number): PeriodRatios {
  return { p2OverP1: p2 / p1, p3OverP2: p3 / p2, p3OverP1: p3 / p1 };
}

/** Période synodique (jours) de deux lunes : le temps entre deux conjonctions successives. */
export function synodicPeriod(pa: number, pb: number): number {
  return Math.abs(1 / (1 / pa - 1 / pb));
}

/** n₁ − 3·n₂ + 2·n₃ (°/jour) : nul quand les mouvements moyens sont dans l'accord de Laplace. */
export function laplaceCombination(p1: number, p2: number, p3: number): number {
  return meanMotion(p1) - 3 * meanMotion(p2) + 2 * meanMotion(p3);
}

/**
 * Incertitude (°/jour) de n₁ − 3n₂ + 2n₃ due à l'ARRONDI des trois périodes publiées : une demi-unité
 * du dernier chiffre, `halfUnit` jours (0,0005 pour trois décimales), propagée quadratiquement,
 * δn = 360·δP / P².
 */
export function laplaceUncertaintyDegPerDay(
  p1: number,
  p2: number,
  p3: number,
  halfUnit: number
): number {
  const dn = (p: number): number => (360 * halfUnit) / (p * p);
  return Math.hypot(dn(p1), 3 * dn(p2), 2 * dn(p3));
}

/** La période de Ganymède qui annule n₁ − 3n₂ + 2n₃ : n₃ = (3n₂ − n₁) / 2. */
export function exactGanymedePeriod(p1: number, p2: number): number {
  return 360 / ((3 * meanMotion(p2) - meanMotion(p1)) / 2);
}

export type OrbitPeriodSet = 'published' | 'exact';

/** Les trois périodes (jours) d'un jeu : le jeu `exact` ne change que celle de Ganymède. */
export function periodSet(
  published: readonly [number, number, number],
  set: OrbitPeriodSet
): [number, number, number] {
  const [p1, p2, p3] = published;
  return set === 'published'
    ? [p1, p2, p3]
    : [p1, p2, exactGanymedePeriod(p1, p2)];
}

/**
 * Phases de départ DIDACTIQUES (degrés) : Io et Europe en conjonction, Ganymède à 90°. Elles donnent
 * φ = λ₁ − 3λ₂ + 2λ₃ = 180° à l'instant 0, la valeur autour de laquelle l'angle réel libre.
 */
export const RESONANT_START: readonly [number, number, number] = [0, 0, 90];

/** Longitudes moyennes (°) des trois lunes à l'instant `days` (jours depuis le départ). */
export function longitudes(
  days: number,
  periods: readonly [number, number, number],
  start: readonly [number, number, number] = RESONANT_START
): [number, number, number] {
  return [
    normalizeDeg(start[0] + meanMotion(periods[0]) * days),
    normalizeDeg(start[1] + meanMotion(periods[1]) * days),
    normalizeDeg(start[2] + meanMotion(periods[2]) * days),
  ];
}

/** L'angle résonant φ = λ₁ − 3λ₂ + 2λ₃, ramené dans [0, 360). */
export function laplaceAngle(l: readonly [number, number, number]): number {
  return normalizeDeg(l[0] - 3 * l[1] + 2 * l[2]);
}

/**
 * Dérive de φ (°/jour) dans le modèle : c'est exactement n₁ − 3n₂ + 2n₃. Nulle dans le jeu exact, le
 * reste de l'arrondi dans le jeu publié.
 */
export function laplaceDriftDegPerDay(
  periods: readonly [number, number, number]
): number {
  return laplaceCombination(periods[0], periods[1], periods[2]);
}

/**
 * Plus grand écart angulaire (°, dans [0, 180]) entre deux des trois lunes : 0 seulement à une
 * conjonction triple. Dans l'accord de Laplace exact elle n'arrive JAMAIS, parce que φ reste à 180°
 * alors que λ₁ = λ₂ = λ₃ donnerait φ = 0.
 */
export function tripleSpreadDeg(l: readonly [number, number, number]): number {
  const d = (a: number, b: number): number => Math.abs(signedDeg(a - b));
  return Math.max(d(l[0], l[1]), d(l[1], l[2]), d(l[0], l[2]));
}
