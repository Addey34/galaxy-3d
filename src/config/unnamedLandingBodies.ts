/**
 * Les mondes où un engin s'est posé et dont l'UAI n'a nommé aucun lieu : pas de fichier de gazetteer à demander, leurs seuls lieux sont
 * ceux de `config/landingSites.json`. Écrit ici, et non déduit, pour que le démarrage n'emporte pas la liste des sites
 * (`landingSites.test.ts` la confronte aux deux).
 */
export const UNNAMED_LANDING_BODIES: ReadonlySet<string> = new Set([
  'churyumov-gerasimenko',
]);
