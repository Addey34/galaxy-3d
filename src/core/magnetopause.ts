/**
 * LA FORME D'UN BOUCLIER MAGNÉTIQUE (lot 40) : la magnétopause, surface de révolution autour de la ligne planète-Soleil. La loi est
 * celle de Shue et al. (1997), r = r0 (2 / (1 + cos θ))^α, que MESSENGER a retrouvée autour de Mercure. r0 est la distance du nez,
 * côté Soleil ; α dit combien la queue s'ouvre. Pur.
 */

/** Distance au centre dans la direction `theta` (radians, 0 = vers le Soleil), dans l'unité de `nose`. */
export function shieldRadius(
  nose: number,
  flare: number,
  theta: number
): number {
  return nose * (2 / (1 + Math.cos(theta))) ** flare;
}

/**
 * Le profil, du nez vers la queue : des couples [vers le Soleil, à côté], arrêtés à `tail` derrière la planète. La vraie queue
 * continue bien au-delà.
 */
export function shieldProfile(
  nose: number,
  flare: number,
  tail: number,
  steps = 48
): [number, number][] {
  const at = (theta: number): [number, number] => {
    const r = shieldRadius(nose, flare, theta);
    return [r * Math.cos(theta), r * Math.sin(theta)];
  };
  // La direction où la surface passe à `tail` derrière : la distance vers l'arrière ne fait que croître avec l'angle.
  let low = 0;
  let high = Math.PI - 1e-6;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (at(middle)[0] > -tail) low = middle;
    else high = middle;
  }
  return Array.from({ length: steps + 1 }, (_, i) => at((low * i) / steps));
}
