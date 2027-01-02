/**
 * UNE CARTE DE MESURES POSÉE SUR UN GLOBE (lots 73 et 74) : une coque qui ne dépend pas du Soleil, pour se lire de nuit comme de jour, et qui
 * montre les couleurs de sa légende (`core/filmicInk`). Ce que vaut un point est écrit par qui s'en sert, en GLSL, d'après `vInkAt` : 0 à 1 de
 * 180° ouest à 180° est, 0 à 1 du sud au nord. `vInkDir` est la direction du point, pour ce qui se lit près d'un pôle.
 */
import * as THREE from 'three';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import { figureRadius } from '@/core/ellipsoid';
import { beforeFilmic } from '@/core/filmicInk';
import { markGlowOccluder } from '@/components/systems/glowSelection';
import type { DustWorld } from './MarsDust';

/** Une valeur, et sa couleur. */
export type InkStop = readonly [number, string];

export interface InkShellOptions {
  readonly name: string;
  /** La hauteur de la coque, en rayons : au-dessus des plus hauts reliefs. */
  readonly height: number;
  readonly order: number;
  readonly veil: number;
  readonly stops: readonly InkStop[];
  readonly uniforms: Record<string, THREE.IUniform>;
  /** Les déclarations, puis ce qui range la valeur du point dans `float amount` (ou l'écarte par `discard`). */
  readonly pars: string;
  readonly amount: string;
  /** Ce qui se trace par-dessus la couleur. */
  readonly over?: string;
}

/** Une texture de mesures : lissée, et qui fait le tour du globe. */
export function measureTexture<T extends THREE.Texture>(texture: T): T {
  texture.wrapS = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export function createInkShell(
  world: DustWorld,
  {
    name,
    height,
    order,
    veil,
    stops,
    uniforms,
    pars,
    amount,
    over = '',
  }: InkShellOptions
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    // Un carreau d'imagerie est avancé vers l'œil d'autant plus que son niveau est fin : la carte avance plus que lui.
    polygonOffset: true,
    polygonOffsetFactor: -32,
    polygonOffsetUnits: -32,
  });
  material.name = name;
  const wanted = stops.map(([, ink]) => new THREE.Color(ink));
  const inks = { value: wanted };
  const count = stops.length;
  chainOnBeforeCompile(material, (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uFrom: { value: stops.map(([value]) => value) },
      uInks: inks,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vInkAt;\nvarying vec3 vInkDir;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvInkAt = uv;\nvInkDir = position;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vInkAt;
varying vec3 vInkDir;
uniform float uFrom[${count}];
uniform vec3 uInks[${count}];
${pars}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${amount}
vec3 ink = uInks[0];
for ( int i = 1; i < ${count}; i++ )
  ink = mix( ink, uInks[i], clamp( ( amount - uFrom[i - 1] ) / ( uFrom[i] - uFrom[i - 1] ), 0.0, 1.0 ) );
diffuseColor = vec4( ink, ${veil.toFixed(2)} );
${over}`
      );
  });
  material.customProgramCacheKey = () => `ink-shell-${name}`;
  world.adoptOverlayMaterial(material);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), material);
  mesh.name = name;
  mesh.renderOrder = order;
  mesh.visible = false;
  mesh.raycast = () => undefined;
  // Une carte presque opaque cache aussi le halo des villes, qui s'ajoute après elle.
  if (veil >= 0.9) markGlowOccluder(mesh);
  let exposure = 0;
  mesh.onBeforeRender = ({ toneMappingExposure }) => {
    if (toneMappingExposure === exposure) return;
    exposure = toneMappingExposure;
    inks.value = wanted.map((ink) => beforeFilmic(ink, exposure));
  };
  const axis = (x: number, y: number, z: number): number =>
    world.layerRadius *
    height *
    (world.figure ? figureRadius(world.figure, x, y, z) : 1);
  mesh.scale.set(axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1));
  world.attachSpinningChild(mesh);
  return mesh;
}
