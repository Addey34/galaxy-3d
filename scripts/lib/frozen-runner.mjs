/**
 * UNE MACHINE DE GITHUB FIGÉE (2026-12-29). Pur : les jobs d'un run en entrée, une décision en sortie.
 *
 * Le 2026-12-29 une machine est restée 50 min « en cours », sans journal : son étape avait un garde-fou, mais c'est la machine qui
 * l'applique, et elle ne répondait plus. L'annulation ordinaire est sans effet ; l'annulation FORCÉE prend en une minute, et relancer
 * les jobs non verts ne rejoue que celui-là. `scripts/watch-ci-run.mjs` fait les deux quand ce module le dit.
 */
import { E2E_ENVELOPE_MINUTES, E2E_TEST_STEP } from './envelope.mjs';

/** Aucune étape hors tests n'a dépassé 11 min (pages générées) ; leur garde-fou le plus long est de 15 min dans `ci.yml`. */
const STEP_LIMIT_MINUTES = 15;
/** Le temps que le garde-fou de l'étape, appliqué par une machine vivante, prenne effet et se voie dans l'API. */
export const GRACE_MINUTES = 3;

const minutesSince = (date, now) => (now - Date.parse(date)) / 60_000;

/** Depuis quand le job n'avance plus, au-delà de ce que son étape permet ; `null` s'il va bien ou n'a pas commencé. */
export function frozenSince(job, now) {
  if (job.status !== 'in_progress') return null;
  const steps = job.steps ?? [];
  const step = steps.find(({ status }) => status === 'in_progress');
  // Entre deux étapes, ou avant la première : on compte depuis la dernière chose vue.
  const last = steps.filter(({ completed_at: at }) => at).at(-1);
  const since = step?.started_at ?? last?.completed_at ?? job.started_at;
  const limit =
    step?.name === E2E_TEST_STEP ? E2E_ENVELOPE_MINUTES : STEP_LIMIT_MINUTES;
  return minutesSince(since, now) > limit + GRACE_MINUTES
    ? { name: job.name, step: step?.name ?? 'entre deux étapes', since }
    : null;
}

/**
 * Que faire de ce run :
 *  - `done` : il est fini ;
 *  - `wait` : il avance, ou une machine est figée mais d'autres travaillent encore (l'annulation les couperait) ;
 *  - `red` : une machine est figée et un job a ÉCHOUÉ. Relancer rejouerait aussi l'échec et le cacherait : on s'arrête là ;
 *  - `unfreeze` : il ne reste que des machines figées, le reste est vert.
 */
export function decideRun(run, jobs, now) {
  if (run.status === 'completed') return { action: 'done', frozen: [] };
  const active = jobs.filter(({ status }) => status === 'in_progress');
  const frozen = active.map((job) => frozenSince(job, now)).filter(Boolean);
  if (frozen.length === 0 || frozen.length < active.length)
    return { action: 'wait', frozen };
  const failed = jobs.some(
    ({ conclusion }) => conclusion === 'failure' || conclusion === 'timed_out'
  );
  return { action: failed ? 'red' : 'unfreeze', frozen };
}
