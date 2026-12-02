/**
 * LABORATOIRE GRAVITATIONNEL : le calcul, sans état ni DOM (GAL-SCIENCE-LAB-001).
 *
 * Quatre grandeurs par corps, toutes lues ou calculées d'après le catalogue :
 *
 *   - la MASSE du corps (fait du catalogue) ;
 *   - la GRAVITÉ DE RÉFÉRENCE (fait du catalogue : publiée ou `derived` par le registre,
 *     g = GM/R²) : pour une géante, celle du niveau de 1 bar, jamais celle d'un sol ;
 *   - le POIDS d'un objet de masse m : P = m·g, en newtons. La MASSE de l'objet est la même
 *     partout, son POIDS change avec g : c'est la distinction que l'expérience montre. Le poids
 *     n'existe que si la gravité de référence est publiée : GM/R² n'est PAS substitué à une
 *     gravité déclarée inconnue (voir `labFacts`) ;
 *   - la VITESSE DE LIBÉRATION v = √(2GM/R), calculée ici pour un corps SPHÉRIQUE, sans
 *     rotation ni atmosphère, depuis la masse et le rayon publiés. Elle n'existe que si les
 *     deux le sont. C'est une grandeur `calculated`, jamais `measured`.
 *
 * La CHUTE LIBRE est idéalisée : pas de résistance de l'air, gravité CONSTANTE sur la hauteur
 * (t = √(2h/g), v = g·t). L'approximation n'est valable que si g varie peu entre le haut et le
 * sol : g(R+h)/g(R) = (R/(R+h))² ≈ 1 − 2h/R. `FALL_VALIDITY_FRACTION` fixe la limite, et un
 * résultat hors limite est SIGNALÉ (`withinValidity: false`), pas masqué : Bennu (rayon de
 * 245 m) laissée tomber de 10 m perd déjà plus de 8 % de sa gravité.
 */
import { G_SI } from '@/config/factSources';
import {
  calculated,
  isOneBarReference,
  labFact,
  radiusConventionOf,
  type LabResult,
  type RadiusConvention,
} from '@/core/labFacts';
import type { CelestialBodyConfig } from '@/types';

/**
 * Variation relative maximale de g sur la hauteur de chute pour que « g constante » soit retenue :
 * 2 %, soit h ≤ 1 % du rayon (`2h/R`). Un seuil, pas un théorème : il dit où l'erreur de l'hypothèse
 * dépasse le centième de la valeur.
 */
export const FALL_VALIDITY_FRACTION = 0.02;

/** Plage de hauteur de chute proposée (m) : de la chute d'un meuble à celle d'une falaise. */
export const FALL_HEIGHT_RANGE_M = { min: 1, max: 1000, default: 10 } as const;

/** Plage de masse d'objet proposée (kg). */
export const OBJECT_MASS_RANGE_KG = {
  min: 0.1,
  max: 200,
  default: 70,
} as const;

export interface FallResult {
  /** Durée de la chute (s) avec g constante. */
  readonly timeS: number;
  /** Vitesse à l'arrivée (m/s), v = g·t. */
  readonly impactSpeedMs: number;
  /** Variation relative de g entre le haut et le sol : 1 − (R/(R+h))². */
  readonly gravityChange: number;
  /** Vrai si `gravityChange` ≤ `FALL_VALIDITY_FRACTION`. */
  readonly withinValidity: boolean;
}

/** Chute libre idéalisée de hauteur `heightM` sous la gravité constante `g` (m/s²). */
export function freeFall(
  gravity: number,
  heightM: number,
  radiusM: number | null
): FallResult | null {
  if (!(gravity > 0) || !(heightM > 0)) return null;
  const timeS = Math.sqrt((2 * heightM) / gravity);
  // Sans rayon, la variation de g n'est pas calculable : l'approximation ne peut pas être dite valable.
  const gravityChange =
    radiusM !== null && radiusM > 0
      ? 1 - (radiusM / (radiusM + heightM)) ** 2
      : Number.NaN;
  return {
    timeS,
    impactSpeedMs: gravity * timeS,
    gravityChange,
    withinValidity:
      Number.isFinite(gravityChange) && gravityChange <= FALL_VALIDITY_FRACTION,
  };
}

/** Vitesse de libération (m/s) depuis la surface d'une sphère de masse `massKg` et de rayon `radiusM`. */
export function escapeSpeedMs(massKg: number, radiusM: number): number {
  return Math.sqrt((2 * G_SI * massKg) / radiusM);
}

/** Poids (N) d'un objet de masse `objectKg` sous la gravité `g`. */
export function weightN(objectKg: number, gravity: number): number {
  return objectKg * gravity;
}

export interface GravityRow {
  readonly mass: LabResult;
  readonly radius: LabResult;
  readonly gravity: LabResult;
  /** La « surface » est le niveau de 1 bar d'une géante : pas de sol. */
  readonly oneBarReference: boolean;
  readonly radiusConvention: RadiusConvention;
  readonly escapeSpeedMs: LabResult;
}

/**
 * Un corps est ÉLIGIBLE s'il a une masse ET un rayon publiés : sans eux, ni vitesse de libération ni
 * comparaison de masses. Un corps éligible sans gravité publiée reste dans le laboratoire, son poids
 * est dit indisponible.
 */
export function gravityRow(cfg: CelestialBodyConfig): GravityRow {
  const mass = labFact(cfg, 'massKg');
  const radius = labFact(cfg, 'radiusKm');
  const gravity = labFact(cfg, 'gravity');
  return {
    mass,
    radius,
    gravity,
    oneBarReference:
      radius.ok &&
      (isOneBarReference(radius.quantity.detail) ||
        (gravity.ok && isOneBarReference(gravity.quantity.detail))),
    radiusConvention: radiusConventionOf(
      radius.ok ? radius.quantity.detail : undefined
    ),
    escapeSpeedMs: calculated(
      [
        ['massKg', mass],
        ['radiusKm', radius],
      ],
      ([m, rKm]) => escapeSpeedMs(m, rKm * 1000)
    ),
  };
}

export function isGravityEligible(cfg: CelestialBodyConfig): boolean {
  const row = gravityRow(cfg);
  return row.mass.ok && row.radius.ok;
}

/** Poids d'un objet : calculé depuis la gravité de référence publiée, indisponible sinon. */
export function weightOf(row: GravityRow, objectKg: number): LabResult {
  return calculated([['gravity', row.gravity]], ([g]) => weightN(objectKg, g));
}

/** Chute libre sur ce corps : indisponible sans gravité de référence publiée. */
export function fallOf(row: GravityRow, heightM: number): FallResult | null {
  if (!row.gravity.ok) return null;
  return freeFall(
    row.gravity.quantity.value,
    heightM,
    row.radius.ok ? row.radius.quantity.value * 1000 : null
  );
}
