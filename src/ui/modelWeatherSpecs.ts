/**
 * CE QUE LE PANNEAU MÉTÉO SAIT DES COUCHES MODÈLE AVANT DE LES AVOIR CHARGÉES (GAL-ENGINE-ADAPTIVE-001, AC1).
 *
 * Les six couches de modèle (nuages, pluie, vent, température, pression, humidité) tirent ensemble la grille
 * Open-Meteo, la palette, le client et le rendu des particules : une trentaine de Kio que PERSONNE ne lit tant
 * qu'un visiteur n'a pas coché l'une d'elles (toutes éteintes au démarrage, `initial: false`). Le panneau n'a
 * besoin que de leur identité pour dessiner la ligne : identifiant, libellé, note. Le reste arrive avec le
 * morceau `modelWeatherLayers`, au premier clic (`ui/lazyWeatherLayer`).
 *
 * Cette table DOUBLE ce que chaque `setup*Layer` déclare : `ui/lazyWeatherLayer.test.ts` la confronte au handle
 * réel de chacune (identifiant, libellé, note, éteinte au départ, inspectable), pour qu'une dérive échoue.
 */
import {
  CLOUD_MODEL_SETTINGS,
  HUMIDITY_MODEL_SETTINGS,
  PRECIP_MODEL_SETTINGS,
  PRESSURE_MODEL_SETTINGS,
  THERMAL_MODEL_SETTINGS,
  WIND_SETTINGS,
} from '@/config/engine';
import type { InspectVariable } from '@/core/meteoInspect';

/** Ce qu'une lecture d'inspection de la couche décrit : la variable et son unité (le vent n'en a pas, il a deux composantes). */
export type ModelWeatherReading =
  | {
      readonly kind: 'scalar';
      readonly variable: Exclude<InspectVariable, 'wind'>;
      readonly unit: string;
    }
  | { readonly kind: 'wind' };

export interface ModelWeatherSpec {
  readonly id: string;
  readonly labelKey: string;
  readonly noteKey: string;
  /** De quoi répondre `inactive` à l'inspection d'un point tant que la couche n'est pas chargée. */
  readonly reading: ModelWeatherReading;
  /** La famille que le diagnostic `?debug-meteo` annonce : le vent est un champ de particules (`vector`). */
  readonly family: 'model' | 'vector';
  /** Le réglage qui l'active : `false`, la couche n'existe pas (le `setup*Layer` rend `null`). */
  readonly enabled: boolean;
}

export const MODEL_WEATHER_SPECS: readonly ModelWeatherSpec[] = [
  {
    id: 'clouds-model',
    family: 'model',
    labelKey: 'weather.cloudsModel',
    noteKey: 'weather.cloudsModel.note',
    reading: { kind: 'scalar', variable: 'cloudCover', unit: '%' },
    enabled: CLOUD_MODEL_SETTINGS.enabled,
  },
  {
    id: 'precip-model',
    family: 'model',
    labelKey: 'weather.precipModel',
    noteKey: 'weather.precipModel.note',
    reading: { kind: 'scalar', variable: 'precipitation', unit: 'mm/h' },
    enabled: PRECIP_MODEL_SETTINGS.enabled,
  },
  {
    id: 'wind',
    family: 'vector',
    labelKey: 'weather.wind',
    noteKey: 'weather.wind.note',
    reading: { kind: 'wind' },
    enabled: WIND_SETTINGS.enabled,
  },
  {
    id: 'thermal-model',
    family: 'model',
    labelKey: 'weather.thermalModel',
    noteKey: 'weather.thermalModel.note',
    reading: { kind: 'scalar', variable: 'temperature', unit: '°C' },
    enabled: THERMAL_MODEL_SETTINGS.enabled,
  },
  {
    id: 'pressure-model',
    family: 'model',
    labelKey: 'weather.pressureModel',
    noteKey: 'weather.pressureModel.note',
    reading: { kind: 'scalar', variable: 'pressure', unit: 'hPa' },
    enabled: PRESSURE_MODEL_SETTINGS.enabled,
  },
  {
    id: 'humidity-model',
    family: 'model',
    labelKey: 'weather.humidityModel',
    noteKey: 'weather.humidityModel.note',
    reading: { kind: 'scalar', variable: 'humidity', unit: '%' },
    enabled: HUMIDITY_MODEL_SETTINGS.enabled,
  },
];
