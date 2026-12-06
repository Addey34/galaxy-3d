/**
 * Anneau de POUSSIÈRE rendu par diffusion angulaire (GAL-DUST-RINGS-001). Morceau chargé à la demande (import dynamique
 * depuis `CelestialObject`), hors démarrage. Il ne remplace PAS le moteur d'anneaux : il se chaîne sur le matériau de
 * `createRingMaterial` (même géométrie, même ombre de la planète, même atténuation de lumière) et ne change que ce que le
 * fragment écrit : au lieu d'une opacité 8 bits, la LUMIÈRE diffusée I/F calculée à chaque fragment depuis l'angle entre
 * le Soleil et la caméra, ajoutée à l'image (fusion additive : un anneau de poussière n'occulte rien).
 *
 * Aucune texture : le profil radial est constant sur le disque dessiné (une seule bande), donc rien à quantifier ; les
 * valeurs de l'ordre de 1e-3 vivent dans le nuanceur en virgule flottante, jamais dans une carte 8 bits.
 *
 * Étalonnage : I/F = 1 correspond à une surface de Lambert blanche en incidence normale. Dans cette scène le Soleil est
 * une PointLight d'intensité `LIGHTING_SETTINGS.sun.intensity` sans décroissance propre (l'atténuation par corps est
 * `uLightAttenuation`), et la BRDF de Lambert vaut albedo / pi : la radiance de référence est intensite x couleur / pi.
 */
import * as THREE from 'three';
import { LIGHTING_SETTINGS } from '@/config/engine';
import jupiterMain from '@/config/ringPhaseJupiterMain.json';
import {
  MU_FLOOR,
  dataRegime,
  ringIoverF,
  scatteringAngleDeg,
  shaderLut,
  type DataRegime,
  type PhaseTable,
} from '@/core/ringScattering';

/** Les tables publiées de fonction de phase, par identifiant (`RingStructure.scattering.table`). */
const TABLES: Readonly<
  Record<string, { table: PhaseTable; tauNormal: number }>
> = {
  jupiterMain: {
    table: jupiterMain,
    // tau normal de l'ajustement de Brooks et al. 2004 (le calcul le retrouve : garde `ringPhaseJupiterMain.test`).
    tauNormal: jupiterMain.parameters.normalOpticalDepth.published,
  },
};

/** Nombre de valeurs de la table dans le nuanceur (16 vec4). */
const LUT_POINTS = 64;

/** Ce que voit la caméra, en direction du CENTRE de la planète (l'anneau s'étend de 1,7 à 1,8 rayon : approximation dite). */
export interface DustReadout {
  thetaDeg: number;
  /** Ouverture de l'anneau : angle de la visée au-dessus du plan de l'anneau, degrés. */
  openingDeg: number;
  ioverF: number | null;
  regime: DataRegime;
}

/** Gain de la vue ASSISTÉE : aide d'instrument, jamais un rendu physique. */
export const ASSISTED_GAIN = 500;

export interface DustRing {
  /** À appeler à chaque image : normale au plan de l'anneau (monde), relevé de la visée. */
  update(
    cameraWorld?: THREE.Vector3,
    sunDirection?: THREE.Vector3,
    center?: THREE.Vector3
  ): void;
  readout(): DustReadout | null;
  /** Vue assistée : multiplie la lumière diffusée par `ASSISTED_GAIN` (le nuanceur ne change pas). */
  setAssisted(on: boolean): void;
  isAssisted(): boolean;
  dispose(): void;
}

export const DUST_RING_CACHE_KEY = 'shadow-aware-ring-dust-v1';

export function applyDustRing(mesh: THREE.Mesh, tableId: string): DustRing {
  const entry = TABLES[tableId];
  if (!entry) throw new Error(`table de diffusion inconnue : ${tableId}`);
  const { table, tauNormal } = entry;
  const material = mesh.material as THREE.MeshStandardMaterial;
  const lut = shaderLut(table, LUT_POINTS);
  const first = table.scatteringAngleDeg[0]!;
  const last = table.scatteringAngleDeg[table.scatteringAngleDeg.length - 1]!;
  const sunColor = new THREE.Color(LIGHTING_SETTINGS.sun.color);
  const reference = LIGHTING_SETTINGS.sun.intensity / Math.PI;
  const uniforms = {
    uDustLut: { value: lut },
    uDustThetaRange: { value: new THREE.Vector2(first, last) },
    uDustTau: { value: tauNormal },
    uDustMuFloor: { value: MU_FLOOR },
    uDustGain: { value: 1 },
    uDustNormal: { value: new THREE.Vector3(0, 1, 0) },
    uDustSunLight: {
      value: new THREE.Vector3(
        sunColor.r * reference,
        sunColor.g * reference,
        sunColor.b * reference
      ),
    },
  };
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDustLut[${LUT_POINTS}];
        uniform vec2 uDustThetaRange;
        uniform float uDustTau;
        uniform float uDustMuFloor;
        uniform float uDustGain;
        uniform vec3 uDustNormal;
        uniform vec3 uDustSunLight;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 dustToCam = normalize( cameraPosition - vRingWorldPos );
          // Angle de diffusion : 0 = contre-jour exact (la visee traverse l'anneau vers le Soleil).
          float dustTheta = degrees( acos( clamp( -dot( uRingSunDir, dustToCam ), -1.0, 1.0 ) ) );
          float dustMu = max( abs( dot( dustToCam, uDustNormal ) ), uDustMuFloor );
          float dustLight = 0.0;
          if ( dustTheta >= uDustThetaRange.x && dustTheta <= uDustThetaRange.y ) {
            float f = log( dustTheta / uDustThetaRange.x ) / log( uDustThetaRange.y / uDustThetaRange.x ) * ${(LUT_POINTS - 1).toFixed(1)};
            int i = int( min( floor( f ), ${(LUT_POINTS - 2).toFixed(1)} ) );
            float w = f - float( i );
            float lg = mix( uDustLut[ i ], uDustLut[ i + 1 ], w );
            dustLight = pow( 10.0, lg ) * uDustTau / ( 4.0 * dustMu );
          }
          // Pas de lumiere directe dans l'ombre de la planete.
          outgoingLight = uDustSunLight * dustLight * uDustGain * uLightAttenuation * ( 1.0 - shadow );
          diffuseColor.a = 1.0;
        }
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => DUST_RING_CACHE_KEY;
  material.blending = THREE.AdditiveBlending;
  material.transparent = true;
  material.depthWrite = false;
  // Additif sans écriture de profondeur : l’ordre arrière/avant est sans effet, UNE passe suffit (un seul programme, pas deux).
  material.forceSinglePass = true;
  material.opacity = 1;
  material.needsUpdate = true;

  const normal = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  let latest: DustReadout | null = null;
  return {
    update(cameraWorld, sunDirection, center) {
      // La normale du disque (axe z local, tourné par le maillage et ses parents) en repère monde.
      mesh.getWorldDirection(normal);
      uniforms.uDustNormal.value.copy(normal);
      if (!cameraWorld || !sunDirection || !center) return;
      toCam.subVectors(cameraWorld, center).normalize();
      const theta = scatteringAngleDeg(
        [sunDirection.x, sunDirection.y, sunDirection.z],
        [toCam.x, toCam.y, toCam.z]
      );
      const mu = Math.abs(toCam.dot(normal));
      latest = {
        thetaDeg: theta,
        openingDeg: (Math.asin(Math.min(1, mu)) * 180) / Math.PI,
        ioverF: ringIoverF(table, tauNormal, theta, mu),
        regime: dataRegime(table, theta),
      };
    },
    readout: () => latest,
    setAssisted(on) {
      uniforms.uDustGain.value = on ? ASSISTED_GAIN : 1;
    },
    isAssisted: () => uniforms.uDustGain.value !== 1,
    dispose() {
      material.onBeforeCompile = previous;
      latest = null;
    },
  };
}
