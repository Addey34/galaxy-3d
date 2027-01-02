/**
 * LA TERRE PLUS CHAUDE OU PLUS FROIDE QUE D'HABITUDE (lot 74), année par année, avec le passage de l'une à l'autre. Une maille sans mesure laisse
 * voir la Terre.
 */
import * as THREE from 'three';
import { WARMTH_INKS, type Warming } from '@/core/warming';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

export class WarmingShell {
  readonly mesh: THREE.Mesh;
  private readonly _year = { value: 0 };
  private readonly _sea: { value: THREE.Texture | null } = { value: null };

  constructor(world: DustWorld, { file, years }: Warming, order: number) {
    // Deux octets par maille : la valeur, et si elle est mesurée. Le lissage ne mêle ainsi jamais un trou à ses voisines.
    const pairs = new Uint8Array(years.length * 2);
    years.forEach((byte, i) => {
      pairs[i * 2] = byte;
      pairs[i * 2 + 1] = byte ? 255 : 0;
    });
    const map = measureTexture(
      new THREE.DataArrayTexture(
        pairs,
        file.columns,
        file.rows,
        file.globe.length
      )
    );
    map.format = THREE.RGFormat;
    this.mesh = createInkShell(world, {
      name: 'warming',
      height: 1.015,
      order,
      veil: 0.84,
      stops: WARMTH_INKS,
      uniforms: {
        uMap: { value: map },
        uYear: this._year,
        uSea: this._sea,
      },
      pars: `uniform highp sampler2DArray uMap;
uniform float uYear;
uniform sampler2D uSea;`,
      amount: `float before = floor( uYear );
vec2 seen = mix( texture( uMap, vec3( vInkAt, before ) ).rg, texture( uMap, vec3( vInkAt, before + 1.0 ) ).rg, uYear - before );
if ( seen.g < 0.5 ) discard;
float amount = ( seen.r / seen.g * 255.0 - ${file.zero.toFixed(1)} ) / 10.0;`,
      // Le trait des côtes, là où la carte des mers passe de la terre à l'eau : sans lui, on ne sait pas où on regarde.
      over: `float sea = texture2D( uSea, vInkAt ).r;
float coast = 1.0 - smoothstep( 0.4, 1.3, abs( sea - 0.5 ) / max( fwidth( sea ), 1e-4 ) );
diffuseColor.rgb *= 1.0 - 0.72 * coast;`,
    });
  }

  /** La carte des mers de la Terre, au palier qu'elle a chargé ; `null` : pas de côtes. */
  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** Combien d'années après la première ; une fraction passe de l'une à l'autre. */
  setYear(since: number): void {
    this._year.value = since;
  }
}
