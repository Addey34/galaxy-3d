/**
 * LES BOULES DE FEU (lot 42) : lire l'instantané du CNEOS (`public/assets/fireballs/events.json`), choisir ce qu'on montre à une date, et
 * tirer des mesures la masse du rocher et le point où il est entré dans l'air. Pur : ni DOM, ni réseau.
 */
import { DAY_MS } from './temporal';

/** Une ligne du fichier : instant (s), latitude, longitude, énergie (kt), altitude (km), vitesse (km/s), puis le vecteur vitesse s'il est cru. */
export type FireballRow =
  | readonly [number, number, number, number, number | null, number | null]
  | readonly [
      number,
      number,
      number,
      number,
      number | null,
      number | null,
      number,
      number,
      number,
    ];

export interface FireballFile {
  source: { publisher: string; url: string; api: string };
  /** Jour de la lecture : après lui, le fichier ne sait rien. */
  retrieved: string;
  records: number;
  withoutPlace: number;
  withoutPath: number;
  events: readonly FireballRow[];
}

export interface Fireball {
  /** Instant où l'éclat est le plus fort (ms UTC). */
  timeMs: number;
  latitudeDeg: number;
  longitudeDeg: number;
  /** Énergie totale de l'impact, en kilotonnes de TNT, CALCULÉE par la source d'après la lumière reçue. */
  energyKt: number;
  altitudeKm: number | null;
  speedKmS: number | null;
  /** Vitesse dans le repère qui tourne avec la Terre : x vers le méridien de Greenwich, z vers le pôle nord (km/s). */
  velocity: readonly [number, number, number] | null;
}

/** Fenêtre montrée : l'année qui précède la scène (une trentaine d'événements). */
export const FIREBALL_WINDOW_DAYS = 365;

/** Le jour du premier événement du relevé (un test le compare au fichier). */
export const FIREBALLS_START = Date.UTC(1988, 3, 15);

/** Joules dans une kilotonne de TNT, la valeur que la source emploie. */
export const KILOTON_J = 4.185e12;

/** Où commence le trait d'une trajectoire : la limite de l'espace, à 100 km. */
export const ENTRY_ALTITUDE_KM = 100;

const EARTH_RADIUS_KM = 6371;

export function decodeFireball(row: FireballRow): Fireball {
  const [seconds, latitudeDeg, longitudeDeg, energyKt, altitudeKm, speedKmS] =
    row;
  return {
    timeMs: seconds * 1000,
    latitudeDeg,
    longitudeDeg,
    energyKt,
    altitudeKm,
    speedKmS,
    velocity: row.length > 6 ? [row[6]!, row[7]!, row[8]!] : null,
  };
}

/**
 * La fenêtre d'une scène : l'année qui finit AU SOIR de son jour, pour que l'événement du jour y soit quelle que soit l'heure. Le fichier
 * s'arrête au jour de sa lecture : une scène plus tardive reçoit la dernière année connue. `null` avant le premier événement.
 */
export function fireballWindow(
  file: Pick<FireballFile, 'retrieved' | 'events'>,
  simulationTime: Date
): { from: number; to: number } | null {
  const evening =
    (Math.floor(simulationTime.getTime() / DAY_MS) + 1) * DAY_MS - 1;
  const known = Date.parse(`${file.retrieved}T23:59:59.999Z`);
  const to = Math.min(evening, known);
  const first = file.events[0];
  if (!first || to < first[0] * 1000) return null;
  return { from: to - FIREBALL_WINDOW_DAYS * DAY_MS, to };
}

export function fireballsIn(
  file: Pick<FireballFile, 'events'>,
  window: { from: number; to: number }
): Fireball[] {
  return file.events
    .filter(([s]) => s * 1000 > window.from && s * 1000 <= window.to)
    .map(decodeFireball);
}

/** La masse qui, à cette vitesse, porte cette énergie : m = 2E / v², en tonnes. `null` sans vitesse. */
export function massTonnes(
  ball: Pick<Fireball, 'energyKt' | 'speedKmS'>
): number | null {
  if (!ball.speedKmS) return null;
  return (2 * ball.energyKt * KILOTON_J) / (ball.speedKmS * 1000) ** 2 / 1000;
}

/** Le point où le rocher a franchi 100 km d'altitude, en remontant sa vitesse en ligne droite. `null` si une mesure manque. */
export function entryPoint(
  ball: Fireball
): { latitudeDeg: number; longitudeDeg: number } | null {
  const { velocity, altitudeKm } = ball;
  if (!velocity || altitudeKm === null || altitudeKm >= ENTRY_ALTITUDE_KM)
    return null;
  const rad = Math.PI / 180;
  const [la, lo] = [ball.latitudeDeg * rad, ball.longitudeDeg * rad];
  const r = EARTH_RADIUS_KM + altitudeKm;
  const p = [
    r * Math.cos(la) * Math.cos(lo),
    r * Math.cos(la) * Math.sin(lo),
    r * Math.sin(la),
  ];
  const speed = Math.hypot(...velocity);
  const v = velocity.map((c) => c / speed);
  const b = p[0]! * v[0]! + p[1]! * v[1]! + p[2]! * v[2]!;
  if (b >= 0) return null;
  const top = EARTH_RADIUS_KM + ENTRY_ALTITUDE_KM;
  const back = b + Math.sqrt(b * b - r * r + top * top);
  const [x, y, z] = p.map((c, i) => c - back * v[i]!) as [
    number,
    number,
    number,
  ];
  return {
    latitudeDeg: Math.asin(z / top) / rad,
    longitudeDeg: Math.atan2(y, x) / rad,
  };
}

/** Taille relative d'un repère, 0 à 1 : l'échelle est logarithmique, l'énergie va de moins de 0,1 à 441 kt. */
export function fireballWeight(energyKt: number): number {
  const [low, high] = [Math.log10(0.05), Math.log10(500)];
  return Math.min(Math.max((Math.log10(energyKt) - low) / (high - low), 0), 1);
}
