/**
 * LA CARTE D'UN AUTRE ÂGE POSÉE SUR LA TERRE (lot 63) : une coque opaque au-dessus du sol et des nuages d'aujourd'hui, éclairée par le même
 * Soleil. C'est une CARTE, pas une photo : sa nuit reste lisible (`emissive`), et de près elle s'efface, une maille faisant 20 km.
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
/** Sous cette altitude, en part du rayon (environ 300 km), la carte laisse voir le sol d'aujourd'hui. */
const CLEAR_BELOW = 1.047;

export class AncientEarth {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly _next: { value: THREE.Texture | null } = { value: null };
  private readonly _share = { value: 0 };
  private _close = false;

  constructor(world: DustWorld, first: THREE.Texture) {
    const material = createShadowAwareStandardMaterial(
      {
        map: first,
        emissiveMap: first,
        emissive: 0xffffff,
        emissiveIntensity: NIGHT,
        roughness: 1,
        metalness: 0,
        // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin : la carte avance plus que lui.
        polygonOffset: true,
        polygonOffsetFactor: -32,
        polygonOffsetUnits: -32,
      },
      { noSpecular: true }
    );
    material.name = 'ancient_earth';
    this._next.value = first;
    chainOnBeforeCompile(material, (shader) => {
      shader.uniforms['uNextMap'] = this._next;
      shader.uniforms['uShare'] = this._share;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uNextMap;
uniform float uShare;`
        )
        .replace(
          '#include <map_fragment>',
          `vec4 ancient = mix( texture2D( map, vMapUv ), texture2D( uNextMap, vMapUv ), uShare );
diffuseColor *= ancient;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance *= ancient.rgb;'
        );
    });
    material.customProgramCacheKey = () => 'ancient-earth-v1';
    world.adoptOverlayMaterial(material);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material);
    this.mesh.name = 'ancient_earth';
    this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    const axis = (x: number, y: number, z: number): number =>
      world.layerRadius *
      SHELL *
      (world.figure ? figureRadius(world.figure, x, y, z) : 1);
    this.mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
    world.attachSpinningChild(this.mesh);
  }

  /** Les deux cartes entre lesquelles on passe, et où on en est. */
  blend(from: THREE.Texture, to: THREE.Texture, share: number): void {
    const { material } = this.mesh;
    material.map = material.emissiveMap = from;
    this._next.value = to;
    this._share.value = share;
  }

  private readonly _eye = new THREE.Vector3();
  /** Montre la carte, sauf de trop près. Rend ce qui est à l'écran. */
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
