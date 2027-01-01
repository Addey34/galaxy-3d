/**
 * Événements terrestres : LANCEUR seulement (GAL-PERF-001B-02). Le module (`ui/earthEventsModule` :
 * couches USGS et NASA EONET, canvas d'instrument, panneau, réglage des étiquettes) n'est plus dans
 * le démarrage. Le déclencheur `#earth-events-trigger` est statique dans le HTML ; son premier clic
 * charge le module et ouvre le panneau, SANS second clic. Même famille que
 * `astronomicalEventsLauncher`, avec une différence voulue sur les échecs.
 *
 * Le contrat, un point par risque :
 *   - une seule charge en vol, une seule instance : un clic pendant le chargement ne fait rien ;
 *   - survol et focus PRÉCHARGENT le module (l'import seul) : rien n'est monté, aucun canvas,
 *     aucun écouteur, aucune requête USGS/EONET. Seule la case d'une couche en déclenche une ;
 *   - l'ouverture est une INTENTION qui expire si une autre surface s'ouvre ou si tout se ferme
 *     (coordinateur, y compris le début d'une visite), si Échap est pressé ou si le focus est parti
 *     ailleurs : jamais de focus volé. Le module se monte quand même, le clic suivant ouvre ;
 *   - DEUX échecs distincts, tous deux DITS (`announceLoadFailure`) et tous deux réessayables :
 *     l'import (oublié, il sera redemandé) et le montage (le module le défait lui-même, et le
 *     lanceur garde ses écouteurs). Les écouteurs du lanceur ne sont retirés qu'APRÈS un montage
 *     réussi : la version astronomique les retire avant d'initialiser, donc une exception à ce
 *     moment-là la laisserait sans reprise possible ;
 *   - la boucle de rendu appelle `update` : sans module monté, c'est un retour immédiat, sans
 *     canvas ni calcul ; une fois monté, l'overlay garde son rang et son `labelSpace`.
 */
import type * as THREE from 'three';
import type CelestialObject from '@/components/celestial/CelestialObject';
import type { LabelSpace } from '@/core/labelSpace';
import type { PublicAPI } from '@/SolarSystemApp';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { EarthEventLayerId } from '@/core/earthEvents';
import type { EarthEventActions } from './earthEventVisit';
import type { MountedEarthEvents } from './earthEventsModule';
import { announceLoadFailure } from './loadFailure';
import type { DivePlace } from './placeDive';
import type { OverlayCoordinator } from './overlayCoordinator';

export interface EarthEventsLauncher {
  /** À appeler chaque image, à la place d'`EarthEventsOverlay.update`. */
  update(
    camera: THREE.PerspectiveCamera,
    earth: CelestialObject | null,
    space?: LabelSpace | null
  ): void;
  /**
   * Une visite montre une couche : le module se monte s'il ne l'est pas, sans ouvrir le panneau. `dive` : plonger sur l'événement de ce
   * `name`, ou sur celui dont l'instant est le plus proche de la scène. Vrai si une plongée est partie.
   */
  showEvents(
    layer: EarthEventLayerId,
    dive?: (place: DivePlace) => boolean,
    name?: string
  ): Promise<boolean>;
  /** La visite est finie : les couches qu'elle avait allumées s'éteignent. */
  endTour(): void;
}

type EarthEventsModule = typeof import('./earthEventsModule');

export function setupEarthEventsOnDemand(
  api: PublicAPI,
  coordinator?: OverlayCoordinator,
  actions?: EarthEventActions
): EarthEventsLauncher {
  let mounted: MountedEarthEvents | null = null;
  const borrowed = new Set<EarthEventLayerId>();
  let restoreClouds: (() => void) | undefined;
  const launcher: EarthEventsLauncher = {
    update(camera, earth, space = null) {
      mounted?.overlay.update(
        camera,
        earth,
        space,
        api.orbitalMechanics.simulationDate.getTime()
      );
    },
    async showEvents(layer, dive, name) {
      try {
        const module = await fetchModule();
        if (!mounted) mount(module);
      } catch {
        return false;
      }
      if (!mounted) return false;
      if (layer === 'cyclones') restoreClouds ??= actions?.showClouds();
      if (!mounted.isOn(layer)) {
        borrowed.add(layer);
        mounted.setLayer(layer, true);
      }
      const place =
        dive &&
        (await mounted.placeIn(
          layer,
          api.orbitalMechanics.simulationDate,
          name
        ));
      return place ? dive(place) : false;
    },
    endTour() {
      for (const layer of borrowed) mounted?.setLayer(layer, false);
      borrowed.clear();
      restoreClouds?.();
      restoreClouds = undefined;
    },
  };
  const trigger = document.getElementById('earth-events-trigger');
  let loading = false;
  let imported: Promise<EarthEventsModule> | null = null;
  // Ses phrases sur les boules de feu et les météorites arrivent avec lui (`i18n/deferredMessages`).
  const fetchModule = (): Promise<EarthEventsModule> =>
    (imported ??= Promise.all([
      import('./earthEventsModule'),
      loadDeferredMessages(),
    ])
      .then(([module]) => module)
      .catch((error: unknown) => {
        imported = null;
        throw error;
      }));
  const mount = (module: EarthEventsModule): void => {
    mounted = module.mountEarthEvents(api, coordinator, actions);
    trigger?.removeEventListener('click', onClick);
    trigger?.removeEventListener('pointerenter', warm);
    trigger?.removeEventListener('focus', warm);
  };
  const warm = (): void => {
    fetchModule().catch(() => undefined);
  };

  let wanted = false;
  let releaseGuards: (() => void) | null = null;
  const abandon = (): void => {
    wanted = false;
  };

  const watchIntent = (): (() => void) => {
    const unsubscribe = coordinator?.onOpen((id) => {
      if (id !== 'earth-events') abandon();
    });
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') abandon();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      unsubscribe?.();
      document.removeEventListener('keydown', onKey, true);
    };
  };

  /**
   * Le focus a-t-il bougé DEPUIS le clic ? Comparé à celui du clic et non au déclencheur : un clic
   * tactile ou programmatique ne focalise pas le bouton, et le focus peut être dans la surface
   * qu'on remplace (le panneau météo) ; ce n'est pas un visiteur qui est parti ailleurs. « Nulle
   * part » (`body`, ou rien sous Safari après un clic) vaut « nulle part ».
   */
  const nowhere = (element: Element | null): boolean =>
    element === null || element === document.body;
  const focusStayed = (atClick: Element | null): boolean => {
    const active = document.activeElement;
    return active === atClick || (nowhere(active) && nowhere(atClick));
  };

  const release = (): void => {
    releaseGuards?.();
    releaseGuards = null;
  };

  const onClick = (): void => {
    if (loading || mounted) return;
    loading = true;
    wanted = true;
    const focusAtClick = document.activeElement;
    trigger?.setAttribute('aria-busy', 'true');
    releaseGuards = watchIntent();
    void fetchModule()
      .then(
        (module) => {
          // Décidé AVANT de monter : le montage peut déplacer le focus et le coordinateur.
          const open = wanted && focusStayed(focusAtClick);
          release();
          try {
            if (!mounted) mount(module);
          } catch {
            // Le module a défait son montage ; les écouteurs restent, le clic suivant réessaie.
            if (wanted) announceLoadFailure('earthEventsMount');
            return;
          }
          if (open && mounted) {
            try {
              mounted.open();
            } catch {
              // Le montage a réussi et les écouteurs du lanceur sont retirés : la bascule du
              // module prend le relais. `setOpen` a ramené panneau, coordinateur, scrim et ARIA à
              // l'état fermé ; le clic suivant rouvre. Dit, jamais un rejet non géré.
              announceLoadFailure('earthEventsOpen');
            }
          }
        },
        () => {
          release();
          if (wanted) announceLoadFailure('earthEvents');
        }
      )
      .finally(() => {
        loading = false;
        wanted = false;
        trigger?.removeAttribute('aria-busy');
      });
  };
  trigger?.addEventListener('click', onClick);
  trigger?.addEventListener('pointerenter', warm);
  trigger?.addEventListener('focus', warm);
  return launcher;
}
