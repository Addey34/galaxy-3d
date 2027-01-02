/**
 * LES GRANDS VOYAGEURS (lot 79) : où était chacun des dix animaux suivis par une balise, un jour donné. Entre deux places relevées, il suit le
 * plus court chemin sur le globe.
 *
 * Maths pures, sans DOM.
 */
export const TRAVELLERS = [
  'gull-atlantic',
  'gull-pacific',
  'godwit',
  'whale',
  'turtle',
  'penguin',
  'stork',
  'osprey',
  'cuckoo',
  'zebra',
] as const;
export type TravellerId = (typeof TRAVELLERS)[number];

export interface Traveller {
  id: TravellerId;
  doi: string;
  credit: string;
  page: string;
  also?: string;
  /** Le premier jour raconté, `AAAA-MM-JJ`. */
  start: string;
  /** Le plus loin de son départ, à vol d'oiseau, et le chemin au moins parcouru. */
  farKm: number;
  pathKm: number;
  /** Ses places : le jour depuis `start`, la latitude, la longitude. */
  days: number[];
  lats: number[];
  lons: number[];
}
export interface TravellersFile {
  source: string;
  retrieved: string;
  travellers: Traveller[];
}

/** Les deux mouettes du même îlot se regardent ensemble : mêmes jours, deux océans. */
export const PAIRED: Partial<Record<TravellerId, TravellerId>> = {
  'gull-atlantic': 'gull-pacific',
  'gull-pacific': 'gull-atlantic',
};

const DAY_MS = 86_400_000;
export const YEAR_DAYS = 365;
const RAD = Math.PI / 180;

export const lastDay = ({ days }: Traveller): number => days.at(-1)!;

export const travelDate = ({ start }: Traveller, day: number): Date =>
  new Date(Date.parse(`${start}T00:00:00Z`) + Math.floor(day) * DAY_MS);

/** Le jour de l'année, de 0 à 364 ; le 29 février compte comme le 1er mars. */
export function dayOfYear(date: Date): number {
  const common = Date.UTC(2001, date.getUTCMonth(), date.getUTCDate());
  return Math.round((common - Date.UTC(2001, 0, 1)) / DAY_MS);
}

/** Le jour de son voyage où l'on est ce jour de l'année ; `null` : il n'était pas suivi à cette saison. */
export function seasonDay(
  traveller: Traveller,
  yearDay: number
): number | null {
  const began = dayOfYear(travelDate(traveller, 0));
  const day = (((yearDay - began) % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS;
  return day <= lastDay(traveller) ? day : null;
}

export function placeAt(
  { days, lats, lons }: Traveller,
  day: number
): { lat: number; lon: number } {
  let after = days.findIndex((at) => at > day);
  if (after < 0) after = days.length;
  const k = Math.max(0, after - 1);
  const from = { lat: lats[k]!, lon: lons[k]! };
  if (after >= days.length || day <= days[0]!) return from;
  const part = (day - days[k]!) / (days[after]! - days[k]!);
  const vector = (lat: number, lon: number): [number, number, number] => [
    Math.cos(lat * RAD) * Math.cos(lon * RAD),
    Math.cos(lat * RAD) * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
  ];
  const a = vector(from.lat, from.lon);
  const b = vector(lats[after]!, lons[after]!);
  const angle = Math.acos(
    Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  );
  if (angle < 1e-6) return from;
  const ka = Math.sin((1 - part) * angle) / Math.sin(angle);
  const kb = Math.sin(part * angle) / Math.sin(angle);
  const [x, y, z] = [0, 1, 2].map((i) => ka * a[i]! + kb * b[i]!) as [
    number,
    number,
    number,
  ];
  return {
    lat: Math.asin(Math.max(-1, Math.min(1, z))) / RAD,
    lon: Math.atan2(y, x) / RAD,
  };
}

export function spanKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const half =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(half)));
}

/** L'animal le plus proche d'un endroit touché, ce jour de l'année. */
export function nearestTraveller(
  travellers: readonly Traveller[],
  yearDay: number,
  spot: { lat: number; lon: number },
  withinKm: number
): Traveller | null {
  let best: Traveller | null = null;
  let least = withinKm;
  for (const traveller of travellers) {
    const day = seasonDay(traveller, yearDay);
    if (day === null) continue;
    const away = spanKm(placeAt(traveller, day), spot);
    if (away < least) {
      least = away;
      best = traveller;
    }
  }
  return best;
}
