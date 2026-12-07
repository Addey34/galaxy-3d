/**
 * LIRE UN FICHIER À UN COMMIT DE SAUVEGARDE, MÊME DANS UNE COPIE SUPERFICIELLE (GAL-SURFACE-DEPTH-001).
 *
 * Cause du défaut vu sur la campagne 47709412456 : le job `Verify and build` extrait le dépôt à une profondeur de 1
 * (défaut de `actions/checkout`), donc l'arbre du commit de sauvegarde n'y est pas et `git show <commit>:<chemin>`
 * répond « exists on disk, but not in <commit> ». Le contrat de retour arrière est « l'ancienne version se relit à ce
 * commit, octet pour octet » : il ne doit ni disparaître en CI ni être neutralisé. Ici : lecture directe d'abord ; à
 * défaut, UNE récupération ciblée de ce seul commit (`git fetch --depth=1 origin <commit>`, permise par GitHub pour un
 * SHA complet), puis nouvelle lecture ; si elle échoue encore, l'erreur est rendue, jamais avalée.
 */
import { spawnSync } from 'node:child_process';

const MAX = 64 * 1024 * 1024;

/** @returns {Buffer} les octets de `path` au `commit` ; lève si introuvables. */
export function readAtCommit(cwd, commit, path) {
  if (!/^[0-9a-f]{40}$/.test(commit))
    throw new Error(`commit invalide : ${commit}`);
  const show = () =>
    spawnSync('git', ['show', `${commit}:${path}`], { cwd, maxBuffer: MAX });
  let out = show();
  if (out.status === 0) return out.stdout;
  const fetched = spawnSync(
    'git',
    ['fetch', '--no-tags', '--depth=1', 'origin', commit],
    { cwd, encoding: 'utf8' }
  );
  if (fetched.status !== 0)
    throw new Error(
      `${path} : illisible au commit ${commit} et sa récupération a échoué : ${(fetched.stderr ?? '').trim()}`
    );
  out = show();
  if (out.status !== 0)
    throw new Error(
      `${path} : illisible au commit ${commit} même après récupération : ${String(out.stderr).trim()}`
    );
  return out.stdout;
}
