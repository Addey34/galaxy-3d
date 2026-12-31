import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MAGNETIC_SHIELDS } from '@/config/magneticShields';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { FRONTIER_VIEWS, shieldPlanet, shieldView } from './frontierView';
import { geographicToLocalDirection } from './frames';
import { shieldProfile, shieldRadius } from './magnetopause';

describe('forme d’un bouclier magnétique', () => {
  it('commence au nez et s’ouvre vers la queue', () => {
    expect(shieldRadius(10, 0.585, 0)).toBe(10);
    const profile = shieldProfile(10, 0.585, 30);
    expect(profile[0]).toEqual([10, 0]);
    expect(profile.at(-1)![0]).toBeCloseTo(-30, 6);
    for (let i = 1; i < profile.length; i++) {
      expect(profile[i]![0]).toBeLessThan(profile[i - 1]![0]);
      expect(profile[i]![1]).toBeGreaterThan(profile[i - 1]![1]);
    }
  });

  // Winslow et al. 2013, résumé : « a radius of ~2.7 RM at a distance of 3 RM downstream », pour un nez moyen à 1,45.
  it('retrouve la queue mesurée derrière Mercure', () => {
    const { flare } = MAGNETIC_SHIELDS.mercury;
    expect(shieldProfile(1.45, flare, 3).at(-1)![1]).toBeCloseTo(2.7, 1);
  });
});

describe('données des boucliers', () => {
  // Les inclinaisons des fiches du NSSDCA (Earth : pôle à 80,65° N), lues le 2026-12-31.
  it.each([
    ['earth', 9.35],
    ['jupiter', 9.4],
    ['uranus', 58.6],
    ['neptune', 46.9],
  ] as const)('%s : son axe penche de %f°', (planet, tilt) => {
    const axis = geographicToLocalDirection(...MAGNETIC_SHIELDS[planet].pole!);
    const angle = THREE.MathUtils.radToDeg(
      axis.angleTo(new THREE.Vector3(0, 1, 0))
    );
    expect(angle).toBeCloseTo(tilt, 1);
  });

  it('compte en rayons équatoriaux, et nomme six planètes', () => {
    const planets = FRONTIER_VIEWS.map(shieldPlanet).filter((p) => p !== null);
    expect(planets.sort()).toEqual(Object.keys(MAGNETIC_SHIELDS).sort());
    for (const planet of planets) {
      const { unitKm, noses } = MAGNETIC_SHIELDS[planet];
      const mean = Number(CELESTIAL_CONFIG.bodies[planet]!.realData!.radiusKm);
      expect(Math.abs(unitKm / mean - 1), planet).toBeLessThan(0.04);
      expect([...noses].sort((a, b) => a - b)).toEqual(noses);
      expect(shieldView(planet)).toBe(`${planet}Shield`);
    }
    expect(shieldView('venus')).toBeUndefined();
    expect(shieldPlanet('oort')).toBeNull();
  });

  // Ce que les textes de la carte disent en kilomètres.
  it.each([
    ['mercury', 1.45 - 1, 1_100],
    ['earth', 10.149, 65_000],
    ['jupiter', 63, 4_500_000],
    ['jupiter', 92, 6_600_000],
    ['saturn', 22, 1_300_000],
    ['saturn', 27, 1_600_000],
    ['uranus', 18, 460_000],
    ['neptune', 26.5, 660_000],
  ] as const)('%s, %f rayons', (planet, radii, km) => {
    const { unitKm } = MAGNETIC_SHIELDS[planet];
    expect(Math.abs((radii * unitKm) / km - 1)).toBeLessThan(0.02);
  });
});
