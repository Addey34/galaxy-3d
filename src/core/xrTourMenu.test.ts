import { describe, expect, it } from 'vitest';
import {
  BACK_ROW,
  NEXT_ROW,
  PREV_ROW,
  TOURS_PER_PAGE,
  clampPage,
  pageCount,
  tourIdOfRow,
  tourMenuRows,
  tourRowName,
  type TourMenuSource,
} from './xrTourMenu';
import { tourXRLimits } from '../registry/tours/catalogue';

const labels = { next: 'Next', prev: 'Prev', back: 'Back', partial: '*' };
const tours = (n: number): TourMenuSource[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    title: `Tour ${i}`,
    xrLimits: i === 1 ? ['view'] : [],
  }));

describe('menu des visites en immersion', () => {
  it('pagine : première page = visites + suivant + retour', () => {
    const rows = tourMenuRows(tours(14), 0, labels);
    expect(rows.map((r) => r.name)).toEqual([
      ...Array.from({ length: TOURS_PER_PAGE }, (_, i) => tourRowName(`t${i}`)),
      NEXT_ROW,
      BACK_ROW,
    ]);
  });
  it('page du milieu : précédent ET suivant ; dernière : précédent seul', () => {
    expect(
      tourMenuRows(tours(14), 1, labels)
        .map((r) => r.name)
        .slice(-3)
    ).toEqual([PREV_ROW, NEXT_ROW, BACK_ROW]);
    const last = tourMenuRows(tours(14), 2, labels).map((r) => r.name);
    expect(last).toEqual([
      tourRowName('t12'),
      tourRowName('t13'),
      PREV_ROW,
      BACK_ROW,
    ]);
  });
  it('borne la page demandée', () => {
    expect(clampPage(99, 14)).toBe(2);
    expect(clampPage(-3, 14)).toBe(0);
    expect(pageCount(0)).toBe(1);
  });
  it('marque une visite partielle, jamais une complète', () => {
    const rows = tourMenuRows(tours(3), 0, labels);
    expect(rows[1]?.label).toBe('Tour 1 *');
    expect(rows[0]?.label).toBe('Tour 0');
  });
  it('coupe un titre trop long en gardant le marqueur', () => {
    const long = [{ id: 'x', title: 'A'.repeat(80), xrLimits: ['dive'] }];
    const label = tourMenuRows(long, 0, labels)[0]!.label;
    expect([...label].length).toBeLessThanOrEqual(30);
    expect(label.endsWith('… *')).toBe(true);
  });
  it('retrouve l’identifiant d’une ligne de visite et rien d’autre', () => {
    expect(tourIdOfRow(tourRowName('eclipse'))).toBe('eclipse');
    expect(tourIdOfRow('jupiter')).toBeNull();
    expect(tourIdOfRow(NEXT_ROW)).toBeNull();
  });
});

describe('compatibilité lue dans les étapes (tourXRLimits)', () => {
  it('une visite sans étape sensible est complète', () => {
    expect(
      tourXRLimits([
        { kind: 'flyTo', body: 'mars' },
        { kind: 'caption' },
        { kind: 'flyTo', body: 'earth', distanceRadii: 4 },
      ])
    ).toEqual([]);
  });
  it('lit from, side, diveTo, approachCraft, inspectCraft', () => {
    expect(
      tourXRLimits([
        { kind: 'flyTo', body: 'moon', from: 'earth' },
        { kind: 'flyTo', body: 'earth', side: 'sun' },
        { kind: 'diveTo', place: 'x' },
        { kind: 'approachCraft', craft: 'iss' },
        { kind: 'inspectCraft', craft: 'iss' },
      ]).sort()
    ).toEqual(['craft', 'dive', 'view']);
  });
});
