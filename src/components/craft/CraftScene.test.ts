import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { HOME_DIRECTION, TIGHT_FIT_PAD } from '@/core/craftFit';
import { CraftScene } from './CraftScene';

/**
 * La scène d'inspection d'un engin : cadrage, pièces éclairées, et surtout LIBÉRATION. Fermer
 * l'inspection doit rendre toute la mémoire GPU qu'elle a prise (géométries, matériaux, textures,
 * y compris les matériaux clonés pour éclairer une pièce).
 */
function craft(): {
  root: THREE.Group;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  texture: THREE.Texture;
} {
  const geometry = new THREE.BoxGeometry(40, 2, 2);
  const texture = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map: texture });
  const arm = new THREE.Mesh(geometry, material);
  arm.name = 'arm';
  const root = new THREE.Group();
  root.add(arm);
  return { root, geometry, material, texture };
}

describe('CraftScene', () => {
  it('ramène un modèle de n’importe quelle unité à une sphère englobante de rayon 1, centrée', () => {
    const scene = new CraftScene(1.6);
    const { root } = craft();
    root.position.set(100, -50, 7);
    scene.useModel(root);
    const box = new THREE.Box3().setFromObject(scene.scene.children.at(-1)!);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    expect(sphere.radius).toBeCloseTo(1, 5);
    expect(sphere.center.length()).toBeLessThan(1e-6);
  });

  it('refuse un fichier sans maillage au lieu de montrer une scène vide', () => {
    expect(() => new CraftScene(1).useModel(new THREE.Group())).toThrow(
      /sans maillage/
    );
  });

  it('libère géométries, matériaux et textures à la fermeture, et deux fois est sans effet', () => {
    const scene = new CraftScene(1);
    const { root, geometry, material, texture } = craft();
    scene.useModel(root);
    const events = { geometry: vi.fn(), material: vi.fn(), texture: vi.fn() };
    geometry.addEventListener('dispose', events.geometry);
    material.addEventListener('dispose', events.material);
    texture.addEventListener('dispose', events.texture);
    scene.dispose();
    scene.dispose();
    expect(events.geometry).toHaveBeenCalledTimes(1);
    expect(events.material).toHaveBeenCalledTimes(1);
    expect(events.texture).toHaveBeenCalledTimes(1);
    expect(scene.scene.children.some((c) => c.type === 'Group')).toBe(false);
  });

  it('éclairer une pièce clone le matériau, le rend à l’extinction et libère le clone', () => {
    const scene = new CraftScene(1);
    const { root, material } = craft();
    scene.useModel(root);
    const mesh = root.getObjectByName('arm') as THREE.Mesh;
    scene.highlight(['arm']);
    const lit = mesh.material as THREE.MeshStandardMaterial;
    expect(lit).not.toBe(material);
    expect(lit.emissiveIntensity).toBeGreaterThan(0);
    const disposeClone = vi.fn();
    lit.addEventListener('dispose', disposeClone);
    scene.highlight(null);
    expect(mesh.material).toBe(material);
    expect(disposeClone).toHaveBeenCalledTimes(1);
    // Un nom absent n'éclaire rien et ne lève pas.
    expect(() => scene.highlight(['absent'])).not.toThrow();
    expect(mesh.material).toBe(material);
  });

  it('compte les triangles réellement présents', () => {
    const scene = new CraftScene(1);
    scene.useModel(craft().root);
    expect(scene.triangleCount()).toBe(12);
  });

  it('le cadrage de départ montre TOUT le modèle : avant le modèle la sphère, ensuite le plus serré qui tient, jamais au-delà du bord', () => {
    const scene = new CraftScene(1.6);
    const sphere = scene.homeDistance();
    scene.useModel(craft().root);
    const tight = scene.homeDistance();
    expect(tight).not.toBe(sphere);
    // La caméra réelle, posée à cette distance par le même chemin que l'inspection, voit tous les sommets.
    scene.camera.position
      .set(...HOME_DIRECTION)
      .normalize()
      .multiplyScalar(tight);
    scene.camera.lookAt(0, 0, 0);
    scene.camera.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    let extent = 0;
    scene.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i += 1) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        v.project(scene.camera);
        extent = Math.max(extent, Math.abs(v.x), Math.abs(v.y));
      }
    });
    expect(extent).toBeLessThanOrEqual(1 - TIGHT_FIT_PAD + 1e-4);
    expect(extent).toBeGreaterThan(0.9);
    // Une autre allure (écran étroit) donne une autre distance, et le cache ne fige pas la première.
    scene.setAspect(0.6);
    expect(scene.homeDistance()).toBeGreaterThan(tight);
  });
});
