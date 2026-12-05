/**
 * Confort de la navigation immersive (GAL-IMMERSIVE-EXPLORATION-003) : un fondu court qui masque le saut
 * d'une téléportation. Une sphère sombre autour de la tête, à l'intérieur de laquelle on voit (face
 * arrière), dont l'opacité suit `core/xrTeleport.fadeOpacity`. Elle ne touche ni la pose de la tête ni
 * l'orientation : seule la scène est cachée un instant. Le saut a lieu à mi-course, quand l'écran est noir.
 */
import * as THREE from 'three';
import { FADE_DURATION_S, fadeOpacity } from '@/core/xrTeleport';

export interface ComfortFade {
  mesh: THREE.Mesh;
  /** Lance un fondu ; `atPeak` est appelé une fois, au plus noir. Un fondu en cours est refusé (`false`). */
  start(atPeak: () => void): boolean;
  /** À appeler à chaque image avec la position de la tête (monde). */
  update(headPosition: THREE.Vector3): void;
  readonly active: boolean;
  /** Arrête tout, sans appeler `atPeak` si le plus noir n'est pas passé. */
  cancel(): void;
}

export function createComfortFade(
  now: () => number = performance.now.bind(performance)
): ComfortFade {
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), material);
  mesh.renderOrder = 1000;
  mesh.frustumCulled = false;
  mesh.visible = false;

  let startedAt: number | null = null;
  let peak: (() => void) | null = null;

  const finish = (): void => {
    startedAt = null;
    peak = null;
    material.opacity = 0;
    mesh.visible = false;
  };

  return {
    mesh,
    get active() {
      return startedAt !== null;
    },
    start(atPeak) {
      if (startedAt !== null) return false;
      startedAt = now();
      peak = atPeak;
      mesh.visible = true;
      return true;
    },
    update(head) {
      if (startedAt === null) return;
      const t = (now() - startedAt) / 1000;
      mesh.position.copy(head);
      if (peak && t >= FADE_DURATION_S / 2) {
        const run = peak;
        peak = null;
        run();
      }
      const opacity = fadeOpacity(t);
      if (opacity === null) {
        // Un saut jamais fait (image tardive) l'est quand même avant de finir : le fondu ne perd pas l'ordre.
        if (peak) peak();
        finish();
        return;
      }
      material.opacity = opacity;
    },
    cancel: finish,
  };
}
