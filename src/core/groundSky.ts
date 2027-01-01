/**
 * LE CIEL VU D'UN POINT DU SOL (maths pures, lot 37, 2026-12-31).
 *
 * Un lieu d'un monde a son zénith, son nord et son est : ils se lisent sur le pôle et le méridien origine du monde à la date (modèle de
 * l'UAI), et tout astre s'y ramène à une HAUTEUR et une DIRECTION. Les vecteurs sont dans le repère de la scène, le seul qui importe est
 * qu'ils y soient tous. La parallaxe compte : l'observateur est au SOL, pas au centre du monde (la Lune s'en décale d'un degré).
 *
 * « Est » et « nord » sont ceux des cartes, donc ceux de l'UAI : sur Vénus, qui tourne à l'envers, le Soleil se lève bien à l'ouest.
 */
export interface V3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const mix = (a: V3, s: number, b: V3, t: number): V3 => ({
  x: a.x * s + b.x * t,
  y: a.y * s + b.y * t,
  z: a.z * s + b.z * t,
});
const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

/** Le zénith, le nord et l'est d'un lieu, unitaires. */
export interface GroundFrame {
  readonly up: V3;
  readonly north: V3;
  readonly east: V3;
}

/** `pole` et `meridian` : axe nord et longitude 0 du monde, unitaires et perpendiculaires. Longitude EST, en degrés. */
export function groundFrame(
  pole: V3,
  meridian: V3,
  latDeg: number,
  lonDeg: number
): GroundFrame {
  const quarter = cross(pole, meridian);
  const c = Math.cos(lonDeg * RAD);
  const s = Math.sin(lonDeg * RAD);
  const outward = mix(meridian, c, quarter, s);
  const sl = Math.sin(latDeg * RAD);
  const cl = Math.cos(latDeg * RAD);
  return {
    up: mix(outward, cl, pole, sl),
    north: mix(outward, -sl, pole, cl),
    east: mix(meridian, -s, quarter, c),
  };
}

export interface SkyPoint {
  /** Au-dessus de l'horizon, en degrés ; négatif au-dessous. */
  readonly altDeg: number;
  /** Depuis le nord vers l'est, de 0 à 360. */
  readonly azDeg: number;
}

/** Une direction (de longueur quelconque) lue depuis un lieu. */
export function skyPoint(frame: GroundFrame, direction: V3): SkyPoint {
  const up = dot(direction, frame.up);
  const n = dot(direction, frame.north);
  const e = dot(direction, frame.east);
  return {
    altDeg: Math.atan2(up, Math.hypot(n, e)) * DEG,
    azDeg: (Math.atan2(e, n) * DEG + 360) % 360,
  };
}

/** Du sol d'un monde (centre et rayon dans la même unité) vers un astre. */
export function fromGround(
  frame: GroundFrame,
  centre: V3,
  radius: number,
  target: V3
): V3 {
  return {
    x: target.x - centre.x - frame.up.x * radius,
    y: target.y - centre.y - frame.up.y * radius,
    z: target.z - centre.z - frame.up.z * radius,
  };
}

export const angularDiameterDeg = (radius: number, distance: number): number =>
  2 * Math.asin(Math.min(1, radius / distance)) * DEG;

export interface Crossing {
  readonly ms: number;
  readonly rising: boolean;
}

/** Un pas de temps assez fin pour ne manquer ni une nuit courte ni un lever suivi d'un coucher : un centième du jour. */
const SCAN_STEPS = 144;

/** Les passages d'une hauteur par `limitDeg`, dans l'ordre, sur une durée ; à la seconde près. */
export function crossings(
  altitudeDeg: (ms: number) => number,
  fromMs: number,
  spanMs: number,
  limitDeg: number
): Crossing[] {
  const out: Crossing[] = [];
  const step = spanMs / SCAN_STEPS;
  let before = altitudeDeg(fromMs) - limitDeg;
  for (let i = 1; i <= SCAN_STEPS; i++) {
    const after = altitudeDeg(fromMs + i * step) - limitDeg;
    if (before < 0 !== after < 0) {
      let lo = fromMs + (i - 1) * step;
      let hi = lo + step;
      while (hi - lo > 500) {
        const mid = (lo + hi) / 2;
        if (altitudeDeg(mid) - limitDeg < 0 === before < 0) lo = mid;
        else hi = mid;
      }
      out.push({ ms: (lo + hi) / 2, rising: after >= 0 });
    }
    before = after;
  }
  return out;
}

/** La Terre : l'air relève le Soleil à l'horizon, la convention des almanachs compte 50 minutes d'arc avec son demi-diamètre. */
export const EARTH_SUNRISE_DEG = -50 / 60;

/** Le point du globe qui a le Soleil au zénith, longitude EST. `pole` et `meridian` sont unitaires. */
export function sunOverhead(
  { pole, meridian }: { readonly pole: V3; readonly meridian: V3 },
  toSun: V3
): { lonDeg: number; latDeg: number } {
  const quarter = cross(pole, meridian);
  return {
    lonDeg: Math.atan2(dot(toSun, quarter), dot(toSun, meridian)) * DEG,
    latDeg:
      Math.asin(dot(toSun, pole) / Math.hypot(toSun.x, toSun.y, toSun.z)) * DEG,
  };
}

/**
 * L'heure solaire vraie, de 0 à 24, une journée du lieu partagée en 24 : midi quand le Soleil passe au plus haut. `turn` dit dans quel
 * sens le Soleil traverse le ciel (le signe du jour solaire, `localDaylight.solarDayDays`).
 */
export function solarHour(
  pole: V3,
  meridian: V3,
  lonDeg: number,
  toSun: V3,
  turn: number
): number {
  const { lonDeg: sunLon } = sunOverhead({ pole, meridian }, toSun);
  const hour = 12 + (Math.sign(turn) * (lonDeg - sunLon)) / 15;
  return ((hour % 24) + 24) % 24;
}

/** La magnitude du Soleil vu à une unité astronomique. */
const SUN_MAGNITUDE = -26.74;

/**
 * L'éclat d'un astre éclairé par le Soleil, d'après son albédo géométrique publié. La part éclairée suit la loi de Lambert sous une
 * atmosphère, et la loi H-G (G = 0,15) sur un sol nu, qui s'éteint plus vite. Témoin : astronomy-engine, à moins d'une magnitude.
 */
export function apparentMagnitude(input: {
  readonly albedo: number;
  readonly radiusAu: number;
  readonly fromSunAu: number;
  readonly fromEyeAu: number;
  readonly phaseRad: number;
  readonly bare: boolean;
}): number {
  const { albedo, radiusAu, fromSunAu, fromEyeAu, phaseRad: a, bare } = input;
  const half = Math.tan(Math.min(a, 3.1) / 2);
  const lit = bare
    ? 0.85 * Math.exp(-3.33 * half ** 0.63) +
      0.15 * Math.exp(-1.87 * half ** 1.22)
    : (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;
  const share =
    albedo * Math.max(lit, 1e-9) * (radiusAu / (fromEyeAu * fromSunAu)) ** 2;
  return SUN_MAGNITUDE - 2.5 * Math.log10(share);
}

/**
 * La projection du dessin : stéréographique, centrée sur une direction du ciel. Un petit disque y reste un disque, et l'horizon y est un
 * cercle. Rend des unités où un petit angle vaut son arc en radians ; `y` monte.
 */
export function projectSky(
  point: SkyPoint,
  view: SkyPoint
): { x: number; y: number } | null {
  const a = point.altDeg * RAD;
  const a0 = view.altDeg * RAD;
  const d = (point.azDeg - view.azDeg) * RAD;
  const c =
    Math.sin(a0) * Math.sin(a) + Math.cos(a0) * Math.cos(a) * Math.cos(d);
  if (c < -0.8) return null;
  const k = 2 / (1 + c);
  return {
    x: k * Math.cos(a) * Math.sin(d),
    y:
      k *
      (Math.cos(a0) * Math.sin(a) - Math.sin(a0) * Math.cos(a) * Math.cos(d)),
  };
}

/** Le cercle de l'horizon dans cette projection : le ciel est dedans. `altDeg` doit être positif. */
export function horizonCircle(altDeg: number): { y: number; radius: number } {
  return {
    y: 2 / Math.tan(altDeg * RAD),
    radius: 2 / Math.sin(altDeg * RAD),
  };
}
