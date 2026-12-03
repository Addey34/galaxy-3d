/**
 * COMMANDES DIFFÉRÉES, JAMAIS PÉRIMÉES (GAL-SPACECRAFT-EXPLORATION-001) : une commande qui attend un
 * `import()` ou un chargement peut arriver APRÈS que le visiteur a choisi autre chose. Elle ne doit
 * alors rien faire, surtout pas reprendre la caméra. Chaque commande prend un jeton à l'émission, et
 * toute nouvelle sélection (ou commande) invalide les jetons déjà émis.
 */
export interface StaleGuard {
  /** Émet un jeton pour une nouvelle commande ; invalide tous les précédents. */
  issue(): number;
  /** Ce jeton est-il encore celui de la dernière commande, sans nouvelle sélection depuis ? */
  isCurrent(token: number): boolean;
  /** Une sélection (ou un arrêt) invalide les commandes en attente. */
  invalidate(): void;
}

export function createStaleGuard(): StaleGuard {
  let epoch = 0;
  return {
    issue: () => ++epoch,
    isCurrent: (token) => token === epoch,
    invalidate: () => {
      epoch++;
    },
  };
}
