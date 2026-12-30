/**
 * LES BRAS DE LA VOIE LACTÉE (lot 8, 2026-12-30), tels que Reid et al. (2019) les ajustent sur les distances
 * mesurées par radio de jeunes étoiles massives. Module pur.
 *
 * Chaque bras est une spirale logarithmique, avec un coude : ln(R / Rcoude) = −(β − βcoude) tan ψ, où β est l'azimut
 * autour du centre galactique, nul vers le Soleil et croissant dans le sens de la rotation. Les positions sont
 * gardées par rapport au SOLEIL, avec le centre à la distance de cet article : ce sont des distances au Soleil qui ont
 * été mesurées. Le repère du centre galactique de la vue vient d'un autre article, 125 pc plus loin.
 */
import raw from '@/registry/deep-space/spiralArms.json';
import { sceneKpc, PC_PER_KPC, type Reference, type Vec3 } from './deepSpace';

const RAD = Math.PI / 180;

export type SpiralArmId =
  | 'three-kpc'
  | 'norma'
  | 'scutum-centaurus'
  | 'sagittarius-carina'
  | 'local'
  | 'perseus'
  | 'outer';

export interface SpiralArm {
  id: SpiralArmId;
  /** Étoiles à parallaxe mesurée attribuées à ce bras. */
  stars: number;
  /** Longitude galactique où la ligne de visée est tangente au bras (quatrième quadrant), ou null. */
  tangencyDeg: number | null;
  /** L'arc d'azimut où les étoiles ont été mesurées : le seul dessiné. */
  azimuthDeg: readonly [number, number];
  kinkDeg: number;
  kinkKpc: number;
  /** Angle d'inclinaison du bras avant (β ≤ coude) et après le coude. */
  pitchBeforeDeg: number;
  pitchAfterDeg: number;
  /** Dispersion (un écart-type) des étoiles autour de la ligne, au coude. */
  widthKpc: number;
}

export const SPIRAL_ARMS = raw.arms as unknown as readonly SpiralArm[];
export const SPIRAL_REFERENCE: Reference = raw.reference;
export const SPIRAL_SUN_TO_CENTRE_KPC = raw.sunToCentreKpc;
export const SPIRAL_STARS = SPIRAL_ARMS.reduce((sum, a) => sum + a.stars, 0);

/** Distance au centre galactique (kpc) du bras à l'azimut `azimuthDeg`. */
export function armRadiusKpc(arm: SpiralArm, azimuthDeg: number): number {
  const pitch =
    azimuthDeg <= arm.kinkDeg ? arm.pitchBeforeDeg : arm.pitchAfterDeg;
  return (
    arm.kinkKpc *
    Math.exp(-(azimuthDeg - arm.kinkDeg) * RAD * Math.tan(pitch * RAD))
  );
}

/** Largeur (un écart-type) du bras : elle croît avec la distance au centre. */
export function armWidthKpc(arm: SpiralArm, radiusKpc: number): number {
  return arm.widthKpc + raw.widthSlopeKpcPerKpc * (radiusKpc - arm.kinkKpc);
}

/** Position galactique vue du Soleil (kpc) : x vers le centre, y dans le sens de la rotation. */
export function armPositionKpc(
  radiusKpc: number,
  azimuthDeg: number
): [number, number] {
  return [
    SPIRAL_SUN_TO_CENTRE_KPC - radiusKpc * Math.cos(azimuthDeg * RAD),
    radiusKpc * Math.sin(azimuthDeg * RAD),
  ];
}

const toScene = (x: number, y: number): Vec3 =>
  sceneKpc([x * PC_PER_KPC, y * PC_PER_KPC, 0]);

/** Le bras dans la scène : sa ligne, et les deux bords de sa bande à un écart-type. */
export function armBand(
  arm: SpiralArm,
  stepDeg = 1
): { line: Vec3[]; inner: Vec3[]; outer: Vec3[] } {
  const [from, to] = arm.azimuthDeg;
  const count = Math.max(2, Math.ceil((to - from) / stepDeg) + 1);
  const line: Vec3[] = [];
  const inner: Vec3[] = [];
  const outer: Vec3[] = [];
  for (let k = 0; k < count; k += 1) {
    const azimuth = from + ((to - from) * k) / (count - 1);
    const radius = armRadiusKpc(arm, azimuth);
    const [x, y] = armPositionKpc(radius, azimuth);
    // La bande est perpendiculaire au bras : tangente prise sur un petit pas, tournée d'un quart de tour.
    const at = (a: number) => armPositionKpc(armRadiusKpc(arm, a), a);
    const [x0, y0] = at(azimuth - 0.01);
    const [x1, y1] = at(azimuth + 0.01);
    const length = Math.hypot(x1 - x0, y1 - y0);
    const half = armWidthKpc(arm, radius);
    const nx = ((y1 - y0) / length) * half;
    const ny = (-(x1 - x0) / length) * half;
    line.push(toScene(x, y));
    inner.push(toScene(x + nx, y + ny));
    outer.push(toScene(x - nx, y - ny));
  }
  return { line, inner, outer };
}

/** Où écrire le nom du bras : au milieu de son arc mesuré. */
export function armLabelPoint(arm: SpiralArm): Vec3 {
  const azimuth = (arm.azimuthDeg[0] + arm.azimuthDeg[1]) / 2;
  return toScene(...armPositionKpc(armRadiusKpc(arm, azimuth), azimuth));
}
