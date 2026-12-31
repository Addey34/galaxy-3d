import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CelestialObject from './CelestialObject';
import { TextureSystem } from '@/components/systems/TextureSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { APP_SETTINGS, TEXTURE_SETTINGS } from '@/config/engine';
import { flattenBodies } from '@/config/catalog';
import {
  GLOW_TEXEL_PIXELS,
  isGlowOccluder,
} from '@/components/systems/glowSelection';
import { LIGHT_SPHERE_PIXELS } from '@/core/apparentSize';

/** Ce qu'un corps dessine selon sa taille à l'écran (`core/apparentSize.ts`). */
let system: TextureSystem;
const bodies = flattenBodies({ bodies: CELESTIAL_CONFIG.bodies });
const create = (name: string): CelestialObject => {
  const object = new CelestialObject(system, bodies.get(name)!, name, {
    addUpdatable: () => {},
    removeUpdatable: () => {},
  } as unknown as AnimationSystem);
  object.group.userData['radius'] = 1;
  return object;
};
/** Le corps, vu avec ce diamètre en pixels. */
const at = (object: CelestialObject, pixels: number): void =>
  object.drawAtScale(500 * pixels, 1000);
const shown = (object: CelestialObject): boolean =>
  object.group.children.find((child) => child.name.endsWith('_tilt'))!.visible;
const triangles = (object: CelestialObject): number =>
  (object.group.getObjectByName(`${object.name}_surface`) as THREE.Mesh)
    .geometry.index!.count / 3;

beforeEach(() => {
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  system = TextureSystem.getInstance({
    basePath: TEXTURE_SETTINGS.basePath,
    defaultSettings: TEXTURE_SETTINGS.defaultSettings,
    bodies: CELESTIAL_CONFIG.bodies,
    performance: APP_SETTINGS.performance,
  });
});
afterEach(() => {
  system.dispose();
  vi.unstubAllGlobals();
});

describe('la taille à l’écran décide de ce qui est dessiné', () => {
  it('un monde hors de ses dates reste caché, quoi que disent la taille et le visiteur', () => {
    const object = create('mars');
    object.setPresent(false);
    expect(object.isNowhere()).toBe(true);
    at(object, 40);
    object.setVisible(true);
    expect(shown(object)).toBe(false);
    object.setPresent(true);
    expect(object.isNowhere()).toBe(false);
    expect(shown(object)).toBe(true);
  });

  it('un corps bien plus petit qu’un pixel disparaît, puis revient', () => {
    const mimas = create('mimas');
    at(mimas, 0.1);
    expect(shown(mimas)).toBe(false);
    at(mimas, 0.5);
    expect(shown(mimas)).toBe(true);
    mimas.dispose();
  });

  it('un corps que le visiteur a masqué le reste, quelle que soit sa taille', () => {
    const mimas = create('mimas');
    mimas.setVisible(false);
    at(mimas, 100);
    expect(shown(mimas)).toBe(false);
    at(mimas, 0.1);
    mimas.setVisible(true);
    expect(shown(mimas)).toBe(false);
    at(mimas, 100);
    expect(shown(mimas)).toBe(true);
    mimas.dispose();
  });

  it('les anneaux comptent dans la taille, et le Soleil n’est jamais retiré', () => {
    const saturn = create('saturn');
    at(saturn, 0.2);
    expect(shown(saturn)).toBe(true);
    saturn.dispose();
    const sun = create('sun');
    at(sun, 0.01);
    expect(shown(sun)).toBe(true);
    sun.dispose();
  });

  it('un petit disque prend la sphère légère, et rend la fine en grandissant', () => {
    const europa = create('europa');
    const full = triangles(europa);
    at(europa, LIGHT_SPHERE_PIXELS - 1);
    expect(triangles(europa)).toBeLessThan(full / 6);
    at(europa, LIGHT_SPHERE_PIXELS + 1);
    expect(triangles(europa)).toBe(full);
    europa.dispose();
  });

  it('un corps plus petit qu’un point de l’image du halo n’y cache rien', () => {
    const europa = create('europa');
    const surface = europa.group.getObjectByName('europa_surface')!;
    at(europa, GLOW_TEXEL_PIXELS - 0.1);
    expect(isGlowOccluder(surface)).toBe(false);
    expect(surface.layers.isEnabled(0)).toBe(true);
    at(europa, GLOW_TEXEL_PIXELS + 0.1);
    expect(isGlowOccluder(surface)).toBe(true);
    europa.dispose();
  });
});
