/**
 * Géométrie pure de l'inspection d'un engin (GAL-OBJECT-IMMERSION-001) : distance de cadrage et
 * pas de la caméra autour du modèle. Sans DOM, sans three : testé en maths pures.
 */

/**
 * Rapport entre le champ visé et la sphère englobante. Inférieur à 1 À DESSEIN : la sphère est celle de la
 * boîte (demi-diagonale), plus grande que le modèle (mesuré : 0,45 à 0,6 du rayon pour les engins longs et
 * minces), et son plein cadrage laissait l'engin à un tiers de l'écran.
 */
export const FIT_MARGIN = 0.8;

/**
 * Distance à laquelle une sphère de rayon `radius` tient entière dans le champ vertical `fovDeg`
 * d'une caméra d'allure `aspect`, la plus étroite des deux directions faisant foi (un téléphone en
 * portrait est limité par sa largeur).
 */
export function fitDistance(
  radius: number,
  fovDeg: number,
  aspect: number
): number {
  const vertical = (fovDeg * Math.PI) / 360;
  const horizontal = Math.atan(Math.tan(vertical) * Math.max(aspect, 0.05));
  return (radius * FIT_MARGIN) / Math.sin(Math.min(vertical, horizontal));
}

export interface Pose {
  /** Azimut (rad, tout réel). */
  azimuth: number;
  /** Angle polaire depuis l'axe vertical, borné à ]0, π[. */
  polar: number;
  distance: number;
}

const POLAR_EPS = 0.05;

/** Tourne la pose : l'azimut est libre, le pôle est bloqué avant de se retourner. */
export function turn(pose: Pose, dAzimuth: number, dPolar: number): Pose {
  return {
    ...pose,
    azimuth: pose.azimuth + dAzimuth,
    polar: Math.min(
      Math.PI - POLAR_EPS,
      Math.max(POLAR_EPS, pose.polar + dPolar)
    ),
  };
}

/** Multiplie la distance par `factor`, bornée à l'intervalle donné. */
export function zoom(
  pose: Pose,
  factor: number,
  min: number,
  max: number
): Pose {
  return {
    ...pose,
    distance: Math.min(max, Math.max(min, pose.distance * factor)),
  };
}

/** Une fenêtre de l'écran, en fractions de sa largeur (gauche, droite) et de sa hauteur (haut, bas). */
export interface FreeWindow {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const FULL_WINDOW: FreeWindow = { left: 0, top: 0, right: 1, bottom: 1 };

/** Un rectangle en pixels d'écran (`getBoundingClientRect`). */
export interface PixelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Plus petite fraction de l'écran qu'on accepte comme fenêtre libre : en deçà, l'écran entier (jamais un modèle de la taille d'un timbre). */
export const MIN_FREE_FRACTION = 0.3;

/**
 * La fenêtre que le volet d'informations laisse libre. `side` : le volet (un volet à droite sur grand écran, une
 * feuille en bas sur téléphone : il est à droite quand son bord gauche passe le tiers de la largeur) ; `topInset` et
 * `bottomInset` : les bandes du haut (titre, boutons) et du bas (aide), en pixels. `gap` : l'air laissé contre le volet.
 */
export function freeWindow(
  viewport: { width: number; height: number },
  side: PixelBox | null,
  topInset: number,
  bottomInset: number,
  gap = 8
): FreeWindow {
  const w = Math.max(viewport.width, 1);
  const h = Math.max(viewport.height, 1);
  const left = 0;
  let right = w;
  const top = Math.max(topInset, 0);
  let bottom = h - Math.max(bottomInset, 0);
  if (side) {
    if (side.left > w * 0.35) right = Math.min(right, side.left - gap);
    else bottom = Math.min(bottom, side.top - gap);
  }
  if (
    right - left < w * MIN_FREE_FRACTION ||
    bottom - top < h * MIN_FREE_FRACTION
  )
    return FULL_WINDOW;
  return { left: left / w, top: top / h, right: right / w, bottom: bottom / h };
}

/** Décalage du centre de l'image (fractions de la largeur et de la hauteur) pour centrer l'engin dans la fenêtre libre. */
export function lensShift(free: FreeWindow): { x: number; y: number } {
  return {
    x: (free.left + free.right) / 2 - 0.5,
    y: (free.top + free.bottom) / 2 - 0.5,
  };
}

/** Direction (du modèle vers la caméra) de la vue de départ de l'inspection : `ui/craftInspector` et le cadrage la partagent. */
export const HOME_DIRECTION: readonly [number, number, number] = [
  0.55, 0.32, 1,
];

/** Marge laissée de chaque côté par le cadrage serré (fraction du demi-champ) : le modèle n'affleure jamais le bord. */
export const TIGHT_FIT_PAD = 0.06;

/**
 * CADRAGE SERRÉ (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : la plus petite distance à laquelle TOUS les sommets du modèle
 * tiennent dans le champ, vus depuis `direction` (la caméra regarde l'origine). Le cadrage par la sphère englobante
 * (`fitDistance`, marge 0,8) rogne les engins qui remplissent leur sphère : l'ISS perdait les extrémités de ses
 * panneaux au bas de l'écran dans la vue de départ (mesuré en navigateur), alors que Rosetta, longue et mince, y
 * restait loin des bords. Exact, sans itération : pour un sommet `p` de coordonnées caméra (x droite, y haut,
 * profondeur d - p·dir), il tient si |x| <= (1 - pad) * tan(demi-champ) * (d - p·dir), d'où une borne
 * inférieure sur d par sommet et par axe ; le maximum de ces bornes est la distance cherchée.
 *
 * `free` : la part de l'écran que rien ne recouvre (le volet d'informations en couvre une), en fractions ; l'engin y est
 * centré (`lensShift`) et cadré dans CETTE fenêtre, pas dans l'écran.
 *
 * `positions` : x, y, z à plat (le repère du modèle déjà normalisé). Aucun sommet : `fitDistance` sur `fallbackRadius`.
 */
export function fitDistanceToPoints(
  positions: ArrayLike<number>,
  direction: readonly [number, number, number],
  fovDeg: number,
  aspect: number,
  fallbackRadius: number,
  free: FreeWindow = FULL_WINDOW,
  pad: number = TIGHT_FIT_PAD
): number {
  const count = Math.floor(positions.length / 3);
  const freeWidth = Math.max(free.right - free.left, 0.05);
  const freeHeight = Math.max(free.bottom - free.top, 0.05);
  if (count === 0)
    return fitDistance(
      fallbackRadius,
      fovDeg,
      Math.max(aspect, 0.05) * (freeWidth / freeHeight)
    );
  const length = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const dx = direction[0] / length;
  const dy = direction[1] / length;
  const dz = direction[2] / length;
  // Base de la caméra : droite = haut monde x direction, haut = direction x droite (le haut monde est +Y).
  let rx = dz;
  const ry = 0;
  let rz = -dx;
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-9) {
    // Vue depuis un pôle : droite = +X.
    rx = 1;
    rz = 0;
  } else {
    rx /= rl;
    rz /= rl;
  }
  const ux = dy * rz - dz * ry;
  const uy = dz * rx - dx * rz;
  const uz = dx * ry - dy * rx;
  // Le modèle est centré dans la fenêtre libre (`lensShift`) : son demi-champ est celui de la fenêtre, pas de l'écran.
  const tanV = Math.tan((fovDeg * Math.PI) / 360) * (1 - pad) * freeHeight;
  const tanH =
    Math.tan((fovDeg * Math.PI) / 360) *
    (1 - pad) *
    Math.max(aspect, 0.05) *
    freeWidth;
  let distance = 0;
  for (let i = 0; i < count; i += 1) {
    const px = positions[i * 3]!;
    const py = positions[i * 3 + 1]!;
    const pz = positions[i * 3 + 2]!;
    const along = px * dx + py * dy + pz * dz;
    const x = Math.abs(px * rx + py * ry + pz * rz);
    const y = Math.abs(px * ux + py * uy + pz * uz);
    const need = along + Math.max(x / tanH, y / tanV);
    if (need > distance) distance = need;
  }
  return distance;
}
