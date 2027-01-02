/**
 * LE NORD EN HAUT QUAND ON S'APPROCHE D'UN SOL (lot 88). De loin, le haut de l'image est celui du Système solaire : on voit un monde pencher.
 * De près, on regarde une carte, et une carte a le nord en haut. Ici : la part du redressement, et l'axe qui en découle.
 */
import * as THREE from 'three';

/** Distance au centre, en rayons du monde : au-delà, rien ne change ; en deçà, le nord est tout à fait en haut. */
const FAR_RADII = 2.6;
const NEAR_RADII = 1.7;
/** Après une plongée sur un lieu (quatre rayons au plus) : on lit une carte, et le redressement tient jusqu'à ce qu'on reparte. */
const READING_FAR_RADII = 5.5;
const READING_NEAR_RADII = 4.2;
/** Tout près d'un pôle, le nord change de côté d'un pas à l'autre : on rend l'axe de la scène, et on traverse le pôle sans accroc. */
const KEEP_DEG = 76;
const DROP_DEG = 86;

/** De 0 (l'axe de la scène) à 1 (le nord du monde en haut). `slant` : l'angle entre la caméra et l'équateur, en degrés ; `reading` : on a plongé sur un lieu. */
export function northUpShare(
  distance: number,
  radius: number,
  slantDeg: number,
  reading = false
): number {
  if (!(radius > 0) || !(distance > 0)) return 0;
  const near =
    1 -
    THREE.MathUtils.smoothstep(
      distance / radius,
      reading ? READING_NEAR_RADII : NEAR_RADII,
      reading ? READING_FAR_RADII : FAR_RADII
    );
  const clear =
    1 - THREE.MathUtils.smoothstep(Math.abs(slantDeg), KEEP_DEG, DROP_DEG);
  return near * clear;
}

const UP = new THREE.Vector3(0, 1, 0);
const turn = new THREE.Quaternion();
const identity = new THREE.Quaternion();

/** L'axe à mettre en haut, entre celui de la scène et le pôle nord du monde ; écrit dans `out`. */
export function northUpAxis(
  pole: THREE.Vector3,
  share: number,
  out: THREE.Vector3
): THREE.Vector3 {
  if (share <= 0) return out.copy(UP);
  if (share >= 1) return out.copy(pole);
  turn.setFromUnitVectors(UP, pole);
  return out.copy(UP).applyQuaternion(identity.identity().slerp(turn, share));
}

/** Fait avancer `axis` vers `wanted`, d'un angle au plus : changer de monde ne fait pas basculer l'image d'un coup. */
export function turnTowards(
  axis: THREE.Vector3,
  wanted: THREE.Vector3,
  maxRad: number
): THREE.Vector3 {
  const angle = axis.angleTo(wanted);
  if (angle <= maxRad) return axis.copy(wanted);
  turn.setFromUnitVectors(axis, wanted);
  return axis
    .applyQuaternion(identity.identity().slerp(turn, maxRad / angle))
    .normalize();
}
