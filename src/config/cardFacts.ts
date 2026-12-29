/**
 * LA PROVENANCE DES FAITS, chargée à la PREMIÈRE ouverture d'une fiche (lot 52, 2026-10-15).
 *
 * Source, méthode, citation, incertitude, détail, date et raison de chaque fait ne sont lus que
 * par la fiche (`core/bodyFacts.ts`). Ils pesaient 61 363 octets du démarrage ; le navigateur ne
 * reçoit plus que les valeurs, et ce module repose le reste depuis
 * `virtual:registry-text/card-facts` (règle dans `core/registryText.ts::deferFactProvenance`).
 *
 * Les LIBELLÉS de ces faits et de leur provenance (`stat.*`, `fact.*`, `detail.*`) suivent la même
 * règle (GAL-PRODUCT-MATURITY-002) : ils vivent dans `i18n/dict-card-*`, que la fiche chargeait déjà
 * avec ses blocs, et la provenance n'est dite arrivée qu'une fois les deux là. Sans cela, la liste
 * pourrait afficher des clés brutes.
 *
 * Tant qu'elle n'est pas là, la fiche n'affiche AUCUN fait, et c'est voulu : `bodyFact` rendrait
 * chaque valeur « pas encore sourcée », une affirmation fausse à l'écran. `ui/bodyInfo.ts` lit
 * donc `factProvenancePending()` et marque sa liste occupée.
 *
 * Le REGISTRE DES SOURCES (qui publie, sous quel titre, à quelle adresse) arrive par le même chemin depuis le 2026-12-29 : sans lui, une
 * fiche citerait des numéros sans nom.
 *
 * En test et dans les pages générées, les fiches ne sont pas allégées : il ne manque alors que le registre, et `loadCardFacts` rend 0.
 */
import { NAVIGABLE_BODIES } from './navigable';
import { ENTITY_RECORDS } from '@/registry/entities';
import { SPACECRAFT_RECORDS } from '@/registry/spacecraft';
import { INTERSTELLAR_RECORDS } from '@/registry/interstellar';
import { hydrateFactProvenance } from '@/registry/load';
import { FACTS_DEFERRED_FLAG } from '@/core/registryText';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { FactSource } from './factSources';

const deferred = [
  ...ENTITY_RECORDS,
  ...SPACECRAFT_RECORDS,
  ...INTERSTELLAR_RECORDS,
].some((record) => (record as Record<string, unknown>)[FACTS_DEFERRED_FLAG]);

type SourceRegistry = typeof import('./factSourceRegistry');
let sources: SourceRegistry | null = null;
let pending: Promise<number> | null = null;

/** Vrai tant que la provenance des faits n'est pas reposée sur les corps, ou que le registre des sources manque. */
export function factProvenancePending(): boolean {
  return sources === null;
}

/** La source citée par un fait ; `undefined` si le registre ne la connaît pas, ou n'est pas encore là (`factProvenancePending`). */
export const cardSource = (id: string): FactSource | undefined =>
  sources?.factSource(id);

/** Les hôtes vers lesquels la fiche accepte un lien. */
export const cardSourceHosts = (): ReadonlySet<string> =>
  sources?.FACT_SOURCE_HOSTS ?? new Set();

/**
 * Repose la provenance une fois, et rend le nombre de faits reposés. Idempotent ; un échec de
 * réseau n'est PAS retenu, pour que la prochaine ouverture de fiche réessaie.
 */
export function loadCardFacts(): Promise<number> {
  if (!factProvenancePending()) return Promise.resolve(0);
  if (pending) return pending;
  const run = Promise.all([
    deferred ? import('virtual:registry-text/card-facts') : null,
    import('./factSourceRegistry'),
    loadDeferredMessages(),
  ]).then(([module, registry]) => {
    sources = registry;
    if (!module) return 0;
    return hydrateFactProvenance(
      NAVIGABLE_BODIES as ReadonlyMap<
        string,
        { realData?: Record<string, unknown> }
      >,
      module.default
    );
  });
  pending = run;
  run.catch(() => {
    pending = null;
  });
  return run;
}
