/**
 * Les planètes entre lesquelles « Partir vers une autre planète » (lot 39) cherche un trajet, avec les faits du catalogue que le calcul
 * demande. Uranus et Neptune n'y sont pas : le voyage d'un seul élan y durerait seize et trente ans, on y va en passant par Jupiter.
 */
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { labFact } from '@/core/labFacts';
import type { Planet } from '@/core/launchWindow';

/** Constante de la gravitation (CODATA 2018), en km³ par kg et par s². */
const G = 6.674_30e-20;

export interface LaunchPlanet extends Planet {
  readonly name: string;
  /** Attraction de la planète, en km³/s², et rayon moyen, en km : pour l'élan depuis une orbite basse. */
  readonly gm: number;
  readonly radiusKm: number;
}

const NAMES = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
] as const;
export type LaunchPlanetName = (typeof NAMES)[number];

const all = flattenBodies(CELESTIAL_CONFIG);

function read(name: LaunchPlanetName): LaunchPlanet {
  const cfg = all.get(name)!;
  const fact = (
    field: 'distanceAU' | 'orbitPeriodDays' | 'massKg' | 'radiusKm'
  ): number => {
    const result = labFact(cfg, field);
    if (!result.ok) throw new Error(`${name} : ${field} absent du catalogue`);
    return result.quantity.value;
  };
  return {
    name,
    body: cfg.astroBody!,
    au: fact('distanceAU'),
    year: fact('orbitPeriodDays'),
    gm: G * fact('massKg'),
    radiusKm: fact('radiusKm'),
  };
}

const known = new Map<LaunchPlanetName, LaunchPlanet>();
/** Lue au premier usage, pas à l'import : les faits du catalogue arrivent dans leur propre paquet, après les corps. */
export function launchPlanet(name: LaunchPlanetName): LaunchPlanet {
  let planet = known.get(name);
  if (!planet) known.set(name, (planet = read(name)));
  return planet;
}

/** On part d'un monde où un engin peut être posé ; Jupiter et Saturne ne sont que des destinations. */
export const ORIGINS: readonly LaunchPlanetName[] = [
  'earth',
  'mars',
  'venus',
  'mercury',
];
export const DESTINATIONS: readonly LaunchPlanetName[] = NAMES;

/** L'altitude de l'orbite basse d'où l'élan est donné, en km. */
export const PARKING_KM = 300;
