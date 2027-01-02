/**
 * UNE BOUTEILLE À LA MER (lot 77) : où peut aller ce qu'on jette à l'eau ici. Une bouteille avance par bonds de dix jours, et chaque bond est un
 * trajet qu'une bouée de la NOAA a vraiment fait en passant par la même case de la mer. On en lance deux cents à la fois : aucune ne fait le
 * même voyage.
 *
 * Maths pures, sans DOM ; le tirage est fixe, un même endroit rend toujours les mêmes voyages.
 */
export const DRIFT_PLACES = ['florida', 'ducks', 'paula', 'patch'] as const;
export type DriftPlaceId = (typeof DRIFT_PLACES)[number];

export interface DriftFile {
  retrieved: string;
  source: string;
  first: number;
  /** Le dernier jour mesuré. */
  last: string;
  buoys: number;
  hops: {
    columns: number;
    rows: number;
    count: number;
    mean: number;
    /** Combien de bonds par case, dans combien de km tient un octet, et combien de jours dure un bond. */
    kept: number;
    reachKm: number;
    days: number;
    measured: number;
  };
  lands: { columns: number; rows: number; count: number; mean: number };
  /** Les pays, dans l'ordre des octets de la carte des terres (1 : le premier). */
  countries: string[];
  places: { id: DriftPlaceId; lat: number; lon: number; page: string }[];
}
export interface Drift {
  file: DriftFile;
  /** Par case : douze bonds vers l'est, douze vers le nord, puis la part échouée. */
  hops: Uint8Array;
  /** Par quart de degré : 0 la mer, sinon le pays. */
  lands: Uint8Array;
}

/** Combien de bouteilles on lance, et combien d'années on les suit. */
export const BOTTLES = 200;
export const DRIFT_YEARS = 10;
/** Au-delà, la bouteille a fait un vrai voyage, en km. */
export const FAR_KM = 3000;
const KM_PER_DEGREE = 111.195;
const DAYS_PER_YEAR = 365.25;
const RAD = Math.PI / 180;
/** Les essais d'une bouteille que la terre arrête, avant qu'elle ne passe son tour. */
const TRIES = 8;

export interface Bottle {
  /** Une place tous les dix jours, à partir du départ. */
  lats: number[];
  lons: number[];
  /** Le pays où elle s'est échouée (`null` : une côte sans pays), à la fin de `lats` ; absent : elle flotte encore. */
  landed?: string | null;
}

export const stepsOf = ({ hops }: DriftFile): number =>
  Math.floor((DRIFT_YEARS * DAYS_PER_YEAR) / hops.days);

const turn = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

function landAt({ file, lands }: Drift, lat: number, lon: number): number {
  const { columns, rows } = file.lands;
  const row = Math.min(
    rows - 1,
    Math.max(0, Math.floor(((lat + 90) * rows) / 180))
  );
  const column = Math.floor(((turn(lon) + 180) * columns) / 360) % columns;
  return lands[row * columns + column]!;
}
export const isLand = (drift: Drift, lat: number, lon: number): boolean =>
  landAt(drift, lat, lon) > 0;

/** La côte la plus proche, à quelques cases d'ici, et son pays. */
function coastNear(
  drift: Drift,
  lat: number,
  lon: number
): { lat: number; lon: number; country: string | null } | null {
  const size = 360 / drift.file.lands.columns;
  let best: { lat: number; lon: number; land: number; away: number } | null =
    null;
  for (let reach = 0; reach <= 12 && !best; reach++)
    for (let r = -reach; r <= reach; r++)
      for (let c = -reach; c <= reach; c++) {
        if (Math.max(Math.abs(r), Math.abs(c)) !== reach) continue;
        const at = { lat: lat + r * size, lon: turn(lon + c * size) };
        const land = Math.abs(at.lat) < 90 ? landAt(drift, at.lat, at.lon) : 0;
        if (!land) continue;
        const away = Math.hypot(r, c * Math.cos(lat * RAD));
        if (!best || away < best.away) best = { ...at, land, away };
      }
  return (
    best && {
      lat: best.lat,
      lon: best.lon,
      country: drift.file.countries[best.land - 1] ?? null,
    }
  );
}

/** Le chemin coupe-t-il une terre ? Un îlot d'une seule maille ne l'arrête pas. */
function blocked(
  drift: Drift,
  lat: number,
  lon: number,
  toLat: number,
  toLon: number
): boolean {
  if (Math.abs(toLat) >= 89 || isLand(drift, toLat, toLon)) return true;
  const wide = turn(toLon - lon);
  const parts = Math.ceil(Math.hypot(toLat - lat, wide) * 8);
  let dry = 0;
  for (let i = 1; i < parts; i++)
    if (
      isLand(drift, lat + ((toLat - lat) * i) / parts, lon + (wide * i) / parts)
    )
      dry++;
  return dry > 3;
}

/** Un tirage qui rend toujours la même suite. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Une bouée est-elle passée par là ? Sinon, on ne sait rien de cette eau. */
export function isKnownSea(
  { file, hops }: Drift,
  lat: number,
  lon: number
): boolean {
  return hops[cellOf(file, lat, lon)]! > 0;
}
const cellOf = (
  { hops: { columns, rows } }: DriftFile,
  lat: number,
  lon: number
): number =>
  Math.min(rows - 1, Math.floor(lat + 90)) * columns +
  (Math.floor(turn(lon) + 180) % columns);

/** Lance les bouteilles d'ici ; `null` si c'est une terre, ou une eau qu'aucune bouée n'a traversée. */
export function castBottles(
  drift: Drift,
  lat: number,
  lon: number,
  count = BOTTLES
): Bottle[] | null {
  const { file, hops } = drift;
  if (isLand(drift, lat, lon) || !isKnownSea(drift, lat, lon)) return null;
  const { columns, rows, kept, reachKm } = file.hops;
  const cells = columns * rows;
  const km = (value: number): number =>
    Math.sign(value - 128) * ((value - 128) / 127) ** 2 * reachKm;
  const random = seeded(
    Math.round((lat + 90) * 1000) * 400_000 + Math.round((lon + 180) * 1000)
  );
  const last = stepsOf(file);
  return Array.from({ length: count }, () => {
    const bottle: Bottle = { lats: [lat], lons: [lon] };
    let [y, x] = [lat, lon];
    for (let step = 1; step <= last; step++) {
      const cell = cellOf(file, y, x);
      const known = hops[cell]! > 0;
      if (random() * 1000 < hops[2 * kept * cells + cell]!) {
        const coast = coastNear(drift, y, x);
        if (coast) {
          bottle.lats.push(coast.lat);
          bottle.lons.push(coast.lon);
          bottle.landed = coast.country;
          break;
        }
      }
      for (let attempt = 0; known && attempt < TRIES; attempt++) {
        const k = Math.floor(random() * kept);
        const north = km(hops[(kept + k) * cells + cell]!) / KM_PER_DEGREE;
        const middle = Math.cos((y + north / 2) * RAD);
        const east = km(hops[k * cells + cell]!) / KM_PER_DEGREE / middle;
        const next = { lat: y + north, lon: turn(x + east) };
        if (
          blocked(drift, y, x, next.lat, next.lon) ||
          !isKnownSea(drift, next.lat, next.lon)
        )
          continue;
        y = next.lat;
        x = next.lon;
        break;
      }
      bottle.lats.push(y);
      bottle.lons.push(x);
    }
    return bottle;
  });
}

/** Où en est une bouteille, tant de bonds après le départ (une fraction avance entre deux places). */
export function bottleAt(
  { lats, lons, landed }: Bottle,
  step: number
): { lat: number; lon: number; ashore: boolean } {
  const end = lats.length - 1;
  const from = Math.min(end, Math.floor(step));
  const to = Math.min(end, from + 1);
  const part = step - Math.floor(step);
  const lat = lats[from]!;
  const lon = lons[from]!;
  return {
    lat: lat + (lats[to]! - lat) * part,
    lon: turn(lon + turn(lons[to]! - lon) * part),
    ashore: landed !== undefined && step >= end,
  };
}

export interface Arrivals {
  /** Celles qui se sont échouées, et où : le pays, et combien. */
  ashore: number;
  countries: { country: string | null; count: number }[];
}
/** Qui s'est échoué, tant de bonds après le départ. */
export function arrivalsAt(bottles: readonly Bottle[], step: number): Arrivals {
  const counts = new Map<string | null, number>();
  let ashore = 0;
  for (const { lats, landed } of bottles) {
    if (landed === undefined || lats.length - 1 > step) continue;
    ashore++;
    counts.set(landed, (counts.get(landed) ?? 0) + 1);
  }
  return {
    ashore,
    countries: [...counts]
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export const arcKm = (
  latA: number,
  lonA: number,
  latB: number,
  lonB: number
): number =>
  2 *
  6371 *
  Math.asin(
    Math.sqrt(
      Math.sin(((latB - latA) * RAD) / 2) ** 2 +
        Math.cos(latA * RAD) *
          Math.cos(latB * RAD) *
          Math.sin(((lonB - lonA) * RAD) / 2) ** 2
    )
  );

/** La première à s'échouer loin d'ici, ou dans un de ces pays si on en demande ; `null` : aucune. */
export function firstFar(
  bottles: readonly Bottle[],
  wanted?: readonly string[]
): Bottle | null {
  let best: Bottle | null = null;
  for (const bottle of bottles) {
    const { lats, lons, landed } = bottle;
    if (landed === undefined) continue;
    if (wanted && !wanted.includes(landed ?? '')) continue;
    if (
      !wanted &&
      arcKm(lats[0]!, lons[0]!, lats.at(-1)!, lons.at(-1)!) < FAR_KM
    )
      continue;
    if (!best || lats.length < best.lats.length) best = bottle;
  }
  return best;
}
export const monthsOf = (file: DriftFile, steps: number): number =>
  (steps * file.hops.days * 12) / DAYS_PER_YEAR;
/** Le bond en cours, tant de mois après le départ. */
export const stepAfter = ({ hops }: DriftFile, months: number): number =>
  Math.round((months * DAYS_PER_YEAR) / 12 / hops.days);
