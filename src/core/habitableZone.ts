/**
 * LA ZONE HABITABLE, CALCULÉE (GAL-PARALLEL-ACCELERATION-001, axe C). Module PUR (ni DOM ni Three.js).
 *
 * Source : Kopparapu et al. 2014, ApJ 787, L29 (arXiv:1404.5292), tableau 1, planète de 1 masse terrestre.
 * Les coefficients sont recopiés du texte HTML de l'article (lu le 2026-12-06) :
 *   Seff = Seff_sun + a T + b T² + c T³ + d T⁴, avec T = Teff − 5780 K,
 *   distance = (L / Seff)^0,5 UA, L en luminosités solaires.
 * Validité de l'article : 2600 K ≤ Teff ≤ 7200 K ; hors de cet intervalle RIEN n'est calculé.
 *
 * Ce que c'est : une fourchette de distances où un modèle climatique 1D permet de l'eau liquide à la
 * surface d'une planète semblable à la Terre. Ce n'est PAS une mesure et PAS un verdict d'habitabilité :
 * la luminosité est ELLE-MÊME dérivée (rayon et température de l'archive), et la zone ignore
 * atmosphère, masse, rotation synchrone et activité de l'étoile. Les deux fourchettes sont celles de
 * l'article : conservatrice (effet de serre galopant → effet de serre maximal) et optimiste
 * (Vénus récente → Mars ancienne).
 */
export const HZ_TEFF_MIN_K = 2600;
export const HZ_TEFF_MAX_K = 7200;
const TEFF_SUN_REFERENCE_K = 5780;
/** Température effective solaire nominale (IAU 2015 B3), pour L = R² (T/T☉)⁴. */
export const TEFF_SUN_NOMINAL_K = 5772;

type Coefficients = readonly [
  seffSun: number,
  a: number,
  b: number,
  c: number,
  d: number,
];

export const HZ_COEFFICIENTS = {
  recentVenus: [1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15],
  runawayGreenhouse: [1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15],
  maximumGreenhouse: [0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16],
  earlyMars: [0.32, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16],
} as const satisfies Record<string, Coefficients>;

export type HzLimit = keyof typeof HZ_COEFFICIENTS;

/** Le flux stellaire effectif (en flux solaire reçu par la Terre) à cette limite, ou null hors validité. */
export function effectiveFlux(limit: HzLimit, teffK: number): number | null {
  if (!(teffK >= HZ_TEFF_MIN_K) || !(teffK <= HZ_TEFF_MAX_K)) return null;
  const [s, a, b, c, d] = HZ_COEFFICIENTS[limit];
  const t = teffK - TEFF_SUN_REFERENCE_K;
  return s + a * t + b * t * t + c * t * t * t + d * t * t * t * t;
}

/** Luminosité bolométrique en L☉ (loi de Stefan-Boltzmann), ou null sans rayon ni température. */
export function luminositySun(
  radiusSun: number | null,
  teffK: number | null
): number | null {
  if (radiusSun === null || teffK === null) return null;
  if (!(radiusSun > 0) || !(teffK > 0)) return null;
  return radiusSun * radiusSun * Math.pow(teffK / TEFF_SUN_NOMINAL_K, 4);
}

/** Distance (UA) où le flux vaut `flux` pour une étoile de luminosité `lum` : d = (L / S)^0,5. */
export const distanceAtFluxAu = (lum: number, flux: number): number =>
  Math.sqrt(lum / flux);

/** Le flux (en flux terrestre) reçu à `au` UA d'une étoile de luminosité `lum` : S = L / d². */
export const fluxAtDistance = (lum: number, au: number): number =>
  lum / (au * au);

export interface HabitableZone {
  luminositySun: number;
  teffK: number;
  /** Fourchette conservatrice : effet de serre galopant (bord interne) → effet de serre maximal. */
  conservative: { innerAu: number; outerAu: number };
  /** Fourchette optimiste : Vénus récente (bord interne) → Mars ancienne. */
  optimistic: { innerAu: number; outerAu: number };
  /** Vrai quand la luminosité vient d'une valeur que l'archive a elle-même CALCULÉE. */
  inputsCalculatedByArchive: boolean;
}

/** La zone d'une étoile, ou null quand la température est hors validité ou la luminosité inconnue. */
export function habitableZone(
  radiusSun: number | null,
  teffK: number | null,
  inputsCalculatedByArchive = false
): HabitableZone | null {
  const lum = luminositySun(radiusSun, teffK);
  if (lum === null || teffK === null) return null;
  const f = (limit: HzLimit): number | null => {
    const s = effectiveFlux(limit, teffK);
    return s !== null && s > 0 ? distanceAtFluxAu(lum, s) : null;
  };
  const rg = f('runawayGreenhouse');
  const mg = f('maximumGreenhouse');
  const rv = f('recentVenus');
  const em = f('earlyMars');
  if (rg === null || mg === null || rv === null || em === null) return null;
  return {
    luminositySun: lum,
    teffK,
    conservative: { innerAu: rg, outerAu: mg },
    optimistic: { innerAu: rv, outerAu: em },
    inputsCalculatedByArchive,
  };
}

export type HzPlacement =
  'tooHot' | 'optimisticInner' | 'conservative' | 'optimisticOuter' | 'tooCold';

/** Où tombe une distance par rapport aux deux fourchettes. */
export function placement(zone: HabitableZone, au: number): HzPlacement {
  if (au < zone.optimistic.innerAu) return 'tooHot';
  if (au < zone.conservative.innerAu) return 'optimisticInner';
  if (au <= zone.conservative.outerAu) return 'conservative';
  if (au <= zone.optimistic.outerAu) return 'optimisticOuter';
  return 'tooCold';
}

/**
 * Le flux reçu par une planète sur son orbite (S⊕) : au demi-grand axe, au périastre et à l'apoastre.
 * Le flux moyen sur une période vaut S(a) / √(1 − e²) (propriété képlérienne de la moyenne temporelle). Une excentricité
 * inconnue ou invalide rend `mean`, `periastron` et `apoastron` à null (pas de cercle supposé) ; une excentricité PUBLIÉE
 * égale à zéro, elle, donne `mean = atAxis`.
 */
export function planetInsolation(
  lum: number,
  axisAu: number,
  eccentricity: number | null
): {
  atAxis: number;
  /** Flux moyen sur une période, ou null quand l'excentricité est inconnue ou invalide : on ne suppose JAMAIS un cercle. */
  mean: number | null;
  periastron: number | null;
  apoastron: number | null;
} {
  const atAxis = fluxAtDistance(lum, axisAu);
  if (
    eccentricity === null ||
    !Number.isFinite(eccentricity) ||
    eccentricity < 0 ||
    eccentricity >= 1
  )
    return { atAxis, mean: null, periastron: null, apoastron: null };
  return {
    atAxis,
    mean: atAxis / Math.sqrt(1 - eccentricity * eccentricity),
    periastron: fluxAtDistance(lum, axisAu * (1 - eccentricity)),
    apoastron: fluxAtDistance(lum, axisAu * (1 + eccentricity)),
  };
}

/**
 * L'étoile dont on montre la zone : la composante `preferred` si sa zone est calculable, sinon la PREMIÈRE composante qui
 * en a une ; null si aucune. Le cadrage et la zone partent de CE MÊME indice (le cadrage ne reste jamais sur l'étoile
 * sélectionnée quand la zone montrée est celle d'une autre).
 */
export function zoneFocus(
  zones: readonly (HabitableZone | null)[],
  preferred: number
): number | null {
  if (zones[preferred]) return preferred;
  const first = zones.findIndex((z) => z !== null);
  return first === -1 ? null : first;
}
