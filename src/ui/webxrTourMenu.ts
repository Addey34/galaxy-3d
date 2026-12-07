/**
 * Les visites guidées dans le menu du casque (GAL-XR-TOUR-ENTRY-001). Chargé À L'ENTRÉE en session par
 * `ui/webxr` (import dynamique) : il porte le catalogue des visites, ses titres dans les quatre langues et la
 * logique de pages, rien de tout cela n'a sa place dans le démarrage d'un appareil VR.
 *
 * Ce module ne dessine rien : il remplace les lignes du menu des destinations (`DestinationMenu.setEntries`),
 * décide ce que chaque ligne produit, et démarre une visite par le lecteur existant (`startTour`), jamais par un
 * second moteur. La compatibilité d'une visite est lue dans sa fiche (`xrLimits` du catalogue).
 */
import tourCatalogue from 'virtual:tour-catalogue';
import {
  BACK_ROW,
  NEXT_ROW,
  PREV_ROW,
  TOURS_ROW,
  clampPage,
  tourIdOfRow,
  tourMenuRows,
} from '@/core/xrTourMenu';
import { getLocale, t } from '@/i18n';
import Logger from '@/utils/Logger';
import type { DestinationMenu, MenuEntry } from './webxrMenu';
import { xrTourBridge } from './xrTourBridge';

export interface XRTourMenu {
  /** Page affichée : les destinations, ou le numéro d'une page de visites. */
  page(): 'destinations' | number;
  /** Remet les lignes des destinations (à chaque ouverture du menu). */
  showDestinations(): void;
  /** Vrai si la ligne appartenait aux visites (page, retour, démarrage) et a été traitée ; faux : c'est un corps. */
  handle(name: string): boolean;
  /** Fin de session : plus aucun démarrage en attente. */
  dispose(): void;
}

export function createTourMenu(deps: {
  menu: DestinationMenu;
  destinations: readonly MenuEntry[];
  startTour: (id: string) => Promise<boolean>;
  /** Faux quand la session qui a créé ce menu est close : un rappel tardif ne démarre rien. */
  isCurrent: () => boolean;
}): XRTourMenu {
  const { menu, destinations, startTour, isCurrent } = deps;
  let page: 'destinations' | number = 'destinations';
  let cancelPendingStart: (() => void) | null = null;

  const show = (next: 'destinations' | number): void => {
    if (next === 'destinations') {
      page = 'destinations';
      menu.setEntries([
        ...destinations,
        ...(tourCatalogue.length > 0
          ? [{ name: TOURS_ROW, label: t('webxr.menu.tours') }]
          : []),
      ]);
      menu.setTexts(t('webxr.menu.title'), t('webxr.menu.hint'));
      return;
    }
    const sources = tourCatalogue.map((entry) => ({
      id: entry.id,
      title: entry.title[getLocale()] ?? entry.title.en,
      xrLimits: entry.xrLimits,
    }));
    page = clampPage(next, sources.length);
    menu.setEntries(
      tourMenuRows(sources, page, {
        next: t('webxr.menu.next'),
        prev: t('webxr.menu.prev'),
        back: t('webxr.menu.back'),
        partial: t('webxr.menu.partial'),
      })
    );
    menu.setTexts(t('webxr.menu.toursTitle'), t('webxr.menu.toursHint'));
  };

  /**
   * Démarre la visite choisie. Une visite déjà en cours est d'abord refermée (même commande que la prise
   * gauche) et la nouvelle part quand le pont dit qu'elle est close : le lecteur refuse un second départ.
   */
  const launch = (id: string): void => {
    cancelPendingStart?.();
    cancelPendingStart = null;
    const go = (): void => {
      if (!isCurrent()) return;
      void startTour(id).catch((error: unknown) =>
        Logger.warn('[webxr] visite non démarrée', error)
      );
    };
    if (!xrTourBridge.current()) return go();
    let unsub: (() => void) | null = null;
    let done = false;
    const stop = (): void => {
      done = true;
      unsub?.();
    };
    cancelPendingStart = stop;
    unsub = xrTourBridge.subscribe((view) => {
      if (view !== null || done) return;
      stop();
      cancelPendingStart = null;
      go();
    });
    if (!done) xrTourBridge.close();
  };

  return {
    page: () => page,
    showDestinations: () => show('destinations'),
    handle(name) {
      if (name === TOURS_ROW) show(0);
      else if (name === BACK_ROW) show('destinations');
      else if (name === NEXT_ROW && typeof page === 'number') show(page + 1);
      else if (name === PREV_ROW && typeof page === 'number') show(page - 1);
      else {
        const id = tourIdOfRow(name);
        if (!id) return false;
        menu.hide();
        launch(id);
      }
      return true;
    },
    dispose() {
      cancelPendingStart?.();
      cancelPendingStart = null;
      page = 'destinations';
    },
  };
}
