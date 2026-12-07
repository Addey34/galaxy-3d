/**
 * LA DÉCISION DE PUBLICATION (GAL-RELEASE-RELIABILITY-001, axe D).
 *
 * Avant ce lot le déploiement Cloudflare partait du job `verify` dès que `pnpm verify` et le build étaient verts,
 * sans attendre le job `e2e-full` : une version dont un shard était rouge ou n'avait pas tourné était déjà en
 * ligne. La décision est maintenant un job à part (`release-gate`), qui lit le RÉSUMÉ que chaque shard e2e
 * dépose lui-même (`shard-summary.json`, écrit par `scripts/summarize-e2e-shard.mjs` depuis le rapport JSON de
 * Playwright). Elle ne lit PAS `ci:health` ni le workflow « Main CI Watch » : ceux-là observent un run une fois
 * fini, donc dépendre d'eux ferait attendre la décision la fin d'un run qui attend la décision (cycle).
 *
 * Pur et sans réseau, donc testé sur les chemins de succès ET d'échec (`src/config/releaseGate.test.ts`).
 *
 * Ce qui BLOQUE la publication : un résumé manquant (mesure absente : « je n'ai pas pu lire » n'est pas « tout va
 * bien »), en double ou d'un autre commit ; un shard sans test ou qui n'a pas joué ses fichiers (couverture) ;
 * un test rouge ; un test vert seulement au réessai ; un shard plus près du garde-fou que `BLOCK_FRACTION`.
 * Ce qui AVERTIT sans bloquer : un shard au-delà du seuil d'alerte de `ci:health` (`WARN_FRACTION`, 24 min sur 30),
 * réserve que le CTO a déjà acceptée par décision écrite à chaque fois. Les deux fractions sont ici, en un seul
 * endroit, et croisées avec `check-ci-health.mjs` par un test.
 */
export const ENVELOPE_MINUTES = 30;
export const WARN_FRACTION = 0.8;
export const BLOCK_FRACTION = 0.9;

/**
 * Le résumé d'un shard depuis le rapport JSON de Playwright (`stats` : expected, unexpected, flaky, skipped,
 * duration en ms). `files` est la liste de fichiers que CE shard a reçue ; `cpu` sert à lire la durée.
 */
export function summarizeShard(report, { shard, total, sha, files, cpu }) {
  const stats = report?.stats;
  if (!stats || typeof stats.duration !== 'number')
    throw new Error('rapport Playwright illisible : pas de `stats.duration`');
  return {
    shard,
    total,
    sha,
    files,
    cpu: cpu ?? '',
    expected: stats.expected ?? 0,
    unexpected: stats.unexpected ?? 0,
    flaky: stats.flaky ?? 0,
    skipped: stats.skipped ?? 0,
    minutes: Math.round((stats.duration / 60_000) * 10) / 10,
  };
}

/**
 * @param summaries les résumés lus (peut en manquer)
 * @param context   { sha, total, plan } : le commit attendu, le nombre de shards, et le plan nominal
 *                  (tableau de listes de fichiers, de `assignShards`), pour vérifier la couverture.
 */
export function decide(summaries, { sha, total, plan }) {
  const blockers = [];
  const warnings = [];
  const seen = new Map();
  for (const s of summaries) {
    if (seen.has(s.shard))
      blockers.push(`résumé en double pour le shard ${s.shard}`);
    seen.set(s.shard, s);
  }
  for (let i = 1; i <= total; i += 1)
    if (!seen.has(i))
      blockers.push(`shard ${i}/${total} : résumé absent (mesure manquante)`);
  for (const s of seen.values()) {
    const at = `shard ${s.shard}/${total}`;
    if (s.shard < 1 || s.shard > total)
      blockers.push(`${at} : numéro hors matrice`);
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
    if (s.flaky > 0)
      blockers.push(`${at} : ${s.flaky} test(s) vert(s) seulement au réessai`);
    const planned = plan?.[s.shard - 1];
    if (
      planned &&
      JSON.stringify([...s.files].sort()) !==
        JSON.stringify([...planned].sort())
    )
      blockers.push(
        `${at} : fichiers joués différents du plan nominal (couverture)`
      );
    if (s.minutes >= ENVELOPE_MINUTES * BLOCK_FRACTION)
      blockers.push(
        `${at} : ${s.minutes} min, trop près des ${ENVELOPE_MINUTES} min du garde-fou`
      );
    else if (s.minutes >= ENVELOPE_MINUTES * WARN_FRACTION)
      warnings.push(
        `${at} : ${s.minutes} min au-delà du seuil d'alerte de ${ENVELOPE_MINUTES * WARN_FRACTION} min${s.cpu ? ` (${s.cpu})` : ''}`
      );
  }
  return { publish: blockers.length === 0, blockers, warnings };
}

/** Les résultats de jobs que le workflow passe au script (`needs.<job>.result`). */
export function requiredJobs({ verify, e2e }) {
  const blockers = [];
  if (verify !== 'success')
    blockers.push(`job « Verify and build » : ${verify || 'absent'}`);
  if (e2e !== 'success')
    blockers.push(
      `job « Browser tests » : ${e2e || 'absent'} (un seul shard non vert suffit)`
    );
  return blockers;
}
