/**
 * La case « Frontières du Système solaire » (lot 36). Contenu de la scène : ÉTEINTE par défaut, jamais mémorisée, et
 * `frontierLayer` n'est chargé qu'à la première demande (la case, ou une visite).
 */
import type { FrontierView } from '@/core/frontierView';
import type { FrontierLayer, FrontierEnvironment } from './frontierLayer';
import { mount } from './skyLayerToggles';

export interface FrontierToggle {
  /** À appeler chaque image, après les autres couches : elles gardent la priorité des noms. */
  update: FrontierLayer['update'];
  /** Une visite montre cette vue : résout une fois la caméra arrivée. */
  show(view: FrontierView): Promise<void>;
  /** La même vue avec sa carte, demandée par la fiche d'une planète : la couche reste allumée. */
  open(view: FrontierView): Promise<void>;
  /** La visite est finie : la couche s'éteint si c'est elle qui l'avait allumée. */
  endTour(): void;
}

export function setupFrontierToggle(env: FrontierEnvironment): FrontierToggle {
  const id = 'frontiers-toggle';
  let layer: FrontierLayer | null = null;
  let loading: Promise<FrontierLayer> | null = null;
  let wanted = false;
  let borrowed = false;
  const box = (): HTMLInputElement =>
    document.getElementById(id) as HTMLInputElement;
  const set = async (on: boolean, card = on): Promise<void> => {
    wanted = on;
    try {
      layer = await (loading ??= import('./frontierLayer').then((m) =>
        m.setupFrontierLayer(env, () => {
          box().checked = false;
          void set(false);
        })
      ));
    } catch {
      loading = null;
      wanted = false;
    }
    box().checked = wanted;
    layer?.setActive(wanted, card && wanted);
  };
  mount({
    id,
    labelKey: 'settings.frontiers',
    ready: () => true,
    set: (on) => void set(on),
  });
  return {
    update: (...frame) => layer?.update(...frame),
    async show(view) {
      borrowed ||= !wanted;
      await set(true, false);
      await layer?.view(view);
    },
    async open(view) {
      await set(true);
      await layer?.view(view);
    },
    endTour() {
      if (borrowed) void set(false);
      borrowed = false;
    },
  };
}
