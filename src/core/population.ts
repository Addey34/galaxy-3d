/**
 * LA TERRE SE REMPLIT (lot 80) : un point par million de personnes, étape par étape depuis 12 000 ans, et combien vivaient autour d'un endroit.
 * Les nombres viennent de HYDE 3.3 (`scripts/generate-population.mjs`) ; avant les premiers recensements, ce sont des calculs, pas des comptes.
 *
 * Maths pures, sans DOM.
 */
export const PEOPLE_VIEWS = [
  'world',
  'asia',
  'americas',
  'nile',
  'half',
] as const;
export type PeopleView = (typeof PEOPLE_VIEWS)[number];

export interface PopulationFile {
  source: string;
  mirror: string;
  retrieved: string;
  /** L'année de chaque étape ; négative avant notre ère, 0 pour l'an 1. */
  years: number[];
  /** Les humains de toute la Terre, et ceux des Amériques, à chaque étape. */
  totals: number[];
  americas: number[];
  /** Le plus petit cercle qui contient la moitié de l'humanité d'aujourd'hui. */
  circle: { lat: number; lon: number; km: number };
  /** `people.webp` : les habitants par case d'un demi-degré, du sud au nord, pour ces années-là. */
  grid: {
    years: number[];
    columns: number;
    rows: number;
    count: number;
    mean: number;
    south: number;
    step: number;
  };
  places: { id: string; lat: number; lon: number }[];
  pages: Record<'farming' | 'americas' | 'growth' | 'circle', string>;
  /** Quatre nombres par point : latitude, longitude, l'étape où il apparaît, celle où il disparaît (-1 : toujours là). */
  dots: number[];
}

/** Le rayon autour d'un endroit touché. */
export const AROUND_KM = 100;
const RAD = Math.PI / 180;
const CELL = 0.5;
const KM_PER_DEG = 111.195;
/** Une case se coupe en autant de morceaux par côté, pour compter ceux qui tombent dans le rayon. */
const PARTS = 6;

export const stageOfYear = ({ years }: PopulationFile, year: number): number =>
  years.indexOf(year);

export function dotsAt({ dots }: PopulationFile, stage: number): number {
  let count = 0;
  for (let i = 0; i < dots.length; i += 4)
    if (dots[i + 2]! <= stage && (dots[i + 3]! < 0 || dots[i + 3]! > stage))
      count++;
  return count;
}

/** Combien de personnes vivaient à moins de `AROUND_KM` de cet endroit, cette année-là de la grille. */
export function peopleAround(
  { grid }: PopulationFile,
  cells: Uint8Array,
  k: number,
  lat: number,
  lon: number
): number {
  const { columns, rows, south, step } = grid;
  const high = AROUND_KM / KM_PER_DEG;
  const from = Math.max(0, Math.floor((lat - high - south) / CELL));
  const to = Math.min(rows - 1, Math.floor((lat + high - south) / CELL));
  let people = 0;
  for (let r = from; r <= to; r++) {
    const narrow = Math.max(0.02, Math.cos((south + (r + 0.5) * CELL) * RAD));
    const wide = Math.min(180, high / narrow + CELL);
    const last = Math.floor((lon + wide + 180) / CELL);
    for (let c = Math.floor((lon - wide + 180) / CELL); c <= last; c++) {
      const value =
        cells[(k * rows + r) * columns + ((c + columns) % columns)]!;
      if (!value) continue;
      let inside = 0;
      for (let p = 0; p < PARTS * PARTS; p++) {
        const north =
          (r + (Math.floor(p / PARTS) + 0.5) / PARTS) * CELL + south;
        const east = (c + ((p % PARTS) + 0.5) / PARTS) * CELL - 180;
        if (
          Math.hypot(
            (north - lat) * KM_PER_DEG,
            (east - lon) * KM_PER_DEG * narrow
          ) <= AROUND_KM
        )
          inside++;
      }
      people += (step ** (value - 1) * inside) / (PARTS * PARTS);
    }
  }
  return people;
}

/** Deux chiffres suffisent à ce qu'on sait. */
export function roundPeople(people: number): number {
  if (people < 10) return 0;
  const unit = 10 ** (Math.floor(Math.log10(people)) - 1);
  return Math.round(people / unit) * unit;
}

/** Un point du globe à tant de km d'un autre, dans cette direction. */
export function towards(
  { lat, lon }: { lat: number; lon: number },
  km: number,
  bearing: number
): { lat: number; lon: number } {
  const arc = (km / KM_PER_DEG) * RAD;
  const [a, b] = [lat * RAD, bearing * RAD];
  const north = Math.asin(
    Math.sin(a) * Math.cos(arc) + Math.cos(a) * Math.sin(arc) * Math.cos(b)
  );
  const east = Math.atan2(
    Math.sin(b) * Math.sin(arc) * Math.cos(a),
    Math.cos(arc) - Math.sin(a) * Math.sin(north)
  );
  return { lat: north / RAD, lon: ((lon + east / RAD + 540) % 360) - 180 };
}
