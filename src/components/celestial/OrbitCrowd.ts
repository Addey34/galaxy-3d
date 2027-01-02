/**
 * TOUT CE QUI TOURNE AUTOUR DE LA TERRE (lot 85) : un point par objet suivi, à sa vraie hauteur et sur une orbite de la vraie inclinaison. Sa place
 * le long de l'orbite et la direction de celle-ci ne sont pas dans le catalogue : tirées une fois pour toutes, au hasard.
 *
 * Le nuage est accroché à la Terre qui tourne : l'anneau géostationnaire y reste immobile, comme vu du sol. Un point a toujours la même taille à
 * l'écran : c'est un repère, pas un corps.
 */
import * as THREE from 'three';
import { CROWD_STRIDE, FIRST_OBJECT, planeDrift } from '@/core/orbitCrowd';
import { beforeFilmic } from '@/core/filmicInk';
import type { DustWorld } from './MarsDust';

const EARTH_KM = 6371;
/** Les couleurs des trois sortes ; la légende de la fiche montre les mêmes. */
export const CROWD_INKS = ['#c98500', '#3987e5', '#d55181'] as const;
/** La rotation de la Terre, et la gravité de la Terre : radians par seconde, km³/s². */
const SPIN = 7.2921159e-5;
const MU = 398600.44;

/** Un hasard toujours le même : deux visites voient le même nuage. */
function* dice(): Generator<number, never> {
  let seed = 20571004;
  for (;;) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    yield seed / 2 ** 32;
  }
}

export class OrbitCrowd {
  readonly points: THREE.Points;
  /** Le chemin des deux premiers objets : seuls, on ne les trouverait pas. */
  private readonly _paths: { line: THREE.LineLoop; node: number }[] = [];
  private readonly _month = { value: 0 };
  private readonly _now = { value: 0 };
  private readonly _clock = { value: 0 };
  private readonly _group = { value: 0 };
  private readonly _inks = {
    value: CROWD_INKS.map((ink) => new THREE.Color(ink)),
  };

  constructor(world: DustWorld, objects: Uint16Array, order: number) {
    const count = objects.length / CROWD_STRIDE;
    const life = new Float32Array(count * 3);
    const orbit = new Float32Array(count * 4);
    const turn = new Float32Array(count * 4);
    const pieces = new Map<string, { at: number; drift: number }[]>();
    const random = dice();
    for (let i = 0; i < count; i++) {
      const o = i * CROWD_STRIDE;
      const low = EARTH_KM + objects[o + 2]! * 10;
      const high = EARTH_KM + objects[o + 3]! * 10;
      const half = (low + high) / 2;
      life.set([objects[o]!, objects[o + 1]!, objects[o + 5]!], i * 3);
      orbit.set(
        [
          half / EARTH_KM,
          Math.max(0, (high - low) / (high + low)),
          ((objects[o + 4]! / 100) * Math.PI) / 180,
          Math.sqrt(MU / half ** 3),
        ],
        i * 4
      );
      // La direction du nœud, celle du périgée, la place sur l'orbite, et de combien le plan tourne par mois.
      turn.set(
        [0, 0, 0].map(() => random.next().value * Math.PI * 2),
        i * 4
      );
      const group = objects[o + 5]! >> 2;
      if (group > 0 && group < 4) {
        // La collision de 2009 : deux satellites, l'un passait presque par les pôles, l'autre non.
        const from = `${group}|${objects[o + 4]! > 8000}`;
        const same = pieces.get(from) ?? [];
        same.push({
          at: i,
          drift: planeDrift(
            orbit[i * 4]!,
            orbit[i * 4 + 1]!,
            orbit[i * 4 + 2]!
          ),
        });
        pieces.set(from, same);
      }
    }
    // Spoutnik et l'étage qui l'a porté suivent le même chemin, l'un derrière l'autre.
    for (let i = 1; i < count && life[i * 3]! <= FIRST_OBJECT; i++)
      turn.set([turn[0]!, turn[1]!, turn[2]! - 0.5 * i], i * 4);
    // Les morceaux d'un même objet partent du même plan, puis s'en écartent ; seul l'écart compte, le plan de départ n'est pas connu.
    let plane = 0.6;
    for (const same of pieces.values()) {
      same.sort((a, b) => a.drift - b.drift);
      const middle = same[Math.floor(same.length / 2)]!.drift;
      for (const { at, drift } of same) {
        turn[at * 4] = plane;
        turn[at * 4 + 3] = drift - middle;
      }
      plane += 1.8;
    }
    const geometry = new THREE.BufferGeometry();
    // Aucune position écrite : le nuanceur les calcule toutes.
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    );
    geometry.setAttribute('aLife', new THREE.BufferAttribute(life, 3));
    geometry.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
    geometry.setAttribute('aTurn', new THREE.BufferAttribute(turn, 4));
    const material = new THREE.PointsMaterial({
      size: 1,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
    });
    material.name = 'orbit_crowd';
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uMonth: this._month,
        uNow: this._now,
        uClock: this._clock,
        uGroup: this._group,
        uInks: this._inks,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec3 aLife;
attribute vec4 aOrbit;
attribute vec4 aTurn;
uniform float uMonth;
uniform float uNow;
uniform float uClock;
uniform float uGroup;
uniform vec3 uInks[3];
varying vec4 vInk;
varying float vShown;`
        )
        .replace(
          '#include <begin_vertex>',
          `float kind = mod( aLife.z, 4.0 );
float group = floor( aLife.z / 4.0 );
float chosen = step( abs( group - uGroup ), 0.5 );
vShown = step( aLife.x, uMonth ) * step( uMonth + 0.5, aLife.y );
float faint = uGroup > 0.5 && chosen < 0.5 ? 0.22 : 1.0;
vInk = vec4( uGroup > 0.5 && chosen > 0.5 ? vec3( 1.0 ) : uInks[int( kind + 0.5 )], faint );
float away = aTurn.z + mod( aOrbit.w * uClock, 6.2831853 );
float e = aOrbit.y;
float bend = away + e * sin( away );
for ( int i = 0; i < 6; i++ ) bend -= ( bend - e * sin( bend ) - away ) / ( 1.0 - e * cos( bend ) );
vec2 flat2 = vec2( cos( bend ) - e, sqrt( 1.0 - e * e ) * sin( bend ) );
float c1 = cos( aTurn.y ), s1 = sin( aTurn.y );
vec2 turned = vec2( c1 * flat2.x - s1 * flat2.y, s1 * flat2.x + c1 * flat2.y );
vec3 tilted = vec3( turned.x, turned.y * cos( aOrbit.z ), turned.y * sin( aOrbit.z ) );
float node = aTurn.x + aTurn.w * max( 0.0, uNow - aLife.x ) - mod( ${SPIN} * uClock, 6.2831853 );
float c2 = cos( node ), s2 = sin( node );
vec3 seat = aOrbit.x * vec3( c2 * tilted.x - s2 * tilted.y, tilted.z, - s2 * tilted.x - c2 * tilted.y );
vec3 transformed = seat;`
        )
        .replace(
          'gl_PointSize = size;',
          'gl_PointSize = vShown * size * ( uGroup > 0.5 && chosen > 0.5 ? 1.35 : 1.0 );\nif ( vShown < 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec4 vInk;\nvarying float vShown;'
        )
        .replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          `if ( vShown < 0.5 ) discard;
float edge = smoothstep( 0.5, 0.3, length( gl_PointCoord - vec2( 0.5 ) ) );
vec4 diffuseColor = vec4( vInk.rgb, vInk.a * edge );`
        );
    };
    this.points = new THREE.Points(geometry, material);
    this.points.name = 'orbit_crowd';
    this.points.frustumCulled = false;
    this.points.renderOrder = order;
    this.points.visible = false;
    this.points.raycast = () => undefined;
    this.points.scale.setScalar(world.layerRadius);
    for (let i = 0; i < count && life[i * 3]! <= FIRST_OBJECT; i++) {
      const [half, e, tilt] = orbit.subarray(i * 4, i * 4 + 3) as unknown as [
        number,
        number,
        number,
      ];
      const loop = Array.from({ length: 180 }, (_, k) => {
        const bend = (k / 90) * Math.PI;
        const flat = new THREE.Vector2(
          Math.cos(bend) - e,
          Math.sqrt(1 - e * e) * Math.sin(bend)
        ).rotateAround(new THREE.Vector2(), turn[i * 4 + 1]!);
        return new THREE.Vector3(
          flat.x,
          flat.y * Math.sin(tilt),
          -flat.y * Math.cos(tilt)
        ).multiplyScalar(half);
      });
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(loop),
        new THREE.LineBasicMaterial({
          color: CROWD_INKS[life[i * 3 + 2]! % 4]!,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        })
      );
      line.renderOrder = order;
      line.raycast = () => undefined;
      this._paths.push({ line, node: turn[i * 4]! });
      this.points.add(line);
    }
    let exposure = 0;
    this.points.onBeforeRender = ({ toneMappingExposure }) => {
      if (toneMappingExposure === exposure) return;
      exposure = toneMappingExposure;
      this._inks.value = CROWD_INKS.map((ink) =>
        beforeFilmic(new THREE.Color(ink), exposure)
      );
    };
    world.attachSpinningChild(this.points);
  }

  /** Le mois montré (avec sa fraction pendant un défilement), l'heure du mouvement en secondes, le groupe mis en avant, la taille d'un point en pixels d'écran. */
  set(month: number, clock: number, group: number, size: number): void {
    this._month.value = Math.round(month);
    this._now.value = month;
    for (const { line, node } of this._paths) {
      line.visible = Math.round(month) === FIRST_OBJECT;
      line.rotation.y = node - SPIN * clock;
    }
    this._clock.value = clock;
    this._group.value = group;
    (this.points.material as THREE.PointsMaterial).size = size;
  }
}
