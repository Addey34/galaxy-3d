/**
 * Les anneaux rendus depuis des MESURES (`config/measuredRing` : Saturne, Neptune, Hauméa, Quaoar, Chariklo, Chiron). Morceau chargé à la demande (import dynamique
 * depuis `CelestialObject`). Il se chaîne sur le matériau de `createRingMaterial` et sur celui de la surface :
 *
 *  - l'anneau : opacité et albédo mesurés, lumière de `core/denseRing` calculée à chaque fragment. La face éclairée est claire ;
 *    l'autre ne laisse passer que ce que l'anneau diffuse, donc B y devient sombre et la division de Cassini claire. L'ombre du
 *    globe est celle de son ellipsoïde, qui tourne (Hauméa a trois axes inégaux), avec la pénombre du Soleil ;
 *  - le globe : l'ombre des anneaux, exp(-tau / mu0) là où le rayon vers le Soleil les traverse.
 *
 * Tout se calcule dans le repère PROPRE de l'anneau ou du globe, et les directions dans celui de la vue : à 43 UA, une position du
 * monde en simple précision est fausse d'un demi-rayon d'Hauméa.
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
import type { Figure } from '@/core/ellipsoid';
import { arcLongitudeDeg, ringDirection } from '@/core/ringArcs';
import {
  PHASE_EXPONENT,
  phaseNormalisation,
  profileSpan,
} from '@/core/denseRing';

export interface DenseRing {
  /** À appeler à chaque image : l'orientation de l'anneau, du globe et du Soleil. */
  update(): void;
  /** La date de la scène, dont dépend la place des arcs. */
  setDate(date: Date): void;
  /** Vue assistée : la lumière de l'anneau multipliée par `assistedGain`. */
  readonly assistedGain: number;
  /** Anneaux presque transparents (Quaoar) : la fiche le dit autrement. */
  readonly faint: boolean;
  /** Plusieurs anneaux étroits : la fiche en parle au pluriel. */
  readonly several: boolean | 'changing';
  /** Des arcs y sont dessinés (Neptune) : la fiche dit lesquels. */
  readonly hasArcs: boolean;
  setAssisted(on: boolean): void;
  dispose(): void;
}

/** Aide d'instrument, jamais un rendu physique : l'anneau d'Hauméa ne renvoie que 4 % de la lumière qu'il reçoit. */
const ASSISTED_GAIN = 10;

export interface DenseRingBody {
  ring: THREE.Mesh;
  surface: THREE.Mesh | undefined;
  /** Rayon de la géométrie : le rayon équatorial, en unités locales. */
  radius: number;
  radiusKm: number;
  /** L'ellipsoïde du globe, en rayons de la fiche, ou `null` pour une sphère. */
  figure: Figure | null;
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
uniform float uDenseDepthScale;
// Albedo et transmission normale au rayon r (en rayons de la planete) ; hors du profil, rien.
vec4 denseRingAt( float r ) {
  float u = ( r - uDenseSpan.x ) / ( uDenseSpan.y - uDenseSpan.x );
  vec4 texel = texture2D( uDenseProfile, vec2( u, 0.5 ) );
  return ( u < 0.0 || u > 1.0 ) ? vec4( 0.0, 0.0, 0.0, 1.0 ) : texel;
}`;

const RING_LIGHT_GLSL = `{
  vec4 ringTexel = denseRingAt( length( vDenseLocal ) / uDenseRadius );
  float tau = - log( max( ringTexel.a, 0.0039 ) ) / uDenseDepthScale;
  #ifdef DENSE_ARCS
  if ( length( vDenseLocal ) / uDenseRadius > uDenseArcRadius ) {
    for ( int i = 0; i < DENSE_ARCS; i ++ ) {
      // xy : direction du centre ; z : cosinus de la demi-longueur ; w : lumiere, en multiple de celle de l'anneau.
      vec4 arc = uDenseArcs[ i ];
      if ( dot( normalize( vDenseLocal ), arc.xy ) > arc.z ) {
        ringTexel.rgb *= arc.w / uDenseArcDepth;
        tau *= uDenseArcDepth;
      }
    }
  }
  #endif
  vec3 toCam = normalize( vViewPosition );
  float cosE = dot( toCam, ( viewMatrix * vec4( uDenseNormal, 0.0 ) ).xyz );
  // Dans le repere de l'anneau, son plan est z = 0.
  float cosI = uDenseSun.z;
  float mu = max( abs( cosE ), 1e-3 );
  float mu0 = max( abs( cosI ), 1e-4 );
  float phase = acos( clamp( dot( ( viewMatrix * vec4( uRingSunDir, 0.0 ) ).xyz, toCam ), -1.0, 1.0 ) );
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
  // Ombre du globe : l'ellipsoide, ramene avec le reste a une sphere de rayon 1.
  vec3 p = uDenseToSphere * vec3( vDenseLocal / uDenseRadius, 0.0 );
  vec3 s = normalize( uDenseToSphere * uDenseSun );
  float along = dot( p, s );
  float across = length( p - along * s );
  float blur = max( - along * uDenseSunHalfAngle, fwidth( across ) );
  float sunlit = along < 0.0 ? smoothstep( 1.0 - blur, 1.0 + blur, across ) : 1.0;
  // La fusion multiplie par l'opacite : on ecrit la luminance de la matiere, pas celle du melange. Un anneau presque transparent
  // ajoute la sienne telle quelle (faint, plus bas).
  outgoingLight = uDenseSunLight * ringTexel.rgb * scattered * geometric * sunlit
    * uLightAttenuation / ( uDenseDepthScale > 1.0 ? 1.0 : max( opacityToEye, 1e-4 ) );
  diffuseColor.a = opacityToEye;
}
#include <opaque_fragment>`;

const GLOBE_SHADOW_GLSL = `{
  vec3 p = vDenseLocal / uDenseRadius;
  float cosI = dot( uDenseGlobeSun, uDenseGlobeNormal );
  float toPlane = - dot( p, uDenseGlobeNormal ) / ( abs( cosI ) < 1e-4 ? 1e-4 : cosI );
  if ( toPlane > 0.0 ) {
    float shade = pow( denseRingAt( length( p + toPlane * uDenseGlobeSun ) ).a, 1.0 / ( uDenseDepthScale * max( abs( cosI ), 1e-4 ) ) );
    // Rien cote nuit : la planete y cache deja le Soleil, et l'eclairage de lecture doit rester uni.
    outgoingLight *= mix( 1.0, shade, smoothstep( - 0.3, 0.0, dot( normalize( p ), uDenseGlobeSun ) ) );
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
  const shared = {
    uDenseProfile: { value: texture },
    uDenseSpan: {
      value: new THREE.Vector2(
        innerKm / body.radiusKm,
        outerKm / body.radiusKm
      ),
    },
    uDenseRadius: { value: body.radius },
    uDenseDepthScale: { value: profile.depthScale ?? 1 },
  };
  const reference =
    (LIGHTING_SETTINGS.sun.intensity / Math.PI) * measured.displayRatio;
  const sun = new THREE.Color(LIGHTING_SETTINGS.sun.color);
  const light = new THREE.Vector3(sun.r, sun.g, sun.b);
  const gain = measured.assistedGain ?? ASSISTED_GAIN;
  const own = {
    /** Pôle de l'anneau, dans le monde. */
    uDenseNormal: { value: new THREE.Vector3(0, 1, 0) },
    /** Direction du Soleil dans le repère de l'anneau. */
    uDenseSun: { value: new THREE.Vector3(0, 0, 1) },
    /** Du repère de l'anneau à celui où l'ellipsoïde du globe est une sphère de rayon 1. */
    uDenseToSphere: { value: new THREE.Matrix3() },
    uDenseSunHalfAngle: { value: measured.sunHalfAngle },
    uDensePhase: {
      value: new THREE.Vector2(
        ...(measured.phaseLaw ?? [
          phaseNormalisation(PHASE_EXPONENT),
          PHASE_EXPONENT,
        ])
      ),
    },
    uDenseSunLight: { value: light.clone().multiplyScalar(reference) },
    // Une longueur impossible (cosinus > 1) tant qu'aucune date n'a placé l'arc.
    uDenseArcs: {
      value: (measured.arcs?.arcs ?? []).map(
        ({ lightRatio }) => new THREE.Vector4(1, 0, 2, lightRatio)
      ),
    },
    uDenseArcRadius: { value: (measured.arcs?.innerKm ?? 0) / body.radiusKm },
    uDenseArcDepth: { value: measured.arcs?.depthRatio ?? 1 },
  };
  /** Les mêmes directions, dans le repère du globe. */
  const globe = {
    uDenseGlobeSun: { value: new THREE.Vector3(0, 0, 1) },
    uDenseGlobeNormal: { value: new THREE.Vector3(0, 1, 0) },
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
uniform vec3 uDenseNormal;
uniform vec3 uDenseSun;
uniform mat3 uDenseToSphere;
uniform float uDenseSunHalfAngle;
uniform vec2 uDensePhase;
uniform vec3 uDenseSunLight;
#ifdef DENSE_ARCS
uniform vec4 uDenseArcs[ DENSE_ARCS ];
uniform float uDenseArcRadius;
uniform float uDenseArcDepth;
#endif${COMMON_GLSL}`
      ),
      '#include <opaque_fragment>',
      RING_LIGHT_GLSL
    );
  });
  material.customProgramCacheKey = () => 'shadow-aware-ring-dense-v4';
  material.opacity = 1;
  material.depthWrite = false;
  const faint = (profile.depthScale ?? 1) > 1;
  if (faint) {
    // Sur un appareil sans post-traitement, l'image est sur 8 bits et déjà en sRGB : multiplier une couleur par moins d'un centième
    // n'y laisserait rien. La lumière s'ajoute donc entière, et seul le fond est atténué.
    material.blending = THREE.CustomBlending;
    material.blendSrc = THREE.OneFactor;
    material.blendDst = THREE.OneMinusSrcAlphaFactor;
  }
  // Un disque plat ne se recouvre pas lui-même : une passe, un programme.
  material.forceSinglePass = true;
  material.needsUpdate = true;

  const surface = body.surface?.material;
  if (surface instanceof THREE.MeshStandardMaterial) {
    const key = surface.customProgramCacheKey.bind(surface);
    chainOnBeforeCompile(surface, (shader) => {
      Object.assign(shader.uniforms, shared, globe);
      shader.vertexShader = patch(
        patch(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nvarying vec3 vDenseLocal;'
        ),
        '#include <project_vertex>',
        '#include <project_vertex>\n\tvDenseLocal = transformed;'
      );
      shader.fragmentShader = patch(
        patch(
          shader.fragmentShader,
          '#include <common>',
          `#include <common>
varying vec3 vDenseLocal;
uniform float uDenseRadius;
uniform vec3 uDenseGlobeSun;
uniform vec3 uDenseGlobeNormal;${COMMON_GLSL}`
        ),
        '#include <opaque_fragment>',
        GLOBE_SHADOW_GLSL
      );
    });
    surface.customProgramCacheKey = () => `${key()}|ringed`;
    surface.needsUpdate = true;
  }

  if (measured.arcs)
    material.defines = {
      ...material.defines,
      DENSE_ARCS: measured.arcs.arcs.length,
    };
  let date: Date | null = null;
  const pole = new THREE.Vector3();
  const towards = new THREE.Vector3();
  /** Les arcs, tournés dans le repère de l'anneau (`toRing` : du monde à lui). */
  const placeArcs = (toRing: THREE.Quaternion): void => {
    if (!measured.arcs || !date) return;
    const { arcs, motion, since } = measured.arcs;
    // Le disque est posé à plat, son axe z vers le pôle SUD.
    pole.copy(own.uDenseNormal.value).negate();
    const reference = arcLongitudeDeg(motion, date);
    const drawn = date.getTime() >= since;
    arcs.forEach(({ aheadDeg, lengthDeg }, i) => {
      ringDirection(reference + aheadDeg, pole, towards).applyQuaternion(
        toRing
      );
      const arc = own.uDenseArcs.value[i]!;
      arc.x = towards.x;
      arc.y = towards.y;
      arc.z = drawn ? Math.cos(THREE.MathUtils.degToRad(lengthDeg / 2)) : 2;
    });
  };

  const ringTurn = new THREE.Quaternion();
  const globeTurn = new THREE.Quaternion();
  const toGlobe = new THREE.Matrix4();
  // Le globe a son pôle sur Y (`createSphereGeometry`) : a sur X, c sur Y, b sur Z.
  const { a, b, c } = body.figure ?? { a: 1, b: 1, c: 1 };
  return {
    update: () => {
      const sun = shadow.sunDirection.value;
      const normal = own.uDenseNormal.value;
      body.ring.getWorldDirection(normal);
      body.ring.getWorldQuaternion(ringTurn).invert();
      own.uDenseSun.value.copy(sun).applyQuaternion(ringTurn);
      placeArcs(ringTurn);
      (body.surface ?? body.ring).getWorldQuaternion(globeTurn).invert();
      globe.uDenseGlobeSun.value.copy(sun).applyQuaternion(globeTurn);
      globe.uDenseGlobeNormal.value.copy(normal).applyQuaternion(globeTurn);
      toGlobe.makeRotationFromQuaternion(globeTurn.multiply(ringTurn.invert()));
      const m = toGlobe.elements;
      own.uDenseToSphere.value.set(
        m[0]! / a,
        m[4]! / a,
        m[8]! / a,
        m[1]! / c,
        m[5]! / c,
        m[9]! / c,
        m[2]! / b,
        m[6]! / b,
        m[10]! / b
      );
    },
    setDate: (scene) => {
      date = scene;
    },
    assistedGain: gain,
    faint,
    several: measured.several ?? false,
    hasArcs: measured.arcs !== undefined,
    setAssisted: (on) => {
      own.uDenseSunLight.value
        .copy(light)
        .multiplyScalar(reference * (on ? gain : 1));
    },
    dispose: () => texture.dispose(),
  };
}
