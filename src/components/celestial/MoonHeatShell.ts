/**
 * LA TEMPÉRATURE DU SOL DE LA LUNE (lot 73). L'heure de chaque point se calcule dans l'ombreur d'après la longitude où le Soleil est au zénith :
 * la carte suit donc la scène à chaque image, sans rien recharger.
 */
import * as THREE from 'three';
import { HEAT_INKS, type MoonHeat } from '@/core/moonHeat';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

export class MoonHeatShell {
  readonly mesh: THREE.Mesh;
  private readonly _sunLon = { value: 0 };

  constructor(
    world: DustWorld,
    { file, hours, ground }: MoonHeat,
    order: number
  ) {
    const mean = measureTexture(
      new THREE.DataTexture(
        Uint16Array.from(hours, (tenths) =>
          THREE.DataUtils.toHalfFloat(tenths / 10)
        ),
        file.quarters,
        file.rows,
        THREE.RedFormat,
        THREE.HalfFloatType
      )
    );
    const gap = measureTexture(
      new THREE.DataArrayTexture(
        // `DataArrayTexture` veut un tampon à elle.
        new Uint8Array(ground),
        file.columns,
        file.rows,
        file.steps
      )
    );
    gap.format = THREE.RedFormat;
    this.mesh = createInkShell(world, {
      name: 'moon_heat',
      // Au-dessus des plus hauts reliefs (10,8 km sur 1 737).
      height: 1.008,
      order,
      veil: 0.9,
      stops: HEAT_INKS,
      uniforms: {
        uMean: { value: mean },
        uGap: { value: gap },
        uSunLon: this._sunLon,
      },
      pars: `uniform sampler2D uMean;
uniform highp sampler2DArray uGap;
uniform float uSunLon;
const float STEPS = ${file.steps.toFixed(1)};
float gapAt( float step ) {
  return texture( uGap, vec3( vInkAt, mod( step, STEPS ) ) ).r * 255.0 - ${file.zero.toFixed(1)};
}`,
      amount: `float day = fract( vInkAt.x - uSunLon / 360.0 );
float at = day * STEPS - 0.5;
float before = floor( at );
float amount = texture2D( uMean, vec2( day, vInkAt.y ) ).r
  + mix( gapAt( before ), gapAt( before + 1.0 ), at - before );`,
    });
  }

  /** La longitude EST où le Soleil est au zénith. */
  setSun(longitudeDeg: number): void {
    this._sunLon.value = longitudeDeg;
  }
}
