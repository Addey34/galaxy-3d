/** LA PESANTEUR D'UN MONDE (lot 78), en couleurs sur son globe ; le relief se devine dessous. */
import * as THREE from 'three';
import { GRAVITY_INKS, gramsOf, type GravityMap } from '@/core/gravityMap';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

/** Au-dessus des plus hauts reliefs de chaque monde : Olympus Mons monte à 21 km sur 3 390. */
const HEIGHT = { moon: 1.008, mars: 1.008 } as const;

export class GravityShell {
  readonly mesh: THREE.Mesh;

  constructor(world: DustWorld, map: GravityMap, order: number) {
    const { file } = map;
    this.mesh = createInkShell(world, {
      name: `gravity_${map.world}`,
      height: HEIGHT[map.world],
      order,
      veil: 0.72,
      stops: GRAVITY_INKS[map.world],
      uniforms: {
        uMap: {
          value: measureTexture(
            new THREE.DataTexture(
              Uint16Array.from(map.bytes, (byte) =>
                THREE.DataUtils.toHalfFloat(gramsOf(file, byte))
              ),
              file.columns,
              file.rows,
              THREE.RedFormat,
              THREE.HalfFloatType
            )
          ),
        },
      },
      pars: 'uniform sampler2D uMap;',
      amount: 'float amount = texture2D( uMap, vInkAt ).r;',
    });
  }
}
