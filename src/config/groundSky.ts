/**
 * LES MONDES D'OÙ L'ON PEUT REGARDER LE CIEL (lot 37) : leur orientation à une date, et ce que leur air laisse voir.
 *
 * Un monde entre ici s'il a un sol et une rotation DATÉE (`config/datedRotation`) : sans elle, on ne saurait pas de quel côté du ciel
 * regarder. Les quatre géantes n'ont pas de sol, leurs cartes n'ont pas de méridien daté : elles en sont absentes par la même règle.
 */
import {
  Body,
  MakeTime,
  RotateVector,
  Rotation_EQD_EQJ,
  SiderealTime,
  Vector,
} from 'astronomy-engine';
import '@/core/timeScale';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene } from '@/core/frames';
import type { V3 } from '@/core/groundSky';
import { solarDayDays } from '@/core/localDaylight';
import type { CelestialBodyConfig } from '@/types';
import { DATED_ROTATION_BODIES, PUBLISHED_ROTATIONS } from './datedRotation';

const ephemeris = new EphemerisService();

const datedBody = (cfg: CelestialBodyConfig): Body | null => {
  const body = cfg.rotationBody ?? cfg.astroBody;
  return cfg.astroBody &&
    body &&
    (cfg.astroBody === Body.Earth || DATED_ROTATION_BODIES.has(cfg.astroBody))
    ? body
    : null;
};

export const hasGroundSky = (name: string, cfg: CelestialBodyConfig): boolean =>
  cfg.kind !== 'star' &&
  (PUBLISHED_ROTATIONS.has(name) || datedBody(cfg) !== null);

/**
 * La Terre se lit sur le TEMPS SIDÉRAL et l'équateur de la date : le méridien du modèle de l'UAI y est grossier, il levait le Soleil deux
 * minutes trop tôt sur Paris.
 */
function earthAt(date: Date): { pole: V3; meridian: V3 } {
  const time = MakeTime(date);
  const turn = Rotation_EQD_EQJ(time);
  const toScene = (x: number, y: number, z: number): V3 => {
    const v = RotateVector(turn, new Vector(x, y, z, time));
    return equatorialToScene(v.x, v.y, v.z);
  };
  const angle = (SiderealTime(time) * Math.PI) / 12;
  return {
    pole: toScene(0, 0, 1),
    meridian: toScene(Math.cos(angle), Math.sin(angle), 0),
  };
}

/** L'axe nord et le méridien origine d'un monde à une date, dans le repère de la scène. */
export function orientationAt(
  name: string,
  cfg: CelestialBodyConfig,
  date: Date
): { pole: V3; meridian: V3 } | null {
  const published = PUBLISHED_ROTATIONS.get(name);
  if (published)
    return {
      pole: ephemeris.getPublishedPole(published, date),
      meridian: ephemeris.getPublishedMeridian(published, date),
    };
  const body = datedBody(cfg);
  if (body === Body.Earth) return earthAt(date);
  return body
    ? {
        pole: ephemeris.getNorthPoleDirection(body, date),
        meridian: ephemeris.getPrimeMeridianDirection(body, date),
      }
    : null;
}

/**
 * Le jour solaire d'un monde, en jours, SIGNÉ : négatif quand il tourne à l'envers de son nord (Vénus, Triton, les lunes d'Uranus), et le
 * Soleil y traverse le ciel dans l'autre sens. Le signe de la vitesse du catalogue n'est pas sûr (Triton l'a, Vénus non) : le sens se lit sur le méridien.
 */
export function solarDayOf(
  name: string,
  cfg: CelestialBodyConfig,
  yearDays: number,
  date: Date
): number | null {
  if (!cfg.rotationSpeed) return null;
  const turn = (2 * Math.PI) / Math.abs(cfg.rotationSpeed) / 86_400;
  const now = orientationAt(name, cfg, date);
  const soon = orientationAt(name, cfg, new Date(date.getTime() + 600_000));
  if (!now || !soon)
    return solarDayDays(Math.sign(cfg.rotationSpeed) * turn, yearDays);
  const [a, b, p] = [now.meridian, soon.meridian, now.pole];
  const spin =
    p.x * (a.y * b.z - a.z * b.y) +
    p.y * (a.z * b.x - a.x * b.z) +
    p.z * (a.x * b.y - a.y * b.x);
  return solarDayDays(spin < 0 ? -turn : turn, yearDays);
}

/**
 * Ce que l'air fait au ciel : `clear` (bleu le jour, étoiles la nuit), `dust` (ocre le jour), `veiled` (on ne voit jamais les astres du
 * sol, et la vue le dit). Absent : pas d'air qui compte, le ciel est noir même en plein jour.
 */
export type GroundAir = 'clear' | 'dust' | 'veiled';
export const GROUND_AIR: Readonly<Record<string, GroundAir>> = {
  earth: 'clear',
  mars: 'dust',
  venus: 'veiled',
  titan: 'veiled',
};

/**
 * Albédo géométrique (bande V, NSSDCA) des mondes que la règle des textures ne porte pas (`displayAlbedo.json` exclut les atmosphères) :
 * il ne sert ici qu'à l'éclat. `groundSky.test.ts` les relit dans le relevé.
 */
export const CLOUDED_ALBEDO: Readonly<Record<string, number>> = {
  venus: 0.689,
  earth: 0.434,
  mars: 0.17,
  jupiter: 0.538,
  saturn: 0.499,
  uranus: 0.488,
  neptune: 0.442,
};

/** Le fuseau horaire des villes livrées en 3D, par identifiant de leur jeu : l'heure qu'un habitant lit à sa montre. */
const ZONES: readonly (readonly [string, string])[] = [
  ['-bdtopo', 'Europe/Paris'],
  ['-3dbag', 'Europe/Amsterdam'],
  ['-plateau', 'Asia/Tokyo'],
  ['-lod2', 'Europe/Berlin'],
  ['vienna', 'Europe/Vienna'],
  ['nairobi', 'Africa/Nairobi'],
  ['newyork', 'America/New_York'],
  ['boston', 'America/New_York'],
  ['miami', 'America/New_York'],
  ['toronto', 'America/Toronto'],
  ['chicago', 'America/Chicago'],
  ['london', 'Europe/London'],
  ['singapore', 'Asia/Singapore'],
  ['sydney', 'Australia/Sydney'],
  ['melbourne', 'Australia/Melbourne'],
  ['sanfrancisco', 'America/Los_Angeles'],
  ['losangeles', 'America/Los_Angeles'],
  ['seattle', 'America/Los_Angeles'],
  ['lasvegas', 'America/Los_Angeles'],
  ['buenosaires', 'America/Argentina/Buenos_Aires'],
  ['saopaulo', 'America/Sao_Paulo'],
  ['warsaw', 'Europe/Warsaw'],
  ['stockholm', 'Europe/Stockholm'],
  ['prague', 'Europe/Prague'],
  ['oslo', 'Europe/Oslo'],
];
export const cityZone = (setId: string): string | null =>
  ZONES.find(([part]) => setId.includes(part))?.[1] ?? null;
