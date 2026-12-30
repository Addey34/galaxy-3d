import { describe, expect, it } from 'vitest';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import type { TourStep } from '@/core/tourEngine';
import { landingSitesOf } from './landingSites';
import {
  clock,
  missionEventOf,
  numberPattern,
  sceneDateAt,
} from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES SIX VISITES DES MISSIONS PROCHES (lot 14, 2026-12-30) : Mars, la Lune, les sentinelles du Soleil, la plus vieille lumière et Mariner 2.
 * Chaque distance, vitesse et heure d'une légende est relue dans la route livrée, à la date de la scène, dans les quatre langues.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
type Caption = Extract<TourStep, { kind: 'caption' }>;
const service = horizonsServiceFromDisk();
const steps = (id: string) => TOUR_SCRIPTS.find((s) => s.id === id)!.steps;

/** La légende de rang `rank` (à partir de 1) et la date de la scène à ce moment. */
function captionOf(id: string, rank: number): { step: Caption; date: Date } {
  const all = steps(id).flatMap((step, index) =>
    step.kind === 'caption' ? [{ step, index }] : []
  );
  const found = all[rank - 1]!;
  return { step: found.step, date: sceneDateAt(steps(id), found.index)! };
}
function says(id: string, rank: number, pattern: RegExp | string): void {
  const { step } = captionOf(id, rank);
  for (const locale of LOCALES)
    if (typeof pattern === 'string')
      expect(step.text[locale], `${id} ${rank} ${locale}`).toContain(pattern);
    else expect(step.text[locale], `${id} ${rank} ${locale}`).toMatch(pattern);
}

const from = (craft: string, body: string, date: Date) =>
  service.getHeliocentricAU(craft, date)!.sub(service.getCentreAU(body, date)!);
const distanceKm = (craft: string, body: string, date: Date): number =>
  from(craft, body, date).length() * AU_KM;
/** Vitesse relative, lue sur une minute centrée. */
const speedKmS = (craft: string, body: string, date: Date): number => {
  const at = (ms: number) => from(craft, body, new Date(date.getTime() + ms));
  return (at(30_000).sub(at(-30_000)).length() * AU_KM) / 60;
};

describe('les distances des légendes sont celles de la route livrée', () => {
  it.each([
    ['mars-four-landings', 2, 'spirit', 'mars'],
    ['moon-water', 1, 'clementine', 'moon'],
    ['moon-water', 3, 'lcross', 'moon'],
  ] as const)('%s, légende %i : %s', (id, rank, craft, body) => {
    const { date } = captionOf(id, rank);
    says(id, rank, numberPattern(Math.round(distanceKm(craft, body, date)), 0));
  });

  it.each([
    ['sun-sentinels', 2, 'ace'],
    ['sun-sentinels', 3, 'dscovr'],
    ['sun-sentinels', 4, 'imap'],
    ['sun-sentinels', 5, 'aditya-l1'],
    ['oldest-light', 2, 'wmap'],
    ['oldest-light', 3, 'planck'],
    ['oldest-light', 5, 'herschel'],
  ] as const)('%s, légende %i : %s, en millions de km', (id, rank, craft) => {
    const { date } = captionOf(id, rank);
    says(id, rank, numberPattern(distanceKm(craft, 'earth', date) / 1e6, 2));
  });
});

describe('les événements du relevé', () => {
  // Leur distance et leur vitesse sont tenues par `worldTours.test.ts`.
  it.each([
    ['moon-water', 2],
    ['moon-india-japan', 1],
    ['moon-india-japan', 2],
    ['moon-india-japan', 4],
    ['sun-sentinels', 1],
    ['oldest-light', 1],
    ['mariner-2-venus', 3],
  ] as const)('%s, légende %i : l’heure est dite', (id, rank) => {
    says(id, rank, clock(captionOf(id, rank).date.toISOString()));
  });

  it('LCROSS tombe à 2 km/s', () => {
    const { date } = captionOf('moon-water', 3);
    expect(speedKmS('lcross', 'moon', date)).toBeCloseTo(2, 1);
  });
});

describe('ce que les légendes racontent tient aux données', () => {
  it('Spirit touche le sol seize heures après la légende qui le dit', () => {
    const { date } = captionOf('mars-four-landings', 2);
    const contact = steps('mars-four-landings').find(
      (s) => s.kind === 'jumpToMissionEvent' && s.craft === 'spirit'
    );
    if (contact?.kind !== 'jumpToMissionEvent') throw new Error('sans contact');
    const hours =
      (Date.parse(missionEventOf(contact).at) - date.getTime()) / 3_600_000;
    expect(Math.round(hours)).toBe(16);
  });

  it('SLIM revient d’1,4 million de km', () => {
    let far = 0;
    for (let d = Date.UTC(2023, 9, 5); d < Date.UTC(2023, 11, 20); d += 864e5)
      far = Math.max(far, distanceKm('slim', 'earth', new Date(d)));
    expect(far / 1e6).toBeCloseTo(1.4, 1);
    says('moon-india-japan', 4, numberPattern(1.4, 1));
  });

  it('LADEE vole à une quarantaine de kilomètres du sol moyen', () => {
    const { date } = captionOf('moon-water', 5);
    const altitude = distanceKm('ladee', 'moon', date) - 1737.4;
    expect(altitude).toBeGreaterThan(30);
    expect(altitude).toBeLessThan(50);
  });

  it('Wind est passé au plus près de la Lune le 1er avril 1999, de tous ses survols', () => {
    const { date } = captionOf('sun-sentinels', 1);
    expect(date.toISOString().slice(0, 10)).toBe('1999-04-01');
  });

  it('les latitudes dites sont celles des sites livrés', () => {
    const lat = (body: string, name: string) =>
      Math.round(
        Math.abs(landingSitesOf(body).find((s) => s.name === name)!.lat)
      );
    expect(lat('mars', 'Phoenix')).toBe(68);
    says('mars-four-landings', 5, numberPattern(68, 0));
    expect(lat('moon', 'Chandrayaan-3')).toBe(69);
    says('moon-india-japan', 3, numberPattern(69, 0));
  });

  it('aucune de ces visites ne montre un engin, et chacune le dit à la fin', () => {
    for (const id of [
      'mars-four-landings',
      'moon-water',
      'moon-india-japan',
      'sun-sentinels',
      'oldest-light',
      'mariner-2-venus',
    ]) {
      const last = steps(id).at(-1)!;
      if (last.kind !== 'caption') throw new Error(id);
      expect(last.text.fr).toContain('Galaxy n’a pas de modèle 3D');
      expect(steps(id).some((s) => s.kind === 'approachCraft')).toBe(false);
    }
  });
});
