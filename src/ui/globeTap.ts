/** TOUCHER UN GLOBE (lots 73 et 74) : l'endroit sous le doigt, sans bouger la caméra. Un glissé tourne le globe, il ne touche rien. */
import * as THREE from 'three';
import { pickGeographic } from '@/core/surfacePick';
import type { PublicAPI } from '@/SolarSystemApp';

/** Au-delà, le doigt a tourné le globe. */
const TAP_PX = 6;

export function onGlobeTap(
  { cameraSystem, sceneSystem }: PublicAPI,
  world: string,
  active: () => boolean,
  tapped: (lat: number, lon: number) => void
): void {
  const { camera } = cameraSystem;
  const canvas = cameraSystem.renderer.domElement;
  let pressed: { id: number; x: number; y: number } | null = null;
  canvas.addEventListener(
    'pointerdown',
    ({ isPrimary, pointerId, clientX, clientY }) => {
      pressed = isPrimary ? { id: pointerId, x: clientX, y: clientY } : null;
    }
  );
  canvas.addEventListener('pointerup', ({ pointerId, clientX, clientY }) => {
    const start = pressed;
    pressed = null;
    const globe = sceneSystem.getBody(world);
    if (
      !start ||
      start.id !== pointerId ||
      Math.hypot(clientX - start.x, clientY - start.y) > TAP_PX ||
      !globe ||
      !active()
    )
      return;
    const rect = canvas.getBoundingClientRect();
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const direction = new THREE.Vector3(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
      0.5
    )
      .unproject(camera)
      .sub(origin)
      .normalize();
    const hit = pickGeographic(origin, direction, globe);
    if (hit) tapped(hit.latitudeDeg, hit.longitudeDeg);
  });
}
