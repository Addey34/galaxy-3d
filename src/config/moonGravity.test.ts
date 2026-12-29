import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import manifestJson from '../../public/assets/ephemerides/manifest.json';
import {
  withPublishedDynamics,
  type HorizonsBodyManifest,
} from '@/core/HorizonsEphemerisService';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import {
  MOON_STEP_FRACTION,
  propagateOblate,
  type Oblateness,
} from '@/core/oblatePropagation';
import { flattenBodies } from './catalog';
import { CELESTIAL_CONFIG } from './bodies';
import snapshot from './factSources.snapshot.json';
import { bodyDynamics } from './gravity';

/**
 * LES LUNES TOURNENT SOUS LA GRAVITÉ PUBLIÉE DE LEUR PLANÈTE (2026-12-28).
 *
 * `pnpm ephemeris:oblateness` écrit au manifeste la masse, le J2, le J4 et le rayon de l'éphéméride du JPL qui a produit nos
 * fichiers, et pour chaque lune la masse autour de laquelle elle tourne. Ces gardes refont le compte par un autre chemin (l'ordre
 * des PÉRIODES du catalogue, le script prenant celui des distances du JPL), et prouvent que la scène s'en sert.
 */
const entries = Object.entries(
  manifestJson.bodies as unknown as Record<string, HorizonsBodyManifest>
);
const models = snapshot.satelliteEphemerides.bodies as Record<
  string,
  {
    gmKm3S2: number;
    radiusKm: number;
    j2: number;
    j4: number;
    moonGmKm3S2: Record<string, number>;
  }
>;
const naifIdOf = (name: string): number | undefined =>
  (snapshot.naifRotation.bodies as Record<string, { naifId: number }>)[name]
    ?.naifId;
const catalogue = flattenBodies(CELESTIAL_CONFIG);
const moons = entries.filter(
  ([, e]) => e.segmentOf === undefined && e.center! in models
);

describe('la gravité publiée au manifeste', () => {
  it('chaque planète porte le modèle relevé dans l’éphéméride de ses lunes', () => {
    for (const [planet, model] of Object.entries(models)) {
      const published = entries.find(([n]) => n === planet)![1].oblateness;
      if (model.j2 === 0) expect(published, planet).toBeUndefined();
      else
        expect(published, planet).toMatchObject({
          gmKm3S2: model.gmKm3S2,
          j2: model.j2,
          j4: model.j4,
          radiusKm: model.radiusKm,
        });
    }
  });

  it('chaque lune tourne autour de sa planète, des lunes intérieures et d’elle-même', () => {
    expect(moons.length).toBeGreaterThan(20);
    const measured: string[] = [];
    for (const [name, entry] of moons) {
      const model = models[entry.center!]!;
      const period = catalogue.get(name)!.realData!.orbitPeriodDays!;
      let expected = model.gmKm3S2;
      for (const other of Object.keys(
        catalogue.get(entry.center!)!.satellites!
      ))
        // Une lune troyenne partage l'orbite de Téthys ou de Dioné, et compte donc leur masse : même période, à la mesure près.
        if (
          catalogue.get(other)!.realData!.orbitPeriodDays! <=
          period * (1 + 1e-4)
        )
          expected += model.moonGmKm3S2[String(naifIdOf(other))] ?? 0;
      if (entry.orbitGmFrom === 'file') {
        measured.push(name);
        expect(Math.abs(entry.orbitGmKm3S2! / expected - 1), name).toBeLessThan(
          3e-4
        );
      } else expect(entry.orbitGmKm3S2! / expected, name).toBeCloseTo(1, 10);
    }
    // Les treize petites lunes intérieures d'Uranus, et elles seules : le JPL les place sur des ellipses qui précessent.
    expect(measured.sort()).toEqual(
      Object.entries(catalogue.get('uranus')!.satellites!)
        .filter(([, moon]) => moon.realData!.orbitPeriodDays! < 1)
        .map(([name]) => name)
        .sort()
    );
  });

  it('chaque lune proche retombe sur son échantillon suivant', () => {
    // C'est ce qui manquait aux lunes d'Uranus (jusqu'à 2 540 km), et ce qu'une masse mal lue referait.
    const service = horizonsServiceFromDisk() as unknown as {
      bodies: Map<
        string,
        {
          samples: Float64Array;
          dynamics: {
            mu: number;
            oblateness?: Oblateness;
            periodDays: number;
          };
        }
      >;
    };
    for (const [name, entry] of moons) {
      const { samples, dynamics } = service.bodies.get(name)!;
      if (!dynamics.oblateness || entry.stepDays < 0.3 * dynamics.periodDays)
        continue;
      const at = (index: number, offset: number): THREE.Vector3 =>
        new THREE.Vector3().fromArray(samples, 6 * index + offset);
      const miss = Array.from({ length: 21 }, (_, k) => {
        const index = Math.floor((k / 21) * (entry.sampleCount - 2));
        return (
          propagateOblate(
            at(index, 0),
            at(index, 3),
            entry.stepDays,
            dynamics.mu,
            dynamics.oblateness!,
            undefined,
            undefined,
            MOON_STEP_FRACTION
          )!.distanceTo(at(index + 1, 0)) * 149_597_870.7
        );
      }).sort((a, b) => a - b);
      expect(miss[10], name).toBeLessThan(400);
    }
  });

  it('la scène s’en sert, et la masse de la fiche seule ne suffirait pas', () => {
    const own = bodyDynamics(CELESTIAL_CONFIG);
    const scene = withPublishedDynamics(own, entries);
    for (const [name, entry] of moons) {
      const flat = models[entry.center!]!.j2 !== 0;
      expect(scene[name]!.oblateness !== undefined, name).toBe(flat);
      expect(scene[name]!.periodDays, name).toBe(own[name]!.periodDays);
      // La même masse à mieux qu'un pour cent : une unité fausse au manifeste se verrait ici.
      expect(scene[name]!.mu / own[name]!.mu, name).toBeCloseTo(1, 2);
      expect(scene[name]!.mu, name).not.toBe(own[name]!.mu);
    }
  });
});

describe('ce que coûterait de s’en passer (falsification permanente)', () => {
  const KM_PER_AU = 149_597_870.7;
  /** Écart maximal, sur vingt dates, entre la scène et la même sans une partie de sa gravité. */
  const shift = (
    name: string,
    planet: string,
    without: (dynamics: { oblateness?: { j4?: number } }) => void
  ): number => {
    const full = horizonsServiceFromDisk();
    const cut = horizonsServiceFromDisk();
    without(
      (
        cut as unknown as {
          bodies: Map<string, { dynamics: { oblateness?: { j4?: number } } }>;
        }
      ).bodies.get(name)!.dynamics
    );
    let worst = 0;
    for (let k = 0; k < 20; k++) {
      const date = new Date(Date.UTC(2026, 0, 3 + 11 * k, 7 * k));
      worst = Math.max(
        worst,
        full
          .getParentRelativeAU(name, planet, date)!
          .distanceTo(cut.getParentRelativeAU(name, planet, date)!) * KM_PER_AU
      );
    }
    return worst;
  };

  it.each([
    ['amalthea', 'jupiter', 5_000, 40],
    ['mimas', 'saturn', 2_000, 15],
    ['enceladus', 'saturn', 1_500, 5],
  ])('%s : la conique seule, puis sans J4', (name, planet, conicKm, noJ4Km) => {
    expect(shift(name, planet, (d) => delete d.oblateness)).toBeGreaterThan(
      conicKm
    );
    expect(
      shift(name, planet, (d) => {
        d.oblateness = { ...d.oblateness, j4: 0 };
      })
    ).toBeGreaterThan(noJ4Km);
  });
});
