/**
 * LES ARBRES PERDUS DEPUIS 2001, PAR CAUSE (lot 87) : terres et mers très sombres, et une couleur par cause. Six parts lissées à la fois : de
 * loin, deux causes voisines se fondent, sans qu'une troisième apparaisse.
 */
import * as THREE from 'three';
import {
  FOREST_GROUPS,
  FOREST_INKS,
  type ForestGroup,
  paintForest,
} from '@/core/forestLoss';
import { createInkShell } from './inkShell';
import type { DustWorld } from './MarsDust';

/** La hauteur de la carte, en rayons. */
export const FOREST_LIFT = 0.01;

export interface ForestPixels {
  readonly columns: number;
  readonly rows: number;
  readonly bytes: Uint8Array;
  readonly levels: number;
  readonly north: number;
  readonly south: number;
}

export class ForestShell {
  readonly mesh: THREE.Mesh;
  private readonly _sea: { value: THREE.Texture | null } = { value: null };
  private readonly _main = { value: new THREE.Vector4(1, 1, 1, 1) };
  private readonly _other = { value: new THREE.Vector2(1, 1) };

  constructor(
    world: DustWorld,
    { columns, rows, bytes, levels, north, south }: ForestPixels,
    order: number
  ) {
    const { main, other } = paintForest(bytes, levels);
    const texture = (
      data: Uint8Array | Uint16Array,
      format: THREE.PixelFormat,
      type: THREE.TextureDataType
    ): THREE.DataTexture => {
      const map = new THREE.DataTexture(
        data as Uint8Array<ArrayBuffer>,
        columns,
        rows,
        format,
        type
      );
      map.wrapS = THREE.RepeatWrapping;
      map.magFilter = THREE.LinearFilter;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.anisotropy = 4;
      map.unpackAlignment = 2;
      map.needsUpdate = true;
      return map;
    };
    this.mesh = createInkShell(world, {
      name: 'forest_loss',
      height: 1 + FOREST_LIFT,
      order,
      veil: 1,
      stops: [
        [0, '#050a16'],
        [1, '#1c2733'],
        ...FOREST_GROUPS.map(
          (group, k) => [k + 2, FOREST_INKS[group]] as const
        ),
      ],
      uniforms: {
        uSea: this._sea,
        uMainMap: {
          value: texture(main, THREE.RGBAFormat, THREE.UnsignedShort4444Type),
        },
        uOtherMap: {
          value: texture(other, THREE.RGFormat, THREE.UnsignedByteType),
        },
        uMainOn: this._main,
        uOtherOn: this._other,
      },
      pars: `uniform sampler2D uSea;
uniform sampler2D uMainMap;
uniform sampler2D uOtherMap;
uniform vec4 uMainOn;
uniform vec2 uOtherOn;`,
      amount: `float amount = 1.0 - smoothstep( 0.35, 0.65, texture2D( uSea, vInkAt ).r );
vec2 spot = vec2( vInkAt.x, ( ${north.toFixed(1)} - ( vInkAt.y * 180.0 - 90.0 ) ) / ${(north - south).toFixed(1)} );
float inside = step( 0.0, spot.y ) * step( spot.y, 1.0 );
vec4 lost = texture2D( uMainMap, spot ) * uMainOn * inside;
vec2 lostOther = texture2D( uOtherMap, spot ).rg * uOtherOn * inside;`,
      over: `float lostAll = lost.r + lost.g + lost.b + lost.a + lostOther.x + lostOther.y;
vec3 lostInk = ( uInks[2] * lost.r + uInks[3] * lost.g + uInks[4] * lost.b + uInks[5] * lost.a + uInks[6] * lostOther.x + uInks[7] * lostOther.y ) / max( lostAll, 0.001 );
diffuseColor.rgb = mix( diffuseColor.rgb, lostInk, clamp( lostAll * 1.15, 0.0, 1.0 ) );`,
    });
  }

  /** La carte des mers de la Terre, au palier qu'elle a chargé. */
  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** Une seule cause, ou toutes. */
  setOnly(only: ForestGroup | null): void {
    const on = FOREST_GROUPS.map((group) =>
      only === null || only === group ? 1 : 0
    );
    this._main.value.set(on[0]!, on[1]!, on[2]!, on[3]!);
    this._other.value.set(on[4]!, on[5]!);
  }
}
