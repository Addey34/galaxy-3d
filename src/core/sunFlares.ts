/**
 * LES ÉRUPTIONS DU SOLEIL (lot 60) : lire le relevé livré (`public/assets/sun/flares.json`, `scripts/generate-solar-flares.mjs` décrit la
 * source), dire lesquelles ont eu lieu un jour donné et laquelle est en cours. Pur : ni DOM, ni réseau.
 */
import { DAY_MS } from './temporal';

/** Maximum (minutes depuis 1995), minutes de montée, de déclin (0 : pas de fin relevée), force, groupe, d'où vient la place, place, saturée. */
export type FlareRow = readonly number[];

export interface FlareFile {
  source: { publisher: string; title: string; url: string; readme: string };
  epoch: string;
  /** La dernière éruption du relevé, toutes forces comprises : au-delà, personne n'a encore lu. */
  last: string;
  retrieved: string;
  /** Combien ont leur place par l'observation au sol, par leur groupe de taches, par le satellite, et combien n'en ont pas. */
  placed: { ground: number; group: number; satellite: number; none: number };
  flares: readonly FlareRow[];
}

/** D'où l'on tient la place d'une éruption, du plus sûr au moins sûr. */
export const FLARE_PLACES = ['none', 'ground', 'group', 'satellite'] as const;

export interface SunFlare {
  peakMs: number;
  startMs: number;
  /** `null` : le satellite n'a pas vu la fin, une autre éruption l'a recouverte. */
  endMs: number | null;
  /** Dixièmes de la classe M : 13 pour M1.3, 390 pour X3.9. */
  size: number;
  /** Numéro NOAA du groupe de taches ; 0 : non attribuée. */
  region: number;
  placedBy: (typeof FLARE_PLACES)[number];
  /** Longitude de Carrington et latitude, degrés. */
  lon?: number;
  lat?: number;
  /** Trop forte pour le satellite : il n'a mesuré qu'un minimum. */
  saturated: boolean;
}

const MINUTE_MS = 60_000;
/** Tenth de classe M où commence la classe X. */
export const X_CLASS = 100;

export function decodeFlare(row: FlareRow, epochMs: number): SunFlare {
  const [peak, rise, decline, size, region, how, ...rest] = row as number[];
  const placedBy = FLARE_PLACES[how!]!;
  const peakMs = epochMs + peak! * MINUTE_MS;
  const place = placedBy === 'none' ? [] : rest.splice(0, 2);
  return {
    peakMs,
    startMs: peakMs - rise! * MINUTE_MS,
    endMs: decline ? peakMs + decline * MINUTE_MS : null,
    size: size!,
    region: region!,
    placedBy,
    ...(place.length ? { lon: place[0]! / 10, lat: place[1]! / 10 } : {}),
    saturated: rest[0] === 1,
  };
}

export const decodeFlares = (file: FlareFile): SunFlare[] =>
  file.flares.map((row) => decodeFlare(row, Date.parse(file.epoch)));

/** « X3.9 », « M1.3 » : l'écriture des astronomes, la même dans toutes les langues. */
export const flareClass = ({ size }: Pick<SunFlare, 'size'>): string =>
  size >= X_CLASS
    ? `X${Math.floor(size / 10) / 10}`
    : `M${(size / 10).toFixed(1)}`;

/** Celles dont le maximum tombe ce jour UTC, dans l'ordre des heures. */
export function flaresOn(flares: readonly SunFlare[], date: Date): SunFlare[] {
  const from = Math.floor(date.getTime() / DAY_MS) * DAY_MS;
  return flares.filter(
    ({ peakMs }) => peakMs >= from && peakMs < from + DAY_MS
  );
}

/** En cours à cet instant ; sans fin relevée, le temps qu'elle avait mis à monter. */
export const isFlaring = (flare: SunFlare, timeMs: number): boolean =>
  timeMs >= flare.startMs &&
  timeMs <= (flare.endMs ?? 2 * flare.peakMs - flare.startMs);

/** Les plus fortes d'abord. */
export const strongestFlares = (
  flares: readonly SunFlare[],
  count: number
): SunFlare[] => [...flares].sort((a, b) => b.size - a.size).slice(0, count);

/** Rayon du repère, pixels : il grandit avec la force, sans prétendre à la taille de l'éruption, que personne ne publie. */
export const flareMarkPx = ({ size }: Pick<SunFlare, 'size'>): number =>
  3 + 2.2 * Math.log10(size);
