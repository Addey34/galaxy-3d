/**
 * LE TEMPS DANS LE CASQUE (lot 8, 2026-12-30) : maths pures, sans DOM, sans Three.js, sans WebXR.
 *
 * Au bureau, la vitesse est un curseur. Dans un casque on ne vise pas un curseur : la vitesse avance par CRANS, un par
 * poussée du stick (ou par ligne du menu). Les crans sont les unités que le libellé du curseur sait nommer.
 */

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;
const WEEK = 604_800;
const MONTH = 2_592_000;
const YEAR = 31_557_600;

/** Vitesses proposées, en secondes simulées par seconde réelle, du passé vers le futur. */
export const XR_SPEEDS: readonly number[] = [
  -YEAR,
  -MONTH,
  -WEEK,
  -DAY,
  -HOUR,
  -MINUTE,
  1,
  MINUTE,
  HOUR,
  DAY,
  WEEK,
  MONTH,
  YEAR,
];

/** Le cran suivant (`direction` 1) ou précédent (-1) à partir de N'IMPORTE quelle vitesse, celle du curseur comprise. */
export function nextXRSpeed(current: number, direction: 1 | -1): number {
  const found =
    direction > 0
      ? XR_SPEEDS.find((s) => s > current * (1 + Math.sign(current) * 1e-3))
      : [...XR_SPEEDS]
          .reverse()
          .find((s) => s < current * (1 - Math.sign(current) * 1e-3));
  return found ?? XR_SPEEDS[direction > 0 ? XR_SPEEDS.length - 1 : 0]!;
}

/** Il faut pousser franchement, puis relâcher : le même stick tourne le joueur de gauche à droite. */
const PUSH = 0.7;
const RELEASE = 0.3;

/**
 * Un cran par poussée verticale. Vers l'avant, l'axe WebXR est NÉGATIF : pousser vers l'avant accélère. Une poussée plus
 * latérale que verticale appartient au virage.
 */
export function stepSpeedStick(
  axisX: number,
  axisY: number,
  armed: boolean
): { direction: 1 | -1 | 0; armed: boolean } {
  if (Math.abs(axisY) < RELEASE) return { direction: 0, armed: true };
  if (!armed || Math.abs(axisY) < PUSH || Math.abs(axisX) >= Math.abs(axisY))
    return { direction: 0, armed };
  return { direction: axisY < 0 ? 1 : -1, armed: false };
}
