/**
 * LA PREUVE D'UNE RÉPÉTITION (2026-12-29). Pur : des runs lus par l'appelant, une décision.
 *
 * Publier rejouait les 17 lots de navigateur sur un code IDENTIQUE à celui de la répétition jouée juste avant : 25 min, pour le même
 * résultat. La fusion change le numéro du commit, pas son ARBRE git : deux commits du même arbre ont les mêmes fichiers, à l'octet
 * près. Une répétition de cet arbre-là, entièrement verte à la première tentative et récente, vaut donc les lots de la publication.
 *
 * TOUT DOUTE REJOUE. Aucune réponse, arbre différent, répétition relancée, trop vieille, ou résumés que la porte refuserait
 * (`release-gate.mjs`, un test vert au réessai compris) : les lots tournent comme avant. Le build, lui, est toujours refait.
 */

/** Au-delà, les résumés de la répétition sont effacés de toute façon (`retention-days: 1` dans `ci.yml`). */
export const PROOF_MAX_HOURS = 24;
export const WORKFLOW_PATH = '.github/workflows/ci.yml';

/** Pourquoi ce run n'est pas une preuve pour cet arbre (liste vide : il en est une, sous réserve de ses résumés). */
export function rehearsalDefects(run, { tree, repository, now }) {
  const defects = [];
  const need = (ok, text) => {
    if (!ok) defects.push(text);
  };
  need(
    /^[0-9a-f]{40}$/.test(String(tree)) && run.head_commit?.tree_id === tree,
    'arbre différent'
  );
  need(run.event === 'workflow_dispatch', `déclenché par « ${run.event} »`);
  need(run.path === WORKFLOW_PATH, `autre workflow (${run.path})`);
  need(
    run.repository?.full_name === repository &&
      run.head_repository?.full_name === repository,
    'autre dépôt'
  );
  need(
    run.status === 'completed' && run.conclusion === 'success',
    `conclusion « ${run.conclusion ?? run.status} »`
  );
  need(run.run_attempt === 1, `tentative ${run.run_attempt}`);
  const hours = (now - Date.parse(run.run_started_at)) / 3_600_000;
  need(
    hours >= 0 && hours <= PROOF_MAX_HOURS,
    `commencée il y a ${Number.isFinite(hours) ? hours.toFixed(1) : '?'} h (${PROOF_MAX_HOURS} h au plus)`
  );
  return defects;
}

/** La répétition la plus récente qui vaut preuve, et pourquoi les autres répétitions du même arbre n'en sont pas. */
export function chooseRehearsal(runs, context) {
  const refused = [];
  let proof = null;
  for (const run of runs) {
    const defects = rehearsalDefects(run, context);
    if (defects.length === 0) {
      if (
        !proof ||
        Date.parse(run.run_started_at) > Date.parse(proof.run_started_at)
      )
        proof = run;
    } else if (run.head_commit?.tree_id === context.tree)
      refused.push(`run ${run.id} : ${defects.join(', ')}`);
  }
  return { proof, refused };
}
