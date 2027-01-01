/**
 * UNE VISITE À LA DEMANDE (GAL-TOUR-SCALE-001) : le contenu d'exécution d'une fiche (étapes,
 * légendes dans les quatre langues) est un morceau à part par visite, téléchargé à l'ouverture de
 * cette visite et d'aucune autre. `virtual:tour-loaders` (`src/build/tourPacks.ts`) porte un `import()` par fiche, dans l'ordre de
 * `order.json` et sans répéter les noms (un `import.meta.glob` les écrivait trois fois chacun, 5 Ko au démarrage par `?tour=`) ; chaque morceau est
 * nommé `tour-<id>` (`chunkFileNames` de `vite.config.ts`), classé par famille dans
 * `core/startupBudget.ts`.
 *
 * Les quatre langues voyagent DANS la fiche : changer de langue pendant une visite ne télécharge
 * rien et ne peut donc pas rendre un état obsolète après une résolution tardive.
 *
 * Une fiche qui n'arrive pas (hors ligne, ou ancienne page après une publication) est cherchée dans la réunion de son groupe, la seule que
 * la réserve hors ligne garde (`src/build/tourPacks.ts`, lot 43).
 *
 * Un identifiant inconnu rend `null` (le lien `?tour=` d'une visite retirée retombe sur la
 * découverte) ; un échec des DEUX téléchargements REJETTE, et l'appelant décide de le dire et de réessayer.
 */
import LOADERS from 'virtual:tour-loaders';
import type { TourScript } from '@/core/tourEngine';
import type { TourRecord } from '../schema/tour';
import { TOUR_ORDER, toTourScript } from './index';

/** Les identifiants que ce chargeur sait servir : les fiches présentes, dans l'ordre déclaré. */
export const lazyTourIds = (): string[] => TOUR_ORDER.slice(0, LOADERS.length);

export async function loadTourScript(id: string): Promise<TourScript | null> {
  const load = LOADERS[TOUR_ORDER.indexOf(id)];
  if (!load) return null;
  const record = await load().then(
    (m) => m.default,
    (error: unknown) =>
      import('./offlinePack')
        .then((m) => m.recordFromPack(id))
        // L'échec dit est celui de la fiche : c'est elle que le visiteur a demandée.
        .catch(() => Promise.reject(error))
  );
  if (record.id !== id)
    throw new Error(`visite ${id} : la fiche porte l'identifiant ${record.id}`);
  return toTourScript(record);
}
