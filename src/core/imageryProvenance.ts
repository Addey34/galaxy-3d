/**
 * COMMENT LE BANDEAU DE PROVENANCE DIT LES DATES D'UNE MOSAÏQUE (GAL-SURFACE-COVERAGE-002).
 *
 * Module PUR, sans état ni DOM : le panneau (`ui/surfacePanel`) lui demande QUELLE phrase employer, et
 * `src/core/imageryProvenance.test.ts` fixe le choix. Quatre formes, dans cet ordre de priorité :
 *
 *  1. `day`        : une couche DATÉE, figée sur un jour publié ;
 *  2. `candidates` : l'intervalle est une ENVELOPPE CONSERVATIVE des images candidates des index d'une
 *                    archive (`acquired.basis` de la fiche), jamais les dates des images de la mosaïque ;
 *  3. `oneMonth`   : l'intervalle tient dans un mois ;
 *  4. `range`      : l'intervalle que la source déclare (cas de toutes les fiches existantes).
 *
 * Une fiche qui ne déclare pas `basis` retombe donc sur le comportement d'avant ce lot, mot pour mot.
 */
export type AcquiredPhrase = 'day' | 'candidates' | 'oneMonth' | 'range';

export interface AcquiredPhraseInput {
  /** Jour d'une couche datée, ou `null` pour une mosaïque. */
  readonly day: string | null;
  /** Nature déclarée de l'intervalle, ou `null` (intervalle lu tel que la source le déclare). */
  readonly acquiredBasis: 'candidate-envelope' | null;
  /** Les deux bornes tombent-elles dans le même mois affiché ? */
  readonly sameMonth: boolean;
}

export function acquiredPhrase(input: AcquiredPhraseInput): AcquiredPhrase {
  if (input.day) return 'day';
  if (input.acquiredBasis === 'candidate-envelope') return 'candidates';
  return input.sameMonth ? 'oneMonth' : 'range';
}
