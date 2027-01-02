/**
 * UN FOND DE CARTE POUR LA TERRE (lot 76) : les terres et les mers en deux couleurs unies, lisibles de nuit comme de jour, sous ce qu'une couche
 * dessine à plat par-dessus (`ui/magneticLayer`).
 */
import * as THREE from 'three';
import { createInkShell } from './inkShell';
import type { DustWorld } from './MarsDust';

export class PlainMapShell {
  readonly mesh: THREE.Mesh;
  private readonly _sea: { value: THREE.Texture | null } = { value: null };

  constructor(world: DustWorld, order: number) {
    this.mesh = createInkShell(world, {
      name: 'plain_map',
      height: 1.01,
      order,
      veil: 0.97,
      stops: [
        [0, '#56625c'],
        [1, '#0d3050'],
      ],
      uniforms: { uSea: this._sea },
      pars: 'uniform sampler2D uSea;',
      amount:
        'float amount = smoothstep( 0.35, 0.65, texture2D( uSea, vInkAt ).r );',
    });
  }

  /** La carte des mers de la Terre, au palier qu'elle a chargé. */
  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }
}
