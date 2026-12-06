/**
 * LES RÉSONANCES ORBITALES D'UN SYSTÈME (GAL-PARALLEL-ACCELERATION-001, axe C). Pur, sans nouvelle donnée :
 * il ne lit que les PÉRIODES déjà livrées (`public/assets/sky/systems/*.json`).
 *
 * Deux planètes voisines sont dites proches d'une résonance p:q quand le rapport de leurs périodes
 * P_ext / P_int est proche de p/q (p > q, petits entiers). Ce n'est QU'UNE proximité de rapport, pas la
 * preuve d'un verrouillage : la résonance vraie se démontre par l'angle résonant (libration), qui exige
 * les longitudes, non publiées ici. Le module le dit en rendant `delta` (l'écart relatif au rapport
 * entier) et laisse l'affichage décider du mot (« proche de », jamais « en résonance »).
 */
export interface ResonanceMatch {
  /** Rapport de périodes réel P_ext / P_int (> 1). */
  ratio: number;
  /** Le rapport entier retenu p:q (p > q, premiers entre eux), ou null si aucun n'est assez proche. */
  p: number | null;
  q: number | null;
  /** (ratio − p/q) / (p/q), signé ; null sans correspondance. */
  delta: number | null;
}

/** Ordre maximal p considéré (8:5 est le plus haut de la chaîne de TRAPPIST-1). */
export const MAX_RESONANCE_P = 8;
/** Tolérance relative par défaut : 2 % (h/g de TRAPPIST-1 s'écarte de 1,3 % de 3:2) (les résonances vraies s'écartent de quelques 0,1 % à 1 %). */
export const DEFAULT_TOLERANCE = 0.02;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** La meilleure fraction p/q (p ≤ maxP, p > q ≥ 1) pour le rapport donné, dans la tolérance, ou aucune. */
export function nearestResonance(
  ratio: number,
  tolerance = DEFAULT_TOLERANCE,
  maxP = MAX_RESONANCE_P
): ResonanceMatch {
  const none: ResonanceMatch = { ratio, p: null, q: null, delta: null };
  if (!(ratio > 1) || !Number.isFinite(ratio)) return none;
  let best: ResonanceMatch = none;
  let bestAbs = Infinity;
  for (let p = 2; p <= maxP; p++) {
    for (let q = 1; q < p; q++) {
      if (gcd(p, q) !== 1) continue;
      const delta = (ratio - p / q) / (p / q);
      if (Math.abs(delta) < bestAbs) {
        bestAbs = Math.abs(delta);
        best = { ratio, p, q, delta };
      }
    }
  }
  return bestAbs <= tolerance ? best : none;
}

/**
 * Les résonances entre planètes CONSÉCUTIVES (par période croissante). Les périodes absentes ou
 * non positives sont ignorées : une chaîne ne saute pas une planète inconnue en prétendant qu'elle
 * est voisine de la suivante (le trou est dit par l'écart des indices).
 */
export function resonanceChain(
  planets: readonly { name: string; periodDays: number | null }[],
  tolerance = DEFAULT_TOLERANCE
): Array<ResonanceMatch & { inner: string; outer: string }> {
  const known = planets
    .filter(
      (p): p is { name: string; periodDays: number } =>
        p.periodDays !== null && p.periodDays > 0
    )
    .sort((a, b) => a.periodDays - b.periodDays);
  const out: Array<ResonanceMatch & { inner: string; outer: string }> = [];
  for (let i = 1; i < known.length; i++) {
    const inner = known[i - 1]!;
    const outer = known[i]!;
    out.push({
      ...nearestResonance(outer.periodDays / inner.periodDays, tolerance),
      inner: inner.name,
      outer: outer.name,
    });
  }
  return out;
}
