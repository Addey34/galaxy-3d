/**
 * LE PÔLE NORD QUI SE PROMÈNE (lot 76) : où sont les pôles magnétiques une année donnée, et où pointe une boussole n'importe où sur la Terre.
 *
 * Les chemins viennent de la NOAA. La boussole se calcule avec l'IGRF, le modèle international du champ : des harmoniques sphériques de degré 13,
 * dont les coefficients sont donnés tous les cinq ans et varient en ligne droite entre deux dates. Maths pures, sans DOM.
 */
export const COMPASS_PLACES = ['greenwich', 'fairbanks', 'resolute'] as const;
export type CompassPlaceId = (typeof COMPASS_PLACES)[number];

export interface MagneticFile {
  retrieved: string;
  /** La première année des deux chemins ; une place par an, [latitude, longitude]. */
  first: number;
  north: [number, number][];
  south: [number, number][];
  /** Le champ : une liste de coefficients tous les `fieldStep` ans, et en dernier ce qui change en un an. */
  fieldFirst: number;
  fieldStep: number;
  field: number[][];
  places: { id: CompassPlaceId; lat: number; lon: number }[];
  pages: Record<
    CompassPlaceId | 'source' | 'igrf' | 'cause' | 'reversal',
    string
  >;
}

/** L'année où l'histoire d'un lieu se voit. */
export const TOLD_YEAR: Record<CompassPlaceId, number> = {
  greenwich: 2019,
  fairbanks: 2009,
  resolute: 1900,
};
const DEGREE = 13;
/** Le rayon de référence de l'IGRF, et l'ellipsoïde WGS 84, en km. */
const REFERENCE_KM = 6371.2;
const EQUATOR_KM = 6378.137;
const POLE_KM = 6356.752;
const RAD = Math.PI / 180;

/** Entre deux endroits de la Terre, au plus court, en km. */
const arcKm = (
  latA: number,
  lonA: number,
  latB: number,
  lonB: number
): number =>
  2 *
  REFERENCE_KM *
  Math.asin(
    Math.sqrt(
      Math.sin(((latB - latA) * RAD) / 2) ** 2 +
        Math.cos(latA * RAD) *
          Math.cos(latB * RAD) *
          Math.sin(((lonB - lonA) * RAD) / 2) ** 2
    )
  );

export const lastPoleYear = ({ first, north }: MagneticFile): number =>
  first + north.length - 1;

/** Un pôle magnétique cette année-là. */
export const poleAt = (
  file: MagneticFile,
  pole: 'north' | 'south',
  year: number
): { lat: number; lon: number } => {
  const path = file[pole];
  const [lat, lon] =
    path[
      Math.min(path.length - 1, Math.max(0, Math.floor(year) - file.first))
    ]!;
  return { lat, lon };
};

/** Le chemin parcouru depuis l'année d'avant, en km ; `null` la première année. */
export function poleSpeedKm(
  file: MagneticFile,
  pole: 'north' | 'south',
  year: number
): number | null {
  if (year <= file.first) return null;
  const now = poleAt(file, pole, year);
  const before = poleAt(file, pole, year - 1);
  return arcKm(before.lat, before.lon, now.lat, now.lon);
}

/** Jusqu'au pôle Nord (ou Sud) autour duquel la Terre tourne, en km. */
export const fromTruePoleKm = ({ lat }: { lat: number }): number =>
  arcKm(lat, 0, lat < 0 ? -90 : 90, 0);

/** Les coefficients du champ à cette date. */
function coefficientsAt(
  { fieldFirst, fieldStep, field }: MagneticFile,
  year: number
): number[] {
  const last = field.length - 2;
  const at = Math.min(
    last,
    Math.max(0, Math.floor((year - fieldFirst) / fieldStep))
  );
  const since = year - (fieldFirst + at * fieldStep);
  const from = field[at]!;
  // Après la dernière date, le modèle donne ce qui change en un an.
  return at === last
    ? from.map((value, i) => value + field[last + 1]![i]! * since)
    : from.map(
        (value, i) => value + ((field[at + 1]![i]! - value) * since) / fieldStep
      );
}

export interface MagneticField {
  /** En nanoteslas : vers le vrai nord, vers l'est, vers le bas. */
  north: number;
  east: number;
  down: number;
}

/**
 * Le champ au niveau de la mer, à plusieurs endroits d'une même date (les coefficients ne se calculent qu'une fois). Les latitudes sont celles des
 * cartes, sur l'ellipsoïde : sans cette correction, les pôles calculés tomberaient à une vingtaine de km de ceux de la NOAA.
 */
export function magneticFieldAt(
  file: MagneticFile,
  year: number
): (latDeg: number, lonDeg: number) => MagneticField {
  const coefficients = coefficientsAt(file, year);
  const p: number[][] = Array.from({ length: DEGREE + 1 }, () => []);
  const d: number[][] = Array.from({ length: DEGREE + 1 }, () => []);
  return (latDeg, lonDeg) => {
    // Au pôle même, « vers l'est » n'a pas de sens : on s'en écarte d'un cheveu.
    const lat = Math.max(-89.999, Math.min(89.999, latDeg)) * RAD;
    const lon = lonDeg * RAD;
    const sin = Math.sin(lat);
    const cos = Math.cos(lat);
    const normal =
      EQUATOR_KM ** 2 / Math.hypot(EQUATOR_KM * cos, POLE_KM * sin);
    const x = normal * cos;
    const z = (POLE_KM / EQUATOR_KM) ** 2 * normal * sin;
    const r = Math.hypot(x, z);
    const ct = z / r;
    const st = x / r;
    // Les fonctions de Legendre normalisées à la façon de Schmidt, et leur pente.
    p[0]![0] = 1;
    d[0]![0] = 0;
    for (let n = 1; n <= DEGREE; n++)
      for (let m = 0; m <= n; m++) {
        if (m === n) {
          const k = n > 1 ? Math.sqrt(1 - 1 / (2 * n)) : 1;
          const before = p[n - 1]![n - 1]!;
          p[n]![n] = k * st * before;
          d[n]![n] = k * (st * d[n - 1]![n - 1]! + ct * before);
          continue;
        }
        const k = Math.sqrt(n * n - m * m);
        const far = m < n - 1 ? Math.sqrt((n - 1) ** 2 - m * m) : 0;
        const one = p[n - 1]![m]!;
        p[n]![m] = ((2 * n - 1) * ct * one - far * (p[n - 2]?.[m] ?? 0)) / k;
        d[n]![m] =
          ((2 * n - 1) * (ct * d[n - 1]![m]! - st * one) -
            far * (d[n - 2]?.[m] ?? 0)) /
          k;
      }
    let inward = 0;
    let east = 0;
    let along = 0;
    let i = 0;
    for (let n = 1; n <= DEGREE; n++) {
      const reach = (REFERENCE_KM / r) ** (n + 2);
      for (let m = 0; m <= n; m++) {
        const g = coefficients[i++]!;
        const h = m ? coefficients[i++]! : 0;
        const c = Math.cos(m * lon);
        const s = Math.sin(m * lon);
        along += reach * (g * c + h * s) * d[n]![m]!;
        inward -= (n + 1) * reach * (g * c + h * s) * p[n]![m]!;
        east += (reach * m * (g * s - h * c) * p[n]![m]!) / st;
      }
    }
    const tilt = lat - Math.atan2(z, x);
    return {
      north: along * Math.cos(tilt) + inward * Math.sin(tilt),
      east,
      down: inward * Math.cos(tilt) - along * Math.sin(tilt),
    };
  };
}

/** De combien la boussole s'écarte du vrai nord, en degrés : positif vers l'est. */
export const declinationDeg = ({ north, east }: MagneticField): number =>
  Math.atan2(east, north) / RAD;

/** L'écart de la boussole d'un endroit, chaque année depuis que le champ est connu. */
export function declinationHistory(
  file: MagneticFile,
  lat: number,
  lon: number
): number[] {
  const history: number[] = [];
  for (let year = file.fieldFirst; year <= lastPoleYear(file); year++)
    history.push(declinationDeg(magneticFieldAt(file, year)(lat, lon)));
  return history;
}

/** Qui marche `km` droit sur l'aiguille arrive à tant de km de l'endroit visé. */
export const missKm = (degrees: number, km: number): number =>
  2 * km * Math.sin((Math.abs(degrees) * RAD) / 2);

/** L'endroit à `arcDeg` d'ici, dans cette direction (0 : le nord, 90 : l'est). */
export function stepFrom(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  arcDeg: number
): { lat: number; lon: number } {
  const lat = latDeg * RAD;
  const bearing = bearingDeg * RAD;
  const arc = arcDeg * RAD;
  const sin =
    Math.sin(lat) * Math.cos(arc) +
    Math.cos(lat) * Math.sin(arc) * Math.cos(bearing);
  const lon =
    lonDeg * RAD +
    Math.atan2(
      Math.sin(bearing) * Math.sin(arc) * Math.cos(lat),
      Math.cos(arc) - Math.sin(lat) * sin
    );
  return { lat: Math.asin(sin) / RAD, lon: lon / RAD };
}

/** Des aiguilles semées sur la Terre, à peu près à égale distance les unes des autres. */
export function needleSpots(stepDeg: number): { lat: number; lon: number }[] {
  const spots = [];
  for (let lat = -90 + stepDeg / 2; lat < 90; lat += stepDeg) {
    const count = Math.max(
      3,
      Math.round((360 * Math.cos(lat * RAD)) / stepDeg)
    );
    for (let i = 0; i < count; i++)
      spots.push({ lat, lon: -180 + (360 * (i + 0.5)) / count });
  }
  return spots;
}
