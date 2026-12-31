/**
 * L'OMBRE D'UNE LUNE SUR SA PLANÈTE (lot 34) : le petit disque noir qu'un télescope montre sur Jupiter.
 *
 * Tout se mesure en RAYONS DE LA PLANÈTE, depuis son centre, dans les axes de la scène. À 5 UA, une position du monde en simple
 * précision est fausse d'un millième de rayon et un angle de cinq centièmes de degré ne s'écrit plus par son cosinus : les distances
 * à l'axe de l'ombre, elles, restent justes. Le nuanceur (`components/celestial/moonShadows`) fait le même calcul par fragment.
 */
import { occultationFraction } from './discGeometry';

export interface ShadowPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Une lune : son centre et son rayon, en rayons de la planète. */
export interface ShadowMoon extends ShadowPoint {
  readonly radius: number;
}

/** Autant d'ombres à la fois. Les lunes galiléennes n'en font jamais plus de trois. */
export const MAX_MOON_SHADOWS = 4;

/** En dessous de ce rayon (en rayons de la planète), l'ombre n'est qu'une pénombre trop pâle pour se voir. */
export const MIN_SHADOWING_RADIUS = 1.5e-3;

/** Distance du point à la lune LE LONG de la direction du Soleil, et EN TRAVERS. */
function offsets(
  point: ShadowPoint,
  toSun: ShadowPoint,
  moon: ShadowPoint
): { along: number; across: number } {
  const x = moon.x - point.x;
  const y = moon.y - point.y;
  const z = moon.z - point.z;
  const along = x * toSun.x + y * toSun.y + z * toSun.z;
  return {
    along,
    across: Math.hypot(
      x - along * toSun.x,
      y - along * toSun.y,
      z - along * toSun.z
    ),
  };
}

const CENTRE: ShadowPoint = { x: 0, y: 0, z: 0 };

/** La part de Soleil (0 à 1) qui reste en ce point. `sunAngle` : le rayon apparent du Soleil, en radians. */
export function sunlightThroughMoons(
  point: ShadowPoint,
  toSun: ShadowPoint,
  sunAngle: number,
  moons: readonly ShadowMoon[]
): number {
  let light = 1;
  for (const moon of moons) {
    const { along, across } = offsets(point, toSun, moon);
    if (along > 0)
      light *= 1 - occultationFraction(along * sunAngle, moon.radius, across);
  }
  return light;
}

/** Les lunes dont l'ombre ou la pénombre touche la planète, la plus grosse d'abord. */
export function shadowingMoons<T extends ShadowMoon>(
  toSun: ShadowPoint,
  sunAngle: number,
  moons: readonly T[]
): T[] {
  return moons
    .filter((moon) => {
      if (moon.radius < MIN_SHADOWING_RADIUS) return false;
      const { along, across } = offsets(CENTRE, toSun, moon);
      return along > 0 && across < 1 + moon.radius + along * sunAngle;
    })
    .sort((a, b) => b.radius - a.radius)
    .slice(0, MAX_MOON_SHADOWS);
}

/** Un passage d'ombre : ses bornes (ms UTC) et les lunes en cause à son milieu. */
export interface ShadowPassage {
  readonly start: number;
  readonly end: number;
  readonly middle: number;
}

/** Une ombre de Io dure deux heures, celle d'une lune plus proche une heure : rien ne passe entre deux pas. */
const SEARCH_STEP_MS = 20 * 60_000;

/**
 * Le prochain passage qui COMMENCE après `from`, ou `null` s'il n'y en a pas avant `limitMs`. `any(ms)` dit si une ombre est sur la
 * planète. Une ombre déjà là est laissée finir : on ne la propose pas comme la prochaine.
 */
export function nextShadowPassage(
  from: number,
  limitMs: number,
  any: (ms: number) => boolean
): ShadowPassage | null {
  const edge = (outside: number, inside: number): number => {
    let [a, b] = [outside, inside];
    while (Math.abs(b - a) > 30_000) {
      const mid = (a + b) / 2;
      if (any(mid) === any(outside)) a = mid;
      else b = mid;
    }
    return b;
  };
  let at = from;
  const last = from + limitMs;
  while (at < last && any(at)) at += SEARCH_STEP_MS;
  while (at < last && !any(at)) at += SEARCH_STEP_MS;
  if (at >= last) return null;
  const start = edge(at - SEARCH_STEP_MS, at);
  let end = at;
  while (any(end)) end += SEARCH_STEP_MS;
  end = edge(end, end - SEARCH_STEP_MS);
  return { start, end, middle: (start + end) / 2 };
}
