/**
 * LA BANQUISE D'UN MOIS, AUX DEUX PÔLES (lot 75) : la glace en blanc, et le bord qu'elle avait la première année. Ses mailles font 25 km ; la côte,
 * elle, vient de la carte des mers de la Terre, bien plus fine.
 */
import * as THREE from 'three';
import {
  CELL_KM,
  HUGHES,
  ICE_POLES,
  landPicture,
  type IcePole,
  type SeaIce,
} from '@/core/seaIce';
import { createInkShell, measureTexture } from './inkShell';
import type { DustWorld } from './MarsDust';

export class SeaIceShell {
  readonly mesh: THREE.Mesh;
  private readonly _maps: Record<IcePole, THREE.DataTexture>;
  private readonly _sea: { value: THREE.Texture | null } = { value: null };
  private readonly _edge = { value: 0 };

  constructor(world: DustWorld, ice: SeaIce, order: number) {
    const { file } = ice;
    const mapOf = (pole: IcePole): THREE.DataTexture => {
      const { columns, rows } = file.poles[pole];
      const map = measureTexture(
        new THREE.DataTexture(
          new Uint8Array(columns * rows * 4),
          columns,
          rows,
          THREE.RGBAFormat
        )
      );
      map.wrapS = THREE.ClampToEdgeWrapping;
      return map;
    };
    this._maps = { north: mapOf('north'), south: mapOf('south') };
    for (const pole of ICE_POLES) {
      const data = this._maps[pole].image.data as Uint8Array;
      landPicture(ice, pole).forEach((value, i) => (data[i * 4 + 2] = value));
    }
    const grid = (pole: IcePole): string => {
      const { columns, rows, x, y } = file.poles[pole];
      return `vec4( ${[x, y, columns * CELL_KM, rows * CELL_KM].map((v) => v.toFixed(1)).join(', ')} )`;
    };
    this.mesh = createInkShell(world, {
      name: 'sea_ice',
      height: 1.012,
      order,
      veil: 0.96,
      // Quatre encres plutôt qu'une échelle : le bord d'autrefois, la glace, la mer et la terre.
      stops: [
        [0, '#ff6a13'],
        [1, '#eff7fc'],
        [2, '#0d3557'],
        [3, '#66716a'],
      ],
      uniforms: {
        uNorth: { value: this._maps.north },
        uSouth: { value: this._maps.south },
        uSea: this._sea,
        uEdge: this._edge,
      },
      pars: `uniform sampler2D uNorth;
uniform sampler2D uSouth;
uniform sampler2D uSea;
uniform float uEdge;
const float E = ${HUGHES.flattening};
// La carte stéréographique du NSIDC, d'après la direction du point : la grille d'une sphère se pince au pôle, pas elle.
vec2 iceAt( vec3 way, float side ) {
  float s = abs( way.y );
  float skew = pow( ( 1.0 - E * s ) / ( 1.0 + E * s ), E * 0.5 );
  float flat_ = length( way.xz );
  float rho = ${HUGHES.scaleKm.toFixed(1)} * flat_ / ( 1.0 + s ) / skew;
  vec2 lon = vec2( way.x, - way.z ) / max( flat_, 1e-6 );
  if ( side < 0.0 ) {
    vec2 at = rho * vec2( lon.y, lon.x );
    vec4 g = ${grid('south')};
    return vec2( at.x - g.x, g.y - at.y ) / g.zw;
  }
  // Le méridien de 45° ouest pointe vers le bas.
  vec2 turned = vec2( lon.x - lon.y, lon.y + lon.x ) * 0.70710678;
  vec2 at = rho * vec2( turned.y, - turned.x );
  vec4 g = ${grid('north')};
  return vec2( at.x - g.x, g.y - at.y ) / g.zw;
}`,
      amount: `vec3 way = normalize( vInkDir );
if ( abs( way.y ) < 0.5 ) discard;
vec2 cell = iceAt( way, way.y );
vec3 seen = way.y > 0.0 ? texture2D( uNorth, cell ).rgb : texture2D( uSouth, cell ).rgb;
vec3 soft = max( fwidth( seen ), 1e-4 );
float inside = step( 0.0, min( min( cell.x, cell.y ), min( 1.0 - cell.x, 1.0 - cell.y ) ) );
float ice = smoothstep( 0.5 - soft.x * 0.7, 0.5 + soft.x * 0.7, seen.r );
float edge = uEdge * ( 1.0 - smoothstep( 1.0, 2.0, abs( seen.g - 0.5 ) / soft.y ) );
float water = smoothstep( 0.35, 0.65, texture2D( uSea, vInkAt ).r )
  * ( 1.0 - smoothstep( 0.5 - soft.b, 0.5 + soft.b, seen.b ) );
float cover = max( ice, edge ) * water * inside;
float amount = 0.0;`,
      // Un fond de carte sous la glace : l'hiver, le pôle est dans la nuit et on ne verrait ni terres ni mers autour.
      over: `vec3 ground = mix( uInks[3], uInks[2], water );
diffuseColor.rgb = mix( ground, mix( uInks[1], uInks[0], edge ), cover );
diffuseColor.a *= max( cover, 0.9 * smoothstep( 0.5, 0.72, abs( way.y ) ) );`,
    });
  }

  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** La glace du mois, et celle d'autrefois dont on ne trace que le bord ; `null` : pas de trait. */
  setPicture(pole: IcePole, now: Uint8Array, before: Uint8Array | null): void {
    const map = this._maps[pole];
    const data = map.image.data as Uint8Array;
    now.forEach((value, i) => {
      data[i * 4] = value;
      data[i * 4 + 1] = before?.[i] ?? 0;
    });
    map.needsUpdate = true;
    this._edge.value = before ? 1 : 0;
  }
}
