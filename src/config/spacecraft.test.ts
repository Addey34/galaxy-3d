import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HorizonsEphemerisService } from '@/core/HorizonsEphemerisService';
import { SPACECRAFT_MISSIONS } from './spacecraft';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const EPHEMERIS_DIR = join(PROJECT_ROOT, 'public/assets/ephemerides');

interface ManifestBody {
  center?: string;
  startJdTdb: number;
  stepDays: number;
  sampleCount: number;
}

const manifest = JSON.parse(
  readFileSync(join(EPHEMERIS_DIR, 'manifest.json'), 'utf8')
) as { bodies: Record<string, ManifestBody> };

describe('SPACECRAFT_MISSIONS ↔ ephemerides manifest', () => {
  it.each(SPACECRAFT_MISSIONS.map((m) => m.name))(
    'manifest has a heliocentric entry for "%s"',
    (name) => {
      const entry = manifest.bodies[name];
      expect(entry, `${name}: missing from manifest.json`).toBeDefined();
      expect(entry.center, `${name}.center in manifest.json`).toBe('sun');
    }
  );
});

/**
 * Charge le VRAI manifeste + binaires committés (offline, `fetch` simulé lisant le disque —
 * même pattern que `core/ephemerisPlausibility.test.ts`) et vérifie deux invariants métier :
 * une sonde a une position plausible en milieu de couverture, et n'en a AUCUNE avant son
 * lancement (`getHeliocentricAU` renvoie `null` hors couverture — cf. HorizonsEphemerisService).
 */
describe('spacecraft ephemerides stay within plausible bounds', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('every mission has a plausible heliocentric position mid-coverage, and none before launch', async () => {
    vi.stubGlobal('window', {
      location: {
        href: 'https://example.test/assets/ephemerides/manifest.json',
        origin: 'https://example.test',
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        const path = new URL(url.toString()).pathname.split('/').pop()!;
        const bytes = readFileSync(join(EPHEMERIS_DIR, path));
        if (path.endsWith('.json')) {
          return {
            ok: true,
            json: async () => JSON.parse(bytes.toString('utf8')),
          };
        }
        const buffer = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );
        return { ok: true, arrayBuffer: async () => buffer };
      })
    );

    const service = await HorizonsEphemerisService.load(
      'https://example.test/assets/ephemerides/manifest.json'
    );

    const JD_TO_MS = 86_400_000;
    const JD_UNIX_EPOCH = 2_440_587.5;

    for (const mission of SPACECRAFT_MISSIONS) {
      const entry = manifest.bodies[mission.name];
      const midJd =
        entry.startJdTdb + (entry.stepDays * (entry.sampleCount - 2)) / 2;
      const midDate = new Date((midJd - JD_UNIX_EPOCH) * JD_TO_MS);

      const helio = service.getHeliocentricAU(mission.name, midDate);
      expect(
        helio,
        `${mission.name}: no sample at mid-coverage date`
      ).not.toBeNull();
      const distanceAU = helio!.length();
      // Bornes larges : Parker plonge sous l'orbite de Mercure, Voyager 1 dépasse 150 UA.
      expect(
        distanceAU,
        `${mission.name}: implausible heliocentric distance ${distanceAU.toFixed(3)} AU`
      ).toBeGreaterThan(0.05);
      expect(
        distanceAU,
        `${mission.name}: implausible heliocentric distance ${distanceAU.toFixed(3)} AU`
      ).toBeLessThan(250);

      const beforeLaunch = service.getHeliocentricAU(
        mission.name,
        new Date('1970-01-01T00:00:00Z')
      );
      expect(
        beforeLaunch,
        `${mission.name}: should have no position before launch`
      ).toBeNull();
    }
  });

  it('stops showing a mission once its trajectory solution ends', async () => {
    // Cassini a plongé dans Saturne en 2017, Rosetta s'est posée sur 67P en 2016. Une sonde
    // détruite qui continue de voler est le genre de faute que personne ne signale et que rien
    // ne fait planter : la couverture du manifeste est la seule chose qui l'en empêche.
    // Ce test tient aussi la borne HAUTE de chaque fenêtre, lue dans la réponse de Horizons
    // plutôt que devinée — s'en écarter produirait des positions extrapolées, pas une erreur.
    vi.stubGlobal('window', {
      location: {
        href: 'https://example.test/assets/ephemerides/manifest.json',
        origin: 'https://example.test',
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        const path = new URL(url.toString()).pathname.split('/').pop()!;
        const bytes = readFileSync(join(EPHEMERIS_DIR, path));
        if (path.endsWith('.json'))
          return {
            ok: true,
            json: async () => JSON.parse(bytes.toString('utf8')),
          };
        const buffer = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );
        return { ok: true, arrayBuffer: async () => buffer };
      })
    );
    const service = await HorizonsEphemerisService.load(
      'https://example.test/assets/ephemerides/manifest.json'
    );

    for (const [name, ended] of [
      ['cassini', '2017-09-15'],
      ['rosetta', '2016-10-05'],
    ] as const) {
      const dayBefore = new Date(`${ended}T00:00:00Z`);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 3);
      expect(
        service.getHeliocentricAU(name, dayBefore),
        `${name}: should still fly three days before the end`
      ).not.toBeNull();
      expect(
        service.getHeliocentricAU(name, new Date('2030-01-01T00:00:00Z')),
        `${name}: mission is over, it must not keep flying`
      ).toBeNull();
    }
  });
});

/**
 * La date de lancement affichée est écrite à la main, alors que la couverture vient des
 * données. Les deux doivent raconter la même histoire : Horizons commence sa solution au
 * lancement réel, donc un écart de plus de quelques jours signale une date recopiée de
 * travers — invisible autrement, puisqu'elle ne sert qu'à un libellé.
 */
describe('launch dates agree with the ephemeris coverage', () => {
  const JD_TO_MS = 86_400_000;
  const JD_UNIX_EPOCH = 2_440_587.5;
  /**
   * Les trajectoires qu'Horizons ne sert pas depuis le lancement, avec leur vrai premier jour (lu le 2026-12-29) : le seul retour pour
   * Hayabusa, le vol libre depuis Cassini pour Huygens, l'orbite de travail pour Chandra. Puis (2026-12-30) les engins lâchés en route
   * (sonde de Galileo, LICIACube), ceux dont le JPL ne garde qu'une période (ACE, Pioneer 6 et 8, Mars Pathfinder, Nozomi), et ceux que
   * Galaxy fait commencer une fois la source saine ou l'engin arrivé (Clementine, SLIM, LISA Pathfinder, THEMIS B et C). Puis
   * (2026-12-31) les capsules, dont le JPL donne le retour, Snoopy une fois lâché, CONTOUR la veille de sa rupture, et les engins
   * retrouvés longtemps après leur mission (ICE, Chandrayaan-1).
   */
  const LATE_STARTS: Record<string, string> = {
    hayabusa: '2009-01-27',
    huygens: '2004-12-25',
    chandra: '1999-08-08',
    ace: '2006-07-03',
    clementine: '1994-02-20',
    'galileo-probe': '1995-07-13',
    liciacube: '2022-09-12',
    'lisa-pathfinder': '2015-12-13',
    'mars-pathfinder': '1997-02-04',
    nozomi: '1999-02-09',
    'pioneer-6': '1996-01-02',
    'pioneer-8': '1997-07-02',
    slim: '2023-09-12',
    'themis-b': '2010-08-26',
    'themis-c': '2010-10-23',
    'chandrayaan-1': '2016-07-03',
    contour: '2002-08-14',
    'genesis-capsule': '2004-08-09',
    'ice-spacecraft': '2014-01-01',
    'osiris-rex-capsule': '2023-08-25',
    snoopy: '1969-05-23',
    'stardust-capsule': '2005-12-28',
    // Observatoires de la Terre (2026-12-31) : le début de la plus longue suite de positions sans rupture qu'Horizons serve d'eux.
    halca: '1997-03-01',
    mms: '2023-10-28',
    sdo: '2010-03-10',
    smile: '2026-09-15',
    'xmm-newton': '2016-11-06',
  };

  it.each(SPACECRAFT_MISSIONS.map((m) => [m.name, m.launchDate] as const))(
    '%s launched %s',
    (name, launchDate) => {
      const entry = manifest.bodies[name];
      const firstSample = new Date(
        (entry.startJdTdb - JD_UNIX_EPOCH) * JD_TO_MS
      );
      const launched = new Date(`${launchDate}T00:00:00Z`);
      const gapDays = (firstSample.getTime() - launched.getTime()) / JD_TO_MS;
      expect(
        gapDays,
        `${name}: first sample is ${gapDays.toFixed(1)} days after the stated launch date`
      ).toBeGreaterThanOrEqual(0);
      if (LATE_STARTS[name]) {
        expect(firstSample.toISOString().slice(0, 10), name).toBe(
          LATE_STARTS[name]
        );
        return;
      }
      expect(gapDays, `${name}: stated launch date looks wrong`).toBeLessThan(
        5
      );
    }
  );
});
