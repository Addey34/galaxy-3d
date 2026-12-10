/**
 * LA MESURE DU RELIEF, CHARGÉE AU PREMIER CLIC (GAL-SURFACE-SCIENCE-001, budget du démarrage).
 *
 * `ui/surfaceMeasure` (carte, profil, repère dans la scène) n'existe pas avant que le visiteur demande à mesurer :
 * ce lanceur, seul au démarrage, ne retient que deux fonctions. Le clic sur la surface arrive par le crochet du
 * picker de corps (`claim`), qui ne coûte rien tant que la carte n'est pas ouverte.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import type { HeightMeasureSource } from '@/components/surface/PlanetarySurfaceEngine';
import Logger from '@/utils/Logger';
import { announceLoadFailure } from './loadFailure';
import type { SurfaceMeasure } from './surfaceMeasure';

export interface SurfaceMeasureLauncher {
  open(body: string): void;
  /** Un clic en coordonnées fenêtre : vrai s'il a posé un point de mesure. */
  claim(clientX: number, clientY: number): boolean;
  dispose(): void;
}

export interface SurfaceMeasureLauncherDeps {
  api: PublicAPI;
  camera: import('three').PerspectiveCamera;
  canvas: HTMLElement;
  surface: () => { body: string; source: HeightMeasureSource } | null;
  getSelectedBody: () => string | null;
  approach: (body: string) => void;
  coordinator?: import('./overlayCoordinator').OverlayCoordinator;
}

export function setupSurfaceMeasureOnDemand(
  deps: SurfaceMeasureLauncherDeps
): SurfaceMeasureLauncher {
  let loaded: SurfaceMeasure | null = null;
  let loading: Promise<SurfaceMeasure> | null = null;
  let disposed = false;

  const load = (): Promise<SurfaceMeasure> =>
    (loading ??= import('./surfaceMeasure')
      .then((module) => module.setupSurfaceMeasure(deps))
      .then((measure) => {
        if (disposed) measure.dispose();
        else loaded = measure;
        return measure;
      })
      .catch((error: unknown) => {
        // Le prochain clic réessaie ; WebKit garde l'échec en mémoire (`ui/loadFailure`).
        loading = null;
        throw error;
      }));

  return {
    open: (body) => {
      if (loaded) return loaded.open(body);
      void load().then(
        (measure) => measure.open(body),
        (error: unknown) => {
          Logger.warn(`[Relief] mesure indisponible : ${String(error)}`);
          announceLoadFailure('surface-measure');
        }
      );
    },
    claim: (x, y) => loaded?.claim(x, y) ?? false,
    dispose: () => {
      disposed = true;
      loaded?.dispose();
      loaded = null;
    },
  };
}
