/**
 * REGISTRE DES ENTITÉS : une fiche JSON par corps (`./*.json`), l'ordre de premier niveau dans
 * `order.json`, le chargeur PUR dans `../load.ts`.
 *
 * Le module `virtual:entity-records` lit les fiches (`src/build/worldsPlugin.ts`), `order.json` dit
 * dans quel ordre les poser. L'ordre des satellites, lui, est porté par chaque fiche parente.
 *
 * AU NAVIGATEUR, ces deux listes n'ont que les mondes du DÉMARRAGE : une fiche `"startup": false` arrive avec sa famille
 * (`config/lateWorlds.ts`). Les tests et les pages générées reçoivent tout le catalogue.
 */
import records from 'virtual:entity-records';
import { loadCatalogue, smallBodyElements, type EntityRecord } from '../load';
import orderFile from './order.json';

/** Toutes les fiches, sans `order.json`. */
export const ENTITY_RECORDS: readonly EntityRecord[] = records;

/** Ordre de premier niveau : il pilote la navigation, le sitemap et les pages. */
export const ENTITY_ORDER: readonly string[] = orderFile.order;

/** Le catalogue tel que le produit le registre (textures non encore dérivées). */
export function loadEntityCatalogue() {
  return loadCatalogue(ENTITY_RECORDS, ENTITY_ORDER);
}

/** Les éléments publiés des petits corps, dans l'ordre du catalogue. */
export function loadSmallBodyElements() {
  return smallBodyElements(ENTITY_RECORDS, ENTITY_ORDER);
}
