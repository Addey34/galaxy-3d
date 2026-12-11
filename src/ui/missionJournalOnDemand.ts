/**
 * LE JOURNAL DE MISSION, CHARGÉ AU PREMIER CLIC (GAL-INSTRUMENTAL-EXPLORATION-001, budget du démarrage).
 *
 * `ui/missionJournal` (la surface, sa feuille de style, ses relevés dérivés) n'existe pas avant qu'on le demande :
 * ce lanceur ne retient qu'une fonction. Contrat du lanceur du laboratoire, en plus court : une seule charge en
 * vol, l'ouverture est une INTENTION qui expire si le visiteur ouvre autre chose avant l'arrivée du module, un
 * échec est dit et le clic suivant réessaie.
 */
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { announceLoadFailure } from './loadFailure';
import type {
  MissionJournal,
  MissionJournalDeps,
  MissionJournalRequest,
} from './missionJournal';

export function setupMissionJournalOnDemand(deps: MissionJournalDeps): {
  open(request?: MissionJournalRequest): void;
} {
  let journal: MissionJournal | null = null;
  let loading = false;
  let wanted = false;

  const open = (request?: MissionJournalRequest): void => {
    if (journal) return journal.open(request);
    wanted = true;
    if (loading) return;
    loading = true;
    const stop = deps.coordinator.onOpen((id) => {
      if (id !== 'journal') wanted = false;
    });
    void Promise.all([import('./missionJournal'), loadDeferredMessages()])
      .then(([module]) => {
        journal = module.setupMissionJournal(deps);
        if (wanted) journal.open(request);
      })
      .catch(() => {
        if (wanted) announceLoadFailure('mission-journal');
      })
      .finally(() => {
        stop();
        loading = false;
        wanted = false;
      });
  };
  return { open };
}
