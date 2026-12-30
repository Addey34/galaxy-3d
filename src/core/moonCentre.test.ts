import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { horizonsServiceFromDisk } from './horizonsTestFixture';
import { UNFILED_CENTRES } from './moonCentre';
import { EphemerisService } from './EphemerisService';
import { CELESTIAL_CONFIG } from '@/config/bodies';

const KM_PER_AU = 149_597_870.7;

describe('la Lune comme centre d’une sonde', () => {
  const service = horizonsServiceFromDisk();
  const date = new Date('2026-12-30T00:00:00Z');

  it('la Lune se lit autour de la Terre dessinée, sans devenir un corps à fichier', () => {
    const earth = service.getHeliocentricAU('earth', date)!;
    const km = service.getCentreAU('moon', date)!.distanceTo(earth) * KM_PER_AU;
    // Périgée et apogée extrêmes de la Lune.
    expect(km).toBeGreaterThan(356_000);
    expect(km).toBeLessThan(407_000);
    expect(service.getHeliocentricAU('moon', date)).toBeNull();
  });

  it('c’est la Lune DESSINÉE, au kilomètre près : la règle même d’OrbitalMechanics', () => {
    // La Terre dessinée est au barycentre Terre-Lune ; une Lune comptée depuis le vrai centre de la Terre
    // tombait 4 700 km à côté, et tout ce qui vole au ras d'elle avec (défaut trouvé le 2026-12-30).
    const earth = CELESTIAL_CONFIG.bodies.earth!;
    const moon = earth.satellites!.moon!;
    const ephemeris = new EphemerisService();
    for (const day of [0, 7, 14, 21]) {
      const at = new Date(date.getTime() + day * 86_400_000);
      const drawn = service
        .getHeliocentricAU('earth', at)!
        .add(
          ephemeris.getParentRelativeAU(
            moon.astroBody!,
            earth.positionBody ?? earth.astroBody!,
            at
          )
        );
      expect(
        service.getCentreAU('moon', at)!.distanceTo(drawn) * KM_PER_AU
      ).toBeLessThan(1);
    }
  });

  it('un corps à fichier garde sa position, et un inconnu n’en reçoit pas', () => {
    expect(service.getCentreAU('mars', date)!.toArray()).toEqual(
      service.getHeliocentricAU('mars', date)!.toArray()
    );
    expect(service.getCentreAU('vulcain', date)).toBeNull();
  });

  it('LRO vole au ras de la Lune : son segment lunaire l’emporte sur celui de la Terre', () => {
    const from = Date.UTC(2010, 0, 1);
    let lowest = Infinity;
    let highest = 0;
    for (let i = 0; i < 400; i++) {
      const at = new Date(from + i * 37 * 60_000);
      const km =
        service
          .getHeliocentricAU('lro', at)!
          .distanceTo(service.getCentreAU('moon', at)!) * KM_PER_AU;
      lowest = Math.min(lowest, km);
      highest = Math.max(highest, km);
    }
    // Orbite de cartographie de 2010 : une cinquantaine de kilomètres d'altitude, rayon lunaire 1 737 km.
    expect(lowest).toBeGreaterThan(1_737);
    expect(highest).toBeLessThan(1_737 + 120);
  });

  it('la dérivation géocentrique est celle d’astronomy-engine, dans le repère de la scène', () => {
    const relative = UNFILED_CENTRES.moon!.relativeAU(date);
    // Inclinaison de 5,3° au plus sur l'écliptique : la Lune reste près du plan de la scène.
    expect(Math.abs(relative.y) / relative.length()).toBeLessThan(
      Math.sin(THREE.MathUtils.degToRad(5.4))
    );
  });
});
