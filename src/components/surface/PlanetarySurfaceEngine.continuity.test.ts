import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PlanetarySurfaceEngine,
  type AttachedHeights,
  type HeightFetcher,
  type SurfaceHost,
  type TileFetcher,
} from './PlanetarySurfaceEngine';
import { WMTS_EQUIRECTANGULAR_2x1 } from '@/core/tilePyramid';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import { TILE_ENGINE_ENTER_RADII } from '@/core/layerDistances';
import type { SurfaceTileset } from '@/config/surfaceTilesets';

/**
 * LA COUVERTURE NE SE PERD PAS À LA FRONTIÈRE (GAL-SURFACE-CONTINUITY-002).
 *
 * Trois défauts du moteur de tuiles, reproduits avant d'être corrigés :
 *
 *  1. Une SEULE frontière (6 rayons) : la caméra qui la franchit d'un cheveu, dans un sens puis dans
 *     l'autre, détruisait tout (carreaux peints, retenus, comptes d'échecs) et redemandait la couverture
 *     entière au retour. Entrer et sortir n'ont plus le même seuil.
 *  2. Sortir vraiment (loin) DÉTRUISAIT les carreaux retenus, que le retour redemandait alors qu'ils
 *     sont décodés : ils sont désormais retenus, bornés comme les autres retenus (durée et octets).
 *  3. Une tuile de hauteurs en échec ne se redemandait JAMAIS tant que le corps restait attaché : un
 *     échec passager (limite de débit) privait de relief toute la zone jusqu'à la sortie du corps.
 */
const TILESET: SurfaceTileset = {
  id: 'essai',
  body: 'essai',
  title: 'Mosaïque d’essai',
  mission: 'Essai',
  instrument: 'Essai',
  providerId: 'essai',
  service: {
    template:
      'https://example.test/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg',
    style: 'default',
    tileMatrixSet: 'default028mm',
    matrix: WMTS_EQUIRECTANGULAR_2x1,
  },
  matrix: WMTS_EQUIRECTANGULAR_2x1,
  minLevel: 2,
  maxLevel: 8,
  publishedPixelsPerDegree: 303,
  acquired: { from: 0, to: 1 },
  credit: 'Essai',
};

const RADIUS_KM = 1737.4;

function makeHost(): SurfaceHost {
  const group = new THREE.Object3D();
  group.userData['radius'] = 1;
  return {
    setSurfaceShellScale: () => undefined,
    name: 'essai',
    layerRadius: 1,
    group,
    attachSpinningChild: (object) => group.add(object),
    createSurfaceOverlayMaterial: () => new THREE.MeshBasicMaterial(),
    releaseSurfaceOverlayMaterial: () => undefined,
    worldPointToGeographic: (point) => localDirectionToGeographic(point),
    setStreamedImageryWidth: () => true,
    shippedSurfaceWidthPx: () => 8192,
  };
}

/** Caméra à `radii` rayons du centre, au-dessus du point (0°, 0°), qui regarde le centre. */
function cameraAtRadii(radii: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
  geographicToLocalDirection(0, 0, camera.position).multiplyScalar(radii);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}
const cameraAt = (altitudeKm: number) =>
  cameraAtRadii(1 + altitudeKm / RADIUS_KM);

const meshes = (host: SurfaceHost): THREE.Mesh[] =>
  host.group.children.filter(
    (child): child is THREE.Mesh => child instanceof THREE.Mesh
  );
const visible = (host: SurfaceHost): string[] =>
  meshes(host)
    .filter((m) => m.visible)
    .map((m) => m.name)
    .sort();

const bitmap = (): ImageBitmap =>
  ({
    width: 256,
    height: 256,
    close: () => undefined,
  }) as unknown as ImageBitmap;

let clockOffsetMs = 0;
afterEach(() => {
  clockOffsetMs = 0;
  vi.restoreAllMocks();
});
function installClock(): void {
  const real = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => real() + clockOffsetMs);
}

/** Un moteur posé sur sa couverture d'altitude 8 km, fondus finis, plus rien en vol. */
async function settled(options?: {
  fetchHeights?: HeightFetcher;
  heights?: AttachedHeights;
}) {
  const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
  const engine = new PlanetarySurfaceEngine({
    fallbackLevels: 0,
    budget: { maxTiles: 25, maxConcurrentLoads: 25 },
    fetchTile,
    ...(options?.fetchHeights ? { fetchHeights: options.fetchHeights } : {}),
  });
  const host = makeHost();
  engine.attach(host, TILESET, RADIUS_KM, options?.heights);
  const home = cameraAt(8);
  await vi.waitFor(
    () => {
      engine.update(home, 800);
      expect(visible(host).length).toBeGreaterThan(0);
      expect(engine.busyCount).toBe(0);
    },
    { timeout: 4000 }
  );
  return { engine, host, fetchTile, home };
}

describe('la frontière du moteur de tuiles', () => {
  it('un aller-retour au-delà de la frontière d’entrée ne détruit rien et ne redemande rien', async () => {
    installClock();
    const { engine, host, fetchTile, home } = await settled();
    const before = visible(host);
    const requested = fetchTile.mock.calls.length;

    // Un peu AU-DELÀ de la frontière d'entrée, en deçà de celle de sortie : la vue n'a plus de carreau à
    // peindre (plus grossière que la texture livrée), mais ceux qui sont posés sont gardés.
    engine.update(cameraAtRadii(TILE_ENGINE_ENTER_RADII + 0.3), 800);
    expect(meshes(host).length, 'retenus, pas détruits').toBe(before.length);

    engine.update(home, 800);
    expect(fetchTile.mock.calls.length).toBe(requested);
    expect(visible(host)).toEqual(before);
    engine.dispose();
  });

  it('sortir franchement RETIENT les carreaux : le retour ne redemande rien', async () => {
    installClock();
    const { engine, host, fetchTile, home } = await settled();
    const before = visible(host);
    const requested = fetchTile.mock.calls.length;

    engine.update(cameraAtRadii(TILE_ENGINE_ENTER_RADII * 3), 800);
    expect(engine.state, 'plus de couverture annoncée').toBeNull();
    expect(visible(host), 'masqués').toEqual([]);
    expect(meshes(host).length, 'mais retenus, pas détruits').toBe(
      before.length
    );

    engine.update(home, 800);
    expect(fetchTile.mock.calls.length).toBe(requested);
    expect(visible(host)).toEqual(before);
    engine.dispose();
  });

  it('les carreaux retenus au loin ne le restent que le temps de la rétention', async () => {
    installClock();
    const { engine, host } = await settled();
    const count = meshes(host).length;
    engine.update(cameraAtRadii(TILE_ENGINE_ENTER_RADII * 3), 800);
    expect(meshes(host).length).toBe(count);

    clockOffsetMs += 60_000;
    engine.update(cameraAtRadii(TILE_ENGINE_ENTER_RADII * 3), 800);
    expect(meshes(host).length, 'libérés après la rétention').toBe(0);
    engine.dispose();
  });

  it('ne demande toujours rien à un corps jamais approché', () => {
    const fetchTile = vi.fn<TileFetcher>(async () => bitmap());
    const engine = new PlanetarySurfaceEngine({
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM);
    // Entre la frontière d'entrée et celle de sortie, MAIS jamais entré : rien n'est demandé.
    engine.update(cameraAtRadii(TILE_ENGINE_ENTER_RADII + 0.3), 800);
    expect(fetchTile).not.toHaveBeenCalled();
    engine.dispose();
  });
});

describe('la suspension demandée par le panneau (GAL-ENGINE-ADAPTIVE-002)', () => {
  it('suspend() retient les carreaux sans détacher : le retour ne redemande rien', async () => {
    installClock();
    const { engine, host, fetchTile, home } = await settled();
    const before = visible(host);
    const requested = fetchTile.mock.calls.length;
    expect(engine.hasTiles).toBe(true);

    engine.suspend();
    expect(engine.attachedBody, 'toujours attaché').not.toBeNull();
    expect(engine.state, 'plus de couverture annoncée').toBeNull();
    expect(visible(host), 'masqués').toEqual([]);
    expect(engine.hasTiles, 'retenus').toBe(true);

    engine.update(home, 800);
    expect(fetchTile.mock.calls.length).toBe(requested);
    expect(visible(host)).toEqual(before);
    engine.dispose();
  });

  it('suspendu, le moteur finit vide : plus rien à retenir après la rétention (le panneau détache alors)', async () => {
    installClock();
    const { engine } = await settled();
    engine.suspend();
    expect(engine.hasTiles).toBe(true);
    clockOffsetMs += 60_000;
    engine.suspend();
    expect(engine.hasTiles, 'libérés').toBe(false);
    engine.dispose();
  });
});

describe('les hauteurs en échec sont redemandées', () => {
  const heightTileBytes = (
    index: { level: number; row: number; column: number },
    metres: number
  ): ArrayBuffer => {
    const samples = 257;
    const buffer = new ArrayBuffer(32 + samples * samples * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < 4; i += 1) view.setUint8(i, 'GXHT'.charCodeAt(i));
    view.setUint16(4, 1, true);
    view.setUint16(6, 32, true);
    view.setUint16(8, index.level, true);
    view.setUint16(10, index.row, true);
    view.setUint16(12, index.column, true);
    view.setUint16(14, samples, true);
    view.setFloat64(16, 0.5, true);
    view.setFloat64(24, 0, true);
    new Int16Array(buffer, 32).fill(Math.round(metres / 0.5));
    return buffer;
  };
  const HEIGHTS: AttachedHeights = {
    set: {
      id: 'essai-relief',
      body: 'essai',
      title: 'Relief d’essai',
      mission: 'Essai',
      instrument: 'Essai',
      manifestPath: 'assets/height-tiles/essai/manifest.json',
      acquired: { from: 0, to: 1 },
      credit: 'Essai',
    },
    manifest: {
      directory: 'assets/height-tiles/essai/abcdef',
      tileOrigin: '',
      matrix: {
        columnsAtLevelZero: 2,
        rowsAtLevelZero: 1,
        tileSizePx: 256,
        referenceLevel: 0,
      },
      samples: 257,
      quantumMetres: 0.5,
      offsetMetres: 0,
      datumRadiusKm: RADIUS_KM,
      coverage: [{ levels: [4] }],
      minElevationMetres: -9000,
      maxElevationMetres: 10000,
      baseLevel: 4,
      figureFloorRatio: 0.98765,
      figure: { source: 'sphere', renderRadiusKm: RADIUS_KM, radiiKm: null },
    },
  };

  it('une tuile de hauteurs qui a échoué est redemandée après le délai, pas à chaque image', async () => {
    installClock();
    let broken = true;
    const fetchHeights = vi.fn<HeightFetcher>(async (url) => {
      if (broken) throw new Error('429');
      const [level, row, column] = url
        .replace(/\.hgt$/, '')
        .split('/')
        .slice(-3)
        .map(Number);
      return heightTileBytes(
        { level: level!, row: row!, column: column! },
        -2000
      );
    });
    const { engine, host } = await settled({ fetchHeights, heights: HEIGHTS });
    const afterFailure = fetchHeights.mock.calls.length;
    expect(afterFailure).toBeGreaterThan(0);

    // Tout de suite : le délai n'est pas passé, aucune requête de plus pour les MÊMES tuiles de hauteurs
    // (la vue change, la zone de relief reste celle qui a échoué).
    const elsewhere = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
    geographicToLocalDirection(0, 3, elsewhere.position).multiplyScalar(
      1 + 8 / RADIUS_KM
    );
    elsewhere.lookAt(0, 0, 0);
    elsewhere.updateMatrixWorld();
    const wave = async () => {
      await vi.waitFor(
        () => {
          engine.update(elsewhere, 800);
          expect(engine.busyCount).toBe(0);
          expect(visible(host).length).toBeGreaterThan(0);
        },
        { timeout: 4000 }
      );
    };
    await wave();
    expect(fetchHeights.mock.calls.length, 'retenu pendant le délai').toBe(
      afterFailure
    );

    // Le service est revenu, le délai est passé : la même zone obtient son relief.
    broken = false;
    clockOffsetMs += 120_000;
    const farther = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
    geographicToLocalDirection(0, 5, farther.position).multiplyScalar(
      1 + 8 / RADIUS_KM
    );
    farther.lookAt(0, 0, 0);
    farther.updateMatrixWorld();
    await vi.waitFor(
      () => {
        engine.update(farther, 800);
        expect(fetchHeights.mock.calls.length).toBeGreaterThan(afterFailure);
      },
      { timeout: 4000 }
    );
    engine.dispose();
  });

  it('une requête échouée compte pour UN échec, quel que soit le nombre de consommateurs', async () => {
    installClock();
    const fetchHeights = vi.fn<HeightFetcher>(async () => {
      throw new Error('429');
    });
    const engine = new PlanetarySurfaceEngine({
      fallbackLevels: 0,
      budget: { maxTiles: 25, maxConcurrentLoads: 25 },
      fetchTile: vi.fn<TileFetcher>(async () => bitmap()),
      fetchHeights,
    });
    engine.attach(makeHost(), TILESET, RADIUS_KM, HEIGHTS);
    const index = { level: 4, row: 3, column: 5 };
    const heightTile = (
      engine as unknown as {
        _heightTile: (i: typeof index) => Promise<unknown>;
      }
    )._heightTile.bind(engine);

    // Cinq consommateurs attendent la MÊME promesse : une seule requête, un seul échec.
    const results = await Promise.all(
      Array.from({ length: 5 }, () => heightTile(index))
    );
    expect(results).toEqual([null, null, null, null, null]);
    expect(fetchHeights).toHaveBeenCalledTimes(1);

    // Après le premier retard (8 s) la tuile est redemandée. Avec cinq échecs comptés, le retard aurait
    // été plafonné à 60 s et cette redemande n'aurait pas eu lieu.
    clockOffsetMs += 1000;
    await heightTile(index);
    expect(fetchHeights, 'retenue pendant le délai').toHaveBeenCalledTimes(1);
    clockOffsetMs += 8000;
    await heightTile(index);
    expect(
      fetchHeights,
      'redemandée après un seul retard'
    ).toHaveBeenCalledTimes(2);
    engine.dispose();
  });
});
