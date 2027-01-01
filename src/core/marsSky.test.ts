import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  airMass,
  directSun,
  groundLight,
  skyDayNear,
  skyDays,
  sunContrast,
  type MarsSkyFile,
} from './marsSky';

const FILE = JSON.parse(
  readFileSync('public/assets/mars-sky/rovers.json', 'utf8')
) as MarsSkyFile;
const day = (ms: number): string =>
  new Date(ms + FILE.solMs / 2).toISOString().slice(0, 10);
const worst = (id: string) =>
  skyDays(FILE, id)
    .filter((d) => !d.announced)
    .reduce((a, b) => (b.tau > a.tau ? b : a));

describe('ce que les rovers ont mesuré', () => {
  it('les deux grandes tempêtes tombent aux jours connus', () => {
    // 2007 : les deux jumeaux, à l'opposé l'un de l'autre, dans la même tempête. 2018 : Curiosity, huit jours après Opportunity.
    expect(day(worst('Opportunity').startMs)).toBe('2007-07-16');
    expect(day(worst('Spirit').startMs)).toBe('2007-07-25');
    const curiosity = worst('Curiosity');
    expect([curiosity.sol, day(curiosity.startMs), curiosity.tau]).toEqual([
      2085,
      '2018-06-18',
      8.589,
    ]);
  });

  it('la dernière mesure d’Opportunity, puis le 10,8 de son équipe, qui n’est pas dans l’archive', () => {
    const days = skyDays(FILE, 'Opportunity');
    const [last, said] = days.slice(-2);
    expect([last!.sol, day(last!.startMs), last!.tau]).toEqual([
      5106,
      '2018-06-05',
      2.259,
    ]);
    expect(said).toMatchObject({ tau: 10.8, announced: true, sol: null });
    expect(day(said!.startMs)).toBe('2018-06-10');
    expect(days.filter((d) => d.announced)).toHaveLength(1);
  });

  it('les jours se suivent, et un jour sans mesure proche ne rend rien', () => {
    for (const { id } of FILE.rovers) {
      const days = skyDays(FILE, id);
      expect(days.length, id).toBeGreaterThan(1300);
      for (let i = 1; i < days.length; i++)
        expect(days[i]!.startMs).toBeGreaterThan(days[i - 1]!.startMs);
      const some = days[500]!;
      expect(skyDayNear(days, some.startMs + FILE.solMs / 2, FILE.solMs)).toBe(
        some
      );
      expect(skyDayNear(days, Date.UTC(2026, 0, 1), FILE.solMs)).toBeNull();
    }
    expect(skyDays(FILE, 'Perseverance')).toEqual([]);
  });
});

/** La même couche, grain par grain : des photons tirés au hasard, sans rien de commun avec les deux flux. */
function photons(tau: number, altitudeDeg: number, count: number): number {
  let seed = 20180610;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
  const g = 0.673;
  let landed = 0;
  for (let i = 0; i < count; i++) {
    let depth = 0;
    let down = 1 / airMass(altitudeDeg);
    let weight = 1;
    while (weight > 1e-4) {
      depth -= Math.log(random()) * down;
      if (depth < 0) break;
      if (depth > tau) {
        landed += weight;
        break;
      }
      weight *= 0.94;
      const s = (1 - g * g) / (1 - g + 2 * g * random());
      const turn = (1 + g * g - s * s) / (2 * g);
      down =
        down * turn +
        Math.sqrt(Math.max(0, (1 - down * down) * (1 - turn * turn))) *
          Math.cos(2 * Math.PI * random());
    }
  }
  return landed / count;
}

describe('la lumière qui traverse la poussière', () => {
  it('l’épaisseur d’air est celle que la source écrit à côté de ses mesures', () => {
    // Opportunity, dernière image : 1,292 le 5 juin 2018 ; 1,011 au plus haut. Hauteurs déduites de sa propre colonne.
    expect(airMass(90)).toBeCloseTo(1, 3);
    expect(airMass(50.6)).toBeCloseTo(1.292, 2);
    expect(airMass(0)).toBeGreaterThan(20);
  });

  it('deux flux ou des photons tirés au hasard : la même lumière au sol, à trois centièmes près', () => {
    for (const [tau, altitude] of [
      [0.6, 45],
      [2.26, 45],
      [4.5, 70],
      [10.8, 45],
    ] as const)
      expect(
        Math.abs(
          groundLight(tau, altitude, 0) - photons(tau, altitude, 40_000)
        ),
        `${tau} à ${altitude}°`
      ).toBeLessThan(0.03);
  });

  it('plus de poussière, moins de lumière, dans le même ordre que l’énergie du rover', () => {
    const light = FILE.energy.map(({ tau }) => groundLight(tau, 45));
    const power = FILE.energy.map(({ wattHours }) => wattHours);
    expect(power).toEqual([645, 468, 345, 22]);
    for (let i = 1; i < light.length; i++)
      expect(light[i]!).toBeLessThan(light[i - 1]!);
    // Les panneaux perdent PLUS que la lumière calculée : la poussière s'y dépose aussi. Le dessin n'exagère donc pas la nuit.
    for (let i = 1; i < light.length; i++)
      expect(light[i]! / light[0]!).toBeGreaterThan(power[i]! / power[0]!);
    expect(groundLight(0, 45)).toBeCloseTo(1, 6);
  });

  it('le Soleil direct s’éteint bien avant la lumière, et son disque finit par se perdre', () => {
    expect(directSun(0.6, 90)).toBeCloseTo(0.5488, 3);
    expect(directSun(10.8, 45)).toBeLessThan(1e-6);
    expect(groundLight(10.8, 45)).toBeGreaterThan(0.03);
    expect(sunContrast(0.6, 45)).toBeGreaterThan(10_000);
    expect(sunContrast(10.8, 45)).toBeLessThan(1);
  });
});
