/**
 * L'OZONE AU-DESSUS DE LA TERRE (lot 86), une carte par an, avec le passage de l'une à l'autre, et le bord du trou tracé en blanc. Une case sans
 * mesure laisse voir la Terre.
 */
import * as THREE from 'three';
import { HOLE_DOBSON, OZONE_INKS, type Ozone } from '@/core/ozoneHole';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

export class OzoneShell {
  readonly mesh: THREE.Mesh;
  private readonly _maps = { value: new THREE.Vector3() };
  private readonly _sea: { value: THREE.Texture | null } = { value: null };

  constructor(world: DustWorld, { file, maps }: Ozone, order: number) {
    // Deux octets par case : la valeur, et si elle est mesurée. Le lissage ne mêle ainsi jamais un trou de mesure à ses voisines.
    const pairs = new Uint8Array(maps.length * 2);
    maps.forEach((byte, i) => {
      pairs[i * 2] = byte;
      pairs[i * 2 + 1] = byte ? 255 : 0;
    });
    const map = measureTexture(
      new THREE.DataArrayTexture(pairs, file.columns, file.rows, file.count)
    );
    map.format = THREE.RGFormat;
    this.mesh = createInkShell(world, {
      name: 'ozone',
      height: 1.015,
      order,
      veil: 0.84,
      stops: OZONE_INKS,
      uniforms: {
        uMap: { value: map },
        uMaps: this._maps,
        uSea: this._sea,
      },
      pars: `uniform highp sampler2DArray uMap;
uniform vec3 uMaps;
uniform sampler2D uSea;`,
      amount: `vec2 seen = mix( texture( uMap, vec3( vInkAt, uMaps.x ) ).rg, texture( uMap, vec3( vInkAt, uMaps.y ) ).rg, uMaps.z );
if ( seen.g < 0.5 ) discard;
float amount = seen.r / seen.g * 510.0;`,
      over: `float edge = 1.0 - smoothstep( 0.6, 1.8, abs( amount - ${HOLE_DOBSON.toFixed(1)} ) / max( fwidth( amount ), 1e-4 ) );
diffuseColor = mix( diffuseColor, vec4( 1.0 ), edge );
float sea = texture2D( uSea, vInkAt ).r;
float coast = 1.0 - smoothstep( 0.4, 1.3, abs( sea - 0.5 ) / max( fwidth( sea ), 1e-4 ) );
diffuseColor.rgb *= 1.0 - 0.72 * coast;`,
    });
  }

  /** La carte des mers de la Terre, au palier qu'elle a chargé ; `null` : pas de côtes. */
  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** D'une carte à une autre, et où l'on en est entre les deux. */
  setMaps(from: number, to: number, share: number): void {
    this._maps.value.set(from, to, share);
  }
}
