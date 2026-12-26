/**
 * OÙ EST LE SOL D'UN MODÈLE DE FORME dans une direction donnée, depuis l'origine de son fichier (2026-12-26).
 *
 * Un lieu nommé se donne par une latitude et une longitude, sans altitude. Posé sur la sphère moyenne d'un corps irrégulier, son
 * nom flotte dans le vide ou s'enfonce : au col de Donaldjohanson, « Hadar Regio » s'écrivait à côté de l'astéroïde. Le rayon se
 * lit donc sur le maillage DESSINÉ, au point le plus éloigné que la direction traverse (un corps à deux lobes en a plusieurs).
 */
export function meshRadiusAlong(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | null,
  dx: number,
  dy: number,
  dz: number
): number | null {
  const corners = indices ? indices.length : positions.length / 3;
  let farthest = 0;
  for (let k = 0; k + 2 < corners; k += 3) {
    const a = 3 * (indices ? indices[k]! : k);
    const b = 3 * (indices ? indices[k + 1]! : k + 1);
    const c = 3 * (indices ? indices[k + 2]! : k + 2);
    const ax = positions[a]!;
    const ay = positions[a + 1]!;
    const az = positions[a + 2]!;
    const ux = positions[b]! - ax;
    const uy = positions[b + 1]! - ay;
    const uz = positions[b + 2]! - az;
    const vx = positions[c]! - ax;
    const vy = positions[c + 1]! - ay;
    const vz = positions[c + 2]! - az;
    // Möller et Trumbore, le rayon partant de l'origine.
    const px = dy * vz - dz * vy;
    const py = dz * vx - dx * vz;
    const pz = dx * vy - dy * vx;
    const det = ux * px + uy * py + uz * pz;
    if (det === 0) continue;
    const s = -(ax * px + ay * py + az * pz) / det;
    if (s < -EDGE || s > 1 + EDGE) continue;
    const qx = az * uy - ay * uz;
    const qy = ax * uz - az * ux;
    const qz = ay * ux - ax * uy;
    const t = (dx * qx + dy * qy + dz * qz) / det;
    if (t < -EDGE || s + t > 1 + EDGE) continue;
    const distance = (vx * qx + vy * qy + vz * qz) / det;
    if (distance > farthest) farthest = distance;
  }
  return farthest > 0 ? farthest : null;
}

/** Une direction qui passe par une arête ou un sommet touche ses triangles voisins : l'arrondi ne doit pas la perdre. */
const EDGE = 1e-6;
