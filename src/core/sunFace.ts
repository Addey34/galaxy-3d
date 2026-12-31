/**
 * LE CENTRE DU DISQUE DU SOLEIL VU DE LA TERRE (lot 29, 2026-12-31) : sa longitude de Carrington à une date, par le modèle de
 * rotation de l'UAI que porte astronomy-engine. Module pur, lu à la construction et par les tests : l'application, elle, oriente le
 * globe entier (`OrbitalMechanics.syncAxesFromEphemeris`), et `sunSpots.test.ts` vérifie que les deux disent la même chose.
 */
import { Body } from 'astronomy-engine';
import { EphemerisService } from './EphemerisService';

const ephemeris = new EphemerisService();
const DEG = Math.PI / 180;
/** Temps de lumière du Soleil à la Terre : le disque qu'on voit est celui d'il y a 499 s. */
const LIGHT_MS = 499_000;

export function centralLongitudeDeg(ms: number): number {
  const seen = new Date(ms - LIGHT_MS);
  const north = ephemeris.getNorthPoleDirection(Body.Sun, seen);
  const meridian = ephemeris.getPrimeMeridianDirection(Body.Sun, seen);
  const east = north.clone().cross(meridian);
  const earth = ephemeris.getHeliocentricAU(Body.Earth, new Date(ms));
  const lon = Math.atan2(earth.dot(east), earth.dot(meridian)) / DEG;
  return (lon + 360) % 360;
}

/** Écart d'une longitude au centre du disque, de −180 à 180 : positif vers le bord droit, où la rotation emporte les taches. */
export const fromCentreDeg = (lon: number, ms: number): number =>
  ((lon - centralLongitudeDeg(ms) + 540) % 360) - 180;
