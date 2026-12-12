import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PlanetarySurfaceEngine,
  type SurfaceHost,
  type TileFetcher,
} from './PlanetarySurfaceEngine';
import {
  WMTS_EQUIRECTANGULAR_2x1,
  tileBounds,
  type TileIndex,
} from '@/core/tilePyramid';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import type { SurfaceTileset } from '@/config/surfaceTilesets';

/**
 * LE DÉTAIL AFFICHÉ NE RECULE PAS PENDANT UNE APPROCHE (GAL-SURFACE-MONOTONIC-LOD-001).
 *
 * Défaut du propriétaire : en zoomant, un détail apparu disparaît, la texture globale floue reparaît, puis
 * le détail suivant arrive. La cause ici reproduite : le moteur décidait de garder un carreau grossier d'après
 * ce qui est POSÉ dans sa table (`_tiles.has`), non d'après ce qui est VISIBLE. Un enfant qui arrive est
 * d'abord RETENU à l'opacité 0 (révélation groupée, jusqu'à `REVEAL_MAX_WAIT_MS`) puis fond sur 400 ms ; il
 * comptait pourtant comme couvrant, donc son parent, seul à montrer quelque chose à cet endroit, était retiré :
 * le sol retombait sur la sphère livrée.
 *
 * La mesure : en chaque point de sondage, le niveau du carreau le plus fin VISIBLE ET OPAQUE qui le couvre (0 =
 * la sphère livrée, plus grossière que n'importe quel carreau). Elle ne doit jamais baisser tant que la
 * caméra descend.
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

function cameraAt(altitudeKm: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
  geographicToLocalDirection(0, 0, camera.position).multiplyScalar(
    1 + altitudeKm / RADIUS_KM
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

const bitmap = (): ImageBitmap =>
  ({
    width: 256,
    height: 256,
    close: () => undefined,
  }) as unknown as ImageBitmap;

/** Un réseau que le test fait avancer à la main : une requête reste en vol jusqu'à `release`. */
function manualNetwork() {
  const waiting: Array<{
    resolve: () => void;
    reject: (e: Error) => void;
  }> = [];
  const fetchTile = vi.fn<TileFetcher>(
    (_url, signal) =>
      new Promise<ImageBitmap>((resolve, reject) => {
        const entry = {
          resolve: () => resolve(bitmap()),
          reject,
        };
        waiting.push(entry);
        signal?.addEventListener('abort', () => {
          const at = waiting.indexOf(entry);
          if (at >= 0) waiting.splice(at, 1);
          const error = new Error('abort');
          error.name = 'AbortError';
          reject(error);
        });
      })
  );
  return {
    fetchTile,
    /** Sert `count` requêtes, la plus ancienne d'abord. */
    release(count: number, newestFirst = false): void {
      for (let i = 0; i < count; i += 1)
        (newestFirst ? waiting.pop() : waiting.shift())?.resolve();
    },
    get inFlight(): number {
      return waiting.length;
    },
  };
}

let clockMs = 0;
afterEach(() => vi.restoreAllMocks());
const tick = async (dtMs: number): Promise<void> => {
  clockMs += dtMs;
  // Les réponses résolues posent leur carreau après quelques tours de la file de promesses.
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

const PROBES: Array<[number, number]> = [
  [0, 0],
  [0.05, 0],
  [-0.05, 0],
  [0, 0.05],
  [0, -0.05],
];

/** Le niveau du carreau le plus fin visible et OPAQUE au-dessus de chaque point (0 : la sphère livrée). */
function shownLevels(host: SurfaceHost): number[] {
  const tiles = host.group.children
    .filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)
    .filter((m) => m.visible)
    .filter((m) => (m.material as THREE.Material).opacity >= 0.999)
    .map((m) => {
      const [, level, row, column] = m.name.split('_').map(Number);
      return {
        index: { level, row, column } as TileIndex,
      };
    });
  return PROBES.map(([lat, lon]) => {
    let best = 0;
    for (const { index } of tiles) {
      const b = tileBounds(index, WMTS_EQUIRECTANGULAR_2x1);
      if (lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north)
        best = Math.max(best, index.level);
    }
    return best;
  });
}

interface Frame {
  altitudeKm: number;
  levels: number[];
}

/**
 * Une descente de `from` à `to` km en `steps` stations ; à chaque station, `framesPerStep` images de 50 ms,
 * `releasePerFrame` requêtes servies par image.
 */
async function descend(options: {
  from: number;
  to: number;
  steps: number;
  framesPerStep: number;
  releasePerFrame: number;
  fallbackLevels?: number;
  maxTiles?: number;
  maxConcurrentLoads?: number;
  /** Sert la requête la plus RÉCENTE d'abord (réponses dans le désordre). */
  newestFirst?: boolean;
  /** Dernière altitude de chaque station tenue sans bouger (sinon descente continue). */
  stations?: number[];
}): Promise<Frame[]> {
  clockMs = 0;
  const real = performance.now.bind(performance);
  const base = real();
  vi.spyOn(performance, 'now').mockImplementation(() => base + clockMs);
  const net = manualNetwork();
  const engine = new PlanetarySurfaceEngine({
    fallbackLevels: options.fallbackLevels ?? 3,
    budget: {
      maxTiles: options.maxTiles ?? 256,
      maxConcurrentLoads: options.maxConcurrentLoads ?? 6,
    },
    fetchTile: net.fetchTile,
  });
  const host = makeHost();
  engine.attach(host, TILESET, RADIUS_KM);

  const frames: Frame[] = [];
  const frame = async (altitudeKm: number, release: number) => {
    engine.update(cameraAt(altitudeKm), 800);
    net.release(release, options.newestFirst === true);
    await tick(50);
    engine.update(cameraAt(altitudeKm), 800);
    frames.push({ altitudeKm, levels: shownLevels(host) });
    if (process.env['MONO_DEBUG']) {
      const list = host.group.children
        .filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)
        .filter((m) => {
          const [, l, r, c2] = m.name.split('_').map(Number);
          const b = tileBounds(
            { level: l!, row: r!, column: c2! },
            WMTS_EQUIRECTANGULAR_2x1
          );
          return b.west <= 0 && b.east >= 0 && b.south <= 0 && b.north >= 0;
        })
        .map(
          (m) =>
            `${m.name.slice(5)}${m.visible ? '' : '(hid)'}@${(m.material as THREE.Material).opacity.toFixed(2)}`
        )
        .sort();
      (globalThis as Record<string, unknown>)['__dbg'] ??= [];
      ((globalThis as Record<string, unknown>)['__dbg'] as string[]).push(
        `${frames.length - 1} ${altitudeKm.toFixed(1)}km lv=${frames.at(-1)!.levels.join('')} fly=${net.inFlight} :: ${list.join(' ')}`
      );
    }
  };
  // Départ : tout servi sans attendre, jusqu'au calme.
  for (let i = 0; i < 60; i += 1) await frame(options.from, 50);
  frames.length = 0;
  const altitudes =
    options.stations ??
    Array.from(
      { length: options.steps },
      (_, i) =>
        options.from * (options.to / options.from) ** ((i + 1) / options.steps)
    );
  for (const altitude of altitudes)
    for (let f = 0; f < options.framesPerStep; f += 1)
      await frame(altitude, options.releasePerFrame);
  engine.dispose();
  if (process.env['MONO_DEBUG']) {
    const dbg = (globalThis as Record<string, unknown>)['__dbg'] as string[];
    const at = Number(process.env['MONO_DEBUG']);
    console.log(dbg.slice(at + 60 - 3, at + 60 + 3).join('\n'));
  }
  return frames;
}

/** Les reculs : (station, point) où le niveau montré baisse par rapport à l'image précédente. */
function regressions(frames: Frame[]): string[] {
  const out: string[] = [];
  for (let i = 1; i < frames.length; i += 1)
    for (let p = 0; p < PROBES.length; p += 1)
      if (frames[i]!.levels[p]! < frames[i - 1]!.levels[p]!)
        out.push(
          `image ${i} (${frames[i]!.altitudeKm.toFixed(1)} km) point ${p} : ${frames[i - 1]!.levels[p]} -> ${frames[i]!.levels[p]}`
        );
  return out;
}

describe('le détail affiché ne recule pas pendant une approche', () => {
  it('descente lente, réseau lent : aucun retour à un niveau plus grossier', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 40,
      framesPerStep: 10,
      releasePerFrame: 1,
    });
    expect(
      frames.at(-1)!.levels[0],
      'la descente finit sur du détail'
    ).toBeGreaterThan(4);
    expect(regressions(frames)).toEqual([]);
  });

  it('descente rapide, réseau normal', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 20,
      framesPerStep: 4,
      releasePerFrame: 3,
    });
    expect(regressions(frames)).toEqual([]);
  });

  it('réponses dans le désordre (la plus récente d’abord)', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 30,
      framesPerStep: 6,
      releasePerFrame: 2,
      newestFirst: true,
    });
    expect(regressions(frames)).toEqual([]);
  });

  it('zoom par stations, avec de longs arrêts réseau', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 0,
      stations: [400, 200, 200, 100, 50, 50, 25, 12, 8],
      framesPerStep: 25,
      releasePerFrame: 1,
    });
    expect(regressions(frames)).toEqual([]);
  });

  it('budget mobile (25 carreaux, 2 chargements)', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 30,
      framesPerStep: 8,
      releasePerFrame: 1,
      maxTiles: 25,
      maxConcurrentLoads: 2,
    });
    expect(regressions(frames)).toEqual([]);
  });

  it('sans ancêtres de repli', async () => {
    const frames = await descend({
      from: 400,
      to: 8,
      steps: 30,
      framesPerStep: 8,
      releasePerFrame: 2,
      fallbackLevels: 0,
    });
    expect(regressions(frames)).toEqual([]);
  });
});

/**
 * LA BASCULE DE JEU NE LAISSE PAS VOIR LA SPHÈRE LIVRÉE (GAL-SURFACE-MONOTONIC-LOD-001). Quand le dernier carreau
 * du nouveau jeu arrive, l'ancienne génération partait aussitôt, alors que le nouveau carreau était encore
 * retenu (opacité 0) puis en fondu : un trou de 400 ms à 8 s sur le sol. La mesure est géométrique (un rayon de
 * la caméra au centre touche-t-il un carreau visible et opaque ?), donc indépendante de la grille de chaque
 * génération.
 */
describe('la bascule de jeu garde un sol visible', () => {
  const GRID_B = {
    columnsAtLevelZero: 4,
    rowsAtLevelZero: 2,
    tileSizePx: 256,
  };
  const variant = (id: string, matrix = WMTS_EQUIRECTANGULAR_2x1) =>
    ({
      ...TILESET,
      id,
      matrix,
      service: {
        ...TILESET.service,
        matrix,
        template: TILESET.service.template.replace('{Style}', id),
      },
      ...(matrix === GRID_B ? { minLevel: 1, maxLevel: 7 } : {}),
    }) as SurfaceTileset;

  const opaqueUnderNadir = (
    host: SurfaceHost,
    camera: THREE.Camera
  ): number => {
    const ray = new THREE.Raycaster();
    ray.set(
      camera.position.clone(),
      camera.position.clone().multiplyScalar(-1).normalize()
    );
    return ray
      .intersectObjects(host.group.children, false)
      .filter(
        (hit) =>
          hit.object.visible &&
          (hit.object as THREE.Mesh).material &&
          ((hit.object as THREE.Mesh).material as THREE.Material).opacity >=
            0.999
      ).length;
  };

  /**
   * `early` requêtes servies tout de suite, puis le réseau se tait `quietMs`, puis tout arrive. Retourne la
   * couverture opaque sous le nadir à CHAQUE image, depuis le départ de la bascule.
   */
  async function swapScenario(
    next: SurfaceTileset,
    early: number,
    quietMs: number
  ) {
    clockMs = 0;
    const base = performance.now();
    vi.spyOn(performance, 'now').mockImplementation(() => base + clockMs);
    const net = manualNetwork();
    const engine = new PlanetarySurfaceEngine({
      fallbackLevels: 3,
      budget: { maxTiles: 256, maxConcurrentLoads: 6 },
      fetchTile: net.fetchTile,
    });
    const host = makeHost();
    const camera = cameraAt(12);
    engine.attach(host, variant('A'), RADIUS_KM);
    for (let i = 0; i < 80; i += 1) {
      engine.update(camera, 800);
      net.release(20);
      await tick(50);
    }
    expect(opaqueUnderNadir(host, camera), 'départ posé').toBeGreaterThan(0);

    engine.attach(host, next, RADIUS_KM);
    const covered: number[] = [];
    const frame = async (release: number) => {
      engine.update(camera, 800);
      net.release(release);
      await tick(50);
      engine.update(camera, 800);
      covered.push(opaqueUnderNadir(host, camera));
    };
    engine.update(camera, 800);
    for (let i = 0; i < early; i += 1) await frame(1);
    for (let t = 0; t < quietMs; t += 50) await frame(0);
    for (let i = 0; i < 60; i += 1) await frame(30);
    engine.dispose();
    return covered;
  }

  it('même grille : jamais sans sol pendant que le nouveau jour se révèle', async () => {
    const covered = await swapScenario(variant('B'), 4, 300);
    expect(
      covered.every((n) => n > 0),
      JSON.stringify(covered)
    ).toBe(true);
  });

  it('autre grille, délai inter-grilles dépassé : les carreaux arrivés et encore invisibles gardent l’ancien sol', async () => {
    // 3 s de silence après les premières réponses : le délai de 2,5 s tombe pendant que les carreaux arrivés
    // sont retenus (la révélation attend le groupe, jusqu'à 8 s). L'ancien sol reste sous eux.
    const covered = await swapScenario(variant('C', GRID_B), 6, 3000);
    expect(
      covered.every((n) => n > 0),
      JSON.stringify(covered)
    ).toBe(true);
  });

  it('autre grille, TOUTES les réponses du nouveau jeu en retard de plus de 2,5 s : une latence n’est pas une absence', async () => {
    // Aucune réponse pendant 4 s (de quoi dépasser le délai inter-grilles de 2,5 s), puis tout arrive. L'ancien sol
    // doit rester sous les feuilles qu'on attend encore, sans quoi la sphère livrée reparaît pendant l'attente.
    const covered = await swapScenario(variant('D', GRID_B), 0, 4000);
    expect(
      covered.every((n) => n > 0),
      JSON.stringify(covered)
    ).toBe(true);
  });
});
