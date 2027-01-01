/**
 * LA CARTE DE LA FOUDRE SUR LA TERRE (lot 68) : une coque transparente au-dessus des nuages, qui ne dépend pas du Soleil, pour se lire de nuit
 * comme de jour. Plus il y tombe d'éclairs, plus elle est claire et opaque ; là où il n'en tombe presque pas, rien n'est dessiné. C'est une CARTE,
 * pas un orage : de près elle s'efface, une case faisant 55 km.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import { figureRadius } from '@/core/ellipsoid';
import type { DustWorld } from './MarsDust';

/** Au-dessus de la température (1,013), sous l'atmosphère (1,02). */
const SHELL = 1.015;
/** Altitudes de la caméra entre lesquelles la carte s'efface, en rayons. */
const FADE = { gone: 1.03, full: 1.12 } as const;
const STOPS = 5;

export class LightningMap {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly _texture: THREE.DataTexture;
  private readonly _from = { value: new Float32Array(STOPS) };

  constructor(
    world: DustWorld,
    options: {
      columns: number;
      rows: number;
      inks: readonly string[];
      renderOrder: number;
    }
  ) {
    const { columns, rows } = options;
    const texture = new THREE.DataTexture(
      new Uint8Array(columns * rows),
      columns,
      rows,
      THREE.RedFormat
    );
    texture.wrapS = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    this._texture = texture;
    const near = { value: 1 };
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin : la carte avance plus que lui.
      polygonOffset: true,
      polygonOffsetFactor: -32,
      polygonOffsetUnits: -32,
    });
    material.name = 'lightning_map';
    chainOnBeforeCompile(material, (shader) => {
      Object.assign(shader.uniforms, {
        uFlashes: { value: texture },
        uFrom: this._from,
        uInks: { value: options.inks.map((ink) => new THREE.Color(ink)) },
        uNear: near,
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vFlashAt;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFlashAt = uv;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vFlashAt;
uniform sampler2D uFlashes;
uniform float uFrom[${STOPS}];
uniform vec3 uInks[${STOPS}];
uniform float uNear;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float flashes = texture2D( uFlashes, vFlashAt ).r * 255.0;
vec3 ink = uInks[0];
float ground = uFrom[0] * 0.55;
float veil = smoothstep( ground, uFrom[0], flashes ) * 0.34;
for ( int i = 1; i < ${STOPS}; i++ ) {
  float part = smoothstep( uFrom[i - 1], uFrom[i], flashes );
  ink = mix( ink, uInks[i], part );
  veil += part * 0.14;
}
diffuseColor = vec4( ink, veil * uNear );
if ( diffuseColor.a < 0.004 ) discard;`
        );
    });
    material.customProgramCacheKey = () => 'lightning-map-v1';
    world.adoptOverlayMaterial(material);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material);
    this.mesh.name = 'lightning_map';
    this.mesh.renderOrder = options.renderOrder;
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    const axis = (x: number, y: number, z: number): number =>
      world.layerRadius *
      SHELL *
      (world.figure ? figureRadius(world.figure, x, y, z) : 1);
    this.mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
    const eye = new THREE.Vector3();
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      near.value = THREE.MathUtils.smoothstep(
        eye.length() * SHELL,
        FADE.gone,
        FADE.full
      );
    };
    world.attachSpinningChild(this.mesh);
  }

  /** Pose une carte, du sud au nord, et l'octet où commence chaque couleur. */
  setMap(map: Uint8Array, from: readonly number[]): void {
    (this._texture.image.data as Uint8Array).set(map);
    this._texture.needsUpdate = true;
    this._from.value.set(from);
  }
}
