/**
 * LES FONDS DES OCÉANS SOUS UNE MER QUI BAISSE (lot 82) : une carte qui couvre la Terre, terres ombrées, fonds colorés par leur profondeur, et
 * l'eau qui reste. Une case fait 9 km.
 */
import * as THREE from 'three';
import { levelCode, type OceanFloorFile } from '@/core/oceanFloor';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

/** La hauteur de la carte, en rayons : ce qui se peint par-dessus s'y pose aussi. */
export const OCEAN_FLOOR_LIFT = 0.01;
/** Les fonds, par kilomètre de profondeur. */
export const FLOOR_INKS = [
  [0, '#d8c795'],
  [0.2, '#c6a970'],
  [2, '#9c7350'],
  [4, '#6d5160'],
  [6, '#4a3f66'],
  [11, '#1f1a3d'],
] as const;
/** La terre, l'eau peu profonde, l'eau profonde : rangées avant les fonds, pour passer par la même correction des couleurs. */
const OTHERS = [
  [-3, '#59694f'],
  [-2, '#3f93b5'],
  [-1, '#0b2c55'],
] as const;

export class OceanFloorShell {
  readonly mesh: THREE.Mesh;
  private readonly _level = { value: 0 };
  private readonly _code = { value: 0 };

  constructor(
    world: DustWorld,
    private readonly _file: OceanFloorFile,
    depth: Uint8Array,
    shade: Uint8Array,
    order: number
  ) {
    const { columns, rows, scaleM, flat } = _file;
    const pairs = new Uint8Array(depth.length * 2);
    depth.forEach((code, i) => {
      pairs[i * 2] = code;
      pairs[i * 2 + 1] = shade[i]!;
    });
    const map = measureTexture(
      new THREE.DataTexture(pairs, columns, rows, THREE.RGFormat)
    );
    // De loin, une ombre fine scintille sans ses réductions.
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    this.mesh = createInkShell(world, {
      name: 'ocean_floor',
      height: 1 + OCEAN_FLOOR_LIFT,
      order,
      veil: 1,
      stops: [...OTHERS, ...FLOOR_INKS],
      uniforms: {
        uFloor: { value: map },
        uLevel: this._level,
        uCode: this._code,
      },
      pars: 'uniform sampler2D uFloor;\nuniform float uLevel;\nuniform float uCode;',
      amount: `vec2 seen = texture2D( uFloor, vec2( vInkAt.x + ${(0.5 / columns).toFixed(8)}, 1.0 - vInkAt.y + ${(0.5 / rows).toFixed(8)} ) ).rg * 255.0;
float amount = pow( max( seen.r - 1.0, 0.0 ) / 254.0, 2.0 ) * ${(scaleM / 1000).toFixed(1)};`,
      over: `float light = seen.g / ${flat.toFixed(1)};
float soft = max( fwidth( seen.r ), 0.5 );
float wet = 1.0 - smoothstep( -soft, soft, uCode - seen.r ) * step( 0.001, uLevel );
vec3 water = mix( uInks[1], uInks[2], clamp( sqrt( max( amount - uLevel, 0.0 ) / 5.0 ), 0.0, 1.0 ) );
diffuseColor.rgb = mix( diffuseColor.rgb * pow( light, 1.5 ), water * mix( 1.0, light, 0.35 ), wet );
float land = 1.0 - smoothstep( 0.2, 1.0, seen.r );
diffuseColor.rgb = mix( diffuseColor.rgb, uInks[0] * pow( light, 1.3 ), land );
float shore = 1.0 - smoothstep( 0.6, 1.6, abs( seen.r - 0.6 ) / max( fwidth( seen.r ), 0.02 ) );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.93, 0.75 ), shore * 0.55 * step( 0.001, uLevel ) );`,
    });
  }

  /** Baisse la mer de tant de mètres. */
  setLevel(metres: number): void {
    this._level.value = metres / 1000;
    this._code.value = levelCode(this._file, metres);
  }
}
