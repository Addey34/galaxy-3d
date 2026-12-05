import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';

/**
 * LA TEXTURE DE L'ANNEAU SUIT LA DERNIÈRE INTENTION (GAL-ENGINE-ADAPTIVE-002, finalisation).
 *
 * `_loadRingTexture` posait la texture arrivée sans regarder si un appel plus récent existait : le chargement
 * initial (lancé à la création) ou un palier LOD plus ancien, arrivé après le plus récent, l'écrasait. Chaque
 * requête est ici une promesse que le test résout dans l'ordre qu'il choisit.
 */
const config = CELESTIAL_CONFIG.bodies;
const saturn = flattenBodies({ bodies: config }).get('saturn')!;
type Req = {
  path: string;
  quality: string;
  resolve: (t: THREE.Texture) => void;
};
let reqs: Req[];
let system: TextureSystem;
/** Les requêtes de l'anneau seules (le corps demande aussi ses cartes de surface). */
const ringReqs = (): Req[] => reqs.filter((r) => /ring/i.test(r.path));
let release: ReturnType<typeof vi.fn>;

const ringMap = (o: CelestialObject): THREE.Texture | null =>
  (
    (o as unknown as { layers: Map<string, THREE.Mesh> }).layers.get('ring')!
      .material as THREE.MeshStandardMaterial
  ).map;
const tex = (): THREE.Texture => new THREE.Texture();
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

beforeEach(() => {
  reqs = [];
  system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: config,
    performance: APP_SETTINGS.performance,
  });
  vi.spyOn(system, 'loadTexture').mockImplementation(
    (path: string, quality: string) =>
      new Promise<THREE.Texture>((resolve) => {
        reqs.push({ path, quality: String(quality), resolve });
      })
  );
  release = vi.fn();
  vi.spyOn(system, 'releaseCachedTexture').mockImplementation(release as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  system.dispose();
});

const make = (): CelestialObject =>
  new CelestialObject(system, saturn, 'saturn', {
    addUpdatable: () => {},
  } as unknown as AnimationSystem);

describe('texture d’anneau : ordre d’arrivée inversé', () => {
  it('le chargement initial tardif n’écrase pas le palier plus récent', async () => {
    const obj = make();
    const load = (d: number): Promise<void> =>
      (
        obj as unknown as { _loadRingTexture(d: number): Promise<void> }
      )._loadRingTexture(d);
    const fine = tex();
    const coarse = tex();
    void load(1); // intention récente (près) : demandée APRÈS l'initiale
    expect(ringReqs().length).toBe(2);
    ringReqs()[1]!.resolve(fine);
    await settle();
    expect(ringMap(obj)).toBe(fine);
    ringReqs()[0]!.resolve(coarse); // l'initiale arrive en retard
    await settle();
    expect(ringMap(obj)).toBe(fine);
    // La périmée n'est libérée que par le prochain appel qui la connaît, jamais la texture posée.
    expect(release).not.toHaveBeenCalledWith(fine);
  });

  it('remplacer un anneau libère l’ancien une fois le nouveau posé', async () => {
    const obj = make();
    const first = tex();
    const second = tex();
    ringReqs()[0]!.resolve(first);
    await settle();
    void (
      obj as unknown as { _loadRingTexture(d: number): Promise<void> }
    )._loadRingTexture(1);
    ringReqs()[1]!.resolve(second);
    await settle();
    expect(ringMap(obj)).toBe(second);
    expect(release).toHaveBeenCalledWith(first);
  });
});
