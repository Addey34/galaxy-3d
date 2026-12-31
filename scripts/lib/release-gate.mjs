/**
 * LA DÉCISION DE PUBLICATION (GAL-RELEASE-RELIABILITY-001, axe D, corrigée après la revue CTO du 2026-12-08).
 *
 * Avant ce lot le déploiement Cloudflare partait du job `verify` dès que `pnpm verify` et le build étaient verts,
 * sans attendre le job `e2e-full`. La décision est maintenant un job à part (`release-gate`), qui lit le RÉSUMÉ que
 * chaque shard e2e dépose lui-même (`shard-summary.json`, écrit par `scripts/summarize-e2e-shard.mjs` depuis le
 * rapport JSON de Playwright). Elle ne lit PAS `ci:health` ni « Main CI Watch » : ceux-là observent un run une fois
 * fini, donc dépendre d'eux ferait attendre la décision la fin d'un run qui attend la décision (cycle). Les deux
 * lisent la même enveloppe (`scripts/lib/envelope.mjs`), sans se lire l'un l'autre.
 *
 * Pur et sans réseau, donc testé sur les chemins de succès ET d'échec (`src/config/releaseGate.test.ts`).
 *
 * LA COUVERTURE EST CELLE DU RAPPORT, PAS CELLE DU PLAN. Un résumé ne recopie plus la liste nominale des fichiers
 * comme s'ils avaient tourné : `covered` est dérivé des TESTS que Playwright a joués (au moins un test exécuté dans
 * le fichier), `skippedOnly` des fichiers dont tous les tests ont été ignorés. Un fichier du plan absent de
 * `covered` bloque, sauf s'il est un ignoré VOLONTAIRE déclaré (`INTENTIONAL_SKIP_FILES`, avec sa raison).
 *
 * Ce qui BLOQUE : un résumé manquant, illisible, invalide (structure, compteurs, durées), en double ou d'un autre
 * commit ; un fichier du plan non joué, ou un fichier joué hors plan ; un test rouge, non joué ou vert seulement au
 * réessai ; un job obligatoire (`verify`, `secret-scan`, `e2e-full`) qui n'est pas `success` (échec, annulation,
 * ignoré, absent) ; un shard au-delà du garde-fou de 30 min ; et, par la politique APPROUVÉE de
 * `scripts/lib/release-policy.mjs`, un shard au-delà de 27 min. Ce qui AVERTIT : un shard au-delà
 * du seuil d'alerte de 24 min.
 */
import {
  E2E_ENVELOPE_MINUTES,
  E2E_WARN_FRACTION,
  roundMinutes,
} from './envelope.mjs';
import {
  INTENTIONAL_SKIP_FILES,
  ENVELOPE_BLOCK_ENABLED,
  ENVELOPE_BLOCK_MINUTES,
  ENVELOPE_BLOCK_STATUS,
} from './release-policy.mjs';

export const ENVELOPE_MINUTES = E2E_ENVELOPE_MINUTES;
export const WARN_FRACTION = E2E_WARN_FRACTION;
export const SUMMARY_SCHEMA = 2;
/** Au-delà, une durée n'est pas une mesure (6 h) : refus de la lire. */
const MAX_PLAUSIBLE_SECONDS = 6 * 3600;

/** `chemin/relatif.spec.ts` comparable au plan (`e2e/…`), quelle que soit la forme que Playwright rend. */
export function normalizeSpecPath(file) {
  let f = String(file).replaceAll('\\', '/').replace(/^\.\//, '');
  if (!f.startsWith('e2e/')) f = `e2e/${f}`;
  return f;
}

/**
 * Un test est attribué au FICHIER DE TÊTE de sa suite (le fichier que Playwright a chargé), jamais à `spec.file` :
 * des tests déclarés par une fonction d'aide partagée (`tourPlayerSupport.ts` pour `tourRegistryEven/Odd`) portent le
 * fichier de l'aide, et la campagne 47979854561 a montré qu'on prenait alors la couverture d'un fichier du plan pour
 * absente.
 */
function walkSpecs(suites, visit) {
  const inside = (suite, top) => {
    for (const spec of suite.specs ?? []) visit(spec, top);
    for (const child of suite.suites ?? []) inside(child, top);
  };
  for (const suite of suites ?? []) inside(suite, suite.file);
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

/**
 * Le résumé d'un shard depuis le rapport JSON de Playwright. Tout est DÉRIVÉ des tests du rapport ; les compteurs
 * `stats` ne servent qu'à vérifier que le rapport est cohérent avec lui-même. `stepSeconds` est la durée de l'étape
 * `Run e2e shard` (la grandeur de `ci:health`), mesurée par le workflow ; `plan` ne sert qu'à l'affichage.
 */
export function summarizeShard(
  report,
  { shard, total, sha, cpu, stepSeconds }
) {
  const stats = report?.stats;
  if (!stats || typeof stats.duration !== 'number')
    throw new Error('rapport Playwright illisible : pas de `stats.duration`');
  if (!Array.isArray(report.suites))
    throw new Error('rapport Playwright illisible : pas de `suites`');
  const perFile = {};
  const totals = { expected: 0, unexpected: 0, flaky: 0, skipped: 0, unrun: 0 };
  walkSpecs(report.suites, (spec, file) => {
    if (!file) throw new Error(`test sans fichier : « ${spec.title} »`);
    const key = normalizeSpecPath(file);
    const row = (perFile[key] ??= {
      expected: 0,
      unexpected: 0,
      flaky: 0,
      skipped: 0,
      unrun: 0,
    });
    for (const test of spec.tests ?? []) {
      const status = test.status;
      if (!['expected', 'unexpected', 'flaky', 'skipped'].includes(status))
        throw new Error(`statut de test inconnu : ${String(status)}`);
      // Un test qui n'est pas déclaré ignoré (`expectedStatus` autre que `skipped`) mais n'a aucun résultat n'a pas
      // tourné (run interrompu) : Playwright le compte parmi les ignorés, il n'en est pas un.
      const unrun =
        (test.results ?? []).length === 0 && test.expectedStatus !== 'skipped';
      const bucket = unrun ? 'unrun' : status;
      row[bucket] += 1;
      totals[bucket] += 1;
    }
  });
  const reported = {
    expected: totals.expected,
    unexpected: totals.unexpected,
    flaky: totals.flaky,
    skipped: totals.skipped + totals.unrun,
  };
  for (const key of Object.keys(reported))
    if ((stats[key] ?? 0) !== reported[key])
      throw new Error(
        `rapport incohérent : stats.${key} = ${stats[key]}, tests comptés ${reported[key]}`
      );
  const ran = (r) => r.expected + r.unexpected + r.flaky > 0;
  const covered = Object.keys(perFile)
    .filter((f) => ran(perFile[f]))
    .sort();
  const skippedOnly = Object.keys(perFile)
    .filter((f) => !ran(perFile[f]) && perFile[f].skipped > 0)
    .sort();
  return {
    schema: SUMMARY_SCHEMA,
    shard,
    total,
    sha,
    cpu: cpu ?? '',
    covered,
    skippedOnly,
    perFile,
    expected: totals.expected,
    unexpected: totals.unexpected,
    flaky: totals.flaky,
    skipped: totals.skipped,
    unrun: totals.unrun,
    errors: Array.isArray(report.errors) ? report.errors.length : 0,
    testSeconds: Math.round(stats.duration / 100) / 10,
    stepSeconds:
      stepSeconds === undefined || stepSeconds === null
        ? null
        : Number(stepSeconds),
  };
}

/** Les défauts de structure d'un résumé (liste vide : lisible et cohérent). */
export function validateSummary(s) {
  const bad = [];
  if (!s || typeof s !== 'object') return ['résumé illisible'];
  if (s.schema !== SUMMARY_SCHEMA) bad.push(`schéma ${String(s.schema)}`);
  if (!Number.isInteger(s.shard) || s.shard < 1) bad.push('numéro de shard');
  if (!Number.isInteger(s.total) || s.total < 1) bad.push('taille de matrice');
  if (!/^[0-9a-f]{40}$/.test(String(s.sha))) bad.push('empreinte de commit');
  for (const key of ['covered', 'skippedOnly'])
    if (
      !Array.isArray(s[key]) ||
      !s[key].every((f) => typeof f === 'string') ||
      new Set(s[key]).size !== s[key].length
    )
      bad.push(`liste « ${key} »`);
  for (const key of [
    'expected',
    'unexpected',
    'flaky',
    'skipped',
    'unrun',
    'errors',
  ])
    if (!isCount(s[key])) bad.push(`compteur « ${key} »`);
  if (!s.perFile || typeof s.perFile !== 'object')
    bad.push('détail par fichier');
  else {
    const sums = { expected: 0, unexpected: 0, flaky: 0, skipped: 0, unrun: 0 };
    for (const row of Object.values(s.perFile))
      for (const key of Object.keys(sums)) {
        if (!isCount(row?.[key])) bad.push(`compteur de fichier « ${key} »`);
        else sums[key] += row[key];
      }
    for (const key of Object.keys(sums))
      if (isCount(s[key]) && sums[key] !== s[key])
        bad.push(
          `« ${key} » : total ${s[key]}, somme des fichiers ${sums[key]}`
        );
  }
  if (
    typeof s.stepSeconds !== 'number' ||
    !Number.isFinite(s.stepSeconds) ||
    s.stepSeconds <= 0 ||
    s.stepSeconds > MAX_PLAUSIBLE_SECONDS
  )
    bad.push("durée de l'étape absente ou invalide");
  if (
    typeof s.testSeconds !== 'number' ||
    !Number.isFinite(s.testSeconds) ||
    s.testSeconds < 0 ||
    s.testSeconds > MAX_PLAUSIBLE_SECONDS
  )
    bad.push('durée des tests invalide');
  return bad;
}

/**
 * @param summaries les résumés lus (peut en manquer ; une entrée `{ invalid }` est un fichier illisible)
 * @param context   { sha, total, plan } : le commit attendu, le nombre de shards, et le plan nominal
 *                  (tableau de listes de fichiers, de `assignShards`), à comparer à la couverture RÉELLE.
 */
export function decide(summaries, { sha, total, plan }) {
  const blockers = [];
  const warnings = [];
  const seen = new Map();
  if (!Array.isArray(plan) || plan.length !== total)
    blockers.push('plan nominal absent ou de taille différente de la matrice');
  for (const s of summaries) {
    if (s?.invalid) {
      blockers.push(`résumé illisible : ${s.invalid}`);
      continue;
    }
    const problems = validateSummary(s);
    if (problems.length) {
      blockers.push(
        `résumé invalide (shard ${String(s?.shard)}) : ${problems.join(', ')}`
      );
      continue;
    }
    if (seen.has(s.shard))
      blockers.push(`résumé en double pour le shard ${s.shard}`);
    seen.set(s.shard, s);
  }
  for (let i = 1; i <= total; i += 1)
    if (!seen.has(i))
      blockers.push(
        `shard ${i}/${total} : résumé absent ou invalide (mesure manquante)`
      );
  for (const s of seen.values()) {
    const at = `shard ${s.shard}/${total}`;
    if (s.shard > total) {
      blockers.push(`${at} : numéro hors matrice`);
      continue;
    }
    if (s.sha !== sha)
      blockers.push(
        `${at} : résumé d'un autre commit (${String(s.sha).slice(0, 8)})`
      );
    if (s.total !== total)
      blockers.push(
        `${at} : matrice de ${s.total} machines, ${total} attendues`
      );
    if (!(s.expected > 0)) blockers.push(`${at} : aucun test réussi`);
    if (s.unexpected > 0)
      blockers.push(`${at} : ${s.unexpected} test(s) rouge(s)`);
    if (s.unrun > 0) blockers.push(`${at} : ${s.unrun} test(s) non joué(s)`);
    if (s.flaky > 0)
      blockers.push(`${at} : ${s.flaky} test(s) vert(s) seulement au réessai`);
    if (s.errors > 0)
      blockers.push(`${at} : ${s.errors} erreur(s) globale(s) du rapport`);
    const planned = plan?.[s.shard - 1];
    if (planned) {
      const covered = new Set(s.covered);
      const skipped = new Set(s.skippedOnly);
      const want = new Set(planned);
      for (const f of planned) {
        if (covered.has(f)) continue;
        if (skipped.has(f) && f in INTENTIONAL_SKIP_FILES) continue;
        blockers.push(
          skipped.has(f)
            ? `${at} : ${f} entièrement ignoré sans raison déclarée`
            : `${at} : ${f} du plan n'a joué aucun test (couverture)`
        );
      }
      for (const f of s.covered)
        if (!want.has(f))
          blockers.push(`${at} : ${f} joué mais hors du plan nominal`);
    }
    const minutes = roundMinutes(s.stepSeconds / 60);
    if (minutes >= ENVELOPE_MINUTES)
      blockers.push(
        `${at} : ${minutes} min, garde-fou de ${ENVELOPE_MINUTES} min atteint`
      );
    else if (ENVELOPE_BLOCK_ENABLED && minutes >= ENVELOPE_BLOCK_MINUTES)
      blockers.push(
        `${at} : ${minutes} min au-delà de ${ENVELOPE_BLOCK_MINUTES} min (${ENVELOPE_BLOCK_STATUS})`
      );
    else if (minutes >= ENVELOPE_MINUTES * WARN_FRACTION)
      warnings.push(
        `${at} : ${minutes} min au-delà du seuil d'alerte de ${ENVELOPE_MINUTES * WARN_FRACTION} min${s.cpu ? ` (${s.cpu})` : ''} ; ce n'est pas une autorisation permanente`
      );
  }
  return { publish: blockers.length === 0, blockers, warnings };
}

/**
 * Les résultats de jobs que le workflow passe au script (`needs.<job>.result`) : seul `success` passe. Avec la preuve d'une répétition
 * du même arbre (`rehearsal-proof.mjs`), les lots de navigateur sont `skipped`, et rien d'autre : la porte lit alors SES résumés.
 *
 * `tree` et `pagesTree` : l'empreinte du dossier que `verify` dépose et de celui que `pages` a testé. Différentes, ou absentes, ce
 * qui a été testé n'est pas prouvé être ce qui serait publié.
 */
export function requiredJobs({
  verify,
  pages,
  e2e,
  secrets,
  tree,
  pagesTree,
  proven = false,
}) {
  const blockers = [];
  const need = (label, result, expected = 'success') => {
    if (result !== expected)
      blockers.push(`job « ${label} » : ${result || 'absent'}`);
  };
  need('Verify and build', verify);
  need('Generated pages', pages);
  need('Secret scan', secrets);
  need(
    'Browser tests (un seul shard non vert suffit)',
    e2e,
    proven ? 'skipped' : 'success'
  );
  if (!tree || tree !== pagesTree)
    blockers.push(
      `le dossier testé (${pagesTree || 'sans empreinte'}) n'est pas celui à publier (${tree || 'sans empreinte'})`
    );
  return blockers;
}
