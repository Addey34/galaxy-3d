/**
 * LES UNITÉS DU LABORATOIRE : les mêmes préférences que le reste de l'application (`core/units`),
 * pour les quatre grandeurs que le laboratoire écrit et que `units.ts` ne couvre pas ou couvre mal
 * (GAL-SCIENCE-LAB-001). Le calcul reste en SI ; seule la PRÉSENTATION change, et les valeurs saisies
 * (masse d'un objet, hauteur de chute) se ramènent en SI avant d'entrer dans une formule.
 *
 * Module `core/` pur : il lit seulement le système d'unités courant.
 */
import {
  convertDistanceKm,
  convertMassKg,
  getUnitSystem,
  type Quantity,
} from '@/core/units';

const LB_PER_KG = 1 / 0.45359237;
const FT_PER_M = 1 / 0.3048;
const LBF_PER_N = 0.224808943099;
const MPH_PER_MS = 3600 / 1609.344;

/** newtons → N ou lbf. */
export function convertForceN(newtons: number): Quantity {
  return getUnitSystem() === 'metric'
    ? { value: newtons, unit: 'N' }
    : { value: newtons * LBF_PER_N, unit: 'lbf' };
}

/**
 * Vitesse de libération ou d'impact : km/s en métrique, mi/h en impérial. Un m/s serait illisible pour
 * 59 500 m/s, et le km/s est l'unité où l'on écrit ces vitesses.
 */
export function convertSpeedForLab(ms: number): Quantity {
  return getUnitSystem() === 'metric'
    ? ms >= 1000
      ? { value: ms / 1000, unit: 'km/s' }
      : { value: ms, unit: 'm/s' }
    : { value: ms * MPH_PER_MS, unit: 'mph' };
}

/** Hauteur de chute : mètres ou pieds. */
export function convertFallHeightM(meters: number): Quantity {
  return getUnitSystem() === 'metric'
    ? { value: meters, unit: 'm' }
    : { value: meters * FT_PER_M, unit: 'ft' };
}

/** L'inverse : une hauteur saisie dans l'unité affichée, en mètres. */
export function fallHeightToMeters(displayed: number): number {
  return getUnitSystem() === 'metric' ? displayed : displayed / FT_PER_M;
}

/** Masse d'objet affichée (kg ou lb) et sa conversion inverse. */
export function convertObjectMass(kg: number): Quantity {
  return convertMassKg(kg);
}

export function objectMassToKg(displayed: number): number {
  return getUnitSystem() === 'metric' ? displayed : displayed / LB_PER_KG;
}

/** Une distance en km pour l'affichage (km ou mi). */
export function convertLabDistanceKm(km: number): Quantity {
  return convertDistanceKm(km);
}
