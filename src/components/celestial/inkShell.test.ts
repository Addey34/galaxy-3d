/** Une carte presque opaque cache le halo des villes ; une carte à travers laquelle on voit le sol ne le fait pas. */
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { isGlowOccluder } from '@/components/systems/glowSelection';
import { createInkShell } from './inkShell';
import type { DustWorld } from './MarsDust';

const shell = (veil: number): THREE.Mesh =>
  createInkShell(
    {
      layerRadius: 1,
      figure: null,
      adoptOverlayMaterial: () => undefined,
      attachSpinningChild: () => undefined,
    } as unknown as DustWorld,
    {
      name: 'essai',
      height: 1.01,
      order: 40,
      veil,
      stops: [
        [0, '#000000'],
        [1, '#ffffff'],
      ],
      uniforms: {},
      pars: '',
      amount: 'float amount = 0.0;',
    }
  );

describe('une carte posée sur un globe', () => {
  it('cache le halo des villes quand elle est opaque', () => {
    expect(isGlowOccluder(shell(1))).toBe(true);
  });

  it('le laisse quand on voit le sol à travers', () => {
    expect(isGlowOccluder(shell(0.72))).toBe(false);
  });
});
