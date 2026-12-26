import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import means from '@/config/imaginedRelief.json';
import { ImaginedRelief, type PlainSurface } from './imaginedRelief';

/** Un monde en teinte unie, et des chargements que le test termine lui-même. */
function world() {
  const material = new THREE.MeshStandardMaterial({ color: 0xb3a99e });
  const pending: {
    done: (t: THREE.Texture) => void;
    fail: () => void;
  }[] = [];
  const released: THREE.Texture[] = [];
  const loadTexture = vi.fn(
    (_path: string, _quality: string) =>
      new Promise<THREE.Texture>((done, reject) => {
        pending.push({ done, fail: () => reject(new Error('404')) });
      })
  );
  const surface: PlainSurface = {
    material,
    textures: {
      loadTexture,
      releaseCachedTexture: (t) => void released.push(t),
    },
  };
  return { material, surface, pending, released, loadTexture };
}

describe('relief imaginé, à la demande', () => {
  it('garde en moyenne la teinte mesurée, et la rend à l’identique', async () => {
    const w = world();
    const tint = w.material.color.clone();
    const program = w.material.customProgramCacheKey();
    const relief = new ImaginedRelief();
    const shown = relief.show('makemake', w.surface);
    const image = new THREE.Texture();
    w.pending[0]!.done(image);
    expect(await shown).toBe(true);
    expect(w.loadTexture).toHaveBeenCalledWith(
      'makemake/makemake_surface',
      '2k'
    );
    expect(w.material.map).toBe(image);
    expect(relief.body).toBe('makemake');
    // La MÊME teinte partout, à la luminance du dessin près, dont la moyenne vaut `means.makemake`.
    expect(
      w.material.color
        .clone()
        .multiplyScalar(means.makemake)
        .getHex(THREE.LinearSRGBColorSpace)
    ).toBe(tint.getHex(THREE.LinearSRGBColorSpace));
    const shader = {
      fragmentShader: '#include <map_fragment>',
    } as THREE.WebGLProgramParametersWithUniforms;
    w.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = diffuse * dot');
    expect(w.material.customProgramCacheKey()).not.toBe(program);

    relief.clear();
    expect(w.material.map).toBeNull();
    expect(w.material.color.equals(tint)).toBe(true);
    expect(w.material.customProgramCacheKey()).toBe(program);
    expect(w.released).toEqual([image]);
    expect(relief.body).toBeNull();
  });

  it('jette une image arrivée après que le visiteur a changé d’avis', async () => {
    const w = world();
    const relief = new ImaginedRelief();
    const shown = relief.show('eris', w.surface);
    relief.clear();
    const image = new THREE.Texture();
    w.pending[0]!.done(image);
    expect(await shown).toBe(false);
    expect(w.material.map).toBeNull();
    expect(w.released).toEqual([image]);
  });

  it('redemandé pendant le chargement, ne libère pas l’image partagée', async () => {
    const w = world();
    const relief = new ImaginedRelief();
    const first = relief.show('eris', w.surface);
    relief.clear();
    const second = relief.show('eris', w.surface);
    const image = new THREE.Texture();
    for (const p of w.pending) p.done(image);
    expect(await second).toBe(true);
    await first;
    expect(w.released).toEqual([]);
    expect(w.material.map).toBe(image);
  });

  it('dit l’échec, et laisse la teinte en place ; un corps sans relief n’a rien à montrer', async () => {
    const w = world();
    const tint = w.material.color.clone();
    const relief = new ImaginedRelief();
    const shown = relief.show('haumea', w.surface);
    w.pending[0]!.fail();
    expect(await shown).toBe(false);
    expect(w.material.map).toBeNull();
    expect(w.material.color.equals(tint)).toBe(true);
    expect(await relief.show('mars', w.surface)).toBe(false);
    expect(w.loadTexture).toHaveBeenCalledTimes(1);
  });
});
