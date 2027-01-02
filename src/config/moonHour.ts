/** L'heure de la Lune à une date, et la date où il sera telle heure quelque part (lot 73). */
import { Body, GeoMoon, HelioVector } from 'astronomy-engine';
import '@/core/timeScale';
import { equatorialToScene } from '@/core/frames';
import { sunOverhead } from '@/core/groundSky';
import { moonHour } from '@/core/moonHeat';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { orientationAt } from './groundSky';

/** Le jour solaire moyen de la Lune, en jours : d'une pleine lune à l'autre. */
const LUNAR_DAY_DAYS = 29.530589;
const DAY_MS = 86_400_000;

/**
 * La longitude EST de la Lune où le Soleil est au zénith. Lue sur les vraies positions : en mode Éducatif la Lune est dessinée plus loin de la
 * Terre, et le Soleil de la scène y est à trois degrés de là.
 */
export function moonNoonLongitude(date: Date): number {
  const turn = orientationAt(
    'moon',
    flattenBodies(CELESTIAL_CONFIG).get('moon')!,
    date
  )!;
  const earth = HelioVector(Body.Earth, date);
  const moon = GeoMoon(date);
  const toSun = equatorialToScene(
    -earth.x - moon.x,
    -earth.y - moon.y,
    -earth.z - moon.z
  );
  return sunOverhead(turn, toSun).lonDeg;
}

/** L'heure, de 0 à 24, à cette longitude EST de la Lune. */
export const moonHourOn = (date: Date, lon: number): number =>
  moonHour(lon, moonNoonLongitude(date));

/** La prochaine fois qu'il sera cette heure à cette longitude. */
export function nextMoonHour(after: Date, lon: number, hour: number): Date {
  const wait = (((hour - moonHourOn(after, lon)) % 24) + 24) % 24;
  let ms = after.getTime() + (wait / 24) * LUNAR_DAY_DAYS * DAY_MS;
  // La Lune ne tourne pas autour de la Terre à vitesse égale : l'heure trouvée est à une demi-heure près, on la reprend.
  for (let i = 0; i < 3; i++) {
    const off = ((hour - moonHourOn(new Date(ms), lon) + 36) % 24) - 12;
    ms += (off / 24) * LUNAR_DAY_DAYS * DAY_MS;
  }
  return new Date(ms);
}
