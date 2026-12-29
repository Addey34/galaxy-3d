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
import { RING_STRUCTURES } from '@/config/ringStructures';

/**
 * LES ANNEAUX DE SATURNE DANS LA SCÈNE : posés une fois, sur l'anneau ET sur le globe qu'ils ombrent, libérés avec le
 * corps. Le nuanceur se chaîne par remplacement de texte : il est joué ici sur les vraies sources de three.js.
 */
const bodies = flattenBodies({ bodies: CELESTIAL_CONFIG.bodies });
let system: TextureSystem;
const make = (name = 'saturn'): CelestialObject =>
  new CelestialObject(system, bodies.get(name)!, name, {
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
    // Aucune position du monde : à 43 UA la simple précision les fausse d'un demi-rayon d'Hauméa.
    expect(onRing.fragmentShader).toContain('normalize( vViewPosition )');
    expect(onRing.fragmentShader).not.toMatch(/vRingWorldPos[^;]*uDense/);
    expect(onGlobe.vertexShader).toContain('vDenseLocal = transformed');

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

  it('l’ombre du globe est celle de son ellipsoïde, dans le sens où il est tourné', async () => {
    const obj = make('haumea');
    const { a, b, c } = obj.figure!;
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
    await load(obj);
    const ring = layer(obj, 'ring');
    const uniforms = compile(ring).uniforms;
    const sun = new THREE.Vector3(3, 2, 1);
    for (const turn of [0, 0.7]) {
      obj.setSurfaceRotation(turn);
      obj.group.updateMatrixWorld(true);
      obj.update(0, sun, true);
      const toSphere = uniforms['uDenseToSphere']!.value as THREE.Matrix3;
      // Les bouts des trois axes du globe, lus dans le repère de l'anneau, tombent sur la sphère de rayon 1.
      const surface = layer(obj, 'surface');
      const toRing = ring
        .getWorldQuaternion(new THREE.Quaternion())
        .invert()
        .multiply(surface.getWorldQuaternion(new THREE.Quaternion()));
      for (const tip of [
        new THREE.Vector3(a, 0, 0),
        new THREE.Vector3(0, c, 0),
        new THREE.Vector3(0, 0, b),
      ])
        expect(
          tip.applyQuaternion(toRing).applyMatrix3(toSphere).length()
        ).toBeCloseTo(1, 6);
      // Le même Soleil dans les deux repères : même hauteur au-dessus du plan.
      const onRing = uniforms['uDenseSun']!.value as THREE.Vector3;
      const globe = compile(surface).uniforms;
      expect(
        (globe['uDenseGlobeSun']!.value as THREE.Vector3).dot(
          globe['uDenseGlobeNormal']!.value as THREE.Vector3
        )
      ).toBeCloseTo(onRing.z, 6);
      expect(Math.abs(onRing.z)).toBeGreaterThan(0.01);
    }
    obj.dispose();
  });

  it('un corps sans texture charge son anneau à l’approche seulement', async () => {
    const obj = make('haumea');
    const ring = layer(obj, 'ring');
    obj.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    const radius = bodies.get('haumea')!.radius;
    camera.position.set(0, 0, 300 * radius);
    await obj.updateLODTextures(camera);
    await Promise.resolve();
    expect(
      (obj as unknown as { _proceduralRingPending?: unknown })
        ._proceduralRingPending
    ).toBeUndefined();
    camera.position.set(0, 0, 200 * radius);
    await obj.updateLODTextures(camera);
    await vi.waitFor(() => expect(ring.visible).toBe(true));
    obj.dispose();
  });

  it('la vue assistée éclaire l’anneau du gain annoncé, et le rend à sa clarté', async () => {
    const obj = make('haumea');
    expect(obj.denseRing).toBeUndefined();
    await load(obj);
    const light = compile(layer(obj, 'ring')).uniforms['uDenseSunLight']!
      .value as THREE.Vector3;
    const real = light.clone();
    obj.denseRing!.setAssisted(true);
    expect(light.length() / real.length()).toBeCloseTo(
      obj.denseRing!.assistedGain,
      6
    );
    obj.denseRing!.setAssisted(false);
    expect(light.equals(real)).toBe(true);
    obj.dispose();
  });

  it('l’anneau d’Adams, large de 15 km, tient dans le polygone qui porte le disque de Neptune', () => {
    const obj = make('neptune');
    const { outerRadius, thetaSegments } = (
      layer(obj, 'ring').geometry as THREE.RingGeometry
    ).parameters;
    const { planetRadiusKm, bands } = RING_STRUCTURES['neptune']!;
    const kmPerUnit = planetRadiusKm / bodies.get('neptune')!.radius;
    expect(
      outerRadius * kmPerUnit * Math.cos(Math.PI / thetaSegments)
    ).toBeGreaterThan(bands.at(-1)!.outerKm);
    obj.dispose();
  });

  it('Neptune : les arcs tournent avec la date, et n’existent pas avant leur découverte', async () => {
    const obj = make('neptune');
    await load(obj);
    const arcs = compile(layer(obj, 'ring')).uniforms['uDenseArcs']!
      .value as THREE.Vector4[];
    const at = (iso: string): THREE.Vector4[] => {
      obj.denseRing!.setDate(new Date(iso));
      obj.denseRing!.update();
      return arcs.map((arc) => arc.clone());
    };
    const noon = at('2026-12-29T12:00:00Z');
    const later = at('2026-12-29T13:00:00Z');
    const angle = (a: THREE.Vector4, b: THREE.Vector4): number =>
      THREE.MathUtils.radToDeg(Math.acos(a.x * b.x + a.y * b.y));
    expect(noon).toHaveLength(2);
    expect(angle(noon[0]!, later[0]!)).toBeCloseTo(820.11178 / 24, 2);
    expect(angle(noon[0]!, noon[1]!)).toBeCloseTo(10.7, 3);
    expect(noon.every((arc) => arc.z < 1)).toBe(true);
    // Un cosinus plus grand que 1 : aucun point de l'anneau n'y est.
    expect(at('1980-01-01T00:00:00Z').every((arc) => arc.z > 1)).toBe(true);
    obj.dispose();
  });

  it('ajoute la lumière d’un anneau presque transparent au lieu de la multiplier par son opacité', async () => {
    for (const [name, faint] of [
      ['haumea', false],
      ['quaoar', true],
      ['neptune', true],
    ] as const) {
      const obj = make(name);
      await load(obj);
      const ring = layer(obj, 'ring');
      const { depthScale = 1 } = measuredRing(name).profile;
      expect(obj.denseRing!.faint, name).toBe(faint);
      expect(depthScale > 1, name).toBe(faint);
      expect(compile(ring).uniforms['uDenseDepthScale']!.value).toBe(
        depthScale
      );
      const { blending, blendSrc, blendDst } =
        ring.material as THREE.MeshStandardMaterial;
      expect(blending === THREE.CustomBlending, name).toBe(faint);
      if (faint)
        expect([blendSrc, blendDst]).toEqual([
          THREE.OneFactor,
          THREE.OneMinusSrcAlphaFactor,
        ]);
      obj.dispose();
    }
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
