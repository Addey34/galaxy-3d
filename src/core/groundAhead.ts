import * as THREE from 'three';

/**
 * LE SOL QU'ON REGARDE, plutôt que celui qu'on survole. Près du sol la visée se relève vers l'horizon
 * (`core/horizonTilt.ts`) : ce qui est à la verticale de la caméra passe alors sous le bas de l'image, et
 * charger des immeubles autour de ce point en met la moitié derrière soi.
 *
 * Rend le point visé, avancé depuis la verticale dans la direction du regard d'au plus `maxAhead` ; toutes
 * les longueurs sont dans l'unité de la scène. Le point rendu garde la distance au centre de la caméra :
 * seule sa direction compte (latitude, longitude).
 */
export function pointAhead(
  camera: THREE.Vector3,
  centre: THREE.Vector3,
  view: THREE.Vector3,
  altitude: number,
  maxAhead: number
): THREE.Vector3 {
  const out = camera.clone().sub(centre);
  const distance = out.length();
  if (!(distance > 0) || !(altitude > 0) || !(maxAhead > 0))
    return camera.clone();
  const up = out.clone().divideScalar(distance);
  const rise = view.dot(up);
  const along = view.clone().addScaledVector(up, -rise);
  const flat = along.length();
  if (flat < 1e-9) return camera.clone();
  // Au-dessus de l'horizon, le regard ne touche pas le sol : on s'arrête au plus loin permis.
  const reach = rise < 0 ? (altitude * flat) / -rise : maxAhead;
  return out
    .addScaledVector(along.divideScalar(flat), Math.min(reach, maxAhead))
    .add(centre);
}
