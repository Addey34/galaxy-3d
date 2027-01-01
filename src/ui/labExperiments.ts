/**
 * LE REGISTRE DES EXPÉRIENCES DU LABORATOIRE (GAL-SCIENCE-LAB-001).
 *
 * Ajouter une expérience, c'est ajouter UNE entrée ici et un module qui exporte `mount` : le panneau
 * (`ui/labPanel`) ne connaît aucune expérience par son nom, il parcourt cette liste pour construire ses
 * onglets, son choix de mondes et son chargement. Chaque expérience se compose de trois couches qui ne se
 * mélangent pas :
 *
 *   - le CALCUL SCIENTIFIQUE, pur et testé, dans `core/lab*` (formules, éligibilité, provenance) ;
 *   - l'ÉTAT INTERACTIF, dans la vue de l'expérience (valeurs saisies, horloge de l'expérience) ;
 *   - la PRÉSENTATION, dans la même vue, bâtie avec les composants de `ui/labShared`.
 *
 * Les expériences prévues ensuite (topographie comparée, climatologie, mécanique orbitale approfondie) s'inscrivent ici de
 * la même façon ; « Lumière et éclipses » et « Énergie stellaire et habitabilité » l'ont fait au lot GAL-SCIENCE-LAB-002.
 * Ce module est un morceau différé : rien de tout ça n'est chargé avant le premier clic sur le laboratoire.
 */
import { ATMOSPHERE_WORLDS } from '@/config/atmosphereProfiles';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import { isGravityEligible } from '@/core/labGravityModel';
import { labFact } from '@/core/labFacts';
import type { MessageKey } from '@/i18n/locales';
import type { CelestialBodyConfig } from '@/types';
import type { LabExperimentModule } from './labShared';

export type ExperimentId =
  | 'gravity'
  | 'scale'
  | 'orbit'
  | 'light'
  | 'energy'
  | 'atmosphere'
  | 'sky'
  | 'trip'
  | 'transit';

export interface PickerSpec {
  readonly min: number;
  readonly max: number;
  readonly defaults: readonly string[];
  /** Un monde peut-il entrer dans cette expérience ? Lit les faits du catalogue, jamais un nom. */
  eligible(cfg: CelestialBodyConfig): boolean;
}

export interface ExperimentDef {
  readonly id: ExperimentId;
  readonly titleKey: MessageKey;
  readonly blurbKey: MessageKey;
  /** `null` : l'expérience a ses propres corps (le trio de Jupiter) et n'a pas de sélecteur. */
  readonly picker: PickerSpec | null;
  /** Les mondes d'une expérience sans sélecteur (les siens), pour relier le laboratoire aux visites. */
  readonly fixedWorlds?: readonly string[];
  /** Une activité de classe imprimable (`registry/activities`) qui prolonge l'expérience, si elle existe. */
  readonly activity?: string;
  readonly load: () => Promise<LabExperimentModule>;
}

export const EXPERIMENTS: readonly ExperimentDef[] = [
  {
    id: 'gravity',
    titleKey: 'lab.exp.gravity',
    blurbKey: 'lab.exp.gravity.blurb',
    picker: {
      min: 1,
      max: 5,
      defaults: ['earth', 'moon', 'mars'],
      eligible: isGravityEligible,
    },
    load: () => import('./labGravityView'),
  },
  {
    id: 'scale',
    titleKey: 'lab.exp.scale',
    blurbKey: 'lab.exp.scale.blurb',
    picker: {
      min: 1,
      max: 8,
      defaults: ['earth', 'moon', 'jupiter'],
      eligible: (cfg) => labFact(cfg, 'radiusKm').ok,
    },
    load: () => import('./labScaleView'),
  },
  {
    id: 'orbit',
    titleKey: 'lab.exp.orbit',
    blurbKey: 'lab.exp.orbit.blurb',
    picker: null,
    fixedWorlds: ['jupiter', 'io', 'europa', 'ganymede'],
    load: () => import('./labOrbitView'),
  },
  {
    id: 'light',
    titleKey: 'lab.exp.light',
    blurbKey: 'lab.exp.light.blurb',
    picker: null,
    fixedWorlds: ['sun', 'earth', 'moon'],
    activity: 'eclipse',
    load: () => import('./labLightView'),
  },
  {
    id: 'energy',
    titleKey: 'lab.exp.energy',
    blurbKey: 'lab.exp.energy.blurb',
    picker: null,
    fixedWorlds: ['sun', 'venus', 'earth', 'mars'],
    load: () => import('./labEnergyView'),
  },
  {
    // Les deux seuls profils de basse atmosphère livrés (Galileo sur Jupiter, Huygens sur Titan) : l'expérience a ses
    // propres mondes, lus dans l'index des profils au montage, jamais dans un sélecteur.
    id: 'atmosphere',
    titleKey: 'lab.exp.atmosphere',
    blurbKey: 'lab.exp.atmosphere.blurb',
    picker: null,
    fixedWorlds: ATMOSPHERE_WORLDS,
    load: () => import('./labAtmosphereView'),
  },
  {
    // Son propre choix de monde et de lieu : l'expérience dit elle-même quel monde elle montre (`LabInstance.worlds`).
    id: 'sky',
    titleKey: 'lab.exp.sky',
    blurbKey: 'lab.exp.sky.blurb',
    picker: null,
    fixedWorlds: ['earth', 'moon', 'mars'],
    load: () => import('./labSkyView'),
  },
  {
    id: 'trip',
    titleKey: 'lab.exp.trip',
    blurbKey: 'lab.exp.trip.blurb',
    picker: null,
    fixedWorlds: ['earth', 'mars', 'venus', 'jupiter'],
    activity: 'mars-launch-window',
    load: () => import('./labTripView'),
  },
  {
    id: 'transit',
    titleKey: 'lab.exp.transit',
    blurbKey: 'lab.exp.transit.blurb',
    picker: null,
    fixedWorlds: ['sun', 'mercury', 'venus', 'earth'],
    activity: 'measure-the-sun',
    load: () => import('./labTransitView'),
  },
];

/** Les corps du catalogue dans l'ordre du catalogue (étoile, planètes, puis leurs lunes, puis le reste). */
export function catalogueOrder(): { name: string; cfg: CelestialBodyConfig }[] {
  const out: { name: string; cfg: CelestialBodyConfig }[] = [];
  forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
    if (config.kind === 'skybox') return;
    out.push({ name, cfg: config });
  });
  return out;
}

export function groupOfKind(
  kind: CelestialBodyConfig['kind']
): 'star' | 'planet' | 'moon' | 'other' {
  if (kind === 'star' || kind === 'planet' || kind === 'moon') return kind;
  return 'other';
}
