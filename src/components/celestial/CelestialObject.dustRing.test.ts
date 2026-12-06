import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';
import { DUST_RING_CACHE_KEY } from './dustRing';

/**
 * CYCLE DE VIE DE L'ANNEAU DE POUSSIÈRE (GAL-DUST-RINGS-001) : l'objet en est PROPRIÉTAIRE, comme de la texture
 * d'anneau procédurale. Une application, partagée par les appels simultanés, jetée si le corps est détruit avant sa
 * fin, libérée par `dispose`. Jupiter n'a AUCUNE texture d'anneau : la lumière diffusée vient d'un nuanceur.
 */
const jupiter = flattenBodies({ bodies: CELESTIAL_CONFIG.bodies }).get(
  'jupiter'
)!;
let system: TextureSystem;
const make = (): CelestialObject =>
  new CelestialObject(system, jupiter, 'jupiter', {
    addUpdatable: () => {},
    removeUpdatable: () => {},
  } as unknown as AnimationSystem);
const load = (o: CelestialObject, d = 250): Promise<void> =>
  (
    o as unknown as { _loadRingTexture(d: number): Promise<void> }
  )._loadRingTexture(d);
const ringMesh = (o: CelestialObject): THREE.Mesh =>
  (o as unknown as { layers: Map<string, THREE.Mesh> }).layers.get('ring')!;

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

describe('anneau de poussière de Jupiter', () => {
  it('caché tant que le nuanceur manque, puis montré sans aucune carte d’opacité', async () => {
    const obj = make();
    expect(ringMesh(obj).visible).toBe(false);
    expect(obj.dustRing).toBeUndefined();
    await load(obj);
    expect(ringMesh(obj).visible).toBe(true);
    const material = ringMesh(obj).material as THREE.MeshStandardMaterial;
    expect(material.alphaMap).toBeNull();
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.depthWrite).toBe(false);
    // Une seule passe : sans cela un matériau transparent à deux faces compile DEUX programmes (budget `jupiter-educ`).
    expect(material.forceSinglePass).toBe(true);
    expect(material.customProgramCacheKey()).toBe(DUST_RING_CACHE_KEY);
    expect(obj.dustRing).toBeDefined();
    obj.dispose();
  });

  it('une seule application pour tous les appels, simultanés ou répétés (LOD)', async () => {
    const obj = make();
    await Promise.all([load(obj), load(obj, 3), load(obj, 1)]);
    const first = obj.dustRing;
    const material = ringMesh(obj).material as THREE.MeshStandardMaterial;
    const hook = material.onBeforeCompile;
    for (const d of [250, 40, 2, 1.2, 250, 2]) await load(obj, d);
    expect(obj.dustRing).toBe(first);
    // Le nuanceur n'est chaîné qu'UNE fois (pas de compilation redondante) : le crochet est resté le même.
    expect(material.onBeforeCompile).toBe(hook);
    obj.dispose();
  });

  it('le nuanceur calcule la lumière diffusée par fragment (angle de diffusion, ouverture, gain)', async () => {
    const obj = make();
    await load(obj);
    const material = ringMesh(obj).material as THREE.MeshStandardMaterial;
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '#include <common>\n#include <worldpos_vertex>',
      fragmentShader:
        '#include <common>\nvec3 outgoingLight = ( totalDiffuse + totalSpecular ) * uLightAttenuation * ringShadowFactor;\n#include <opaque_fragment>',
    };
    material.onBeforeCompile(shader as never, {} as never);
    for (const name of [
      'uDustLut',
      'uDustThetaRange',
      'uDustTau',
      'uDustMuFloor',
      'uDustGain',
      'uDustNormal',
      'uDustSunLight',
    ])
      expect(shader.uniforms, name).toHaveProperty(name);
    expect(shader.fragmentShader).toContain('uDustLut[ i ]');
    expect(shader.fragmentShader).toContain('uDustGain');
    // Le Soleil est la direction de l'ombre de la planète : pas de lumière dans l'ombre.
    expect(shader.fragmentShader).toContain('( 1.0 - shadow )');
    obj.dispose();
  });

  it('la vue assistée multiplie le gain seulement, et se coupe', async () => {
    const obj = make();
    await load(obj);
    const ring = obj.dustRing!;
    const material = ringMesh(obj).material as THREE.MeshStandardMaterial;
    const shader = {
      uniforms: {} as Record<string, { value: number }>,
      vertexShader: '#include <common>\n#include <worldpos_vertex>',
      fragmentShader: '#include <common>\n#include <opaque_fragment>',
    };
    material.onBeforeCompile(shader as never, {} as never);
    expect(shader.uniforms['uDustGain']!.value).toBe(1);
    ring.setAssisted(true);
    expect(ring.isAssisted()).toBe(true);
    expect(shader.uniforms['uDustGain']!.value).toBe(500);
    ring.setAssisted(false);
    expect(shader.uniforms['uDustGain']!.value).toBe(1);
    obj.dispose();
  });

  it('le relevé suit la géométrie : contre-jour exact = angle nul, de profil = I/F fini', async () => {
    const obj = make();
    await load(obj);
    const ring = obj.dustRing!;
    const sun = new THREE.Vector3(1, 0, 0);
    const center = new THREE.Vector3(0, 0, 0);
    // Caméra à l'opposé du Soleil, à 2,5 degrés au-dessus du plan de l'anneau (le plan du maillage est XZ après rotation).
    const camera = new THREE.Vector3(
      -Math.cos((2.5 * Math.PI) / 180),
      Math.sin((2.5 * Math.PI) / 180),
      0
    ).multiplyScalar(20);
    ring.update(camera, sun, center);
    const r = ring.readout()!;
    expect(r.thetaDeg).toBeCloseTo(2.5, 5);
    expect(r.regime).toBe('constrained');
    expect(r.ioverF).toBeGreaterThan(1e-4);
    // Vue du Soleil : hors table, rien n'est dessiné.
    ring.update(new THREE.Vector3(20, 0, 0), sun, center);
    expect(ring.readout()!.ioverF).toBeNull();
    expect(ring.readout()!.regime).toBe('outside');
    obj.dispose();
  });

  it('dispose libère ; un résultat tardif après dispose est jeté', async () => {
    const a = make();
    await load(a);
    const ring = a.dustRing!;
    const spy = vi.spyOn(ring, 'dispose');
    a.dispose();
    expect(spy).toHaveBeenCalled();
    expect(a.dustRing).toBeUndefined();
    const b = make();
    const pending = load(b);
    b.dispose();
    await pending;
    expect(b.dustRing).toBeUndefined();
  });
});
