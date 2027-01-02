/**
 * LA CEINTURE D'ASTÉROÏDES (lot 89) : un point par astéroïde, à sa place autour du Soleil à la date de la scène. Le nuanceur résout les orbites.
 * Rangé, chaque point garde sa direction et prend la distance MOYENNE de son orbite : c'est là que les vides apparaissent.
 *
 * Un point a toujours la même taille à l'écran : c'est un repère, pas un corps. Le nuage suit la règle qui place les planètes (vraie échelle en
 * Exploration, distances comprimées en Éducatif).
 */
import * as THREE from 'three';
import { beforeFilmic } from '@/core/filmicInk';
import { SQRT_K } from '@/core/ScaleService';

/** La ceinture, les Hilda, les Troyens ; la légende de la fiche montre les mêmes. */
export const BELT_INKS = ['#aab4c4', '#ff8a1f', '#3987e5'] as const;

export class BeltCloud {
  readonly points: THREE.Points;
  private readonly _days = { value: 0 };
  private readonly _sort = { value: 0 };
  private readonly _morph = { value: 0 };
  private readonly _only = { value: -1 };
  private readonly _inks = {
    value: BELT_INKS.map((ink) => new THREE.Color(ink)),
  };

  constructor(
    parent: THREE.Object3D,
    { shape, tilt }: { shape: Float32Array; tilt: Float32Array },
    order: number
  ) {
    const geometry = new THREE.BufferGeometry();
    // Aucune position écrite : le nuanceur les calcule toutes.
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array((shape.length / 4) * 3), 3)
    );
    geometry.setAttribute('aShape', new THREE.BufferAttribute(shape, 4));
    geometry.setAttribute('aTilt', new THREE.BufferAttribute(tilt, 4));
    const material = new THREE.PointsMaterial({
      size: 1,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
    });
    material.name = 'belt_cloud';
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uDays: this._days,
        uSort: this._sort,
        uMorph: this._morph,
        uOnly: this._only,
        uInks: this._inks,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aShape;
attribute vec4 aTilt;
uniform float uDays;
uniform float uSort;
uniform float uMorph;
uniform float uOnly;
uniform vec3 uInks[3];
varying vec4 vInk;`
        )
        .replace(
          '#include <begin_vertex>',
          `float kind = aTilt.w;
float chosen = step( abs( kind - uOnly ), 0.5 );
vInk = vec4( uInks[int( kind + 0.5 )], uOnly < -0.5 ? 0.6 : mix( 0.08, 0.95, chosen ) );
float e = aShape.y;
float mean = aShape.z + mod( aShape.w * uDays, 6.2831853 );
float bend = mean + e * sin( mean );
for ( int i = 0; i < 6; i++ ) bend -= ( bend - e * sin( bend ) - mean ) / ( 1.0 - e * cos( bend ) );
vec2 flat2 = vec2( cos( bend ) - e, sqrt( 1.0 - e * e ) * sin( bend ) );
float cw = cos( aTilt.z ), sw = sin( aTilt.z );
vec2 turned = vec2( cw * flat2.x - sw * flat2.y, sw * flat2.x + cw * flat2.y );
vec3 tilted = vec3( turned.x, turned.y * cos( aTilt.x ), turned.y * sin( aTilt.x ) );
float co = cos( aTilt.y ), so = sin( aTilt.y );
vec3 seat = vec3( co * tilted.x - so * tilted.y, tilted.z, - so * tilted.x - co * tilted.y );
float away = mix( length( seat ), 1.0, uSort ) * aShape.x;
seat.y *= 1.0 - uSort;
vec3 transformed = normalize( seat ) * mix( sqrt( away ), away, uMorph ) * ${SQRT_K.toFixed(1)};`
        )
        .replace(
          'gl_PointSize = size;',
          'gl_PointSize = size * ( uOnly > -0.5 && chosen > 0.5 ? ( uOnly < 1.5 ? 2.4 : 1.4 ) : 1.0 );'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vInk;')
        .replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          `float edge = smoothstep( 0.5, 0.3, length( gl_PointCoord - vec2( 0.5 ) ) );
vec4 diffuseColor = vec4( vInk.rgb, vInk.a * edge );`
        );
    };
    this.points = new THREE.Points(geometry, material);
    this.points.name = 'belt_cloud';
    this.points.frustumCulled = false;
    this.points.renderOrder = order;
    this.points.visible = false;
    this.points.raycast = () => undefined;
    let exposure = 0;
    this.points.onBeforeRender = ({ toneMappingExposure }) => {
      if (toneMappingExposure === exposure) return;
      exposure = toneMappingExposure;
      this._inks.value = BELT_INKS.map((ink) =>
        beforeFilmic(new THREE.Color(ink), exposure)
      );
    };
    parent.add(this.points);
  }

  /** Les jours depuis la date des orbites, de 0 (à leur place) à 1 (rangés), le mode, la sorte mise en avant ou -1, la taille d'un point en pixels. */
  set(
    days: number,
    sorted: number,
    morph: number,
    only: number,
    size: number
  ): void {
    this._days.value = days;
    this._sort.value = sorted;
    this._morph.value = morph;
    this._only.value = only;
    (this.points.material as THREE.PointsMaterial).size = size;
  }
}
