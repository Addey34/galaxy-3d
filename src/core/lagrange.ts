/**
 * LES CINQ POINTS DE LAGRANGE d'une planète et du Soleil (lot 36) : les endroits où un petit objet garde sa place par rapport aux deux.
 * Problème restreint à trois corps, à la distance du moment : L1, L2 et L3 sont les racines de l'équilibre sur la ligne
 * Soleil-planète, L4 et L5 les sommets de deux triangles équilatéraux, L4 en avance sur la planète et L5 en retard. Pur.
 */
import * as THREE from 'three';

export type LagrangePoint = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

/** Accélération nette sur la ligne, en unités de la distance Soleil-planète, à `x` du centre de masse (Soleil en −mu). */
function pull(x: number, mu: number): number {
  const sun = x + mu;
  const planet = x - 1 + mu;
  return (
    x -
    ((1 - mu) * Math.sign(sun)) / (sun * sun) -
    (mu * Math.sign(planet)) / (planet * planet)
  );
}

/** Distance au Soleil d'un point aligné, en parts de la distance Soleil-planète (négative pour L3, de l'autre côté). */
export function collinearShare(
  point: 'L1' | 'L2' | 'L3',
  massRatio: number
): number {
  const mu = massRatio;
  const planet = 1 - mu;
  const edge = 1e-9;
  let [low, high] =
    point === 'L1'
      ? [0.5, planet - edge]
      : point === 'L2'
        ? [planet + edge, 1.5]
        : [-1.5, -0.5];
  // `pull` croît sur chacun des trois intervalles : une dichotomie suffit et ne diverge jamais.
  for (let i = 0; i < 80; i++) {
    const middle = (low + high) / 2;
    if (pull(middle, mu) > 0) high = middle;
    else low = middle;
  }
  return (low + high) / 2 + mu;
}

const normal = new THREE.Vector3();

/** Position du point, dans le repère de `planet` et `velocity` (Soleil à l'origine), écrite dans `out`. */
export function lagrangePosition(
  out: THREE.Vector3,
  point: LagrangePoint,
  planet: THREE.Vector3,
  velocity: THREE.Vector3,
  massRatio: number
): THREE.Vector3 {
  if (point === 'L4' || point === 'L5') {
    normal.crossVectors(planet, velocity).normalize();
    return out
      .copy(planet)
      .applyAxisAngle(normal, ((point === 'L4' ? 1 : -1) * Math.PI) / 3);
  }
  return out.copy(planet).multiplyScalar(collinearShare(point, massRatio));
}
