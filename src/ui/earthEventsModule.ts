/**
 * Événements terrestres : MODULE DIFFÉRÉ (GAL-PERF-001B-02), importé par `ui/earthEventsLauncher`
 * au premier survol, focus ou clic sur `#earth-events-trigger`. Il regroupe tout ce qui n'a de sens
 * que pour ces couches : les six sources (`core/earthEventLayers` : USGS, NASA EONET, et les relevés livrés des cyclones, des boules de feu, des météorites et des cratères), le canvas
 * d'instrument, le panneau et le réglage des étiquettes. Rien de tout cela n'est dans le démarrage.
 *
 * `mountEarthEvents` est ATOMIQUE : tout ce qu'il pose (canvas, écouteurs, abonnements, rangée du
 * réglage) est défait si une étape lève, de sorte qu'un nouvel essai part d'un état vierge au lieu
 * d'empiler un canvas, des écouteurs et des callbacks de rendu résiduels. Aucune couche n'est
 * allumée au montage : le socle daté (donc la première requête USGS/EONET) naît de la case cochée.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import {
  craterLayer,
  cycloneLayer,
  earthquakeLayer,
  fireballLayer,
  meteoriteLayer,
  naturalEventLayer,
} from '@/core/earthEventLayers';
import {
  createEarthEventVisit,
  eventPlace,
  type EarthEventActions,
} from './earthEventVisit';
import { setupEarthEvents, type EarthEventsPanel } from './earthEvents';
import { EarthEventsOverlay } from './earthEventsOverlay';
import { setupEventLabelsToggle } from './eventLabelsToggle';
import type { EarthEvent, EarthEventLayerId } from '@/core/earthEvents';
import type { DivePlace } from './placeDive';
import type { OverlayCoordinator } from './overlayCoordinator';

export interface MountedEarthEvents extends EarthEventsPanel {
  /** Le canvas d'instrument, mis à jour à chaque image par le lanceur. */
  readonly overlay: EarthEventsOverlay;
  /** La météorite ou le cratère de ce nom, ou l'événement de la couche le plus proche de cette date, comme un lieu où plonger ; `null` si aucun n'est connu. */
  placeIn(
    layer: EarthEventLayerId,
    date: Date,
    name?: string
  ): Promise<DivePlace | null>;
}

export function mountEarthEvents(
  api: PublicAPI,
  coordinator?: OverlayCoordinator,
  actions?: EarthEventActions
): MountedEarthEvents {
  const undo: Array<() => void> = [];
  const rollBack = (): void => {
    for (const step of undo.splice(0).reverse()) {
      try {
        step();
      } catch {
        // Un défaire qui échoue ne doit pas masquer l'erreur d'origine.
      }
    }
  };
  try {
    const layers = [
      earthquakeLayer(),
      naturalEventLayer(),
      cycloneLayer(),
      fireballLayer(),
      meteoriteLayer(),
      craterLayer(),
    ];
    const overlay = new EarthEventsOverlay(layers);
    undo.push(() => overlay.dispose());
    overlay.mount();
    undo.push(setupEventLabelsToggle(overlay));
    const panel = setupEarthEvents(
      api,
      layers,
      overlay,
      coordinator,
      actions && createEarthEventVisit(api, actions),
      actions && (() => actions.showStones('all'))
    );
    undo.push(panel.dispose);
    return {
      overlay,
      open: panel.open,
      setLayer: panel.setLayer,
      isOn: panel.isOn,
      async placeIn(id, date, name) {
        const layer = layers.find((l) => l.id === id)!;
        const { events } = await layer.fetch(date, new Date());
        const gap = (event: EarthEvent): number =>
          Math.abs(event.product.validTime.from - date.getTime());
        const nearest = name
          ? events.find((event) => event.label === name)
          : [...events].sort((a, b) => gap(a) - gap(b))[0];
        return nearest ? eventPlace(nearest, date.getTime()) : null;
      },
      dispose: rollBack,
    };
  } catch (error) {
    rollBack();
    throw error;
  }
}
