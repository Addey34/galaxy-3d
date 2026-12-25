import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { denseRingTexels } from './denseRing';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';
import { measuredRing } from '@/config/measuredRing';

/**
 * LES ANNEAUX DE SATURNE DANS LA SCÈNE : posés une fois, sur l'anneau ET sur le globe qu'ils ombrent, libérés avec le
 * corps. Le nuanceur se chaîne par remplacement de texte : il est joué ici sur les vraies sources de three.js.
 */
const saturn = flattenBodies({ bodies: CELESTIAL_CONFIG.bodies }).get(
  'saturn'
)!;
let system: TextureSystem;
const make = (): CelestialObject =>
  new CelestialObject(system, saturn, 'saturn', {
    addUpdatable: () => {},
    removeUpdatable: () => {},
  } as unknown as AnimationSystem);
const load = (o: CelestialObject): Promise<void> =>
  (o as unknown as { _loadRing(): Promise<void> })._loadRing();
const layer = (o: CelestialObject, name: string): THREE.Mesh =>
  (o as unknown as { layers: Map<string, THREE.Mesh> }).layers.get(name)!;

type Shader = {
  uniforms: Record<string, THREE.IUniform>;
  vertexShader: string;
  fragmentShader: string;
};
const compile = (mesh: THREE.Mesh): Shader => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader: Shader = { uniforms: {}, vertexShader, fragmentShader };
  (mesh.material as THREE.MeshStandardMaterial).onBeforeCompile(
    shader as unknown as THREE.WebGLProgramParametersWithUniforms,
    undefined as unknown as THREE.WebGLRenderer
  );
  return shader;
};

beforeEach(() => {
  system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: CELESTIAL_CONFIG.bodies,
    performance: APP_SETTINGS.performance,
  });
  vi.spyOn(system, 'loadTexture').mockImplementation(
    () => new Promise<THREE.Texture>(() => {})
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  system.dispose();
});

describe('anneaux denses', () => {
  it('l’anneau reste caché jusqu’à ses mesures, puis lit le même profil que le globe', async () => {
    const obj = make();
    const ring = layer(obj, 'ring');
    expect(ring.visible).toBe(false);
    await Promise.all([load(obj), load(obj)]);
    expect(ring.visible).toBe(true);

    const onRing = compile(ring);
    const onGlobe = compile(layer(obj, 'surface'));
    expect(onRing.fragmentShader).toContain('float opacityToEye');
    expect(onGlobe.fragmentShader).toContain('float shade');
    const texture = onRing.uniforms['uDenseProfile']!
      .value as THREE.DataTexture;
    expect(onGlobe.uniforms['uDenseProfile']!.value).toBe(texture);
    // Le Soleil et la planète du globe sont ceux de l'anneau, par référence : mis à jour une seule fois par image.
    for (const name of [
      'uRingSunDir',
      'uRingPlanetCenter',
      'uRingPlanetRadius',
    ])
      expect(onGlobe.uniforms[name], name).toBe(onRing.uniforms[name]);

    const freed = vi.fn();
    texture.addEventListener('dispose', freed);
    obj.dispose();
    expect(freed).toHaveBeenCalledTimes(1);
  });

  it('le globe garde son programme à part : sa clé change avec l’ombre des anneaux', async () => {
    const obj = make();
    const material = layer(obj, 'surface')
      .material as THREE.MeshStandardMaterial;
    const before = material.customProgramCacheKey();
    await load(obj);
    expect(material.customProgramCacheKey()).toBe(`${before}|ringed`);
    obj.dispose();
  });

  it('un résultat tardif après dispose n’est pas posé', async () => {
    const obj = make();
    const ring = layer(obj, 'ring');
    const pending = load(obj);
    obj.dispose();
    await pending;
    expect(ring.visible).toBe(false);
  });

  it('un texel porte l’albédo de sa région et la transmission mesurée', () => {
    const ring = measuredRing('saturn');
    const texels = denseRingTexels(ring);
    expect(texels.length).toBe(ring.profile.transmission.length * 4);
    const at = (km: number): number[] => {
      const i = Math.round((km - ring.profile.firstKm) / ring.profile.stepKm);
      return [...texels.slice(i * 4, i * 4 + 4)];
    };
    expect(at(133_600)[3]).toBe(255); // lacune d'Encke : vide
    expect(at(105_000)[3]).toBeLessThan(64); // anneau B : presque opaque
    expect(at(105_000)[0]).toBeGreaterThan(at(80_000)[0]! * 3); // B plus clair que C
  });

  it('donne à la caméra la face que le Soleil éclaire', () => {
    const obj = make();
    obj.group.position.set(300, 0, 0);
    obj.group.updateMatrixWorld(true);
    const normal = obj.getLitRingNormal()!;
    expect(normal.length()).toBeCloseTo(1, 6);
    expect(normal.x).toBeLessThanOrEqual(0);
    obj.dispose();
  });
});
