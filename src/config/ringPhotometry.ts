/**
 * LUMINOSITÉ MESURÉE DES ANNEAUX DE SATURNE, et l'albédo qu'on en DÉRIVE.
 *
 * Source : Salo et French 2010, « The opposition and tilt effects of Saturn's rings from HST observations », tableaux 1
 * à 3 (arXiv:1007.0349, lu le 2026-12-25) : I/F des anneaux C, B et A par le télescope Hubble, corrigé de la géométrie
 * (mu = mu0 = sin Beff). Sont reprises ici les moyennes des poses faites vers 6 degrés de phase, hors du pic
 * d'opposition, dans trois filtres, pour les cinq inclinaisons des tableaux.
 *
 * Aucun albédo n'est tapé : `ringAlbedos` cherche celui qui, avec l'opacité mesurée par Voyager 2, rend ces luminosités.
 */
import { denseRingIoverF, tauAt, type RingProfile } from '@/core/denseRing';

type Rgb = readonly [number, number, number];

/** Longueurs d'onde nominales des filtres F675W, F555W et F439W, en nanomètres. */
export const FILTERS_NM: Rgb = [675, 555, 439];
/** Longueurs d'onde dominantes des primaires sRGB. */
const PRIMARIES_NM: Rgb = [611, 549, 464];

export interface RingExposure {
  /** Hauteur effective au-dessus du plan, degrés. */
  readonly openingDeg: number;
  readonly phaseDeg: number;
  /** I/F dans F675W, F555W, F439W. */
  readonly ioverF: Rgb;
}

export interface MeasuredRegion {
  readonly fromKm: number;
  readonly toKm: number;
  readonly exposures: readonly RingExposure[];
}

const OPENINGS = [4.5, 10.2, 15.4, 20.1, 23.6];
const PHASES = [5.671, 6.017, 6.257, 6.104, 6.095];
const region = (
  fromKm: number,
  toKm: number,
  rows: readonly Rgb[]
): MeasuredRegion => ({
  fromKm,
  toKm,
  exposures: rows.map((ioverF, i) => ({
    openingDeg: OPENINGS[i]!,
    phaseDeg: PHASES[i]!,
    ioverF,
  })),
});

export const HST_REGIONS = {
  C: region(78_000, 83_000, [
    [0.123, 0.1106, 0.0977],
    [0.086, 0.0785, 0.0713],
    [0.0646, 0.0583, 0.0538],
    [0.0531, 0.0479, 0.0446],
    [0.0487, 0.0437, 0.0409],
  ]),
  B: region(100_000, 107_000, [
    [0.4211, 0.3739, 0.2869],
    [0.4835, 0.4224, 0.323],
    [0.5114, 0.4423, 0.34],
    [0.5251, 0.4575, 0.3486],
    [0.533, 0.4633, 0.3523],
  ]),
  A: region(127_000, 129_000, [
    [0.3755, 0.3401, 0.2753],
    [0.3664, 0.3275, 0.2597],
    [0.357, 0.3152, 0.2524],
    [0.3431, 0.3069, 0.2448],
    [0.3326, 0.2968, 0.2363],
  ]),
} as const;

/** I/F moyen d'une région pour des particules d'albédo 1 : la moyenne est prise sur le profil, pas sur tau. */
export function unitIoverF(
  profile: RingProfile,
  { fromKm, toKm }: MeasuredRegion,
  { openingDeg, phaseDeg }: RingExposure
): number {
  const mu = Math.sin((openingDeg * Math.PI) / 180);
  const view = { phaseDeg, mu, mu0: mu, lit: true };
  let sum = 0;
  let count = 0;
  for (let km = fromKm; km <= toKm; km += profile.stepKm, count++)
    sum += denseRingIoverF(1, tauAt(profile, km), view);
  return sum / count;
}

/** Interpolation (ou prolongement) linéaire des trois filtres aux trois primaires. */
function toPrimaries(byFilter: Rgb): Rgb {
  const at = (nm: number): number => {
    const [i, j] = nm > FILTERS_NM[1] ? [0, 1] : [1, 2];
    const t = (nm - FILTERS_NM[j]!) / (FILTERS_NM[i]! - FILTERS_NM[j]!);
    return byFilter[j]! + t * (byFilter[i]! - byFilter[j]!);
  };
  return [at(PRIMARIES_NM[0]), at(PRIMARIES_NM[1]), at(PRIMARIES_NM[2])];
}

function regionAlbedo(profile: RingProfile, measured: MeasuredRegion): Rgb {
  const fit = [0, 1, 2].map(
    (filter) =>
      measured.exposures.reduce(
        (sum, exposure) =>
          sum +
          exposure.ioverF[filter]! / unitIoverF(profile, measured, exposure),
        0
      ) / measured.exposures.length
  );
  return toPrimaries([fit[0]!, fit[1]!, fit[2]!]);
}

/**
 * Division de Cassini : Hubble ne la donne pas dans ces tableaux. La fiche des anneaux de la NSSDCA (lue le 2026-12-25)
 * publie des fourchettes d'albédo : C 0,12 à 0,30, division 0,2 à 0,4, A 0,4 à 0,6. Sa place entre C et A, milieu contre
 * milieu, est donc un PARAMÈTRE DE REPRÉSENTATION, pas une mesure.
 */
export const CASSINI_BETWEEN_C_AND_A = (0.3 - 0.21) / (0.5 - 0.21);

/** Rayon où commence chaque région, km (table du Nœud Anneaux du PDS, `ringStructures`). */
export const REGION_STARTS_KM = {
  B: 91_975,
  cassini: 117_500,
  A: 122_050,
} as const;

/** Albédo de Bond des particules à un rayon, en rouge, vert et bleu linéaires. */
export function ringAlbedos(profile: RingProfile): (km: number) => Rgb {
  const C = regionAlbedo(profile, HST_REGIONS.C);
  const B = regionAlbedo(profile, HST_REGIONS.B);
  const A = regionAlbedo(profile, HST_REGIONS.A);
  const mix = (i: number): number =>
    C[i]! + CASSINI_BETWEEN_C_AND_A * (A[i]! - C[i]!);
  const cassini: Rgb = [mix(0), mix(1), mix(2)];
  return (km) =>
    km >= REGION_STARTS_KM.A
      ? A
      : km >= REGION_STARTS_KM.cassini
        ? cassini
        : km >= REGION_STARTS_KM.B
          ? B
          : C;
}

/**
 * Le globe de Saturne n'est pas affiché à sa luminosité réelle : sa carte a une luminance linéaire moyenne de 0,460, là
 * où une sphère de Lambert d'albédo géométrique 0,499 (NSSDCA) demanderait 1,5 x 0,499 = 0,749. Les anneaux reçoivent
 * le même rapport, sinon ils paraîtraient trop clairs à côté de lui. Recalculé depuis la carte livrée par le test.
 */
export const GLOBE_DISPLAY_RATIO = 0.615;
