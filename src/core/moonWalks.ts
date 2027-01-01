/**
 * LES PAS DES ASTRONAUTES SUR LA LUNE (lot 44), ET LA ROUTE DE LEUR VOITURE (lot 47) : le fichier de `scripts/generate-moon-walks.mjs` rendu en points datés, et où se tient chacun
 * à un instant. Pur, testé.
 *
 * La source donne l'heure d'ARRIVÉE à chaque point, pas celle du départ. Entre deux points, l'homme reste donc où il est, puis marche vers le
 * suivant à l'allure {@link WALK_MPS} pour y être à l'heure : le glisser pendant les dix minutes où il travaillait serait faux.
 *
 * La voiture, elle, a un point toutes les quelques secondes quand elle roule : elle avance à vitesse égale d'un point au suivant. Un homme
 * à bord n'a pas de position à lui : il est là où est la voiture, et son trait s'interrompt.
 */
const M_PER_DEGREE = (1_737_400 * Math.PI) / 180;
/**
 * L'allure d'une marche en scaphandre, m/s. Les trajets à pied de plus de 10 m du relevé comptent aussi des arrêts (médiane 0,36) : on prend
 * l'allure que trois trajets sur dix dépassent. Un test la recalcule.
 */
export const WALK_MPS = 0.65;

/** Une entrée du fichier : `steps` = [secondes, longitude, latitude] depuis le point précédent, les angles en millionièmes de degré. */
export interface MoonWalkRecord {
  readonly mission: string;
  readonly name: string;
  readonly outing: number;
  readonly start: string;
  readonly lat: number;
  readonly lon: number;
  readonly source: { readonly label: string; readonly url: string };
  readonly asOf: string;
  /** La voiture, pas un homme. */
  readonly vehicle?: true;
  /** Les points où l'homme monte à bord : jusqu'au suivant, il roule. */
  readonly aboard?: readonly number[];
  readonly steps: readonly number[];
}

export interface MoonWalkFile {
  readonly walks: readonly MoonWalkRecord[];
}

export interface MoonWalk extends Omit<MoonWalkRecord, 'steps'> {
  /** Instant d'arrivée à chaque point, ms UTC. */
  readonly times: Float64Array;
  readonly latitudes: Float64Array;
  readonly longitudes: Float64Array;
}

export function decodeWalk({ steps, ...record }: MoonWalkRecord): MoonWalk {
  const count = steps.length / 3 + 1;
  const times = new Float64Array(count);
  const latitudes = new Float64Array(count);
  const longitudes = new Float64Array(count);
  times[0] = Date.parse(record.start);
  latitudes[0] = record.lat;
  longitudes[0] = record.lon;
  let lon = Math.round(record.lon * 1e6);
  let lat = Math.round(record.lat * 1e6);
  for (let i = 1; i < count; i += 1) {
    const at = (i - 1) * 3;
    times[i] = times[i - 1]! + steps[at]! * 1000;
    lon += steps[at + 1]!;
    lat += steps[at + 2]!;
    longitudes[i] = lon / 1e6;
    latitudes[i] = lat / 1e6;
  }
  return { ...record, times, latitudes, longitudes };
}

/** Distance en mètres entre deux endroits d'un même site. */
export function metresBetween(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  return Math.hypot(
    (b.lat - a.lat) * M_PER_DEGREE,
    (b.lon - a.lon) * M_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180)
  );
}

export interface WalkState {
  /** Combien de points sont déjà atteints, au moins 1. */
  readonly points: number;
  readonly lat: number;
  readonly lon: number;
  /** La sortie est finie : l'homme est rentré. */
  readonly over: boolean;
  /** Il est dans la voiture : sa place est la sienne. */
  readonly aboard: boolean;
}

/** Où se tient l'astronaute à cet instant ; `null` avant le début de sa sortie. */
export function walkAt(walk: MoonWalk, time: number): WalkState | null {
  const { times, latitudes, longitudes } = walk;
  if (!(time >= times[0]!)) return null;
  let low = 1;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle]! <= time) low = middle + 1;
    else high = middle;
  }
  const from = { lat: latitudes[low - 1]!, lon: longitudes[low - 1]! };
  if (low === times.length)
    return { points: low, ...from, over: true, aboard: false };
  const aboard = walk.aboard?.includes(low - 1) ?? false;
  if (aboard) return { points: low, ...from, over: false, aboard };
  const to = { lat: latitudes[low]!, lon: longitudes[low]! };
  const between = times[low]! - times[low - 1]!;
  const walking = (metresBetween(from, to) / WALK_MPS) * 1000;
  const span = walk.vehicle ? between : Math.min(walking, between);
  const share = span > 0 ? Math.max(0, 1 - (times[low]! - time) / span) : 0;
  return {
    points: low,
    lat: from.lat + (to.lat - from.lat) * share,
    lon: from.lon + (to.lon - from.lon) * share,
    over: false,
    aboard,
  };
}

/** La dernière sortie commencée à cette date parmi les marches d'une mission ; `null` avant la première. */
export function outingAt(
  walks: readonly MoonWalk[],
  time: number
): number | null {
  let outing: number | null = null;
  for (const walk of walks)
    if (walk.times[0]! <= time) outing = Math.max(outing ?? 0, walk.outing);
  return outing;
}
