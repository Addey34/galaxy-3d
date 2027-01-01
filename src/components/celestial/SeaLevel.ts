/**
 * LA MER À UN AUTRE NIVEAU POSÉE SUR LA TERRE (lot 70) : une coque transparente au-dessus du sol. Elle ne peint que ce qui change : les fonds
 * découverts, les terres noyées, les glaces d'il y a 20 000 ans, le roc sous les calottes fondues, et le trait des côtes d'aujourd'hui. Une
 * case fait 9 km : de près, elle s'efface.
 */
import * as THREE from 'three';
import {
  chainOnBeforeCompile,
  createShadowAwareStandardMaterial,
} from '@/config/layerConfig';
import { figureRadius } from '@/core/ellipsoid';
import type { DustWorld } from './MarsDust';

/** Au-dessus de la température (1,013), sous l'atmosphère (1,02). */
const SHELL = 1.015;
const NIGHT = 0.42;
/** Sous cette altitude, en part du rayon (environ 300 km), la coque laisse voir le sol d'aujourd'hui. */
const CLEAR_BELOW = 1.047;

export class SeaLevel {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly _sea = { value: 0 };
  private readonly _iceAge = { value: 0 };
  private readonly _melted = { value: 0 };
  private _close = false;

  constructor(
    world: DustWorld,
    options: {
      map: THREE.Texture;
      rows: number;
      columns: number;
      offset: number;
      renderOrder: number;
    }
  ) {
    const material = createShadowAwareStandardMaterial(
      {
        emissive: 0xffffff,
        emissiveIntensity: NIGHT,
        roughness: 1,
        metalness: 0,
        transparent: true,
        depthWrite: false,
        // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin : la carte avance plus que lui.
        polygonOffset: true,
        polygonOffsetFactor: -32,
        polygonOffsetUnits: -32,
      },
      { noSpecular: true }
    );
    material.name = 'sea_level';
    const { rows, columns } = options;
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, {
        uRelief: { value: options.map },
        uSea: this._sea,
        uIceAge: this._iceAge,
        uMelted: this._melted,
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSeaAt;')
        .replace(
          '#include <begin_vertex>',
          // Les cases sont centrées sur les méridiens et les pôles : une demi-case de décalage.
          `#include <begin_vertex>
vSeaAt = vec2( uv.x + ${(0.5 / columns).toFixed(8)}, ( uv.y * ${(rows - 1).toFixed(1)} + 0.5 ) / ${rows.toFixed(1)} );`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vSeaAt;
uniform sampler2D uRelief;
uniform float uSea;
uniform float uIceAge;
uniform float uMelted;`
        )
        .replace(
          '#include <map_fragment>',
          `vec3 relief = texture2D( uRelief, vSeaAt ).rgb * 255.0;
float ground = relief.r - ${options.offset.toFixed(1)};
float bed = relief.g - ${options.offset.toFixed(1)};
float soft = max( fwidth( ground ), 0.6 );
float underIce = smoothstep( 1.0, 3.5, relief.r - relief.g );
float bared = smoothstep( -soft, soft, ground - uSea ) * ( 1.0 - smoothstep( -soft, soft, ground ) ) * step( uSea, -0.5 );
float drowned = smoothstep( -soft, soft, ground ) * ( 1.0 - smoothstep( -soft, soft, ground - uSea ) ) * step( 0.5, uSea );
bared *= 1.0 - underIce;
drowned *= 1.0 - underIce;
vec3 sand = mix( vec3( 0.55, 0.42, 0.24 ), vec3( 0.25, 0.27, 0.11 ), smoothstep( -110.0, -5.0, ground ) );
vec3 water = mix( vec3( 0.02, 0.09, 0.2 ), vec3( 0.06, 0.3, 0.42 ), smoothstep( -60.0, 0.0, ground - uSea ) );
vec4 sea = vec4( sand, bared * 0.95 );
sea = mix( sea, vec4( water, 0.93 ), drowned );
float bedSoft = max( fwidth( bed ), 0.6 );
vec4 bare = vec4( mix( water * 0.8, vec3( 0.3, 0.24, 0.17 ), smoothstep( -bedSoft, bedSoft, bed - uSea ) ), 1.0 );
sea = mix( sea, bare, underIce * uMelted );
float ice = smoothstep( 110.0, 145.0, relief.b ) * uIceAge;
sea = mix( sea, vec4( 0.8, 0.87, 0.93, 0.94 ), ice );
float shore = ( 1.0 - smoothstep( 0.3, 1.1, abs( ground ) / max( fwidth( ground ), 0.01 ) ) ) * max( step( uSea, -0.5 ), step( 0.5, uSea ) );
shore *= 1.0 - underIce;
sea = mix( sea, vec4( 1.0, 0.93, 0.72, 0.9 ), shore * 0.65 );
diffuseColor = sea;
if ( diffuseColor.a < 0.01 ) discard;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance *= sea.rgb;'
        );
    });
    material.customProgramCacheKey = () => 'sea-level-v1';
    world.adoptOverlayMaterial(material);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material);
    this.mesh.name = 'sea_level';
    this.mesh.renderOrder = options.renderOrder;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    const axis = (x: number, y: number, z: number): number =>
      world.layerRadius *
      SHELL *
      (world.figure ? figureRadius(world.figure, x, y, z) : 1);
    this.mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
    world.attachSpinningChild(this.mesh);
  }

  /** Le niveau de la mer en mètres, et la part visible des glaces d'autrefois et du roc mis à nu. */
  set(metres: number, iceAge: number, melted: number): void {
    this._sea.value = metres;
    this._iceAge.value = iceAge;
    this._melted.value = melted;
  }

  private readonly _eye = new THREE.Vector3();
  /** Montre la coque, sauf de trop près. Rend ce qui est à l'écran. */
  show(wanted: boolean, camera: THREE.Camera): boolean {
    this.mesh.updateWorldMatrix(true, false);
    const radii =
      this.mesh
        .worldToLocal(this._eye.setFromMatrixPosition(camera.matrixWorld))
        .length() * SHELL;
    // Une marge, pour ne pas clignoter à la limite.
    this._close = radii < CLEAR_BELOW * (this._close ? 1.01 : 1);
    this.mesh.visible = wanted && !this._close;
    return this.mesh.visible;
  }
}
