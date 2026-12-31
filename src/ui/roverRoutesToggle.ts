/**
 * La case « Routes des rovers sur Mars » (lot 41). Contenu de la scène : ÉTEINTE par défaut, jamais mémorisée ; `roverRoutesLayer` et son
 * fichier ne sont chargés qu'à la première demande (la case, la fiche d'un site d'atterrissage, une visite).
 */
import type { RoverName } from '@/core/roverRoutes';
import type { DivePlace } from './placeDive';
import type {
  RouteSummary,
  RoverRoutesEnvironment,
  RoverRoutesLayer,
} from './roverRoutesLayer';
import { mount } from './skyLayerToggles';

export interface RoverRoutesToggle {
  /** À appeler chaque image, avant les noms de la surface : la route garde la priorité du sien. */
  update: RoverRoutesLayer['update'];
  /** La fiche demande une route : elle reste allumée. Rend ce qu'on en sait à la date ; `undefined` si le fichier n'est pas venu. */
  open(name: RoverName): Promise<RouteSummary | null | undefined>;
  /** Une visite montre une route : `again` cadre de nouveau sans la redessiner. Faux si rien n'a bougé. */
  show(
    name: RoverName,
    again: boolean,
    dive: (place: DivePlace) => boolean
  ): Promise<boolean>;
  /** La visite est finie : la couche s'éteint si c'est elle qui l'avait allumée. */
  endTour(): void;
}

export function setupRoverRoutesToggle(
  env: RoverRoutesEnvironment
): RoverRoutesToggle {
  const id = 'rover-routes-toggle';
  let layer: RoverRoutesLayer | null = null;
  let loading: Promise<RoverRoutesLayer> | null = null;
  let wanted = false;
  let borrowed = false;
  const set = async (on: boolean): Promise<void> => {
    wanted = on;
    try {
      layer = await (loading ??= import('./roverRoutesLayer').then((m) =>
        m.setupRoverRoutesLayer(env)
      ));
    } catch {
      loading = null;
      wanted = false;
    }
    (document.getElementById(id) as HTMLInputElement).checked = wanted;
    layer?.setActive(wanted);
  };
  mount({
    id,
    labelKey: 'settings.roverRoutes',
    ready: () => true,
    set: (on) => void set(on),
  });
  return {
    update: (space) => layer?.update(space),
    async open(name) {
      await set(true);
      if (!layer) return undefined;
      layer.show(name, true);
      return layer.summary(name);
    },
    async show(name, again, dive) {
      borrowed ||= !wanted;
      await set(true);
      return layer?.show(name, !again, dive) ?? false;
    },
    endTour() {
      if (borrowed) void set(false);
      borrowed = false;
    },
  };
}
