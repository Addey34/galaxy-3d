/**
 * LE VOILE DE POUSSIÈRE DE MARS (lot 52, 2027-01-01) : une coque mince au-dessus du relief, éclairée comme le sol, d'autant plus
 * opaque que la carte du jour (`core/marsDust`) dit l'air chargé.
 *
 * CE QUE LA DONNÉE DIT : l'épaisseur optique de la colonne d'air, par maille de 5 degrés.
 * CE QUE GALAXY CALCULE : la part du sol cachée. Une poussière qui diffuse presque tout vers l'avant laisse passer la fraction
 * 1 / (1 + k·τ) de la lumière diffuse, et il faut traverser l'air deux fois, à l'aller et au retour. Le voile est compté À PARTIR
 * d'un air calme : la photo du sol, prise à travers cet air-là, le contient déjà.
 * CE QUE GALAXY CHOISIT : la couleur du voile, et sa hauteur. De très près il s'efface : une maille fait 300 km.
 */
import * as THREE from 'three';
import {
  chainOnBeforeCompile,
  createShadowAwareStandardMaterial,
} from '@/config/layerConfig';
import { figureRadius, type Figure } from '@/core/ellipsoid';

/** Au-dessus du plus haut volcan (21 km), sous le sommet des grandes tempêtes (60 km et plus). */
const DUST_TOP_KM = 40;
/** Hauteur sur laquelle le voile s'éteint au bord du disque. */
const HAZE_KM = 9;
/** (√3/2)·(1 − g), avec g = 0,63 : entre les 0,60 ± 0,11 mesurés par Curiosity dans la tempête de 2018 et les 0,71 d'une année calme (arXiv 2008.01968). */
const SPREAD = 0.32;
const DUST_COLOUR = 0xdaa673;
/** Altitudes de la caméra entre lesquelles le voile s'efface, en kilomètres. */
const FADE_KM = { gone: 90, full: 500 } as const;

const PARS = /* glsl */ `
varying vec3 vDustAt;
varying vec2 vDustMap;`;

const FRAGMENT_PARS = /* glsl */ `${PARS}
uniform sampler2D uDust;
uniform vec2 uDustSize;
uniform float uDustMax;
uniform float uDustCalm;
uniform float uDustNear;
uniform float uDustGround;
uniform float uDustHaze;
uniform vec3 uDustEye;
uniform vec3 uDustSun;
// Quatre lectures bilinéaires = une B-spline cubique : les mailles de 5 degrés ne se voient plus en losanges.
float dustAt( vec2 lonLat ) {
  vec2 st = lonLat * uDustSize - 0.5;
  vec2 base = floor( st );
  vec2 f = st - base;
  vec2 w0 = ( 1.0 - f ) * ( 1.0 - f ) * ( 1.0 - f ) / 6.0;
  vec2 w1 = ( 4.0 - 6.0 * f * f + 3.0 * f * f * f ) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 p0 = ( base - 0.5 + w1 / g0 ) / uDustSize;
  vec2 p1 = ( base + 1.5 + w3 / g1 ) / uDustSize;
  float root = g0.y * ( g0.x * textureLod( uDust, p0, 0.0 ).r + g1.x * textureLod( uDust, vec2( p1.x, p0.y ), 0.0 ).r )
             + g1.y * ( g0.x * textureLod( uDust, vec2( p0.x, p1.y ), 0.0 ).r + g1.x * textureLod( uDust, p1, 0.0 ).r );
  return root * root * uDustMax;
}
float dustPass( float tau ) { return 1.0 / ( 1.0 + ${SPREAD} * tau ); }`;

const FRAGMENT = /* glsl */ `#include <color_fragment>
{
  float tau = dustAt( vDustMap );
  // La coque est une sphère de rayon 1 dans son repère : la distance de l'axe du regard au centre dit s'il touche le sol.
  float along = dot( vDustAt, normalize( vDustAt - uDustEye ) );
  float off = sqrt( max( 0.0, 1.0 - along * along ) );
  float graze = min( off / uDustGround, 1.0 );
  float slant = 1.0 / max( sqrt( 1.0 - graze * graze ), 0.25 );
  float clear = dustPass( tau ) * dustPass( tau * slant ) / ( dustPass( uDustCalm ) * dustPass( uDustCalm * slant ) );
  float veil = clamp( 1.0 - clear, 0.0, 1.0 );
  if ( off > uDustGround ) {
    // Au-delà du bord du sol : un liseré qui s'amincit vers le haut, éteint du côté de la nuit, où il cacherait les étoiles.
    veil *= exp( ( uDustGround - off ) / uDustHaze ) * ( 1.0 - off ) / ( 1.0 - uDustGround );
    veil *= smoothstep( -0.05, 0.15, dot( normalize( vDustAt ), uDustSun ) );
  }
  diffuseColor.a = veil * uDustNear;
  if ( diffuseColor.a < 0.004 ) discard;
}`;

export interface DustWorld {
  readonly layerRadius: number;
  readonly figure: Figure | null;
  readonly sunWorld: THREE.Vector3;
  attachSpinningChild(object: THREE.Object3D): void;
  adoptOverlayMaterial(material: THREE.Material): void;
}

export class MarsDust {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly _texture: THREE.DataTexture;

  constructor(
    world: DustWorld,
    options: {
      radiusKm: number;
      columns: number;
      rows: number;
      maxTau: number;
      calm: number;
      renderOrder: number;
    }
  ) {
    const { radiusKm, columns, rows } = options;
    this._texture = new THREE.DataTexture(
      new Uint8Array(columns * rows),
      columns,
      rows,
      THREE.RedFormat
    );
    this._texture.wrapS = THREE.RepeatWrapping;
    this._texture.minFilter = this._texture.magFilter = THREE.LinearFilter;
    this._texture.unpackAlignment = 1;
    this._texture.needsUpdate = true;

    const top = 1 + DUST_TOP_KM / radiusKm;
    const eye = new THREE.Vector3();
    const sun = new THREE.Vector3();
    const near = { value: 1 };
    const material = createShadowAwareStandardMaterial(
      {
        color: DUST_COLOUR,
        roughness: 1,
        metalness: 0,
        transparent: true,
        depthWrite: false,
        // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin (`SurfaceTile`) : au bord du disque, où
        // la pente est extrême, il perçait le voile en dents de scie. Le voile avance donc plus que le plus fin d'entre eux.
        polygonOffset: true,
        polygonOffsetFactor: -32,
        polygonOffsetUnits: -32,
      },
      { noSpecular: true }
    );
    material.name = 'mars_dust';
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, {
        uDust: { value: this._texture },
        uDustSize: { value: new THREE.Vector2(columns, rows) },
        uDustMax: { value: options.maxTau },
        uDustCalm: { value: options.calm },
        uDustNear: near,
        uDustGround: { value: 1 / top },
        uDustHaze: { value: HAZE_KM / (radiusKm * top) },
        uDustEye: { value: eye },
        uDustSun: { value: sun },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${PARS}`)
        .replace(
          '#include <begin_vertex>',
          // Les mailles de la source sont CENTRÉES sur −180°, −175°… ; la scène met −180° au bord de la carte.
          `#include <begin_vertex>
  vDustAt = position;
  vDustMap = uv + vec2( ${(0.5 / columns).toPrecision(8)}, 0.0 );`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${FRAGMENT_PARS}`)
        .replace('#include <color_fragment>', FRAGMENT);
    });
    material.customProgramCacheKey = () => 'mars-dust-v1';
    world.adoptOverlayMaterial(material);

    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
    this.mesh.name = 'mars_dust';
    this.mesh.renderOrder = options.renderOrder;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    const axis = (x: number, y: number, z: number): number =>
      world.layerRadius *
      top *
      (world.figure ? figureRadius(world.figure, x, y, z) : 1);
    this.mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      this.mesh.worldToLocal(sun.copy(world.sunWorld)).normalize();
      const altitudeKm = (eye.length() * top - 1) * radiusKm;
      near.value = THREE.MathUtils.smoothstep(
        altitudeKm,
        FADE_KM.gone,
        FADE_KM.full
      );
    };
    world.attachSpinningChild(this.mesh);
  }

  /** Pose une carte, écrite du nord au sud comme la source. */
  setMap(map: Uint8Array): void {
    const { width, height } = this._texture.image;
    const data = this._texture.image.data as Uint8Array;
    for (let row = 0; row < height; row++)
      data.set(
        map.subarray(row * width, (row + 1) * width),
        (height - 1 - row) * width
      );
    this._texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this._texture.dispose();
  }
}
