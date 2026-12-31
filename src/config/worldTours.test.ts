import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Vector3 } from 'three';
import { GeoMoon } from 'astronomy-engine';
import type { TourStep } from '@/core/tourEngine';
import { EphemerisService } from '@/core/EphemerisService';
import { eclipticToScene, equatorialToScene } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { keplerianPositionEcliptic } from '@/core/kepler';
import { KM_PER_AU } from '@/core/scaleTransition';
import { cardEn } from '@/i18n/dict-card-en';
import { cardEs } from '@/i18n/dict-card-es';
import { cardFr } from '@/i18n/dict-card-fr';
import { cardPtBR as cardPt } from '@/i18n/dict-card-pt-BR';
import { ARTICLE_SHAPES } from './articleShapes';
import publishedOrbits from './publishedOrbits.json';
import { HAUMEA_OCCULTATION, QUAOAR_OCCULTATION } from './ringStructures';
import { flattenBodies } from './catalog';
import { SURFACE_SEEN_BY_BODY } from './colorNature';
import { CELESTIAL_CONFIG } from './bodies';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES VISITES DES MONDES QUI N'EN AVAIENT AUCUNE (2026-12-25) : chaque distance, chaque taille dans le ciel et chaque
 * taille d'un lieu que leurs légendes donnent est RECALCULÉE ici, à la date où la légende s'affiche, sur les positions
 * que l'application sert, puis cherchée dans les quatre langues. Une éphéméride régénérée qui déplace un corps fait
 * donc rougir la phrase qu'elle rend fausse.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const DEG = Math.PI / 180;
/** Le diamètre moyen de la pleine Lune dans le ciel : 3 474,8 km vus à 384 400 km. */
const FULL_MOON_DEG = (2 * Math.atan(3474.8 / 2 / 384_400)) / DEG;
const catalogue = flattenBodies(CELESTIAL_CONFIG);
const ephemeris = new EphemerisService();
const horizons = horizonsServiceFromDisk();
const PARENT = new Map<string, string>();
for (const [parent, cfg] of catalogue)
  for (const moon of Object.keys(cfg.satellites ?? {})) {
    if (parent !== 'sun') PARENT.set(moon, parent);
  }

/** La position héliocentrique que la scène dessine : relative à son parent pour une lune. */
function position(name: string, date: Date): Vector3 {
  // La Lune dessinée : comptée depuis la Terre dessinée, qui est au barycentre (`core/moonCentre.ts`).
  if (name === 'moon') return horizons.getCentreAU(name, date)!;
  const parent = PARENT.get(name);
  const relative = parent && horizons.getParentRelativeAU(name, parent, date);
  if (parent && relative) return position(parent, date).add(relative);
  // Les lunes d'Hauméa, qu'Horizons ne sert pas : l'ellipse ajustée sur un article.
  const published = catalogue.get(name)?.publishedOrbit;
  if (parent && published) {
    const at = keplerianPositionEcliptic(
      catalogue.get(name)!.relativeOrbitalElements!,
      date
    );
    return position(parent, date).add(eclipticToScene(at.x, at.y, at.z));
  }
  const served = horizons.getHeliocentricAU(name, date);
  if (served) return served.clone();
  const { astroBody } = catalogue.get(name)!;
  return ephemeris.getHeliocentricAU(astroBody!, date).clone();
}
const distanceKm = (a: string, b: string, date: Date): number =>
  position(a, date).sub(position(b, date)).length() * KM_PER_AU;
const radiusKm = (name: string): number =>
  catalogue.get(name)!.realData!.radiusKm!;
/** La largeur d'un corps dans le ciel d'un autre, en degrés. */
const widthDeg = (body: string, from: string, date: Date): number =>
  (2 * Math.asin(radiusKm(body) / distanceKm(body, from, date))) / DEG;
/** La part éclairée du disque de `body` vu depuis `from`. */
function litShare(body: string, from: string, date: Date): number {
  const at = position(body, date);
  const view = position(from, date).sub(at).normalize();
  return (1 + view.dot(at.negate().normalize())) / 2;
}

const steps = (id: string): readonly TourStep[] =>
  TOUR_SCRIPTS.find((s) => s.id === id)!.steps;
/** La légende numéro `rank` d'une visite (à partir de 1) et la date de la scène à ce moment-là. */
function captionOf(id: string, rank: number) {
  const list = steps(id);
  const index = list
    .map((step, i) => (step.kind === 'caption' ? i : -1))
    .filter((i) => i >= 0)[rank - 1]!;
  const step = list[index] as Extract<TourStep, { kind: 'caption' }>;
  return { text: step.text, date: sceneDateAt(list, index)! };
}
const says = (id: string, rank: number, value: number, decimals = 0) => {
  for (const locale of LOCALES)
    expect(captionOf(id, rank).text[locale], `${id} ${rank} ${locale}`).toMatch(
      numberPattern(value, decimals)
    );
};

/** Les légendes d'un événement qui n'en citent pas la vitesse. */
const WITHOUT_SPEED = new Set([
  'pluto-family 1',
  'moon-lro-artemis 6',
  'ulysses-stereo-sun 3',
  'moon-india-japan 2',
  'moon-india-japan 4',
  'sun-sentinels 1',
  'oldest-light 1',
]);

describe('les distances que les légendes donnent sont celles de la scène', () => {
  it.each([
    ['jupiter-moons', 2, 'amalthea', 'jupiter'],
    ['jupiter-moons', 7, 'callisto', 'jupiter'],
    ['mars-express-moons', 3, 'mars-express', 'phobos'],
    ['mars-express-moons', 5, 'phobos', 'mars'],
    ['jwst-l2', 1, 'jwst', 'earth'],
    ['jwst-l2', 2, 'jwst', 'earth'],
    ['jwst-l2', 3, 'jwst', 'earth'],
    ['saturn-icy-moons', 1, 'mimas', 'saturn'],
    ['saturn-icy-moons', 8, 'iapetus', 'saturn'],
    ['pluto-family', 4, 'charon', 'pluto'],
    ['pluto-family', 5, 'styx', 'pluto'],
    ['pluto-family', 8, 'hydra', 'pluto'],
    ['once-seen-moons', 2, 'umbriel', 'uranus'],
    ['once-seen-moons', 5, 'proteus', 'neptune'],
    ['apophis-2029', 2, 'apophis', 'earth'],
    ['moon-lro-artemis', 3, 'grail-a', 'grail-b'],
    ['venus-express-akatsuki', 5, 'akatsuki', 'venus'],
    ['space-telescopes', 2, 'chandra', 'earth'],
  ] as const)('%s, légende %i : %s à %s', (id, rank, a, b) => {
    says(id, rank, distanceKm(a, b, captionOf(id, rank).date));
  });

  it.each([
    ['mars-express-moons', 1],
    ['psyche-europa-clipper', 1],
    ['psyche-europa-clipper', 2],
    ['psyche-europa-clipper', 3],
    ['psyche-europa-clipper', 5],
    ['pluto-family', 1],
    ['apophis-2029', 4],
    ['pioneers-jupiter-saturn', 1],
    ['pioneers-jupiter-saturn', 2],
    ['pioneers-jupiter-saturn', 3],
    ['moon-lro-artemis', 1],
    ['moon-lro-artemis', 5],
    ['moon-lro-artemis', 6],
    ['venus-express-akatsuki', 1],
    ['venus-express-akatsuki', 3],
    ['venus-express-akatsuki', 4],
    ['mars-odyssey-insight', 1],
    ['mars-odyssey-insight', 2],
    ['mars-odyssey-insight', 4],
    ['deep-impact-comets', 1],
    ['deep-impact-comets', 2],
    ['deep-impact-comets', 3],
    ['space-telescopes', 1],
    ['ulysses-stereo-sun', 1],
    ['ulysses-stereo-sun', 3],
    ['moon-water', 2],
    ['moon-india-japan', 1],
    ['moon-india-japan', 2],
    ['moon-india-japan', 4],
    ['sun-sentinels', 1],
    ['oldest-light', 1],
    ['mariner-2-venus', 3],
  ] as const)('%s, légende %i : la distance de l’événement', (id, rank) => {
    const { date } = captionOf(id, rank);
    const crafts = steps(id).flatMap((s) =>
      s.kind === 'jumpToMissionEvent' ? [s.craft] : []
    );
    const record = MEASURED_EVENTS.find(
      (e) => crafts.includes(e.probe) && Date.parse(e.at) === date.getTime()
    )!;
    says(id, rank, record.km);
    if (!WITHOUT_SPEED.has(`${id} ${rank}`)) says(id, rank, record.speedKmS, 2);
  });

  it('les engins des lots 4 et 5 : altitudes, plus loin, plus près, direction', () => {
    const at = (iso: string) => new Date(iso);
    /** Le plus petit et le plus grand d'une distance, relevée toutes les `minutes` sur `hours` heures. */
    const range = (
      a: string,
      b: string,
      from: string,
      hours: number,
      minutes: number
    ) => {
      const start = Date.parse(from);
      const km = Array.from(
        { length: Math.floor((hours * 60) / minutes) + 1 },
        (_, i) => distanceKm(a, b, new Date(start + i * minutes * 60_000))
      );
      return [Math.min(...km), Math.max(...km)] as const;
    };

    // LRO ce jour-là, au-dessus du niveau moyen de la Lune (1 737,4 km).
    const [low, high] = range('lro', 'moon', '2009-09-20T00:00:00Z', 24, 2);
    says('moon-lro-artemis', 2, low - 1_737.4);
    says('moon-lro-artemis', 2, high - 1_737.4);
    // Orion au plus loin, à une centaine de km près : la NASA donne 432 210 km d'altitude (268 563 milles), soit 438 588 km du centre ;
    // la route servie en est à moins de 0,1 % (son pas est de 12 h).
    const FARTHEST_KM = 432_210 + 6_378;
    says('moon-lro-artemis', 4, Math.round(FARTHEST_KM / 100) * 100);
    const orion = captionOf('moon-lro-artemis', 4).date;
    expect(
      Math.abs(distanceKm('artemis-1', 'earth', orion) / FARTHEST_KM - 1)
    ).toBeLessThan(0.001);
    const [, artemis] = range(
      'artemis-1',
      'earth',
      '2022-11-28T06:00:00Z',
      30,
      5
    );
    expect(artemis - distanceKm('artemis-1', 'earth', orion)).toBeLessThan(100);
    // Artemis II depuis le VRAI centre de la Terre : la Terre dessinée est au barycentre, et l'engin suit la Lune à cette heure.
    const fromEarth = (date: Date) => {
      const { x, y, z } = GeoMoon(date);
      return (
        position('artemis-2', date)
          .sub(position('moon', date))
          .add(equatorialToScene(x, y, z))
          .length() * KM_PER_AU
      );
    };
    const { date: passage } = captionOf('moon-lro-artemis', 7);
    says('moon-lro-artemis', 7, fromEarth(passage));
    const farthest = Math.max(
      ...Array.from({ length: 31 }, (_, i) =>
        fromEarth(new Date(passage.getTime() + i * 60_000))
      )
    );
    says('moon-lro-artemis', 7, farthest);

    // Venus Express au ras des nuages, puis une demi-journée plus tard (rayon de Vénus : 6 052 km).
    const { date: dive } = captionOf('venus-express-akatsuki', 2);
    const altitude = distanceKm('venus-express', 'venus', dive) - 6_052;
    expect(Math.abs(altitude - 240)).toBeLessThan(10);
    says('venus-express-akatsuki', 2, 240);
    expect(
      distanceKm(
        'venus-express',
        'venus',
        new Date(dive.getTime() + 12 * 3_600_000)
      ) - 6_052
    ).toBeGreaterThan(66_000);
    // Akatsuki, cinq jours avant d'être au plus loin.
    const { date: far } = captionOf('venus-express-akatsuki', 5);
    const [near] = range(
      'akatsuki',
      'venus',
      new Date(far.getTime() - 6 * 86_400_000).toISOString(),
      48,
      10
    );
    expect(near).toBeLessThan(16_000);

    // Les télescopes, au même instant, de part et d'autre de la Terre.
    const { date: june } = captionOf('space-telescopes', 2);
    const [dip] = range('chandra', 'earth', '2026-06-01T04:20:00Z', 64, 2);
    expect(Math.abs(dip - 17_067)).toBeLessThan(15);
    for (const [rank, craft, day] of [
      [3, 'soho', true],
      [4, 'euclid', false],
    ] as const) {
      says('space-telescopes', rank, distanceKm(craft, 'earth', june) / 1e6, 2);
      if (day) expect(litShare('earth', craft, june)).toBeGreaterThan(0.95);
      else expect(litShare('earth', craft, june)).toBeLessThan(0.08);
    }
    const kepler = captionOf('space-telescopes', 5).date;
    says(
      'space-telescopes',
      5,
      Math.round(distanceKm('kepler', 'earth', kepler) / 1e6)
    );
    expect(distanceKm('kepler', 'earth', kepler)).toBeGreaterThan(
      distanceKm('sun', 'earth', kepler)
    );
    const roman = captionOf('space-telescopes', 6).date;
    says('space-telescopes', 6, distanceKm('roman', 'earth', roman) / 1e6, 2);
    expect(litShare('earth', 'roman', roman)).toBeLessThan(0.08);

    // Pioneer 10 au dernier signal, et le demi-tour de Pioneer 11.
    const { date: last } = captionOf('pioneers-jupiter-saturn', 4);
    const milliards = distanceKm('pioneer-10', 'sun', last) / 1e9;
    says('pioneers-jupiter-saturn', 4, milliards, 1);
    says('pioneers-jupiter-saturn', 4, (milliards * 1e9) / KM_PER_AU);
    expect(
      distanceKm('pioneer-10', 'earth', last) / 299_792.458 / 3600
    ).toBeGreaterThan(11);

    // Ulysses sous le Soleil, les jumelles de part et d'autre, STEREO-A qui nous rattrape.
    const latitude = (iso: string) => {
      const p = position('ulysses', at(iso));
      return Math.asin(p.y / p.length()) / DEG;
    };
    expect(latitude('1994-10-04T00:00:00Z')).toBeCloseTo(-79, 0);
    expect(latitude('1995-08-19T00:00:00Z')).toBeCloseTo(79, 0);
    says('ulysses-stereo-sun', 2, 79);
    const apart = (iso: string) =>
      position('stereo-a', at(iso)).angleTo(position('stereo-b', at(iso))) /
      DEG;
    expect(apart('2011-02-06T00:00:00Z')).toBeGreaterThan(179);
    const { date: lap } = captionOf('ulysses-stereo-sun', 5);
    says(
      'ulysses-stereo-sun',
      5,
      distanceKm('stereo-a', 'earth', lap) / 1e6,
      1
    );
  });

  it('les astéroïdes à lunes : tailles, orbites et anneaux des fiches', () => {
    const id = 'asteroid-moons-rings';
    says(id, 1, 2 * radiusKm('eugenia'));
    says(id, 2, 2 * radiusKm('sylvia'));
    const orbit = (name: string) =>
      catalogue.get(name)!.relativeOrbitalElements!;
    const period = (name: string) =>
      catalogue.get(name)!.realData!.orbitPeriodDays!;
    says(id, 1, orbit('petit-prince').semiMajorAxisAU * KM_PER_AU);
    says(id, 1, period('petit-prince'), 1);
    says(id, 2, orbit('romulus').semiMajorAxisAU * KM_PER_AU);
    says(id, 2, period('romulus'), 1);
    says(id, 2, period('remus'), 1);
    says(id, 4, 2 * radiusKm('kalliope'));
    says(id, 4, 2 * radiusKm('linus'));
    says(id, 4, orbit('linus').semiMajorAxisAU * KM_PER_AU);
    says(id, 4, period('linus'), 1);
    // « Plus de vingt fois la pleine Lune ».
    const wide =
      (2 *
        Math.asin(
          radiusKm('sylvia') / (orbit('romulus').semiMajorAxisAU * KM_PER_AU)
        )) /
      DEG;
    expect(wide / FULL_MOON_DEG).toBeGreaterThan(20);
    expect(wide / FULL_MOON_DEG).toBeLessThan(25);
  });

  it('les distances données en gros', () => {
    const psyche = captionOf('psyche-europa-clipper', 4).date;
    expect(distanceKm('psyche-spacecraft', 'psyche', psyche) / 1e6).toBeCloseTo(
      229.5,
      0
    );
    says('psyche-europa-clipper', 4, 230);
    const masursky = captionOf('asteroids-small-to-large', 3).date;
    expect(distanceKm('cassini', 'masursky', masursky) / 1e6).toBeCloseTo(
      1.5,
      1
    );
    const steins = new Date('2008-09-05T18:34:10Z');
    expect(distanceKm('rosetta', 'steins', steins)).toBeGreaterThan(550);
    expect(distanceKm('rosetta', 'steins', steins)).toBeLessThan(570);
  });

  it('Deep Space 1 passe, dans la scène, à environ 180 000 km de Borrelly', () => {
    const start = Date.parse('2001-09-22T00:00:00Z');
    const nearest = Math.min(
      ...Array.from({ length: 48 * 12 }, (_, i) =>
        distanceKm('deep-space-1', 'borrelly', new Date(start + i * 300_000))
      )
    );
    expect(Math.round(nearest / 10_000) * 10_000).toBe(180_000);
    says('comets-visited', 7, 180_000);
  });

  it('Webb reste entre 1,20 et 1,75 million de kilomètres de février 2022 à juillet 2031', () => {
    let [low, high] = [Infinity, 0];
    for (
      let t = Date.UTC(2022, 1, 1);
      t < Date.UTC(2031, 6, 31);
      t += 86_400_000 / 2
    ) {
      const km = distanceKm('jwst', 'earth', new Date(t));
      [low, high] = [Math.min(low, km), Math.max(high, km)];
    }
    says('jwst-l2', 6, low / 1e6, 2);
    says('jwst-l2', 6, high / 1e6, 2);
  });

  it('Néréide va de 1,4 à 9,7 millions de kilomètres de Neptune', () => {
    const start = captionOf('once-seen-moons', 6).date.getTime();
    const range = Array.from(
      { length: 361 },
      (_, day) =>
        distanceKm('nereid', 'neptune', new Date(start + day * 86_400_000)) /
        1e6
    );
    says('once-seen-moons', 6, Math.min(...range), 1);
    says('once-seen-moons', 6, Math.max(...range), 1);
  });

  it('Ménétios et Patrocle : environ 690 km, et 10 degrés de ciel', () => {
    const { date } = captionOf('asteroids-small-to-large', 4);
    const period = 4.283 * 86_400_000;
    const mean =
      Array.from({ length: 24 }, (_, i) =>
        distanceKm(
          'menoetius',
          'patroclus',
          new Date(date.getTime() + (i / 24) * period)
        )
      ).reduce((sum, km) => sum + km, 0) / 24;
    expect(Math.abs(mean - 690)).toBeLessThan(10);
    // Menoetius voit toujours le même côté de Patrocle, le bout de l'œuf : 117 km de large sur 98 de haut.
    const [, wide, high] = ARTICLE_SHAPES.get('patroclus')!.radiiKm;
    expect(wide).toBeGreaterThan(high);
    expect(Math.round((2 * Math.atan(wide / mean) * 180) / Math.PI)).toBe(10);
    says('asteroids-small-to-large', 4, 690);
    says('asteroids-small-to-large', 4, 10);
    // « toujours la même face », « mesurée en 2013 » : le relevé de l'article qui les dessine ainsi.
    const { lockedTo, occultation } = ARTICLE_SHAPES.get('patroclus')!;
    expect(lockedTo).toBe('menoetius');
    const { text } = captionOf('asteroids-small-to-large', 4);
    for (const locale of LOCALES)
      expect(text[locale]).toContain(` ${occultation.seenAt.slice(0, 4)},`);
    expect(text.fr).toContain('en se montrant toujours la même face');
    expect(text.en).toContain('always showing the same face');
    expect(text.es).toContain('mostrándose siempre la misma cara');
    expect(text['pt-BR']).toContain('mostrando sempre a mesma face');
  });
});

/** Les distances et vitesses des relevés de survols et de mises en orbite, au centre du corps. */
const seo = <T>(file: string): T =>
  JSON.parse(readFileSync(resolve('src/seo', file), 'utf-8')) as T;
const MEASURED_EVENTS = [
  ...seo<{
    events: {
      probe: string;
      closestAt: string;
      closestKm: number;
      speedKmS: number;
    }[];
  }>('flybyEvents.json').events.map((e) => ({
    probe: e.probe,
    at: e.closestAt,
    km: e.closestKm,
    speedKmS: e.speedKmS,
  })),
  ...seo<{
    insertions: {
      probe: string;
      at: string;
      distanceKm: number;
      speedKmS: number;
    }[];
  }>('orbitInsertions.json').insertions.map((e) => ({
    probe: e.probe,
    at: e.at,
    km: e.distanceKm,
    speedKmS: e.speedKmS,
  })),
];

describe('la taille d’un astre dans le ciel d’un autre', () => {
  it.each([
    ['jupiter-moons', 2, 'jupiter', 'amalthea', 46, 90],
    ['jupiter-moons', 7, 'jupiter', 'callisto', 4, 8],
    ['mars-express-moons', 5, 'mars', 'phobos', 42, 80],
    ['saturn-icy-moons', 1, 'saturn', 'mimas', 37, 70],
    ['pluto-family', 4, 'pluto', 'charon', 7, 13],
    ['once-seen-moons', 2, 'uranus', 'umbriel', 11, 21],
    ['once-seen-moons', 5, 'neptune', 'proteus', 24, 47],
    ['apophis-2029', 2, 'earth', 'apophis', 19, 37],
  ] as const)(
    '%s, légende %i : %s vue depuis %s, %i degrés, %i pleines Lunes',
    (id, rank, body, from, degrees, moons) => {
      const width = widthDeg(body, from, captionOf(id, rank).date);
      expect(Math.abs(width - degrees)).toBeLessThan(0.6);
      expect(Math.abs(width / FULL_MOON_DEG / moons - 1)).toBeLessThan(0.07);
      says(id, rank, degrees);
      says(id, rank, moons);
    }
  );

  it('Saturne depuis Japet : 2 degrés, quatre pleines Lunes', () => {
    const { date } = captionOf('saturn-icy-moons', 8);
    const width = widthDeg('saturn', 'iapetus', date);
    expect(Math.round(width)).toBe(2);
    expect(Math.round(width / FULL_MOON_DEG)).toBe(4);
    says('saturn-icy-moons', 8, 2);
  });

  it('les croissants et les disques à moitié éclairés le sont vraiment', () => {
    const lit = (id: string, rank: number, body: string, from: string) =>
      litShare(body, from, captionOf(id, rank).date);
    expect(lit('jwst-l2', 1, 'earth', 'jwst')).toBeLessThan(0.12);
    expect(lit('once-seen-moons', 5, 'neptune', 'proteus')).toBeLessThan(0.35);
    expect(
      Math.abs(lit('once-seen-moons', 2, 'uranus', 'umbriel') - 0.5)
    ).toBeLessThan(0.08);
    expect(
      lit('psyche-europa-clipper', 3, 'earth', 'europa-clipper')
    ).toBeLessThan(0.45);
  });

  it('les anneaux de Saturne : par la tranche depuis Mimas, ouverts de 16 degrés, par-dessous, depuis Japet', () => {
    const { date } = captionOf('saturn-icy-moons', 1);
    const north = ephemeris.getPublishedPole(
      PUBLISHED_ROTATIONS.get('mimas')!,
      date
    );
    const openingDeg = (moon: string) =>
      Math.asin(
        position(moon, date)
          .sub(position('saturn', date))
          .normalize()
          .dot(north)
      ) / DEG;
    expect(Math.abs(openingDeg('mimas'))).toBeLessThan(2);
    expect(Math.round(openingDeg('iapetus'))).toBe(-16);
    says('saturn-icy-moons', 8, 16);
  });
});

describe('les lieux, les tailles et les orbites', () => {
  const place = (body: string, name: string) =>
    (
      JSON.parse(
        readFileSync(resolve(`public/assets/gazetteer/${body}.json`), 'utf-8')
      ) as { name: string; diameterKm: number }[]
    ).find((n) => n.name === name)!.diameterKm;
  it.each([
    ['jupiter-moons', 4, 'europa', 'Pwyll', 0],
    ['jupiter-moons', 5, 'ganymede', 'Galileo Regio', 0],
    ['jupiter-moons', 6, 'callisto', 'Valhalla', 0],
    ['mars-express-moons', 6, 'deimos', 'Voltaire', 1],
    ['saturn-icy-moons', 2, 'mimas', 'Herschel', 0],
    ['saturn-icy-moons', 3, 'tethys', 'Odysseus', 0],
    ['saturn-icy-moons', 4, 'dione', 'Padua Chasmata', 0],
    ['saturn-icy-moons', 5, 'rhea', 'Inktomi', 0],
    ['saturn-icy-moons', 7, 'iapetus', 'Toledo Montes', 0],
    ['pluto-family', 2, 'charon', 'Neverland Regio', 0],
    ['pluto-family', 3, 'charon', 'Mandjet Chasma', 0],
  ] as const)(
    '%s, légende %i : %s, %s a la taille que donne l’UAI',
    (id, rank, body, name, decimals) => {
      says(id, rank, place(body, name), decimals);
    }
  );

  it('les diamètres sont ceux du catalogue', () => {
    says('jupiter-moons', 1, 2 * radiusKm('amalthea'));
    says('asteroids-small-to-large', 2, 2 * radiusKm('steins'), 1);
    says('asteroids-small-to-large', 3, 2 * radiusKm('masursky'), 1);
    says('asteroids-small-to-large', 5, 2 * radiusKm('hygiea'));
    says('asteroids-small-to-large', 6, 2 * radiusKm('pallas'));
    says('distant-dwarfs', 6, 2 * radiusKm('gonggong'));
    says('distant-dwarfs', 2, 2 * radiusKm('vanth'));
    says('distant-dwarfs', 5, 2 * radiusKm('weywot'));
    says('comets-visited', 1, 2 * radiusKm('giacobini-zinner'));
    says('comets-visited', 3, 2 * radiusKm('grigg-skjellerup'), 1);
    says('pluto-family', 6, 2 * radiusKm('nix'));
    says('pluto-family', 8, 2 * radiusKm('hydra'));
    // Leurs dimensions sont celles du globe dessiné.
    const longest = (body: string) =>
      2 * Math.max(...ARTICLE_SHAPES.get(body)!.radiiKm);
    says('pluto-family', 5, longest('styx'));
    says('pluto-family', 5, 2 * ARTICLE_SHAPES.get('styx')!.radiiKm[1]);
    says('pluto-family', 7, longest('kerberos'));
    // Nix et Hydre : la part de leur sol que la sonde a vue, celle de leur fiche de texture.
    const seenPercent = (body: string) =>
      Math.round(100 * SURFACE_SEEN_BY_BODY.get(body)!.share);
    says('pluto-family', 6, seenPercent('nix'));
    says('pluto-family', 9, seenPercent('nix'));
    says('pluto-family', 9, seenPercent('hydra'));
    // Trois légendes arrondissent, et le disent (« environ »).
    expect(Math.abs(2 * radiusKm('quaoar') - 1100)).toBeLessThan(50);
    expect(Math.abs(2 * radiusKm('umbriel') - 1200)).toBeLessThan(50);
    expect(Math.abs(2 * radiusKm('proteus') - 400)).toBeLessThan(30);
  });

  it('les trois mondes lointains sont à la distance du Soleil que la visite donne', () => {
    for (const [rank, body, au] of [
      [1, 'orcus', 48],
      [4, 'quaoar', 43],
      [6, 'gonggong', 90],
    ] as const) {
      const { date } = captionOf('distant-dwarfs', rank);
      expect(Math.round(position(body, date).length()), body).toBe(au);
      says('distant-dwarfs', rank, au);
    }
    const { date } = captionOf('distant-dwarfs', 6);
    // 499,005 secondes de lumière par unité astronomique.
    expect((position('gonggong', date).length() * 499.005) / 3600).toBeCloseTo(
      12.5,
      0
    );
  });

  it('Orcus et Vanth, Quaoar et Weywot sont à la distance que la visite donne', () => {
    const { date } = captionOf('distant-dwarfs', 3);
    const far = distanceKm('orcus', 'vanth', date);
    expect(Math.abs(far - 8980)).toBeLessThan(30);
    says('distant-dwarfs', 3, 8980);
    const [view] = steps('distant-dwarfs').flatMap((s) =>
      s.kind === 'flyTo' && s.from === 'vanth' ? [s.distanceRadii!] : []
    );
    expect(Math.abs((view! * radiusKm('orcus')) / far - 1)).toBeLessThan(0.01);
    expect(Math.floor(widthDeg('orcus', 'vanth', date) / FULL_MOON_DEG)).toBe(
      11
    );
    const orbit = (name: string): number =>
      catalogue.get(name)!.realData!.orbitPeriodDays!;
    expect(orbit('vanth')).toBeCloseTo(9.5, 1);
    expect(orbit('weywot')).toBeCloseTo(12.5, 0);
    expect(radiusKm('vanth') / radiusKm('orcus')).toBeCloseTo(0.49, 2);
    const mass = (name: string): number =>
      catalogue.get(name)!.realData!.massKg!;
    expect(mass('orcus') / mass('vanth')).toBeCloseTo(6, -0.5);
    const away = distanceKm(
      'quaoar',
      'weywot',
      captionOf('distant-dwarfs', 5).date
    );
    expect(Math.abs(away - 13_300)).toBeLessThan(200);
    says('distant-dwarfs', 5, 13_300);
    // Xiangliu : la durée du tour et les deux bouts de son orbite étirée, lus de sa fiche.
    const xiangliu = catalogue.get('xiangliu')!.relativeOrbitalElements!;
    says('distant-dwarfs', 7, Math.round(orbit('xiangliu')));
    for (const [side, km] of [
      [-1, 17_000],
      [1, 31_000],
    ] as const) {
      const end =
        xiangliu.semiMajorAxisAU *
        KM_PER_AU *
        (1 + side * xiangliu.eccentricity);
      expect(Math.abs(end - km)).toBeLessThan(500);
      says('distant-dwarfs', 7, km);
    }
    // Le plus grand anneau est à « plus de sept fois » le rayon de Quaoar, dit l'étape d'avant ; Weywot, « trois fois plus loin ».
    const ring = Math.max(...QUAOAR_OCCULTATION.rings.map((r) => r.radiusKm));
    expect(ring / radiusKm('quaoar')).toBeGreaterThan(7);
    expect(ring / radiusKm('quaoar')).toBeLessThan(7.5);
    expect(away / ring).toBeCloseTo(3.3, 0);
    const hours =
      (24 * 360) / ARTICLE_SHAPES.get('quaoar')!.rotation.pmRateDegPerDay;
    expect(hours).toBeGreaterThan(17.5);
    expect(hours).toBeLessThan(18);
  });

  it('Hauméa et ses lunes ont la taille, la distance et la vitesse que la visite donne', () => {
    const id = 'haumea-system';
    const { date } = captionOf(id, 1);
    const au = position('haumea', date).length();
    expect(Math.round(au)).toBe(50);
    says(id, 1, 50);
    expect((au * 499.005) / 3600).toBeGreaterThan(6.8);
    expect((au * 499.005) / 3600).toBeLessThan(7);
    for (const [body, rank] of [
      ['haumea', 1],
      ['hiiaka', 4],
    ] as const)
      for (const radius of ARTICLE_SHAPES.get(body)!.radiiKm)
        says(id, rank, 2 * radius);

    // Un tour en « environ huit secondes » à la vitesse que l'étape pose.
    const hours =
      24 / (ARTICLE_SHAPES.get('haumea')!.rotation.pmRateDegPerDay / 360);
    expect(Math.round(hours * 60)).toBe(3 * 60 + 55);
    const scale = steps(id).flatMap((s) =>
      s.kind === 'setTimeScale' && s.scale !== 1 ? [s.scale] : []
    );
    expect(scale).toHaveLength(1);
    says(id, 2, scale[0]!);
    expect(Math.round((hours * 3600) / scale[0]!)).toBe(8);

    says(id, 3, HAUMEA_OCCULTATION.radiusKm);
    says(id, 3, HAUMEA_OCCULTATION.widthKm);
    // Le libellé cité est celui de la case, à son gain près.
    for (const [locale, label] of [
      ['en', cardEn['bi.shapeOrigin.assisted']],
      ['fr', cardFr['bi.shapeOrigin.assisted']],
      ['es', cardEs['bi.shapeOrigin.assisted']],
      ['pt-BR', cardPt['bi.shapeOrigin.assisted']],
    ] as const)
      expect(captionOf(id, 3).text[locale]).toContain(label.split(' (')[0]!);

    // « à environ 300 km près » : l'écart moyen déclaré par la fiche.
    const gap = catalogue.get('hiiaka')!.publishedOrbit!.meanKm;
    expect(Math.round(gap / 100) * 100).toBe(300);
    says(id, 4, 300);

    const far = distanceKm('hiiaka', 'haumea', captionOf(id, 5).date);
    expect(Math.round(far / 100) * 100).toBe(48_500);
    says(id, 5, 48_500);
    // La vue est à la place de la lune, à 5 % près : la taille à l'écran est celle que la légende annonce.
    const [view] = steps(id).flatMap((s) =>
      s.kind === 'flyTo' && s.from === 'hiiaka' ? [s.distanceRadii!] : []
    );
    expect(Math.abs((view! * radiusKm('haumea')) / far - 1)).toBeLessThan(0.05);
    const wide = widthDeg('haumea', 'hiiaka', captionOf(id, 5).date);
    expect(wide / FULL_MOON_DEG).toBeGreaterThan(3);
    expect(wide / FULL_MOON_DEG).toBeLessThan(4);

    const near = distanceKm('namaka', 'haumea', captionOf(id, 6).date);
    expect(Math.round(near / 100) * 100).toBe(29_200);
    says(id, 6, 29_200);
    says(id, 6, 2 * radiusKm('namaka'));
    // Le tour du plan et celui du péricentre, vus des étoiles : tous deux à 2 ans de 50.
    const { precession } = catalogue.get('namaka')!.relativeOrbitalElements!;
    const { nodeRadPerYear, periapsisRadPerYear } = precession!;
    const tilt = publishedOrbits.moons.namaka.tiltToHaumeaEquatorDeg * DEG;
    for (const rate of [
      nodeRadPerYear,
      periapsisRadPerYear + nodeRadPerYear * Math.cos(tilt),
    ])
      expect(Math.abs((2 * Math.PI) / Math.abs(rate) - 50)).toBeLessThan(2);
  });

  /** L'année de la distance extrême au Soleil, à pas de vingt jours. */
  function extremeYear(body: string, from: number, to: number, sign: 1 | -1) {
    let best = { au: 0, year: 0, score: Infinity };
    for (
      let t = Date.UTC(from, 0, 1);
      t < Date.UTC(to, 0, 1);
      t += 20 * 86_400_000
    ) {
      const au = position(body, new Date(t)).length();
      if (sign * au < best.score)
        best = {
          au,
          year: new Date(t).getUTCFullYear(),
          score: sign * au,
        };
    }
    return best;
  }

  it('Pluton au plus près en 1989, Orcus au plus loin en 2019, Halley au plus loin en 2023', () => {
    expect(extremeYear('pluto', 1980, 2000, 1).year).toBe(1989);
    expect(extremeYear('orcus', 2010, 2028, -1).year).toBe(2019);
    const halley = extremeYear('halley', 2015, 2032, -1);
    expect(halley.year).toBe(2023);
    expect(Math.round(halley.au)).toBe(35);
  });

  it('Halley passe au plus près du Soleil le 28 juillet 2061, à 0,59 fois notre distance', () => {
    const { date } = captionOf('comets-visited', 6);
    const near = [-1, 0, 1].map((day) =>
      position('halley', new Date(date.getTime() + day * 86_400_000)).length()
    );
    expect(Math.min(...near)).toBe(near[1]);
    says('comets-visited', 6, near[1]!, 2);
  });

  it('Apophis file à 7,42 km/s, et la sonde passe 80 minutes après lui', () => {
    const { date } = captionOf('apophis-2029', 2);
    const relative = (seconds: number) => {
      const at = new Date(date.getTime() + seconds * 1000);
      return position('apophis', at).sub(position('earth', at));
    };
    const speed = (relative(60).sub(relative(-60)).length() * KM_PER_AU) / 120;
    says('apophis-2029', 3, speed, 2);
    const probe = captionOf('apophis-2029', 4).date;
    expect(Math.round((probe.getTime() - date.getTime()) / 60_000)).toBe(80);
    says('apophis-2029', 4, 80);
  });
});

describe('« Europe : la glace de près » et « Io : des montagnes qui ne sont pas des volcans »', () => {
  const place = (body: string, name: string) =>
    (
      JSON.parse(
        readFileSync(resolve(`public/assets/gazetteer/${body}.json`), 'utf-8')
      ) as { name: string; lat: number; lon: number; diameterKm: number }[]
    ).find((n) => n.name === name)!;

  it('les tailles dites sont celles des fiches et de l’UAI', () => {
    expect(Math.round(2 * radiusKm('europa'))).toBe(3122);
    says('europa-ice-up-close', 1, 3122);
    expect(radiusKm('europa')).toBeLessThan(radiusKm('moon'));
    expect(place('europa', 'Tyre').diameterKm).toBe(149);
    says('europa-ice-up-close', 4, 149);
    expect(place('io', 'Boosaule Montes').diameterKm).toBe(540);
    says('io-mountains', 2, 540);
    expect(radiusKm('io') / radiusKm('moon')).toBeLessThan(1.06);
    expect(radiusKm('io')).toBeGreaterThan(radiusKm('moon'));
  });

  it('les deux cratères volcaniques voisins de Tohil Mons sont bien au nord-est, le petit puis le grand', () => {
    const tohil = place('io', 'Tohil Mons');
    const small = place('io', 'Radegast Patera');
    const large = place('io', 'Tohil Patera');
    for (const patera of [small, large]) {
      expect(patera.lat).toBeGreaterThan(tohil.lat);
      expect(patera.lon).toBeGreaterThan(tohil.lon);
    }
    expect(small.diameterKm).toBeLessThan(large.diameterKm / 3);
  });

  it('le relief mesuré couvre environ la moitié d’Io', () => {
    const manifest = JSON.parse(
      readFileSync(
        resolve('public/assets/height-tiles/io/manifest.json'),
        'utf-8'
      )
    ) as { coverage: { measurement?: { measuredFraction: number } }[] };
    const fraction = manifest.coverage[0]!.measurement!.measuredFraction;
    expect(fraction).toBeGreaterThan(0.45);
    expect(fraction).toBeLessThan(0.55);
  });
});
