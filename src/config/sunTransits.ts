/**
 * LES PASSAGES DEVANT LE SOLEIL, DE 1600 À 2200 (lot 65) : Mercure et Vénus vus de la Terre, la Terre vue de Mars. La liste et les petites
 * corrections viennent de `scripts/generate-sun-transits.mjs`, qui dit pourquoi il en faut ; un test les confronte aux deux catalogues de la
 * NASA. Tout le reste se calcule au moment de montrer (`core/sunTransits`).
 */
import { Body } from 'astronomy-engine';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene } from '@/core/frames';
import type { V3 } from '@/core/groundSky';
import {
  durationGap,
  type GroundPoint,
  type TransitSky,
} from '@/core/sunTransits';
import { CELESTIAL_CONFIG } from './bodies';
import { publishedRadiiKm } from './bodyFigure';
import { flattenBodies } from './catalog';
import { orientationAt } from './groundSky';
import TABLE from './sunTransits.json';

type Row = readonly [string, number, number, number, number, number, number];
const ROWS = {
  venus: TABLE.venus,
  mercury: TABLE.mercury,
  earth: TABLE.earth,
} as unknown as Readonly<Record<'venus' | 'mercury' | 'earth', readonly Row[]>>;

export type TransitPlanet = keyof typeof ROWS;
export const TRANSIT_PLANETS = Object.keys(ROWS) as TransitPlanet[];

export interface SunTransit {
  /** La planète et son jour : « venus-1769-06-03 ». */
  readonly id: string;
  readonly planet: TransitPlanet;
  /** Le monde d'où l'on regarde. */
  readonly from: 'earth' | 'mars';
  /** Le milieu, à quelques minutes près : l'heure juste se cherche autour. */
  readonly middleMs: number;
  /** L'écart entre la vraie place (JPL) et celle d'astronomy-engine : la planète, puis le monde d'où l'on regarde. */
  readonly nudge: { readonly planet: V3; readonly viewer: V3 };
}

/** Des dix-millionièmes d'unité astronomique, repère équatorial, vers le repère de la scène. */
const shift = (x: number, y: number, z: number): V3 =>
  equatorialToScene(x / 1e7, y / 1e7, z / 1e7);

export const SUN_TRANSITS: readonly SunTransit[] = TRANSIT_PLANETS.flatMap(
  (planet) =>
    ROWS[planet].map(([at, px, py, pz, vx, vy, vz]): SunTransit => ({
      id: `${planet}-${at.slice(0, 10)}`,
      planet,
      from: planet === 'earth' ? 'mars' : 'earth',
      middleMs: Date.parse(`${at}Z`),
      nudge: { planet: shift(px, py, pz), viewer: shift(vx, vy, vz) },
    }))
);

export const sunTransit = (id: string): SunTransit | undefined =>
  SUN_TRANSITS.find((transit) => transit.id === id);

/** Le premier passage de cette planète après une date ; le dernier de la liste quand il n'y en a plus. */
export function nextTransit(planet: TransitPlanet, ms: number): SunTransit {
  const own = SUN_TRANSITS.filter((transit) => transit.planet === planet);
  return own.find(({ middleMs }) => middleMs > ms) ?? own[own.length - 1]!;
}

const ENGINE = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  earth: Body.Earth,
  mars: Body.Mars,
  moon: Body.Moon,
} as const;
const ephemeris = new EphemerisService();

/** Un point du Soleil (longitude de Carrington, latitude) vu du centre du Soleil, pour y poser les taches relevées ce jour-là. */
export function sunPoint(ms: number, lonDeg: number, latDeg: number): V3 {
  // La face qu'on voit est celle d'il y a 499 s.
  const date = new Date(ms - 499_000);
  const pole = ephemeris.getNorthPoleDirection(Body.Sun, date);
  const meridian = ephemeris.getPrimeMeridianDirection(Body.Sun, date);
  const quarter = pole.clone().cross(meridian);
  const [lon, lat] = [lonDeg, latDeg].map((a) => (a * Math.PI) / 180);
  return meridian
    .multiplyScalar(Math.cos(lon!) * Math.cos(lat!))
    .addScaledVector(quarter, Math.sin(lon!) * Math.cos(lat!))
    .addScaledVector(pole, Math.sin(lat!));
}

const at = (body: keyof typeof ENGINE, ms: number, nudge: V3): V3 => {
  const { x, y, z } = ephemeris.getHeliocentricAU(ENGINE[body], new Date(ms));
  return { x: x + nudge.x, y: y + nudge.y, z: z + nudge.z };
};
const radiusKm = (name: string): number => publishedRadiiKm(name)![0];

/** Ce qu'il faut à `core/sunTransits` pour calculer un passage ; `body` : la Lune, qui passe avec la Terre. */
export function transitSky(
  { planet, from, nudge }: SunTransit,
  body: TransitPlanet | 'moon' = planet
): TransitSky {
  const [equator, , polar] = publishedRadiiKm(from)!;
  const world = flattenBodies(CELESTIAL_CONFIG).get(from)!;
  return {
    viewer: (ms) => at(from, ms, nudge.viewer),
    planet: (ms) => at(body, ms, nudge.planet),
    axes: (ms) => orientationAt(from, world, new Date(ms))!,
    sunKm: radiusKm('sun'),
    planetKm: radiusKm(body),
    groundKm: equator,
    flattening: 1 - polar / equator,
  };
}

/**
 * LES LIEUX QUI ONT UNE HISTOIRE. Tahiti : la pointe Vénus, où Charles Green et James Cook ont observé en 1769. Vardø : tout au nord de la
 * Norvège, où Maximilian Hell observait le même jour, sous un Soleil qui ne se couche pas en juin. Much Hoole : le village anglais d'où
 * Jeremiah Horrocks a vu Vénus en 1639.
 */
export const TRANSIT_PLACES = {
  tahiti: { lat: -17.4956, lon: -149.4939 },
  vardo: { lat: 70.3706, lon: 31.1075 },
  hoole: { lat: 53.701, lon: -2.811 },
  paris: { lat: 48.8566, lon: 2.3522 },
} as const satisfies Record<string, GroundPoint>;
export type TransitPlaceId = keyof typeof TRANSIT_PLACES;

/**
 * Les durées publiées, en secondes. D'un bord à l'autre : Hell 6 h 29 min 34,5 s, Green 6 h 5 min 37 s (Aspaas et Kontler, 2020). La planète
 * tout entière sur le Soleil : Hell de 21 h 32 min 48 s à 3 h 26 min 17 s (même livre), Cook de 7 h 38 min 55 s à 13 h 9 min 56 s
 * (Orchiston, 2005), chacun à sa pendule.
 */
export const MEASURED_1769 = {
  whole: { vardo: 23_374.5, tahiti: 21_937 },
  inside: { vardo: 21_209, tahiti: 19_861 },
} as const;

export const SOURCES_1769 = {
  hell: {
    title: 'Maximilian Hell (1720-92) and the Ends of Jesuit Science',
    by: 'Aspaas & Kontler, 2020',
    url: 'https://doi.org/10.1163/9789004416833',
  },
  cook: {
    title: 'James Cook’s 1769 transit of Venus expedition to Tahiti',
    by: 'Orchiston, 2005',
    url: 'https://doi.org/10.1017/S1743921305001262',
  },
} as const;
/** Le jour où le JPL a donné les positions. */
export const TRANSITS_READ: string = TABLE.retrieved;
/** Les deux catalogues de la NASA (Fred Espenak), que le calcul retrouve. */
export const NASA_TRANSITS = {
  venus: 'https://eclipse.gsfc.nasa.gov/transit/catalog/VenusCatalog.html',
  mercury: 'https://eclipse.gsfc.nasa.gov/transit/catalog/MercuryCatalog.html',
} as const;

const FAMOUS = sunTransit('venus-1769-06-03')!;
/** Ce que Vardø compte de plus que Tahiti en 1769, en secondes, selon la distance du Soleil en kilomètres. */
export const gapOf1769 = (
  which: keyof typeof MEASURED_1769
): ((auKm: number) => number) =>
  durationGap(
    transitSky(FAMOUS),
    FAMOUS.middleMs,
    [TRANSIT_PLACES.vardo, TRANSIT_PLACES.tahiti],
    which
  );
