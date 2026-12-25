/**
 * Les anneaux de Saturne, rendus depuis des MESURES. Morceau chargé à la demande (import dynamique depuis
 * `CelestialObject`). Il se chaîne sur le matériau de `createRingMaterial` et sur celui de la surface :
 *
 *  - l'anneau : opacité mesurée par Voyager 2 (`ringProfileSaturn.json`), albédo calé sur Hubble (`ringPhotometry`),
 *    lumière de `core/denseRing` calculée à chaque fragment. La face éclairée est claire ; l'autre ne laisse passer que
 *    ce que l'anneau diffuse, donc B y devient sombre et la division de Cassini claire. L'ombre du globe est celle de
 *    l'ellipsoïde aplati, avec la pénombre du Soleil ;
 *  - le globe : l'ombre des anneaux, exp(-tau / mu0) là où le rayon vers le Soleil les traverse.
 *
 * Étalonnage : comme `dustRing`, I/F = 1 vaut intensité du Soleil / pi, multiplié ici par le rapport d'affichage du globe.
 */
import * as THREE from 'three';
import { LIGHTING_SETTINGS } from '@/config/engine';
import {
  chainOnBeforeCompile,
  getRingShadowUniforms,
} from '@/config/layerConfig';
import { measuredRing, type MeasuredRing } from '@/config/measuredRing';
import { GLOBE_DISPLAY_RATIO } from '@/config/ringPhotometry';
import {
  PHASE_EXPONENT,
  phaseNormalisation,
  profileSpan,
} from '@/core/denseRing';

/** Demi-angle sous lequel Saturne voit le Soleil (696 000 km à 9,58 UA) : largeur de la pénombre. */
const SUN_HALF_ANGLE = 696_000 / (9.58 * 149_597_871);

export interface DenseRing {
  /** À appeler à chaque image : l'orientation du plan de l'anneau. */
  update(): void;
  dispose(): void;
}

export interface DenseRingBody {
  ring: THREE.Mesh;
  surface: THREE.Mesh | undefined;
  /** Rayon de la géométrie : le rayon équatorial, en unités locales. */
  radius: number;
  radiusKm: number;
  /** Rayon équatorial sur rayon polaire : 1 pour une sphère. */
  flattening: number;
}

/** Albédo (rouge, vert, bleu) et transmission normale, un texel par pas du profil. */
export function denseRingTexels({
  profile,
  albedoAt,
}: MeasuredRing): Uint8Array {
  const { firstKm, stepKm, transmission } = profile;
  const out = new Uint8Array(transmission.length * 4);
  transmission.forEach((byte, i) => {
    const albedo = albedoAt(firstKm + i * stepKm);
    out[i * 4] = Math.round(255 * albedo[0]);
    out[i * 4 + 1] = Math.round(255 * albedo[1]);
    out[i * 4 + 2] = Math.round(255 * albedo[2]);
    out[i * 4 + 3] = byte;
  });
  return out;
}

const COMMON_GLSL = `
uniform sampler2D uDenseProfile;
uniform vec2 uDenseSpan;
uniform vec3 uDenseNormal;
// Albedo et transmission normale au rayon r (en rayons de la planete) ; hors du profil, rien.
vec4 denseRingAt( float r ) {
  float u = ( r - uDenseSpan.x ) / ( uDenseSpan.y - uDenseSpan.x );
  vec4 texel = texture2D( uDenseProfile, vec2( u, 0.5 ) );
  return ( u < 0.0 || u > 1.0 ) ? vec4( 0.0, 0.0, 0.0, 1.0 ) : texel;
}`;

const RING_LIGHT_GLSL = `{
  vec4 ringTexel = denseRingAt( length( vDenseLocal ) / uDenseRadius );
  float tau = - log( max( ringTexel.a, 0.0039 ) );
  vec3 toCam = normalize( cameraPosition - vRingWorldPos );
  float cosE = dot( toCam, uDenseNormal );
  float cosI = dot( uRingSunDir, uDenseNormal );
  float mu = max( abs( cosE ), 1e-3 );
  float mu0 = max( abs( cosI ), 1e-4 );
  float phase = acos( clamp( dot( uRingSunDir, toCam ), -1.0, 1.0 ) );
  float scattered = 0.25 * uDensePhase.x * pow( max( PI - phase, 0.0 ), uDensePhase.y );
  float geometric;
  if ( cosE * cosI > 0.0 ) {
    geometric = mu0 / ( mu + mu0 ) * ( 1.0 - exp( - tau * ( 1.0 / mu + 1.0 / mu0 ) ) );
  } else {
    float gap = mu - mu0;
    geometric = abs( gap ) < 1e-3
      ? tau / mu * exp( - tau / mu )
      : mu0 / gap * ( exp( - tau / mu ) - exp( - tau / mu0 ) );
  }
  float opacityToEye = 1.0 - exp( - tau / mu );
  // Ombre du globe APLATI : le pole est etire pour en refaire une sphere (le plan des anneaux ne bouge pas).
  vec3 p = ( vRingWorldPos - uRingPlanetCenter ) / uRingPlanetRadius;
  vec3 s = normalize( uRingSunDir + uDenseNormal * cosI * ( uDenseFlattening - 1.0 ) );
  float along = dot( p, s );
  float across = length( p - along * s );
  float blur = max( - along * ${SUN_HALF_ANGLE.toExponential(4)}, fwidth( across ) );
  float sunlit = along < 0.0 ? smoothstep( 1.0 - blur, 1.0 + blur, across ) : 1.0;
  // La fusion multiplie par l'opacite : on ecrit la luminance de la matiere, pas celle du melange.
  outgoingLight = uDenseSunLight * ringTexel.rgb * scattered * geometric * sunlit
    * uLightAttenuation / max( opacityToEye, 1e-4 );
  diffuseColor.a = opacityToEye;
}
#include <opaque_fragment>`;

const GLOBE_SHADOW_GLSL = `{
  vec3 p = ( vDenseWorld - uRingPlanetCenter ) / uRingPlanetRadius;
  float cosI = dot( uRingSunDir, uDenseNormal );
  float toPlane = - dot( p, uDenseNormal ) / ( abs( cosI ) < 1e-4 ? 1e-4 : cosI );
  if ( toPlane > 0.0 ) {
    float shade = pow( denseRingAt( length( p + toPlane * uRingSunDir ) ).a, 1.0 / max( abs( cosI ), 1e-4 ) );
    // Rien cote nuit : la planete y cache deja le Soleil, et l'eclairage de lecture doit rester uni.
    outgoingLight *= mix( 1.0, shade, smoothstep( - 0.3, 0.0, dot( normalize( p ), uRingSunDir ) ) );
  }
}
#include <opaque_fragment>`;

/** Remplace, ou échoue : un motif absent laisserait l'anneau d'avant sans rien dire. */
function patch(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`nuanceur sans « ${from} »`);
  return source.replace(from, to);
}

export function applyDenseRing(id: string, body: DenseRingBody): DenseRing {
  const measured = measuredRing(id);
  const { profile } = measured;
  const { innerKm, outerKm } = profileSpan(profile);
  const texture = new THREE.DataTexture(
    denseRingTexels(measured),
    profile.transmission.length,
    1,
    THREE.RGBAFormat
  );
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const material = body.ring.material as THREE.MeshStandardMaterial;
  const shadow = getRingShadowUniforms(material);
  if (!shadow) throw new Error('matériau sans ombre d’anneau');
  const normal = { value: new THREE.Vector3(0, 1, 0) };
  const shared = {
    uDenseProfile: { value: texture },
    uDenseSpan: {
      value: new THREE.Vector2(
        innerKm / body.radiusKm,
        outerKm / body.radiusKm
      ),
    },
    uDenseNormal: normal,
  };
  const reference =
    (LIGHTING_SETTINGS.sun.intensity / Math.PI) * GLOBE_DISPLAY_RATIO;
  const sun = new THREE.Color(LIGHTING_SETTINGS.sun.color);
  const own = {
    uDenseRadius: { value: body.radius },
    uDenseFlattening: { value: body.flattening },
    uDensePhase: {
      value: new THREE.Vector2(
        phaseNormalisation(PHASE_EXPONENT),
        PHASE_EXPONENT
      ),
    },
    uDenseSunLight: {
      value: new THREE.Vector3(sun.r, sun.g, sun.b).multiplyScalar(reference),
    },
  };

  chainOnBeforeCompile(material, (shader) => {
    Object.assign(shader.uniforms, shared, own);
    shader.vertexShader = patch(
      patch(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nvarying vec2 vDenseLocal;'
      ),
      '#include <project_vertex>',
      '#include <project_vertex>\n\tvDenseLocal = transformed.xy;'
    );
    shader.fragmentShader = patch(
      patch(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
varying vec2 vDenseLocal;
uniform float uDenseRadius;
uniform float uDenseFlattening;
uniform vec2 uDensePhase;
uniform vec3 uDenseSunLight;${COMMON_GLSL}`
      ),
      '#include <opaque_fragment>',
      RING_LIGHT_GLSL
    );
  });
  material.customProgramCacheKey = () => 'shadow-aware-ring-dense-v1';
  material.opacity = 1;
  material.depthWrite = false;
  // Un disque plat ne se recouvre pas lui-même : une passe, un programme.
  material.forceSinglePass = true;
  material.needsUpdate = true;

  const surface = body.surface?.material;
  if (surface instanceof THREE.MeshStandardMaterial) {
    const key = surface.customProgramCacheKey.bind(surface);
    chainOnBeforeCompile(surface, (shader) => {
      Object.assign(shader.uniforms, shared, {
        uRingSunDir: shadow.sunDirection,
        uRingPlanetCenter: shadow.planetCenter,
        uRingPlanetRadius: shadow.planetRadius,
      });
      shader.vertexShader = patch(
        patch(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nvarying vec3 vDenseWorld;'
        ),
        '#include <project_vertex>',
        '#include <project_vertex>\n\tvDenseWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'
      );
      shader.fragmentShader = patch(
        patch(
          shader.fragmentShader,
          '#include <common>',
          `#include <common>
varying vec3 vDenseWorld;
uniform vec3 uRingSunDir;
uniform vec3 uRingPlanetCenter;
uniform float uRingPlanetRadius;${COMMON_GLSL}`
        ),
        '#include <opaque_fragment>',
        GLOBE_SHADOW_GLSL
      );
    });
    surface.customProgramCacheKey = () => `${key()}|ringed`;
    surface.needsUpdate = true;
  }

  return {
    update: () => {
      body.ring.getWorldDirection(normal.value);
    },
    dispose: () => texture.dispose(),
  };
}
