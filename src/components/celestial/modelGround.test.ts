import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import type { TextureSystem } from '@/components/systems/TextureSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import CelestialObject from './CelestialObject';
import { parseShapeGlb } from './shapeGlb';

/**
 * UN LIEU NOMMÉ SE POSE SUR LE SOL DESSINÉ (2026-12-26). `surfacePointToWorld` place les noms, les repères et les plongées ; pour
 * un corps à modèle de forme il s'arrêtait à la sphère moyenne, et les noms de dix-neuf mondes flottaient ou s'enfonçaient.
 */
vi.mock('./shapeModelLoader', () => ({
  loadShapeGltf: async (url: string) => {
    const file = readFileSync(
      `public/${url.slice(url.indexOf('assets/')).replace('_4k', '_1k').replace('_2k', '_1k')}`
    );
    return parseShapeGlb(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
  },
}));

const textureSystem = {
  getLODTexture: () => new Promise<never>(() => {}),
} as unknown as TextureSystem;
const animationSystem = {
  addUpdatable: () => {},
} as unknown as AnimationSystem;

async function modelled(name: string) {
  const object = new CelestialObject(
    textureSystem,
    flattenBodies(CELESTIAL_CONFIG).get(name)!,
    name,
    animationSystem
  );
  const inside = object as unknown as {
    _loadShapeModel(quality: '1k'): Promise<void>;
    _modelMeshes: THREE.Mesh[];
  };
  const sphere = object.surfacePointToWorld(0, 0).length();
  await inside._loadShapeModel('1k');
  expect(inside._modelMeshes).toHaveLength(1);
  return { object, mesh: inside._modelMeshes[0]!, sphere };
}

describe('le point au sol d’un corps à modèle de forme', () => {
  it.each(['donaldjohanson', 'eros', 'itokawa'])(
    '%s : chaque lieu nommé tombe sur une face du modèle, à moins de 0,1 % du rayon',
    async (name) => {
      const { object, mesh, sphere } = await modelled(name);
      const places = JSON.parse(
        readFileSync(`public/assets/gazetteer/${name}.json`, 'utf8')
      ) as { lat: number; lon: number }[];
      expect(places.length).toBeGreaterThan(5);
      object.group.updateWorldMatrix(true, true);
      (mesh.material as THREE.Material).side = THREE.DoubleSide;
      const origin = mesh.localToWorld(new THREE.Vector3());
      let farFromSphere = 0;
      for (const { lat, lon } of places) {
        const point = object.surfacePointToWorld(lat, lon);
        // Le lancer de rayon de Three.js, indépendant du calcul testé : la dernière face traversée depuis l'origine du fichier.
        const hits = new THREE.Raycaster(
          origin,
          point.clone().sub(origin).normalize()
        ).intersectObject(mesh, false);
        expect(hits.length, `${lat}, ${lon}`).toBeGreaterThan(0);
        expect(hits.at(-1)!.point.distanceTo(point)).toBeLessThan(
          sphere * 1e-3
        );
        if (Math.abs(point.length() / sphere - 1) > 0.1) farFromSphere++;
      }
      // Sur ces corps allongés, la sphère moyenne se trompe de plus de 10 % pour la plupart des lieux.
      expect(farFromSphere / places.length).toBeGreaterThan(0.5);
    }
  );
});
