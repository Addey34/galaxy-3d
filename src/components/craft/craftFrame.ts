/** Le cadre d'un modèle chargé (`core/craftFraming`), commun à la scène et à l'inspection. */
import * as THREE from 'three';
import { craftFraming } from '@/core/craftFraming';
import { surfaceSamples } from '@/core/craftView';

/** Au-delà, on échantillonne : le cadre n'a pas besoin de chacun des 300 000 triangles de Roman. */
const MAX_TRIANGLES = 40_000;

/** Les triangles d'un objet dans le repère du monde, neuf nombres chacun ; `origin` en est retiré. */
export function craftTriangles(
  object: THREE.Object3D,
  origin = new THREE.Vector3()
): number[] {
  object.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  let total = 0;
  const cornersOf = (mesh: THREE.Mesh): number =>
    mesh.geometry.index?.count ??
    mesh.geometry.getAttribute('position')?.count ??
    0;
  object.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    meshes.push(o as THREE.Mesh);
    total += cornersOf(o as THREE.Mesh) / 3;
  });
  const stride = Math.max(1, Math.floor(total / MAX_TRIANGLES));
  const triangles: number[] = [];
  const p = new THREE.Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    if (!position) continue;
    const index = mesh.geometry.index;
    for (let t = 0; t + 2 < cornersOf(mesh); t += 3 * stride)
      for (let k = 0; k < 3; k += 1) {
        p.fromBufferAttribute(position, index ? index.getX(t + k) : t + k)
          .applyMatrix4(mesh.matrixWorld)
          .sub(origin);
        triangles.push(p.x, p.y, p.z);
      }
  }
  return triangles;
}

export function craftSphere(object: THREE.Object3D): THREE.Sphere {
  const whole = new THREE.Box3()
    .setFromObject(object)
    .getBoundingSphere(new THREE.Sphere());
  const { center, radius } = craftFraming(
    surfaceSamples(craftTriangles(object)),
    {
      center: [whole.center.x, whole.center.y, whole.center.z],
      radius: whole.radius,
    }
  );
  return new THREE.Sphere(new THREE.Vector3(...center), radius);
}
