/**
 * LA PLACE DES ARCS D'UN ANNEAU à une date (Neptune) : module pur. Une longitude se compte dans le plan de l'anneau, depuis le nœud
 * ascendant de l'équateur de la planète sur l'équateur terrestre J2000, dans le sens de rotation de la planète. L'arc avance d'un
 * mouvement moyen constant, à l'horloge de la planète et non à celle où la Terre la voit.
 */
import * as THREE from 'three';
import { equatorialToScene } from './frames';
import { jdTdbFromDate } from './timeScale';

/** Un arc de référence, et ceux qui le précèdent d'un écart fixe. */
export interface ArcMotion {
  /** Longitude du centre de l'arc de référence, degrés. */
  readonly longitudeDeg: number;
  /** L'instant de cette longitude, en millisecondes. */
  readonly epoch: number;
  readonly degPerDay: number;
}

export function arcLongitudeDeg(motion: ArcMotion, date: Date): number {
  const turned =
    motion.longitudeDeg +
    motion.degPerDay *
      (jdTdbFromDate(date) - jdTdbFromDate(new Date(motion.epoch)));
  return ((turned % 360) + 360) % 360;
}

const EARTH_POLE = equatorialToScene(0, 0, 1);
const node = new THREE.Vector3();
const ahead = new THREE.Vector3();

/** Direction, dans la scène, d'une longitude du plan dont `pole` est le pôle nord. */
export function ringDirection(
  longitudeDeg: number,
  pole: THREE.Vector3,
  out: THREE.Vector3
): THREE.Vector3 {
  const angle = THREE.MathUtils.degToRad(longitudeDeg);
  node.crossVectors(EARTH_POLE, pole).normalize();
  ahead.crossVectors(pole, node);
  return out
    .copy(node)
    .multiplyScalar(Math.cos(angle))
    .addScaledVector(ahead, Math.sin(angle));
}
