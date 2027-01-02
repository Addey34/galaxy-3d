import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { orientationAt } from '@/config/groundSky';
import { Body, HelioVector } from 'astronomy-engine';
import { equatorialToScene } from './frames';
import { groundFrame } from './groundSky';
import {
  alongGround,
  CLOSE_DEVILS,
  devilMoment,
  devilPuffs,
  DEVIL_VIEWS,
  isDevilView,
  sameOnEarth,
  THINNEST,
  WIND_DEVILS,
  type DevilFile,
  type DevilView,
} from './dustDevils';

const FILE = JSON.parse(
  readFileSync('public/assets/dust-devils/index.json', 'utf8')
) as DevilFile;
const TOUR = JSON.parse(
  readFileSync('src/registry/tours/mars-dust-devils.json', 'utf8')
) as {
  steps: {
    kind: string;
    view?: string;
    date?: { $date: string };
    text?: Record<string, string>;
  }[];
};

/** La hauteur du Soleil et l'heure solaire d'un lieu de Mars, par les orientations de la SCÈNE (pas par l'horloge du générateur). */
function sunAt(lat: number, lon: number, at: string) {
  const date = new Date(at);
  const cfg = flattenBodies(CELESTIAL_CONFIG).get('mars')!;
  const turn = orientationAt('mars', cfg, date)!;
  const mars = HelioVector(Body.Mars, date);
  const sun = equatorialToScene(-mars.x, -mars.y, -mars.z);
  const far = Math.hypot(sun.x, sun.y, sun.z);
  const { up } = groundFrame(turn.pole, turn.meridian, lat, lon);
  const high =
    (Math.asin((up.x * sun.x + up.y * sun.y + up.z * sun.z) / far) * 180) /
    Math.PI;
  const level = groundFrame(turn.pole, turn.meridian, 0, lon);
  const over = level.up.x * sun.x + level.up.y * sun.y + level.up.z * sun.z;
  const east =
    level.east.x * sun.x + level.east.y * sun.y + level.east.z * sun.z;
  return { high, hour: 12 - (Math.atan2(east, over) * 12) / Math.PI };
}

describe('les tourbillons de Mars', () => {
  it('le relevé raconte chacun de ceux que le menu propose', () => {
    expect(FILE.told.map(({ id }) => id)).toEqual([
      ...CLOSE_DEVILS,
      ...WIND_DEVILS,
    ]);
    expect(new Set(DEVIL_VIEWS).size).toBe(DEVIL_VIEWS.length);
    expect(isDevilView('all')).toBe(true);
    expect(isDevilView('dune')).toBe(false);
  });

  it('dans la scène, il est bien l’heure publiée au lieu publié, et il fait jour', () => {
    for (const { id, lat, lon, at, hour } of FILE.told) {
      const sun = sunAt(lat, lon, at);
      expect(Math.abs(sun.hour - (hour ?? 13)), id).toBeLessThan(0.06);
      expect(sun.high, id).toBeGreaterThan(5);
    }
  });

  it('la carte d’une saison se regarde en plein jour', () => {
    for (const { lat, lon, at } of Object.values(FILE.views)) {
      const sun = sunAt(lat, lon, at);
      expect(Math.abs(sun.hour - 12.5)).toBeLessThan(0.06);
      expect(sun.high).toBeGreaterThan(40);
    }
  });

  it('les dates des vents sont celles de leurs noms', () => {
    for (const { id, at } of FILE.told)
      if (id.startsWith('wind-')) expect(at.slice(0, 10)).toBe(id.slice(5));
  });

  it('la carte porte ce que l’article en dit : le sud surtout en été du sud, entre 50 et 60 degrés', () => {
    expect(FILE.devils.length).toBeGreaterThan(340);
    expect(FILE.devils.length).toBeLessThan(FILE.seen);
    const south = FILE.devils.filter(([lat]) => lat < 0);
    const counts = [0, 1, 2, 3].map(
      (season) => south.filter((row) => row[2] === season).length
    );
    expect(Math.max(...counts)).toBe(counts[3]);
    const bands = [30, 40, 50, 60, 70].map(
      (from) =>
        south.filter(
          ([lat, , season]) => season === 3 && -lat >= from && -lat < from + 10
        ).length
    );
    expect(Math.max(...bands)).toBe(bands[2]);
  });

  it('le vent le plus fort ne pousserait, dans l’air de la Terre, que comme une brise', () => {
    const felt = sameOnEarth(FILE.fastestMs, FILE) * 3.6;
    expect(felt).toBeGreaterThan(16);
    expect(felt).toBeLessThan(19);
  });

  it('un chemin sur le sol va dans la bonne direction, de la bonne longueur', () => {
    const north = alongGround(10, 20, 0, 59.16, 3389.5);
    expect(north.lat).toBeCloseTo(11, 2);
    expect(north.lon).toBeCloseTo(20, 6);
    const west = alongGround(0, 20, 270, 59.16, 3389.5);
    expect(west.lon).toBeCloseTo(19, 2);
    expect(west.lat).toBeCloseTo(0, 6);
  });

  it('la colonne ne dépasse jamais sa hauteur, et s’évase vers le haut', () => {
    for (const turn of [0, 0.3, 4.7]) {
      const puffs = devilPuffs(0.2, turn);
      expect(Math.max(...puffs.map(([up, , r]) => up + r))).toBeLessThanOrEqual(
        1
      );
      const spread = (from: number, to: number): number =>
        Math.max(
          ...puffs
            .filter(([up]) => up >= from && up < to)
            .map(([, aside]) => Math.abs(aside))
        );
      expect(spread(0.6, 0.9)).toBeGreaterThan(spread(0, 0.15));
    }
    const thin = devilPuffs(0.001, 0);
    expect(Math.max(...thin.map(([, aside]) => Math.abs(aside)))).toBeLessThan(
      THINNEST * 1.5
    );
  });

  it('la visite montre chaque tourbillon à son heure', () => {
    let date = '';
    let shown = 0;
    for (const step of TOUR.steps) {
      if (step.kind === 'jumpToDate') date = step.date!.$date;
      if (step.kind !== 'showDustDevils') continue;
      shown++;
      expect(Date.parse(date), step.view).toBe(
        devilMoment(FILE, step.view as DevilView).getTime()
      );
    }
    expect(shown).toBe(6);
  });
});
