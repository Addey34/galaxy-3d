/**
 * LA TEMPÉRATURE DU SOL DE LA LUNE (lot 73) : une coque qui ne dépend pas du Soleil, pour se lire de nuit comme de jour. L'heure de chaque
 * point se calcule dans l'ombreur d'après la longitude où le Soleil est au zénith : la carte suit donc la scène à chaque image, sans rien
 * recharger. Le sol reste visible dessous.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import { figureRadius } from '@/core/ellipsoid';
import { beforeFilmic } from '@/core/filmicInk';
import { HEAT_INKS, type MoonHeat } from '@/core/moonHeat';
import type { DustWorld } from './MarsDust';

/** Au-dessus des plus hauts reliefs (10,8 km sur 1 737). */
const SHELL = 1.008;
const VEIL = 0.9;

export class MoonHeatShell {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly _sunLon = { value: 0 };

  constructor(
    world: DustWorld,
    { file, hours, ground }: MoonHeat,
    renderOrder: number
  ) {
    const mean = new THREE.DataTexture(
      Uint16Array.from(hours, (tenths) =>
        THREE.DataUtils.toHalfFloat(tenths / 10)
      ),
      file.quarters,
      file.rows,
      THREE.RedFormat,
      THREE.HalfFloatType
    );
    const gap = new THREE.DataArrayTexture(
      // `DataArrayTexture` veut un tampon à elle.
      new Uint8Array(ground),
      file.columns,
      file.rows,
      file.steps
    );
    gap.format = THREE.RedFormat;
    for (const texture of [mean, gap]) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      texture.unpackAlignment = 1;
      texture.needsUpdate = true;
    }
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin : la carte avance plus que lui.
      polygonOffset: true,
      polygonOffsetFactor: -32,
      polygonOffsetUnits: -32,
    });
    material.name = 'moon_heat';
    const last = HEAT_INKS.length;
    const wanted = HEAT_INKS.map(([, ink]) => new THREE.Color(ink));
    const inks = { value: wanted };
    let exposure = 0;
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, {
        uMean: { value: mean },
        uGap: { value: gap },
        uSunLon: this._sunLon,
        uFrom: { value: HEAT_INKS.map(([kelvin]) => kelvin) },
        uInks: inks,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vHeatAt;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvHeatAt = uv;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vHeatAt;
uniform sampler2D uMean;
uniform highp sampler2DArray uGap;
uniform float uSunLon;
uniform float uFrom[${last}];
uniform vec3 uInks[${last}];
const float STEPS = ${file.steps.toFixed(1)};
float gapAt( float step ) {
  return texture( uGap, vec3( vHeatAt, mod( step, STEPS ) ) ).r * 255.0 - ${file.zero.toFixed(1)};
}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float day = fract( vHeatAt.x - uSunLon / 360.0 );
float at = day * STEPS - 0.5;
float before = floor( at );
float kelvin = texture2D( uMean, vec2( day, vHeatAt.y ) ).r
  + mix( gapAt( before ), gapAt( before + 1.0 ), at - before );
vec3 ink = uInks[0];
for ( int i = 1; i < ${last}; i++ )
  ink = mix( ink, uInks[i], clamp( ( kelvin - uFrom[i - 1] ) / ( uFrom[i] - uFrom[i - 1] ), 0.0, 1.0 ) );
diffuseColor = vec4( ink, ${VEIL.toFixed(2)} );`
        );
    });
    material.customProgramCacheKey = () => 'moon-heat-v1';
    world.adoptOverlayMaterial(material);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), material);
    this.mesh.name = 'moon_heat';
    this.mesh.renderOrder = renderOrder;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    // Le globe montre les couleurs de la légende, quel que soit le réglage de lumière.
    this.mesh.onBeforeRender = ({ toneMappingExposure }) => {
      if (toneMappingExposure === exposure) return;
      exposure = toneMappingExposure;
      inks.value = wanted.map((ink) => beforeFilmic(ink, exposure));
    };
    const axis = (x: number, y: number, z: number): number =>
      world.layerRadius *
      SHELL *
      (world.figure ? figureRadius(world.figure, x, y, z) : 1);
    this.mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
    world.attachSpinningChild(this.mesh);
  }

  /** La longitude EST où le Soleil est au zénith. */
  setSun(longitudeDeg: number): void {
    this._sunLon.value = longitudeDeg;
  }
}
