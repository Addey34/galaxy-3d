/**
 * GÉOMÉTRIE DE DEUX DISQUES CÉLESTES (extraction pure de `core/eclipse.ts`, GAL-SCIENCE-LAB-002).
 *
 * Rayon angulaire d'une sphère vue d'une distance, fraction occultée d'un disque par un autre, profondeur
 * dans l'ombre. Ces trois fonctions n'ont besoin ni de Three.js ni du DOM ; elles vivaient dans `eclipse.ts`
 * (qui importe Three) et le laboratoire ne doit pas embarquer le moteur de rendu pour une formule. Le
 * comportement est celui d'avant l'extraction, octet pour octet (`eclipse.test.ts` et `discGeometry.test.ts`) ;
 * `eclipse.ts` les importe d'ici et le shader GLSL de `config/layerConfig.ts` en reste la traduction.
 *
 * Tout est en radians. Les disques sont traités comme des disques plats vus du centre d'observation : la
 * fraction occultée est l'aire de recouvrement divisée par l'aire du disque lumineux (le Soleil).
 */
const EPSILON = 1e-9;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Rayon angulaire (rad) d'une sphère de rayon `radius` vue à `distance` : asin(R / d). */
export function angularRadius(radius: number, distance: number): number {
  if (radius <= 0 || distance <= EPSILON) return 0;
  return Math.asin(Math.min(1, radius / distance));
}

/**
 * Fraction (0 à 1) du disque de rayon angulaire `sunAngularRadius` cachée par un disque de rayon
 * `occluderAngularRadius`, leurs centres étant séparés de `separation`. Disque occultant plus grand et
 * recouvrant : 1 ; disque plus petit entièrement dedans (éclipse annulaire) : (occ / sun)².
 */
export function occultationFraction(
  sunAngularRadius: number,
  occluderAngularRadius: number,
  separation: number
): number {
  const sun = sunAngularRadius;
  const occ = occluderAngularRadius;
  if (sun <= 0 || occ <= 0 || separation >= sun + occ) return 0;
  if (separation <= Math.abs(sun - occ)) {
    return occ >= sun ? 1 : (occ * occ) / (sun * sun);
  }

  const sunTerm = Math.acos(
    clamp(
      (separation * separation + sun * sun - occ * occ) /
        (2 * separation * sun),
      -1,
      1
    )
  );
  const occTerm = Math.acos(
    clamp(
      (separation * separation + occ * occ - sun * sun) /
        (2 * separation * occ),
      -1,
      1
    )
  );
  const lens = Math.sqrt(
    Math.max(
      0,
      (-separation + sun + occ) *
        (separation + sun - occ) *
        (separation - sun + occ) *
        (separation + sun + occ)
    )
  );
  const overlapArea = sun * sun * sunTerm + occ * occ * occTerm - lens / 2;
  return clamp(overlapArea / (Math.PI * sun * sun), 0, 1);
}

/**
 * Profondeur dans l'ombre (0 au bord de l'ombre, 1 sur l'axe). L'ombre proprement dite existe tant que la
 * séparation reste sous `occulteur − Soleil` (en rayons angulaires) ; la profondeur est la part parcourue
 * vers l'axe. Un occulteur plus petit que le Soleil n'a pas d'ombre : 0.
 */
export function umbralDepth(
  sunAngularRadius: number,
  occluderAngularRadius: number,
  separation: number
): number {
  const umbra = occluderAngularRadius - sunAngularRadius;
  if (umbra <= EPSILON) return 0;
  return clamp(1 - separation / umbra, 0, 1);
}
