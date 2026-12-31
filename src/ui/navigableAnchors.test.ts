import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { HorizonsEphemerisService } from '@/core/HorizonsEphemerisService';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import { MARKER_FRAMING_RADIUS } from '@/config/navigable';
import { ORBIT_VIEW_SEPARATIONS } from '@/core/viewAngles';
import { createNavigableAnchors, type Primary } from './navigableAnchors';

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

describe('un engin en orbite se regarde avec l’astre dont il fait le tour', () => {
  const planet = { group: new THREE.Group() } as unknown as CameraTarget;
  /** L'engin à 0,001 UA de sa planète, elle-même à 1 UA du Soleil. */
  function orbiting(primary: Primary | null, ready = { value: true }) {
    let asked = 0;
    const horizons = {
      getHeliocentricAU: () =>
        ready.value ? new THREE.Vector3(1.001, 0, 0) : null,
      publishes: () => true,
    } as unknown as HorizonsEphemerisService;
    const anchors = createNavigableAnchors(
      new THREE.Scene(),
      horizons,
      (out, _name, posAU) => out.copy(posAU).multiplyScalar(35),
      () => DATE,
      () => (asked++, primary)
    );
    return { target: anchors.targets[NAME]!, asked: () => asked };
  }
  const primary: Primary = {
    target: planet,
    helioAU: new THREE.Vector3(1, 0, 0),
  };

  it('en Explo, la distance d’arrivée tient les deux dans l’image', () => {
    const { target } = orbiting(primary);
    expect(target.getArrivalDistance!('explo')).toBeCloseTo(
      0.001 * 35 * ORBIT_VIEW_SEPARATIONS,
      9
    );
    expect(target.getPrimary!()).toBe(planet);
    // Le demi-champ vertical d'Explo (27,5 degrés) couvre plus que l'écart.
    expect(
      ORBIT_VIEW_SEPARATIONS * Math.tan((27.5 * Math.PI) / 180)
    ).toBeGreaterThan(1);
    expect(target.getFrameRadius!('explo')).toBeLessThan(MARKER_FRAMING_RADIUS);
  });

  it('en Éducatif et loin de tout astre, rien ne change', () => {
    expect(orbiting(primary).target.getArrivalDistance!('educ')).toBe(
      undefined
    );
    const alone = orbiting(null).target;
    expect(alone.getArrivalDistance!('explo')).toBe(undefined);
    expect(alone.getPrimary!()).toBe(undefined);
    expect(alone.getFrameRadius!('explo')).toBe(MARKER_FRAMING_RADIUS);
  });

  it('une position en route n’est pas retenue comme réponse, une réponse n’est calculée qu’une fois', () => {
    const ready = { value: false };
    const { target, asked } = orbiting(primary, ready);
    expect(target.getArrivalDistance!('explo')).toBe(undefined);
    ready.value = true;
    expect(target.getArrivalDistance!('explo')).toBeGreaterThan(0);
    const before = asked();
    target.getArrivalDistance!('explo');
    target.getPrimary!();
    expect(asked()).toBe(before);
  });
});
