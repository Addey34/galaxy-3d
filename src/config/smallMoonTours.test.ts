import { describe, expect, it } from 'vitest';
import type { TourStep } from '@/core/tourEngine';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { KM_PER_AU } from '@/core/scaleTransition';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES VISITES DES PETITES LUNES (2026-12-29), une par planète géante : chaque taille, durée et distance de leurs
 * légendes est relue dans le catalogue ou RECALCULÉE sur les positions que l'application sert, puis cherchée dans les
 * quatre langues.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const DEG = Math.PI / 180;
const DAY_MS = 86_400_000;
const FULL_MOON_DEG = (2 * Math.atan(3474.8 / 2 / 384_400)) / DEG;
const PARENT = {
  'jupiter-small-moons': 'jupiter',
  'saturn-ring-moons': 'saturn',
  'uranus-small-moons': 'uranus',
  'neptune-small-moons': 'neptune',
} as const;
type Id = keyof typeof PARENT;
const catalogue = flattenBodies(CELESTIAL_CONFIG);
const horizons = horizonsServiceFromDisk();
const data = (name: string) => catalogue.get(name)!.realData!;
const at = (moon: string, parent: string, date: Date) =>
  horizons.getParentRelativeAU(moon, parent, date)!;
const steps = (id: Id): readonly TourStep[] =>
  TOUR_SCRIPTS.find((s) => s.id === id)!.steps;

/** La légende dite devant un corps : la première qui suit le vol vers lui. */
function captionAt(id: Id, body: string) {
  const list = steps(id);
  const flight = list.findIndex((s) => s.kind === 'flyTo' && s.body === body);
  const index = list.findIndex((s, i) => i > flight && s.kind === 'caption');
  const step = list[index] as Extract<TourStep, { kind: 'caption' }>;
  return { text: step.text, date: sceneDateAt(list, index)! };
}
const says = (id: Id, body: string, value: number, decimals = 0) => {
  for (const locale of LOCALES)
    expect(captionAt(id, body).text[locale], `${id} ${body} ${locale}`).toMatch(
      numberPattern(value, decimals)
    );
};

describe('les visites des petites lunes disent ce que porte le catalogue', () => {
  it.each([
    ['jupiter-small-moons', 'metis', 0],
    ['jupiter-small-moons', 'adrastea', 0],
    ['jupiter-small-moons', 'thebe', 0],
    ['jupiter-small-moons', 'himalia', 0],
    ['jupiter-small-moons', 'pasiphae', 0],
    ['saturn-ring-moons', 'pan', 0],
    ['saturn-ring-moons', 'daphnis', 1],
    ['saturn-ring-moons', 'prometheus', 0],
    ['saturn-ring-moons', 'telesto', 0],
    ['saturn-ring-moons', 'phoebe', 0],
    ['uranus-small-moons', 'cordelia', 0],
    ['uranus-small-moons', 'puck', 0],
    ['uranus-small-moons', 'mab', 0],
    ['uranus-small-moons', 'sycorax', 0],
    ['neptune-small-moons', 'naiad', 0],
    ['neptune-small-moons', 'thalassa', 0],
    ['neptune-small-moons', 'galatea', 0],
    ['neptune-small-moons', 'hippocamp', 0],
    ['neptune-small-moons', 'neso', 0],
  ] as const)('%s : la largeur de %s', (id, body, decimals) => {
    says(id, body, 2 * data(body).radiusKm!, decimals);
  });

  it('les durées d’un tour', () => {
    const days = (body: string) => data(body).orbitPeriodDays!;
    says('jupiter-small-moons', 'metis', days('metis') * 24, 1);
    says('jupiter-small-moons', 'thebe', days('thebe') * 24, 1);
    says('jupiter-small-moons', 'himalia', days('himalia'));
    says('jupiter-small-moons', 'pasiphae', days('pasiphae'));
    says('saturn-ring-moons', 'pan', days('pan') * 24, 1);
    says('saturn-ring-moons', 'phoebe', days('phoebe'));
    says('uranus-small-moons', 'cordelia', days('cordelia') * 24);
    says('uranus-small-moons', 'sycorax', days('sycorax') / 365.25, 1);
    says('neptune-small-moons', 'naiad', days('naiad') * 24, 1);
    says('neptune-small-moons', 'neso', days('neso') / 365.25, 1);
    // Métis tourne plus vite que Jupiter sur elle-même.
    expect(days('metis') * 24).toBeLessThan(9.92);
    // 73 tours de Naïade pour 69 de Thalassa.
    expect(days('thalassa') / days('naiad')).toBeCloseTo(73 / 69, 3);
  });

  it('Pandore, et Protée douze fois plus large qu’Hippocamp', () => {
    says('saturn-ring-moons', 'prometheus', 2 * data('pandora').radiusKm!);
    expect(
      Math.round(data('proteus').radiusKm! / data('hippocamp').radiusKm!)
    ).toBe(12);
  });
});

describe('les visites des petites lunes disent ce que montre la scène', () => {
  it.each([
    ['jupiter-small-moons', 'metis', 68, 130],
    ['neptune-small-moons', 'naiad', 62, 120],
  ] as const)('%s : la planète vue depuis %s', (id, moon, degrees, moons) => {
    const parent = PARENT[id];
    const { date } = captionAt(id, parent);
    const km = at(moon, parent, date).length() * KM_PER_AU;
    const equatorial = parent === 'jupiter' ? 71_492 : 24_764;
    const width = (2 * Math.asin(equatorial / km)) / DEG;
    expect(Math.abs(width - degrees)).toBeLessThan(0.6);
    expect(Math.abs(width / FULL_MOON_DEG / moons - 1)).toBeLessThan(0.05);
    says(id, parent, degrees);
    says(id, parent, moons);
  });

  it.each([
    ['jupiter-small-moons', 'pasiphae', 13, 33],
    ['saturn-ring-moons', 'phoebe', 11, 15],
    ['uranus-small-moons', 'sycorax', 6, 18],
    ['neptune-small-moons', 'neso', 11, 89],
  ] as const)('%s : l’orbite étirée de %s', (id, moon, near, far) => {
    const { date } = captionAt(id, moon);
    const period = data(moon).orbitPeriodDays! * DAY_MS;
    const range = Array.from(
      { length: 2000 },
      (_, i) =>
        (at(moon, PARENT[id], new Date(+date + (i / 2000) * period)).length() *
          KM_PER_AU) /
        1e6
    );
    expect(Math.round(Math.min(...range))).toBe(near);
    expect(Math.round(Math.max(...range))).toBe(far);
    says(id, moon, near);
    says(id, moon, far);
  });

  it('aucune lune visitée n’est dans l’ombre de sa planète, et sa position est mesurée', () => {
    const equatorKm = {
      jupiter: 71_492,
      saturn: 60_268,
      uranus: 25_559,
      neptune: 24_764,
    };
    for (const id of Object.keys(PARENT) as Id[]) {
      const parent = PARENT[id];
      for (const step of steps(id)) {
        if (step.kind !== 'flyTo' || step.body === parent) continue;
        const { date } = captionAt(id, step.body);
        // Un lecteur lent reste une demi-heure : la scène avance avec lui.
        for (const minutes of [0, 15, 30]) {
          const then = new Date(+date + minutes * 60_000);
          const moon = horizons.getParentRelativeAU(step.body, parent, then);
          expect(moon, `${step.body} hors de son fichier`).toBeTruthy();
          const sunward = horizons
            .getHeliocentricAU(parent, then)!
            .clone()
            .normalize();
          const behind = moon!.dot(sunward);
          const aside =
            moon!.clone().addScaledVector(sunward, -behind).length() *
            KM_PER_AU;
          expect(
            behind < 0 || aside > equatorKm[parent],
            `${step.body} dans l’ombre à ${then.toISOString()}`
          ).toBe(true);
        }
      }
    }
  });

  it('Janus et Épiméthée échangent leurs orbites à la date dite, à 10 500 km', () => {
    const { date } = captionAt('saturn-ring-moons', 'janus');
    const gap = (ms: number) =>
      at('janus', 'saturn', new Date(ms)).distanceTo(
        at('epimetheus', 'saturn', new Date(ms))
      ) * KM_PER_AU;
    expect(Math.abs(gap(+date) - 10_500)).toBeLessThan(50);
    for (const days of [-60, -20, 20, 60])
      expect(gap(+date + days * DAY_MS)).toBeGreaterThan(gap(+date));
    /** Demi-grand axe moyen sur 70 tours, une lune moins l'autre. */
    const lead = (ms: number) => {
      const mean = (moon: string) => {
        let sum = 0;
        for (let i = 0; i < 4000; i++)
          sum += at(
            moon,
            'saturn',
            new Date(ms + (i / 4000) * 70 * 0.6945 * DAY_MS)
          ).length();
        return (sum / 4000) * KM_PER_AU;
      };
      return mean('janus') - mean('epimetheus');
    };
    const before = lead(+date - 365 * DAY_MS);
    const after = lead(+date + 365 * DAY_MS);
    expect(before).toBeGreaterThan(40);
    expect(before).toBeLessThan(65);
    expect(after).toBeLessThan(-40);
    expect(after).toBeGreaterThan(-65);
    says('saturn-ring-moons', 'janus', 10_500);
  });

  it('Télesto devant Téthys, Calypso derrière, d’environ 60 degrés', () => {
    const { date } = captionAt('saturn-ring-moons', 'telesto');
    const ahead = (moon: string) => {
      const tethys = at('tethys', 'saturn', date);
      const later = at('tethys', 'saturn', new Date(+date + 3_600_000));
      const other = at(moon, 'saturn', date);
      const forward = later.clone().sub(tethys).dot(other) > 0 ? 1 : -1;
      return (forward * tethys.angleTo(other)) / DEG;
    };
    expect(Math.abs(ahead('telesto') - 60)).toBeLessThan(6);
    expect(Math.abs(ahead('calypso') + 60)).toBeLessThan(6);
  });

  it('les lunes « à l’envers » tournent dans le sens contraire à leur planète', () => {
    for (const [moon, inner, parent] of [
      ['pasiphae', 'metis', 'jupiter'],
      ['phoebe', 'pan', 'saturn'],
      ['neso', 'naiad', 'neptune'],
    ] as const) {
      const spin = (name: string, ms: number) => {
        const t = Date.UTC(2027, 0, 1);
        return at(name, parent, new Date(t))
          .clone()
          .cross(at(name, parent, new Date(t + ms)));
      };
      expect(
        spin(moon, 10 * DAY_MS).angleTo(spin(inner, 3_600_000)) / DEG,
        moon
      ).toBeGreaterThan(90);
    }
    // Uranus est couchée : Sycorax se compare au sens des planètes autour du Soleil (+Y de la scène), pas à la sienne.
    const t = Date.UTC(2027, 0, 1);
    const turn = at('sycorax', 'uranus', new Date(t))
      .clone()
      .cross(at('sycorax', 'uranus', new Date(t + 10 * DAY_MS)));
    const planets = at('metis', 'jupiter', new Date(t))
      .clone()
      .cross(at('metis', 'jupiter', new Date(t + 3_600_000)));
    expect(turn.angleTo(planets) / DEG).toBeGreaterThan(90);
  });
});
