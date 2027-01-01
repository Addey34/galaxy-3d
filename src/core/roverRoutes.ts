/**
 * LES ROUTES DES ROVERS SUR MARS (lot 41) : le fichier de `scripts/generate-rover-routes.mjs` rendu en points, et ce qu'on en sait à une
 * date. Pur, testé.
 *
 * Un point appartient à un SOL (jour martien), jamais à une heure : la source ne date pas mieux la ligne de tous les rovers. À une date
 * donnée, la route va donc jusqu'à la fin du trajet du jour martien en cours.
 */
export const ROVER_NAMES = [
  'Spirit',
  'Opportunity',
  'Curiosity',
  'Perseverance',
  'Zhurong',
] as const;
export type RoverName = (typeof ROVER_NAMES)[number];

/** Tout ce qui se montre par son nom (lot 44) : les rovers, l'hélicoptère, et les missions dont les pas sont relevés (`core/moonWalks`). */
export const ROUTE_NAMES = [
  ...ROVER_NAMES,
  'Ingenuity',
  'Apollo 11',
  'Apollo 12',
  'Apollo 14',
  'Apollo 15',
  'Apollo 16',
  'Apollo 17',
] as const;
export type RouteName = (typeof ROUTE_NAMES)[number];

export const isRouteName = (name: string): name is RouteName =>
  (ROUTE_NAMES as readonly string[]).includes(name);

/** Le monde où la route des rovers est dessinée. */
export const ROVER_BODY = 'mars';
/** Le monde d'une route : des hommes ont marché sur la Lune, le reste est sur Mars. */
export const routeBody = (name: RouteName): 'mars' | 'moon' =>
  name.startsWith('Apollo') ? 'moon' : ROVER_BODY;

/** Une entrée du fichier : `days` = [sol, mètres parcourus à la fin de ce sol, puis des écarts de longitude et de latitude, en millionièmes de degré]. */
export interface RoverRouteRecord {
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  readonly landed: string;
  readonly landingSol: number;
  /** Minuit moyen local qui ouvre le jour martien de l'atterrissage, en ms UTC. */
  readonly firstMidnight: number;
  readonly lastSol: number;
  /** Seul le début de la route est publié. */
  readonly partial?: true;
  /** La durée de chaque vol, s, dans l'ordre des `days` : un vol par jour. */
  readonly flightSeconds?: readonly number[];
  readonly source: { readonly label: string; readonly url: string };
  readonly asOf: string;
  readonly days: readonly (readonly number[])[];
}

export interface RoverRouteFile {
  readonly solMs: number;
  readonly routes: readonly RoverRouteRecord[];
}

export interface RouteDay {
  readonly sol: number;
  readonly km: number;
  /** Nombre de points de la route à la fin de ce sol. */
  readonly end: number;
}

export interface RoverRoute extends Omit<RoverRouteRecord, 'days'> {
  readonly solMs: number;
  readonly latitudes: Float64Array;
  readonly longitudes: Float64Array;
  readonly days: readonly RouteDay[];
}

export function decodeRoute(
  record: RoverRouteRecord,
  solMs: number
): RoverRoute {
  const total = record.days.reduce((n, day) => n + (day.length - 2) / 2, 1);
  const latitudes = new Float64Array(total);
  const longitudes = new Float64Array(total);
  let lon = Math.round(record.lon * 1e6);
  let lat = Math.round(record.lat * 1e6);
  latitudes[0] = record.lat;
  longitudes[0] = record.lon;
  let at = 1;
  const days = record.days.map((day): RouteDay => {
    for (let i = 2; i < day.length; i += 2) {
      lon += day[i]!;
      lat += day[i + 1]!;
      longitudes[at] = lon / 1e6;
      latitudes[at] = lat / 1e6;
      at += 1;
    }
    return { sol: day[0]!, km: day[1]! / 1000, end: at };
  });
  return { ...record, solMs, latitudes, longitudes, days };
}

/** Le jour martien de la mission à cet instant ; `null` avant l'atterrissage. */
export function solAt(route: RoverRoute, time: number): number | null {
  if (time < Date.parse(route.landed)) return null;
  return (
    Math.floor((time - route.firstMidnight) / route.solMs) + route.landingSol
  );
}

/** Le milieu d'un jour martien, en ms UTC : la date à écrire pour ce sol. */
export function timeOfSol(route: RoverRoute, sol: number): number {
  return route.firstMidnight + (sol - route.landingSol + 0.5) * route.solMs;
}

export interface RouteState {
  /** Combien de points de la route sont déjà parcourus, au moins 1 : le point d'atterrissage. */
  readonly points: number;
  readonly km: number;
  /** Le dernier jour martien où le rover a bougé, ou celui de l'atterrissage. */
  readonly sol: number;
}

/** Ce que le rover a parcouru au jour martien `sol` ; `null` avant l'atterrissage. */
export function stateAtSol(
  route: RoverRoute,
  sol: number | null
): RouteState | null {
  if (sol === null) return null;
  let low = 0;
  let high = route.days.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (route.days[middle]!.sol <= sol) low = middle + 1;
    else high = middle;
  }
  const day = route.days[low - 1];
  return day
    ? { points: day.end, km: day.km, sol: day.sol }
    : { points: 1, km: 0, sol: route.landingSol };
}

/** Largeur minimale à cadrer, km : un rover qui n'a pas encore roulé. */
const MIN_FRAME_KM = 0.6;

/** Le centre et la largeur, en km, de la partie parcourue d'un tracé ; `radiusKm` : le rayon de son monde. */
export function routeFrame(
  route: { latitudes: ArrayLike<number>; longitudes: ArrayLike<number> },
  points: number,
  radiusKm = 3396.19,
  minimumKm = MIN_FRAME_KM
): { lat: number; lon: number; km: number } {
  let [south, north] = [route.latitudes[0]!, route.latitudes[0]!];
  let [west, east] = [route.longitudes[0]!, route.longitudes[0]!];
  for (let i = 1; i < points; i += 1) {
    south = Math.min(south, route.latitudes[i]!);
    north = Math.max(north, route.latitudes[i]!);
    west = Math.min(west, route.longitudes[i]!);
    east = Math.max(east, route.longitudes[i]!);
  }
  const lat = (south + north) / 2;
  const kmPerDegree = (radiusKm * Math.PI) / 180;
  const width = (east - west) * kmPerDegree * Math.cos((lat * Math.PI) / 180);
  return {
    lat,
    lon: (west + east) / 2,
    km: Math.max(minimumKm, width, (north - south) * kmPerDegree),
  };
}
