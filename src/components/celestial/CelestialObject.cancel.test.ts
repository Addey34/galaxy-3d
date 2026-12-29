import * as THREE from 'three';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';
import { MAX_LOD_RUNS_IN_FLIGHT } from '@/core/lodTexturePolicy';

/**
 * LES REQUÊTES PÉRIMÉES SONT ANNULÉES, LES PLACES DE LOD SE LIBÈRENT (GAL-TEXTURE-CANCELLATION-001).
 *
 * Le même scénario que `CelestialObject.lod.test.ts` (« quatre places saturées », oscillation 2k / 4k / 2k / 4k
 * puis le palier fin), mais le réseau est un `fetch` simulé et le transport est le VRAI (`textureCancellation`) :
 * chaque requête reste en vol jusqu'à son annulation. Sans annulation, la cinquième intention n'ouvrait aucun run
 * (borne tenue, `asked()` figé) ; avec elle les intentions périmées rendent leur place à la nouvelle.
 */
const EARTH = 'earth';
const config = CELESTIAL_CONFIG.bodies;
const body = flattenBodies({ bodies: config }).get(EARTH)!;
const RADIUS = 10;

interface Fetched {
  path: string;
  signal?: AbortSignal;
}
let fetched: Fetched[];
let system: TextureSystem;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
};
const cameraAt = (radii: number): THREE.PerspectiveCamera => {
  const camera = new THREE.PerspectiveCamera(65, 1.6, 1e-3, 1e6);
  camera.position.set(0, 0, radii * RADIUS);
  camera.updateMatrixWorld();
  return camera;
};
const surface = (): Fetched[] =>
  fetched.filter((f) => f.path.includes('earth_surface_'));

// Le premier `import()` de l'annulation lit le disque : sur une machine chargée il dure plus que les tours de `settle`.
beforeAll(() => import('../systems/textureCancellation').then(() => undefined));

beforeEach(() => {
  fetched = [];
  vi.stubGlobal(
    'fetch',
    (path: string, init?: { signal?: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => {
        fetched.push({ path, signal: init?.signal });
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        );
      })
  );
  system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: config,
    performance: APP_SETTINGS.performance,
  });
});
afterEach(() => {
  system.dispose();
  vi.unstubAllGlobals();
});

describe('annulation des requêtes de LOD périmées', () => {
  it('la cinquième intention (palier fin) est demandée tout de suite : les périmées sont annulées', async () => {
    const object = new CelestialObject(system, body, EARTH, {
      addUpdatable: () => {},
      removeUpdatable: () => {},
    } as unknown as AnimationSystem);
    object.group.userData['radius'] = RADIUS;
    const tick = (radii: number): void => {
      void object.updateLODTextures(cameraAt(radii), 250, 2);
    };
    const runs = (): number =>
      (object as unknown as { _lodRunsInFlight: number })._lodRunsInFlight;
    await settle();
    for (const radii of [6, 4, 6, 4]) {
      tick(radii);
      await settle();
    }
    // Quatre intentions successives : seules les requêtes de la DERNIÈRE restent vivantes.
    const alive = surface().filter((f) => !f.signal?.aborted);
    const aborted = surface().filter((f) => f.signal?.aborted);
    expect(aborted.length).toBeGreaterThanOrEqual(2);
    expect(alive.length).toBeLessThanOrEqual(2);
    expect(runs()).toBeLessThan(MAX_LOD_RUNS_IN_FLIGHT);
    const before = surface().length;
    // Le palier fin : une requête neuve part, sans attendre qu'une périmée arrive.
    tick(2.2);
    await settle();
    expect(surface().length).toBeGreaterThan(before);
    const fine = surface().at(-1)!;
    expect(fine.signal?.aborted).toBe(false);
    expect(runs()).toBeLessThan(MAX_LOD_RUNS_IN_FLIGHT);
    // Rien n'a été jeté comme échec : les annulations ne sont pas comptées (pas de retard retenu).
    expect(
      (object as unknown as { _lodFailure: unknown })._lodFailure
    ).toBeNull();
    object.dispose();
    // Libération du corps : même la requête courante est annulée.
    expect(fine.signal?.aborted).toBe(true);
  });
});
