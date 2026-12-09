/**
 * ÉNERGIE STELLAIRE ET HABITABILITÉ : le bilan radiatif d'une planète idéalisée (GAL-SCIENCE-LAB-002). Module PUR (ni DOM,
 * ni Three.js, ni i18n), testé par des références calculées à part.
 *
 * Il ne refait AUCUN calcul de `core/habitableZone` : la luminosité (Stefan-Boltzmann), le flux S = L / d², le flux moyen
 * d'une orbite excentrique, les quatre limites de Kopparapu et le placement viennent de ce module, importé tel quel
 * (les coefficients n'existent qu'en un seul endroit). Le laboratoire y ajoute ce qui lui manque : le flux en W/m², la
 * TEMPÉRATURE D'ÉQUILIBRE d'une planète sans effet de serre, et l'inversion distance / température.
 *
 * Ce que c'est : T_éq^4 = (1 − A) · S / (r · ε · σ). A est l'albédo de BOND (la part de la puissance incidente, sur
 * toutes les longueurs d'onde et tous les angles de phase, renvoyée vers l'espace), pas l'albédo géométrique (le rapport
 * de l'éclat à pleine phase à celui d'un disque lambertien : un autre nombre, qui ne sert pas ici). r est le rapport
 * entre la surface qui RAYONNE et la section qui ABSORBE : 4 si la chaleur est répartie sur toute la sphère, 2 sur
 * l'hémisphère éclairé seul (aucun transport vers la nuit), 1 au point où le Soleil est au zénith. ε est l'émissivité
 * infrarouge (1 : corps noir). Aucune atmosphère n'est modélisée : AUCUN effet de serre.
 *
 * Ce que ce n'est PAS : une température de surface observée (la Terre : 255 K calculés, 288 K mesurés), ni un verdict
 * d'habitabilité. Une planète dans la zone habitable n'est pas déclarée habitable : la zone suppose une planète d'une
 * masse terrestre, une atmosphère de N₂, CO₂ et H₂O, et ignore l'activité de l'étoile, la rotation et le champ magnétique.
 *
 * Références : IAU 2015 Résolution B3 (irradiance solaire totale nominale 1361 W/m², luminosité nominale 3,828 × 10²⁶ W,
 * T_eff nominale 5772 K) ; CODATA 2018 (σ = 5,670 374 419 × 10⁻⁸ W m⁻² K⁻⁴) ; Kopparapu et al. 2014, ApJ 787, L29 (zone
 * habitable, via `core/habitableZone`) ; Cowan & Agol 2011, ApJ 729, 54 (paramétrisation de l'albédo de Bond et de la
 * redistribution de la chaleur d'une planète). NSSDCA Earth Fact Sheet (2024-11-15) : albédo de Bond 0,294, irradiance
 * 1361,0 W/m², température de corps noir 254,0 K.
 */
import {
  HZ_TEFF_MAX_K,
  HZ_TEFF_MIN_K,
  fluxAtDistance,
  habitableZone,
  luminositySun,
  planetInsolation,
  placement,
  type HabitableZone,
  type HzPlacement,
} from './habitableZone';

export { HZ_TEFF_MAX_K, HZ_TEFF_MIN_K, placement };
export type { HabitableZone, HzPlacement };

/** Irradiance solaire totale nominale à 1 UA (W/m²) : IAU 2015 B3, et NSSDCA Earth Fact Sheet. Référence, hors catalogue. */
export const SOLAR_IRRADIANCE_W_M2 = 1361;
/** Constante de Stefan-Boltzmann (W m⁻² K⁻⁴) : CODATA 2018. */
export const STEFAN_BOLTZMANN = 5.670374419e-8;
/** Point de fusion de la glace sous 1 atm (K) : la frontière de l'eau liquide que le laboratoire trace comme repère, pas un verdict. */
export const WATER_FREEZING_K = 273.15;

/** Ce que la fiche de la Terre de la NASA imprime (2024-11-15). Elle imprime 0,294 pour l'albédo et 254,0 K pour le corps noir. */
export const EARTH_NASA = {
  bondAlbedo: 0.294,
  blackBodyK: 254,
} as const;

export type Redistribution = 'uniform' | 'dayside' | 'substellar';

/** r = surface qui rayonne / section qui absorbe. */
export const REDISTRIBUTION_AREA_RATIO: Readonly<
  Record<Redistribution, number>
> = {
  uniform: 4,
  dayside: 2,
  substellar: 1,
};

/** Le flux d'une étoile de luminosité `lum` (L☉) à `au` UA, en W/m² : S = S☉(1 UA) · L / d². */
export function fluxWm2(lum: number, au: number): number {
  return SOLAR_IRRADIANCE_W_M2 * fluxAtDistance(lum, au);
}

export interface Radiative {
  /** Albédo de Bond, 0 (absorbe tout) à 1 (réfléchit tout). */
  readonly bondAlbedo: number;
  readonly redistribution: Redistribution;
  /** Émissivité infrarouge, 0 < ε ≤ 1. */
  readonly emissivity: number;
}

/** Température d'équilibre (K) à un flux (W/m²) : [(1 − A) S / (r ε σ)]^(1/4). Invalide (NaN) hors des domaines physiques. */
export function equilibriumTemperatureK(
  flux: number,
  radiative: Radiative
): number {
  const { bondAlbedo, redistribution, emissivity } = radiative;
  if (
    !(flux >= 0) ||
    !(bondAlbedo >= 0 && bondAlbedo <= 1) ||
    !(emissivity > 0 && emissivity <= 1)
  )
    return NaN;
  const r = REDISTRIBUTION_AREA_RATIO[redistribution];
  return Math.pow(
    ((1 - bondAlbedo) * flux) / (r * emissivity * STEFAN_BOLTZMANN),
    0.25
  );
}

/**
 * L'inverse : la distance (UA) où la température d'équilibre vaut `targetK`. d = sqrt(L · S☉ · (1 − A) / (r ε σ T⁴)). Rend
 * null quand l'albédo vaut 1 (rien n'est absorbé : aucune distance ne donne cette température).
 */
export function distanceForTemperatureAu(
  lum: number,
  targetK: number,
  radiative: Radiative
): number | null {
  const { bondAlbedo, redistribution, emissivity } = radiative;
  if (!(targetK > 0) || !(lum > 0) || bondAlbedo >= 1 || bondAlbedo < 0)
    return null;
  const r = REDISTRIBUTION_AREA_RATIO[redistribution];
  return Math.sqrt(
    (lum * SOLAR_IRRADIANCE_W_M2 * (1 - bondAlbedo)) /
      (r * emissivity * STEFAN_BOLTZMANN * Math.pow(targetK, 4))
  );
}

/** Loi en inverse du carré : à k fois la distance, 1 / k² du flux (la même énergie sur k² fois la surface). */
export function inverseSquareRatio(distanceMultiple: number): number {
  return 1 / (distanceMultiple * distanceMultiple);
}

export interface StarScenario {
  readonly teffK: number;
  readonly radiusSun: number;
  /** Luminosité bolométrique (L☉), par Stefan-Boltzmann ; null sans rayon ni température valides. */
  readonly luminositySun: number | null;
  /** La zone de Kopparapu ; null hors du domaine de validité ou sans luminosité (raison dans `zoneStatus`). */
  readonly zone: HabitableZone | null;
  readonly zoneStatus: 'ok' | 'outOfDomain' | 'missing';
}

/** Une étoile à partir de sa température et de son rayon : luminosité, zone habitable, et la RAISON d'une zone absente. */
export function starScenario(
  teffK: number | null,
  radiusSun: number | null,
  inputsCalculatedByArchive = false
): StarScenario | null {
  if (teffK === null || radiusSun === null) return null;
  const lum = luminositySun(radiusSun, teffK);
  const zone = habitableZone(radiusSun, teffK, inputsCalculatedByArchive);
  const inDomain = teffK >= HZ_TEFF_MIN_K && teffK <= HZ_TEFF_MAX_K;
  return {
    teffK,
    radiusSun,
    luminositySun: lum,
    zone,
    zoneStatus: zone ? 'ok' : !inDomain ? 'outOfDomain' : 'missing',
  };
}

export interface ZoneEdgeTemperatures {
  readonly optimisticInnerK: number;
  readonly conservativeInnerK: number;
  readonly conservativeOuterK: number;
  readonly optimisticOuterK: number;
}

/**
 * La température d'équilibre aux quatre bords de la zone, pour un albédo et une redistribution donnés. Elle DIFFÈRE d'un
 * bord à l'autre ET d'une étoile à l'autre : la zone n'est pas une isotherme (le spectre de l'étoile change l'albédo et
 * l'absorption réels), et le laboratoire ne la présente jamais comme « la zone entre deux températures ».
 */
export function zoneEdgeTemperatures(
  star: StarScenario,
  radiative: Radiative
): ZoneEdgeTemperatures | null {
  if (!star.zone || star.luminositySun === null) return null;
  const lum = star.luminositySun;
  const at = (au: number): number =>
    equilibriumTemperatureK(fluxWm2(lum, au), radiative);
  return {
    optimisticInnerK: at(star.zone.optimistic.innerAu),
    conservativeInnerK: at(star.zone.conservative.innerAu),
    conservativeOuterK: at(star.zone.conservative.outerAu),
    optimisticOuterK: at(star.zone.optimistic.outerAu),
  };
}

export interface PlanetEnergy {
  /** Flux reçu au demi-grand axe (W/m²) et en flux terrestre. */
  readonly atAxisWm2: number;
  readonly atAxisEarth: number;
  /** Flux moyen sur une période (S / sqrt(1 − e²)) ; null si l'excentricité est inconnue (on ne suppose jamais un cercle). */
  readonly meanWm2: number | null;
  readonly periastronWm2: number | null;
  readonly apoastronWm2: number | null;
  /** Température d'équilibre au demi-grand axe (K). */
  readonly equilibriumK: number;
  readonly placement: HzPlacement | null;
}

/** Tout le bilan d'une planète : flux, flux terrestre, flux sur l'orbite, température d'équilibre, placement dans la zone. */
export function planetEnergy(
  star: StarScenario,
  axisAu: number,
  eccentricity: number | null,
  radiative: Radiative
): PlanetEnergy | null {
  if (star.luminositySun === null || !(axisAu > 0)) return null;
  const lum = star.luminositySun;
  const insolation = planetInsolation(lum, axisAu, eccentricity);
  const toWm2 = (earth: number | null): number | null =>
    earth === null ? null : earth * SOLAR_IRRADIANCE_W_M2;
  return {
    atAxisWm2: toWm2(insolation.atAxis) as number,
    atAxisEarth: insolation.atAxis,
    meanWm2: toWm2(insolation.mean),
    periastronWm2: toWm2(insolation.periastron),
    apoastronWm2: toWm2(insolation.apoastron),
    equilibriumK: equilibriumTemperatureK(fluxWm2(lum, axisAu), radiative),
    placement: star.zone ? placement(star.zone, axisAu) : null,
  };
}

/** Un curseur logarithmique : t de 0 à 1 vers [min, max], et la réciproque. */
export function fromLogSlider(t: number, min: number, max: number): number {
  return min * Math.pow(max / min, Math.min(1, Math.max(0, t)));
}
export function toLogSlider(value: number, min: number, max: number): number {
  return Math.log(value / min) / Math.log(max / min);
}

/** Les étoiles réelles que le laboratoire sait aller lire dans l'instantané de l'archive (nom d'hôte exact de l'archive). */
export const ARCHIVE_STAR_PRESETS: readonly string[] = [
  'Proxima Cen',
  'TRAPPIST-1',
  'Kepler-186',
  'tau Cet',
  '55 Cnc',
];

/**
 * L'albédo de Bond qui donne `temperatureK` à `flux` pour une répartition uniforme : A = 1 − 4 ε σ T⁴ / S. Sert à dire à quel
 * albédo correspond la température de corps noir imprimée par la NASA pour la Terre (254,0 K), qui n'est pas celui de la même fiche.
 */
export function bondAlbedoForTemperature(
  flux: number,
  temperatureK: number,
  redistribution: Redistribution = 'uniform',
  emissivity = 1
): number {
  const r = REDISTRIBUTION_AREA_RATIO[redistribution];
  return (
    1 - (r * emissivity * STEFAN_BOLTZMANN * Math.pow(temperatureK, 4)) / flux
  );
}
