/**
 * LES RÉSONANCES ORBITALES D'UN SYSTÈME (GAL-PARALLEL-ACCELERATION-001, axe C). Pur, sans nouvelle donnée :
 * il ne lit que les PÉRIODES déjà livrées (`public/assets/sky/systems/*.json`).
 *
 * Deux planètes voisines sont dites proches d'une résonance p:q quand le rapport de leurs périodes
 * P_ext / P_int est proche de p/q (p > q, petits entiers). Ce n'est QU'UNE proximité de rapport, pas la
 * preuve d'un verrouillage : la résonance vraie se démontre par l'angle résonant (libration), qui exige
 * les longitudes, non publiées ici. Le module le dit en rendant `delta` (l'écart relatif au rapport
 * entier) et laisse l'affichage décider du mot (« proche de », jamais « en résonance »). Trois choses distinctes : un
 * rapport proche d'un entier (ce module), une COMMENSURABILITÉ (rapport exact à la précision des périodes, que les
 * incertitudes publiées permettraient de tester, non lues ici) et une résonance dynamique DÉMONTRÉE (angle résonant).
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
/**
 * Tolérance relative par défaut : 1 %. À 2 % (p <= 8), 41 % des rapports tirés au hasard tombent près d'une fraction : la
 * « proximité » ne dirait presque rien. À 1 %, 21 % (`chanceOfCloseMatch`, calculé, jamais recopié). Le rapport
 * h/g de TRAPPIST-1 (1,3 % de 3:2) n'est donc PAS signalé : son rapport est montré, sans fraction.
 */
export const DEFAULT_TOLERANCE = 0.01;

/**
 * La part des rapports de périodes qui tomberaient à moins de `tolerance` d'une fraction p/q (p <= maxP) s'ils étaient
 * tirés AU HASARD, log-uniformément entre 1,05 et 6 (l'étendue où ces fractions existent). C'est le taux de fausses
 * alarmes de la proximité : il se montre à côté de tout résultat, parce qu'une proximité de rapport n'est une
 * information qu'à cette échelle.
 */
const chanceCache = new Map<string, number>();
export function chanceOfCloseMatch(
  tolerance = DEFAULT_TOLERANCE,
  maxP = MAX_RESONANCE_P
): number {
  const key = `${tolerance}|${maxP}`;
  const cached = chanceCache.get(key);
  if (cached !== undefined) return cached;
  const lo = Math.log(1.05);
  const hi = Math.log(6);
  const steps = 6000;
  let hits = 0;
  for (let i = 0; i < steps; i++) {
    const ratio = Math.exp(lo + ((hi - lo) * (i + 0.5)) / steps);
    if (nearestResonance(ratio, tolerance, maxP).p !== null) hits++;
  }
  const chance = hits / steps;
  chanceCache.set(key, chance);
  return chance;
}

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
 * Les rapports entre planètes CONSÉCUTIVES (par période croissante). Si la période d'UNE planète manque, rien n'est
 * calculé (liste vide) : on ne saurait pas si les deux planètes comparées sont voisines, et une chaîne qui saute une
 * planète inconnue en prétendant le contraire serait fausse.
 */
export function resonanceChain(
  planets: readonly { name: string; periodDays: number | null }[],
  tolerance = DEFAULT_TOLERANCE
): Array<ResonanceMatch & { inner: string; outer: string }> {
  if (planets.some((p) => p.periodDays === null || !(p.periodDays > 0)))
    return [];
  const known = [...planets]
    .map((p) => ({ name: p.name, periodDays: p.periodDays as number }))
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
