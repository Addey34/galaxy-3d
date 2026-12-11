/**
 * LA PROFONDEUR D'HISTORIQUE des vues secondaires (GAL-UNIVERSE-CONTINUITY-001).
 *
 * Passer d'une vue à l'autre ajoute UNE entrée d'historique : « Retour » du navigateur revient à la vue
 * précédente. Le bouton « Retour au Système solaire », lui, doit revenir à l'entrée solaire d'un seul
 * coup, quel que soit le nombre de vues traversées. Chaque entrée ouverte DEPUIS le Système solaire
 * porte donc dans son état le nombre d'entrées de vue qui la séparent de lui. Une vue arrivée par un
 * LIEN n'a rien à retrouver derrière elle : son état reste nul, et le bouton réécrit l'adresse.
 */
const KEY = 'galViewDepth';

/** Le nombre d'entrées de vue au-dessus du Système solaire, ou `null` quand l'entrée n'en dit rien. */
export function viewDepth(): number | null {
  const state = window.history.state as Record<string, unknown> | null;
  const depth = state?.[KEY];
  return typeof depth === 'number' && depth > 0 ? depth : null;
}

/** L'état de l'entrée ajoutée par une ouverture DEPUIS le Système solaire. */
export const stateFromSolar = (): Record<string, number> => ({ [KEY]: 1 });

/** L'état de l'entrée ajoutée AU-DESSUS de l'entrée courante (vue suivante, exploration). */
export function stateDeeper(): Record<string, number> | null {
  const depth = viewDepth();
  return depth === null ? null : { [KEY]: depth + 1 };
}

/**
 * Ferme la vue côté historique : revient à l'entrée solaire quand on sait à quelle distance elle est,
 * sinon retire l'entrée que l'ouverture avait ajoutée, sinon réécrit l'adresse (`replace`).
 */
export function leaveByHistory(pushed: boolean, replace: () => void): void {
  const depth = viewDepth();
  if (depth !== null) window.history.go(-depth);
  else if (pushed) window.history.back();
  else replace();
}

/**
 * Bascule d'une vue à l'autre. `leave` rend la boucle et la scène SANS toucher à l'historique, puis
 * l'adresse de la vue cible entre dans une entrée neuve, puis `open` l'ouvre depuis cette adresse.
 * Dans cet ordre : deux vues ne se partagent jamais le rendu de remplacement.
 */
export function switchView(
  search: string,
  leave: () => void,
  open: () => void
): void {
  const state = stateDeeper();
  leave();
  window.history.pushState(
    state,
    '',
    `${window.location.pathname}${search}${window.location.hash}`
  );
  open();
}
