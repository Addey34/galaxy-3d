/**
 * Navigation immersive : maths pures de la téléportation (GAL-IMMERSIVE-EXPLORATION-003).
 *
 * Un déplacement en VR est DISCRET : un saut d'un point à un autre, jamais un mouvement continu imposé,
 * et jamais une prise de contrôle de l'orientation de la tête. Ce module ne connaît ni Three.js ni WebXR :
 * seulement des nombres et des triplets, pour que chaque règle soit testée et falsifiée.
 */

export type Vec3 = readonly [number, number, number];

/** Plus près qu'un rayon et demi du centre : jamais. Le joueur n'atterrit pas dans le corps ni collé à lui. */
export const MIN_APPROACH_RADII = 1.5;

/** Durée du fondu qui masque le saut (descente puis remontée de l'opacité), en secondes : court, un seul cut. */
export const FADE_DURATION_S = 0.28;

/** Profondeur de l'historique de retour. */
export const HISTORY_DEPTH = 8;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/**
 * Distance d'arrivée : celle du cadrage du corps (`cameraDistance.explo`), relevée au plancher de
 * `MIN_APPROACH_RADII` rayons quand le rayon du corps est connu. Un cadrage plus serré que le plancher
 * (donnée erronée) ne peut donc pas poser le visiteur sous la surface.
 */
export function arrivalDistance(viewDistance: number, radius: number): number {
  const floor =
    Number.isFinite(radius) && radius > 0 ? radius * MIN_APPROACH_RADII : 0;
  return Math.max(viewDistance, floor);
}

/**
 * Position d'arrivée : recule de `arrivalDistance` depuis le corps, du côté d'où l'on regardait déjà.
 * Sans direction exploitable (déjà sur le corps), l'axe +Z, dit et constant.
 */
export function planTeleport(
  bodyPos: Vec3,
  viewDistance: number,
  radius: number,
  playerOffset: Vec3
): Vec3 {
  let approach = sub(playerOffset, bodyPos);
  let n = len(approach);
  if (n < 1e-6) {
    approach = [0, 0, 1];
    n = 1;
  }
  const d = arrivalDistance(viewDistance, radius);
  return [
    bodyPos[0] + (approach[0] / n) * d,
    bodyPos[1] + (approach[1] / n) * d,
    bodyPos[2] + (approach[2] / n) * d,
  ];
}

/** Vrai si deux positions de joueur sont la même à un millième d'unité près : pas de saut pour rien. */
export function samePlace(a: Vec3, b: Vec3): boolean {
  return len(sub(a, b)) < 1e-3;
}

/**
 * Opacité du fondu à l'instant `t` (secondes depuis le début) : monte à 1 à mi-course puis redescend.
 * `null` une fois fini. La mi-course est l'instant du saut (`FADE_DURATION_S / 2`).
 */
export function fadeOpacity(t: number): number | null {
  if (t < 0) return 0;
  if (t >= FADE_DURATION_S) return null;
  const half = FADE_DURATION_S / 2;
  return t < half ? t / half : (FADE_DURATION_S - t) / half;
}

/** Historique des positions quittées, pour revenir en arrière d'un cran (gâchette de retour). */
export class TeleportHistory {
  private readonly stack: Vec3[] = [];

  push(place: Vec3): void {
    const last = this.stack[this.stack.length - 1];
    if (last && samePlace(last, place)) return;
    this.stack.push([place[0], place[1], place[2]]);
    if (this.stack.length > HISTORY_DEPTH) this.stack.shift();
  }

  /** La dernière position quittée, retirée ; `null` si l'historique est vide. */
  pop(): Vec3 | null {
    return this.stack.pop() ?? null;
  }

  /** La dernière position quittée, SANS la retirer. */
  peek(): Vec3 | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  get size(): number {
    return this.stack.length;
  }

  clear(): void {
    this.stack.length = 0;
  }
}
