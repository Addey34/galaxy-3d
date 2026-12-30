/**
 * Navigation entre corps — commande de sélection partagée.
 *
 * `PlanetNavigation.selectBody(name)` est le point d'entrée unique : la palette de recherche
 * (`ui/bodyPalette`), le clic 3D (`ui/bodyPicker`) et les labels projetés (`ui/exploHud`) y
 * passent tous. Ce module pilote la caméra et tient l'état sélectionné ; l'affichage de la
 * liste des corps est délégué à la palette (qui garde le contrat `#orbit-{name}` / `.is-active`).
 */
import type { CameraSystem } from '@/components/systems/CameraSystem';
import { setupBodyPalette, type BodyPalette } from './bodyPalette';
import type { SearchContext } from './paletteSearch';
import type { OverlayCoordinator } from './overlayCoordinator';
import {
  ensureCompanions,
  ensureWorlds,
  worldReady,
} from '@/config/worldsOnDemand';
import { whenIdle } from '@/utils/idleCallback';
import { announceLoadFailure } from './loadFailure';

export interface PlanetNavigation {
  /**
   * Cible un corps (ou la « Vue globale » via `'overview'`) : lance le vol caméra et
   * synchronise l'état actif. Fonctionne aussi pour les corps sans entrée de palette
   * (petits corps naviguables par leur label Explo). `CameraSystem.setTarget` ignore les
   * noms inconnus.
   */
  selectBody(name: string): void;
  /** Corps actuellement sélectionné, `overview` pour la vue globale. */
  getSelectedBody(): string | null;
  /**
   * Objets qu'on ne peut pas cibler à la date courante (sonde hors couverture, objet
   * interstellaire hors fenêtre). Transmis tel quel à la palette : c'est elle qui l'affiche.
   */
  setUnavailable(names: ReadonlySet<string>): void;
  /** Les commandes de la recherche typée de la palette (lot 47), branchées une fois prêtes. */
  setSearchContext(context: SearchContext): void;
}

export function setupPlanetControls(
  camera: CameraSystem,
  onSelect?: (name: string) => void,
  coordinator?: OverlayCoordinator,
  /**
   * Le visiteur s'intéresse à un corps (survol, focus, flèches de la palette) sans l'avoir choisi : de quoi préparer
   * son arrivée (le morceau de la présence d'un engin part avant le clic). `null` : la palette s'ouvre.
   */
  onHint?: (name: string | null) => void
): PlanetNavigation {
  let selectedBody: string | null = 'overview';

  /** Le dernier geste gagne : un monde qui arrive après qu'on en a choisi un autre ne prend pas la main. */
  let request = 0;
  const selectBody = (name: string): void => {
    const mine = ++request;
    if (name === 'overview' || worldReady(name)) {
      palette.close();
      return select(name);
    }
    // Fermée tout de suite : celle que le visiteur rouvre pendant l'attente est à lui, l'arrivée du monde ne la ferme pas.
    palette.close();
    palette.setPending(name);
    void ensureWorlds([name]).then((ready) => {
      if (mine !== request) return;
      // Palette rouverte pendant l'attente : la fiche du monde qui arrive l'aurait fermée sous les doigts. On attend qu'elle se referme, et si
      // le visiteur y choisit autre chose, c'est ce choix qui compte.
      if (ready)
        return palette.whenClosed(() => {
          if (mine === request) select(name);
        });
      palette.setActive(selectedBody);
      announceLoadFailure(`world:${name}`);
    });
  };

  const select = (name: string): void => {
    selectedBody = name;
    palette.setActive(name === 'overview' ? 'overview' : name);
    if (name === 'overview') {
      camera.goToOverview();
    } else {
      camera.setTarget(name);
      // Après le vol et au calme : construire quinze lunes pendant qu'on s'approche de Saturne ferait sauter des images.
      camera.whenSettled(() =>
        whenIdle(() => {
          if (selectedBody === name) void ensureCompanions(name);
        })
      );
    }
    // Un seul point de notification : palette, picker 3D et labels Explo passent tous ici.
    onSelect?.(name);
  };

  // `selectBody` référence `palette`, mais n'est invoqué qu'après cette construction
  // (au clic / à la frappe), donc l'ordre d'initialisation est sûr.
  const palette: BodyPalette = setupBodyPalette(
    (name) => selectBody(name),
    coordinator,
    // Survol, focus ou ouverture de la palette : le maillage du corps pressenti part avant le clic.
    (name) => {
      camera.anticipate(name);
      onHint?.(name);
    }
  );
  palette.setActive('overview');

  return {
    selectBody,
    getSelectedBody: () => selectedBody,
    setUnavailable: (names) => palette.setUnavailable(names),
    setSearchContext: (context) => palette.setSearchContext(context),
  };
}
