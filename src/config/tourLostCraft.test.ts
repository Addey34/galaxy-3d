import { describe, expect, it } from 'vitest';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import type { TourStep } from '@/core/tourEngine';
import flybyEvents from '@/seo/flybyEvents.json';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES DEUX VISITES DU LOT 18 (2026-12-31), « Trois capsules rentrent sur Terre » et « Perdus dans l'espace, parfois retrouvés » : chaque
 * distance et chaque vitesse dites sont relues dans les positions livrées (tenues à 0,5 % du JPL près d'un monde), ou dans le relevé des
 * survols quand la visite nomme un événement.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const service = horizonsServiceFromDisk();
const steps = (id: string): readonly TourStep[] =>
  TOUR_SCRIPTS.find((s) => s.id === id)!.steps;

function captionOf(id: string, rank: number) {
  const all = steps(id).flatMap((step, index) =>
    step.kind === 'caption' ? [{ step, index }] : []
  );
  const { step, index } = all[rank - 1]!;
  return { text: step.text, date: sceneDateAt(steps(id), index)! };
}
function says(id: string, rank: number, pattern: RegExp): void {
  const { text } = captionOf(id, rank);
  for (const locale of LOCALES)
    expect(text[locale], `${id} ${rank} ${locale}`).toMatch(pattern);
}
const relative = (craft: string, centre: string, ms: number) =>
  service
    .getHeliocentricAU(craft, new Date(ms))!
    .clone()
    .sub(service.getCentreAU(centre, new Date(ms))!)
    .multiplyScalar(AU_KM);

describe('les distances et les vitesses dites sont celles des positions livrées', () => {
  it.each([
    ['capsules-come-home', 1, 'genesis-capsule', 'earth', 65_658, 3.4],
    ['capsules-come-home', 2, 'genesis-capsule', 'earth', 10_118, 8.84],
    ['capsules-come-home', 3, 'stardust-capsule', 'earth', 110_231, 6.96],
    ['capsules-come-home', 4, 'stardust-capsule', 'earth', 9_018, 11.39],
    ['capsules-come-home', 5, 'osiris-rex-capsule', 'earth', 11_218, 10.48],
    ['lost-and-found-craft', 1, 'snoopy', 'moon', 39_969, null],
    ['lost-and-found-craft', 2, 'contour', 'earth', 6_605, null],
    ['lost-and-found-craft', 4, 'chandrayaan-1', 'moon', 1_937, null],
  ] as const)(
    '%s, légende %i : %s',
    (id, rank, craft, centre, distance, speed) => {
      const at = captionOf(id, rank).date.getTime();
      const here = relative(craft, centre, at).length();
      expect(Math.abs(here / distance - 1)).toBeLessThan(0.01);
      says(id, rank, numberPattern(distance, 0));
      if (speed === null) return;
      const half = 20_000;
      const travelled = relative(craft, centre, at + half)
        .sub(relative(craft, centre, at - half))
        .length();
      expect(
        Math.abs(travelled / ((2 * half) / 1000) / speed - 1)
      ).toBeLessThan(0.02);
      // La première légende de Genesis ne dit pas la vitesse.
      if (rank > 1) says(id, rank, numberPattern(speed, 2));
    }
  );

  it.each([
    [3, 'ice-spacecraft', true],
    [5, 'omotenashi', false],
    [6, 'odin', false],
  ] as const)(
    'légende %i : le passage de %s est celui du relevé',
    (rank, craft, speed) => {
      const pass = flybyEvents.events.find(
        (e) => e.probe === craft && e.body === 'moon'
      )!;
      says(
        'lost-and-found-craft',
        rank,
        numberPattern(Math.round(pass.closestKm), 0)
      );
      says(
        'lost-and-found-craft',
        rank,
        new RegExp(pass.closestAt.slice(11, 16))
      );
      if (speed)
        says('lost-and-found-craft', rank, numberPattern(pass.speedKmS, 2));
    }
  );

  it('OMOTENASHI passe à 140 km du sol, NEA Scout et Lunar Trailblazer aux heures dites', () => {
    const pass = (craft: string) =>
      flybyEvents.events.find((e) => e.probe === craft && e.body === 'moon')!;
    expect(pass('omotenashi').closestKm - 1737.4).toBeCloseTo(140, -1);
    says('lost-and-found-craft', 5, /140 km/);
    says(
      'lost-and-found-craft',
      5,
      new RegExp(pass('nea-scout').closestAt.slice(11, 16))
    );
    says(
      'lost-and-found-craft',
      6,
      new RegExp(pass('lunar-trailblazer').closestAt.slice(11, 16))
    );
    says(
      'lost-and-found-craft',
      6,
      numberPattern(Math.round(pass('lunar-trailblazer').closestKm), 0)
    );
  });

  it('chaque capsule s’arrête avant l’air : aucune n’est encore à moins de 100 km du sol à la fin de sa route', () => {
    for (const [craft, end] of [
      ['genesis-capsule', '2004-09-08T15:38:00Z'],
      ['stardust-capsule', '2006-01-15T09:48:00Z'],
      ['osiris-rex-capsule', '2023-09-24T14:28:00Z'],
    ] as const)
      expect(
        relative(craft, 'earth', Date.parse(end)).length() - 6378,
        craft
      ).toBeGreaterThan(100);
  });
});
