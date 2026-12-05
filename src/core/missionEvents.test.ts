import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MISSION_DATE_TOLERANCE_MS,
  MISSION_EVENT_KINDS,
  buildMissionEventIndex,
  missionSelectorIssues,
  resolveMissionEvent,
  sceneMatchesEvent,
  type MissionEventSources,
} from './missionEvents';

const ROOT = resolve(import.meta.dirname, '../..');
const read = <T>(file: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, 'src/seo', file), 'utf8')) as T;

/** Les cinq relevés RÉELS : ce que le build donne à l'index livré. */
const REAL: MissionEventSources = {
  flybys: read('flybyEvents.json'),
  insertions: read('orbitInsertions.json'),
  contacts: read('surfaceContacts.json'),
  perihelia: read('perihelia.json'),
  perijoves: read('perijoves.json'),
};

const small: MissionEventSources = {
  flybys: {
    events: [
      { probe: 'rosetta', body: 'earth', closestAt: '2007-11-13T20:57:00Z' },
      { probe: 'rosetta', body: 'earth', closestAt: '2005-03-04T22:09:00Z' },
      { probe: 'rosetta', body: 'mars', closestAt: '2007-02-25T01:54:00Z' },
    ],
  },
  insertions: {
    insertions: [
      { probe: 'juno', body: 'jupiter', at: '2016-07-05T02:55:34Z' },
    ],
  },
  contacts: {
    contacts: [
      {
        probe: 'cassini',
        body: 'saturn',
        at: '2017-09-15T10:45:33Z',
        sceneAt: '2017-09-15T10:44:33Z',
      },
      { probe: 'rosetta', body: 'comet', at: '2016-09-30T10:39:34Z' },
    ],
  },
  perihelia: {
    perihelia: [
      { probe: 'parker-solar-probe', at: '2018-11-06T03:27:51Z' },
      { probe: 'parker-solar-probe', at: '2019-04-04T22:39:00Z' },
    ],
  },
  perijoves: {
    perijoves: [
      { probe: 'juno', pj: 2, at: '2016-10-19T18:10:00Z' },
      { probe: 'juno', pj: 1, at: '2016-08-27T12:50:44Z' },
    ],
  },
};

describe('buildMissionEventIndex', () => {
  const index = buildMissionEventIndex(small);

  it('trie par instant et numérote chaque groupe (sonde, nature, corps) à partir de 1', () => {
    const times = index.map((e) => Date.parse(e.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const earth = index.filter((e) => e.kind === 'flyby' && e.body === 'earth');
    expect(earth.map((e) => [e.rank, e.at])).toEqual([
      [1, '2005-03-04T22:09:00Z'],
      [2, '2007-11-13T20:57:00Z'],
    ]);
    expect(
      index.find((e) => e.kind === 'flyby' && e.body === 'mars')!.rank
    ).toBe(1);
  });

  it('prend sceneAt pour un contact de surface, at pour les autres relevés', () => {
    expect(
      index.find((e) => e.kind === 'surface-contact' && e.craft === 'cassini')!
        .at
    ).toBe('2017-09-15T10:44:33Z');
    expect(
      index.find((e) => e.kind === 'surface-contact' && e.craft === 'rosetta')!
        .at
    ).toBe('2016-09-30T10:39:34Z');
  });

  it('porte le numéro de périjove, rien pour un périhélie', () => {
    expect(index.filter((e) => e.kind === 'perijove').map((e) => e.pj)).toEqual(
      [1, 2]
    );
    expect(
      index.filter((e) => e.kind === 'perihelion').every((e) => !('pj' in e))
    ).toBe(true);
  });

  it('refuse un instant illisible, un identifiant illisible et un doublon', () => {
    const bad = (patch: Partial<MissionEventSources>) => () =>
      buildMissionEventIndex({ ...small, ...patch });
    expect(
      bad({
        perihelia: {
          perihelia: [{ probe: 'parker-solar-probe', at: 'demain' }],
        },
      })
    ).toThrow(/instant illisible/);
    expect(
      bad({
        perihelia: {
          perihelia: [{ probe: 'Parker Solar', at: '2018-11-06T03:27:51Z' }],
        },
      })
    ).toThrow(/sonde illisible/);
    expect(
      bad({
        insertions: {
          insertions: [
            { probe: 'juno', body: 'jupiter', at: '2016-07-05T02:55:34Z' },
            { probe: 'juno', body: 'jupiter', at: '2016-07-05T02:55:34Z' },
          ],
        },
      })
    ).toThrow(/en double/);
  });
});

describe('resolveMissionEvent', () => {
  const index = buildMissionEventIndex(small);

  it('résout un événement unique sans rang', () => {
    const found = resolveMissionEvent(index, {
      craft: 'juno',
      event: 'orbit-insertion',
      body: 'jupiter',
    });
    expect(found).toMatchObject({ status: 'ok' });
    if (found.status === 'ok')
      expect(found.date.toISOString()).toBe('2016-07-05T02:55:34.000Z');
  });

  it('refuse l’ambiguïté : trois survols de la Terre ne se devinent pas', () => {
    expect(
      resolveMissionEvent(index, {
        craft: 'rosetta',
        event: 'flyby',
        body: 'earth',
      })
    ).toEqual({ status: 'ambiguous', count: 2 });
  });

  it('le rang départage, de façon déterministe', () => {
    const second = resolveMissionEvent(index, {
      craft: 'rosetta',
      event: 'flyby',
      body: 'earth',
      occurrence: 2,
    });
    expect(second).toMatchObject({ status: 'ok' });
    if (second.status === 'ok')
      expect(second.event.at).toBe('2007-11-13T20:57:00Z');
  });

  it('un rang qui n’existe pas, un corps jamais survolé, une sonde inconnue : absents', () => {
    const absent = { status: 'absent' };
    expect(
      resolveMissionEvent(index, {
        craft: 'rosetta',
        event: 'flyby',
        body: 'earth',
        occurrence: 3,
      })
    ).toEqual(absent);
    expect(
      resolveMissionEvent(index, {
        craft: 'rosetta',
        event: 'flyby',
        body: 'venus',
      })
    ).toEqual(absent);
    expect(
      resolveMissionEvent(index, {
        craft: 'voyager9',
        event: 'perihelion',
      })
    ).toEqual(absent);
  });

  it('le périjove se désigne par son numéro', () => {
    const found = resolveMissionEvent(index, {
      craft: 'juno',
      event: 'perijove',
      pj: 2,
    });
    expect(found.status === 'ok' && found.event.at).toBe(
      '2016-10-19T18:10:00Z'
    );
  });

  it('un sélecteur incohérent ne correspond à rien, jamais à un événement voisin', () => {
    expect(
      resolveMissionEvent(index, { craft: 'juno', event: 'perijove' })
    ).toEqual({ status: 'absent' });
    expect(
      resolveMissionEvent(index, {
        craft: 'parker-solar-probe',
        event: 'perihelion',
        body: 'sun',
      })
    ).toEqual({ status: 'absent' });
  });
});

describe('missionSelectorIssues', () => {
  it('une nature par corps, une autre sans', () => {
    expect(missionSelectorIssues({ craft: 'a', event: 'flyby' })).toHaveLength(
      1
    );
    expect(
      missionSelectorIssues({ craft: 'a', event: 'flyby', body: 'venus' })
    ).toEqual([]);
    expect(
      missionSelectorIssues({ craft: 'a', event: 'perihelion', body: 'sun' })
    ).toHaveLength(1);
  });

  it('pj appartient au périjove seul, et le périjove n’a pas de rang', () => {
    expect(
      missionSelectorIssues({ craft: 'juno', event: 'perijove', pj: 3 })
    ).toEqual([]);
    expect(
      missionSelectorIssues({
        craft: 'juno',
        event: 'perijove',
        pj: 3,
        occurrence: 1,
      })
    ).toHaveLength(1);
    expect(
      missionSelectorIssues({
        craft: 'a',
        event: 'flyby',
        body: 'venus',
        pj: 3,
      })
    ).toHaveLength(1);
  });
});

describe('sceneMatchesEvent', () => {
  const at = new Date('2016-07-05T02:55:34Z');
  it('accepte l’instant et l’avance de l’horloge 1:1 jusqu’à la tolérance', () => {
    expect(sceneMatchesEvent(at, at)).toBe(true);
    expect(
      sceneMatchesEvent(new Date(at.getTime() + MISSION_DATE_TOLERANCE_MS), at)
    ).toBe(true);
  });
  it('refuse une autre date (la scène n’a pas bougé, ou un autre événement)', () => {
    expect(
      sceneMatchesEvent(
        new Date(at.getTime() + MISSION_DATE_TOLERANCE_MS + 1),
        at
      )
    ).toBe(false);
    expect(sceneMatchesEvent(new Date(at.getTime() - 5000), at)).toBe(false);
    expect(sceneMatchesEvent(new Date('2026-12-04T00:00:00Z'), at)).toBe(false);
  });
});

describe('les relevés réels', () => {
  const index = buildMissionEventIndex(REAL);

  it('l’index couvre chaque relevé, ligne pour ligne', () => {
    const expected =
      REAL.flybys.events.length +
      REAL.insertions.insertions.length +
      REAL.contacts.contacts.length +
      REAL.perihelia.perihelia.length +
      REAL.perijoves.perijoves.length;
    expect(index).toHaveLength(expected);
    for (const kind of MISSION_EVENT_KINDS)
      expect(
        index.some((e) => e.kind === kind),
        kind
      ).toBe(true);
  });

  it('les survols de la Terre par Rosetta sont trois : le sélecteur sans rang est refusé', () => {
    expect(
      resolveMissionEvent(index, {
        craft: 'rosetta',
        event: 'flyby',
        body: 'earth',
      })
    ).toEqual({ status: 'ambiguous', count: 3 });
  });

  it('chaque événement est atteint par son propre sélecteur, et par aucun autre', () => {
    for (const event of index) {
      const selector =
        event.kind === 'perijove'
          ? { craft: event.craft, event: event.kind, pj: event.pj }
          : {
              craft: event.craft,
              event: event.kind,
              ...(event.body !== undefined ? { body: event.body } : {}),
              occurrence: event.rank,
            };
      const found = resolveMissionEvent(index, selector);
      expect(found.status, JSON.stringify(selector)).toBe('ok');
      if (found.status === 'ok') expect(found.event).toBe(event);
    }
  });
});
