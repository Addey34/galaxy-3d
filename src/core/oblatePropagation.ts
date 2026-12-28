/**
 * Propagation d'un état autour d'une planète APLATIE : gravité centrale plus les termes J2 et J4
 * (ligne 45.10, pas 2, 2026-10-11 ; J4 et les lunes le 2026-12-28) : fonction pure, testée.
 *
 * Pourquoi. Entre deux ancres d'un segment, le service propage l'état le long de sa conique
 * (`twoBodyPropagation.ts`). Autour d'une planète géante, la conique ment au périapse : Juno
 * passe à 4 000 km des nuages de Jupiter, dont l'aplatissement (J2 = 0,0147) la dévie de
 * plusieurs milliers de km en quelques heures. Mesuré contre Horizons sur six mois de 2024 :
 * au pas de 12 h, 1,58 % de la distance à Jupiter en deux corps, 0,12 % avec J2.
 *
 * Une LUNE proche en a autant besoin : entre deux échantillons espacés de quatre jours, la conique décalait Encelade de
 * 750 km et Amalthée de 1 256. Le J4 compte tout près de la planète : sans lui, Amalthée se
 * décale encore de 57 km et Mimas de 24 (`src/config/moonGravity.test.ts`).
 *
 * Intégration numérique (Runge-Kutta d'ordre 4) à pas VARIABLE : chaque pas vaut une fraction
 * fixe du temps caractéristique local √(r³/μ), donc court au périapse et long à l'apoapse.
 * Aucun contrôle d'erreur adaptatif : la fraction est mesurée par les tests.
 */
import * as THREE from 'three';

/** Ce qu'il faut savoir de l'aplatissement d'une planète, unités du service. */
export interface Oblateness {
  /** Coefficient zonal de degré 2, sans dimension. */
  readonly j2: number;
  /** Coefficient zonal de degré 4, sans dimension ; absent quand la source de la planète ne le donne pas. */
  readonly j4?: number;
  /** Rayon de référence du coefficient (UA) : le rayon équatorial de la même source. */
  readonly radiusAU: number;
  /** Axe de rotation, vecteur unitaire dans le repère des échantillons (écliptique J2000). */
  readonly pole: { readonly x: number; readonly y: number; readonly z: number };
}

/** Fraction du temps caractéristique local √(r³/μ) prise à chaque pas. */
const OBLATE_STEP_FRACTION = 0.02;
/**
 * La même, pour une LUNE : son orbite presque ronde s'en contente (mêmes écarts à Horizons, au km près), et vingt et une lunes
 * à un an par seconde coûtent moitié moins (0,8 ms par image au lieu de 1,6). Un survol, lui, ne la supporte pas : la suite des
 * rencontres y perd sept passages près de Vénus et de Mars.
 */
export const MOON_STEP_FRACTION = 0.04;
/** Garde-fou : au-delà, l'intégration abandonne et l'appelant retombe sur la conique. */
const MAX_STEPS = 20_000;
/** Un pas gardé (`track`) : instant depuis l'ancre, position, vitesse. */
type Step = [number, number, number, number, number, number, number];
const TRACK_WIDTH = 7;

/** Accélération (UA/jour²) en `r` : centrale plus J2 et J4, écrite sans allocation. */
function acceleration(
  x: number,
  y: number,
  z: number,
  mu: number,
  ob: Oblateness,
  out: Float64Array
): void {
  const r2 = x * x + y * y + z * z;
  const r = Math.sqrt(r2);
  const central = -mu / (r2 * r);
  // Sinus de la latitude, puis les dérivées des polynômes de Legendre : P₃′ et P₅′ le long du rayon, P₂′ et P₄′ le long de l'axe.
  const s = (x * ob.pole.x + y * ob.pole.y + z * ob.pole.z) / r;
  const s2 = s * s;
  const q = (ob.radiusAU * ob.radiusAU) / r2;
  const j2 = ob.j2 * q;
  const j4 = (ob.j4 ?? 0) * q * q;
  const radial =
    1 - j2 * (7.5 * s2 - 1.5) - (j4 * (315 * s2 * s2 - 210 * s2 + 15)) / 8;
  const axial = r * s * (3 * j2 + j4 * (17.5 * s2 - 7.5));
  out[0] = central * (radial * x + axial * ob.pole.x);
  out[1] = central * (radial * y + axial * ob.pole.y);
  out[2] = central * (radial * z + axial * ob.pole.z);
}

const a1 = new Float64Array(3);
const a2 = new Float64Array(3);
const a3 = new Float64Array(3);
const a4 = new Float64Array(3);

/**
 * Avance un état (position UA, vitesse UA/jour, relatifs à la planète) de `deltaDays`, signé.
 * Renvoie `null` sur un état dégénéré ou une intégration trop longue.
 *
 * `track` garde les pas entiers déjà franchis depuis CETTE ancre et dans CE sens, à plat : instant, position, vitesse. Une date
 * suivante repart du dernier qui la précède. Ces pas ne dépendent que de l'ancre : le résultat est le même au bit près, avec ou
 * sans eux, et quel que soit l'ordre des dates.
 */
export function propagateOblate(
  position: THREE.Vector3,
  velocity: THREE.Vector3,
  deltaDays: number,
  mu: number,
  ob: Oblateness,
  out = new THREE.Vector3(),
  track?: number[],
  stepFraction = OBLATE_STEP_FRACTION
): THREE.Vector3 | null {
  if (!(mu > 0) || !(position.lengthSq() > 0)) return null;
  let x = position.x;
  let y = position.y;
  let z = position.z;
  let vx = velocity.x;
  let vy = velocity.y;
  let vz = velocity.z;
  const sign = deltaDays < 0 ? -1 : 1;
  const target = Math.abs(deltaDays);
  let at = 0;
  if (track) {
    let i = track.length - TRACK_WIDTH;
    while (i >= 0 && track[i]! > target) i -= TRACK_WIDTH;
    if (i >= 0)
      [at, x, y, z, vx, vy, vz] = track.slice(i, i + TRACK_WIDTH) as Step;
  }
  for (let n = 0; at < target; n++) {
    if (n >= MAX_STEPS) return null;
    const r = Math.sqrt(x * x + y * y + z * z);
    const whole = stepFraction * Math.sqrt((r * r * r) / mu);
    const partial = at + whole >= target;
    const h = partial ? target - at : whole;
    const s = sign * h;
    acceleration(x, y, z, mu, ob, a1);
    acceleration(
      x + (vx * s) / 2,
      y + (vy * s) / 2,
      z + (vz * s) / 2,
      mu,
      ob,
      a2
    );
    const v2x = vx + (a1[0] * s) / 2;
    const v2y = vy + (a1[1] * s) / 2;
    const v2z = vz + (a1[2] * s) / 2;
    acceleration(
      x + (v2x * s) / 2,
      y + (v2y * s) / 2,
      z + (v2z * s) / 2,
      mu,
      ob,
      a3
    );
    const v3x = vx + (a2[0] * s) / 2;
    const v3y = vy + (a2[1] * s) / 2;
    const v3z = vz + (a2[2] * s) / 2;
    acceleration(x + v3x * s, y + v3y * s, z + v3z * s, mu, ob, a4);
    const v4x = vx + a3[0] * s;
    const v4y = vy + a3[1] * s;
    const v4z = vz + a3[2] * s;
    x += (s / 6) * (vx + 2 * v2x + 2 * v3x + v4x);
    y += (s / 6) * (vy + 2 * v2y + 2 * v3y + v4y);
    z += (s / 6) * (vz + 2 * v2z + 2 * v3z + v4z);
    vx += (s / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]);
    vy += (s / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]);
    vz += (s / 6) * (a1[2] + 2 * a2[2] + 2 * a3[2] + a4[2]);
    at = partial ? target : at + h;
    if (track && !partial && !(at <= track[track.length - TRACK_WIDTH]!))
      track.push(at, x, y, z, vx, vy, vz);
  }
  return out.set(x, y, z);
}
