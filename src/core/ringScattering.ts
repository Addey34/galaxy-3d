/**
 * DIFFUSION DE LA POUSSIÈRE D'UN ANNEAU (GAL-DUST-RINGS-001) : module pur. La lumière que renvoie un anneau optiquement
 * mince de poussière est (Chandrasekhar 1960, Brooks et al. 2004 éq. 1) :
 *
 *   I/F = varpi0 P(theta) tau / (4 mu)
 *
 * avec F tel que pi F est le flux solaire reçu par une surface perpendiculaire aux rayons (I/F = 1 : une surface de
 * Lambert blanche en incidence normale), theta l'angle de DIFFUSION (supplément de l'angle de phase : 0 = on regarde
 * vers le Soleil à travers l'anneau, le contre-jour), tau la profondeur optique NORMALE, mu = |cos| de l'angle
 * d'émission (angle entre la visée et la normale au plan de l'anneau). varpi0 P est la table générée par
 * `scripts/generate-ring-phase.mjs` depuis le modèle de Brooks et al. 2004 (sphères de Mie, loi de puissance).
 *
 * Validité, jamais étendue en silence : poussière SEULE, sphères, tau normal petit (tau / mu << 1) ; la table couvre des
 * angles de diffusion de 0,3 à 30 degrés ; les données de Voyager et de Galileo contraignent 1,4 à 6,2 degrés
 * (angles de phase 173,8 à 178,6) ; au-delà de 30 degrés la poussière seule n'est plus ce que les instruments voient
 * (corps parents, Throop et al. 2004) : `ringIoverF` rend alors `null`, c'est-à-dire que l'anneau n'est pas dessiné.
 */

export interface PhaseTable {
  readonly scatteringAngleDeg: readonly number[];
  readonly varpiP: readonly number[];
}

/** Données contraignantes (Voyager 173,8 à 176,9 et Galileo jusqu'à 178,6 degrés de phase). */
export const CONSTRAINED_THETA_DEG: readonly [number, number] = [1.4, 6.2];

/**
 * Plancher de mu : l'anneau a une épaisseur verticale finie (limite supérieure de 80 km, Throop et al. 2004) pour 6 700 km
 * de largeur, donc vu par la tranche le trajet dans la poussière ne croît pas comme 1 / mu au-delà de ce rapport.
 */
export const MU_FLOOR = 80 / 6700;

export type DataRegime = 'constrained' | 'model' | 'outside';

export function dataRegime(table: PhaseTable, thetaDeg: number): DataRegime {
  const first = table.scatteringAngleDeg[0]!;
  const last = table.scatteringAngleDeg[table.scatteringAngleDeg.length - 1]!;
  if (!(thetaDeg >= first) || thetaDeg > last) return 'outside';
  return thetaDeg >= CONSTRAINED_THETA_DEG[0] &&
    thetaDeg <= CONSTRAINED_THETA_DEG[1]
    ? 'constrained'
    : 'model';
}

/** varpi0 P à l'angle de diffusion `thetaDeg` : interpolation log-log ; `null` hors de la table. */
export function varpiPAt(table: PhaseTable, thetaDeg: number): number | null {
  const angles = table.scatteringAngleDeg;
  if (dataRegime(table, thetaDeg) === 'outside') return null;
  let lo = 0;
  let hi = angles.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (angles[mid]! <= thetaDeg) lo = mid;
    else hi = mid;
  }
  const t =
    Math.log(thetaDeg / angles[lo]!) / Math.log(angles[hi]! / angles[lo]!);
  const a = Math.log(table.varpiP[lo]!);
  const b = Math.log(table.varpiP[hi]!);
  return Math.exp(a + (b - a) * Math.min(Math.max(t, 0), 1));
}

/** Angle de diffusion (degrés) d'une visée : 0 = contre-jour exact. `sunDir` et `viewDir` : du point vers le Soleil / la caméra. */
export function scatteringAngleDeg(
  sunDir: readonly [number, number, number],
  viewDir: readonly [number, number, number]
): number {
  const dot =
    sunDir[0] * viewDir[0] + sunDir[1] * viewDir[1] + sunDir[2] * viewDir[2];
  // cos(phase) = dot ; theta = 180 - phase  =>  cos(theta) = -dot
  return (Math.acos(Math.min(1, Math.max(-1, -dot))) * 180) / Math.PI;
}

/** I/F d'un anneau de poussière ; `null` hors du domaine de la table (alors non dessiné). */
export function ringIoverF(
  table: PhaseTable,
  tauNormal: number,
  thetaDeg: number,
  mu: number
): number | null {
  const vp = varpiPAt(table, thetaDeg);
  if (vp === null) return null;
  return (vp * tauNormal) / (4 * Math.max(Math.abs(mu), MU_FLOOR));
}

/**
 * Table rééchantillonnée en `points` valeurs de log10(varpi0 P) régulièrement espacées en ln(theta), pour un nuanceur
 * (un tableau d'uniformes : pas de texture, pas de format à tester côté GPU).
 */
export function shaderLut(table: PhaseTable, points: number): Float32Array {
  const first = table.scatteringAngleDeg[0]!;
  const last = table.scatteringAngleDeg[table.scatteringAngleDeg.length - 1]!;
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const theta = first * (last / first) ** (i / (points - 1));
    out[i] = Math.log10(varpiPAt(table, Math.min(theta, last))!);
  }
  return out;
}
