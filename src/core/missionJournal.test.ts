import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  INSTRUMENT_OBSERVATIONS,
  PROBE_OBSERVATIONS,
} from '@/config/instrumentObservations';
import { MISSION_INDEX } from '@/config/missionTestSupport';
import { cardEn } from '@/i18n/dict-card-en';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import {
  apparentDiameterDeg,
  lightSeconds,
  sunlightRatio,
} from './journalQuantities';
import {
  buildJournal,
  filterJournal,
  journalBodies,
  kindCounts,
  representability,
  sortJournal,
  type JournalEntry,
  type JournalSources,
} from './missionJournal';
import {
  buildObservationRecords,
  isoDaysIn,
  productRecord,
  type ProductSource,
  type ProfileSource,
} from './observationRecords';
import { KM_PER_AU } from './ScaleService';

const ROOT = resolve(import.meta.dirname, '../..');
const json = <T>(file: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, file), 'utf-8')) as T;
const PRODUCTS = ['tilesets', 'heightfields', 'textures'].flatMap((dir) =>
  readdirSync(resolve(ROOT, 'src/registry/products', dir))
    .filter((name) => name.endsWith('.json'))
    .map((name) => json<ProductSource>(`src/registry/products/${dir}/${name}`))
);
const BODIES = PROBE_OBSERVATIONS.map((p) => p.body);
const records = buildObservationRecords(
  PRODUCTS,
  BODIES.map((b) =>
    json<ProfileSource>(`public/assets/atmosphere-profiles/${b}.json`)
  ),
  INSTRUMENT_OBSERVATIONS.map((l) => l.product),
  BODIES
);

/** Les sources que le navigateur reçoit : mêmes relevés, mêmes fiches, même fonction. */
const SOURCES: JournalSources = {
  events: MISSION_INDEX,
  records,
  links: INSTRUMENT_OBSERVATIONS,
  probes: PROBE_OBSERVATIONS,
  crafts: SPACECRAFT_MISSIONS,
};

const journal = (craft: string): JournalEntry[] =>
  buildJournal({ type: 'craft', name: craft }, SOURCES);
const world = (body: string): JournalEntry[] =>
  buildJournal({ type: 'body', name: body }, SOURCES);

describe('clés de traduction construites à l’exécution', () => {
  // `t(`journal.kind.${kind}` as MessageKey)` échappe au compilateur : une valeur sans phrase
  // s'afficherait telle quelle.
  const missing = (prefix: string, values: Iterable<string>): string[] =>
    [...new Set(values)]
      .map((v) => `${prefix}.${v}`)
      .filter((key) => !(key in cardEn));

  it('couvre chaque nature, contact, type d’observation, sonde et raison livrés', () => {
    const generated = (name: string): { excluded?: { reason: string }[] } =>
      json(`src/seo/${name}.json`);
    expect(
      missing('journal.reason', [
        ...(generated('orbitInsertions').excluded ?? []).map((r) => r.reason),
        ...(generated('surfaceContacts').excluded ?? []).map((r) => r.reason),
      ])
    ).toEqual([]);
    expect(
      missing(
        'journal.kind',
        MISSION_INDEX.map((e) => e.kind)
      )
    ).toEqual([]);
    expect(
      missing(
        'journal.title.contact',
        MISSION_INDEX.flatMap((e) => e.detail?.contact ?? [])
      )
    ).toEqual([]);
    expect(
      missing(
        'journal.obsType',
        records.map((r) => r.type)
      )
    ).toEqual([]);
    expect(
      missing(
        'journal.periodShort',
        records.flatMap((r) => r.basis ?? [])
      )
    ).toEqual([]);
    expect(
      missing(
        'journal.probe',
        PROBE_OBSERVATIONS.map((p) => p.probe)
      )
    ).toEqual([]);
  });
});

describe('la nature des bornes d’un produit, jusqu’au journal', () => {
  const basis = (id: string): string | undefined => {
    const record = records.find((r) => r.id === id);
    expect(record, id).toBeDefined();
    return record!.basis;
  };

  it('une enveloppe d’images candidates le reste', () => {
    for (const id of [
      'ganymede-voyager-galileossi-global-1km',
      'callisto-voyager-galileossi-global-1km',
      'dione-cassini-voyager-global-154m',
      'triton-voyager2-global-600m',
      // Les MNT de Pluton et de Charon reprennent l'intervalle des mosaïques d'imagerie de même grille.
      'pluto-newhorizons-dtm',
      'charon-newhorizons-dtm',
    ])
      expect(basis(id), id).toBe('candidate-envelope');
  });

  it('des bornes de phase de mission le restent (Encelade : mosaïque et relief)', () => {
    for (const id of [
      'enceladus-cassini-schenk-mosaic-100m',
      'enceladus-cassini-schenk-dem',
    ])
      expect(basis(id), id).toBe('mission-phase');
  });

  it('une période d’acquisition démontrée n’en déclare aucune', () => {
    // Europe : lue image par image ; Titan VIMS : bornée par l'article de la mosaïque ; Ariel : ses vues.
    for (const id of [
      'europa-voyager-galileossi-global-500m',
      'titan-cassini-vims-colorratio-global-32ppd',
      'ariel-surface',
    ])
      expect(basis(id), id).toBeUndefined();
  });
});

describe('images rapprochées', () => {
  it('aux mêmes bornes et du même instrument, elles ne font qu’une ligne', () => {
    for (const subject of [
      { type: 'body', name: 'titan' },
      { type: 'body', name: 'mercury' },
      { type: 'craft', name: 'cassini' },
      { type: 'craft', name: 'messenger' },
    ] as const) {
      const regional = buildJournal(subject, SOURCES).filter(
        (e) => e.observation?.record.regional
      );
      expect(regional.length, subject.name).toBeGreaterThan(0);
      const lines = regional.map((e) => `${e.body}|${e.atMs}|${e.endMs}`);
      expect(new Set(lines).size, subject.name).toBe(lines.length);
    }
  });
});

describe('relevés d’observation', () => {
  it('lit les jours ISO écrits dans une résolution de source, triés', () => {
    expect(isoDaysIn('images 2018-07-12, 2018-06-28 et 1999')).toEqual([
      '2018-06-28',
      '2018-07-12',
    ]);
  });

  it('date une texture par les jours qu’elle écrit, une mosaïque par sa fiche', () => {
    const of = (id: string) => records.find((r) => r.id === id)!;
    expect(of('ryugu-surface')).toMatchObject({
      from: '2018-06-30T00:00:00Z',
      to: '2018-11-22T00:00:00Z',
    });
    expect(of('triton-voyager2-global-600m').from).toBe('1989-06-07T18:39:36Z');
    expect(of('titan-cassini-vims-colorratio-global-32ppd').optIn).toBe(true);
    // Une texture qui n'écrit aucun jour est une observation NON DATÉE, pas une date devinée.
    expect(of('mimas-surface').from).toBeNull();
  });

  it('le jour de Lutetia est celui de son survol relevé', () => {
    const flyby = MISSION_INDEX.find(
      (e) => e.craft === 'rosetta' && e.body === 'lutetia'
    )!;
    expect(records.find((r) => r.id === 'lutetia-surface')!.from).toBe(
      `${flyby.at.slice(0, 10)}T00:00:00Z`
    );
  });

  it('une relation vers une fiche ou un profil absent fait échouer la dérivation', () => {
    expect(() => buildObservationRecords(PRODUCTS, [], ['absent'], [])).toThrow(
      /fiche absente/
    );
    expect(() => buildObservationRecords(PRODUCTS, [], [], ['mars'])).toThrow(
      /profil absent/
    );
    expect(() =>
      productRecord({ id: 'x', type: 'model', body: 'mars' })
    ).toThrow(/inattendue/);
  });
});

describe('journal d’une sonde', () => {
  it('Cassini : lancement, événements, observations et Huygens à part de l’orbiteur', () => {
    const entries = journal('cassini');
    expect(entries[0]!.kind).toBe('launch');
    const huygens = entries.find((e) => e.observation?.probe)!;
    expect(huygens.craft).toBeNull();
    expect(huygens.body).toBe('titan');
    expect(huygens.observation!.links).toEqual([]);
    expect(
      entries.some((e) => e.observation?.record.id === 'titan-surface')
    ).toBe(true);
    expect(entries.some((e) => e.kind === 'orbit-insertion')).toBe(true);
    const at = entries.map((e) => e.atMs ?? Infinity);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('la sonde Galileo apparaît sur Jupiter et chez l’orbiteur qui l’a portée, nulle part ailleurs', () => {
    const probe = world('jupiter').find((e) => e.observation?.probe)!;
    expect(probe.observation!.probe!.probe).toBe('galileo-probe');
    expect(probe.craft).toBeNull();
    for (const mission of SPACECRAFT_MISSIONS)
      expect(
        journal(mission.name).some(
          (e) => e.observation?.probe?.probe === 'galileo-probe'
        ),
        mission.name
      ).toBe(mission.name === 'galileo');
  });

  it('Juno : ses périjoves, et aucune observation attribuée', () => {
    const entries = journal('juno');
    expect(entries.filter((e) => e.kind === 'perijove')).toHaveLength(101);
    expect(entries.some((e) => e.kind === 'observation')).toBe(false);
  });

  it('le contact de Cassini avec Saturne distingue l’instant publié de celui de la scène', () => {
    const contact = journal('cassini').find(
      (e) => e.kind === 'surface-contact'
    )!;
    expect(contact.sceneMs! - contact.atMs!).toBe(-60_000);
  });

  it('un événement postérieur à la lecture du relevé est prédit', () => {
    const predicted = journal('juice').filter((e) => e.predicted);
    expect(predicted.length).toBeGreaterThan(0);
    for (const e of predicted)
      expect(e.atMs!).toBeGreaterThan(
        Date.parse(`${e.event!.detail!.retrieved}T00:00:00Z`)
      );
    expect(journal('voyager1').some((e) => e.predicted)).toBe(false);
  });

  it('chaque sonde a au moins son lancement, des identifiants uniques et stables', () => {
    for (const mission of SPACECRAFT_MISSIONS) {
      const ids = journal(mission.name).map((e) => e.id);
      expect(ids).toContain(`launch:${mission.name}`);
      expect(new Set(ids).size).toBe(ids.length);
      expect(journal(mission.name).map((e) => e.id)).toEqual(ids);
    }
  });

  it('l’intervalle d’un produit mêlant des missions n’est la date d’aucune sonde', () => {
    const mosaic = 'dione-cassini-voyager-global-154m';
    const of = (entries: JournalEntry[]) =>
      entries.find((e) => e.observation?.record.id === mosaic)!;
    expect(of(journal('cassini')).atMs).toBeNull();
    // Le monde garde la période du produit, qui commence avant le lancement de Cassini.
    expect(of(world('dione')).atMs).toBe(Date.parse('1980-09-21T12:38:57Z'));
    for (const mission of SPACECRAFT_MISSIONS)
      for (const entry of journal(mission.name))
        if (entry.atMs !== null)
          expect(entry.atMs).toBeGreaterThanOrEqual(
            Date.parse(`${mission.launchDate}T00:00:00Z`)
          );
  });

  it('un monde réunit toutes les sondes d’une observation', () => {
    const dione = world('dione').find(
      (e) => e.observation?.record.id === 'dione-cassini-voyager-global-154m'
    )!;
    expect(dione.craft).toBeNull();
    expect(dione.observation!.links.map((l) => l.craft).sort()).toEqual([
      'cassini',
      'voyager1',
      'voyager2',
    ]);
    expect(journalBodies(SOURCES)).toContain('sun');
    expect(journalBodies(SOURCES)).not.toContain('iapetus');
  });
});

describe('filtres et représentation dans la scène', () => {
  it('compte par nature et ne vide jamais la liste', () => {
    const entries = journal('cassini');
    const counts = kindCounts(entries);
    expect([...counts.values()].reduce((a, b) => a + b)).toBe(entries.length);
    const only = filterJournal(
      entries,
      new Set([...counts.keys()].filter((k) => k !== 'flyby'))
    );
    expect(only.every((e) => e.kind === 'flyby')).toBe(true);
    expect(filterJournal(entries, new Set(counts.keys()))).toHaveLength(
      entries.length
    );
  });

  it('sans trajectoire, hors fenêtre, sans date de scène : trois réponses', () => {
    const launch = journal('voyager1')[0]!;
    expect(representability(launch, () => null)).toBe('outside-trajectory');
    expect(
      representability(launch, () => ({
        fromMs: launch.sceneMs! + 1,
        toMs: launch.sceneMs! + 2,
      }))
    ).toBe('outside-trajectory');
    expect(
      representability(launch, () => ({
        fromMs: launch.sceneMs!,
        toMs: launch.sceneMs!,
      }))
    ).toBe('yes');
    const image = journal('voyager2').find(
      (e) => e.kind === 'observation' && !e.observation!.probe
    )!;
    expect(representability(image, () => null)).toBe('no-date');
  });

  it('sur la grille LIVRÉE, la scène montre l’entrée de Cassini dans Saturne', () => {
    const manifest = json<{
      bodies: Record<
        string,
        { startJdTdb: number; stepDays: number; sampleCount: number }
      >;
    }>('public/assets/ephemerides/manifest.json');
    // La même couverture que `trajectoryCoverage` : grille lue comme de l'UTC, rentrée de 120 s.
    const coverage = (craft: string) => {
      const grid = manifest.bodies[craft]!;
      const ms = (jd: number) => (jd - 2_440_587.5) * 86_400_000;
      return {
        fromMs: ms(grid.startJdTdb) + 120_000,
        toMs:
          ms(grid.startJdTdb + (grid.sampleCount - 1) * grid.stepDays) -
          120_000,
      };
    };
    const contact = journal('cassini').find(
      (e) => e.kind === 'surface-contact'
    )!;
    expect(contact.sceneMs!).toBeGreaterThan(coverage('cassini').toMs);
    expect(representability(contact, coverage)).toBe('yes');
    expect(
      representability(
        { ...contact, sceneMs: contact.atMs! + 60_000 },
        coverage
      )
    ).toBe('outside-trajectory');
  });

  it('range les entrées non datées à la fin', () => {
    const entries = journal('cassini');
    const undatedFirst = [
      { ...entries[1]!, id: 'zz', atMs: null },
      entries[0]!,
    ];
    expect(sortJournal(undatedFirst).map((e) => e.id)).toEqual([
      entries[0]!.id,
      'zz',
    ]);
  });
});

describe('grandeurs calculées', () => {
  it('témoins : taille apparente, lumière du Soleil, temps de la lumière', () => {
    // La Lune vue à sa distance moyenne : un demi-degré.
    expect(apparentDiameterDeg(1737.4, 384_400)).toBeCloseTo(0.518, 3);
    expect(apparentDiameterDeg(1737.4, 1000)).toBeNull();
    expect(sunlightRatio(KM_PER_AU)).toBeCloseTo(1, 9);
    expect(sunlightRatio(KM_PER_AU * 5)).toBeCloseTo(0.04, 9);
    // Une unité astronomique : 499,0 s.
    expect(lightSeconds(1)).toBeCloseTo(499.005, 3);
  });
});
