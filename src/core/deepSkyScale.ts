/**
 * L'ÉCHELLE APPARENTE D'UN OBJET DU CIEL PROFOND (GAL-PARALLEL-ACCELERATION-001, axe C). Pur.
 *
 * Le catalogue (`deepsky.json`, OpenNGC) donne le grand axe apparent en minutes d'arc et rien d'autre
 * (ni distance ni taille réelle) : la seule comparaison HONNÊTE est angulaire. Le diamètre apparent
 * MOYEN de la Lune sert d'étalon : 3 474,8 km (rayon moyen 1 737,4 km) vu à 384 400 km (demi-grand axe
 * de l'orbite lunaire) est 2 atan(1 737,4 / 384 400) = 31,08 minutes d'arc. Il varie de ±7 % selon
 * la distance de la Lune ; la comparaison dit « moyen ».
 */
export const MOON_MEAN_RADIUS_KM = 1737.4;
export const MOON_MEAN_DISTANCE_KM = 384_400;
const ARCMIN_PER_RAD = (180 / Math.PI) * 60;
export const MOON_MEAN_APPARENT_ARCMIN =
  2 * Math.atan(MOON_MEAN_RADIUS_KM / MOON_MEAN_DISTANCE_KM) * ARCMIN_PER_RAD;

/** Combien de diamètres lunaires moyens tiennent dans le grand axe, ou null sans taille publiée. */
export function moonsAcross(majorAxisArcmin: number | null): number | null {
  if (majorAxisArcmin === null || !(majorAxisArcmin > 0)) return null;
  return majorAxisArcmin / MOON_MEAN_APPARENT_ARCMIN;
}

/**
 * Le champ de vue (degrés) qui cadre l'objet avec une marge : le grand axe occupe `fill` du côté court
 * de l'image. Sert à un zoom optique (FOV seul, jamais une taille de scène). Borné aux limites du zoom.
 */
export function fovToFrameDeg(
  majorAxisArcmin: number,
  aspect: number,
  fill = 0.6,
  limits: { min: number; max: number } = { min: 0.5, max: 75 }
): number {
  const shortSideRatio = Math.min(1, aspect);
  // Le FOV vertical est le côté court quand aspect >= 1 ; sinon c'est le côté court horizontal.
  const verticalFov = majorAxisArcmin / 60 / fill / shortSideRatio;
  return Math.max(limits.min, Math.min(limits.max, verticalFov));
}
