import { describe, expect, it } from 'vitest';
import {
  absentFrom,
  horizonsMoons,
  horizonsRows,
} from '../../scripts/lib/horizons-list.mjs';
import { insertMember, replaceList } from '../../scripts/lib/json-text.mjs';
import {
  meanRadius,
  moonRecord,
  type ScaffoldMoon,
  type ScaffoldTables,
} from '../../scripts/lib/moon-record.mjs';
import { entitySchema } from '@/registry/schema/entity';

/** Les règles pures de `pnpm entity:scaffold` et de `pnpm inventory:gaps --absent`. */

const LIST = `API VERSION: 1.2
 Multiple major-bodies match string "*"

  ID#      Name                               Designation  IAU/aliases/other
  -------  ---------------------------------- -----------  -------------------
        5  Jupiter Barycenter
      501  Io                                              JI
      506  Himalia                                         JVI
      551                                     S2010_J1     2010J1 55074
      553  S2003_J18                                       2003J18
      599  Jupiter
    55501                                     S2003_J2     2003J2 55060
      -48  Hubble Space Telescope (spacecraft)1990-037B    HST
   -18900  LCROSS Centaur Impactor (spacecraft2009-031B
953092511  2001 QW322 (primary body)

   Number of matches =          10 . Use ID# to make unique selection.
`;

describe('la liste d’Horizons', () => {
  const rows = horizonsRows(LIST);

  it('lit chaque ligne annoncée, et refuse d’en perdre une', () => {
    expect(rows).toHaveLength(10);
    expect(rows.find(({ code }) => code === -18900)).toEqual({
      code: -18900,
      name: 'LCROSS Centaur Impactor',
      designation: '2009-031B',
    });
    expect(() => horizonsRows(LIST.replace('=          10', '= 11'))).toThrow(
      /10 lignes lues, 11 annoncées/
    );
  });

  it('range les lunes par planète, et ne prend pas une désignation provisoire pour un nom', () => {
    expect(horizonsMoons(rows)).toEqual([
      { code: 501, planet: 'jupiter', name: 'Io', designation: '' },
      { code: 506, planet: 'jupiter', name: 'Himalia', designation: '' },
      { code: 551, planet: 'jupiter', name: null, designation: 'S2010_J1' },
      { code: 553, planet: 'jupiter', name: null, designation: 'S2003_J18' },
      { code: 55501, planet: 'jupiter', name: null, designation: 'S2003_J2' },
    ]);
  });

  it('rend ce qui manque, et rien de ce qui est là', () => {
    const { moons, craft } = absentFrom(rows, new Set([501, -48]));
    expect(moons.map(({ code }) => code)).toEqual([506, 551, 553, 55501]);
    expect(craft.map(({ code }) => code)).toEqual([-18900]);
  });
});

describe('ajouter à un JSON sans le réécrire', () => {
  const text = `{\n  "a": { "x": 0.0000803236 },\n  "moons": {},\n  "list": [\n    "io",\n    "}"\n  ]\n}\n`;

  it('insère un membre et laisse le reste au caractère près', () => {
    const once = insertMember(text, ['moons'], 'io', '{ "k": 1 }');
    const twice = insertMember(once, ['moons'], 'leda', '2');
    expect(JSON.parse(twice).moons).toEqual({ io: { k: 1 }, leda: 2 });
    expect(once).toContain('"x": 0.0000803236');
    expect(once).toContain('  "moons": {\n    "io": { "k": 1 }\n  },');
  });

  it('refuse d’écraser une clé, et de viser un chemin absent', () => {
    expect(() => insertMember(text, [], 'moons', '1')).toThrow(/existe déjà/);
    expect(() => insertMember(text, ['zz'], 'k', '1')).toThrow(/clé absente/);
  });

  it('remplace une liste, une accolade dans une chaîne comprise', () => {
    const next = replaceList(text, ['list'], ['io', 'himalia', '}']);
    expect(JSON.parse(next).list).toEqual(['io', 'himalia', '}']);
    expect(next.startsWith(text.slice(0, text.indexOf('"list"')))).toBe(true);
  });
});

describe('la fiche amorcée d’une lune', () => {
  const texts = (value: string) => ({
    en: value,
    fr: value,
    es: value,
    'pt-BR': value,
  });
  const moon: ScaffoldMoon = {
    id: 'essai',
    naif: 799,
    parent: 'uranus',
    names: texts('Essai'),
    wiki: {
      en: 'https://en.wikipedia.org/wiki/Essai_(moon)',
      fr: 'https://fr.wikipedia.org/wiki/Essai_(lune)',
    },
    years: [1986],
    shapeGap: { reason: 'no-published-mesh' },
  };
  const orbit = {
    semiMajorAxisAU: 0.0004,
    eccentricity: 0.01,
    inclinationDeg: 97.8,
    ascendingNodeDeg: 167.6,
    argPeriapsisDeg: 10,
    meanAnomalyDeg: 20,
    epoch: '2025-12-31T00:00:00.000Z',
  };
  const near: ScaffoldTables = {
    physical: { meanRadiusKm: 40, meanRadiusSigma: 2, gmKm3s2: 0 },
    elements: { semiMajorAxisKm: 60_000, periodDays: 0.5 },
    sheet: { semiMajorAxisKm: 60_010, siderealOrbitDays: 0.501, rotation: 'S' },
  };
  const far: ScaffoldTables = {
    elements: { semiMajorAxisKm: 12_000_000, periodDays: 1300 },
    sheet: { radiiKm: [9], rotationDays: 0.4 },
  };
  const build = (
    tables: ScaffoldTables,
    kernel: Parameters<typeof moonRecord>[3] = null
  ) => moonRecord(moon, tables, orbit, kernel);

  it.each([
    ['proche, sans masse', near, null],
    ['lointaine, taille tirée de l’éclat', far, null],
    [
      'à l’axe publié',
      { ...near, sheet: { ...near.sheet, rotation: undefined } },
      { meridianDegPerDay: -720, citation: 'pck00011.tpc, BODY799' },
    ],
  ])('%s : le schéma des fiches l’accepte, tardive', (_, tables, kernel) => {
    const record = build(tables, kernel);
    expect(entitySchema.safeParse(record).error?.issues ?? []).toEqual([]);
    expect(record.startup).toBe(false);
    // Ce qui n'est pas publié porte sa raison dans les quatre langues.
    for (const fact of Object.values(record.facts))
      if (fact.published === false)
        expect(Object.values(fact.reason!).filter(Boolean)).toHaveLength(4);
  });

  it('prend près de la planète la période sidérale du NSSDCA, loin d’elle celle du JPL', () => {
    expect(build(near).facts['orbitPeriodDays']).toMatchObject({
      value: 0.501,
      source: 'nssdca-fact-sheets',
    });
    expect(build(far).facts['orbitPeriodDays']).toMatchObject({
      value: 1300,
      source: 'jpl-ssd-satellite-mean-elements',
    });
  });

  it('n’appelle pas mesurée une masse plus petite que son incertitude', () => {
    const uncertain = build({
      ...near,
      physical: { meanRadiusKm: 97, gmKm3s2: 0.25, gmSigma: 3.12 },
    });
    expect(uncertain.facts['massKg']!.published).toBe(false);
    expect(uncertain.facts['massKg']!.reason!['fr']).toContain('incertitude');
    expect(uncertain.facts['gravity']!.published).toBe(false);
    expect(build(near).facts['massKg']!.reason!['fr']).toContain('trop légère');
  });

  it('dit qu’une taille vient de l’éclat, et qu’une orbite va à contresens', () => {
    const record = build(far);
    expect(record.facts['radiusKm']!.detail).toBe('radiusFromBrightness');
    const { fr, en } = record.config.realData.description;
    expect(fr).toContain('petite lune lointaine d’Uranus');
    expect(fr).toContain('D’après son éclat');
    expect(fr).toContain('dans le sens opposé');
    expect(en).toContain('It goes round the planet in 3.6 years');
  });

  it('refuse une lune dont aucune table ne publie la taille', () => {
    expect(() => build({ ...far, sheet: {} })).toThrow(/aucune table/);
  });

  it('rend le rayon de même volume de trois axes', () => {
    expect(meanRadius([125, 73, 64])).toBe(83.6);
    expect(meanRadius([20])).toBe(20);
  });
});
