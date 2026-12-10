/**
 * GÉODÉSIE D'UNE MESURE SUR LA SURFACE — module pur, testé, sans Three.js (GAL-SURFACE-SCIENCE-001).
 *
 * Ce module ne connaît ni les tuiles ni l'écran : il répond à « quelle distance entre deux points
 * d'une surface de référence » et « où sont les points intermédiaires ». Repère GÉOGRAPHIQUE
 * classique (x vers le méridien origine, y vers 90° Est, z vers le pôle nord), indépendant du repère
 * local de la scène : la correspondance est confrontée par un test à `core/ellipsoid`.
 *
 * LATITUDE PLANÉTOCENTRIQUE, comme toute l'application : une latitude et une longitude désignent une
 * DIRECTION depuis le centre du corps (`core/ellipsoid`, en-tête). Le chemin entre deux points est le
 * GRAND CERCLE DE CES DIRECTIONS, projeté sur la surface de référence ; ce n'est pas exactement la
 * géodésique d'un ellipsoïde, et l'écart n'est pas caché : `referenceDistanceKm` le calcule sur la
 * figure, et le résultat porte l'aplatissement (`formFlattening`) pour que l'écran le dise.
 */

export interface GeoPoint {
  latitudeDeg: number;
  longitudeDeg: number;
}

/** Trois demi-axes en km : `a` vers le méridien origine, `b` vers 90° Est, `c` vers le pôle nord. */
export type Radii = readonly [number, number, number];

type Vec3 = readonly [number, number, number];

const RAD = Math.PI / 180;

/** Direction unitaire d'un point. */
export function directionOf(point: GeoPoint): Vec3 {
  const lat = point.latitudeDeg * RAD;
  const lon = point.longitudeDeg * RAD;
  const cosLat = Math.cos(lat);
  return [cosLat * Math.cos(lon), cosLat * Math.sin(lon), Math.sin(lat)];
}

/** Latitude / longitude (degrés, longitude dans ]−180, 180]) d'une direction, pas forcément unitaire. */
export function pointOfDirection(v: Vec3): GeoPoint {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return {
    latitudeDeg: Math.asin(Math.max(-1, Math.min(1, v[2] / length))) / RAD,
    longitudeDeg: Math.atan2(v[1], v[0]) / RAD,
  };
}

const dot = (p: Vec3, q: Vec3): number =>
  p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];

/**
 * Angle au centre entre deux points, en radians. `atan2(|p × q|, p · q)` : exact aux petites
 * distances comme près de l'antipode, là où `acos` du produit scalaire perd tous ses chiffres.
 */
export function centralAngle(a: GeoPoint, b: GeoPoint): number {
  const p = directionOf(a);
  const q = directionOf(b);
  const c = cross(p, q);
  return Math.atan2(Math.hypot(c[0], c[1], c[2]), dot(p, q));
}

/** Distance sur une SPHÈRE de rayon `radiusKm` (grand cercle). */
export function sphereDistanceKm(
  a: GeoPoint,
  b: GeoPoint,
  radiusKm: number
): number {
  return centralAngle(a, b) * radiusKm;
}

/**
 * Point à la fraction `t` (0 à 1) du grand cercle de `a` vers `b`, ou `null` si les deux points sont
 * antipodaux (le grand cercle n'est alors pas défini : il y en a une infinité).
 */
export function pointAlong(
  a: GeoPoint,
  b: GeoPoint,
  t: number
): GeoPoint | null {
  const p = directionOf(a);
  const q = directionOf(b);
  const angle = centralAngle(a, b);
  if (Math.PI - angle < 1e-9) return null;
  if (angle < 1e-12) return { ...a };
  const s = Math.sin(angle);
  const wa = Math.sin((1 - t) * angle) / s;
  const wb = Math.sin(t * angle) / s;
  return pointOfDirection([
    wa * p[0] + wb * q[0],
    wa * p[1] + wb * q[1],
    wa * p[2] + wb * q[2],
  ]);
}

/**
 * Rayon de l'ellipsoïde dans la direction d'un point, en km. Pour une sphère (`radii` nul) : `datumKm`.
 * C'est la formule de `core/ellipsoid.figureRadius`, écrite dans le repère géographique.
 */
export function referenceRadiusKm(
  point: GeoPoint,
  radii: Radii | null,
  datumKm: number
): number {
  if (!radii) return datumKm;
  const [x, y, z] = directionOf(point);
  return (
    1 /
    Math.sqrt((x / radii[0]) ** 2 + (y / radii[1]) ** 2 + (z / radii[2]) ** 2)
  );
}

/** Position 3D (km, repère géographique) d'un point à un rayon donné. */
export function positionKm(point: GeoPoint, radiusKm: number): Vec3 {
  const d = directionOf(point);
  return [d[0] * radiusKm, d[1] * radiusKm, d[2] * radiusKm];
}

/** Distance en ligne droite entre deux positions 3D, en km. */
export function straightLineKm(p: Vec3, q: Vec3): number {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Nombre de segments de l'intégration sur une figure : indépendant du nombre d'échantillons du profil. */
const FIGURE_SEGMENTS = 720;

/**
 * Distance entre deux points le long du grand cercle projeté sur la SURFACE DE RÉFÉRENCE, en km.
 *
 *  - sphère : l'arc exact, `angle × datumKm` ;
 *  - ellipsoïde : la longueur de la ligne brisée de 720 segments posée sur la figure, qui converge vers
 *    la longueur du chemin (écart relatif de l'ordre de 1e-7 aux distances d'un quart de méridien) ;
 *    `segments` règle cette finesse (un profil l'abaisse entre deux échantillons voisins).
 *
 * `null` si les deux points sont antipodaux.
 */
export function referenceDistanceKm(
  a: GeoPoint,
  b: GeoPoint,
  radii: Radii | null,
  datumKm: number,
  segments: number = FIGURE_SEGMENTS
): number | null {
  const angle = centralAngle(a, b);
  if (Math.PI - angle < 1e-9) return null;
  if (!radii) return angle * datumKm;
  let total = 0;
  let previous = positionKm(a, referenceRadiusKm(a, radii, datumKm));
  for (let i = 1; i <= segments; i += 1) {
    const point = pointAlong(a, b, i / segments);
    if (!point) return null;
    const next = positionKm(point, referenceRadiusKm(point, radii, datumKm));
    total += straightLineKm(previous, next);
    previous = next;
  }
  return total;
}

/** Aplatissement d'une figure, (a − c) / a, ou 0 pour une sphère. */
export function flatteningOf(radii: Radii | null): number {
  if (!radii) return 0;
  const longest = Math.max(radii[0], radii[1]);
  return (longest - radii[2]) / longest;
}
