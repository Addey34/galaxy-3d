/**
 * GAL-EXPLORATION-ACCESS-001 : le menu XR redimensionne son canevas quand une page a une autre hauteur. Contrat de
 * Three.js : la taille d'une image déjà téléversée ne change pas, la texture doit être recréée (et l'ancienne
 * libérée) ; elle ne l'est que si la hauteur change.
 */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDestinationMenu, type MenuEntry } from './webxrMenu';

const rows = (n: number): MenuEntry[] =>
  Array.from({ length: n }, (_, i) => ({ name: `r${i}`, label: `Ligne ${i}` }));

describe('menu XR : texture et canevas', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => null,
      }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const material = (m: ReturnType<typeof createDestinationMenu>) =>
    m.mesh.material as THREE.MeshBasicMaterial;

  it('garde la même texture quand la hauteur ne change pas', () => {
    const menu = createDestinationMenu(rows(5));
    const first = material(menu).map!;
    const dispose = vi.spyOn(first, 'dispose');
    menu.setEntries(rows(5));
    expect(material(menu).map).toBe(first);
    expect(dispose).not.toHaveBeenCalled();
  });

  it('recrée la texture et libère l’ancienne quand la hauteur change', () => {
    const menu = createDestinationMenu(rows(8));
    const first = material(menu).map!;
    const disposeFirst = vi.spyOn(first, 'dispose');
    const geometry = menu.mesh.geometry;
    const disposeGeometry = vi.spyOn(geometry, 'dispose');
    menu.setEntries(rows(3));
    const second = material(menu).map!;
    expect(second).not.toBe(first);
    expect(disposeFirst).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
    expect(menu.mesh.geometry).not.toBe(geometry);
    // Le canevas de la nouvelle texture est celui qui a la nouvelle hauteur.
    const canvas = second.image as { height: number };
    const before = canvas.height;
    // Retour aux destinations (autre hauteur) : nouvelle texture, la précédente libérée.
    const disposeSecond = vi.spyOn(second, 'dispose');
    menu.setEntries(rows(8));
    expect(canvas.height).toBeGreaterThan(before);
    expect(material(menu).map).not.toBe(second);
    expect(disposeSecond).toHaveBeenCalledTimes(1);
  });

  it('garde le matériau et un cadrage cohérent avec la hauteur', () => {
    const menu = createDestinationMenu(rows(8));
    const mat = material(menu);
    const tall = (menu.mesh.geometry as THREE.PlaneGeometry).parameters.height;
    menu.setEntries(rows(3));
    expect(material(menu)).toBe(mat);
    const short = (menu.mesh.geometry as THREE.PlaneGeometry).parameters.height;
    expect(short).toBeLessThan(tall);
    // La première ligne reste dans le plan, sous son bord haut.
    menu.mesh.visible = true;
    const p = menu.rowPosition('r0')!;
    expect(p.y).toBeLessThan(short / 2);
    expect(p.y).toBeGreaterThan(-short / 2);
    expect(menu.rowNames()).toEqual(['r0', 'r1', 'r2']);
  });
});
