/**
 * REMPLACEMENT DÉCLARÉ D'UN FICHIER SUR L'ORIGINE (GAL-SURFACE-DEPTH-001) : décision pure, sans E/S, partagée par le
 * préflight de `static-origin-publish.mjs` et testée dans `src/config/staticOriginReplace.test.ts`.
 *
 * Un remplacement déclare `old` (octets, SHA-256 de ce qui est en ligne) et `new` (ce que l'arbre de travail porte
 * désormais). Trois états, jamais d'autre :
 *   - `pending`   : l'origine sert EXACTEMENT `old`, le surensemble la remplacera ;
 *   - `published` : l'origine sert EXACTEMENT `new` (réexécution après publication) ;
 *   - refus       : tout le reste (absent, autre contenu, taille juste mais empreinte fausse) ; une origine inconnue
 *                   n'est jamais écrasée.
 * Et côté local : l'arbre doit porter `new` à l'octet près, sinon on déploierait autre chose que ce qui est déclaré.
 */

/** @typedef {{bytes: number, sha256: string}} Version */

/** Un remplacement est-il bien formé (deux versions distinctes, empreintes de 64 chiffres hexadécimaux) ? */
export function replaceEntryProblems(entry) {
  const out = [];
  const hex = /^[0-9a-f]{64}$/;
  for (const key of ['old', 'new']) {
    const v = entry?.[key];
    if (
      !v ||
      !Number.isInteger(v.bytes) ||
      v.bytes <= 0 ||
      !hex.test(v.sha256 ?? '')
    )
      out.push(`${entry?.path} : version « ${key} » mal formée`);
  }
  if (entry?.old && entry?.new && entry.old.sha256 === entry.new.sha256)
    out.push(`${entry.path} : ancienne et nouvelle versions identiques`);
  if (
    typeof entry?.path !== 'string' ||
    !entry.path.startsWith('assets/textures/')
  )
    out.push(`${entry?.path} : un remplacement ne vise que assets/textures/`);
  return out;
}

/**
 * @param {{path: string, old: Version, new: Version}} entry
 * @param {Version | null} local  le fichier de l'arbre de travail (null si absent)
 * @param {{status: number, size: number, sha: string} | null} remote  la lecture de l'origine (null si illisible)
 * @returns {{state: 'pending' | 'published' | 'refused', problems: string[]}}
 */
export function classifyReplace(entry, local, remote) {
  const problems = replaceEntryProblems(entry);
  if (!local)
    problems.push(
      `remplacement : fichier absent de l'arbre de travail : ${entry.path}`
    );
  else if (local.bytes !== entry.new.bytes || local.sha256 !== entry.new.sha256)
    problems.push(
      `remplacement : l'arbre ne porte pas la NOUVELLE version déclarée : ${entry.path}`
    );
  if (!remote) {
    problems.push(`remplacement : illisible en ligne : ${entry.path}`);
    return { state: 'refused', problems };
  }
  if (remote.status !== 200) {
    problems.push(
      `remplacement : absent en ligne (HTTP ${remote.status}), ce n'est pas un remplacement : ${entry.path}`
    );
    return { state: 'refused', problems };
  }
  const is = (v) => remote.size === v.bytes && remote.sha === v.sha256;
  if (problems.length) return { state: 'refused', problems };
  if (is(entry.old)) return { state: 'pending', problems };
  if (is(entry.new)) return { state: 'published', problems };
  problems.push(
    `remplacement : contenu en ligne INCONNU (ni l'ancien ni le nouveau, refus de l'écraser) : ${entry.path}`
  );
  return { state: 'refused', problems };
}
