import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CelestialBodies } from '@/components/systems/SceneSystem';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import type { CelestialBodyConfig } from '@/types';
import { EphemerisService } from './EphemerisService';
import { OrbitalElementsService } from './OrbitalElementsService';
import { OrbitalMechanics } from './OrbitalMechanics';
import { SimulationClock } from './SimulationClock';
import {
  PROFILE_ELEVATION_DEG,
  VIEW_FROM_CLEARANCE,
  clearOfPrimary,
  outsidePrimary,
  profileDirection,
  viewAnglesFromDirection,
  viewFromDistance,
} from './viewAngles';

/**
 * Le seul contrat qui compte : les angles rendus, repassés dans la conversion inverse de
 * Three.js, doivent redonner la direction demandée. Une erreur de convention (azimut mesuré
 * depuis X au lieu de Z, polaire depuis l'équateur au lieu du pôle) cadre la caméra ailleurs
 * sans rien casser d'observable — c'est exactement ce qu'un aller-retour attrape.
 */
describe('angles de caméra depuis une direction', () => {
  it.each([
    ['axe +Z', new THREE.Vector3(0, 0, 1)],
    ['axe +X', new THREE.Vector3(1, 0, 0)],
    ['axe -X', new THREE.Vector3(-1, 0, 0)],
    ['pôle nord', new THREE.Vector3(0, 1, 0)],
    ['oblique', new THREE.Vector3(0.3, -0.5, 0.81)],
  ] as const)('retrouve la direction %s', (_label, direction) => {
    const angles = viewAnglesFromDirection(direction)!;
    const back = new THREE.Vector3().setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(angles.polarDeg),
      THREE.MathUtils.degToRad(angles.azimuthDeg)
    );
    const unit = direction.clone().normalize();
    expect(back.x).toBeCloseTo(unit.x, 6);
    expect(back.y).toBeCloseTo(unit.y, 6);
    expect(back.z).toBeCloseTo(unit.z, 6);
  });

  it('refuse une direction nulle plutôt que de rendre des angles arbitraires', () => {
    expect(viewAnglesFromDirection(new THREE.Vector3())).toBeNull();
  });
});

describe('viewFromDistance (ligne 45.2)', () => {
  it('sort la caméra de la Terre : le cas mesuré de la Lune éclipsée en Éducatif', () => {
    // Lune à 2,24 de la Terre (rayon 1), cadrée à 2,0 : la caméra était à 0,24 du centre.
    const distance = viewFromDistance(2, 2.24, 1);
    expect(distance).toBeCloseTo(2.24 - VIEW_FROM_CLEARANCE, 9);
    expect(2.24 - distance).toBeGreaterThan(1);
  });

  it('garde la distance courante quand la caméra est déjà hors du corps', () => {
    expect(viewFromDistance(2, 30, 1)).toBe(2);
  });

  it('garde la distance courante quand la cible touche presque le corps', () => {
    expect(viewFromDistance(2, 1, 1)).toBe(2);
    expect(viewFromDistance(2, Number.NaN, 1)).toBe(2);
  });
});

describe('profileDirection (lot 58)', () => {
  it.each([
    ['Soleil sur -X', new THREE.Vector3(-35, 0, 0)],
    ['Soleil sur +Z', new THREE.Vector3(0, 0, 12)],
    ['Soleil oblique', new THREE.Vector3(3, 0, -4)],
  ] as const)(
    'regarde à angle droit du corps, élevé côté nord, le corps à DROITE (%s)',
    (_label, toReference) => {
      const side = profileDirection(toReference)!;
      expect(side.length()).toBeCloseTo(1, 9);
      expect(side.y).toBeCloseTo(
        Math.sin(THREE.MathUtils.degToRad(PROFILE_ELEVATION_DEG)),
        9
      );
      // Perpendiculaire au corps : la limite du jour et de la nuit est alors une droite.
      expect(side.dot(toReference)).toBeCloseTo(0, 9);
      // La caméra est en `side` et regarde la cible : avant = -side, haut ≈ +Y.
      const right = new THREE.Vector3()
        .crossVectors(side.clone().negate(), new THREE.Vector3(0, 1, 0))
        .normalize();
      expect(right.dot(toReference.clone().normalize())).toBeCloseTo(1, 9);
    }
  );

  it('refuse un corps à la verticale de la cible, où aucun profil n’est défini', () => {
    expect(profileDirection(new THREE.Vector3(0, 5, 0))).toBeNull();
    expect(profileDirection(new THREE.Vector3())).toBeNull();
  });
});

/**
 * CHOISIR UNE LUNE MONTRE CETTE LUNE (2026-12-26), pour toutes celles du catalogue, tout le long de leur orbite et quel que soit le
 * côté du Soleil. La vue d'arrivée ordinaire, elle, tombait dans la planète ou derrière elle : c'est le témoin.
 */
describe('clearOfPrimary, en mode éducatif', () => {
  const mechanics = new OrbitalMechanics(
    new SimulationClock(),
    new EphemerisService(),
    new OrbitalElementsService(),
    { getHeliocentricAU: () => null, getParentRelativeAU: () => null },
    CELESTIAL_CONFIG,
    {} as CelestialBodies
  );
  const configs = new Map<string, CelestialBodyConfig>();
  const moons: { name: string; parent: string }[] = [];
  forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
    configs.set(name, config);
    if (parentName !== null && config.frame === 'parentRelative')
      moons.push({ name, parent: parentName });
  });

  /** Distance du centre de la planète au segment lune-caméra, et à la caméra. */
  const gaps = (
    direction: THREE.Vector3,
    toPrimary: THREE.Vector3,
    distance: number
  ): { line: number; camera: number } => {
    const camera = direction.clone().multiplyScalar(distance);
    const line = new THREE.Line3(new THREE.Vector3(), camera);
    return {
      line: line
        .closestPointToPoint(toPrimary, true, new THREE.Vector3())
        .distanceTo(toPrimary),
      camera: camera.distanceTo(toPrimary),
    };
  };

  const hiddenBefore = new Set<string>();
  it.each(moons)('$name se voit devant ou à côté de $parent', (moon) => {
    const cfg = configs.get(moon.name)!;
    const primaryRadius = configs.get(moon.parent)!.radius;
    const distance = cfg.cameraDistance!.educ;
    const points = mechanics.computeOrbitPoints(
      moon.name,
      cfg,
      new Date('2026-03-15T00:00:00Z'),
      48
    )!;
    for (let i = 0; i < points.length; i += 3)
      for (let side = 0; side < 8; side++) {
        const angle = (side * Math.PI) / 4;
        const toSun = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const across = new THREE.Vector3(-toSun.z, 0, toSun.x);
        // La vue d'arrivée de `CameraSystem._threeQuarterView`.
        const direction = toSun
          .clone()
          .multiplyScalar(0.82)
          .addScaledVector(across, 0.45)
          .add(new THREE.Vector3(0, 0.35, 0))
          .normalize();
        const toPrimary = new THREE.Vector3().fromArray(points, i).negate();
        if (gaps(direction, toPrimary, distance).line < primaryRadius)
          hiddenBefore.add(moon.name);
        const clear = clearOfPrimary({
          direction,
          toPrimary,
          toSun,
          distance,
          primaryRadius,
          radius: cfg.radius,
        });
        expect(clear.length()).toBeCloseTo(1, 9);
        const { line, camera } = gaps(clear, toPrimary, distance);
        expect(line).toBeGreaterThan(primaryRadius);
        expect(camera).toBeGreaterThan(primaryRadius);
        // Le suivi n'a rien à corriger à l'image d'après : pas d'à-coup à la fin du vol.
        expect(
          outsidePrimary(
            clear.clone().multiplyScalar(distance),
            toPrimary,
            primaryRadius,
            cfg.radius
          )
        ).toBeNull();
        // Et du côté du jour, au pire de profil.
        expect(clear.dot(toSun)).toBeGreaterThan(0);
      }
  });

  const crossed = new Set<string>();
  it.each(moons)(
    'temps accéléré : $parent ne traverse jamais la caméra qui suit $name',
    (moon) => {
      const cfg = configs.get(moon.name)!;
      const primaryRadius = configs.get(moon.parent)!.radius;
      const points = mechanics.computeOrbitPoints(
        moon.name,
        cfg,
        new Date('2026-03-15T00:00:00Z'),
        360
      )!;
      // La vue demandée reste fixe pendant que la lune fait le tour, de près comme après un recul.
      for (const zoom of [0.6, 1, 1.4, 2]) {
        const offset = new THREE.Vector3(0.82, 0.35, 0.45).setLength(
          zoom * cfg.cameraDistance!.educ
        );
        for (let i = 0; i < points.length; i += 3) {
          const toPrimary = new THREE.Vector3().fromArray(points, i).negate();
          if (offset.distanceTo(toPrimary) < primaryRadius)
            crossed.add(moon.name);
          const clear = outsidePrimary(
            offset,
            toPrimary,
            primaryRadius,
            cfg.radius
          );
          if (clear) expect(clear.length()).toBeCloseTo(1, 9);
          const camera = clear
            ? clear.multiplyScalar(offset.length())
            : offset.clone();
          expect(camera.distanceTo(toPrimary)).toBeGreaterThan(primaryRadius);
        }
      }
    }
  );

  it('la contourne sans à-coup, dans le temps comme au zoom, et rend la vue demandée', () => {
    // La Lune en Éduc. : Terre à 2,24 rayons, vue demandée 20° au-dessus du plan de l'orbite.
    const asked = new THREE.Vector3(0.94, 0.342, 0).normalize();
    const shown = (angle: number, distance: number): THREE.Vector3 =>
      outsidePrimary(
        asked.clone().multiplyScalar(distance),
        new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(
          2.24
        ),
        1,
        0.27
      ) ?? asked.clone();
    const step = 1e-3;
    let moved = 0;
    for (const distance of [1.3, 1.9, 2, 2.24, 2.7, 3.2, 3.8])
      for (let angle = -Math.PI; angle < Math.PI; angle += step) {
        const here = shown(angle, distance);
        moved = Math.max(moved, here.angleTo(asked));
        // La vue passe au-dessus du pôle : au pire quelques fois plus vite que la planète ne tourne.
        expect(here.angleTo(shown(angle + step, distance))).toBeLessThan(
          6 * step
        );
      }
    expect(moved).toBeGreaterThan(0.1);
    for (const angle of [0, 0.2, 0.5])
      for (let distance = 1; distance < 4.6; distance += step)
        expect(
          shown(angle, distance).angleTo(shown(angle, distance + step))
        ).toBeLessThan(0.05);
    expect(shown(Math.PI / 2, 2).angleTo(asked)).toBe(0);
    // De loin, la Lune passe derrière la Terre comme dans le ciel : on ne la suit pas des yeux.
    expect(shown(0, 4.5).angleTo(asked)).toBe(0);
  });

  it('le défaut existait bien : sans elle, ces lunes-là disparaissaient', () => {
    expect([...crossed]).toEqual(
      expect.arrayContaining(['amalthea', 'mimas', 'proteus', 'moon'])
    );
    expect([...hiddenBefore]).toEqual(
      expect.arrayContaining(['amalthea', 'mimas', 'proteus', 'moon', 'selam'])
    );
  });

  it('ne touche pas une vue que rien ne gêne, ni une vue prise depuis la planète', () => {
    const toPrimary = new THREE.Vector3(2.24, 0, 0);
    const scene = { toPrimary, primaryRadius: 1, radius: 0.27 };
    const free = new THREE.Vector3(-1, 1, 0).normalize();
    const toSun = new THREE.Vector3(0, 0, 1);
    expect(
      clearOfPrimary({ ...scene, direction: free, toSun, distance: 2 })
    ).toEqual(free);
    // `viewFromBody` : la caméra entre la Terre et la Lune, hors de la Terre.
    const fromEarth = new THREE.Vector3(1, 0, 0);
    const distance = viewFromDistance(2, 2.24, 1);
    expect(
      clearOfPrimary({ ...scene, direction: fromEarth, toSun, distance })
    ).toEqual(fromEarth);
  });
});
