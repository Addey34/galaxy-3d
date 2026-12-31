/**
 * COMBIEN DE TEMPS L'OMBRE DE LA LUNE RESTE SUR UN LIEU, et la largeur apparente de la Lune et du Soleil ce jour-là (fiche de classe
 * « Pourquoi cette éclipse dure-t-elle si longtemps ? »). Module PUR.
 *
 * Le lieu est dans l'ombre tant que l'écart entre les centres des deux disques est plus petit que la différence de leurs rayons apparents.
 * Le même calcul se rejoue avec une Terre arrêtée (`turning: false`) : la différence est ce que la rotation du sol ajoute.
 *
 * LE RAYON DE LA LUNE : celui des tables d'éclipses publiées (k = 0,272281 rayon équatorial terrestre, F. Espenak, NASA), qui tient compte
 * des vallées du bord par où le Soleil passe encore. Avec le rayon moyen, chaque durée gagne environ quatre secondes.
 */
import './timeScale';
import {
  AstroTime,
  Body,
  GeoMoon,
  GeoVector,
  Observer,
  ObserverVector,
} from 'astronomy-engine';
import { KM_PER_AU } from './ScaleService';

export const ECLIPSE_MOON_RADIUS_KM = 0.272281 * 6378.137;
const SUN_RADIUS_KM = 696_000;

/** Les durées publiées que ce calcul retrouve à la seconde (`eclipseStay.test.ts`) : la fiche de classe les cite. */
export const ECLIPSE_TABLE_SOURCE = {
  publisher: 'NASA/GSFC, Fred Espenak',
  title: 'Solar Eclipses: 2021 - 2030',
  url: 'https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html',
  accessed: '2026-12-31',
} as const;

type Vec = readonly [number, number, number];
const km = (v: { x: number; y: number; z: number }): Vec => [
  v.x * KM_PER_AU,
  v.y * KM_PER_AU,
  v.z * KM_PER_AU,
];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const size = (a: Vec): number => Math.hypot(...a);

/** Le Soleil et la Lune vus d'un point (repère J2000, km, centre de la Terre à l'origine). */
function bodiesAt(ms: number): { sun: Vec; moon: Vec } {
  const time = new AstroTime(new Date(ms));
  return { sun: km(GeoVector(Body.Sun, time, true)), moon: km(GeoMoon(time)) };
}

/** Négatif tant que la Lune cache tout le Soleil : l'écart des centres moins la différence des rayons apparents (radians). */
function uncovered(ms: number, site: Vec): number {
  const { sun, moon } = bodiesAt(ms);
  const toSun = minus(sun, site);
  const toMoon = minus(moon, site);
  const cos =
    (toSun[0] * toMoon[0] + toSun[1] * toMoon[1] + toSun[2] * toMoon[2]) /
    (size(toSun) * size(toMoon));
  return (
    Math.acos(Math.min(1, cos)) -
    (Math.asin(ECLIPSE_MOON_RADIUS_KM / size(toMoon)) -
      Math.asin(SUN_RADIUS_KM / size(toSun)))
  );
}

/**
 * Secondes pendant lesquelles le Soleil est entièrement caché à `latitude`, `longitude`, autour de `near` ; 0 hors de la bande. `turning:
 * false` garde le lieu où il est au milieu de l'éclipse, comme si le sol ne tournait pas.
 */
export function totalitySeconds(
  near: Date,
  latitude: number,
  longitude: number,
  turning = true
): number {
  const observer = new Observer(latitude, longitude, 0);
  const siteAt = (ms: number): Vec =>
    km(ObserverVector(new AstroTime(new Date(ms)), observer, false));
  // Le milieu : le minimum de l'écart, par trisection sur une heure de part et d'autre.
  let low = near.getTime() - 3_600_000;
  let high = near.getTime() + 3_600_000;
  while (high - low > 10) {
    const a = low + (high - low) / 3;
    const b = high - (high - low) / 3;
    if (uncovered(a, siteAt(a)) < uncovered(b, siteAt(b))) high = b;
    else low = a;
  }
  const middle = (low + high) / 2;
  const fixed = siteAt(middle);
  const gap = (ms: number): number =>
    uncovered(ms, turning ? siteAt(ms) : fixed);
  if (gap(middle) >= 0) return 0;
  const edge = (side: 1 | -1): number => {
    let inside = 0;
    let outside = 1_200_000;
    while (outside - inside > 10) {
      const half = (inside + outside) / 2;
      if (gap(middle + side * half) < 0) inside = half;
      else outside = half;
    }
    return inside;
  };
  return (edge(1) + edge(-1)) / 1000;
}

/** La largeur apparente de la Lune ou du Soleil vue du centre de la Terre, en degrés, et la distance qui la donne, en km. */
export function apparentWidth(
  body: 'sun' | 'moon',
  at: Date
): { degrees: number; distanceKm: number } {
  const distanceKm = size(bodiesAt(at.getTime())[body]);
  const radius = body === 'sun' ? SUN_RADIUS_KM : ECLIPSE_MOON_RADIUS_KM;
  return {
    degrees: (2 * Math.asin(radius / distanceKm) * 180) / Math.PI,
    distanceKm,
  };
}
