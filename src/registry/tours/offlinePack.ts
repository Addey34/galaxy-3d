/**
 * LA VISITE PRISE DANS LA RÉUNION DE SON GROUPE (lot 43), quand sa fiche n'arrive pas : hors ligne, ou sur une ancienne page après une
 * publication. Un morceau à part, demandé par `lazy.ts` au premier échec : le lecteur de visites ne le paie jamais d'avance.
 */
import { PACKS } from 'virtual:tour-packs';
import type { TourRecord } from '../schema/tour';

/** Rejette si le groupe manque aussi. */
export async function recordFromPack(
  id: string,
  packs: typeof PACKS = PACKS
): Promise<TourRecord> {
  const load = packs.find(([ids]) => ids.includes(id))?.[1];
  const record = (await load?.())?.default.find((r) => r.id === id);
  if (!record) throw new Error(`visite ${id} : absente de son groupe`);
  return record;
}
