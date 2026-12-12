/**
 * L'ANCIEN SOL SOUS UN NOUVEAU JEU (GAL-SURFACE-MONOTONIC-LOD-001, contrôle final).
 *
 * Quand le jeu de tuiles change (l'image du jour VIIRS, puis la mosaïque annuelle Sentinel-2, ou un autre jour
 * sur une autre grille), l'ancienne génération reste posée sous les feuilles du nouveau jeu qui ne sont pas
 * encore visibles. Jusqu'ici un DÉLAI de 2,5 s l'abandonnait sous les feuilles non arrivées, ce qui confondait
 * trois choses que rien ne sépare dans le temps :
 *
 *  - la LATENCE : la requête est en vol ou en file, ou n'a encore jamais échoué ; la réponse n'a fait que
 *    tarder (un hôte lent, un réseau chargé). Le sol d'avant se garde : le retirer montrerait la sphère livrée,
 *    plus floue que ce qui se voyait.
 *  - l'ÉCHEC TRANSITOIRE : une erreur isolée (coupure, limite de débit, 5xx), dont la reprise est déjà planifiée
 *    (`core/tileRetry.ts`). Même décision : on garde, la reprise peut réussir.
 *  - l'ABSENCE AVÉRÉE : le service répond que la tuile n'existe pas (404, 410) ou échoue de nouveau malgré la
 *    reprise. Le sol d'avant part (sans quoi des plaques d'une AUTRE source resteraient sur le sol net, défaut
 *    mesuré à 19 et 11,7 km au-dessus du Brésil).
 *
 * Reste une borne dure (`STALE_CROSS_GRID_MAX_MS`) : une requête que personne ne termine ne retient pas
 * l'ancienne image pour toujours. Fonctions pures, l'horloge est celle de l'appelant.
 */

/** Échecs consécutifs d'une même tuile à partir desquels son absence est tenue pour avérée. */
export const STALE_CONFIRMED_FAILURES = 2;

/**
 * Borne dure de la couverture de secours d'une AUTRE grille, en ms depuis la bascule. Choisie large devant une
 * latence d'hôte (secondes) et courte devant une panne ; NON mesurée sur un hôte réellement bloqué.
 */
export const STALE_CROSS_GRID_MAX_MS = 30_000;

/** Ce qu'on sait d'une tuile qui a échoué. */
export interface TileFailure {
  failures: number;
  /** Le service a dit que la tuile n'existe pas (404, 410). */
  confirmed: boolean;
  /**
   * Parmi les échecs, ceux où le service n'a RIEN répondu (échéance, `core/loadDeadline`). Un silence n'a rien
   * dit de la tuile : il ne prouve jamais son absence, si souvent qu'il se répète.
   */
  silences?: number;
}

export type MissingLeafWait = 'latency' | 'transient' | 'absent';

/** Qu'est-ce qui explique qu'une feuille voulue ne soit pas arrivée ? `undefined` : jamais d'échec. */
export function classifyMissingLeaf(
  failure: TileFailure | undefined
): MissingLeafWait {
  if (!failure) return 'latency';
  if (
    failure.confirmed ||
    failure.failures - (failure.silences ?? 0) >= STALE_CONFIRMED_FAILURES
  )
    return 'absent';
  return 'transient';
}

/** L'ancienne image doit-elle rester sous cette feuille non arrivée ? */
export function keepStaleUnderMissing(options: {
  failure: TileFailure | undefined;
  /** Millisecondes écoulées depuis la bascule de jeu. */
  sinceSwapMs: number;
}): boolean {
  if (options.sinceSwapMs >= STALE_CROSS_GRID_MAX_MS) return false;
  return classifyMissingLeaf(options.failure) !== 'absent';
}
