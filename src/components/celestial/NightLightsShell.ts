/**
 * LA TERRE LA NUIT, UNE PÉRIODE APRÈS L'AUTRE (lot 84) : terres et mers très sombres, et la lumière des villes par-dessus. Deux cartes à la fois,
 * fondues l'une dans l'autre, ou comparées : ce qui s'est allumé, ce qui s'est éteint. Une case fait 9 km.
 */
import * as THREE from 'three';
import { createInkShell } from './inkShell';
import type { DustWorld } from './MarsDust';

/** La hauteur de la carte, en rayons. */
export const NIGHT_LIGHTS_LIFT = 0.01;
/** Ce qui s'allume, ce qui s'éteint, ce qui n'a pas changé. */
export const CHANGE_INKS = {
  lit: '#ffc23d',
  out: '#59c2e6',
  same: '#737a86',
} as const;
/** La lumière d'abord, de 0 à 1 ; la comparaison ensuite, de 2 (éteint) à 4 (allumé) ; et ce qui n'a pas bougé reste gris. */
const STOPS = [
  [0, '#050a16'],
  [0.06, '#182233'],
  [0.3, '#8a5418'],
  [0.55, '#ffb13a'],
  [1, '#fff7dc'],
  [2, CHANGE_INKS.out],
  [3, '#182233'],
  [4, CHANGE_INKS.lit],
  [5, CHANGE_INKS.same],
] as const;

export class NightLightsShell {
  readonly mesh: THREE.Mesh;
  private readonly _sea: { value: THREE.Texture | null } = { value: null };
  private readonly _from: { value: THREE.Texture | null } = { value: null };
  private readonly _to: { value: THREE.Texture | null } = { value: null };
  private readonly _blend = { value: 0 };
  private readonly _change = { value: 0 };

  constructor(
    world: DustWorld,
    { north, south }: { north: number; south: number },
    order: number
  ) {
    this.mesh = createInkShell(world, {
      name: 'night_lights',
      height: 1 + NIGHT_LIGHTS_LIFT,
      order,
      veil: 1,
      stops: STOPS,
      uniforms: {
        uSea: this._sea,
        uFromMap: this._from,
        uToMap: this._to,
        uBlend: this._blend,
        uChange: this._change,
      },
      pars: `uniform sampler2D uSea;
uniform sampler2D uFromMap;
uniform sampler2D uToMap;
uniform float uBlend;
uniform float uChange;`,
      amount: `// Une comparaison se lit un peu plus large : d'une case à l'autre, la lumière tremble d'une année à la suivante.
vec2 spot = vec2( vInkAt.x, ( ${north.toFixed(1)} - ( vInkAt.y * 180.0 - 90.0 ) ) / ${(north - south).toFixed(6)} );
float inside = step( 0.0, spot.y ) * step( spot.y, 1.0 );
float before = texture2D( uFromMap, spot, uChange * 1.2 ).r * inside;
float after = texture2D( uToMap, spot, uChange * 1.2 ).r * inside;
float ground = 0.06 * ( 1.0 - smoothstep( 0.35, 0.65, texture2D( uSea, vInkAt ).r ) );
float light = mix( before, after, uBlend );
float lit = ground + ( 1.0 - ground ) * smoothstep( 0.02, 1.0, light );
float most = max( before, after );
float share = ( after * after - before * before ) / max( most * most, 0.0001 );
float moved = sign( share ) * smoothstep( 0.05, 0.5, abs( share ) ) * smoothstep( 0.05, 0.3, most );
float amount = uChange < 0.5 ? lit : abs( moved ) > 0.0 ? 3.0 + moved : ground;`,
      // Éclairé avant comme après, sans grand changement : gris, d'autant plus clair que la lumière est forte.
      over: `float steady = uChange * smoothstep( 0.08, 0.5, min( before, after ) ) * ( 1.0 - abs( moved ) );
diffuseColor.rgb = mix( diffuseColor.rgb, uInks[8], steady );`,
    });
  }

  /** La carte des mers de la Terre, au palier qu'elle a chargé. */
  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** Deux périodes fondues, ou comparées. */
  setLights(
    from: THREE.Texture,
    to: THREE.Texture,
    blend: number,
    change: boolean
  ): void {
    this._from.value = from;
    this._to.value = to;
    this._blend.value = blend;
    this._change.value = change ? 1 : 0;
  }
}
