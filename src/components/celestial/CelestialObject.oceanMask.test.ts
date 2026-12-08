import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';

/**
 * LE MASQUE D'EAU DES CARREAUX SUIT LA CARTE `spec` DE LA SPHÈRE (GAL-DEVICE-QUALIFICATION-001).
 *
 * Défaut reproduit en endurance : un carreau de surface posé gardait la TEXTURE `spec` du palier d'alors dans son
 * uniforme. Quand le LOD passait à un palier plus fin, l'ancien était libéré (image fermée, 0 x 0) mais le carreau
 * continuait de le lire : three le re-téléversait vide à chaque image, et un objet GL de plus restait vivant à chaque
 * visite de la Terre. L'uniforme doit être une RÉFÉRENCE que la sphère retargete.
 */
const config = CELESTIAL_CONFIG.bodies;
const body = flattenBodies({ bodies: config }).get('earth')!;
let system: TextureSystem;

beforeEach(() => {
  vi.stubGlobal('window', { location: { search: '?texture-cancel-off' } });
  system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: config,
    performance: APP_SETTINGS.performance,
  });
  vi.spyOn(system, 'loadTexture').mockImplementation(
    () => new Promise<THREE.Texture>(() => {})
  );
});
afterEach(() => {
  system.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('masque d’eau d’un carreau de surface', () => {
  it('lit la carte spec COURANTE de la sphère, pas celle qui était posée à sa création', () => {
    const object = new CelestialObject(system, body, 'earth', {
      addUpdatable: () => {},
    } as unknown as AnimationSystem);
    const apply = object as unknown as {
      _applyLoadedTexture: (key: string, texture: THREE.Texture) => boolean;
    };
    const coarse = new THREE.Texture();
    const fine = new THREE.Texture();
    expect(apply._applyLoadedTexture('spec', coarse)).toBe(true);

    const material = object.createSurfaceOverlayMaterial({
      tileSrgb: [10, 20, 30],
      baseSrgb: [10, 20, 30],
      measured: '2026-12-08',
      method: 'test',
    });
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>#include <begin_vertex>',
      fragmentShader: '#include <common>#include <map_fragment>',
    };
    material.onBeforeCompile(
      shader as unknown as THREE.WebGLProgramParametersWithUniforms,
      {} as THREE.WebGLRenderer
    );
    expect(shader.uniforms['uOceanMask'].value).toBe(coarse);

    expect(apply._applyLoadedTexture('spec', fine)).toBe(true);
    expect(
      shader.uniforms['uOceanMask'].value,
      'le carreau déjà posé lit le nouveau palier'
    ).toBe(fine);
  });
});
