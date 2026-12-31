import { describe, expect, it } from 'vitest';
import tourCatalogue from 'virtual:tour-catalogue';
import { TOUR_SCRIPTS } from '@/config/tourScripts';
import { TOUR_ORDER, toTourScript } from './index';
import { TOUR_RECORDS } from './all';
import {
  buildTourCatalogue,
  orderTourRecords,
  tourXRLimits,
} from './catalogue';
import { lazyTourIds, loadTourScript } from './lazy';

const title = (en: string) => ({ en, fr: en, es: en, 'pt-BR': en });
const fiche = (id: string) => ({ id, title: title(id) });

describe('buildTourCatalogue : dérivé des fiches, dans l’ordre déclaré', () => {
  it('rend l’identifiant et le titre, dans l’ordre de order.json', () => {
    expect(
      buildTourCatalogue([fiche('b'), fiche('a')], ['a', 'b']).map((e) => e.id)
    ).toEqual(['a', 'b']);
  });

  it('refuse un ordre qui oublie une fiche, en ajoute une, ou la répète', () => {
    expect(() => orderTourRecords([fiche('a'), fiche('b')], ['a'])).toThrow(
      /registre des visites/
    );
    expect(() => orderTourRecords([fiche('a')], ['a', 'z'])).toThrow(
      /registre des visites/
    );
    expect(() => orderTourRecords([fiche('a')], ['a', 'a'])).toThrow(
      /registre des visites/
    );
    expect(() => orderTourRecords([fiche('a'), fiche('a')], ['a'])).toThrow(
      /registre des visites/
    );
  });
});

describe('le catalogue livré au lecteur (module virtuel du greffon)', () => {
  it('est exactement celui des fiches : mêmes identifiants, mêmes titres, même ordre', () => {
    expect(tourCatalogue.map((entry) => entry.id)).toEqual(TOUR_ORDER);
    expect(tourCatalogue.map(({ id, title: t }) => ({ id, title: t }))).toEqual(
      TOUR_SCRIPTS.map(({ id, title: t }) => ({ id, title: t }))
    );
  });

  it('nomme les sondes qu’une visite met en scène, lues dans ses étapes', () => {
    const crafts = (id: string) =>
      tourCatalogue.find((e) => e.id === id)!.crafts;
    expect(crafts('juno-jupiter')).toEqual(['juno']);
    expect(crafts('cassini-saturn-titan')).toEqual(['cassini']);
    expect(crafts('seasons')).toEqual([]);
  });

  it('porte les titres dans les quatre langues, sans aucune étape ni légende (seulement les corps et lieux rejoints)', () => {
    for (const { section: _section, ...entry } of tourCatalogue) {
      void _section;
      expect(Object.keys(entry).sort()).toEqual([
        'bodies',
        'crafts',
        'id',
        'places',
        'title',
        'xrLimits',
      ]);
      for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const)
        expect(entry.title[locale].length).toBeGreaterThan(3);
    }
  });

  it('porte, par visite, ce qu’un casque ne reproduit pas, lu dans ses étapes (GAL-XR-TOUR-ENTRY-001)', () => {
    for (const entry of tourCatalogue) {
      const record = TOUR_RECORDS.find((r) => r.id === entry.id)!;
      expect(entry.xrLimits, entry.id).toEqual(tourXRLimits(record.steps));
    }
    // Le jeu livré contient les deux cas : des visites complètes et des visites partielles.
    expect(tourCatalogue.some((e) => e.xrLimits.length === 0)).toBe(true);
    expect(tourCatalogue.some((e) => e.xrLimits.length > 0)).toBe(true);
  });
});

describe('les groupes du sélecteur (`sections` de `order.json`)', () => {
  const title = { en: 'A', fr: 'A', es: 'A', 'pt-BR': 'A' };
  const records = ['a', 'b', 'c'].map((id) => ({ id, title }));
  const build = (...from: string[]) =>
    buildTourCatalogue(
      records,
      ['a', 'b', 'c'],
      from.map((id) => ({ from: id, title }))
    );

  it('chaque groupe livré s’ouvre sur sa première visite, titré dans les quatre langues', () => {
    const opened = tourCatalogue.filter((entry) => entry.section);
    expect(opened.length).toBeGreaterThan(4);
    expect(opened[0]!.id).toBe(TOUR_ORDER[0]);
    for (const { id, section } of opened)
      for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const)
        expect(section![locale].length, `${id} ${locale}`).toBeGreaterThan(5);
  });

  it('refuse une visite avant le premier groupe, un groupe inconnu, en double ou hors de l’ordre', () => {
    expect(build('a', 'c').map((e) => !!e.section)).toEqual([
      true,
      false,
      true,
    ]);
    for (const wrong of [['b'], ['a', 'z'], ['a', 'a'], ['a', 'c', 'b']])
      expect(() => build(...wrong), wrong.join()).toThrow(/groupes/);
  });
});

describe('le chargeur différé d’une visite', () => {
  it('sert exactement les visites déclarées, dans l’ordre', () => {
    expect(lazyTourIds()).toEqual(TOUR_ORDER);
  });

  it('rend, pour chaque visite, le même script que la lecture exhaustive', async () => {
    for (const record of TOUR_RECORDS) {
      const lazy = await loadTourScript(record.id);
      expect(lazy, record.id).toEqual(toTourScript(record));
    }
  });

  it('rend null pour un identifiant inconnu, sans rien charger', async () => {
    expect(await loadTourScript('inconnue')).toBeNull();
    expect(await loadTourScript('')).toBeNull();
    expect(await loadTourScript('order')).toBeNull();
    expect(await loadTourScript('__proto__')).toBeNull();
    expect(await loadTourScript('../order')).toBeNull();
    expect(await loadTourScript('constructor')).toBeNull();
  });

  it('chaque fiche porte l’identifiant de son fichier (un renommage oublié casse ici)', () => {
    expect(TOUR_RECORDS.map((r) => r.id).sort()).toEqual(
      [...TOUR_ORDER].sort()
    );
  });
});

describe('les corps et lieux rejoints (GAL-OBSERVATION-001), lus dans les étapes', () => {
  const entry = (id: string) => tourCatalogue.find((e) => e.id === id)!;

  it('Apollo 11 rejoint la Lune et plonge vers la Station Tranquillité', () => {
    expect(entry('moon-tranquillity').bodies).toEqual(['moon']);
    expect(entry('moon-tranquillity').places).toContainEqual({
      body: 'moon',
      name: 'Statio Tranquillitatis',
    });
  });

  it('chaque visite rejoint au moins un corps, sans doublon, comme ses étapes le disent', () => {
    for (const record of TOUR_RECORDS) {
      const e = entry(record.id);
      const flyTo = record.steps.flatMap((s) =>
        s.kind === 'flyTo'
          ? [s.body]
          : s.kind === 'showFrontiers' && /(Points|Shield)$/.test(s.view)
            ? [s.view.replace(/(Points|Shield)$/, '')]
            : []
      );
      expect(e.bodies.length, record.id).toBeGreaterThan(0);
      expect(new Set(e.bodies).size).toBe(e.bodies.length);
      expect([...new Set(flyTo)]).toEqual(e.bodies);
    }
  });
});
