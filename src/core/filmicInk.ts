/**
 * LA COULEUR À DONNER POUR EN VOIR UNE AUTRE (lot 73). Le rendu passe toute la scène par la courbe « ACES » de Three.js, qui éclaircit et délave :
 * une carte posée sur un globe ne montrait plus les couleurs de sa légende. On remonte la courbe : ce qui en sort est la couleur voulue, autant
 * que l'écran le permet.
 */
import * as THREE from 'three';

// Les deux matrices et la courbe de `tonemapping_pars_fragment` (Stephen Hill), par lignes.
const INTO = new THREE.Matrix3(
  0.59719,
  0.35458,
  0.04823,
  0.076,
  0.90834,
  0.01566,
  0.0284,
  0.13383,
  0.83777
);
const OUT = new THREE.Matrix3(
  1.60475,
  -0.53108,
  -0.07367,
  -0.10208,
  1.10813,
  -0.00605,
  -0.00327,
  -0.07276,
  1.07602
);
const [A, B, C, D, E] = [0.0245786, 0.000090537, 0.983729, 0.432951, 0.238081];
const OUT_BACK = OUT.clone().invert();
const INTO_BACK = INTO.clone().invert();

/** Ce que le rendu fait d'une couleur linéaire. */
export function filmic(ink: THREE.Color, exposure: number): THREE.Color {
  const v = new THREE.Vector3(ink.r, ink.g, ink.b)
    .multiplyScalar(exposure / 0.6)
    .applyMatrix3(INTO);
  const fit = (x: number): number => (x * (x + A) - B) / (x * (C * x + D) + E);
  v.set(fit(v.x), fit(v.y), fit(v.z)).applyMatrix3(OUT).clampScalar(0, 1);
  return new THREE.Color(v.x, v.y, v.z);
}

/** La couleur linéaire que le rendu changera en `wanted`. */
export function beforeFilmic(
  wanted: THREE.Color,
  exposure: number
): THREE.Color {
  const v = new THREE.Vector3(wanted.r, wanted.g, wanted.b).applyMatrix3(
    OUT_BACK
  );
  // y = (x² + Ax − B) / (Cx² + Dx + E), résolu pour x ; la courbe plafonne un peu au-dessus de 1.
  const back = (y: number): number => {
    const top = Math.min(0.98, Math.max(0, y));
    const a = 1 - C * top;
    const b = A - D * top;
    return (-b + Math.sqrt(b * b + 4 * a * (B + E * top))) / (2 * a);
  };
  v.set(back(v.x), back(v.y), back(v.z))
    .applyMatrix3(INTO_BACK)
    .multiplyScalar(0.6 / exposure);
  return new THREE.Color(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z));
}
