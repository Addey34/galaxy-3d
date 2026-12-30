/**
 * CE QUE LE PANNEAU MÉTÉO SAIT DES COUCHES SATELLITE ÉTEINTES AVANT DE LES AVOIR CHARGÉES
 * (GAL-STARTUP-HARDENING-001).
 *
 * Pluie (IMERG), température de l'air (MERRA-2) et température de la mer (GHRSST) sont éteintes au
 * démarrage (`initial: false`) : personne n'en lit le code, ni le barème GIBS (`core/gibsLegend` et
 * `gibsColormap.json`), tant qu'un visiteur n'a pas coché l'une d'elles. Le panneau n'a besoin que de leur
 * identité ; le reste arrive avec le morceau `observedWeatherLayers`, au premier clic (`ui/lazyWeatherLayer`).
 * Les nuages satellite restent hors de ce chemin : ils sont allumés par défaut sur ordinateur.
 *
 * Cette table DOUBLE ce que chaque `setup*Layer` déclare : `ui/lazyWeatherLayer.test.ts` la confronte au handle
 * réel de chacune (identifiant, libellé, note, éteinte au départ), pour qu'une dérive échoue.
 */
import {
  PRECIP_SETTINGS,
  SEA_SURFACE_TEMPERATURE_SETTINGS,
  THERMAL_SETTINGS,
} from '@/config/engine';

export interface ObservedWeatherSpec {
  readonly id: string;
  readonly labelKey: string;
  readonly noteKey: string;
  /** Le réglage qui l'active : `false`, la couche n'existe pas (le `setup*Layer` rend `null`). */
  readonly enabled: boolean;
  /** Le réglage qui l'allume au démarrage : une couche allumée ne peut PAS être différée. */
  readonly initial: boolean;
  /** `model` pour l'aurore et la marée : des calculs, rangés ici parce que leur code voyage dans le même morceau. */
  readonly family: 'observed' | 'model';
}

export const OBSERVED_WEATHER_SPECS: readonly ObservedWeatherSpec[] = [
  {
    id: 'precip',
    family: 'observed',
    labelKey: 'weather.precip',
    noteKey: 'weather.precip.note',
    enabled: PRECIP_SETTINGS.enabled,
    initial: false,
  },
  {
    id: 'thermal',
    family: 'observed',
    labelKey: 'weather.thermal',
    noteKey: 'weather.thermal.note',
    enabled: THERMAL_SETTINGS.enabled,
    initial: THERMAL_SETTINGS.visibleByDefault,
  },
  {
    id: 'sea-temperature',
    family: 'observed',
    labelKey: 'weather.seaTemperature',
    noteKey: 'weather.seaTemperature.note',
    enabled: SEA_SURFACE_TEMPERATURE_SETTINGS.enabled,
    initial: SEA_SURFACE_TEMPERATURE_SETTINGS.visibleByDefault,
  },
  {
    id: 'vegetation',
    family: 'observed',
    labelKey: 'weather.vegetation',
    noteKey: 'weather.vegetation.note',
    enabled: true,
    initial: false,
  },
  {
    id: 'snow',
    family: 'observed',
    labelKey: 'weather.snow',
    noteKey: 'weather.snow.note',
    enabled: true,
    initial: false,
  },
  {
    id: 'sea-ice',
    family: 'observed',
    labelKey: 'weather.seaIce',
    noteKey: 'weather.seaIce.note',
    enabled: true,
    initial: false,
  },
  {
    id: 'tides',
    family: 'model',
    labelKey: 'weather.tides',
    noteKey: 'weather.tides.note',
    enabled: true,
    initial: false,
  },
  {
    id: 'fires',
    family: 'observed',
    labelKey: 'weather.fires',
    noteKey: 'weather.fires.note',
    enabled: true,
    initial: false,
  },
  {
    id: 'aurora',
    family: 'model',
    labelKey: 'weather.aurora',
    noteKey: 'weather.aurora.note',
    enabled: true,
    initial: false,
  },
];
