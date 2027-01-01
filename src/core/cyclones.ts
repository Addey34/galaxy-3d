/**
 * LES CYCLONES (lot 59) : lire le relevé livré (`public/assets/cyclones/tracks.json`, IBTrACS, colonnes des services américains), dire où en est
 * une tempête à un instant, et trouver l'heure où la regarder. Pur : ni DOM, ni réseau.
 */
import { DAY_MS } from './temporal';

/** Nom (vide : jamais nommée), appellation, premier point (pas de six heures depuis 2000), vent le plus fort, vent à terre, provisoire, route. */
export type CycloneRow = readonly [
  string,
  0 | 1 | 2,
  number,
  number,
  number,
  0 | 1,
  readonly number[],
];

export interface CycloneFile {
  source: { publisher: string; title: string; url: string; agencies: string };
  /** La page de l'échelle de Saffir-Simpson, et celle qui dit que le nom change avec l'océan. */
  scale: string;
  names: string;
  retrieved: string;
  storms: readonly CycloneRow[];
}

export const CYCLONE_KINDS = ['hurricane', 'typhoon', 'cyclone'] as const;

export interface CyclonePoint {
  timeMs: number;
  latitudeDeg: number;
  /** Continue d'un point à l'autre : elle peut dépasser 180°. */
  longitudeDeg: number;
  knots: number;
}

export interface Cyclone {
  name: string;
  year: number;
  kind: (typeof CYCLONE_KINDS)[number];
  /** Vent soutenu sur une minute le plus fort de sa vie, en nœuds. */
  peakKnots: number;
  /** Son vent le plus fort au-dessus d'une terre ; zéro si son centre n'y est jamais passé. */
  landKnots: number;
  provisional: boolean;
  track: readonly CyclonePoint[];
}

/** La force d'un ouragan, et le premier jour du relevé. */
export const HURRICANE_KNOTS = 64;
export const CYCLONES_START = Date.UTC(2000, 0, 1);
const STEP_MS = DAY_MS / 4;
export const KMH_PER_KNOT = 1.852;

/** Le bas de chaque catégorie de l'échelle de Saffir-Simpson, en nœuds (le générateur relit la page de la NOAA). */
const CATEGORY_KNOTS = [64, 83, 96, 113, 137] as const;

/** La catégorie, de 1 à 5 ; 0 au-dessous d'un ouragan. */
export const cycloneCategory = (knots: number): number =>
  CATEGORY_KNOTS.filter((from) => knots >= from).length;

export function decodeCyclone(row: CycloneRow): Cyclone {
  const [name, kind, start, peakKnots, landKnots, provisional, deltas] = row;
  const track: CyclonePoint[] = [];
  let [lat, lon, knots] = [0, 0, 0];
  for (let i = 0; i < deltas.length; i += 3) {
    lat += deltas[i]!;
    lon += deltas[i + 1]!;
    knots += deltas[i + 2]!;
    track.push({
      timeMs: CYCLONES_START + (start + i / 3) * STEP_MS,
      latitudeDeg: lat / 10,
      longitudeDeg: lon / 10,
      knots,
    });
  }
  return {
    name,
    year: new Date(track[0]!.timeMs).getUTCFullYear(),
    kind: CYCLONE_KINDS[kind],
    peakKnots,
    landKnots,
    provisional: provisional === 1,
    track,
  };
}

/** Où elle est à cet instant, entre deux points ; au bout de sa route avant et après sa vie. */
export function cycloneAt(
  { track }: Pick<Cyclone, 'track'>,
  timeMs: number
): CyclonePoint {
  const first = track[0]!;
  const place = (timeMs - first.timeMs) / STEP_MS;
  const before = Math.floor(place);
  if (before < 0) return first;
  const from = track[before];
  const to = track[before + 1];
  if (!from || !to) return track[track.length - 1]!;
  const mix = (a: number, b: number): number => a + (b - a) * (place - before);
  return {
    timeMs,
    latitudeDeg: mix(from.latitudeDeg, to.latitudeDeg),
    longitudeDeg: mix(from.longitudeDeg, to.longitudeDeg),
    knots: mix(from.knots, to.knots),
  };
}

/** Celles qui existent à un moment de ce jour UTC. */
export function cyclonesOn(
  storms: readonly Cyclone[],
  simulationTime: Date
): Cyclone[] {
  const from = Math.floor(simulationTime.getTime() / DAY_MS) * DAY_MS;
  return storms.filter(
    ({ track }) =>
      track[0]!.timeMs < from + DAY_MS &&
      track[track.length - 1]!.timeMs >= from
  );
}

/** Heure solaire moyenne, de 0 à 24. */
const solarHour = ({ timeMs, longitudeDeg }: CyclonePoint): number =>
  (((timeMs / 3_600_000 + longitudeDeg / 15) % 24) + 24) % 24;

/**
 * QUAND LA REGARDER : le point le plus fort parmi ceux où le Soleil est haut (de 9 h 30 à 15 h 30 sur place). La photo des satellites est prise en
 * milieu de journée, et de nuit le globe serait noir. Une route a un point toutes les six heures : il y en a un chaque jour.
 */
export function bestMoment({ track }: Pick<Cyclone, 'track'>): CyclonePoint {
  const lit = track.filter((point) => Math.abs(solarHour(point) - 12.5) <= 3);
  return (lit.length ? lit : track).reduce((a, b) =>
    b.knots > a.knots ? b : a
  );
}

/** Combien de jours elle a duré, du premier au dernier point. */
export const lifeDays = ({ track }: Pick<Cyclone, 'track'>): number =>
  (track[track.length - 1]!.timeMs - track[0]!.timeMs) / DAY_MS;

/** Taille relative d'un repère et rang dans la liste, 0 à 1. */
export const cycloneWeight = (peakKnots: number): number =>
  Math.min(Math.max((peakKnots - 50) / 140, 0), 1);
