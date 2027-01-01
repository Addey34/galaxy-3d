/**
 * UNE PLANÈTE DEVANT LE SOLEIL (lot 65) : où elle est sur le disque, à quels instants elle le touche, et de combien la vue change d'un lieu
 * à l'autre. Module pur : il reçoit des positions, il ne sait pas d'où elles viennent (`config/sunTransits` les lit dans astronomy-engine).
 *
 * Le disque se dessine comme les astronomes l'impriment : le nord du monde d'où l'on regarde en haut, l'est à GAUCHE (on lève les yeux vers
 * le ciel, on ne se penche pas sur une carte). L'unité est le rayon du Soleil tel qu'on le voit.
 *
 * LA LUMIÈRE MET DU TEMPS : la planète est montrée là où elle était quand sa lumière, ou plutôt son ombre, est partie. Sans cela Vénus
 * passerait cinq minutes trop tôt.
 */
import type { V3 } from './groundSky';

export const AU_KM = 149_597_870.7;
/** La lumière parcourt une unité astronomique en 499 s. */
const LIGHT_MS_PER_AU = 499_004.784;
const RAD = Math.PI / 180;
const HOUR = 3_600_000;

const length = (v: V3): number => Math.hypot(v.x, v.y, v.z);
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const scaled = (v: V3, k: number): V3 => ({
  x: v.x * k,
  y: v.y * k,
  z: v.z * k,
});
const minus = (a: V3, b: V3): V3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const plus = (a: V3, b: V3): V3 => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

/** Ce qu'il faut savoir d'un passage pour le calculer ; les positions sont en unités astronomiques depuis le Soleil. */
export interface TransitSky {
  /** Le centre du monde d'où l'on regarde. */
  viewer(ms: number): V3;
  planet(ms: number): V3;
  /** L'axe nord et le méridien origine du monde d'où l'on regarde, unitaires. */
  axes(ms: number): { readonly pole: V3; readonly meridian: V3 };
  readonly sunKm: number;
  readonly planetKm: number;
  /** Le rayon à l'équateur et l'aplatissement du monde d'où l'on regarde. */
  readonly groundKm: number;
  readonly flattening: number;
}

export interface GroundPoint {
  readonly lat: number;
  /** Longitude EST, en degrés. */
  readonly lon: number;
}

/** La place d'un lieu depuis le centre de son monde, en kilomètres, et sa verticale. */
export function groundOffset(
  sky: TransitSky,
  ms: number,
  { lat, lon }: GroundPoint
): { km: V3; up: V3 } {
  const { pole, meridian } = sky.axes(ms);
  const quarter = cross(pole, meridian);
  const [s, c] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  const out = plus(
    scaled(meridian, Math.cos(lon * RAD)),
    scaled(quarter, Math.sin(lon * RAD))
  );
  const b = (1 - sky.flattening) ** 2;
  const n = sky.groundKm / Math.sqrt(c * c + b * s * s);
  return {
    km: plus(scaled(out, n * c), scaled(pole, n * b * s)),
    up: plus(scaled(out, c), scaled(pole, s)),
  };
}

export interface DiskView {
  /** La place de la planète sur le disque, en rayons du Soleil : x vers la DROITE (l'ouest du ciel), y vers le haut (le nord). */
  readonly x: number;
  readonly y: number;
  /** La taille de la planète, en rayons du Soleil. */
  readonly size: number;
  /** La largeur du Soleil, en degrés. */
  readonly sunDeg: number;
  /** L'écart entre les deux centres, en rayons du Soleil. */
  readonly gap: number;
}

/**
 * Le disque vu d'un lieu, ou du centre du monde si `place` est nul. `auKm` : la longueur de l'unité astronomique. Kepler donne les distances
 * RELATIVES des planètes ; changer cette longueur ne change que l'effet du lieu d'où l'on regarde, et c'est ainsi qu'on l'a mesurée.
 */
export function diskView(
  sky: TransitSky,
  ms: number,
  place: GroundPoint | null,
  auKm = AU_KM
): DiskView {
  let eye = sky.viewer(ms);
  if (place) eye = plus(eye, scaled(groundOffset(sky, ms, place).km, 1 / auKm));
  const toSun = scaled(eye, -1);
  let toPlanet = minus(sky.planet(ms), eye);
  for (let i = 0; i < 2; i++)
    toPlanet = minus(sky.planet(ms - length(toPlanet) * LIGHT_MS_PER_AU), eye);
  const { right, top } = diskAxes(toSun, sky.axes(ms).pole);
  const far = length(toSun);
  const sunAngle = Math.asin(sky.sunKm / AU_KM / far);
  const depth = dot(toPlanet, toSun) / far;
  const k = 1 / depth / Math.tan(sunAngle);
  const x = dot(toPlanet, right) * k;
  const y = dot(toPlanet, top) * k;
  return {
    x,
    y,
    size: Math.asin(sky.planetKm / AU_KM / length(toPlanet)) / sunAngle,
    sunDeg: (2 * sunAngle) / RAD,
    // Derrière le Soleil, la planète est alignée elle aussi : ce n'est pas un passage.
    gap: depth > 0 && depth < far ? Math.hypot(x, y) : Infinity,
  };
}

/** La droite et le haut de l'image du Soleil : le nord en haut, l'est à gauche. */
export function diskAxes(toSun: V3, pole: V3): { right: V3; top: V3 } {
  const look = scaled(toSun, 1 / length(toSun));
  const right = cross(look, pole);
  const unit = scaled(right, 1 / length(right));
  return { right: unit, top: cross(unit, look) };
}

/** Vers où est le haut du ciel sur l'image du Soleil, et la hauteur du Soleil au-dessus de l'horizon, en degrés. */
export function sunFrom(
  sky: TransitSky,
  ms: number,
  place: GroundPoint
): { altDeg: number; x: number; y: number } {
  const { up } = groundOffset(sky, ms, place);
  const toSun = scaled(sky.viewer(ms), -1);
  const { right, top } = diskAxes(toSun, sky.axes(ms).pole);
  const [x, y] = [dot(up, right), dot(up, top)];
  const size = Math.hypot(x, y) || 1;
  return {
    altDeg: Math.asin(dot(up, toSun) / length(toSun)) / RAD,
    x: x / size,
    y: y / size,
  };
}

/** Les quatre contacts et le milieu, en millisecondes. Un contact est nul quand il n'a pas lieu depuis ce lieu. */
export interface Contacts {
  /** La planète touche le bord par dehors. */
  readonly first: number | null;
  /** Elle est tout entière sur le Soleil. */
  readonly second: number | null;
  /** Le milieu du passage : la planète au plus près du centre. */
  readonly middle: number;
  /** Elle touche l'autre bord par dedans. */
  readonly third: number | null;
  /** Elle quitte le Soleil. */
  readonly fourth: number | null;
}

/** Les contacts d'un passage dont on connaît l'heure à une heure près. À la seconde. */
export function contactsOf(
  sky: TransitSky,
  aroundMs: number,
  place: GroundPoint | null,
  auKm = AU_KM
): Contacts {
  const gap = (ms: number): number => diskView(sky, ms, place, auKm).gap;
  let low = aroundMs - 2 * HOUR;
  let high = aroundMs + 2 * HOUR;
  while (high - low > 4_000) {
    const third = (high - low) / 3;
    if (gap(low + third) < gap(high - third)) high -= third;
    else low += third;
  }
  const middle = (low + high) / 2;
  const find = (sign: 1 | -1, inside: boolean): number | null => {
    const beyond = (ms: number): number => {
      const view = diskView(sky, ms, place, auKm);
      return view.gap - 1 - (inside ? -view.size : view.size);
    };
    if (beyond(middle) >= 0) return null;
    let near = middle;
    let far = middle + sign * 5 * HOUR;
    while (Math.abs(far - near) > 250) {
      const half = (near + far) / 2;
      if (beyond(half) < 0) near = half;
      else far = half;
    }
    return (near + far) / 2;
  };
  return {
    first: find(-1, false),
    second: find(-1, true),
    middle,
    third: find(1, true),
    fourth: find(1, false),
  };
}

/** La durée du passage, en secondes : d'un bord à l'autre (`whole`), ou la planète tout entière sur le Soleil (`inside`). */
export function transitSeconds(
  { first, second, third, fourth }: Contacts,
  which: 'whole' | 'inside'
): number | null {
  const [from, to] = which === 'whole' ? [first, fourth] : [second, third];
  return from === null || to === null ? null : (to - from) / 1000;
}

/**
 * L'écart de durée entre deux lieux selon la longueur de l'unité astronomique : le calcul exact en trois longueurs, une parabole entre elles.
 * C'est la mesure de 1769 : plus le Soleil est loin, moins les deux lieux voient la planète à deux endroits.
 */
export function durationGap(
  sky: TransitSky,
  aroundMs: number,
  places: readonly [GroundPoint, GroundPoint],
  which: 'whole' | 'inside'
): (auKm: number) => number {
  const seconds = (auKm: number): number => {
    const [a, b] = places.map((place) =>
      transitSeconds(contactsOf(sky, aroundMs, place, auKm), which)
    );
    return (a ?? 0) - (b ?? 0);
  };
  const nodes = [100e6, AU_KM, 300e6].map(
    (au) => [1 / au, seconds(au)] as const
  );
  return (auKm) => {
    const at = 1 / auKm;
    return nodes.reduce(
      (sum, [x, y], i) =>
        sum +
        nodes.reduce(
          (part, [other], j) =>
            i === j ? part : (part * (at - other)) / (x - other),
          y
        ),
      0
    );
  };
}

/** L'unité astronomique qui rend cet écart, en kilomètres : plus elle est grande, plus l'écart est petit. */
export function auFromGap(
  gapAt: (auKm: number) => number,
  seconds: number
): number {
  let low = 100e6;
  let high = 250e6;
  while (high - low > 1e4) {
    const mid = (low + high) / 2;
    if (gapAt(mid) > seconds) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}
