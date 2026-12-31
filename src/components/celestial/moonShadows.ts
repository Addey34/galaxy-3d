/**
 * L'OMBRE DES LUNES SUR LEUR PLANÈTE, par fragment (lot 34). Morceau chargé avec les blocs de la fiche, chaîné sur le matériau de la
 * surface au premier regard. Le calcul est celui de `core/moonShadows`, dans le repère de la planète et en rayons de celle-ci.
 *
 * Il sert dans les DEUX modes : la direction et la distance vraies de la lune viennent des éphémérides, jamais des positions
 * comprimées de l'Éducatif. L'ombre tombe donc au même endroit et à la même heure dans l'un et dans l'autre.
 *
 * La Terre et la Lune ont le leur (`eclipseShadow`, `config/layerConfig`), avec la lumière cuivrée d'une atmosphère. Une planète dont
 * le sol arrive par carreaux (Mars) n'en a pas : l'ombre de Phobos n'y est qu'une pénombre, et les carreaux ne la recevraient pas.
 */
import * as THREE from 'three';
import {
  chainOnBeforeCompile,
  ECLIPSE_OCCLUSION_GLSL,
} from '@/config/layerConfig';
import { MAX_MOON_SHADOWS, type ShadowMoon } from '@/core/moonShadows';

const VERTEX_GLSL = `#include <project_vertex>
	vFromPlanet = mat3( modelMatrix ) * transformed * uMoonShadowScale;`;

const FRAGMENT_GLSL = `
varying vec3 vFromPlanet;
uniform vec4 uMoonShadows[ ${MAX_MOON_SHADOWS} ];
uniform vec3 uMoonShadowSun;
uniform float uMoonShadowSunAngle;
float sunlightThroughMoons() {
  float light = 1.0;
  for ( int i = 0; i < ${MAX_MOON_SHADOWS}; i ++ ) {
    vec4 moon = uMoonShadows[ i ];
    if ( moon.w <= 0.0 ) break;
    vec3 toMoon = moon.xyz - vFromPlanet;
    float along = dot( toMoon, uMoonShadowSun );
    float across = length( toMoon - along * uMoonShadowSun );
    if ( along > 0.0 ) light *= 1.0 - eclipseOcclusionFraction( along * uMoonShadowSunAngle, moon.w, across );
  }
  return light;
}`;

const LIT = 'vec3 outgoingLight = totalDiffuse *';

/** Remplace, ou le dit : un `replace` sans effet laisserait une planète sans ombre et sans message. */
function patch(source: string, from: string, to: string): string {
  if (!source.includes(from))
    throw new Error(`ombre des lunes : « ${from} » introuvable`);
  return source.replace(from, to);
}

/** L'ombre des lunes posée sur UNE surface. */
export class MoonShadows {
  private readonly _uniforms = {
    uMoonShadows: {
      value: Array.from(
        { length: MAX_MOON_SHADOWS },
        () => new THREE.Vector4()
      ),
    },
    uMoonShadowSun: { value: new THREE.Vector3(1, 0, 0) },
    uMoonShadowSunAngle: { value: 0 },
    uMoonShadowScale: { value: 1 },
  };
  private readonly _axis = new THREE.Vector3();

  constructor(
    private readonly _surface: THREE.Mesh,
    /** Rayon équatorial de la géométrie, en unités locales. */
    private readonly _radius: number
  ) {
    const material = _surface.material as THREE.MeshStandardMaterial;
    const key = material.customProgramCacheKey.bind(material);
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, this._uniforms);
      shader.vertexShader = patch(
        patch(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nvarying vec3 vFromPlanet;\nuniform float uMoonShadowScale;'
        ),
        '#include <project_vertex>',
        VERTEX_GLSL
      );
      shader.fragmentShader = patch(
        patch(
          shader.fragmentShader,
          '#include <common>',
          `#include <common>\n${ECLIPSE_OCCLUSION_GLSL}${FRAGMENT_GLSL}`
        ),
        LIT,
        `${LIT} sunlightThroughMoons() *`
      );
    });
    material.customProgramCacheKey = () => `${key()}|moon-shadows`;
    material.needsUpdate = true;
  }

  /** `toSun` : direction du Soleil, axes de la scène. `moons` : au plus `MAX_MOON_SHADOWS`, en rayons de la planète. */
  update(
    toSun: THREE.Vector3,
    sunAngle: number,
    moons: readonly ShadowMoon[]
  ): void {
    const u = this._uniforms;
    u.uMoonShadowSun.value.copy(toSun);
    u.uMoonShadowSunAngle.value = sunAngle;
    // Le rayon À L'ÉCRAN : il change avec le mode et pendant le passage de l'un à l'autre.
    this._axis.setFromMatrixColumn(this._surface.matrixWorld, 0);
    u.uMoonShadowScale.value = 1 / (this._axis.length() * this._radius);
    u.uMoonShadows.value.forEach((slot, i) => {
      const moon = moons[i];
      if (moon) slot.set(moon.x, moon.y, moon.z, moon.radius);
      else slot.set(0, 0, 0, 0);
    });
  }
}
