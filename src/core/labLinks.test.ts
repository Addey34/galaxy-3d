import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/i18n/locales';
import { ACTIVITY_ORDER } from '@/registry/activities';
import { docPath } from '@/seo/documentPage';
import { EXPERIMENTS } from '@/ui/labExperiments';
import { activityPath, toursForWorlds } from './labLinks';

const catalogue = [
  { id: 'a', bodies: ['earth', 'moon'] },
  { id: 'b', bodies: ['jupiter', 'io', 'europa', 'ganymede'] },
  { id: 'c', bodies: ['io'] },
  { id: 'd', bodies: ['pluto'] },
];

describe('toursForWorlds', () => {
  it('classe par recouvrement puis par ordre du catalogue', () => {
    expect(toursForWorlds(catalogue, ['jupiter', 'io', 'europa'])).toEqual([
      'b',
      'c',
    ]);
  });
  it('ne propose rien sans recouvrement', () => {
    expect(toursForWorlds(catalogue, ['mercury'])).toEqual([]);
  });
  it('respecte le plafond', () => {
    expect(toursForWorlds(catalogue, ['earth', 'io'], 1)).toEqual(['a']);
  });
});

describe('activityPath', () => {
  it('suit la règle des pages générées, dans chaque langue', () => {
    for (const locale of LOCALES)
      expect(activityPath('eclipse', locale)).toBe(
        docPath('activities/eclipse', locale)
      );
  });
  it('chaque activité nommée par une expérience du laboratoire existe au registre', () => {
    const named = EXPERIMENTS.flatMap((e) => (e.activity ? [e.activity] : []));
    expect(named.length).toBeGreaterThan(0);
    for (const id of named) expect(ACTIVITY_ORDER).toContain(id);
  });
});
