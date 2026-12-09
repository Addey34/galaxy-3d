import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import {
  PlanetarySurfaceEngine,
  type AttachedHeights,
  type SurfaceHost,
} from './PlanetarySurfaceEngine';
import { WMTS_EQUIRECTANGULAR_2x1 } from '@/core/tilePyramid';
import { localDirectionToGeographic } from '@/core/frames';
import type { SurfaceTileset } from '@/config/surfaceTilesets';

/**
 * L'IDENTITÉ DU RELIEF OFFERT À LA MESURE (GAL-SURFACE-SCIENCE-001, continuation).
 *
 * `heightSource()` construit une façade NEUVE à chaque appel : comparer deux façades ne dit rien. Ce qui dit si le
 * relief est le même est `attachment`, le signal du jeton d'annulation du moteur. Ce fichier garde les trois
 * comportements dont la carte de mesure dépend : une identité STABLE tant que le relief est le même, une identité
 * qui CHANGE (et dont l'ancienne s'abandonne, avec `isCurrent()` faux) quand un relief en remplace un autre SANS
 * jamais passer par « aucun relief », et une identité abandonnée au détachement.
 */
const RADIUS_KM = 6371;

const tileset = (id: string): SurfaceTileset => ({
  id,
  body: 'essai',
  title: id,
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
  maxLevel: 8,
  publishedPixelsPerDegree: 303,
  acquired: { from: 0, to: 1 },
  credit: 'Essai',
});

const relief = (id: string): AttachedHeights => ({
  set: {
    id,
    body: 'essai',
    title: id,
    mission: 'Essai',
    instrument: 'Essai',
    manifestPath: `assets/height-tiles/essai/${id}/manifest.json`,
    acquired: { from: 0, to: 1 },
    credit: 'Essai',
  },
  manifest: {
    directory: `assets/height-tiles/essai/${id}`,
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
});

function makeHost(): SurfaceHost & { declared: number[] } {
  const group = new THREE.Object3D();
  group.userData['radius'] = 1;
  const declared: number[] = [];
  return {
    declared,
    setSurfaceShellScale: () => undefined,
    name: 'essai',
    layerRadius: 1,
    group,
    attachSpinningChild: (object) => group.add(object),
    createSurfaceOverlayMaterial: () => new THREE.MeshBasicMaterial(),
    releaseSurfaceOverlayMaterial: () => undefined,
    worldPointToGeographic: (point) => localDirectionToGeographic(point),
    setStreamedImageryWidth: (widthPx) => {
      if (declared[declared.length - 1] === widthPx) return false;
      declared.push(widthPx);
      return true;
    },
    shippedSurfaceWidthPx: () => 8192,
  };
}

const engineOf = (): PlanetarySurfaceEngine =>
  new PlanetarySurfaceEngine({
    fallbackLevels: 0,
    budget: { maxTiles: 25, maxConcurrentLoads: 25 },
    fetchTile: async () =>
      ({ width: 256, height: 256, close: () => undefined }) as ImageBitmap,
    fetchHeights: async () => {
      throw new Error('hors essai');
    },
  });

describe('l’identité d’attachement du relief offert à la mesure', () => {
  it('reste la même d’un appel à l’autre tant que le relief est le même, sur des façades différentes', () => {
    const engine = engineOf();
    engine.attach(makeHost(), tileset('jour'), RADIUS_KM, relief('relief-a'));
    const first = engine.heightSource()!;
    const second = engine.heightSource()!;
    expect(first).not.toBe(second);
    expect(first.attachment).toBe(second.attachment);
    expect(first.isCurrent()).toBe(true);
    engine.dispose();
  });

  it('change quand un relief en remplace un autre SANS passer par « aucun relief »', () => {
    const engine = engineOf();
    const host = makeHost();
    engine.attach(host, tileset('jour'), RADIUS_KM, relief('relief-a'));
    const before = engine.heightSource()!;
    let abortedAt: 'avant' | 'apres' | null = null;
    before.attachment.addEventListener('abort', () => {
      // Au moment de l'abandon le moteur n'a pas encore posé le nouveau relief : on relit à la fin de la pile.
      abortedAt = 'avant';
      queueMicrotask(() => {
        abortedAt = 'apres';
      });
    });
    engine.attach(host, tileset('annuel'), RADIUS_KM, relief('relief-b'));
    const after = engine.heightSource();
    expect(after).not.toBeNull();
    expect(after!.attachment).not.toBe(before.attachment);
    expect(after!.setId).toBe('relief-b');
    expect(before.attachment.aborted).toBe(true);
    expect(before.isCurrent()).toBe(false);
    expect(after!.isCurrent()).toBe(true);
    expect(abortedAt).toBe('avant');
    engine.dispose();
  });

  it('un même relief sous une autre imagerie garde son identité', () => {
    const engine = engineOf();
    const host = makeHost();
    const shared = relief('relief-a');
    engine.attach(host, tileset('jour'), RADIUS_KM, shared);
    const before = engine.heightSource()!;
    engine.attach(host, tileset('annuel'), RADIUS_KM, shared);
    expect(engine.heightSource()!.attachment).toBe(before.attachment);
    expect(before.isCurrent()).toBe(true);
    engine.dispose();
  });

  it('s’abandonne au détachement : plus de relief, ancienne identité périmée', () => {
    const engine = engineOf();
    engine.attach(makeHost(), tileset('jour'), RADIUS_KM, relief('relief-a'));
    const before = engine.heightSource()!;
    engine.detach();
    expect(engine.heightSource()).toBeNull();
    expect(before.attachment.aborted).toBe(true);
    expect(before.isCurrent()).toBe(false);
    engine.dispose();
  });
});
