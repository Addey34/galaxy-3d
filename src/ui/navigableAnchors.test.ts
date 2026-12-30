import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { HorizonsEphemerisService } from '@/core/HorizonsEphemerisService';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import { createNavigableAnchors } from './navigableAnchors';

const NAME = SPACECRAFT_MISSIONS[0]!.name;
const DATE = new Date('2026-12-30T00:00:00Z');

/** Une sonde qui répond (ou pas), et dont le fichier couvre (ou pas) la date. */
function anchorsWith(source: { position: boolean; published: boolean }) {
  const horizons = {
    getHeliocentricAU: () =>
      source.position ? new THREE.Vector3(1, 0, 0) : null,
    publishes: () => source.published,
  } as unknown as HorizonsEphemerisService;
  const anchors = createNavigableAnchors(
    new THREE.Scene(),
    horizons,
    (out, _name, posAU) => out.copy(posAU).multiplyScalar(35),
    () => DATE
  );
  // Aucune image n'a encore été rendue : c'est l'état où l'adresse d'une page choisit la sonde.
  return { anchors, target: anchors.targets[NAME]! };
}

describe('une sonde qui n’a de place nulle part se dit telle', () => {
  it('hors de sa trajectoire publiée, avant même la première image', () => {
    const { target } = anchorsWith({ position: false, published: false });
    expect(target.isNowhere!()).toBe(true);
  });

  it('mais pas quand sa position est seulement en route', () => {
    const { target } = anchorsWith({ position: false, published: true });
    expect(target.isNowhere!()).toBe(false);
  });

  it('ni quand elle a déjà été placée : son ancre est restée là, loin du Soleil', () => {
    const source = { position: true, published: true };
    const { anchors, target } = anchorsWith(source);
    anchors.update(DATE, 0);
    source.position = source.published = false;
    anchors.update(DATE, 0);
    expect(anchors.isAvailable(NAME)).toBe(false);
    expect(target.isNowhere!()).toBe(false);
  });

  it('et sa distance reste modifiable : l’approche d’un engin l’écrit, puis la rend', () => {
    const { target } = anchorsWith({ position: true, published: true });
    target.cameraDistance = { educ: 1, explo: 1 };
    expect(target.cameraDistance).toEqual({ educ: 1, explo: 1 });
  });
});
