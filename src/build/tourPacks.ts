/**
 * LES VISITES HORS LIGNE, PAR THÈME (lot 43, 2027-01-01).
 *
 * Chaque visite est un morceau à elle (`tour-<id>`), pour n'en télécharger qu'une. Gardées une par une dans la réserve hors ligne, elles en
 * prenaient le tiers, et chaque visite nouvelle y ajoutait une entrée : la réserve touchait sa limite. Ici, les MÊMES fiches réunies par groupe du
 * sélecteur (`sections` de `order.json`), un morceau `tours-<première visite du groupe>` chacune. Seules ces réunions sont dans la réserve ;
 * `registry/tours/lazy` n'en lit une que si la fiche elle-même n'arrive pas.
 *
 * Le contenu est recopié dans le module, jamais importé : Rollup tirerait sinon les fiches comme dépendances, une requête chacune.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPOSITORY_ONLY_FIELDS } from './worldsPlugin';

const INDEX = 'virtual:tour-packs';
const PACK = 'virtual:tour-pack/';
/** Les fiches une par une, chacune son morceau : lu par `registry/tours/lazy`. */
const LOADERS = 'virtual:tour-loaders';

interface OrderFile {
  order: string[];
  sections: { from: string }[];
}

/** Les visites de chaque groupe, sous le nom de la première. */
export function tourPacks({
  order,
  sections,
}: OrderFile): Map<string, string[]> {
  const starts = new Set(sections.map((s) => s.from));
  const packs = new Map<string, string[]>();
  let current: string[] | undefined;
  for (const id of order) {
    if (starts.has(id)) packs.set(id, (current = []));
    if (!current) throw new Error(`visite ${id} : avant le premier groupe`);
    current.push(id);
  }
  return packs;
}

export function tourPacksPlugin(root: string) {
  const read = (name: string): unknown =>
    JSON.parse(
      readFileSync(resolve(root, 'src/registry/tours', `${name}.json`), 'utf-8')
    );
  const packs = (): Map<string, string[]> =>
    tourPacks(read('order') as OrderFile);
  return {
    name: 'tour-packs',
    enforce: 'pre' as const,
    resolveId: (id: string): string | null =>
      id === INDEX || id === LOADERS || id.startsWith(PACK) ? `\0${id}` : null,
    load(id: string): string | null {
      if (id === `\0${INDEX}`) {
        const loaders = [...packs()].map(
          ([from, ids]) =>
            `[${JSON.stringify(ids)}, () => import(${JSON.stringify(PACK + from)})]`
        );
        return `export const PACKS = [${loaders.join(',\n')}];`;
      }
      if (id === `\0${LOADERS}`)
        return `export default [${(read('order') as OrderFile).order
          .map((tour) => `()=>import('/src/registry/tours/${tour}.json')`)
          .join(',\n')}];`;
      if (!id.startsWith(`\0${PACK}`)) return null;
      const ids = packs().get(id.slice(PACK.length + 1));
      if (!ids) throw new Error(`groupe de visites inconnu : ${id.slice(1)}`);
      const records = ids.map((tour) => {
        const record = read(tour) as Record<string, unknown>;
        for (const key of REPOSITORY_ONLY_FIELDS) delete record[key];
        return record;
      });
      return `export default ${JSON.stringify(records)};`;
    },
  };
}
