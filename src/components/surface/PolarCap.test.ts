import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PolarCap } from './PolarCap';
import { PolarSeam } from './PolarSeam';
import type { SurfaceHost } from './PlanetarySurfaceEngine';
import { parsePolarHeights, POLAR_CAPS } from '@/config/polarCaps';
import {
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';

/**
 * LA CALOTTE POLAIRE (lot 10), sans carte graphique : les hauteurs et les images sont servies par le test, à la même altitude partout.
 */
const GROUND_METRES = -1500;
const RADIUS_KM = 1737.4;
const requests = new Map<string, number>();

function heightTile(level: number, row: number, column: number): ArrayBuffer {
  const buffer = new ArrayBuffer(32 + 259 * 259 * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < 4; i += 1) view.setUint8(i, 'GXHT'.charCodeAt(i));
  [1, 32, level, row, column, 259].forEach((value, i) =>
    view.setUint16(4 + 2 * i, value, true)
  );
  view.setFloat64(16, 0.5, true);
  view.setFloat64(24, 0, true);
  new Int16Array(buffer, 32).fill(GROUND_METRES / 0.5);
  return buffer;
}

beforeEach(() => {
  requests.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      requests.set(url, (requests.get(url) ?? 0) + 1);
      const [level, row, column] = url
        .replace(/\.\w+$/, '')
        .split('/')
        .slice(-3)
        .map(Number) as [number, number, number];
      return new Response(
        url.endsWith('.hgt') ? heightTile(level, row, column) : 'image'
      );
    })
  );
  vi.stubGlobal('createImageBitmap', async () => ({
    width: 256,
    height: 256,
    close: () => undefined,
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(pole: 'north' | 'south', latitudeDeg: number, altitudeKm = 40) {
  const set = POLAR_CAPS.find((cap) => cap.id === `moon-${pole}`)!;
  const relief = parsePolarHeights(
    JSON.parse(readFileSync(`public/${set.relief.manifestPath}`, 'utf-8'))
  );
  const group = new THREE.Object3D();
  const host = {
    name: 'moon',
    layerRadius: 1,
    group,
    attachSpinningChild: (object: THREE.Object3D) => group.add(object),
    createSurfaceOverlayMaterial: () => new THREE.MeshBasicMaterial(),
    releaseSurfaceOverlayMaterial: () => undefined,
    worldPointToGeographic: (point: THREE.Vector3) =>
      localDirectionToGeographic(point),
    setStreamedImageryWidth: () => true,
    shippedSurfaceWidthPx: () => 8192,
    setSurfaceShellScale: () => undefined,
  } as unknown as SurfaceHost;
  const seam = new PolarSeam();
  const cap = new PolarCap(set, relief, seam, {
    budget: { maxTiles: 128, maxConcurrentLoads: 64 },
    software: false,
    onChange: () => undefined,
  });
  const camera = new THREE.PerspectiveCamera(55, 1.6, 1e-6, 1000);
  geographicToLocalDirection(latitudeDeg, 40, camera.position).multiplyScalar(
    1 + altitudeKm / RADIUS_KM
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const pass = async (
    groundIsLowered: boolean,
    times: number
  ): Promise<void> => {
    for (let i = 0; i < times; i += 1) {
      cap.update(host, {
        camera,
        viewportHeightPx: 800,
        radiusKm: RADIUS_KM,
        groundIsLowered,
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  /** Jusqu'à ce que tout soit posé et le reste dix passes de suite : la durée dépend de la machine, l'état non. */
  const settle = async (): Promise<void> => {
    let calm = 0;
    for (let i = 0; i < 1500 && calm < 10; i += 1) {
      await pass(true, 1);
      calm = cap.ready && cap.busyCount === 0 ? calm + 1 : 0;
    }
    expect(calm, 'la calotte ne se stabilise pas').toBe(10);
  };
  return { set, relief, cap, seam, camera, group, pass, settle };
}

describe('la calotte polaire', { timeout: 30_000 }, () => {
  it('ne se montre pas tant que le globe est lisse, et ne demande rien', async () => {
    const { cap, pass } = setup('south', -89.5);
    await pass(false, 3);
    expect(cap.ready).toBe(false);
    expect(cap.describe()).toBeNull();
    expect(requests.size).toBe(0);
  });

  it('se pose sur le relief mesuré, sans jamais redemander un carreau qu’elle tient', async () => {
    const { cap, pass, settle, relief, set } = setup('south', -89.5);
    await settle();
    expect(cap.ready).toBe(true);
    expect(cap.busyCount).toBe(0);
    const meshes = [...cap.groundMeshes()];
    expect(meshes.length).toBeGreaterThan(4);
    expect(
      cap.groundRadiusKm({ latitudeDeg: -89.5, longitudeDeg: 40 })
    ).toBeCloseTo(RADIUS_KM + GROUND_METRES / 1000, 6);
    expect(
      cap.groundRadiusKm({ latitudeDeg: -80, longitudeDeg: 40 })
    ).toBeNull();
    // Le sol sous la visée est affiné, et le badge nomme l'image de la calotte.
    expect(cap.widthPx).toBeGreaterThan(8192);
    const badge = cap.describe()!;
    expect(badge.main).toBe(true);
    expect(badge.state.title).toBe(set.imagery.title);
    expect(badge.state.relief!.level).toBeLessThanOrEqual(relief.finest);
    // Chaque sommet de sol est sous la sphère, au rayon mesuré ; seules les jupes descendent plus bas.
    const position = meshes[0]!.geometry.getAttribute('position');
    let highest = 0;
    for (let i = 0; i < position.count; i += 1)
      highest = Math.max(
        highest,
        Math.hypot(position.getX(i), position.getY(i), position.getZ(i))
      );
    expect(highest).toBeCloseTo(1 + GROUND_METRES / 1000 / RADIUS_KM, 5);

    const before = [...requests.values()].reduce((a, b) => a + b, 0);
    expect(Math.max(...requests.values())).toBe(1);
    await pass(true, 20);
    expect([...requests.values()].reduce((a, b) => a + b, 0)).toBe(before);
  });

  it('chaque pôle demande ses propres fichiers, et coupe le globe de son côté', async () => {
    for (const [pole, latitude, trek] of [
      ['south', -89.5, '/SP/'],
      ['north', 89.5, '/NP/'],
    ] as const) {
      requests.clear();
      const { cap, settle } = setup(pole, latitude);
      expect(cap.cut).toBeNull();
      await settle();
      expect(cap.ready, pole).toBe(true);
      expect(Math.sign(cap.cut!)).toBe(pole === 'south' ? -1 : 1);
      for (const url of requests.keys())
        expect(url).toContain(url.endsWith('.hgt') ? `moon-${pole}` : trek);
    }
  });

  it('le moteur ne retire que ce qui est entièrement sous elle', async () => {
    const { cap, settle } = setup('south', -89.5);
    const tile = (north: number) => ({
      west: 0,
      east: 1.4,
      south: north - 1.4,
      north,
    });
    expect(cap.covers(tile(-88))).toBe(false);
    await settle();
    expect(cap.covers(tile(-88))).toBe(true);
    expect(cap.covers(tile(-85.6))).toBe(false);
    expect(cap.covers(tile(80))).toBe(false);
  });

  it('se retire sans rien laisser : le globe se referme', async () => {
    const { cap, seam, settle, group } = setup('north', 89.5);
    await settle();
    expect(seam.open).toBe(true);
    cap.release();
    expect(seam.open).toBe(false);
    expect(group.children).toHaveLength(0);
    expect([...cap.groundMeshes()]).toHaveLength(0);
  });

  it('vue de l’équateur, elle ne charge rien', async () => {
    const { cap, pass } = setup('north', 0);
    await pass(true, 3);
    expect(cap.ready).toBe(false);
    expect(requests.size).toBe(0);
  });
});
