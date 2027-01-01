import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PlanetarySurfaceEngine,
  TileHttpError,
  type AttachedHeights,
  type RegionalBinding,
  type SurfaceHost,
  type TileFetcher,
  type HeightFetcher,
} from './PlanetarySurfaceEngine';
import type { SurfaceTile } from './SurfaceTile';
import { LOAD_BODY_MS, LOAD_HEADERS_MS } from '@/core/loadDeadline';
import { MISSING_BLACK_LINEAR, NOTHING_MISSING } from '@/core/missingData';
import { WMTS_EQUIRECTANGULAR_2x1 } from '@/core/tilePyramid';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import type { SurfaceTileset } from '@/config/surfaceTilesets';

/**
 * UN SERVICE QUI SE TAIT (GAL-SURFACE-STREAMING-RESILIENCE-001). Reproduit en production : six requêtes IGN sans
 * aucune réponse occupaient les six places du moteur, et plus rien n'était demandé tant que la vue ne changeait
 * pas. Ici : caméra IMMOBILE, horloge du test, et un réseau qui répond, se tait ou refuse selon l'hôte.
 */
const RADIUS_KM = 1737.4;

const tileset = (id: string, maxLevel = 8): SurfaceTileset => ({
  id,
  body: 'essai',
  title: `Mosaïque ${id}`,
  mission: 'Essai',
  instrument: 'Essai',
  providerId: 'essai',
  service: {
    template: `https://${id}.test/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg`,
    style: 'default',
    tileMatrixSet: 'default028mm',
    matrix: WMTS_EQUIRECTANGULAR_2x1,
  },
  matrix: WMTS_EQUIRECTANGULAR_2x1,
  minLevel: 2,
  maxLevel,
  publishedPixelsPerDegree: 100_000,
  acquired: { from: 0, to: 1 },
  credit: `Crédit ${id}`,
});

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

function cameraAt(altitudeKm: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
  geographicToLocalDirection(10, 10, camera.position).multiplyScalar(
    1 + altitudeKm / RADIUS_KM
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

type Behaviour = 'answer' | 'silent' | 'headersOnly' | 'absent' | 'slowDown';

/** Un réseau dont chaque hôte a un comportement que le test change en cours de route. */
function network(behaviour: (url: string) => Behaviour) {
  const calls: string[] = [];
  const signals: AbortSignal[] = [];
  const late: Array<() => void> = [];
  const closed = { count: 0 };
  const bitmap = (): ImageBitmap =>
    ({
      width: 256,
      height: 256,
      close: () => (closed.count += 1),
    }) as unknown as ImageBitmap;
  const fetchTile = vi.fn<TileFetcher>((url, signal, onHeaders) => {
    calls.push(url);
    signals.push(signal);
    switch (behaviour(url)) {
      case 'answer':
        return Promise.resolve(bitmap());
      case 'absent':
        return Promise.reject(new TileHttpError(404, url));
      case 'slowDown':
        return Promise.reject(new TileHttpError(429, url, 120_000));
      case 'headersOnly':
        onHeaders?.();
      // Comme 'silent', après les en-têtes : le corps ne vient jamais.
      // falls through
      case 'silent':
        // La promesse ignore le signal (un décodage ne s'annule pas) : `late` la sert après coup.
        return new Promise<ImageBitmap>((resolve) =>
          late.push(() => resolve(bitmap()))
        );
    }
  });
  return { fetchTile, calls, signals, late, closed };
}

const meshes = (host: SurfaceHost): THREE.Mesh[] =>
  host.group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);

/** Fait tourner le moteur, caméra immobile, pendant `ms` de temps de test. */
async function run(
  engine: PlanetarySurfaceEngine,
  camera: THREE.PerspectiveCamera,
  ms: number,
  stepMs = 250
): Promise<void> {
  for (let t = 0; t < ms; t += stepMs) {
    engine.update(camera, 800);
    await vi.advanceTimersByTimeAsync(stepMs);
  }
  engine.update(camera, 800);
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'],
  });
});
afterEach(() => vi.useRealTimers());

const SLOTS = 6;
const make = (fetchTile: TileFetcher, fetchHeights?: HeightFetcher) =>
  new PlanetarySurfaceEngine({
    fallbackLevels: 0,
    budget: { maxTiles: 25, maxConcurrentLoads: SLOTS },
    fetchTile,
    ...(fetchHeights ? { fetchHeights } : {}),
  });

/** Une tuile de hauteurs au format du cuiseur, à l'altitude donnée. */
function heightTileBytes(url: string): ArrayBuffer {
  const [level, row, column] = /(\d+)\/(\d+)\/(\d+)\.hgt$/
    .exec(url)!
    .slice(1)
    .map(Number) as [number, number, number];
  const buffer = new ArrayBuffer(32 + 257 * 257 * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < 4; i += 1) view.setUint8(i, 'GXHT'.charCodeAt(i));
  for (const [at, value] of [
    [4, 1],
    [6, 32],
    [8, level],
    [10, row],
    [12, column],
    [14, 257],
  ] as const)
    view.setUint16(at, value, true);
  view.setFloat64(16, 0.5, true);
  view.setFloat64(24, 0, true);
  new Int16Array(buffer, 32).fill(-4000);
  return buffer;
}

const flatThenReliefHeights: AttachedHeights = {
  set: {
    id: 'relief',
    body: 'essai',
    title: 'Relief',
    mission: 'Essai',
    instrument: 'Essai',
    manifestPath: 'assets/height-tiles/essai/manifest.json',
    acquired: { from: 0, to: 1 },
    credit: 'Essai',
  },
  manifest: {
    directory: 'assets/height-tiles/essai',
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
    maxElevationMetres: 9000,
    baseLevel: 4,
    figureFloorRatio: 0.99,
    figure: { source: 'sphere', renderRadiusKm: RADIUS_KM, radiusKm: null },
  } as unknown as AttachedHeights['manifest'],
};

describe('toutes les places tenues par des requêtes muettes', () => {
  it('expirent, libèrent les places, et la reprise réussit à caméra immobile', async () => {
    let speaking = false;
    const net = network(() => (speaking ? 'answer' : 'silent'));
    const engine = make(net.fetchTile);
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, tileset('muet'), RADIUS_KM);
    engine.update(camera, 800);
    expect(net.calls).toHaveLength(SLOTS);

    await run(engine, camera, LOAD_HEADERS_MS - 500);
    expect(net.calls, 'rien de plus avant l’échéance').toHaveLength(SLOTS);

    await run(engine, camera, 1000);
    // La vague expirée a été annulée ; l'hôte muet n'a plus droit qu'au tiers des places.
    expect(net.signals.slice(0, SLOTS).every((s) => s.aborted)).toBe(true);
    expect(net.calls).toHaveLength(SLOTS + 2);

    speaking = true;
    await run(engine, camera, 120_000);
    expect(engine.state?.painted).toBe(engine.state?.requested);
    expect(engine.busyCount).toBe(0);
    engine.dispose();
  });

  it('un service muet à demeure ne s’emballe pas : au plus deux requêtes par échéance', async () => {
    const net = network(() => 'silent');
    const engine = make(net.fetchTile);
    const camera = cameraAt(8);
    engine.attach(makeHost(), tileset('muet'), RADIUS_KM);
    await run(engine, camera, 300_000, 1000);
    // La première vague de six, puis deux places : les échéances doublent jusqu'au plafond d'une minute.
    expect(net.calls.length).toBeLessThanOrEqual(SLOTS + 2 * 8);
    expect(net.calls.length, 'et il continue d’essayer').toBeGreaterThan(SLOTS);
    const live = net.signals.filter((s) => !s.aborted).length;
    expect(live).toBeLessThanOrEqual(2);
    engine.dispose();
  });

  it('des en-têtes reçus puis un corps bloqué : le second délai, plus long, finit aussi', async () => {
    const net = network(() => 'headersOnly');
    const engine = make(net.fetchTile);
    const camera = cameraAt(8);
    engine.attach(makeHost(), tileset('corps'), RADIUS_KM);
    await run(engine, camera, LOAD_HEADERS_MS + 1000);
    expect(
      net.signals.some((s) => s.aborted),
      'le corps a son propre délai'
    ).toBe(false);
    await run(engine, camera, LOAD_BODY_MS - LOAD_HEADERS_MS);
    expect(net.signals.slice(0, SLOTS).every((s) => s.aborted)).toBe(true);
    expect(net.calls.length).toBeGreaterThan(SLOTS);
    engine.dispose();
  });

  it('une réponse arrivée après l’échéance est rendue (fermée), jamais posée', async () => {
    const net = network(() => 'silent');
    const engine = make(net.fetchTile);
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, tileset('tard'), RADIUS_KM);
    await run(engine, camera, LOAD_HEADERS_MS + 500);
    net.late.splice(0, SLOTS).forEach((answer) => answer());
    await run(engine, camera, 500);
    expect(net.closed.count).toBe(SLOTS);
    expect(meshes(host)).toHaveLength(0);
    engine.dispose();
  });

  it('un Retry-After retient tout l’hôte jusqu’à son terme', async () => {
    let wait = true;
    const net = network(() => (wait ? 'slowDown' : 'answer'));
    const engine = make(net.fetchTile);
    const camera = cameraAt(8);
    engine.attach(makeHost(), tileset('limite'), RADIUS_KM);
    await run(engine, camera, 1000);
    const asked = net.calls.length;
    expect(asked).toBeLessThanOrEqual(SLOTS);
    wait = false;
    await run(engine, camera, 110_000, 1000);
    expect(net.calls, 'rien avant les 120 s demandées').toHaveLength(asked);
    await run(engine, camera, 20_000, 1000);
    expect(engine.state?.painted).toBe(engine.state?.requested);
    engine.dispose();
  });

  it('un changement de jeu pendant le silence : les échéances de l’ancien ne marquent pas le nouveau', async () => {
    const net = network((url) =>
      url.includes('ancien') ? 'silent' : 'answer'
    );
    const engine = make(net.fetchTile);
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, tileset('ancien'), RADIUS_KM);
    await run(engine, camera, LOAD_HEADERS_MS - 500);
    engine.attach(host, tileset('neuf'), RADIUS_KM);
    await run(engine, camera, 5000);
    expect(net.signals.slice(0, SLOTS).every((s) => s.aborted)).toBe(true);
    expect(engine.state?.tilesetId).toBe('neuf');
    expect(engine.state?.painted).toBe(engine.state?.requested);
    engine.dispose();
  });
});

describe('un relief muet', () => {
  const heights: AttachedHeights = {
    set: {
      id: 'relief',
      body: 'essai',
      title: 'Relief',
      mission: 'Essai',
      instrument: 'Essai',
      manifestPath: 'assets/height-tiles/essai/manifest.json',
      acquired: { from: 0, to: 1 },
      credit: 'Essai',
    },
    manifest: {
      directory: 'assets/height-tiles/essai',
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
      maxElevationMetres: 9000,
      baseLevel: 4,
      figureFloorRatio: 0.99,
      figure: { source: 'sphere', renderRadiusKm: RADIUS_KM, radiusKm: null },
    } as unknown as AttachedHeights['manifest'],
  };

  it('ne retient pas l’imagerie : les carreaux se posent plats après l’échéance', async () => {
    const net = network(() => 'answer');
    const fetchHeights = vi.fn<HeightFetcher>(
      () => new Promise<ArrayBuffer>(() => undefined)
    );
    const engine = make(net.fetchTile, fetchHeights);
    const camera = cameraAt(8);
    engine.attach(makeHost(), tileset('plat'), RADIUS_KM, heights);
    await run(engine, camera, LOAD_HEADERS_MS * 3);
    expect(engine.state?.painted).toBe(engine.state?.requested);
    expect(engine.state?.relief).toBeNull();
    expect(engine.busyCount).toBe(0);
    engine.dispose();
  });
});

describe('un carreau posé plat reprend son relief', () => {
  it('au retour du fournisseur de hauteurs, sans redemander son image', async () => {
    let speaking = false;
    const net = network(() => 'answer');
    const fetchHeights = vi.fn<HeightFetcher>((url) =>
      speaking
        ? Promise.resolve(heightTileBytes(url))
        : Promise.reject(new TileHttpError(503, url))
    );
    const engine = make(net.fetchTile, fetchHeights);
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, tileset('reprise'), RADIUS_KM, flatThenReliefHeights);
    await run(engine, camera, 3000);
    const before = meshes(host);
    expect(before.length).toBeGreaterThan(0);
    expect(engine.state?.relief).toBeNull();
    const geometries = before.map((m) => m.geometry);
    const disposed = geometries.map((g) => vi.spyOn(g, 'dispose'));
    speaking = true;
    await run(engine, camera, 60_000, 500);
    expect(engine.state?.relief?.level).toBe(4);
    // Le relief lu resserre le choix : des carreaux plus fins s'ajoutent, aucune image n'est demandée deux fois.
    expect(new Set(net.calls).size, 'aucune image redemandée').toBe(
      net.calls.length
    );
    const after = new Set(meshes(host));
    const kept = before.filter((mesh) => after.has(mesh));
    expect(kept.length, 'des carreaux gardés').toBeGreaterThan(0);
    for (const mesh of kept) {
      const i = before.indexOf(mesh);
      expect(mesh.geometry).not.toBe(geometries[i]);
      expect(disposed[i]).toHaveBeenCalled();
      // -4000 × 0,5 m = -2 km : le sol est passé SOUS la sphère de référence.
      const p = mesh.geometry.getAttribute('position');
      expect(Math.hypot(p.getX(0), p.getY(0), p.getZ(0))).toBeLessThan(
        1 - 1 / RADIUS_KM
      );
    }
    engine.dispose();
  });
});

describe('une imagerie régionale muette ou absente', () => {
  const region: RegionalBinding = {
    tileset: { ...tileset('region', 13), minLevel: 9 },
    source: {
      coverage: { bbox: [0, 0, 20, 20] },
      publishedPixelsPerDegree: 100_000,
    },
  };
  const makeWithFallback = (fetchTile: TileFetcher) =>
    new PlanetarySurfaceEngine({
      budget: { maxTiles: 64, maxConcurrentLoads: SLOTS },
      fetchTile,
    });

  it('la mosaïque de base couvre le sol pendant que la région se tait, et la région reprend', async () => {
    let speaking = false;
    const net = network((url) =>
      url.includes('region') && !speaking ? 'silent' : 'answer'
    );
    const engine = makeWithFallback(net.fetchTile);
    const host = makeHost();
    // Très bas : les feuilles sont à cinq niveaux sous la base, leurs ancêtres ordinaires sont régionaux aussi.
    const camera = cameraAt(0.3);
    engine.attach(host, tileset('base'), RADIUS_KM);
    engine.setRegional([region]);
    await run(engine, camera, 3000);
    // Avant toute échéance, les quatre tuiles de base autour de la visée sont posées : tout le sol est servi.
    expect(meshes(host).map((m) => m.name)).toEqual(
      expect.arrayContaining([
        'tile_8_113_269',
        'tile_8_113_270',
        'tile_8_114_269',
        'tile_8_114_270',
      ])
    );
    expect(engine.state?.tilesetId).toBe('base');

    await run(engine, camera, LOAD_HEADERS_MS * 2);
    speaking = true;
    await run(engine, camera, 300_000, 500);
    expect(engine.state?.tilesetId).toBe('region');
    expect(engine.state?.painted).toBe(engine.state?.requested);
    engine.dispose();
  });

  it('deux sources à l’écran : le titre dit celle sous la visée, l’autre est nommée avec son crédit', async () => {
    const net = network(() => 'answer');
    const engine = makeWithFallback(net.fetchTile);
    const camera = cameraAt(4);
    engine.attach(makeHost(), tileset('base'), RADIUS_KM);
    engine.setRegional([region]);
    await run(engine, camera, 5000);
    expect(engine.state?.tilesetId).toBe('region');
    expect(engine.state?.others.map((o) => o.tilesetId)).toEqual(['base']);
    expect(engine.state?.others[0]!.credit).toBe('Crédit base');
    engine.dispose();
  });
});

describe('l’ancienne image sous la nouvelle', () => {
  const drawn = (mesh: THREE.Mesh): number =>
    Math.min(mesh.geometry.drawRange.count, mesh.geometry.index!.count);

  it('ne dessine plus ce que les carreaux plus fins recouvrent, et le bandeau ne la nomme plus', async () => {
    // Le nouveau jeu n'arrive qu'à moitié : l'ancien reste, découpé.
    let served = 0;
    const net = network((url) =>
      url.includes('neuf') && ++served > 12 ? 'silent' : 'answer'
    );
    const engine = make(net.fetchTile);
    const host = makeHost();
    const camera = cameraAt(8);
    engine.attach(host, tileset('ancien', 6), RADIUS_KM);
    await run(engine, camera, 3000);
    const old = meshes(host);
    expect(old.length).toBeGreaterThan(0);
    const before = old.map(drawn);

    engine.attach(host, tileset('neuf', 8), RADIUS_KM);
    await run(engine, camera, 10_000);
    const clipped = old.filter((mesh, i) => drawn(mesh) < before[i]!);
    expect(
      clipped.length,
      'des triangles retirés sous le plus fin'
    ).toBeGreaterThan(0);
    // Aucun carreau du nouveau jeu n'est découpé par l'ancien.
    for (const mesh of meshes(host).filter((m) => !old.includes(m)))
      expect(drawn(mesh)).toBe(mesh.geometry.index!.count);
    engine.dispose();
  });

  it('un carreau dont un bord s’efface recouvre quand même l’ancienne imagerie', async () => {
    let served = 0;
    const net = network((url) =>
      url.includes('neuf') && ++served > 12 ? 'silent' : 'answer'
    );
    const engine = make(net.fetchTile);
    const host = makeHost();
    const camera = cameraAt(8);
    const feathered = (id: string, maxLevel: number): SurfaceTileset => ({
      ...tileset(id, maxLevel),
      coverageFeather: true,
    });
    engine.attach(host, feathered('ancien', 6), RADIUS_KM);
    await run(engine, camera, 3000);
    const old = meshes(host);
    engine.attach(host, feathered('neuf', 8), RADIUS_KM);
    await run(engine, camera, 10_000);
    const clipped = old.map(drawn);

    // Tous les carreaux du nouveau jeu passent au bord de la couverture.
    const tiles = (engine as unknown as { _tiles: Map<string, SurfaceTile> })
      ._tiles;
    let fading = 0;
    for (const tile of tiles.values()) {
      if (old.includes(tile.mesh)) continue;
      tile.setEdgeTarget({
        west: 1,
        east: 1,
        south: 1,
        north: 1,
        southWest: 0,
        southEast: 0,
        northWest: 0,
        northEast: 0,
      });
      tile.advanceEdges(Number.POSITIVE_INFINITY);
      if (tile.featherActive) fading += 1;
    }
    expect(fading).toBeGreaterThan(0);
    engine.update(camera, 800);
    expect(old.map(drawn)).toEqual(clipped);
    engine.dispose();
  });
});

describe('l’absence de mesure d’un jeu quotidien (`noData`)', () => {
  it('arrive jusqu’au shader de ses carreaux, jamais à ceux d’une mosaïque annuelle', async () => {
    const thresholds = async (noData?: 'black'): Promise<unknown[]> => {
      const engine = make(network(() => 'answer').fetchTile);
      const host = makeHost();
      engine.attach(
        host,
        {
          ...tileset('jeu', 6),
          coverageFeather: true,
          ...(noData ? { noData } : {}),
        },
        RADIUS_KM
      );
      await run(engine, cameraAt(8), 3000);
      const read = meshes(host).map((mesh) => {
        const shader = {
          uniforms: {} as Record<string, { value: unknown }>,
          vertexShader: '',
          fragmentShader: '#include <common>#include <map_fragment>',
        };
        (mesh.material as THREE.Material).onBeforeCompile(
          shader as unknown as THREE.WebGLProgramParametersWithUniforms,
          undefined as unknown as THREE.WebGLRenderer
        );
        return shader.uniforms['uMissingBlack']?.value;
      });
      engine.dispose();
      return read;
    };
    const daily = await thresholds('black');
    expect(daily.length).toBeGreaterThan(0);
    expect(new Set(daily)).toEqual(new Set([MISSING_BLACK_LINEAR]));
    expect(new Set(await thresholds())).toEqual(new Set([NOTHING_MISSING]));
  });
});

describe('un carreau plat ne découpe pas le relief', () => {
  it('l’ancien sol en relief reste entier sous des carreaux plats plus fins', async () => {
    let relief = true;
    // Le nouveau jeu n'arrive qu'en partie : l'ancien reste dessous.
    let served = 0;
    const net = network((url) =>
      url.includes('neuf') && ++served > 12 ? 'silent' : 'answer'
    );
    const fetchHeights = vi.fn<HeightFetcher>((url) =>
      relief
        ? Promise.resolve(heightTileBytes(url))
        : Promise.reject(new TileHttpError(503, url))
    );
    const engine = make(net.fetchTile, fetchHeights);
    const host = makeHost();
    const camera = cameraAt(40);
    engine.attach(host, tileset('ancien', 5), RADIUS_KM, flatThenReliefHeights);
    await run(engine, camera, 3000);
    const old = meshes(host);
    expect(old.length).toBeGreaterThan(0);
    const before = old.map((m) => m.geometry.drawRange.count);

    // Le même sol, plus fin, mais sans hauteurs : un autre relief vide le cache et ne répond plus.
    relief = false;
    engine.attach(host, tileset('neuf', 8), RADIUS_KM, {
      ...flatThenReliefHeights,
      set: { ...flatThenReliefHeights.set, id: 'relief-muet' },
    });
    await run(engine, camera, 10_000);
    const flat = meshes(host).filter((m) => !old.includes(m));
    expect(flat.length, 'des carreaux plats sont posés').toBeGreaterThan(0);
    expect(
      flat.every((m) => (m.material as THREE.Material).polygonOffset)
    ).toBe(true);
    const kept = old.filter((m) => meshes(host).includes(m));
    expect(kept.length, 'l’ancien sol est toujours là').toBeGreaterThan(0);
    old.forEach((mesh, i) =>
      expect(
        Math.min(mesh.geometry.drawRange.count, mesh.geometry.index!.count)
      ).toBe(Math.min(before[i]!, mesh.geometry.index!.count))
    );
    engine.dispose();
  });

  it('un carreau bien plus fin que les hauteurs suit leur sol au lieu de sauter à l’altitude de référence', async () => {
    const net = network(() => 'answer');
    const engine = make(net.fetchTile, async (url) => heightTileBytes(url));
    const host = makeHost();
    // Des hauteurs au seul niveau 0 : tout carreau de niveau 9 ou plus en est à neuf niveaux, comme l'IGN
    // au niveau 18 sur des hauteurs de niveau 9.
    engine.attach(host, tileset('fin', 14), RADIUS_KM, {
      ...flatThenReliefHeights,
      manifest: {
        ...flatThenReliefHeights.manifest,
        coverage: [{ levels: [0] }],
        baseLevel: 0,
      },
    });
    await run(engine, cameraAt(0.05), 5000);
    const fine = meshes(host).filter((m) => +m.name.split('_')[1]! >= 9);
    expect(fine.length).toBeGreaterThan(0);
    // −4 000 quanta de 0,5 m : tous les sommets à 2 km sous la sphère de référence.
    const ground = 1 - 2 / RADIUS_KM;
    for (const mesh of fine) {
      const p = mesh.geometry.getAttribute('position');
      expect(Math.hypot(p.getX(0), p.getY(0), p.getZ(0))).toBeCloseTo(
        ground,
        5
      );
    }
    engine.dispose();
  });
});
