import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TOUR_SCRIPTS } from './tourScripts';
import { figureRadiiKm } from './bodyFigure';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { craftModelFor } from './craftModels';
import type { TourStep } from '@/core/tourEngine';
import { MISSION_DATE_TOLERANCE_MS } from '@/core/missionEvents';
import { KM_PER_AU } from '@/core/scaleTransition';
import { EphemerisService } from '@/core/EphemerisService';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import { shapeMesh } from './shapeMeshFixture';
import {
  EPHEMERIS_SEGMENTS,
  MISSION_INDEX,
  clock,
  jdTdb,
  missionEventOf,
  numberPattern,
  sceneDateAt,
  segmentDistanceKm,
  segmentOrbitAt,
  solarInclinationDeg,
} from './missionTestSupport';

/**
 * LES VISITES DE MISSION (GAL-MISSION-EXPLORATION-002) : Rosetta, Parker Solar Probe, ExoMars TGO et Juno.
 * Chaque événement qu'une visite NOMME se résout sur un événement unique des relevés (jamais une date
 * recopiée dans la fiche), chaque nombre de ses légendes est confronté au fichier qui le porte dans les
 * quatre langues, la NATURE de chaque événement est vérifiée (arrivée, mise en orbite, contact : trois
 * choses différentes), et chaque approche d'un engin dit, après elle, que la taille est une échelle de
 * présentation et l'orientation illustrative.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, path), 'utf-8')) as T;

const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
type Locale = (typeof LOCALES)[number];
type Caption = Extract<TourStep, { kind: 'caption' }>;
const isCaption = (step: TourStep): step is Caption => step.kind === 'caption';

const MISSION_TOURS = [
  'rosetta-67p',
  'parker-venus-sun',
  'exomars-tgo-mars',
  'juno-jupiter',
  // GAL-MISSION-COVERAGE-003 : visites enrichies puis visites neuves
  'cassini-saturn-titan',
  'osiris-rex-bennu',
  'new-horizons-pluto',
  'voyager2-giants',
  'voyager1-jupiter-saturn',
  'solar-orbiter-venus-sun',
  'bepicolombo-mercury',
  'juice-jupiter-assists',
  'hayabusa2-ryugu-return',
  'hera-didymos',
  'lucy-trojans',
  'dawn-vesta-ceres',
  'galileo-jupiter',
  'messenger-mercury',
  'near-shoemaker-eros',
  'stardust-wild-2',
  'mars-express-moons',
  'psyche-europa-clipper',
  'pluto-family',
  'once-seen-moons',
  'apophis-2029',
  // Lot 5 (2026-12-30) : les engins entrés au lot 4, sans modèle
  'pioneers-jupiter-saturn',
  'moon-lro-artemis',
  'venus-express-akatsuki',
  'mars-odyssey-insight',
  'deep-impact-comets',
  'space-telescopes',
  'ulysses-stereo-sun',
  // Lot 14 (2026-12-30) : les engins du lot 13, sans modèle
  'mars-four-landings',
  'moon-water',
  'moon-india-japan',
  'sun-sentinels',
  'oldest-light',
  'mariner-2-venus',
] as const;
/** Les visites SANS modèle d'engin publié : aucune approche, aucune inspection, et la légende finale le dit. */
const MODELLESS_TOURS = [
  'solar-orbiter-venus-sun',
  'bepicolombo-mercury',
  'juice-jupiter-assists',
  'hayabusa2-ryugu-return',
  'hera-didymos',
  'lucy-trojans',
  'mars-express-moons',
  'psyche-europa-clipper',
  'venus-express-akatsuki',
] as const;

const script = (id: string) => {
  const found = TOUR_SCRIPTS.find((s) => s.id === id);
  if (!found) throw new Error(`visite absente : ${id}`);
  return found;
};
const APPROACH_TOURS = MISSION_TOURS.filter((id) =>
  script(id).steps.some((s) => s.kind === 'approachCraft')
);
const allText = (id: string, locale: Locale): string =>
  script(id)
    .steps.filter(isCaption)
    .map((c) => c.text[locale])
    .join(' ');
function expectEverywhere(id: string, pattern: RegExp | string): void {
  for (const locale of LOCALES) {
    const text = allText(id, locale);
    if (typeof pattern === 'string') expect(text, locale).toContain(pattern);
    else expect(text, locale).toMatch(pattern);
  }
}
function captionAfter(
  steps: readonly TourStep[],
  index: number,
  locale: Locale
): string {
  const next = steps.slice(index + 1).find(isCaption);
  if (!next) throw new Error(`aucune légende après l'étape ${index}`);
  return next.text[locale];
}
const bodies = flattenBodies(CELESTIAL_CONFIG);
const radiusOf = (name: string): number => {
  const radius = bodies.get(name)?.realData?.radiusKm;
  if (!radius) throw new Error(`rayon absent : ${name}`);
  return radius;
};

type Mission = Extract<TourStep, { kind: 'jumpToMissionEvent' }>;
const missionSteps = (id: string) =>
  script(id).steps.filter((s): s is Mission => s.kind === 'jumpToMissionEvent');
const eventOf = (
  id: string,
  craft: string,
  event: string,
  extra: Partial<Mission> = {}
) => {
  const step = missionSteps(id).find(
    (s) =>
      s.craft === craft &&
      s.event === event &&
      Object.entries(extra).every(
        ([k, v]) => (s as unknown as Record<string, unknown>)[k] === v
      )
  );
  if (!step) throw new Error(`étape absente : ${id} ${craft} ${event}`);
  return missionEventOf(step);
};

const flybyFile = readJson<{
  events: {
    probe: string;
    body: string;
    closestAt: string;
    closestKm: number;
    speedKmS: number;
    measuredFrom: string;
    retrieved: string;
  }[];
}>('src/seo/flybyEvents.json').events;
const insertionFile = readJson<{
  insertions: {
    probe: string;
    body: string;
    at: string;
    distanceKm: number;
    speedKmS: number;
    thrust?: { from: string; to: string };
  }[];
}>('src/seo/orbitInsertions.json').insertions;
const contactFile = readJson<{
  contacts: {
    probe: string;
    body: string;
    kind: string;
    at: string;
    sceneAt: string;
    distanceKm: number;
    speedKmS: number;
    rotationSpeedKmS: number;
  }[];
}>('src/seo/surfaceContacts.json').contacts;
const perihelionFile = readJson<{
  sunRadiusKm: number;
  perihelia: {
    probe: string;
    at: string;
    distanceKm: number;
    altitudeKm: number;
    speedKmS: number;
  }[];
}>('src/seo/perihelia.json');
const perijoveFile = readJson<{
  jupiterRadiusKm: number;
  perijoves: {
    pj: number;
    at: string;
    distanceKm: number;
    altitudeKm: number;
    speedKmS: number;
  }[];
}>('src/seo/perijoves.json');

const flybyAt = (probe: string, body: string, at: string) => {
  const found = flybyFile.find(
    (e) => e.probe === probe && e.body === body && e.closestAt === at
  );
  if (!found) throw new Error(`survol absent : ${probe} ${body} ${at}`);
  return found;
};
const insertionOf = (probe: string, body: string) =>
  insertionFile.find((e) => e.probe === probe && e.body === body)!;
const parkerPerihelia = perihelionFile.perihelia
  .filter((e) => e.probe === 'parker-solar-probe')
  .sort((a, b) => a.at.localeCompare(b.at));
const parkerFlybys = flybyFile
  .filter((e) => e.probe === 'parker-solar-probe' && e.body === 'venus')
  .sort((a, b) => a.closestAt.localeCompare(b.closestAt));

/** TT - UTC en secondes à une date donnée : 32,184 s + TAI - UTC (35 s en 2014). */
const TT_MINUS_UTC_2014 = 32.184 + 35;
const day = 86_400_000;
const LAGRANGE = horizonsServiceFromDisk();

describe('les visites de mission nomment leurs événements, elles ne les datent pas', () => {
  it.each(MISSION_TOURS)(
    '%s : chaque sélecteur désigne UN événement des relevés',
    (id) => {
      expect(missionSteps(id).length).toBeGreaterThan(0);
      // `missionEventOf` lève si le sélecteur est absent ou ambigu : la visite s'arrêterait.
      for (const step of missionSteps(id))
        expect(() => missionEventOf(step), JSON.stringify(step)).not.toThrow();
    }
  );

  it.each(MISSION_TOURS)(
    '%s : aucune date écrite ne double l’instant d’un événement des relevés',
    (id) => {
      const events = MISSION_INDEX.map((e) => new Date(e.at).getTime());
      for (const step of script(id).steps) {
        if (step.kind !== 'jumpToDate') continue;
        const near = events.find(
          (t) => Math.abs(t - step.date.getTime()) <= MISSION_DATE_TOLERANCE_MS
        );
        expect(near, step.date.toISOString()).toBeUndefined();
      }
    }
  );

  it.each(MISSION_TOURS)(
    '%s : une caméra « depuis la sonde » n’est posée que sur un segment centré sur le corps et couvrant la date',
    (id) => {
      const probes = new Set(
        readJson<{ order: string[] }>('src/registry/spacecraft/order.json')
          .order
      );
      const steps = script(id).steps;
      steps.forEach((step, index) => {
        if (step.kind !== 'flyTo' || step.from === undefined) return;
        if (!probes.has(step.from)) return;
        const at = sceneDateAt(steps, index);
        expect(at, `étape ${index}`).not.toBeNull();
        // Les corps qu'une mission est allée voir passent hors de tout segment : `flybyPages.test.ts`
        // tient la scène à 4 km près de la distance mesurée (8 km pour Tempel 1). L'arrivée de DART a son propre test plus bas.
        const measured = flybyFile.some(
          (e) =>
            e.probe === step.from &&
            e.body === step.body &&
            (e.measuredFrom !== 'centre' || e.body === 'patroclus') &&
            Date.parse(e.closestAt) === at!.getTime()
        );
        // Les captures de Dawn au moteur ionique tombent avant ses segments : leur test, plus bas, tient la
        // distance de la scène à celle du relevé.
        const capture = insertionFile.some(
          (e) =>
            e.probe === 'dawn' &&
            e.probe === step.from &&
            e.body === step.body &&
            Date.parse(e.at) === at!.getTime()
        );
        if (
          measured ||
          capture ||
          (step.from === 'dart' && step.body === 'dimorphos') ||
          // Selam, à 3,1 km de Dinkinesh : `publishedOrbits.test.ts` confronte cette vue-là aux photos de Lucy.
          (step.from === 'lucy' && step.body === 'selam') ||
          // Dactyle, à l'instant de la photo la plus proche : le même test compare la direction de Galileo à la trajectoire reconstituée de la mission.
          (step.from === 'galileo' && step.body === 'dactyl')
        )
          return;
        // Un télescope des points de Lagrange n'a de segment qu'à son lancement : à plus d'un million de km de la Terre, son fichier
        // héliocentrique donne la direction à moins d'un demi-degré (la Terre dessinée est à 4 700 km de son centre).
        const away = LAGRANGE.getHeliocentricAU(step.from, at!);
        const planet = LAGRANGE.getHeliocentricAU(step.body, at!);
        if (
          step.body === 'earth' &&
          away &&
          planet &&
          away.distanceTo(planet) * KM_PER_AU > 1_000_000
        )
          return;
        const jd = jdTdb(at!, 0);
        const covering = Object.entries(EPHEMERIS_SEGMENTS).filter(
          ([name, m]) =>
            // Un segment de survol (`sonde--corps-date`) ou de phase en orbite (`sonde-corps`).
            (name.startsWith(`${step.from}--${step.body}-`) ||
              name === `${step.from}-${step.body}`) &&
            m.center === step.body &&
            jd >= m.startJdTdb &&
            jd <= m.startJdTdb + m.stepDays * (m.sampleCount - 1)
        );
        expect(covering.length, `${id} étape ${index}`).toBeGreaterThan(0);
      });
    }
  );

  it.each(APPROACH_TOURS)(
    '%s : après chaque approche, la légende dit échelle de présentation ET orientation illustrative, dans les quatre langues',
    (id) => {
      const steps = script(id).steps;
      const words: Record<Locale, RegExp[]> = {
        en: [/presentation scale/, /illustrative orientation/],
        fr: [/échelle de présentation/, /orientation illustrative/],
        es: [/escala de presentación/, /orientación ilustrativa/],
        'pt-BR': [/escala de apresentação/, /orientação ilustrativa/],
      };
      let approaches = 0;
      steps.forEach((step, index) => {
        if (step.kind !== 'approachCraft') return;
        approaches++;
        // Le modèle existe au registre : aucune forme n'est inventée.
        expect(craftModelFor(step.craft), step.craft).not.toBeNull();
        // La légende qui SUIT l'approche vient avant toute autre étape qui bouge la scène.
        const next = steps[index + 1];
        expect(next?.kind, `${id} étape ${index + 1}`).toBe('caption');
        for (const locale of LOCALES)
          for (const word of words[locale])
            expect(captionAfter(steps, index, locale), locale).toMatch(word);
        // L'engin approché est celui dont un événement vient d'être montré ; après un saut à une date, la légende le NOMME.
        const last = steps
          .slice(0, index)
          .reverse()
          .find(
            (s) => s.kind === 'jumpToMissionEvent' || s.kind === 'jumpToDate'
          );
        if (last?.kind === 'jumpToMissionEvent')
          expect(last.craft, `${id} étape ${index}`).toBe(step.craft);
        else
          for (const locale of LOCALES)
            expect(
              captionAfter(steps, index, locale),
              `${id} étape ${index} ${locale}`
            ).toMatch(
              new RegExp(
                `\\b${/^[a-z]+(-\d+)?/.exec(step.craft)![0].replace('-', '.')}\\b`,
                'i'
              )
            );
      });
      expect(approaches).toBeGreaterThan(0);
    }
  );

  it.each(MISSION_TOURS)(
    '%s : aucun tiret cadratin dans le texte publié',
    (id) => {
      for (const locale of LOCALES)
        expect(allText(id, locale), locale).not.toMatch(/[—–]/);
    }
  );
});

describe('Rosetta : l’arrivée, la mise en orbite et le contact sont trois événements différents', () => {
  const id = 'rosetta-67p';
  const lutetia = eventOf(id, 'rosetta', 'flyby', { body: 'lutetia' });
  const insertion = eventOf(id, 'rosetta', 'orbit-insertion');
  const contact = eventOf(id, 'rosetta', 'surface-contact');
  const dates = script(id).steps.flatMap((s) =>
    s.kind === 'jumpToDate' ? [s.date] : []
  );
  const [arrival, release] = dates as [Date, Date];

  it('Lutetia : instant, distance au centre, vitesse, diamètre du catalogue', () => {
    const e = flybyAt('rosetta', 'lutetia', lutetia.at);
    expectEverywhere(id, clock(e.closestAt));
    expectEverywhere(id, numberPattern(e.closestKm, 0));
    expectEverywhere(id, numberPattern(e.speedKmS, 0));
    expectEverywhere(id, numberPattern(radiusOf('lutetia') * 2, 0));
  });

  it('« la Terre et Mars en chemin » : le relevé les porte, et la comète est à plus de quatre ans', () => {
    expect(
      flybyFile.filter((e) => e.probe === 'rosetta' && e.body === 'earth')
        .length
    ).toBeGreaterThan(0);
    expect(
      flybyFile.filter((e) => e.probe === 'rosetta' && e.body === 'mars').length
    ).toBeGreaterThan(0);
    expect(arrival.getTime() - new Date(lutetia.at).getTime()).toBeGreaterThan(
      4 * 365 * day
    );
  });

  it('l’arrivée est une arrivée par rendez-vous, pas une mise en orbite : le 6 août 2014, plus d’un mois avant l’instant calculé', () => {
    expect(arrival.toISOString().slice(0, 10)).toBe('2014-08-06');
    expect(
      new Date(insertion.at).getTime() - arrival.getTime()
    ).toBeGreaterThan(30 * day);
    const words: Record<Locale, RegExp> = {
      en: /not an orbit insertion/,
      fr: /pas une mise en orbite/,
      es: /no una inserción en órbita/,
      'pt-BR': /não uma inserção em órbita/,
    };
    const steps = script(id).steps;
    const index = steps.findIndex(
      (s) => s.kind === 'jumpToDate' && s.date.getTime() === arrival.getTime()
    );
    for (const locale of LOCALES)
      expect(captionAfter(steps, index, locale), locale).toMatch(words[locale]);
  });

  it('la distance au centre le jour de l’arrivée et au largage est celle du binaire servi', () => {
    const arrivalKm = segmentDistanceKm(
      'rosetta--churyumov-gerasimenko-2015-02-14',
      arrival,
      TT_MINUS_UTC_2014
    );
    expect(Math.round(arrivalKm)).toBe(102);
    expectEverywhere(id, numberPattern(Math.round(arrivalKm), 0));
    // ESA dit « about 100 km from its surface » : le rayon moyen du catalogue y ajoute à peine 2 km.
    expect(arrivalKm - radiusOf('churyumov-gerasimenko')).toBeGreaterThan(95);
    expect(arrivalKm - radiusOf('churyumov-gerasimenko')).toBeLessThan(105);
    expectEverywhere(
      id,
      numberPattern(radiusOf('churyumov-gerasimenko') * 2, 1)
    );
    const releaseKm = segmentDistanceKm(
      'rosetta--churyumov-gerasimenko-2015-02-14-2014-11-11-22h13',
      release,
      TT_MINUS_UTC_2014
    );
    expect(releaseKm).toBeCloseTo(22.6, 1);
    expectEverywhere(id, numberPattern(Math.round(releaseKm * 10) / 10, 1));
  });

  it('la mise en orbite : instant, distance, vitesse en cm/s (relevé)', () => {
    const e = insertionOf('rosetta', 'churyumov-gerasimenko');
    expect(insertion.at).toBe(e.at);
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 1));
    expectEverywhere(id, numberPattern(e.speedKmS * 1e5, 1));
  });

  it('le largage de Philae : heure de l’ESA, impulsion de la trajectoire à moins d’une minute, heures et délai dits', () => {
    expect(release.toISOString()).toBe('2014-11-12T08:35:00.000Z');
    const segment =
      EPHEMERIS_SEGMENTS[
        'rosetta--churyumov-gerasimenko-2015-02-14-2014-11-11-22h13'
      ]!;
    const jd = jdTdb(release, TT_MINUS_UTC_2014);
    const nearest = Math.min(
      ...segment.impulses!.map((impulse) => Math.abs(impulse - jd) * 86_400)
    );
    expect(nearest).toBeLessThan(60);
    for (const text of ['08:35', '09:03', '16:03']) expectEverywhere(id, text);
    expectEverywhere(id, numberPattern(28, 0));
    expectEverywhere(id, numberPattern(22.5, 1));
  });

  it('le contact est celui de l’orbiteur au repos, pas de Philae, et la légende le dit', () => {
    const e = contactFile.find(
      (c) => c.probe === 'rosetta' && c.body === 'churyumov-gerasimenko'
    )!;
    expect(e.kind).toBe('rest');
    expect(contact.at).toBe(e.sceneAt);
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 3));
    expectEverywhere(id, numberPattern(e.speedKmS * 1e5, 1));
    expectEverywhere(id, numberPattern(e.rotationSpeedKmS * 1e5, 1));
    // Au repos SOUS la vitesse de la surface entraînée par la rotation : c'est le critère du relevé.
    expect(e.speedKmS).toBeLessThan(e.rotationSpeedKmS);
    // La distance au centre dépasse le rayon du catalogue : « le noyau n'est pas une sphère ».
    expect(e.distanceKm).toBeGreaterThan(radiusOf('churyumov-gerasimenko'));
    const words: Record<Locale, RegExp> = {
      en: /the orbiter, at rest on the nucleus, not Philae/,
      fr: /l’orbiteur, au repos sur le noyau, pas Philae/,
      es: /el orbitador, en reposo sobre el núcleo, no Philae/,
      'pt-BR': /o orbitador, em repouso sobre o núcleo, não a Philae/,
    };
    for (const locale of LOCALES)
      expect(allText(id, locale), locale).toMatch(words[locale]);
  });

  it('Philae n’est jamais une cible : ni modèle, ni trajectoire ; le modèle de Rosetta n’en porte qu’une pièce nommée', () => {
    expect(craftModelFor('philae')).toBeNull();
    expect(Object.keys(EPHEMERIS_SEGMENTS).join(' ')).not.toMatch(/philae/i);
    const models = readJson<{
      models: { targets: string[]; parts?: { label: { en: string } }[] }[];
    }>('src/registry/craft/models.json').models;
    const rosetta = models.find((m) => m.targets.includes('rosetta'))!;
    expect(rosetta.parts?.map((p) => p.label.en)).toContain('Lander (Philae)');
    for (const step of script(id).steps) {
      if (step.kind === 'flyTo') expect(step.body).not.toBe('philae');
      if (step.kind === 'approachCraft' || step.kind === 'inspectCraft')
        expect(step.craft).toBe('rosetta');
    }
  });
});

describe('Parker Solar Probe : chaque survol de Vénus abaisse le périhélie suivant', () => {
  const id = 'parker-venus-sun';
  const first = eventOf(id, 'parker-solar-probe', 'flyby', { occurrence: 1 });
  const last = eventOf(id, 'parker-solar-probe', 'flyby', {
    occurrence: parkerFlybys.length,
  });
  const p1 = eventOf(id, 'parker-solar-probe', 'perihelion', {
    occurrence: 1,
  });
  const p22 = eventOf(id, 'parker-solar-probe', 'perihelion', {
    occurrence: 22,
  });
  const peri = (at: string) => parkerPerihelia.find((e) => e.at === at)!;
  const degrees = (distanceKm: number) =>
    (2 * Math.asin(perihelionFile.sunRadiusKm / distanceKm) * 180) / Math.PI;

  it('les survols nommés sont le premier et le dernier des survols de Vénus, et le compte dit est celui du relevé', () => {
    expect(first.at).toBe(parkerFlybys[0]!.closestAt);
    expect(last.at).toBe(parkerFlybys.at(-1)!.closestAt);
    expectEverywhere(id, new RegExp(`(?<!\\d)${parkerFlybys.length}(?!\\d)`));
    for (const e of [parkerFlybys[0]!, parkerFlybys.at(-1)!]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
      expectEverywhere(
        id,
        numberPattern(Math.round(e.closestKm - radiusOf('venus')), 0)
      );
    }
  });

  it('le périhélie qui suit chaque survol est plus proche du Soleil que celui qui suivait le précédent', () => {
    const afterEach = parkerFlybys.map((f) =>
      parkerPerihelia.find((p) => p.at > f.closestAt)!
    );
    for (let i = 1; i < afterEach.length; i++)
      expect(afterEach[i]!.distanceKm, `survol ${i + 1}`).toBeLessThan(
        afterEach[i - 1]!.distanceKm
      );
    // Le premier et le 22e périhélie sont bien « après le premier survol » et « après le dernier survol ».
    expect(afterEach[0]!.at).toBe(p1.at);
    expect(afterEach.at(-1)!.at).toBe(p22.at);
  });

  it('les deux périhélies : instant, distance, altitude, vitesse, rapport et angles du Soleil', () => {
    const a = peri(p1.at);
    const b = peri(p22.at);
    for (const e of [a, b]) {
      expectEverywhere(id, clock(e.at));
      expectEverywhere(id, numberPattern(e.distanceKm, 0));
      expectEverywhere(id, numberPattern(e.altitudeKm, 0));
    }
    expectEverywhere(id, numberPattern(a.speedKmS, 1));
    expectEverywhere(id, numberPattern(b.speedKmS, 2));
    expectEverywhere(id, numberPattern(perihelionFile.sunRadiusKm, 0));
    expectEverywhere(id, numberPattern(a.distanceKm / b.distanceKm, 1));
    expectEverywhere(id, numberPattern(degrees(a.distanceKm), 1));
    expectEverywhere(id, numberPattern(degrees(b.distanceKm), 1));
    expectEverywhere(id, numberPattern(degrees(149_597_870.7), 2));
    // Le 22e se dit « 22 » dans les quatre langues.
    expectEverywhere(id, /(?<!\d)22(?!\d)/);
    expect(parkerPerihelia.indexOf(b)).toBe(21);
    // Ces deux périhélies sont ANTÉRIEURS à la date de lecture : ce ne sont pas des prédictions.
    const bounds = readJson<{
      bounds: { probe: string; retrieved: string }[];
    }>('src/seo/perihelia.json').bounds.find(
      (x) => x.probe === 'parker-solar-probe'
    )!;
    expect(b.at.slice(0, 10) <= bounds.retrieved).toBe(true);
  });
});

describe('ExoMars TGO : l’instant calculé tombe dans la combustion de l’ESA', () => {
  const id = 'exomars-tgo-mars';
  const event = eventOf(id, 'exomars-tgo', 'orbit-insertion', { body: 'mars' });

  it('instant, distance au centre et vitesse du relevé', () => {
    const e = insertionOf('exomars-tgo', 'mars');
    expect(event.at).toBe(e.at);
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 0));
    expectEverywhere(id, numberPattern(e.speedKmS, 2));
  });

  it('la fenêtre de 13:05 à 15:24 GMT, 139 minutes, contient l’instant, avant sa fin', () => {
    const start = Date.parse('2016-10-19T13:05:00Z');
    const end = Date.parse('2016-10-19T15:24:00Z');
    expect((end - start) / 60_000).toBe(139);
    const at = Date.parse(event.at);
    expect(at).toBeGreaterThan(start);
    expect(at).toBeLessThan(end);
    for (const text of ['13:05', '15:24', '139']) expectEverywhere(id, text);
  });

  it('Schiaparelli : jamais montré, ni modèle ni trajectoire, et le texte le dit', () => {
    expect(craftModelFor('schiaparelli')).toBeNull();
    expect(Object.keys(EPHEMERIS_SEGMENTS).join(' ')).not.toMatch(
      /schiaparelli/i
    );
    // Trois jours avant la capture, le 16 octobre : la date écrite dans la légende est celle de l'ESA.
    expect(
      (Date.parse(event.at) - Date.parse('2016-10-16T14:42:00Z')) / day
    ).toBeGreaterThan(2.5);
    expect(
      (Date.parse(event.at) - Date.parse('2016-10-16T14:42:00Z')) / day
    ).toBeLessThan(3.5);
    expectEverywhere(id, '14:42');
  });
});

describe('Dawn : deux mondes l’un après l’autre, au moteur ionique', () => {
  const id = 'dawn-vesta-ceres';
  const service = horizonsServiceFromDisk();
  const mars = flybyFile.find((e) => e.probe === 'dawn' && e.body === 'mars')!;

  /** Inclinaison sur l'écliptique (le plan XZ de la scène) de l'orbite suivie, lue sur deux positions à un jour d'écart. */
  const inclinationDeg = (name: string, iso: string): number => {
    const a = service.getHeliocentricAU(name, new Date(iso))!;
    const b = service.getHeliocentricAU(name, new Date(Date.parse(iso) + day))!;
    const normal = a.clone().cross(b).normalize();
    return (Math.acos(Math.abs(normal.y)) * 180) / Math.PI;
  };

  it('Mars : l’instant, la distance, la vitesse, et ce que le passage change à la route', () => {
    expectEverywhere(id, clock(mars.closestAt));
    expectEverywhere(id, numberPattern(mars.closestKm, 0));
    expectEverywhere(id, numberPattern(mars.speedKmS, 2));
    // Témoin d'une autre source : le catalogue de la NASA (NSSDCA) écrit 00:27:58 UT, à 542 km de la surface.
    expect(clock(mars.closestAt)).toBe('00:27:58');
    expect(Math.abs(mars.closestKm - 3396.2 - 542)).toBeLessThan(1);
    expect(mars.closestAt.slice(0, 10)).toBe('2009-02-18');
    for (const [name, at] of [
      ['dawn', '2009-02-10T00:00:00Z'],
      ['dawn', '2009-02-26T00:00:00Z'],
      ['vesta', '2009-02-18T00:00:00Z'],
    ] as const)
      expectEverywhere(
        id,
        new RegExp(`${numberPattern(inclinationDeg(name, at), 1).source}°`)
      );
  });

  it('les deux captures : instant, distance, vitesse du relevé, et la poussée qui les porte', () => {
    for (const body of ['vesta', 'ceres']) {
      const e = insertionOf('dawn', body);
      expect(eventOf(id, 'dawn', 'orbit-insertion', { body }).at).toBe(e.at);
      expectEverywhere(id, clock(e.at));
      expectEverywhere(id, numberPattern(e.distanceKm, 0));
      expectEverywhere(
        id,
        new RegExp(`(?<!\\d)${(e.speedKmS * 1000).toFixed(0)}[\\u00a0 ]m/s`)
      );
      // La scène dessine la sonde là où le relevé la mesure : la caméra peut regarder depuis elle.
      const at = new Date(e.at);
      const servedKm =
        service
          .getHeliocentricAU('dawn', at)!
          .distanceTo(service.getHeliocentricAU(body, at)!) * KM_PER_AU;
      expect(Math.abs(servedKm / e.distanceKm - 1), body).toBeLessThan(0.005);
      // Un moteur ionique : la poussée dure plus d'un jour de chaque côté, jamais une impulsion.
      const [from, to] = [e.thrust!.from, e.thrust!.to].map(Date.parse);
      expect(Date.parse(e.at) - from!).toBeGreaterThan(20 * 3_600_000);
      expect(to! - Date.parse(e.at)).toBeGreaterThan(20 * 3_600_000);
    }
    const vesta = insertionOf('dawn', 'vesta').thrust!;
    expect([vesta.from.slice(0, 10), vesta.to.slice(0, 10)]).toEqual([
      '2011-07-13',
      '2011-07-17',
    ]);
    // L'annonce de la NASA : 4 h 39 du matin, heure du Pacifique (UTC-8), à environ 61 000 km.
    const ceres = insertionOf('dawn', 'ceres');
    expect(
      Math.abs(Date.parse(ceres.at) - Date.parse('2015-03-06T12:39:00Z'))
    ).toBeLessThan(10 * 60_000);
    expect(Math.abs(ceres.distanceKm / 61_000 - 1)).toBeLessThan(0.01);
    expectEverywhere(id, '12:39');
  });

  it('les tailles des deux lieux et des deux mondes, et les dates des images de Cérès', () => {
    for (const [body, place] of [
      ['vesta', 'Rheasilvia'],
      ['ceres', 'Occator'],
    ] as const) {
      const named = readJson<{ name: string; diameterKm: number }[]>(
        `public/assets/gazetteer/${body}.json`
      ).find((n) => n.name === place)!;
      expectEverywhere(id, numberPattern(named.diameterKm, 0));
    }
    expectEverywhere(id, numberPattern(radiusOf('vesta') * 2, 0));
    const { acquired } = readJson<{ acquired: { interval: string[][] } }>(
      'src/registry/products/tilesets/ceres-dawn-fc-lamo-clear-global-234ppd.json'
    );
    expect(acquired.interval[0]!.map((d) => d.slice(0, 7))).toEqual([
      '2015-12',
      '2016-09',
    ]);
  });

  it('les deux lieux où la visite descend sont au soleil à l’heure de la scène', () => {
    // Occator était en pleine nuit à la première version, et Rheasilvia à demi. L'axe et la phase des deux mondes
    // sont tenus contre Horizons par `datedSurfaceRotation.test.ts`.
    const ephemeris = new EphemerisService();
    const steps = script(id).steps;
    let body = '';
    let dives = 0;
    steps.forEach((step, index) => {
      if (step.kind === 'flyTo') body = step.body;
      if (step.kind !== 'diveTo') return;
      dives += 1;
      const date = sceneDateAt(steps, index)!;
      const model = PUBLISHED_ROTATIONS.get(body)!;
      const place = readJson<{ name: string; lat: number; lon: number }[]>(
        `public/assets/gazetteer/${body}.json`
      ).find((n) => n.name === step.place)!;
      const [lat, lon] = [place.lat, place.lon].map((x) => (x * Math.PI) / 180);
      const north = ephemeris.getPublishedPole(model, date);
      const meridian = ephemeris.getPublishedMeridian(model, date);
      const east = north.clone().cross(meridian);
      const up = meridian
        .multiplyScalar(Math.cos(lat!) * Math.cos(lon!))
        .addScaledVector(east, Math.cos(lat!) * Math.sin(lon!))
        .addScaledVector(north, Math.sin(lat!));
      const sun = service.getHeliocentricAU(body, date)!.clone().negate();
      const heightDeg = (Math.asin(up.dot(sun.normalize())) * 180) / Math.PI;
      expect(heightDeg, step.place).toBeGreaterThan(20);
      expect(heightDeg, step.place).toBeLessThan(60);
    });
    expect(dives).toBe(2);
  });

  it('les derniers passages rasants, la taille réelle et la fin de la trajectoire', () => {
    const at = script(id).steps.findLast((s) => s.kind === 'jumpToDate')!;
    const date = (at as Extract<TourStep, { kind: 'jumpToDate' }>).date;
    const segment = Object.keys(EPHEMERIS_SEGMENTS).find((name) =>
      /^dawn--ceres-\d{4}-\d\d-\d\d$/.test(name)
    )!;
    const distanceKm = (minutes: number): number =>
      segmentOrbitAt(
        segment,
        new Date(date.getTime() + minutes * 60_000),
        32.184 + 37,
        bodies.get('ceres')!.realData!.massKg!
      ).distanceKm;
    const lowest = distanceKm(0);
    expectEverywhere(id, numberPattern(lowest, 0));
    expectEverywhere(id, numberPattern(lowest - radiusOf('ceres'), 0));
    // La durée d'un tour se lit entre deux passages au plus bas : si près de Cérès, dont le champ n'est pas
    // celui d'une sphère, l'orbite calculée sur un seul instant donnerait 20 h.
    let next = 20 * 60;
    for (let m = next; m <= 34 * 60; m += 5)
      if (distanceKm(m) < distanceKm(next)) next = m;
    expectEverywhere(id, numberPattern(next / 60, 0));
    // C'est bien le bas de l'orbite, à la minute près.
    for (const minutes of [-30, 30])
      expect(distanceKm(minutes)).toBeGreaterThan(lowest);
    const span = craftModelFor('dawn')!.dimensions!.find(
      (d) => d.id === 'solarArraySpan'
    )!;
    expectEverywhere(id, numberPattern(span.valueM, 1));
    const { startJdTdb, stepDays, sampleCount } = EPHEMERIS_SEGMENTS['dawn']!;
    expect(startJdTdb + stepDays * (sampleCount - 1)).toBe(
      jdTdb(new Date('2018-10-31T00:00:00Z'), 0)
    );
    // L'en-tête d'Horizons, relu par `pnpm facts:snapshot`.
    const header = readJson<{
      horizonsObjectData: Record<string, { text: string }>;
    }>('src/config/factSources.snapshot.json').horizonsObjectData['dawn']!.text;
    expect(header).toContain('99% chance of remaining for 50 years');
    expect(header).toContain('Oct 31 and Nov 01 of 2018');
  });
});

/**
 * QUATRE MISSIONS FINIES (2026-12-24). Chaque nombre d'une légende est relu dans le relevé, le fichier servi ou le
 * modèle ; les chiffres de la NASA (lus sur ses pages le 2026-12-24) sont confrontés à la trajectoire quand ils la touchent.
 */
describe('Galileo, MESSENGER, NEAR Shoemaker et Stardust', () => {
  const service = horizonsServiceFromDisk();
  const KM3_S2_SUN = 132_712_440_041.939;

  /** Orbite solaire suivie ce jour-là, lue sur la position et la vitesse du fichier servi. */
  const solarOrbit = (name: string, iso: string) => {
    const t = Date.parse(iso);
    const km = (ms: number) =>
      service
        .getHeliocentricAU(name, new Date(ms))!
        .clone()
        .multiplyScalar(KM_PER_AU);
    const r = km(t);
    const v = km(t + 60_000)
      .sub(km(t - 60_000))
      .divideScalar(120);
    const a = 1 / (2 / r.length() - v.lengthSq() / KM3_S2_SUN);
    const h = r.clone().cross(v);
    const e = Math.sqrt(1 - h.lengthSq() / (KM3_S2_SUN * a));
    return {
      nearestAU: (a * (1 - e)) / KM_PER_AU,
      farthestAU: (a * (1 + e)) / KM_PER_AU,
      inclinationDeg: (Math.acos(Math.abs(h.y) / h.length()) * 180) / Math.PI,
    };
  };
  const passes = (probe: string, body: string) =>
    flybyFile.filter((e) => e.probe === probe && e.body === body);
  const says = (
    id: string,
    e: { closestAt: string; closestKm: number; speedKmS: number }
  ) => {
    expectEverywhere(id, clock(e.closestAt));
    expectEverywhere(id, numberPattern(e.closestKm, 0));
    expectEverywhere(id, numberPattern(e.speedKmS, 2));
  };
  const place = (body: string, name: string) =>
    readJson<{ name: string; diameterKm: number }[]>(
      `public/assets/gazetteer/${body}.json`
    ).find((n) => n.name === name)!;
  const dimension = (craft: string, id: string): number =>
    craftModelFor(craft)!.dimensions!.find((d) => d.id === id)!.valueM;
  const contactOf = (probe: string) =>
    contactFile.find((c) => c.probe === probe)!;

  it('chaque survol que ces visites montrent est dit avec son instant, sa distance et sa vitesse', () => {
    for (const id of [
      'galileo-jupiter',
      'messenger-mercury',
      'near-shoemaker-eros',
      'stardust-wild-2',
    ])
      for (const step of missionSteps(id))
        if (step.event === 'flyby') {
          const at = missionEventOf(step).at;
          says(id, flybyAt(step.craft, step.body!, at));
          // Et la date, en toutes lettres : au moins l'année et le jour.
          expectEverywhere(id, at.slice(0, 4));
          expectEverywhere(
            id,
            new RegExp(`(?<!\\d)${Number(at.slice(8, 10))}(?!\\d)`)
          );
        }
  });

  it('un modèle dont la moitié n’a jamais été vue est dit pour ce qu’il est', () => {
    const half = /\bhalf\b|moitié|mitad|metade/;
    for (const [id, body] of [
      ['near-shoemaker-eros', 'mathilde'],
      ['stardust-wild-2', 'wild-2'],
    ] as const) {
      expect(bodies.get(body)!.model!.credit.en).toMatch(/[Aa]bout half of/);
      expectEverywhere(id, half);
    }
  });

  it('Galileo : trois passages étirent son orbite jusqu’à Jupiter', () => {
    const id = 'galileo-jupiter';
    const farthest = [
      '1989-12-01T00:00:00Z',
      '1990-02-25T00:00:00Z',
      '1990-12-25T00:00:00Z',
      '1992-12-25T00:00:00Z',
    ].map((iso) => solarOrbit('galileo', iso).farthestAU);
    expect(farthest[0]).toBeCloseTo(1, 1);
    for (const au of farthest.slice(1))
      expectEverywhere(id, numberPattern(au, 1));
    expect(farthest[3]).toBeGreaterThan(4.95);
    // 303 km, le chiffre de la NASA : au-dessus du rayon équatorial, à 10 km près.
    expect(
      Math.abs(passes('galileo', 'earth')[1]!.closestKm - 6378.1 - 303)
    ).toBeLessThan(10);
    for (const [body, km] of [
      ['gaspra', 1601],
      ['ida', 2400],
    ] as const) {
      expectEverywhere(id, numberPattern(km, 0));
      expect(
        (
          passes('galileo', body)[0]! as unknown as {
            published: { km: number };
          }
        ).published.km
      ).toBe(km);
    }
  });

  it('Galileo : la capture par Jupiter, Europe, l’antenne et la fin', () => {
    const id = 'galileo-jupiter';
    const e = insertionOf('galileo', 'jupiter');
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 0));
    expectEverywhere(id, numberPattern(e.speedKmS, 1));
    expectEverywhere(
      id,
      numberPattern(place('europa', 'Conamara Chaos').diameterKm, 0)
    );
    expectEverywhere(
      id,
      numberPattern(dimension('galileo', 'highGainAntennaDiameter'), 1)
    );
    const end = contactOf('galileo') as ReturnType<typeof contactOf> & {
      relativeSpeedKmS: number;
    };
    expectEverywhere(id, clock(end.at));
    expectEverywhere(id, clock(end.sceneAt));
    expectEverywhere(id, numberPattern(end.relativeSpeedKmS, 0));
    // La NASA : 48,2 km/s, 18:57 UTC (11:57 heure du Pacifique).
    expect(Math.abs(end.relativeSpeedKmS - 48.2)).toBeLessThan(0.1);
    expect(end.at.slice(11, 16)).toBe('18:57');
  });

  it('MESSENGER : freiner, encore freiner, puis tomber', () => {
    const id = 'messenger-mercury';
    const nearest = ['2007-05-20T00:00:00Z', '2007-06-20T00:00:00Z'].map(
      (iso) => solarOrbit('messenger', iso).nearestAU
    );
    for (const au of nearest) expectEverywhere(id, numberPattern(au, 2));
    // Sous l'aphélie de Mercure : la route croise bien l'orbite de la planète.
    expect(nearest[0]).toBeGreaterThan(0.467);
    expect(nearest[1]).toBeLessThan(0.467);
    const venus = passes('messenger', 'venus')[1]!;
    expectEverywhere(id, numberPattern(338, 0));
    expect(Math.abs(venus.closestKm - radiusOf('venus') - 338)).toBeLessThan(1);
    const speeds = passes('messenger', 'mercury').map((e) => e.speedKmS);
    expect(speeds).toHaveLength(3);
    for (const v of speeds) expectEverywhere(id, numberPattern(v, 2));
    expect(speeds[1]).toBeLessThan(speeds[0]!);
    expect(speeds[2]).toBeLessThan(speeds[1]!);
    const e = insertionOf('messenger', 'mercury');
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 0));
    expectEverywhere(id, numberPattern(e.speedKmS, 2));
    expectEverywhere(
      id,
      numberPattern(place('mercury', 'Caloris Planitia').diameterKm, 0)
    );
    expectEverywhere(
      id,
      numberPattern(dimension('messenger', 'solarArraySpan'), 0)
    );
    expectEverywhere(
      id,
      numberPattern(dimension('messenger', 'sunshadeHeight'), 1)
    );
    const end = contactOf('messenger') as ReturnType<typeof contactOf> & {
      predictedOn: string;
      published: { at: string };
    };
    expectEverywhere(id, clock(end.at));
    expectEverywhere(id, clock(end.sceneAt));
    expectEverywhere(id, clock(end.published.at));
    expectEverywhere(id, numberPattern(end.speedKmS, 2));
    expect(end.predictedOn).toBe('2015-04-02');
  });

  it('NEAR : la Terre incline sa route comme celle d’Éros, puis une minute de freinage suffit', () => {
    const id = 'near-shoemaker-eros';
    for (const [name, iso] of [
      ['near-shoemaker', '1998-01-10T00:00:00Z'],
      ['near-shoemaker', '1998-02-05T00:00:00Z'],
      ['eros', '1998-02-05T00:00:00Z'],
    ] as const)
      expectEverywhere(
        id,
        new RegExp(
          `${numberPattern(solarOrbit(name, iso).inclinationDeg, 1).source}°`
        )
      );
    const e = insertionOf('near-shoemaker', 'eros');
    expectEverywhere(id, clock(e.at));
    expectEverywhere(id, numberPattern(e.distanceKm, 0));
    const metresPerSecond = (iso: string): number => {
      const at = (ms: number) =>
        service
          .getHeliocentricAU('near-shoemaker', new Date(ms))!
          .clone()
          .sub(service.getHeliocentricAU('eros', new Date(ms))!);
      const t = Date.parse(iso);
      return (
        at(t + 30_000).distanceTo(at(t - 30_000)) * KM_PER_AU * (1000 / 60)
      );
    };
    for (const iso of ['2000-02-14T15:20:00Z', '2000-02-14T15:50:00Z'])
      expectEverywhere(
        id,
        new RegExp(`${numberPattern(metresPerSecond(iso), 1).source}`)
      );
    expect(Date.parse(e.thrust!.to) - Date.parse(e.thrust!.from)).toBe(60_000);
    expectEverywhere(id, numberPattern(place('eros', 'Himeros').diameterKm, 0));
    expectEverywhere(
      id,
      numberPattern(dimension('near-shoemaker', 'highGainAntennaDiameter'), 1)
    );
    // « à environ 5 km du sol » le 26 octobre 2000 (NASA) : 19,2 km du centre d'un corps long de 34 km.
    const low = Math.min(
      ...Array.from({ length: 24 * 12 }, (_, i) => {
        const at = new Date(Date.parse('2000-10-26T00:00:00Z') + i * 300_000);
        return (
          service
            .getHeliocentricAU('near-shoemaker', at)!
            .distanceTo(service.getHeliocentricAU('eros', at)!) * KM_PER_AU
        );
      })
    );
    expect(low).toBeGreaterThan(19);
    expect(low).toBeLessThan(20);
  });

  it('NEAR posée : immobile sur Éros qui tourne, et à la surface du modèle à 100 m près', () => {
    const id = 'near-shoemaker-eros';
    const rest = contactOf('near-shoemaker');
    expect(rest.kind).toBe('rest');
    expectEverywhere(id, clock(rest.at));
    expectEverywhere(id, numberPattern(rest.distanceKm, 1));
    const ephemeris = new EphemerisService();
    const model = PUBLISHED_ROTATIONS.get('eros')!;
    /** La sonde dans le repère du modèle : X au méridien origine, Y au pôle nord, l'Est vers −Z. */
    const landed = (iso: string) => {
      const date = new Date(iso);
      const v = service
        .getHeliocentricAU('near-shoemaker', date)!
        .clone()
        .sub(service.getHeliocentricAU('eros', date)!)
        .multiplyScalar(KM_PER_AU);
      const north = ephemeris.getPublishedPole(model, date);
      const meridian = ephemeris.getPublishedMeridian(model, date);
      const east = north.clone().cross(meridian);
      return new Vector3(v.dot(meridian), v.dot(north), -v.dot(east));
    };
    const first = landed('2001-02-12T20:00:00Z');
    for (const iso of ['2001-02-13T06:00:00Z', '2001-02-14T12:00:00Z'])
      expect(landed(iso).distanceTo(first), iso).toBeLessThan(0.05);
    const shape = shapeMesh('public/assets/models/eros/eros_shape_4k.glb');
    const surfaceKm = (turnDeg: number): number => {
      const out = first
        .clone()
        .normalize()
        .applyAxisAngle(new Vector3(0, 1, 0), (turnDeg * Math.PI) / 180);
      const hit = new Raycaster(
        out.clone().multiplyScalar(100),
        out.clone().negate()
      ).intersectObject(shape);
      return hit[0]!.point.length();
    };
    // Mesuré le 2026-12-24 : 6,528 km contre 6,448. Une phase quelconque manque le sol de deux kilomètres.
    expect(Math.abs(surfaceKm(0) - rest.distanceKm)).toBeLessThan(0.1);
    for (const turn of [90, 180, 270])
      expect(Math.abs(surfaceKm(turn) - rest.distanceKm)).toBeGreaterThan(1.5);
  });

  it('Stardust : l’orbite étirée, la capsule quatre heures avant, et la seconde visite d’une comète', () => {
    const id = 'stardust-wild-2';
    for (const iso of ['2001-01-01T00:00:00Z', '2001-02-01T00:00:00Z'])
      expectEverywhere(
        id,
        numberPattern(solarOrbit('stardust', iso).farthestAU, 1)
      );
    const home = passes('stardust', 'earth')[1]!;
    // Largage à 05:57 UTC, atterrissage à 10:10 UTC (NASA).
    expect(
      (Date.parse(home.closestAt) - Date.parse('2006-01-15T05:57:00Z')) /
        3_600_000
    ).toBeCloseTo(4, 1);
    expectEverywhere(id, '10:10');
    expectEverywhere(id, numberPattern(181, 0));
    expectEverywhere(
      id,
      numberPattern(dimension('stardust', 'solarArraySpan'), 1)
    );
    expect(bodies.get('annefrank')!.model).toBeUndefined();
    expect(bodies.get('wild-2')!.model).toBeDefined();
    const { startJdTdb, stepDays, sampleCount } =
      EPHEMERIS_SEGMENTS['stardust']!;
    expect(startJdTdb + stepDays * (sampleCount - 1)).toBe(
      jdTdb(new Date('2011-03-12T00:00:00Z'), 0)
    );
  });
});

describe('Juno : le périjove 73 est le plus proche du centre de toute la liste', () => {
  const id = 'juno-jupiter';
  it('PJ73 est le minimum de la distance au centre, et la légende reprend ses valeurs', () => {
    const smallest = [...perijoveFile.perijoves].sort(
      (a, b) => a.distanceKm - b.distanceKm
    )[0]!;
    const step = missionSteps(id).find((s) => s.pj === 73)!;
    expect(smallest.pj).toBe(73);
    expect(step).toBeDefined();
    expect(missionEventOf(step).at).toBe(smallest.at);
    expectEverywhere(id, clock(smallest.at));
    expectEverywhere(id, numberPattern(smallest.distanceKm, 1));
    expectEverywhere(id, numberPattern(-smallest.altitudeKm, 1));
    expectEverywhere(id, numberPattern(smallest.speedKmS, 1));
    // Sous le rayon équatorial : la légende dit « à l'intérieur » et rappelle l'aplatissement.
    expect(smallest.altitudeKm).toBeLessThan(0);
    expect(radiusOf('jupiter')).toBe(perijoveFile.jupiterRadiusKm);
  });
});

/**
 * GAL-MISSION-COVERAGE-003 : enrichissement de quatre visites (dates remplacées par des événements) et
 * cinq visites neuves. Les mécanismes (sélecteur unique, pas de date doublée, caméra depuis la sonde,
 * légende d'approche) sont déjà qualifiés plus haut sur `MISSION_TOURS` : ici seulement ce qui est propre
 * à ces visites, confronté aux relevés.
 */
describe('GAL-MISSION-COVERAGE-003 : visites enrichies et neuves', () => {
  /** Le jour où les survols d'une sonde ont été lus : dans le relevé, jamais recopié (la constante a vieilli). */
  const readOn = (probe: string): string => {
    // Les passages près de la Lune ont été ajoutés au relevé plus tard (2026-12-30), sans que la trajectoire ait changé.
    const days = new Set(
      flybys(probe)
        .filter((e) => e.body !== 'moon')
        .map((e) => e.retrieved)
    );
    expect(days.size, `${probe} : une seule date de lecture`).toBe(1);
    return [...days][0]!;
  };
  const longDate = (iso: string, locale: Locale): string =>
    new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(iso));
  const expectReadDate = (id: string, day: string): void => {
    for (const locale of LOCALES)
      expect(allText(id, locale), `${id} ${locale}`).toContain(
        longDate(day, locale)
      );
  };
  const sorted = <T>(rows: T[], at: (r: T) => string) =>
    [...rows].sort((a, b) => at(a).localeCompare(at(b)));
  const flybys = (probe: string, body?: string) =>
    sorted(
      flybyFile.filter(
        (e) => e.probe === probe && (body === undefined || e.body === body)
      ),
      (e) => e.closestAt
    );
  const flybyOf = (id: string, craft: string, body: string, rank?: number) => {
    const found = eventOf(id, craft, 'flyby', {
      body,
      ...(rank ? { occurrence: rank } : {}),
    });
    return flybyAt(craft, body, found.at);
  };

  it('les visites sans modèle ne montrent aucun engin et le disent, dans les quatre langues', () => {
    const words: Record<Locale, RegExp> = {
      en: /has no 3D model of .+, so none is drawn/,
      fr: /n’a pas de modèle 3D de .+, aucun n’est donc dessiné/,
      es: /no tiene un modelo 3D de .+, así que no se dibuja ninguno/,
      'pt-BR': /não tem modelo 3D d[ea] .+, então nenhum é desenhado/,
    };
    for (const id of MODELLESS_TOURS) {
      for (const step of script(id).steps)
        expect(['approachCraft', 'inspectCraft'], id).not.toContain(step.kind);
      for (const locale of LOCALES)
        expect(allText(id, locale), `${id} ${locale}`).toMatch(words[locale]);
      for (const step of missionSteps(id))
        expect(craftModelFor(step.craft), step.craft).toBeNull();
    }
  });

  it('les visites enrichies gardent leurs dates racontées et ne perdent aucune légende', () => {
    // Les sauts à une date qui n'est pas un événement des relevés restent des dates (Huygens, la Terre vue en 2023 ...).
    const kept: Record<string, string[]> = {
      'cassini-saturn-titan': ['2005-01-14T12:00:00.000Z'],
      'new-horizons-pluto': [
        '2015-07-14T10:48:29.000Z',
        '2015-07-14T12:08:29.000Z',
      ],
    };
    for (const [id, dates] of Object.entries(kept))
      expect(
        script(id)
          .steps.filter((s) => s.kind === 'jumpToDate')
          .map((s) => (s.kind === 'jumpToDate' ? s.date.toISOString() : '')),
        id
      ).toEqual(dates);
  });

  it('les événements nommés par les visites enrichies sont ceux dont les légendes citent l’instant', () => {
    const cassini = eventOf(
      'cassini-saturn-titan',
      'cassini',
      'orbit-insertion'
    );
    expectEverywhere('cassini-saturn-titan', clock(cassini.at));
    const entry = eventOf('cassini-saturn-titan', 'cassini', 'surface-contact');
    expectEverywhere(
      'cassini-saturn-titan',
      clock(entry.at.replace(/:\d\d:\d\dZ$/, ':45:33Z'))
    );
    const bennuIn = eventOf(
      'osiris-rex-bennu',
      'osiris-rex',
      'orbit-insertion'
    );
    expectEverywhere('osiris-rex-bennu', clock(bennuIn.at));
    const touch = eventOf('osiris-rex-bennu', 'osiris-rex', 'surface-contact');
    expectEverywhere('osiris-rex-bennu', clock(touch.at));
    const earth = eventOf('osiris-rex-bennu', 'osiris-rex', 'flyby', {
      body: 'earth',
      occurrence: 2,
    });
    expectEverywhere('osiris-rex-bennu', clock(earth.at));
    expect(earth.at.slice(0, 10)).toBe('2023-09-24');
    const pluto = eventOf('new-horizons-pluto', 'new-horizons', 'flyby');
    // La visite écrit l'heure à la française ou à l'anglaise : la distance du relevé est le témoin commun.
    const plutoFlyby = flybyAt('new-horizons', 'pluto', pluto.at);
    expectEverywhere(
      'new-horizons-pluto',
      numberPattern(plutoFlyby.closestKm, 0)
    );
    for (const [body, probe] of [
      ['jupiter', 'voyager2'],
      ['saturn', 'voyager2'],
      ['uranus', 'voyager2'],
      ['neptune', 'voyager2'],
    ] as const) {
      const e = flybyOf('voyager2-giants', probe, body);
      expectEverywhere('voyager2-giants', clock(e.closestAt));
      expectEverywhere('voyager2-giants', numberPattern(e.closestKm, 0));
    }
  });

  it('Voyager 1 : deux survols, nombres et comparaison avec Voyager 2 lus des relevés', () => {
    const id = 'voyager1-jupiter-saturn';
    const j = flybyOf(id, 'voyager1', 'jupiter');
    const s = flybyOf(id, 'voyager1', 'saturn');
    const j2 = flybyAt(
      'voyager2',
      'jupiter',
      flybys('voyager2', 'jupiter')[0]!.closestAt
    );
    const s2 = flybys('voyager2', 'saturn')[0]!;
    for (const e of [j, s]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
    }
    expectEverywhere(id, numberPattern(j2.closestKm, 0));
    expectEverywhere(id, numberPattern(j.speedKmS - j2.speedKmS, 1));
    expectEverywhere(id, numberPattern(s.closestKm - s2.closestKm, 0));
    // « environ la moitié » et « environ quatre mois » : vrais sur les relevés
    expect(j2.closestKm / j.closestKm).toBeGreaterThan(1.9);
    expect(j2.closestKm / j.closestKm).toBeLessThan(2.2);
    const months =
      (new Date(j2.closestAt).getTime() - new Date(j.closestAt).getTime()) /
      (30.44 * day);
    expect(months).toBeGreaterThan(3.8);
    expect(months).toBeLessThan(4.3);
    // seize jours entre les deux lancements (5 septembre et 20 août 1977)
    expect(Date.UTC(1977, 8, 5) - Date.UTC(1977, 7, 20)).toBe(16 * day);
    expect(script(id).steps.map((x) => x.kind)).toContain('approachCraft');
  });

  it('Solar Orbiter : comptes, périhélie, diamètre apparent du Soleil, survol prédit déclaré', () => {
    const id = 'solar-orbiter-venus-sun';
    const venus = flybys('solar-orbiter', 'venus');
    const read = readOn('solar-orbiter');
    expectReadDate(id, read);
    const after = venus.filter((e) => e.closestAt.slice(0, 10) > read).length;
    expectEverywhere(id, new RegExp(`(?<!\\d)${venus.length}(?!\\d)`));
    expectEverywhere(id, new RegExp(`(?<!\\d)${after}(?!\\d)`));
    const first = flybyOf(id, 'solar-orbiter', 'venus', 1);
    const fourth = flybyOf(id, 'solar-orbiter', 'venus', 4);
    const fifth = flybyOf(id, 'solar-orbiter', 'venus', 5);
    for (const e of [first, fourth, fifth]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
    }
    expect(fourth.closestKm).toBeLessThan(first.closestKm / 2);
    // le cinquième survol est après la lecture du relevé : la légende dit « prédit », pas « observé »
    expect(fifth.closestAt.slice(0, 10) > read).toBe(true);
    // L'ESA annonce l'inclinaison (équateur du Soleil) : « around 17 degrees », puis « 24 degrees » après ce survol.
    // La trajectoire servie, relue un mois avant et un mois après, doit dire la même chose.
    const month = 30 * day;
    const at = new Date(fifth.closestAt).getTime();
    const tilt = (t: number) =>
      Math.round(solarInclinationDeg('solar-orbiter', new Date(t)));
    expect([tilt(at - month), tilt(at + month)]).toEqual([17, 24]);
    expectEverywhere(
      id,
      /(?<!\d)17 (?:to|à|a|para) 24 (?:degrees|degrés|grados|graus)/
    );
    const predicted: Record<Locale, RegExp> = {
      en: /Predicted, not observed/,
      fr: /Prédit, pas observé/,
      es: /Previsto, no observado/,
      'pt-BR': /Previsto, não observado/,
    };
    for (const locale of LOCALES)
      expect(allText(id, locale), locale).toMatch(predicted[locale]);
    const peri = sorted(
      perihelionFile.perihelia.filter((e) => e.probe === 'solar-orbiter'),
      (e) => e.at
    )[3]!;
    expect(
      eventOf(id, 'solar-orbiter', 'perihelion', { occurrence: 4 }).at
    ).toBe(peri.at);
    expectEverywhere(id, clock(peri.at));
    expectEverywhere(id, numberPattern(peri.distanceKm, 0));
    expectEverywhere(id, numberPattern(peri.speedKmS, 2));
    const degrees =
      (2 * Math.asin(perihelionFile.sunRadiusKm / peri.distanceKm) * 180) /
      Math.PI;
    expectEverywhere(id, numberPattern(degrees, 2));
  });

  it('BepiColombo : neuf survols, six de Mercure, aucune mise en orbite, trajectoire de l’orbiteur', () => {
    const id = 'bepicolombo-mercury';
    const all = flybys('bepicolombo');
    const mercury = flybys('bepicolombo', 'mercury');
    expect(all.length).toBe(9);
    expect(mercury.length).toBe(6);
    expect(all.filter((e) => e.body === 'venus').length).toBe(2);
    expect(all.filter((e) => e.body === 'earth').length).toBe(1);
    expect(
      insertionFile.some((e) => e.probe === 'bepicolombo'),
      'la liste ne porte aucune mise en orbite de BepiColombo'
    ).toBe(false);
    expectEverywhere(id, new RegExp(`(?<!\\d)${all.length}(?!\\d)`));
    for (const e of [
      flybyOf(id, 'bepicolombo', 'earth'),
      flybyOf(id, 'bepicolombo', 'venus', 2),
      flybyOf(id, 'bepicolombo', 'mercury', 1),
      flybyOf(id, 'bepicolombo', 'mercury', 6),
    ]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
    }
    expectEverywhere(id, numberPattern(mercury[4]!.closestKm, 0));
    expectEverywhere(id, 'MPO-BepiColombo');
    expect(mercury[0]!.closestKm - radiusOf('mercury')).toBeGreaterThan(190);
    expect(mercury[0]!.closestKm - radiusOf('mercury')).toBeLessThan(210);
    expectEverywhere(id, numberPattern(radiusOf('mercury'), 1));
  });

  it('BepiColombo à Mercure : chaque nombre de l’arrivée est relu dans la trajectoire servie', () => {
    const id = 'bepicolombo-mercury';
    const steps = script(id).steps;
    const radius = radiusOf('mercury');
    const massKg = bodies.get('mercury')!.realData!.massKg!;
    const TT_MINUS_UTC_2026 = 32.184 + 37;
    const orbit = (iso: string) => {
      const o = segmentOrbitAt(
        'bepicolombo-mercury',
        new Date(iso),
        TT_MINUS_UTC_2026,
        massKg
      );
      return {
        low: o.periapsisKm - radius,
        high: o.apoapsisKm - radius,
        hours: o.periodHours,
        distanceKm: o.distanceKm,
      };
    };
    const jumps = steps.flatMap((s, index) =>
      s.kind === 'jumpToDate' ? [{ index, iso: s.date.toISOString() }] : []
    );
    expect(jumps.map((j) => j.iso)).toEqual([
      '2026-11-21T18:24:00.000Z',
      '2026-12-09T20:15:00.000Z',
    ]);
    const [arrival, separation] = jumps as [
      (typeof jumps)[number],
      (typeof jumps)[number],
    ];

    // À la séparation la caméra est à la distance RÉELLE de la sonde ; à l'arrivée elle est plus loin, et la
    // légende le dit (de si près, au-dessus de la face nuit, l'écran d'un téléphone était entièrement noir).
    const cameraKm = (index: number) => {
      const fly = steps[index + 1]!;
      if (fly.kind !== 'flyTo') throw new Error(`étape ${index + 1}`);
      expect(fly.from).toBe('bepicolombo');
      return fly.distanceRadii! * radius;
    };
    expect(cameraKm(separation.index)).toBeCloseTo(
      orbit(separation.iso).distanceKm,
      -2
    );
    expect(cameraKm(arrival.index)).toBeGreaterThan(
      orbit(arrival.iso).distanceKm
    );
    const rounded = (value: number, step: number) =>
      numberPattern(Math.round(value / step) * step, 0);
    const before = orbit(arrival.iso);
    const after = orbit('2026-11-22T06:00:00Z');
    expectEverywhere(id, rounded(before.distanceKm - radius, 100));
    expectEverywhere(id, rounded(before.high, 1000));
    expectEverywhere(id, rounded(after.high, 1000));
    expectEverywhere(id, new RegExp(`(?<!\\d)${Math.round(after.hours)} h`));

    const mio = orbit(separation.iso);
    expect(mio.distanceKm - radius).toBeCloseTo(mio.high, -1); // au point le plus haut
    expectEverywhere(id, numberPattern(mio.low, 0));
    expectEverywhere(id, numberPattern(mio.high, 0));
    expectEverywhere(id, numberPattern(mio.hours, 1));
    // « Quatre manœuvres plus tard » : celles que le manifeste a détectées entre les deux dates.
    const jd = (iso: string) => jdTdb(new Date(iso), TT_MINUS_UTC_2026);
    const burns = EPHEMERIS_SEGMENTS['bepicolombo-mercury']!.impulses!.filter(
      (t) => t > jd('2026-11-22T06:00:00Z') && t < jd(separation.iso)
    );
    expect(burns).toHaveLength(4);

    // Le futur est dit prédit, et ses nombres sont ceux de la même trajectoire.
    const future = orbit('2027-03-20T12:00:00Z');
    expectEverywhere(id, rounded(future.low, 10));
    expectEverywhere(id, rounded(future.high, 10));
    expectEverywhere(id, numberPattern(future.hours, 1));
    const words: Record<Locale, RegExp> = {
      en: /Predicted, not observed/,
      fr: /Prédit, pas observé/,
      es: /Previsto, no observado/,
      'pt-BR': /Previsto, não observado/,
    };
    for (const locale of LOCALES)
      expect(allText(id, locale), locale).toMatch(words[locale]);
  });

  it('Hayabusa2 : le survol de Torifune cite la JAXA, et la visite dit ce que Galaxy ne montre pas', () => {
    const id = 'hayabusa2-ryugu-return';
    const steps = script(id).steps;
    const pass = steps.findIndex(
      (s) => s.kind === 'flyTo' && s.body === 'torifune'
    );
    const before = steps[pass - 1];
    if (before?.kind !== 'jumpToDate')
      throw new Error('date du survol absente');

    // Les nombres de la JAXA sont ceux du communiqué que le relevé de faits a retrouvé mot pour mot.
    const quotes = readJson<{
      articles: Record<string, { verifiedQuotes: string[] }>;
    }>('src/config/factSources.snapshot.json').articles['jaxa-2026-torifune']!
      .verifiedQuotes;
    for (const meters of [744, 400, 840, 540]) {
      expect(quotes.join(' ')).toMatch(
        new RegExp(`(?<!\\d)${meters} m(?!\\w)`)
      );
      expectEverywhere(id, new RegExp(`(?<!\\d)${meters} m(?!\\w)`));
    }
    expect(radiusOf('torifune')).toBe(540 / 2 / 1000);
    expectEverywhere(id, /JAXA/);
    expectEverywhere(id, clock(before.date.toISOString()));

    // « Environ 30 km » est ce que la scène place vraiment, et l'instant est bien celui du passage au plus près.
    const service = horizonsServiceFromDisk();
    const distanceKm = (minutes: number) => {
      const at = new Date(before.date.getTime() + minutes * 60_000);
      const probe = service.getHeliocentricAU('hayabusa2', at);
      const asteroid = service.getHeliocentricAU('torifune', at);
      if (!probe || !asteroid) throw new Error('position absente');
      return probe.distanceTo(asteroid) * KM_PER_AU;
    };
    const served = distanceKm(0);
    expect(Math.round(served / 10) * 10).toBe(30);
    expectEverywhere(id, /(?<!\d)30 km(?!\w)/);
    for (const minutes of [-60, -1, 1, 60])
      expect(distanceKm(minutes)).toBeGreaterThan(served);
    // Le jour où un modèle de forme est livré, « aucun modèle de forme n'est encore publié » devient faux.
    expect(bodies.get('torifune')?.model).toBeUndefined();
  });

  it('Hera : impact, survol de Mars, arrivée et limite de la trajectoire sont relus dans ce qui est livré', () => {
    const id = 'hera-didymos';
    const steps = script(id).steps;
    const TT_MINUS_UTC = 32.184 + 37;
    const segment = 'hera--didymos-2026-12-07';
    // L'impact est un événement des relevés, que la visite NOMME ; les deux autres instants sont écrits.
    const strike = eventOf(id, 'dart', 'surface-contact', {
      body: 'dimorphos',
    });
    const jumps = [
      new Date(strike.at).toISOString(),
      ...steps.flatMap((s) =>
        s.kind === 'jumpToDate' ? [s.date.toISOString()] : []
      ),
    ];
    expect(jumps).toEqual([
      '2022-09-26T23:13:24.000Z',
      '2026-11-04T00:00:00.000Z',
      '2026-12-07T04:22:00.000Z',
    ]);

    // DART : une minute avant l'impulsion du fichier de Dimorphos ; les deux périodes sont celles de Richardson et al. 2024.
    const impact = EPHEMERIS_SEGMENTS['dimorphos']!.impulses![0]!;
    expect(
      Math.abs(jdTdb(new Date(jumps[0]!), TT_MINUS_UTC) - impact) * 86_400
    ).toBeCloseTo(60, 0);
    // La sonde dessinée arrive bien sur la lune dessinée : Horizons donne 62,656 km à 23:14:14 UTC (lu le 2026-12-24),
    // et la trajectoire s'arrête dans la dernière seconde, à moins de 5 km.
    const service = horizonsServiceFromDisk();
    const toDimorphosKm = (iso: string) => {
      const at = new Date(iso);
      const dart = service.getHeliocentricAU('dart', at);
      return dart
        ? dart
            .sub(service.getHeliocentricAU('didymos', at)!)
            .sub(service.getHeliocentricAU('dimorphos', at)!)
            .length() * KM_PER_AU
        : null;
    };
    expect(toDimorphosKm('2022-09-26T23:14:14Z')).toBeCloseTo(62.656, 0);
    expect(toDimorphosKm('2022-09-26T23:14:23.700Z')).toBeLessThan(5);
    expect(toDimorphosKm('2022-09-26T23:14:25Z')).toBeNull();
    const oneMinute = toDimorphosKm(jumps[0]!)!;
    expect(Math.round(oneMinute / 10) * 10).toBe(370);
    expectEverywhere(id, /(?<!\d)370 km/);
    expectEverywhere(id, '23:14:24');
    expectEverywhere(id, numberPattern(oneMinute / 60.2, 1));
    const snapshot = readJson<{
      articles: Record<string, { verifiedQuotes: string[] }>;
      horizonsObjectData: Record<string, { text: string }>;
    }>('src/config/factSources.snapshot.json');
    const periods = snapshot.articles[
      'richardson-2024-didymos'
    ]!.verifiedQuotes.find((q) => q.startsWith('Mutual Orbital Period'))!
      .match(/\d+\.\d+(?= ±)/g)!
      .map(Number);
    const hm = (hours: number) =>
      `${Math.floor(hours)} h ${Math.round((hours % 1) * 60)} min`;
    expectEverywhere(id, hm(periods.at(-2)!));
    expectEverywhere(id, hm(periods.at(-1)!));
    expect(Math.round((periods.at(-2)! - periods.at(-1)!) * 60)).toBe(33);
    for (const locale of LOCALES)
      expect(
        bodies.get('dimorphos')!.realData!.description![locale],
        locale
      ).toMatch(/(?<!\d)33 min/);

    const mars = flybyOf(id, 'hera', 'mars');
    expectEverywhere(id, clock(mars.closestAt));
    expectEverywhere(id, numberPattern(mars.closestKm, 0));
    expectEverywhere(id, numberPattern(mars.speedKmS, 2));

    // Arrivée : le jour est celui de la page d'Horizons, la distance et la vitesse celles du fichier servi.
    const page = snapshot.horizonsObjectData['hera']!.text;
    expect(page).toContain('2026-Nov-04 : Didymos/Dimorphos system arrival');
    const km = (iso: string) =>
      segmentDistanceKm(segment, new Date(iso), TT_MINUS_UTC);
    expect(Math.round(km(jumps[1]!))).toBe(32);
    expectEverywhere(id, /(?<!\d)32 km/);
    expectEverywhere(id, /(?<!\d)14 cm\/s/);
    // « Tous les trois, puis quatre jours » (ESA) : c'est aussi le rythme des manœuvres du fichier.
    const burns = EPHEMERIS_SEGMENTS[segment]!.impulses!.slice(3);
    const gaps = burns.slice(1).map((t, i) => Math.round(t - burns[i]!));
    expect(gaps.length).toBeGreaterThan(15);
    for (const [i, gap] of gaps.entries())
      expect(gap + (gaps[i + 1] ?? 7 - gap), `écart ${i}`).toBe(7);

    // La limite : le jour où Horizons sert une solution postérieure au 1er novembre, ou la vraie distance du
    // 13 décembre (environ 17 km pour l'ESA), cette légende et la fiche de Hera sont à réécrire.
    expect(page).toContain('trajectory through 2026-Nov-01. Prediction');
    expect(Math.round(km(jumps[2]!))).toBe(26);
    expectEverywhere(id, /(?<!\d)26 km/);
    for (const iso of ['2026-12-13T12:00:00Z', '2026-12-14T00:25:00Z'])
      expect(Math.abs(km(iso) - 28), iso).toBeLessThan(1.5);
    expectEverywhere(id, /(?<!\d)28 km/);
    expectEverywhere(id, /(?<!\d)17 km/);
    expectEverywhere(id, numberPattern(13.8, 1));
    // Le modèle de Dimorphos est celui de DART, donc d'avant l'impact : sans cela, le cratère serait à montrer.
    expect(bodies.get('dimorphos')!.model!.credit!.en).toContain('DART DRACO');
  });

  it('Lucy : chaque passage du relevé dans l’ordre, le futur dit prédit, et les deux dates de Patrocle', () => {
    const id = 'lucy-trojans';
    const steps = script(id).steps;
    // Lucy frôle aussi la sphère de la Lune, à 56 000 km : un passage du relevé, pas une étape de la visite.
    const all = flybys('lucy').filter((e) => e.body !== 'moon');
    // Le deuxième passage à la Terre est le seul que la visite ne joue pas.
    const played = missionSteps(id).map((s) => missionEventOf(s).at);
    expect(played).toEqual(
      all.map((e) => e.closestAt).filter((at) => !at.startsWith('2024-12-13'))
    );
    const launch = readJson<{ launchDate: string }>(
      'src/registry/spacecraft/lucy.json'
    ).launchDate;
    expect(launch).toBe('2021-10-16');
    expect(all[0]!.closestAt.slice(0, 10)).toBe('2022-10-16');
    const read = readOn('lucy');
    expectReadDate(id, read);
    const words: Record<Locale, RegExp> = {
      en: /^Predicted/,
      fr: /^Prédit/,
      es: /^Previsto/,
      'pt-BR': /^Previsto/,
    };
    steps.forEach((step, index) => {
      if (step.kind !== 'jumpToMissionEvent') return;
      const e = flybyAt('lucy', step.body!, missionEventOf(step).at);
      const predicted = e.closestAt.slice(0, 10) > read;
      for (const locale of LOCALES) {
        const text = captionAfter(steps, index, locale);
        const label = `${e.body} ${locale}`;
        expect(words[locale].test(text), label).toBe(predicted);
        // À la seconde pour ce qui a eu lieu, à la minute pour ce qui est prédit.
        expect(text, label).toContain(
          e.closestAt.slice(11, predicted ? 16 : 19)
        );
        if (!predicted)
          expect(text, label).toMatch(numberPattern(e.speedKmS, 2));
        if (e.body !== 'patroclus')
          expect(text, label).toMatch(numberPattern(e.closestKm, 0));
        const radius = bodies.get(e.body)!.realData!.radiusKm!;
        // Polymele est un disque épais : la légende dit sa largeur et son épaisseur, pas un diamètre moyen.
        const [wide, , thick] = figureRadiiKm(e.body) ?? [];
        const sizes = e.body === 'polymele' ? [wide!, thick!] : [radius];
        if (predicted && !['earth', 'patroclus'].includes(e.body))
          for (const size of sizes)
            expect(text, label).toMatch(numberPattern(size * 2, 0));
      }
    });
    // La NASA annonce le 3 mars 2033, la trajectoire servie passe quatre jours plus tôt.
    const last = all.at(-1)!;
    expect(last.body).toBe('patroclus');
    expect(
      Math.floor(
        (Date.parse('2033-03-03T23:59:59Z') - Date.parse(last.closestAt)) / day
      )
    ).toBe(4);
    for (const locale of LOCALES)
      for (const name of ['patroclus', 'polymele'])
        expect(
          bodies.get(name)!.realData!.description![locale],
          `${name} ${locale}`
        ).toMatch(name === 'patroclus' ? /(?<!\d)27\D/ : /(?<!\d)15\D/);
  });

  it('un monde allongé tient dans l’écran d’un téléphone', () => {
    // Mesuré à 390 px de large le 2026-12-29 : à 0,234 fois la distance Orus occupe 357 px, à 0,266 Polymele sortait des deux côtés.
    const { steps } = script('lucy-trojans');
    for (const body of ['eurybates', 'polymele', 'leucus', 'orus']) {
      const fly = steps.find((x) => x.kind === 'flyTo' && x.body === body);
      const distanceKm =
        (fly as { distanceRadii: number }).distanceRadii *
        bodies.get(body)!.realData!.radiusKm!;
      const longest = Math.max(...figureRadiiKm(body)!);
      expect(longest / distanceKm, body).toBeLessThan(0.24);
    }
  });

  it('JUICE : la Lune, trois survols de la Terre et un de Vénus, le futur est dit prédit, aucune insertion à Jupiter', () => {
    const id = 'juice-jupiter-assists';
    const all = flybys('juice');
    expectEverywhere(id, new RegExp(`(?<!\\d)${all.length}(?!\\d)`));
    expect(
      insertionFile.some((e) => e.probe === 'juice'),
      'aucune insertion de JUICE à Jupiter dans le relevé'
    ).toBe(false);
    const third = flybyOf(id, 'juice', 'earth', 3);
    const read = readOn('juice');
    expectReadDate(id, read);
    expect(third.closestAt.slice(0, 10) > read).toBe(true);
    for (const e of [
      flybyOf(id, 'juice', 'moon', 1),
      flybyOf(id, 'juice', 'earth', 1),
      flybyOf(id, 'juice', 'venus'),
      flybyOf(id, 'juice', 'earth', 2),
      third,
    ]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
    }
    const words: Record<Locale, RegExp> = {
      en: /Predicted, not observed/,
      fr: /Prédit, pas observé/,
      es: /Previsto, no observado/,
      'pt-BR': /Previsto, não observado/,
    };
    for (const locale of LOCALES)
      expect(allText(id, locale), locale).toMatch(words[locale]);
    // Le deuxième survol est confirmé par l'ESA (compte rendu du 28 septembre 2026 : « 8640 km above the Indian Ocean »,
    // au plus près à 11:45 UTC) : la trajectoire servie donne la même minute, et la même altitude à 10 km près.
    const second = flybyOf(id, 'juice', 'earth', 2);
    expect(second.closestAt.slice(0, 16)).toBe('2026-09-28T11:45');
    expect(Math.abs(second.closestKm - radiusOf('earth') - 8640)).toBeLessThan(
      10
    );
    expectEverywhere(id, numberPattern(8640, 0));
  });

  it('Hayabusa2 : deux passages à la Terre, un an jour pour jour après le lancement ; la rencontre de Ryugu est dite absente', () => {
    const id = 'hayabusa2-ryugu-return';
    const first = flybyOf(id, 'hayabusa2', 'earth', 1);
    const second = flybyOf(id, 'hayabusa2', 'earth', 2);
    const launch = readJson<{ launchDate: string }>(
      'src/registry/spacecraft/hayabusa2.json'
    ).launchDate;
    expect(launch).toBe('2014-12-03');
    expect(first.closestAt.slice(0, 10)).toBe('2015-12-03');
    for (const e of [first, second]) {
      expectEverywhere(id, clock(e.closestAt));
      expectEverywhere(id, numberPattern(e.closestKm, 0));
      expectEverywhere(id, numberPattern(e.speedKmS, 2));
    }
    // Aucune rencontre de Ryugu n'existe dans les relevés : la visite ne date ni l'arrivée ni le prélèvement.
    expect(
      flybyFile.some((e) => e.probe === 'hayabusa2' && e.body === 'ryugu')
    ).toBe(false);
    expect(contactFile.some((e) => e.probe === 'hayabusa2')).toBe(false);
    const words: Record<Locale, RegExp> = {
      en: /no encounter of Hayabusa2 with Ryugu/,
      fr: /aucune rencontre de Hayabusa2 avec Ryugu/,
      es: /ningún encuentro de la Hayabusa2 con Ryugu/,
      'pt-BR': /nenhum encontro da Hayabusa2 com Ryugu/,
    };
    for (const locale of LOCALES)
      expect(allText(id, locale), locale).toMatch(words[locale]);
  });

  it('les dates de lancement citées sont celles des fiches de sondes', () => {
    const launch = (name: string) =>
      readJson<{ launchDate: string }>(`src/registry/spacecraft/${name}.json`)
        .launchDate;
    expect(launch('voyager1')).toBe('1977-09-05');
    expect(launch('solar-orbiter')).toBe('2020-02-10');
    expect(launch('bepicolombo')).toBe('2018-10-20');
    expect(launch('juice')).toBe('2023-04-14');
    expect(launch('hera')).toBe('2024-10-07');
    expect(launch('lucy')).toBe('2021-10-16');
  });
});

describe('ce qu’une visite dit des modèles 3D', () => {
  /** Les engins que les étapes nomment : suivis, approchés, ou d'où l'on regarde. */
  const craftOf = (steps: readonly TourStep[]): string[] =>
    steps.flatMap((s) =>
      [
        'craft' in s ? s.craft : undefined,
        'from' in s ? s.from : undefined,
        'body' in s ? s.body : undefined,
      ].filter((n): n is string => typeof n === 'string')
    );
  /** « Galaxy n'en a pas de modèle », hors des phrases qui ne parlent que des AUTRES engins de la visite. */
  const NONE = {
    en: /Galaxy has no (?:reliable )?3D model of (?!the other)/,
    fr: /Galaxy n’(?:en )?a pas de modèle 3D(?: fiable)?(?! (?:fiable )?des (?:cinq )?autres)/,
  };

  it('aucune ne dit « pas de modèle » d’un engin qui en a un', () => {
    let said = 0;
    for (const tour of TOUR_SCRIPTS) {
      const modelled = craftOf(tour.steps).filter((n) => craftModelFor(n));
      for (const step of tour.steps) {
        if (step.kind !== 'caption') continue;
        for (const lang of ['en', 'fr'] as const) {
          if (!NONE[lang].test(step.text[lang])) continue;
          said += 1;
          expect(modelled, `${tour.id} (${lang})`).toEqual([]);
        }
      }
    }
    // Le témoin : des visites le disent encore, donc les deux motifs reconnaissent bien leur phrase.
    expect(said).toBeGreaterThan(10);
  });

  it('chaque engin approché a un modèle', () => {
    for (const tour of TOUR_SCRIPTS)
      for (const step of tour.steps)
        if (step.kind === 'approachCraft' || step.kind === 'inspectCraft')
          expect(
            craftModelFor(step.craft),
            `${tour.id} ${step.craft}`
          ).not.toBe(null);
  });
});
