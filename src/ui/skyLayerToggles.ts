/**
 * Bascules des COUCHES DU CIEL : figures des constellations et repères des systèmes d'exoplanètes.
 * Surface Réglages, section « scène ».
 *
 * Contenu de la scène, donc ÉTEINT par défaut et JAMAIS mémorisé (règle du dépôt : le rendu et la
 * lecture persistent, le contenu de la scène jamais). Chaque case reste désactivée tant que son
 * fichier n'est pas chargé : les fichiers sont facultatifs, un échec laisse le ciel intact.
 */
import type { PerspectiveCamera } from 'three';
import type { Starfield } from '@/components/celestial/Starfield';
import type { SkyCenteringHost } from '@/components/systems/SkyCenteringView';
import type { MessageKey } from '@/i18n/locales';
import { onLocaleChange, t } from '@/i18n';
import type { SkyLayerControls } from './skyLayerControls';
import type { StellarHost } from './stellarView';
import type { OverlayCoordinator } from './overlayCoordinator';

export interface SkyLayer {
  id: string;
  labelKey: MessageKey;
  ready: () => boolean;
  set: (on: boolean) => void;
}

/** Attente de l'arrivée d'un fichier : un court rappel, arrêté dès qu'il est là ou après 30 s. */
const POLL_MS = 500;
const GIVE_UP_MS = 30_000;

export function mount(layer: SkyLayer): void {
  const wrapper = document.createElement('label');
  wrapper.id = `${layer.id}-wrapper`;
  wrapper.className = 'settings-switch';

  const checkbox = document.createElement('input');
  checkbox.id = layer.id;
  checkbox.type = 'checkbox';
  checkbox.className = 'oo-checkbox settings-checkbox';
  checkbox.checked = false;
  checkbox.disabled = !layer.ready();

  const text = document.createElement('span');
  text.className = 'settings-switch-label';

  wrapper.append(checkbox, text);
  const host =
    document.getElementById('settings-section-scene') ?? document.body;
  host.append(wrapper);

  const refresh = (): void => {
    text.textContent = t(layer.labelKey);
    checkbox.setAttribute('aria-label', t(layer.labelKey));
  };
  refresh();

  checkbox.addEventListener('change', () => layer.set(checkbox.checked));
  onLocaleChange(refresh);

  if (checkbox.disabled) {
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (layer.ready()) {
        checkbox.disabled = false;
        window.clearInterval(timer);
      } else if (Date.now() - started > GIVE_UP_MS) window.clearInterval(timer);
    }, POLL_MS);
  }
}

/** Ce dont la fiche d'un système a besoin : la caméra pour viser, le canvas pour cliquer, le coordinateur. */
export interface SkyLayerEnvironment {
  camera: PerspectiveCamera;
  canvas: HTMLElement;
  coordinator: OverlayCoordinator;
  /** Date de la scène : les pluies de météores ne sont actives qu'à certaines dates. */
  simulationDate: () => Date;
  /** La caméra, que la fiche d'un objet du ciel passe au centrage de l'écran (`SkyCenteringView`). */
  centering?: SkyCenteringHost;
  /** Le renderer et la boucle de l'application : la vue du voisinage solaire n'en crée pas d'autre. */
  stellar?: Pick<StellarHost, 'animation' | 'renderer' | 'gaze'>;
  /** Le champ de vue optique de la caméra : la fiche d'un objet du ciel profond le cadre (`fovToFrameDeg`). */
  optics?: { fov(): number; setFov(deg: number): void };
}

/** Ce que l'application garde du câblage : rouvrir la vue que l'adresse demande. */
export interface StellarAddressOpener {
  openFromAddress(): void;
  /** Ouvre la vue du voisinage solaire, comme son bouton (GAL-OBSERVATION-001). */
  openNeighbourhood(): void;
}

export function setupSkyLayerToggles(
  starfield: Starfield | null,
  environment: SkyLayerEnvironment
): StellarAddressOpener {
  if (!starfield)
    return {
      openFromAddress: () => undefined,
      openNeighbourhood: () => undefined,
    };
  // Les commandes se chargent au premier geste ; un chargement manqué se retente au suivant.
  let controls: Promise<SkyLayerControls> | null = null;
  const use = (action: (c: SkyLayerControls) => void): void => {
    void (controls ??= import('./skyLayerControls').then((m) =>
      m.createSkyLayerControls(starfield, environment)
    ))
      .then(action)
      .catch(() => {
        controls = null;
      });
  };
  for (const [name, ready] of [
    ['constellations', () => starfield.hasConstellations],
    ['exoplanets', () => starfield.hasExoplanets],
    ['deepsky', () => true],
    ['neighbours', () => true],
  ] as const)
    mount({
      id: `${name}-toggle`,
      labelKey: `settings.${name}`,
      ready,
      set: (on) => use((c) => c[name](on)),
    });
  // Le bouton du voisinage solaire en 3D : indépendant de la couche (un bouton, pas une case).
  if (environment.stellar) {
    const button = document.createElement('button');
    button.id = 'stellar-open';
    button.type = 'button';
    button.className = 'settings-button';
    const host =
      document.getElementById('settings-section-scene') ?? document.body;
    host.append(button);
    // La visite guidée du voisinage (GAL-UNIVERSE-005) : la même vue, ouverte sur son premier arrêt.
    const visitButton = document.createElement('button');
    visitButton.id = 'stellar-visit-open';
    visitButton.type = 'button';
    visitButton.className = 'settings-button';
    host.append(visitButton);
    // L'espace profond : les objets du ciel profond dont une distance est publiée, placés dans l'espace.
    const deepButton = document.createElement('button');
    deepButton.id = 'deep-space-open';
    deepButton.type = 'button';
    deepButton.className = 'settings-button';
    host.append(deepButton);
    const refresh = (): void => {
      button.textContent = t('settings.stellar');
      visitButton.textContent = t('settings.stellarVisit');
      deepButton.textContent = t('settings.deepSpace');
    };
    refresh();
    onLocaleChange(refresh);
    button.addEventListener('click', () => use((c) => c.openStellar()));
    visitButton.addEventListener('click', () =>
      use((c) => c.openStellar(undefined, false, true))
    );
    deepButton.addEventListener('click', () => use((c) => c.openDeepSpace()));
  }
  mount({
    id: 'meteors-toggle',
    labelKey: 'settings.meteors',
    ready: () => true,
    set: (on) => use((c) => c.meteors(on)),
  });
  return {
    openNeighbourhood: () => use((c) => c.openStellar()),
    // L'adresse décrit une vue du ciel (`?view=neighbourhood`, `system`, `deepspace`) : elle est lue par les commandes.
    openFromAddress: () => use((c) => c.openFromAddress()),
  };
}
