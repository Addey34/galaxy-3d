import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RENDER_SETTINGS } from '@/config/engine';
import { beforeFilmic, filmic } from './filmicInk';
import { HEAT_INKS } from './moonHeat';

describe('la couleur à donner pour en voir une autre', () => {
  it('reste la courbe du rendu', () => {
    expect(RENDER_SETTINGS.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    for (const number of [
      '0.59719',
      '1.60475',
      '0.0245786',
      '0.238081',
      '/ 0.6',
    ])
      expect(chunk).toContain(number);
  });

  it('rend les couleurs de la légende, à un écart que l’œil ne voit guère', () => {
    for (const exposure of [0.7, 1, 1.4])
      for (const [, ink] of HEAT_INKS) {
        const wanted = new THREE.Color(ink);
        const seen = filmic(beforeFilmic(wanted, exposure), exposure);
        const gap = Math.max(
          ...(['r', 'g', 'b'] as const).map((band) =>
            Math.abs(
              THREE.MathUtils.clamp(seen[band], 0, 1) ** (1 / 2.2) -
                wanted[band] ** (1 / 2.2)
            )
          )
        );
        expect(gap, `${ink} à ${exposure}`).toBeLessThan(0.06);
      }
  });
});
