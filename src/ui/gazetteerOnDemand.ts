/**
 * LES NOMS DE LA SURFACE, CHARGÉS À L'APPROCHE (2026-12-28, budget du démarrage).
 *
 * `ui/gazetteerOverlay` partait au démarrage alors qu'il ne fait RIEN tant que la caméra n'est pas à moins de
 * `GAZETTEER_LOAD_RADII` rayons d'un monde qui porte des noms : c'est la condition même qu'il applique avant de demander le
 * fichier de ce monde. Cette façade tient sa place, applique cette condition, puis délègue tout. Le canevas est posé dès le
 * départ, vide, avec les témoins que lisent les tests de navigateur ; la couche le reprend tel quel.
 */
import { Vector3 } from 'three';
import { GAZETTEER_LOAD_RADII } from '@/core/layerDistances';
import Logger from '@/utils/Logger';
import type { DrawnPlace, GazetteerOverlay } from './gazetteerOverlay';

/** Après un échec de chargement (hors ligne), on ne réessaie pas avant ce délai. */
const RETRY_MS = 5000;

export type GazetteerLayer = Pick<
  GazetteerOverlay,
  'draw' | 'placeAt' | 'setActive'
>;

export function setupGazetteerOnDemand(
  radiiKm: ReadonlyMap<string, number>,
  earth: { name: string; radiusKm: number } | null,
  parent: HTMLElement = document.body
): GazetteerLayer {
  let real: GazetteerOverlay | null = null;
  let active = false;
  let loading = false;
  let retryAt = 0;
  const centre = new Vector3();
  const eye = new Vector3();
  const canvas = document.createElement('canvas');
  canvas.id = 'gazetteer-overlay';
  canvas.dataset['names'] = '0';
  parent.append(canvas);

  const load = (): void => {
    loading = true;
    void import('./gazetteerOverlay')
      .then((module) => {
        real = new module.GazetteerOverlay(radiiKm, earth, canvas);
        real.mount(parent);
        real.setActive(active);
      })
      .catch((error: unknown) => {
        Logger.warn(`[Gazetteer] noms indisponibles : ${String(error)}`);
        retryAt = performance.now() + RETRY_MS;
      })
      .finally(() => {
        loading = false;
      });
  };

  return {
    setActive(next) {
      active = next;
      canvas.classList.toggle('is-visible', next);
      real?.setActive(next);
    },
    placeAt: (x, y): DrawnPlace | null => real?.placeAt(x, y) ?? null,
    draw(camera, target, name, space, occlusion) {
      if (real) return real.draw(camera, target, name, space, occlusion);
      if (!active || loading || !target || !name) return;
      if (!radiiKm.has(name) && name !== earth?.name) return;
      const radius = target.group.userData['radius'] as number | undefined;
      if (!radius) return;
      const distance = camera
        .getWorldPosition(eye)
        .distanceTo(target.group.getWorldPosition(centre));
      if (distance > GAZETTEER_LOAD_RADII * radius) return;
      if (performance.now() >= retryAt) load();
    },
  };
}
