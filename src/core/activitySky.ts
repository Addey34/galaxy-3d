/**
 * CE QU'UNE ACTIVITÉ MESURE DANS LE CIEL (lot 31, 2026-12-31), à côté de `activityMeasures.ts` : la marche des planètes vue de la Terre,
 * les saisons d'une autre planète, ce qu'une lune dit de la masse de sa planète. Module PUR, positions d'astronomy-engine dans la
 * convention de temps de la scène.
 */
import './timeScale';
import {
  Body,
  Ecliptic,
  GeoVector,
  HelioDistance,
  HelioVector,
  RotationAxis,
} from 'astronomy-engine';
import { G_SI } from '@/config/factSources';
import type { PlanetSeason } from './planetSeasons';
import { KM_PER_AU } from './ScaleService';

const DAY_MS = 86_400_000;

/** Tous les combien deux mobiles se retrouvent alignés, jours : la différence de leurs vitesses de tour. */
export const synodicDays = (innerDays: number, outerDays: number): number =>
  1 / (1 / innerDays - 1 / outerDays);

/** Le voyage d'une demi-ellipse entre deux planètes, jours : sa largeur est la somme des deux orbites (loi de Kepler). */
export const halfEllipseTripDays = (
  innerDays: number,
  outerDays: number
): number => {
  const far = (outerDays / innerDays) ** (2 / 3);
  return (innerDays / 2) * ((1 + far) / 2) ** 1.5;
};

/** La masse (kg) de l'astre dont une lune fait le tour, d'après sa distance et sa durée (loi de Kepler). */
export const centralMassKg = (distanceAu: number, periodDays: number): number =>
  (4 * Math.PI ** 2 * (distanceAu * KM_PER_AU * 1000) ** 3) /
  (G_SI * (periodDays * 86_400) ** 2);

/** Avance d'une planète devant les étoiles, vue de la Terre, degrés par jour ; négative quand elle recule. */
function driftDegPerDay(body: Body, ms: number): number {
  const at = (t: number): number =>
    Ecliptic(GeoVector(body, new Date(t), true)).elon;
  const step = DAY_MS / 4;
  return (
    ((((at(ms + step) - at(ms - step) + 540) % 360) - 180) * DAY_MS) /
    (2 * step)
  );
}

/** L'instant où `value` change de signe entre deux dates qui l'encadrent. */
function crossing(value: (ms: number) => number, a: number, b: number): number {
  let [low, high] = [a, b];
  const sign = Math.sign(value(low));
  if (sign === Math.sign(value(high)))
    throw new Error('aucun changement de signe entre ces dates');
  while (high - low > 60_000) {
    const middle = (low + high) / 2;
    if (Math.sign(value(middle)) === sign) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Le recul d'une planète extérieure autour de cette opposition : ses deux arrêts, et le chemin parcouru à l'envers. */
export function retrogradeLoop(
  body: Body,
  opposition: Date
): { start: Date; end: Date; days: number; degrees: number } {
  const drift = (ms: number): number => driftDegPerDay(body, ms);
  const middle = opposition.getTime();
  const reach = 100 * DAY_MS;
  const start = crossing(drift, middle - reach, middle);
  const end = crossing(drift, middle, middle + reach);
  const at = (ms: number): number =>
    Ecliptic(GeoVector(body, new Date(ms), true)).elon;
  return {
    start: new Date(start),
    end: new Date(end),
    days: (end - start) / DAY_MS,
    degrees: (at(start) - at(end) + 360) % 360,
  };
}

/** Combien de fois plus de soleil une planète reçoit au plus près qu'au plus loin. */
export function sunlightRange(body: Body, periodDays: number): number {
  let [near, far] = [Infinity, 0];
  const start = Date.UTC(2026, 0, 1);
  for (let day = 0; day < periodDays; day += periodDays / 2000) {
    const r = HelioDistance(body, new Date(start + day * DAY_MS));
    near = Math.min(near, r);
    far = Math.max(far, r);
  }
  return (far / near) ** 2;
}

/** La latitude où le Soleil est au zénith sur une planète, degrés. */
export function sunLatitudeOn(body: Body, ms: number): number {
  const date = new Date(ms);
  const { north } = RotationAxis(body, date);
  const p = HelioVector(body, date);
  const dot = -(north.x * p.x + north.y * p.y + north.z * p.z);
  return (Math.asin(dot / Math.hypot(p.x, p.y, p.z)) * 180) / Math.PI;
}

/** Les saisons de l'hémisphère nord d'une planète à partir de `after` : le début de chacune et sa durée en jours terrestres. */
export function planetSeasons(
  body: Body,
  after: Date,
  periodDays: number
): Record<PlanetSeason, { start: Date; days: number }> {
  const latitude = (ms: number): number => sunLatitudeOn(body, ms);
  const slope = (ms: number): number =>
    latitude(ms + DAY_MS) - latitude(ms - DAY_MS);
  const step = (periodDays / 60) * DAY_MS;
  // Les quatre tournants : la latitude s'annule aux équinoxes, sa pente aux solstices.
  const turns: { season: PlanetSeason; ms: number }[] = [];
  for (let t = after.getTime(); turns.length < 5; t += step)
    for (const [value, rising, falling] of [
      [latitude, 'spring', 'autumn'],
      [slope, 'winter', 'summer'],
    ] as const) {
      const [a, b] = [value(t), value(t + step)];
      if (Math.sign(a) === Math.sign(b)) continue;
      turns.push({
        season: a < 0 ? rising : falling,
        ms: crossing(value, t, t + step),
      });
    }
  turns.sort((a, b) => a.ms - b.ms);
  return Object.fromEntries(
    turns
      .slice(0, 4)
      .map(({ season, ms }, i) => [
        season,
        { start: new Date(ms), days: (turns[i + 1]!.ms - ms) / DAY_MS },
      ])
  ) as Record<PlanetSeason, { start: Date; days: number }>;
}
