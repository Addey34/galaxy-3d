import { describe, expect, it } from 'vitest';
import FILE from '../../public/assets/fireballs/events.json';
import TOUR from '@/registry/tours/fireballs.json';
import {
  decodeFireball,
  entryPoint,
  FIREBALLS_START,
  fireballsIn,
  fireballWeight,
  fireballWindow,
  massTonnes,
  type FireballFile,
} from './fireballs';

const file = FILE as unknown as FireballFile;
const all = file.events.map(decodeFireball);
const at = (iso: string) => all.find((e) => e.timeMs === Date.parse(iso))!;
const chelyabinsk = at('2013-02-15T03:20:26Z');

describe('le relevé des boules de feu', () => {
  it('est rangé par date, avec un lieu et une énergie partout', () => {
    expect(all.length + file.withoutPlace).toBe(file.records);
    expect(new Date(all[0]!.timeMs).toISOString().slice(0, 10)).toBe(
      new Date(FIREBALLS_START).toISOString().slice(0, 10)
    );
    for (const [i, ball] of all.entries()) {
      expect(ball.energyKt).toBeGreaterThan(0);
      if (i) expect(ball.timeMs).toBeGreaterThanOrEqual(all[i - 1]!.timeMs);
    }
  });

  it('retrouve la masse que la NASA publie pour Tcheliabinsk : environ 11 000 tonnes', () => {
    // cneos.jpl.nasa.gov/news/fireball_130301.html, lu le 2027-01-01.
    expect(massTonnes(chelyabinsk)! / 11_000).toBeCloseTo(1, 1);
    expect(massTonnes({ energyKt: 1, speedKmS: null })).toBeNull();
  });
});

describe('l’arrivée', () => {
  it('Tcheliabinsk vient de l’est, en biais : à 100 km de haut il est encore à plus de 200 km', () => {
    const entry = entryPoint(chelyabinsk)!;
    expect(entry.longitudeDeg).toBeGreaterThan(chelyabinsk.longitudeDeg + 3);
    const east =
      (entry.longitudeDeg - chelyabinsk.longitudeDeg) *
      111.2 *
      Math.cos((54.8 * Math.PI) / 180);
    const north = (entry.latitudeDeg - chelyabinsk.latitudeDeg) * 111.2;
    const ground = Math.hypot(east, north);
    expect(ground).toBeGreaterThan(200);
    expect(ground).toBeLessThan(320);
  });

  it('une chute à la verticale commence au-dessus du point d’éclat', () => {
    const entry = entryPoint({
      ...chelyabinsk,
      latitudeDeg: 0,
      longitudeDeg: 90,
      velocity: [0, -15, 0],
    })!;
    expect(entry.latitudeDeg).toBeCloseTo(0, 6);
    expect(entry.longitudeDeg).toBeCloseTo(90, 6);
  });

  it('ne trace rien sans direction ni altitude, ni pour ce qui monterait', () => {
    expect(entryPoint({ ...chelyabinsk, velocity: null })).toBeNull();
    expect(entryPoint({ ...chelyabinsk, altitudeKm: null })).toBeNull();
    const up = chelyabinsk.velocity!.map((c) => -c) as [number, number, number];
    expect(entryPoint({ ...chelyabinsk, velocity: up })).toBeNull();
  });
});

describe('la fenêtre d’une scène', () => {
  it('garde l’événement du jour, même le matin, et un an en arrière', () => {
    const window = fireballWindow(file, new Date('2013-02-15T00:00:00Z'))!;
    const seen = fireballsIn(file, window);
    expect(seen).toContainEqual(chelyabinsk);
    expect(seen.length).toBeGreaterThan(15);
    expect(seen.length).toBeLessThan(60);
  });

  it('s’arrête au jour du relevé, et n’existe pas avant le premier', () => {
    const late = fireballWindow(file, new Date('2090-01-01T00:00:00Z'))!;
    expect(new Date(late.to).toISOString().slice(0, 10)).toBe(file.retrieved);
    expect(fireballWindow(file, new Date('1980-01-01T00:00:00Z'))).toBeNull();
  });

  it('donne au plus puissant le plus grand cercle', () => {
    expect(fireballWeight(441)).toBeGreaterThan(fireballWeight(49));
    expect(fireballWeight(0.01)).toBe(0);
    expect(fireballWeight(1000)).toBe(1);
  });
});

/** Ce que la visite affirme, confronté au relevé : chaque plongée tombe sur l'événement que sa légende raconte. */
describe('la visite des boules de feu', () => {
  const ranked = [...all].sort((a, b) => b.energyKt - a.energyKt);

  it('plonge aux instants exacts de trois événements du relevé', () => {
    const dates = TOUR.steps.flatMap((s) =>
      'date' in s ? [s.date!.$date] : []
    );
    const dives = TOUR.steps.filter((s) => 'dive' in s).length;
    const hits = dates.filter((iso) => at(iso));
    expect(hits).toHaveLength(dives);
  });

  it('donne les énergies, les rangs, la vitesse et l’altitude du relevé', () => {
    const text = TOUR.steps
      .flatMap((s) => ('text' in s ? [s.text!.en] : []))
      .join(' ');
    expect(ranked[0]).toEqual(chelyabinsk);
    expect(ranked[1]).toEqual(at('2018-12-18T23:48:18Z'));
    expect(text).toContain(`${ranked[0]!.energyKt} kilotons`);
    expect(text).toContain(`${ranked[1]!.energyKt} kilotons`);
    expect(at('2008-10-07T02:45:45Z').energyKt).toBe(1);
    expect(text).toContain(`${chelyabinsk.speedKmS} km per second`);
    expect(text).toContain(`${Math.round(chelyabinsk.altitudeKm!)} km above`);
  });
});
