/**
 * COMMENT LA PROVENANCE DIT LES DATES D'UNE MOSAÏQUE OU D'UN RELIEF (GAL-SURFACE-COVERAGE-002,
 * GAL-PRODUCT-MATURITY-002).
 *
 * Module PUR, sans état ni DOM : le panneau (`ui/surfacePanel`, imagerie ET relief) et le journal de mission
 * (`ui/missionJournal`) lui demandent QUELLE phrase employer, et `src/core/imageryProvenance.test.ts` fixe le
 * choix. Une seule lecture de `acquired.basis` : aucune surface ne la réinterprète. Cinq formes, dans cet
 * ordre de priorité :
 *
 *  1. `day`        : une couche DATÉE, figée sur un jour publié ;
 *  2. `candidates` : l'intervalle est une ENVELOPPE CONSERVATIVE des images candidates des index d'une
 *                    archive (`acquired.basis` de la fiche), jamais les dates des images de la mosaïque ;
 *  3. `mission`    : les bornes sont celles de la PHASE de la mission (la source ne date pas ses images) ;
 *  4. `oneMonth`   : l'intervalle tient dans un mois ;
 *  5. `range`      : l'intervalle que la source déclare.
 *
 * Une fiche qui ne déclare pas `basis` retombe donc sur le comportement d'avant ce lot, mot pour mot.
 */
import type { MessageKey } from '@/i18n/locales';

/** La nature DÉCLARÉE d'un intervalle (`acquired.basis` d'une fiche) ; absente : la période de la source. */
export type AcquiredBasis = 'candidate-envelope' | 'mission-phase';

export type AcquiredPhrase =
  'day' | 'candidates' | 'mission' | 'oneMonth' | 'range';

/** Ce dont on dit la période : une mosaïque d'images, ou un modèle d'altitude. */
export type ProvenanceProduct = 'imagery' | 'relief';

export interface AcquiredPhraseInput {
  /** Jour d'une couche datée, ou `null` pour une mosaïque. */
  readonly day: string | null;
  /** Nature déclarée de l'intervalle, ou `null` (intervalle lu tel que la source le déclare). */
  readonly acquiredBasis: AcquiredBasis | null;
  /** Les deux bornes tombent-elles dans le même mois affiché ? */
  readonly sameMonth: boolean;
}

export function acquiredPhrase(input: AcquiredPhraseInput): AcquiredPhrase {
  if (input.day) return 'day';
  if (input.acquiredBasis === 'candidate-envelope') return 'candidates';
  if (input.acquiredBasis === 'mission-phase') return 'mission';
  return input.sameMonth ? 'oneMonth' : 'range';
}

/**
 * La clé de la phrase. Des bornes de mission se disent de la même façon partout ; un relief n'a ni jour ni
 * mois nommé seul, et ses images candidates ne sont pas « celles de cette mosaïque ».
 */
export function periodKey(
  product: ProvenanceProduct,
  phrase: AcquiredPhrase
): MessageKey {
  if (phrase === 'mission') return 'journal.period.mission';
  if (product === 'relief')
    return phrase === 'candidates'
      ? 'surface.relief.acquiredCandidates'
      : 'surface.relief.acquired';
  if (phrase === 'candidates') return 'surface.imagery.acquiredCandidates';
  if (phrase === 'day') return 'surface.imagery.day';
  return phrase === 'oneMonth'
    ? 'surface.imagery.acquiredOneMonth'
    : 'surface.imagery.acquired';
}
