/**
 * Laboratoire scientifique : LANCEUR seulement (GAL-SCIENCE-LAB-001). `ui/labPanel` (la coque, sa feuille de
 * style, le registre des expériences) et chaque expérience sont des morceaux différés : rien n'est chargé
 * avant le premier clic sur `#lab-trigger` (statique dans le HTML) ou sur le bouton d'une fiche.
 *
 * Le contrat est celui de `ui/astronomicalEventsLauncher`, un point par risque :
 *   - une seule charge en vol, une seule instance du panneau, créée à la fin du premier chargement ;
 *   - les phrases du laboratoire arrivent avec lui (`loadDeferredMessages`) : rendre avant afficherait des
 *     clés brutes ;
 *   - l'ouverture est une INTENTION qui expire si le visiteur fait autre chose avant l'arrivée du module (une
 *     autre surface s'ouvre, tout se ferme, Échap) : le module se charge quand même et le clic suivant ouvre ;
 *   - un échec est DIT (`announceLoadFailure`) et le clic suivant réessaie ; une fois chargé, le panneau
 *     possède lui-même le clic du déclencheur et l'écouteur du lanceur est retiré ;
 *   - le survol ou le focus du déclencheur précharge le module (jamais d'initialisation avant le clic).
 *
 * Le laboratoire ne lit la scène que par `om` (date, positions) et ne la commande que par `showBody`, la
 * sélection partagée : il n'écrit ni l'horloge, ni la caméra.
 */
import { loadCardText } from '@/config/cardText';
import { getLocale } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { LabDeps, LabPanel, LabRequest } from './labPanel';
import { announceLoadFailure } from './loadFailure';

export interface LabLauncher {
  /** Ouvre le laboratoire (le charge d'abord si c'est la première fois). */
  open(request?: LabRequest): void;
}

export function setupLabOnDemand(deps: LabDeps): LabLauncher {
  const trigger = document.getElementById('lab-trigger');
  let panel: LabPanel | null = null;
  let loading = false;
  let imported: Promise<typeof import('./labPanel')> | null = null;
  const fetchModule = (): Promise<typeof import('./labPanel')> =>
    (imported ??= Promise.all([
      import('./labPanel'),
      loadDeferredMessages(),
      // Les faits du catalogue et leurs sources : sans eux, aucun monde n'est « publié » et le laboratoire s'ouvrait vide
      // quand personne n'avait encore ouvert de fiche (défaut en ligne jusqu'au 2026-12-31).
      loadCardText(getLocale()),
    ])
      .then(([module]) => module)
      .catch((error: unknown) => {
        imported = null;
        throw error;
      }));
  const warm = (): void => {
    fetchModule().catch(() => undefined);
  };

  let wanted = false;
  let releaseGuards: (() => void) | null = null;
  const watchIntent = (): (() => void) => {
    const unsubscribe = deps.coordinator.onOpen((id) => {
      if (id !== 'lab') wanted = false;
    });
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') wanted = false;
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      unsubscribe();
      document.removeEventListener('keydown', onKey, true);
    };
  };

  const load = (request?: LabRequest): void => {
    if (panel) {
      panel.open(request);
      return;
    }
    if (loading) return;
    loading = true;
    wanted = true;
    trigger?.setAttribute('aria-busy', 'true');
    releaseGuards = watchIntent();
    void fetchModule()
      .then((module) => {
        trigger?.removeEventListener('click', onClick);
        trigger?.removeEventListener('pointerenter', warm);
        trigger?.removeEventListener('focus', warm);
        const open = wanted;
        releaseGuards?.();
        releaseGuards = null;
        panel = module.setupLab(deps);
        if (open) panel.open(request);
      })
      .catch(() => {
        releaseGuards?.();
        releaseGuards = null;
        if (wanted) announceLoadFailure('lab');
      })
      .finally(() => {
        loading = false;
        wanted = false;
        trigger?.removeAttribute('aria-busy');
      });
  };

  const onClick = (): void => load();
  trigger?.addEventListener('click', onClick);
  trigger?.addEventListener('pointerenter', warm, { once: true });
  trigger?.addEventListener('focus', warm, { once: true });

  return { open: (request) => load(request) };
}
