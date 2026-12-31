import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classify,
  DRIFT_GENERATORS,
  excerpt,
} from '../../scripts/check-data-drift.mjs';
import {
  ENDED,
  HOLES,
  isFrozen,
  isLonger,
  isSteady,
  nodesAcross,
  nodesToCompare,
  parsePositions,
  servedEndMs,
  targetAt,
  watchedTrajectories,
} from '../../scripts/check-trajectory-coverage.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};

/**
 * Des sorties RÉELLES, relevées le 2026-10-23 en lançant chaque `--check` contre les sources.
 * Un fragment inventé aurait la forme que le classeur attend ; ceux-ci ont la forme que les
 * générateurs produisent vraiment, y compris la trace d'un plantage.
 */
const REAL = {
  gazetteerDrift:
    '\nA DERIVE de la source : donaldjohanson, adoptions, manifest. Relancer sans --check.\n[ELIFECYCLE] Command failed with exit code 1.',
  atmosphereDrift:
    'dérive : D:\\Dev\\projects\\Galaxy\\public\\assets\\atmosphere-profiles\\jupiter.json\ndérive : D:\\Dev\\projects\\Galaxy\\src\\config\\atmosphereProfileIndex.json\n[ELIFECYCLE] Command failed with exit code 1.',
  contactsDrift:
    '$ node scripts/generate-surface-contacts.mjs "--check"\nD:\\Dev\\projects\\Galaxy\\src\\seo\\surfaceContacts.json a dérivé : relancer pnpm contacts:generate\n[ELIFECYCLE] Command failed with exit code 1.',
  instrumentsDrift:
    'DÉRIVE : hayabusa2, index ne correspond plus à la source. Relancer « pnpm instruments:generate » sans --check.',
  horizonsCrash:
    'file:///D:/Dev/projects/Galaxy/scripts/horizons-relative.mjs:88\n      throw new Error(\nError: Horizons sans table (hera / didymos 2026-11-02 17:43:00 (1m)) :\nAPI ERROR: HTTP code 500\n    at horizons (file:///D:/Dev/projects/Galaxy/scripts/horizons-relative.mjs:88:15)\nNode.js v24.19.0',
  registryCrash:
    'Error: le registre rend DEUX lignes divergentes pour urn:nasa:pds:context:investigation:mission.hayabusa :\n  {"name":"HAYABUSA"}\nChoisir entre elles serait arbitraire.\n    at file:///D:/Dev/projects/Galaxy/scripts/generate-mission-index.mjs:375:13',
  perihelionOk: '48 périhélies, à jour',
};

describe('guetteur de dérive des données : le verdict', () => {
  it('un code 0 est à jour, quelle que soit la sortie', () => {
    expect(classify(0, REAL.perihelionOk)).toBe('ok');
    expect(classify(0, 'aucun fichier livré n’a dérivé')).toBe('ok');
  });

  it('une dérive réelle est une dérive, dans les quatre formulations des générateurs', () => {
    for (const out of [
      REAL.gazetteerDrift,
      REAL.atmosphereDrift,
      REAL.contactsDrift,
      REAL.instrumentsDrift,
    ])
      expect(classify(1, out)).toBe('drift');
  });

  it("un plantage n'est JAMAIS pris pour une dérive, même si sa sortie parle de divergence", () => {
    expect(classify(1, REAL.horizonsCrash)).toBe('unmeasured');
    // « divergentes » ne contient pas « dériv » ; on garde en plus la trace comme critère.
    expect(classify(1, REAL.registryCrash)).toBe('unmeasured');
    // une trace qui contiendrait le mot ne doit pas basculer en dérive (falsifié)
    expect(classify(1, `${REAL.horizonsCrash}\nle fichier a dérivé`)).toBe(
      'unmeasured'
    );
  });

  it('un délai dépassé et une sortie muette sont non mesurés, pas à jour', () => {
    expect(classify(null, '')).toBe('unmeasured');
    expect(classify(1, '')).toBe('unmeasured');
    expect(classify(1, '[ELIFECYCLE] Command failed with exit code 1.')).toBe(
      'unmeasured'
    );
  });

  it("l'extrait garde les lignes utiles et écarte le bruit du gestionnaire", () => {
    const out = excerpt(REAL.contactsDrift);
    expect(out).toContain('a dérivé');
    expect(out).not.toContain('ELIFECYCLE');
    expect(out).not.toContain('$ node');
  });

  it("l'extrait montre la CAUSE, même loin dans une longue sortie", () => {
    const bodies = Array.from(
      { length: 44 },
      (_, i) => `corps${i} 4 formations`
    );
    const long = `> galaxy-3d@0.10.0 gazetteer:generate /home/runner\n${bodies.join('\n')}${REAL.gazetteerDrift}`;
    expect(excerpt(long)).toMatch(/^A DERIVE de la source : donaldjohanson/);
    const crash =
      'node:internal/deps/undici/undici:15456\n      Error.captureStackTrace(err);\n            ^\n\nTypeError: fetch failed\n    at node:internal\n';
    expect(excerpt(crash)).toMatch(/^TypeError: fetch failed/);
  });
});

describe('guetteur de dérive des données : sa liste', () => {
  it('aucun générateur sondé ne compare un fichier livré octet pour octet', () => {
    // Les fichiers portent leur date de lecture : la comparaison passe par `drift-compare`, sinon tout relevé fait un
    // autre jour est une dérive.
    for (const { id, script } of DRIFT_GENERATORS) {
      const file = /scripts\/[\w.-]+\.mjs/.exec(pkg.scripts[script]!)![0];
      const source = readFileSync(resolve(ROOT, file), 'utf8');
      expect(source, id).not.toMatch(/readFileSync\([^)]*\)\s*!==/);
    }
  });

  it('chaque générateur sondé existe dans package.json et accepte --check', () => {
    for (const { id, script } of DRIFT_GENERATORS) {
      const command = pkg.scripts[script];
      expect(
        command,
        `${id} : « ${script} » absent de package.json`
      ).toBeTruthy();
      const file = /scripts\/[\w.-]+\.mjs/.exec(command!)?.[0];
      expect(file, `${id} : aucun fichier dans « ${command} »`).toBeTruthy();
      const source = readFileSync(resolve(ROOT, file!), 'utf8');
      expect(
        source.includes('--check'),
        `${id} : ${file} ne sait pas faire --check`
      ).toBe(true);
    }
  });

  it('les identifiants sont uniques', () => {
    const ids = DRIFT_GENERATORS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("le workflow planifié lance bien ce script et l'issue qui porte son étiquette", () => {
    const workflow = readFileSync(
      resolve(ROOT, '.github/workflows/data-drift.yml'),
      'utf8'
    );
    expect(workflow).toContain('scripts/check-data-drift.mjs');
    expect(workflow).toContain('data-drift');
    expect(workflow).toContain('schedule:');
  });
});

describe('guetteur des trajectoires de sondes et de petits corps', () => {
  // Refus RÉEL d'Horizons à une date lointaine, relevé le 2026-12-23 pour Hera.
  const REFUSAL =
    'No ephemeris for target "Hera (spacecraft)" after A.D. 2027-JAN-13 00:01:09.1843 TDB';
  const at = (iso: string) => Date.parse(iso);

  it('lit la fin servie dans le refus, et ne prend pas une panne pour une fin', () => {
    expect(servedEndMs(REFUSAL)).toBe(at('2027-01-13T00:01:00Z'));
    expect(servedEndMs('$$SOE\n$$EOE')).toBe(Infinity);
    expect(() => servedEndMs('API ERROR: HTTP code 500')).toThrow(/sans fin/);
  });

  it('aurait signalé Hera et Hayabusa2, et laisse tranquille ce qui ne presse pas', () => {
    const served = servedEndMs(REFUSAL);
    // Hera s'arrêtait le 3 novembre : signalée dès qu'Horizons a servi la suite.
    expect(isLonger(at('2026-11-03'), served, at('2026-12-21'))).toBe(true);
    expect(isLonger(at('2027-01-12'), served, at('2026-12-23'))).toBe(false);
    // Parker : Horizons va jusqu'en 2033, notre fichier jusqu'à fin 2029. Rien ne presse en 2026.
    const parker = [at('2029-12-31'), at('2033-01-01')] as const;
    expect(isLonger(...parker, at('2026-12-23'))).toBe(false);
    expect(isLonger(...parker, at('2029-02-01'))).toBe(true);
    // DSCOVR, servi par tranches d'une semaine (2026-12-31) : la petite rallonge ne compte que quand la fin est proche.
    const dscovr = [at('2027-01-11'), at('2027-01-18')] as const;
    expect(isLonger(...dscovr, at('2026-12-31'))).toBe(true);
    expect(isLonger(...dscovr, at('2026-12-01'))).toBe(false);
  });

  it('une mission finie n’alerte plus, et son fichier s’arrête à sa vraie fin : DART à l’impact, Dawn à la fin de la reconstruction', () => {
    // Horizons laisse DART posée sur Dimorphos jusqu'en 2099 : sans cette liste, une fausse alarme par semaine.
    const { bodies } = JSON.parse(
      readFileSync(
        resolve(ROOT, 'public/assets/ephemerides/manifest.json'),
        'utf8'
      )
    ) as {
      bodies: Record<
        string,
        {
          startJdTdb: number;
          stepDays: number;
          sampleCount: number;
          impulses?: number[];
        }
      >;
    };
    expect(Object.keys(ENDED)).toEqual([
      'dart',
      'dawn',
      'galileo',
      'messenger',
      'near-shoemaker',
      'akatsuki',
      'insight',
      'curiosity',
      'perseverance',
      'spirit',
      'opportunity',
      'phoenix-lander',
      'mars-pathfinder',
      'chandrayaan-3',
      'slim',
      'lcross',
      'ladee',
      'galileo-probe',
      'mars-orbiter-mission',
      'maven',
      'stereo-b',
      'genesis-capsule',
      'stardust-capsule',
      'osiris-rex-capsule',
      'snoopy',
      'integral',
      'iue',
      'halca',
    ]);
    // Les trous d'Horizons (TESS, Roman, 2026-12-30) : le fichier finit AVANT l'instant interrogé, sans quoi il porterait la position figée.
    for (const [name, at] of Object.entries(HOLES)) {
      const {
        startJdTdb: from,
        stepDays: step,
        sampleCount: n,
      } = bodies[name]!;
      expect((from + step * (n - 1) - 2440587.5) * 86_400_000).toBeLessThan(
        Date.parse(`${at.replace(' ', 'T')}Z`)
      );
    }
    expect(
      isFrozen([
        [1, 2, 3],
        [1, 2, 3],
      ])
    ).toBe(true);
    expect(
      isFrozen([
        [1, 2, 3],
        [1, 2, 4],
      ])
    ).toBe(false);
    const { startJdTdb, stepDays, sampleCount } = bodies['dart']!;
    const end = startJdTdb + stepDays * (sampleCount - 1);
    const impact = bodies['dimorphos']!.impulses![0]!;
    expect(Math.abs(end - impact) * 86_400).toBeLessThan(1);
    // Dawn : l'en-tête d'Horizons (« Final reconstruction from tracking data … 2018-Oct-31 »), au jour près.
    const dawn = bodies['dawn']!;
    const dawnEnd = dawn.startJdTdb + dawn.stepDays * (dawn.sampleCount - 1);
    expect((dawnEnd - 2440587.5) * 86_400_000).toBe(Date.UTC(2018, 9, 31));
  });

  it('ne compare que des nœuds que le fichier et Horizons couvrent tous les deux', () => {
    const entry = { startJdTdb: 2461041.5, stepDays: 1, sampleCount: 400 }; // dès le 2026-01-01
    const now = at('2026-12-23');
    expect(nodesToCompare(entry, Infinity, now)).toEqual([356]);
    expect(
      nodesToCompare({ ...entry, sampleCount: 1000 }, Infinity, now)
    ).toEqual([356, 446, 536, 721]);
    expect(
      nodesToCompare({ ...entry, sampleCount: 1000 }, at('2027-01-12'), now)
    ).toEqual([356]);
    expect(
      nodesToCompare({ ...entry, sampleCount: 10 }, Infinity, now)
    ).toEqual([]);
  });

  it('relit aussi les petits corps, avec l’orbite que leur fichier porte vraiment', () => {
    const { bodies } = JSON.parse(
      readFileSync(
        resolve(ROOT, 'public/assets/ephemerides/manifest.json'),
        'utf8'
      )
    ) as {
      bodies: Record<
        string,
        {
          target: string;
          center: string;
          segmentOf?: string;
          primary?: { target: string; fromJdTdb: number; toJdTdb: number };
        }
      >;
    };
    const { probes, smallBodies } = watchedTrajectories(bodies);
    const names = smallBodies.map(([name]) => name);
    for (const name of ['quaoar', 'eris', 'ceres', 'halley', 'arrokoth'])
      expect(names).toContain(name);
    expect(probes.map(([name]) => name)).toContain('hera');
    for (const planet of ['jupiter', 'sun', 'moon', 'apophis-earth'])
      expect(names).not.toContain(planet);

    const { primary, target } = bodies['arrokoth']!;
    expect(targetAt(bodies['arrokoth']!, primary!.fromJdTdb)).toBe(
      primary!.target
    );
    expect(targetAt(bodies['arrokoth']!, primary!.toJdTdb + 1)).toBe(target);
    expect(targetAt(bodies['quaoar']!, 2_461_400)).toBe('50000;');

    // Quaoar, recalculé par le JPL : 60 km d'écart aujourd'hui, 1 163 au début du fichier. Il faut regarder les bouts.
    expect(isSteady(bodies['quaoar']!.target)).toBe(true);
    const file = { startJdTdb: 2415020.5, stepDays: 64, sampleCount: 1148 };
    expect(nodesAcross(file, at('2026-12-26'))).toEqual([
      0, 287, 574, 725, 860, 1147,
    ]);
    expect(isSteady(bodies['halley']!.target)).toBe(false);
    expect(isSteady(bodies['hera']!.target)).toBe(false);
  });

  it('lit les positions d’une table CSV et refuse une réponse sans table', () => {
    const row =
      '2461397.5, A.D. 2026-Dec-23 00:00:00.0000, 1.5E+00, -2.0E-01, 3.0E-02,';
    expect(parsePositions(`x\n$$SOE\n${row}\n$$EOE`)).toEqual([
      [1.5, -0.2, 0.03],
    ]);
    expect(() => parsePositions('Too many requests')).toThrow(/sans table/);
  });
});
