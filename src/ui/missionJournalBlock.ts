/**
 * LE BOUTON « JOURNAL DE MISSION » DE LA FICHE (GAL-INSTRUMENTAL-EXPLORATION-001), dans le morceau des blocs de
 * fiche. Une sonde a toujours un journal (son lancement au moins) ; un monde n'en a un que si un relevé de
 * mission ou une observation reliée le nomme : les deux index sont lus à la première fiche d'un monde, jamais
 * au démarrage. Le bouton passe par la commande de la racine (`ObservationActions.openJournal`).
 */
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import {
  INSTRUMENT_OBSERVATIONS,
  PROBE_OBSERVATIONS,
} from '@/config/instrumentObservations';
import './missionJournalBlock.css';
import { onLocaleChange, t } from '@/i18n';
import Logger from '@/utils/Logger';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';

const PROBES: ReadonlySet<string> = new Set(
  SPACECRAFT_MISSIONS.map((m) => m.name)
);

let worlds: Promise<ReadonlySet<string>> | null = null;

/** Les mondes qu'un journal concerne, une fois par visite ; un échec se retente à la fiche suivante. */
const journalWorlds = (): Promise<ReadonlySet<string>> =>
  (worlds ??= Promise.all([
    import('virtual:mission-events'),
    import('virtual:observation-records'),
    import('@/core/missionJournal'),
  ])
    .then(
      ([events, records, journal]) =>
        new Set(
          journal.journalBodies({
            events: events.default,
            records: records.default,
            links: INSTRUMENT_OBSERVATIONS,
            probes: PROBE_OBSERVATIONS,
            crafts: [],
          })
        )
    )
    .catch((error: unknown) => {
      worlds = null;
      Logger.warn(`[Journal] relevés indisponibles : ${String(error)}`);
      return new Set<string>();
    }));

export function setupMissionJournalBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  actions: ObservationActions
): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector('.bi-instruments');
  if (!panel || !anchor) return;
  const box = document.createElement('div');
  box.className = 'bi-journal';
  box.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bi-journal-button';
  button.id = 'journal-open';
  box.append(button);
  anchor.before(box);

  let shown: string | null = null;
  const render = (current: string | null): void => {
    shown = current;
    box.hidden = true;
    button.textContent = t('journal.openButton');
    if (!current) return;
    if (PROBES.has(current)) {
      box.hidden = false;
      return;
    }
    void journalWorlds().then((set) => {
      // Une réponse tardive d'un autre corps ne montre pas le bouton sur celui-ci.
      if (shown === current) box.hidden = !set.has(current);
    });
  };
  button.addEventListener('click', () => {
    if (!shown) return;
    actions.openJournal(PROBES.has(shown) ? { craft: shown } : { body: shown });
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (current !== shown) render(current);
  });
  onLocaleChange(() => render(shown));
}
