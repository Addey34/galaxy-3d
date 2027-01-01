import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Vector3 } from 'three';
import { EphemerisService } from '@/core/EphemerisService';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { flattenBodies } from './catalog';
import { CELESTIAL_CONFIG } from './bodies';
import { DATED_ROTATION_BODIES, PUBLISHED_ROTATIONS } from './datedRotation';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { impactPointsOf, landingSitesOf } from './landingSites';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LA LUMIÈRE SUR LES LIEUX OÙ LES VISITES DESCENDENT. Une visite qui fixe sa date promet la lumière de ce jour-là :
 * chaque lieu doit y être au soleil, et chaque hauteur du Soleil qu'une légende donne est recalculée ici. L'axe et la
 * phase de chaque corps sont tenus contre Horizons par `core/datedSurfaceRotation.test.ts`.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const DEG = Math.PI / 180;
const ephemeris = new EphemerisService();
const horizons = horizonsServiceFromDisk();
const catalogue = flattenBodies(CELESTIAL_CONFIG);
const script = (id: string) => TOUR_SCRIPTS.find((s) => s.id === id)!;
const placeOf = (body: string, name: string) =>
  landingSitesOf(body).find((site) => site.name === name) ??
  (
    JSON.parse(
      readFileSync(resolve(`public/assets/gazetteer/${body}.json`), 'utf-8')
    ) as { name: string; lat: number; lon: number }[]
  ).find((n) => n.name === name) ??
  [...landingSitesOf(body), ...impactPointsOf(body)].find(
    (site) => site.name === name
  )!;

/** Le nord et le méridien origine d'un corps à la date, ou `null` si sa rotation n'est pas datée. */
function frameOf(body: string, date: Date): [Vector3, Vector3] | null {
  const published = PUBLISHED_ROTATIONS.get(body);
  if (published)
    return [
      ephemeris.getPublishedPole(published, date),
      ephemeris.getPublishedMeridian(published, date),
    ];
  const astroBody = catalogue.get(body)?.astroBody;
  if (!astroBody || !DATED_ROTATION_BODIES.has(astroBody)) return null;
  return [
    ephemeris.getNorthPoleDirection(astroBody, date),
    ephemeris.getPrimeMeridianDirection(astroBody, date),
  ];
}

/** La direction du Soleil : une lune la partage avec sa planète à moins d'un centième de degré. */
function sunFrom(body: string, date: Date): Vector3 {
  const cfg = catalogue.get(body)!;
  const astroBody = cfg.astroBody ?? cfg.rotationBody;
  const helio = astroBody
    ? ephemeris.getHeliocentricAU(astroBody, date)
    : horizons.getHeliocentricAU(body, date)!.clone();
  // La lune d'un petit monde est servie autour de lui : Dimorphos autour de Didymos.
  if (!astroBody && cfg.frame === 'parentRelative') {
    const [parent] = [...catalogue].find(([, c]) => c.satellites?.[body])!;
    helio.add(horizons.getHeliocentricAU(parent, date)!);
  }
  return helio.negate().normalize();
}

function sunHeightDeg(
  body: string,
  place: { lat: number; lon: number },
  date: Date
): number | null {
  const frame = frameOf(body, date);
  if (!frame) return null;
  const [north, meridian] = frame;
  const east = north.clone().cross(meridian);
  const lat = place.lat * DEG;
  const lon = place.lon * DEG;
  const up = meridian
    .clone()
    .multiplyScalar(Math.cos(lat) * Math.cos(lon))
    .addScaledVector(east, Math.cos(lat) * Math.sin(lon))
    .addScaledVector(north, Math.sin(lat));
  return Math.asin(up.dot(sunFrom(body, date))) / DEG;
}
const subsolarLatDeg = (body: string, date: Date): number =>
  sunHeightDeg(body, { lat: 90, lon: 0 }, date)!;

interface Dive {
  tour: string;
  body: string;
  place: string;
  date: Date;
}
const dives: Dive[] = TOUR_SCRIPTS.flatMap(({ id, steps }) => {
  let body = '';
  return steps.flatMap((step, index) => {
    if (step.kind === 'flyTo') body = step.body;
    if (step.kind !== 'diveTo') return [];
    // Un événement astronomique calculé à l'exécution (`jumpToEvent`) n'a pas de date connue ici.
    const floating = steps
      .slice(0, index)
      .some((s) => s.kind === 'jumpToEvent');
    const date = floating ? null : sceneDateAt(steps, index);
    return date && frameOf(body, date)
      ? [{ tour: id, body, place: step.place, date }]
      : [];
  });
});

describe('la lumière des visites qui fixent leur date', () => {
  it('retient les plongées sur chaque corps dont la rotation est datée', () => {
    expect([...new Set(dives.map((d) => d.body))].sort()).toEqual([
      'ariel',
      'bennu',
      'callisto',
      'ceres',
      'charon',
      'churyumov-gerasimenko',
      'deimos',
      'dimorphos',
      'dione',
      'eros',
      'europa',
      'ganymede',
      'iapetus',
      'io',
      'itokawa',
      'mars',
      'mercury',
      'mimas',
      'miranda',
      'moon',
      'phobos',
      'rhea',
      'ryugu',
      'tethys',
      'titan',
      'titania',
      'triton',
      'venus',
      'vesta',
    ]);
  });

  it.each(dives.map((d) => [d.tour, d.place, d] as const))(
    '%s : %s est au soleil à l’heure de la scène',
    (_tour, _place, dive) => {
      const place = placeOf(dive.body, dive.place);
      const height = sunHeightDeg(dive.body, place, dive.date)!;
      // Venera 8 s'est posée juste après l'aube, et sa légende le dit.
      if (dive.place === 'Venera 8') {
        expect(Math.round(height)).toBe(4);
        return;
      }
      // Près d'un pôle le Soleil ne monte jamais plus haut que la colatitude : Cabeus, à 5° du pôle sud de la Lune, est au soleil à 5,7°.
      expect(height).toBeGreaterThan(
        Math.min(10, 0.9 * (90 - Math.abs(place.lat)))
      );
    }
  );

  const heightAt = (tour: string, place: string) => {
    const dive = dives.find((d) => d.tour === tour && d.place === place)!;
    return sunHeightDeg(dive.body, placeOf(dive.body, place), dive.date)!;
  };
  const said = (tour: string, pattern: RegExp) => {
    for (const locale of LOCALES)
      expect(
        script(tour)
          .steps.map((s) => (s.kind === 'caption' ? s.text[locale] : ''))
          .join(' '),
        locale
      ).toMatch(pattern);
  };

  it('les hauteurs du Soleil que les légendes donnent sont celles de la scène', () => {
    const landing = sceneDateAt(
      script('cassini-saturn-titan').steps,
      script('cassini-saturn-titan').steps.findIndex((s) => s.kind === 'diveTo')
    )!;
    const huygens = sunHeightDeg(
      'titan',
      { lat: -10.3, lon: 360 - 192.3 },
      landing
    )!;
    expect(Math.round(huygens)).toBe(56);
    expect(Math.round(heightAt('venus-titan-landings', 'Venera 9'))).toBe(55);
    said('venus-titan-landings', /4°.*55°/);
    // Hayabusa2 : « presque à la verticale ».
    expect(heightAt('touching-small-worlds', 'Hayabusa2 TD1')).toBeGreaterThan(
      85
    );
    said('cassini-saturn-titan', numberPattern(56, 0));

    expect(Math.round(heightAt('voyager2-giants', 'Hili'))).toBe(54);
    said('voyager2-giants', numberPattern(54, 0));

    expect(Math.round(heightAt('osiris-rex-bennu', 'Hokioi'))).toBe(24);
    said('osiris-rex-bennu', numberPattern(24, 0));

    expect(heightAt('uranus-sideways-system', 'Verona Rupes')).toBeLessThan(15);
    said('uranus-sideways-system', numberPattern(15, 0));
  });

  it('« Se poser sur la Lune et sur Mars » : hauteurs du Soleil, latitudes et distances dites', () => {
    const tour = 'landing-sites';
    expect(Math.round(heightAt(tour, 'Surveyor 7'))).toBe(12);
    said(tour, /12°/);
    expect(Math.round(heightAt(tour, 'Chandrayaan-3'))).toBe(18);
    said(tour, /18°/);
    const site = (body: string, name: string) => placeOf(body, name);
    expect(Math.round(site('moon', 'Chandrayaan-3').lat)).toBe(-69);
    said(tour, /69°/);
    expect(Math.round(site('mars', 'Phoenix').lat)).toBe(68);
    said(tour, /68°/);
    // La distance entre Apollo 12 et Surveyor 3, à dix mètres près comme la légende le dit.
    const a = site('moon', 'Apollo 12');
    const b = site('moon', 'Surveyor 3');
    const metres =
      Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * DEG)) *
      DEG *
      1_737_400;
    expect(Math.round(metres / 10) * 10).toBe(160);
    said(tour, /160 m/);
  });

  it('les mers de Titan : la date est au solstice d’été du nord, et l’hiver y est une nuit continue', () => {
    const { date } = dives.find((d) => d.place === 'Kraken Mare')!;
    const YEAR_MS = 365.25 * 86_400_000;
    const latitudes = Array.from({ length: 30 * 12 }, (_, month) =>
      subsolarLatDeg('titan', new Date(date.getTime() + (month / 12) * YEAR_MS))
    );
    expect(subsolarLatDeg('titan', date)).toBeGreaterThan(
      Math.max(...latitudes) - 0.01
    );
    // Le Soleil ne se lève plus à une latitude nord L quand le point subsolaire passe au sud de L − 90°.
    for (const place of ['Kraken Mare', 'Ligeia Mare'])
      expect(Math.min(...latitudes), place).toBeLessThan(
        placeOf('titan', place).lat - 90
      );
  });
});
