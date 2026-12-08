/**
 * L'ENVELOPPE D'UN SHARD e2e : UN SEUL ENDROIT (GAL-RELEASE-RELIABILITY-001, correction CTO AC4).
 *
 * `ci:health` (`scripts/check-ci-health.mjs`) et la porte de publication (`scripts/lib/release-gate.mjs`) lisent
 * la même grandeur : la durée de l'étape `Run e2e shard` (`E2E_TEST_STEP`), pas la durée du seul rapport Playwright.
 * Ce module ne dépend de rien (ni de `ci:health`, ni de la porte), donc les deux le lisent sans cycle. Le
 * garde-fou de 30 min est croisé avec `ci.yml` par `src/config/ciHealth.test.ts`.
 */

/** Le `timeout-minutes` de l'étape des tests du job `e2e-full`. */
export const E2E_ENVELOPE_MINUTES = 30;

/**
 * Part de l'enveloppe au-delà de laquelle un shard est SIGNALÉ, même vert (24 min sur 30). Raison mesurée :
 * commentaire de `check-ci-health.mjs`.
 */
export const E2E_WARN_FRACTION = 0.8;

/** Le NOM de l'étape mesurée, lu par `ci:health` et par la porte, écrit dans `ci.yml`. */
export const E2E_TEST_STEP = 'Run e2e shard';

/** Minutes avec une décimale, comme l'affiche `ci:health`. */
export function roundMinutes(minutes) {
  return Math.round(minutes * 10) / 10;
}
