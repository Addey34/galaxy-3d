/**
 * LE VERDICT D'UNE REMONTÉE, SANS NAVIGATEUR (GAL-MISSION-EXPLORATION-002).
 *
 * Les scénarios des régions cuites (`regionalExplorationMars`, `regionalExplorationMoon`, `regionalImageryMoon`)
 * remontaient à la molette en jugeant l'état APRÈS CHAQUE CRAN, sans attendre que la scène s'arrête. Sur un
 * processeur lent la remontée dépasse le moteur : le bandeau passe d'un crédit régional à « caché » sans que le
 * sondage ait vu l'état intermédiaire (la base), et le prédicat « le bandeau est visible sans le crédit de la région »
 * ne devient jamais vrai (run `47427079117`, Gale, 300 s puis réussite au réessai en 1,3 min). L'hypothèse n'a pas été
 * prouvée sur ce run ; la remontée qui suit est construite pour ne plus en dépendre : un cran, l'ARRÊT de la scène,
 * puis la lecture. Ce fichier porte le jugement des lectures ; le pilote est `regionalRegion.ts::ascendSettled`.
 */
export interface AscentStep {
  /** Le bandeau d'imagerie est visible à l'arrêt. */
  visible: boolean;
  /** Son crédit est celui de la région. */
  regional: boolean;
  /** Son crédit est non vide. */
  hasCredit: boolean;
  /** Le niveau peint (`data-level`), ou `null` quand le bandeau est caché. */
  level: number | null;
  /** Le nombre de requêtes vers le jeu régional depuis le début du scénario. */
  regionRequests: number;
}

export interface AscentVerdict {
  /** Le premier cran où la base est annoncée (bandeau visible, crédit non vide, sans le crédit régional). */
  baseResumedAt: number | null;
  /** Une imagerie régionale est de nouveau annoncée APRÈS que la base a repris. */
  regionalAfterBase: boolean;
  /** Requêtes régionales parties après la reprise de la base : zéro si le moteur ne demande plus rien. */
  requestsAfterBase: number;
  /** La remontée est allée jusqu'au bout : le dernier cran a le bandeau caché (la surface streamée est quittée). */
  endedHidden: boolean;
}

export function judgeAscent(steps: readonly AscentStep[]): AscentVerdict {
  const baseResumedAt = steps.findIndex(
    (s) => s.visible && s.hasCredit && !s.regional
  );
  if (baseResumedAt < 0)
    return {
      baseResumedAt: null,
      regionalAfterBase: false,
      requestsAfterBase: 0,
      endedHidden: steps.at(-1)?.visible === false,
    };
  const after = steps.slice(baseResumedAt + 1);
  return {
    baseResumedAt,
    regionalAfterBase: after.some((s) => s.visible && s.regional),
    requestsAfterBase:
      (steps.at(-1)?.regionRequests ?? 0) -
      steps[baseResumedAt]!.regionRequests,
    endedHidden: steps.at(-1)?.visible === false,
  };
}
