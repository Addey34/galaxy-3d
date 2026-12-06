import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';

/**
 * CYCLE DE VIE DE LA TEXTURE D'ANNEAU PROCÉDURALE (GAL-PLANETARY-RINGS-001, finalisation).
 * Elle est créée hors du `TextureSystem` : l'objet en est PROPRIÉTAIRE. Une génération, réutilisée par chaque appel
 * du LOD, partagée par les appels simultanés, jetée si le corps est détruit avant sa création, libérée par `dispose`.
 */
const uranus = flattenBodies({ bodies: CELESTIAL_CONFIG.bodies }).get(
  'uranus'
)!;
let system: TextureSystem;
const make = (): CelestialObject =>
  new CelestialObject(system, uranus, 'uranus', {
    addUpdatable: () => {},
    removeUpdatable: () => {},
  } as unknown as AnimationSystem);
const load = (o: CelestialObject, d = 250): Promise<void> =>
  (
    o as unknown as { _loadRingTexture(d: number): Promise<void> }
  )._loadRingTexture(d);
const alphaOf = (o: CelestialObject): THREE.Texture | null =>
  (
    (o as unknown as { layers: Map<string, THREE.Mesh> }).layers.get('ring')!
      .material as THREE.MeshStandardMaterial
  ).alphaMap;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setTimeout(r, 0));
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

describe('texture d’anneau procédurale', () => {
  it('le maillage reste caché tant que sa carte manque, puis se montre', async () => {
    const obj = make();
    const mesh = (
      obj as unknown as { layers: Map<string, THREE.Mesh> }
    ).layers.get('ring')!;
    expect(mesh.visible).toBe(false);
    await load(obj);
    expect(mesh.visible).toBe(true);
    obj.dispose();
  });

  it('une seule texture pour tous les appels, simultanés ou répétés (LOD)', async () => {
    const obj = make();
    await Promise.all([load(obj), load(obj, 3), load(obj, 1)]);
    const first = alphaOf(obj);
    expect(first).toBeInstanceOf(THREE.DataTexture);
    for (const d of [250, 40, 2, 1.2, 250, 2]) await load(obj, d);
    expect(alphaOf(obj)).toBe(first);
  });

  it('dispose libère la texture ; deux objets ne partagent pas la leur', async () => {
    const a = make();
    const b = make();
    await load(a);
    await load(b);
    expect(alphaOf(a)).not.toBe(alphaOf(b));
    const spy = vi.spyOn(alphaOf(a)!, 'dispose');
    a.dispose();
    expect(spy).toHaveBeenCalledTimes(1);
    b.dispose();
  });

  it('un résultat tardif après dispose n’est pas posé ni retenu', async () => {
    const obj = make();
    const material = (
      obj as unknown as { layers: Map<string, THREE.Mesh> }
    ).layers.get('ring')!.material as THREE.MeshStandardMaterial;
    const pending = load(obj);
    obj.dispose();
    await pending;
    await flush();
    expect(material.alphaMap).toBeNull();
    expect(
      (obj as unknown as { _proceduralRing?: unknown })._proceduralRing
    ).toBeUndefined();
  });

  it('après un cycle complet de créations et destructions, aucune texture ne reste détenue', async () => {
    const owned: THREE.Texture[] = [];
    for (let i = 0; i < 6; i += 1) {
      const o = make();
      await load(o);
      await load(o, 2);
      owned.push(alphaOf(o)!);
      const disposed = vi.fn();
      owned[i]!.addEventListener('dispose', disposed);
      o.dispose();
      expect(disposed).toHaveBeenCalledTimes(1);
    }
    expect(new Set(owned).size).toBe(6);
  });
});
