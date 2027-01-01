import realTrips from './realTrips.json';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from './bodies';
import {
  catalogueEditionReader,
  catalogueFactProvenance,
  catalogueFactReader,
} from './activityFacts';
import { catalogueEventReader } from '@/seo/activityEvents';
import { catalogueFireballReader } from '@/seo/activityFireballs';
import { METEORITE_FILE } from '@/seo/activityMeteorites';
import { catalogueRouteReader } from '@/seo/activityRoutes';
import { catalogueSpotReader } from '@/seo/activitySpots';
import { TOUR_ORDER } from '@/registry/tours';
import { TOUR_SCRIPTS } from './tourScripts';
import tourOrder from '@/registry/tours/order.json';
import {
  ACTIVITY_ORDER,
  ACTIVITY_RECORDS,
  loadActivities,
} from '@/registry/activities';
import {
  evaluateActivityValues,
  fillSlots,
  type FactReader,
} from '@/core/activityValues';
import { Body } from 'astronomy-engine';
import { planetSeasons } from '@/core/activitySky';
import { LOCALES } from '@/i18n/locales';
import {
  catalogueCometReader,
  catalogueRingEdgeReader,
} from '@/seo/activitySky';
import type { ActivityRecord } from '@/registry/schema/activity';
import { AXIAL_TILT_DISPLAY_DECIMALS } from '@/core/bodyFacts';

/**
 * UN CORRIGÉ EST CONFRONTÉ AU CODE ET AUX FAITS (lot 58).
 *
 * Chaque valeur d'une fiche d'activité est calculée par le chemin même de la scène
 * (`core/activityMeasures.ts`) ou lue dans le fait sourcé du catalogue, sur TOUT le domaine
 * d'années que la fiche annonce ; chaque mesure qui illustre un fait doit s'accorder avec lui ;
 * chaque emplacement de chaque langue doit se remplir. Les falsifications sont gardées ici comme
 * des tests : elles prouvent que les refus mordent.
 */
const activities = loadActivities(ACTIVITY_RECORDS, ACTIVITY_ORDER, TOUR_ORDER);
const readFact = catalogueFactReader(CELESTIAL_CONFIG);

describe.each(activities.map((a) => [a.id, a] as const))(
  'activité %s',
  (_id, activity) => {
    const values = evaluateActivityValues(
      activity,
      readFact,
      catalogueEditionReader,
      catalogueEventReader,
      catalogueSpotReader,
      catalogueCometReader,
      catalogueRingEdgeReader,
      catalogueFireballReader,
      catalogueRouteReader,
      METEORITE_FILE
    );

    it('chaque fait cité est sourcé dans le catalogue', () => {
      for (const value of Object.values(activity.values)) {
        if (value.kind === 'fact')
          expect(
            catalogueFactProvenance(CELESTIAL_CONFIG, value.body, value.fact)
              ?.source
          ).toBeTruthy();
        const read =
          value.kind === 'factRatio'
            ? [value.outer, value.inner].map(
                (body) => [body, value.fact] as const
              )
            : value.kind === 'angularSize'
              ? ([
                  [value.body, 'radiusKm'],
                  [value.distanceOf, 'distanceAU'],
                ] as const)
              : [];
        for (const [body, fact] of read)
          expect(
            catalogueFactProvenance(CELESTIAL_CONFIG, body, fact)?.source,
            `${body}.${fact}`
          ).toBeTruthy();
      }
    });

    it.each(LOCALES)(
      'chaque texte se remplit en %s, sans accolade restante',
      (locale) => {
        for (const part of activity.parts) {
          // Le guide de l'enseignant ne porte pas de valeur : la page ne l'y remplirait pas.
          expect(part.teacher[locale]).not.toMatch(/[{}]/);
          for (const text of [
            ...part.steps.map((step) => step[locale]),
            ...part.questions.flatMap((q) => [
              q.prompt[locale],
              q.answer[locale],
            ]),
          ]) {
            const filled = fillSlots(text, values, locale);
            expect(filled).not.toMatch(/[{}]/);
            expect(filled).not.toContain('—');
          }
        }
      }
    );
  }
);

describe('saisons : ce que le corrigé affirme', () => {
  const seasons = activities.find((a) => a.id === 'seasons')!;
  const values = evaluateActivityValues(
    seasons,
    readFact,
    catalogueEditionReader
  );
  const fr = (name: string): string => fillSlots(`{${name}}`, values, 'fr');

  it('lit les valeurs mesurées le 2026-10-18 (une régression les ferait bouger)', () => {
    expect(fr('tilt')).toBe('23,44');
    expect(fr('polarCircle')).toBe('66,56');
    expect(fr('sunJune')).toBe('23,4');
    expect(fr('sunMarch')).toBe('0,0');
    expect(fr('apsisGap')).toBe('3');
    expect(fr('fluxGain')).toBe('7');
    expect(fr('periEarliest')).toMatch(/^[2-5] janvier$/);
    expect(fr('aphLatest')).toMatch(/^[3-7] juillet$/);
    expect(fr('parisJune')).toMatch(/^16 h 1\d min$/);
    expect(fr('parisDecember')).toMatch(/^8 h 1\d min$/);
  });

  it('arrondit `tiltCard` comme la fiche de la Terre que l’élève lit', () => {
    // La réponse dit « la fiche l’affiche arrondie au dixième » : la précision de cette valeur
    // est celle de la fiche, et pas une copie.
    const card = seasons.values['tiltCard'];
    expect(card?.kind === 'fact' && card.decimals).toBe(
      AXIAL_TILT_DISPLAY_DECIMALS
    );
    expect(fr('tiltCard')).toBe('23,4');
  });

  it('refuse l’inclinaison arrondie de la fiche PR45 de l’ESA (23,5°) : la scène la dément', () => {
    const rounded: FactReader = () => 23.5;
    expect(() =>
      evaluateActivityValues(seasons, rounded, catalogueEditionReader)
    ).toThrow(/s'écarte de « (tilt|polarCircle) »/);
  });

  it('refuse un fait que le catalogue ne publie pas', () => {
    expect(() =>
      evaluateActivityValues(seasons, () => undefined, catalogueEditionReader)
    ).toThrow(/n'est pas publié/);
  });

  it('refuse une précision que le domaine d’années ne tient pas', () => {
    const tooPrecise = structuredClone(seasons) as ActivityRecord;
    tooPrecise.values['sunJune'] = {
      kind: 'subsolarLatitude',
      event: 'june-solstice',
      decimals: 3,
    };
    expect(() =>
      evaluateActivityValues(tooPrecise, readFact, catalogueEditionReader)
    ).toThrow(/précision déclarée n'est pas tenue/);
  });

  it('refuse une activité dont la visite n’existe pas', () => {
    expect(() =>
      loadActivities(ACTIVITY_RECORDS, ACTIVITY_ORDER, ['eclipse'])
    ).toThrow(/visite « seasons » inconnue/);
  });
});

describe('delta du Nil : ce que le corrigé affirme', () => {
  const delta = activities.find((a) => a.id === 'nile-delta')!;
  const values = evaluateActivityValues(
    delta,
    readFact,
    catalogueEditionReader
  );
  const fr = (name: string): string => fillSlots(`{${name}}`, values, 'fr');

  it('lit les mois des éditions dans les fiches de tuiles', () => {
    expect(fr('ed2016From')).toMatch(/2016/);
    expect(fr('ed2025To')).toMatch(/2025|2026/);
  });

  it('refuse une édition que le catalogue ne sert pas', () => {
    const unknown = structuredClone(delta) as ActivityRecord;
    unknown.values['ed2016From'] = {
      kind: 'imageryEdition',
      body: 'earth',
      edition: 2017,
      bound: 'from',
    };
    expect(() =>
      evaluateActivityValues(unknown, readFact, catalogueEditionReader)
    ).toThrow(/n'a pas d'édition/);
  });
});

describe('galiléennes : ce que le corrigé affirme', () => {
  const galileans = activities.find((a) => a.id === 'galileans')!;
  const values = evaluateActivityValues(
    galileans,
    readFact,
    catalogueEditionReader
  );
  const fr = (name: string): string => fillSlots(`{${name}}`, values, 'fr');

  it('lit les rapports de périodes dans les fiches des quatre lunes', () => {
    // Io 1,769 j, Europe 3,551 j, Ganymède 7,155 j, Callisto 16,689 j (NSSDCA, relevé du catalogue).
    expect(fr('ioEuropa')).toBe('2,0');
    expect(fr('europaGanymede')).toBe('2,0');
    expect(fr('ioGanymede')).toBe('4,0');
    expect(fr('ganymedeCallisto')).toBe('2,3');
  });

  it('refuse une période que le catalogue ne publie pas', () => {
    const noPeriod: FactReader = (body, fact) =>
      fact === 'orbitPeriodDays' && body === 'io'
        ? undefined
        : readFact(body, fact);
    expect(() =>
      evaluateActivityValues(galileans, noPeriod, catalogueEditionReader)
    ).toThrow(/io\.orbitPeriodDays n'est pas publié/);
  });

  it('falsification : des périodes quelconques ne donnent plus le rapport 2 que le texte affirme', () => {
    const shifted: FactReader = (body, fact) =>
      fact === 'orbitPeriodDays' && body === 'europa'
        ? 5.3
        : readFact(body, fact);
    const other = evaluateActivityValues(
      galileans,
      shifted,
      catalogueEditionReader
    );
    expect(fillSlots('{ioEuropa}', other, 'fr')).not.toBe('2,0');
  });
});

describe('Kuiper : ce que le corrigé affirme', () => {
  const kuiper = activities.find((a) => a.id === 'kuiper')!;
  const values = evaluateActivityValues(
    kuiper,
    readFact,
    catalogueEditionReader
  );
  const fr = (name: string): string => fillSlots(`{${name}}`, values, 'fr');

  it('lit les rapports d’années dans le catalogue (périodes dérivées des éléments)', () => {
    expect(fr('plutoNeptune')).toBe('1,5');
    expect(fr('haumeaPluto')).toBe('1,1');
    expect(fr('makemakePluto')).toBe('1,2');
    expect(fr('erisPluto')).toBe('2,3');
    expect(fr('sednaPluto')).toBe('46');
  });

  it('les périodes des planètes naines sont DÉRIVÉES, celle de Neptune mesurée : la fiche doit le dire', () => {
    const provenance = (body: string) =>
      catalogueFactProvenance(CELESTIAL_CONFIG, body, 'orbitPeriodDays');
    expect(provenance('neptune')?.method).toBe('measured');
    for (const body of ['pluto', 'haumea', 'makemake', 'eris', 'sedna'])
      expect(provenance(body)?.method).toBe('derived');
  });
});

describe('éclipse : ce que le corrigé affirme', () => {
  const eclipse = activities.find((a) => a.id === 'eclipse')!;
  const values = evaluateActivityValues(
    eclipse,
    readFact,
    catalogueEditionReader
  );
  const fr = (name: string): string => fillSlots(`{${name}}`, values, 'fr');

  it('lit les rapports et les tailles apparentes dans les fiches du Soleil, de la Terre et de la Lune', () => {
    expect(fr('sizeRatio')).toBe('400');
    expect(fr('distanceRatio')).toBe('389');
    expect(fr('sunAngular')).toBe('0,53');
    expect(fr('moonAngular')).toBe('0,52');
  });

  it('la Lune à sa distance moyenne paraît PLUS PETITE que le Soleil : la réponse « plus loin » en dépend', () => {
    const angular = (name: string): number => {
      const v = values[name];
      return v && 'value' in v ? v.value : Number.NaN;
    };
    expect(angular('moonAngular')).toBeLessThan(angular('sunAngular'));
  });

  it('refuse une distance que le catalogue ne publie pas', () => {
    const noDistance: FactReader = (body, fact) =>
      fact === 'distanceAU' && body === 'moon'
        ? undefined
        : readFact(body, fact);
    expect(() =>
      evaluateActivityValues(eclipse, noDistance, catalogueEditionReader)
    ).toThrow(/moon\.distanceAU n'est pas publié/);
  });

  it('falsification : une Lune deux fois plus proche change la taille apparente écrite', () => {
    const closer: FactReader = (body, fact) =>
      fact === 'distanceAU' && body === 'moon'
        ? readFact(body, fact)! / 2
        : readFact(body, fact);
    const other = evaluateActivityValues(
      eclipse,
      closer,
      catalogueEditionReader
    );
    expect(fillSlots('{moonAngular}', other, 'fr')).not.toBe('0,52');
  });
});

describe('chaque thème de visites a son activité', () => {
  it('aucune section du menu des visites n’est sans fiche pour la classe', () => {
    const starts = tourOrder.sections.map((s) =>
      tourOrder.order.indexOf(s.from)
    );
    expect(starts).not.toContain(-1);
    const sectionOf = (tour: string): number =>
      starts.filter((from) => from <= tourOrder.order.indexOf(tour)).length - 1;
    const served = new Set(activities.map((a) => sectionOf(a.tour)));
    expect(
      tourOrder.sections.filter((_, i) => !served.has(i)).map((s) => s.title.fr)
    ).toEqual([]);
  });
});

describe('les cinq fiches du lot 5 : ce que le corrigé affirme', () => {
  const read = (id: string) => {
    const values = evaluateActivityValues(
      activities.find((a) => a.id === id)!,
      readFact,
      catalogueEditionReader,
      catalogueEventReader
    );
    return (name: string): string => fillSlots(`{${name}}`, values, 'fr');
  };

  it('Kepler et Saturne : la loi prédit la période de la fiche', () => {
    const fr = read('kepler-saturn');
    expect(fr('dioneFar')).toBe('2,0');
    expect(fr('dioneLong')).toBe('2,9');
    // « C'est d'accord » : les deux nombres écrits sont les mêmes, pour une lune proche et pour une lointaine.
    expect(fr('rheaLaw')).toBe(fr('rheaLong'));
    expect(fr('iapetusLaw')).toBe(fr('iapetusLong'));
    expect(readFact('mimas', 'orbitPeriodDays')).toBeLessThan(1);
    expect(readFact('iapetus', 'orbitPeriodDays')).toBeGreaterThan(61);
  });

  it('astéroïdes : plus d’un mètre et demi, et un peu plus de 300 Pallas dans la Lune', () => {
    const fr = read('asteroid-scale');
    expect(Number(fr('pallasItokawa'))).toBeGreaterThan(1500);
    expect(Number(fr('pallasItokawa'))).toBeLessThan(1700);
    expect(fr('moonPallas')).toBe('6,8');
    // L'élève qui part du rapport arrondi trouve 314 ; le corrigé dit « un peu plus de 300 », puis le compte exact.
    for (const volume of [6.8 ** 3, Number(fr('moonVolume'))]) {
      expect(volume).toBeGreaterThan(300);
      expect(volume).toBeLessThan(320);
    }
  });

  it('Parker : le carré du rapport, et la vitesse du 22e passage', () => {
    const fr = read('parker-sunlight');
    expect(fr('firstCloser')).toBe('6');
    expect(fr('firstLight')).toBe('36');
    // Le corrigé dit que le rapport exact est « un peu inférieur » à l'entier : 21,8.
    const { distanceKm } = catalogueEventReader({
      craft: 'parker-solar-probe',
      event: 'perihelion',
      occurrence: 22,
    })!;
    const exact = 149_597_870.7 / distanceKm;
    expect(fr('bestCloser')).toBe('22');
    expect(exact).toBeLessThan(22);
    expect(fr('bestLight')).toBe(String(Math.round(exact ** 2)));
    expect(fr('bestSpeed')).toBe('191');
  });

  it('Voyager 2 : la planète est passée bien avant qu’une réponse revienne', () => {
    const fr = read('voyager-signal');
    expect(fr('jupiterOne')).toBe('43 min');
    expect(fr('neptuneOne')).toBe('4 h 10 min');
    expect(fr('neptuneReturn')).toBe('8 h 20 min');
    expect(fr('neptuneCrossing')).toMatch(/^[23]\d min$/);
  });

  it('Pluton : un peu moins de trois minutes, une vingtaine de pleines Lunes', () => {
    const fr = read('pluto-flyby');
    expect(Number(fr('crossing'))).toBeGreaterThan(160);
    expect(Number(fr('crossing'))).toBeLessThan(180);
    expect(
      Number(fr('plutoAngle')) / Number(fr('moonAngle').replace(',', '.'))
    ).toBeCloseTo(20, 0);
  });

  it('refuse un événement que les relevés ne départagent pas', () => {
    const ambiguous = structuredClone(
      activities.find((a) => a.id === 'parker-sunlight')!
    ) as ActivityRecord;
    ambiguous.values['firstLight'] = {
      kind: 'missionEvent',
      craft: 'parker-solar-probe',
      event: 'perihelion',
      quantity: 'sunlight',
      decimals: 0,
    };
    expect(() =>
      evaluateActivityValues(
        ambiguous,
        readFact,
        catalogueEditionReader,
        catalogueEventReader
      )
    ).toThrow(/événement relevé et unique/);
  });
});

describe('les cinq fiches du lot 25 : ce que le corrigé affirme', () => {
  const activity = (id: string) => activities.find((a) => a.id === id)!;
  const evaluate = (id: string, facts: FactReader = readFact) =>
    evaluateActivityValues(activity(id), facts, catalogueEditionReader);
  const read = (id: string, facts?: FactReader) => {
    const values = evaluate(id, facts);
    return (name: string): string => fillSlots(`{${name}}`, values, 'fr');
  };

  it('Mercure : trois tours en deux ans, donc un midi tous les deux ans', () => {
    const fr = read('mercury-long-day');
    expect(fr('turns')).toBe('1,5');
    expect(fr('dayDays')).toBe('176');
    expect(fr('dayYears')).toBe('2');
    // La même formule rend à la Terre ses 24 heures, à partir des 23 h 56 de sa fiche.
    expect(fr('earthDay')).toBe('24 h 00 min');
    expect(fr('light')).toBe('6,7');
    const ratio =
      readFact('earth', 'distanceAU')! / readFact('mercury', 'distanceAU')!;
    expect(ratio.toFixed(1)).toBe('2.6');
  });

  it('refuse le jour d’un monde qui montre toujours la même face', () => {
    const locked: FactReader = (body, fact) =>
      body === 'mercury' && fact === 'rotationPeriod'
        ? readFact(body, 'orbitPeriodDays')! * 24
        : readFact(body, fact);
    expect(() => evaluate('mercury-long-day', locked)).toThrow(
      /tourne moins d'une fois par année/
    );
  });

  it('Titan : la lumière et la pesanteur de sa fiche', () => {
    const fr = read('titan-methane-rain');
    expect(fr('far')).toBe('9,5');
    expect(fr('light')).toBe('91');
    expect(fr('weak')).toBe('7');
    expect(fr('fallEarth')).toBe('0,5');
    expect(fr('fallTitan')).toBe('1,2');
  });

  it('Jupiter : « un peu avant 19 h 30 » pour un éclair vu à 20 h 11', () => {
    const fr = read('comet-hits-jupiter');
    expect(fr('delay')).toBe('43 min');
    expect(20 * 60 + 11 - 43).toBeLessThan(19 * 60 + 30);
    expect(fr('wide')).toBe('11');
    expect(fr('area')).toBe('126');
  });

  it('Ryugu : moins de 1 g, deux minutes de chute, et un pas suffit pour partir', () => {
    const fr = read('ryugu-weak-gravity');
    expect(fr('weak')).toBe('66 000');
    expect(50_000 / 66_000).toBeLessThan(1);
    expect(fr('fallRyugu')).toBe('120');
    expect(fr('leave')).toBe('0,4');
    // La visite dit le même nombre.
    const caption = TOUR_SCRIPTS.find(
      (s) => s.id === 'ryugu-stone-by-stone'
    )!.steps.flatMap((s) => (s.kind === 'caption' ? [s.text.fr] : []));
    expect(caption.join(' ')).toContain('66 000 fois plus faible');
  });

  it('télescopes : la moyenne des distances dites par la visite rend 24 et 48 heures', () => {
    const fr = read('telescope-orbits');
    expect(fr('oneDay')).toBe('42 200');
    expect(fr('twoDays')).toBe('67 100');
    const captions = TOUR_SCRIPTS.find(
      (s) => s.id === 'earth-observatories'
    )!.steps.flatMap((s) => (s.kind === 'caption' ? [s.text.en] : []));
    const mean = (name: string): number => {
      const text = captions.find((c) => c.includes(name))!;
      const km = [...text.matchAll(/\d{1,3},\d{3}|\d+,\d{3}/g)].map((m) =>
        Number(m[0].replace(',', ''))
      );
      expect(km).toHaveLength(2);
      return (km[0]! + km[1]!) / 2;
    };
    expect(Math.abs(mean('ISO') / 42_200 - 1)).toBeLessThan(0.01);
    expect(Math.abs(mean('XMM') / 67_100 - 1)).toBeLessThan(0.01);
  });

  it('éclipse : la largeur des deux disques, et le temps de nuit avec et sans la rotation du sol', () => {
    const fr = read('eclipse-duration');
    expect([fr('moonAug'), fr('sunAug')]).toEqual(['0,56', '0,53']);
    expect([fr('moonFeb'), fr('sunFeb')]).toEqual(['0,49', '0,54']);
    expect(fr('longest')).toBe('6 min 20 s');
    expect(fr('still')).toBe('4 min 10 s');
    expect(fr('cadiz')).toBe('2 min 50 s');
    // La règle donnée à l'élève (largeur × 57,3 / distance) rend les mêmes nombres.
    expect(((3475 * 57.3) / 357_375).toFixed(2)).toBe('0.56');
    expect(((3475 * 57.3) / 402_696).toFixed(2)).toBe('0.49');
    expect(((1_391_400 * 57.3) / 151.8e6).toFixed(2)).toBe('0.53');
    expect(2 * readFact('sun', 'radiusKm')!).toBe(1_391_400);
    expect(Math.round(2 * readFact('moon', 'radiusKm')!)).toBe(3475);
  });

  it('une masse absente fait échouer la fiche, un grand nombre prend ses milliers selon la langue', () => {
    const noMass: FactReader = (body, fact) =>
      body === 'ryugu' && fact === 'massKg' ? undefined : readFact(body, fact);
    expect(() => evaluate('ryugu-weak-gravity', noMass)).toThrow(
      /ryugu\.massKg n'est pas publié/
    );
    const values = evaluate('ryugu-weak-gravity');
    expect(fillSlots('{weak}', values, 'en')).toBe('66,000');
  });

  it('chaque fiche nomme sa visite par son vrai titre, dans chaque langue', () => {
    for (const id of [
      'mercury-long-day',
      'titan-methane-rain',
      'comet-hits-jupiter',
      'telescope-orbits',
      'ryugu-weak-gravity',
      'eclipse-duration',
    ]) {
      const { tour, parts } = activity(id);
      const { title } = TOUR_SCRIPTS.find((s) => s.id === tour)!;
      for (const locale of LOCALES)
        expect(
          parts.map((p) => p.teacher[locale]).join(' '),
          `${id} ${locale}`
        ).toContain(title[locale]);
    }
  });
});

describe('les sept fiches du lot 31 : ce que le corrigé affirme', () => {
  const read = (id: string, facts: FactReader = readFact) => {
    const values = evaluateActivityValues(
      activities.find((a) => a.id === id)!,
      facts,
      catalogueEditionReader,
      catalogueEventReader,
      catalogueSpotReader,
      catalogueCometReader,
      catalogueRingEdgeReader,
      catalogueFireballReader,
      catalogueRouteReader,
      METEORITE_FILE
    );
    return (name: string): string => fillSlots(`{${name}}`, values, 'fr');
  };
  const number = (text: string): number =>
    Number(text.replace(/\s/g, '').replace(',', '.'));
  const captions = (id: string): string =>
    TOUR_SCRIPTS.find((s) => s.id === id)!
      .steps.flatMap((s) => (s.kind === 'caption' ? [s.text.fr] : []))
      .join(' ');

  it('les pierres qui tombent : les divisions du corrigé se refont à la main', () => {
    const fr = read('where-stones-fall');
    const n = (name: string): number => number(fr(name));
    expect(n('europeArea')).toBeCloseTo(1.9, 1);
    expect(n('earthArea')).toBe(510);
    expect(
      Math.abs(n('europe') / n('europeArea') - n('europeDensity'))
    ).toBeLessThan(5);
    expect(Math.round(n('sahara') / n('saharaArea'))).toBe(n('saharaDensity'));
    expect(
      Math.abs(
        (n('europeDensity') * n('earthArea')) / (2002 - 1800) - n('perYear')
      )
    ).toBeLessThan(10);
    expect(n('all')).toBe(METEORITE_FILE.falls.length);
  });

  it('la Lune : 27,3 jours pour un tour, 29,5 pour les phases', () => {
    const fr = read('moon-phases');
    expect(fr('orbit')).toBe('27,3');
    expect(fr('lunation')).toBe('29,5');
    expect(fr('delay')).toMatch(/4[89]|50/);
    expect(captions('moon-phases')).toContain('29 jours et demi');
  });

  it('la lumière de Jupiter : quatorze minutes de plus en juillet qu’en février 2027', () => {
    const fr = read('light-has-a-speed');
    expect(fr('nearMinutes')).toBe('36');
    expect(fr('farMinutes')).toBe('50');
    expect(fr('late')).toBe('14');
    const speed =
      (Number(fr('more')) * 1e6) / Number(fr('lateSeconds').replace(' ', ''));
    expect(Math.abs(speed - 299_792)).toBeLessThan(1500);
    expect(fr('across')).toContain('17 min');
    // La visite annonce le retard du jour qu'elle montre.
    expect(captions('moon-shadows')).toContain('36 minutes');
  });

  it('Mars recule autour de l’opposition que la visite montre', () => {
    const fr = read('mars-backwards');
    expect(fr('start')).toContain('10 janvier');
    expect(fr('end')).toContain('1');
    expect(fr('end')).toContain('avril');
    expect(fr('days')).toBe('81');
    expect(fr('degrees')).toMatch(/^19,5/);
    expect(fr('again')).toBe('780');
    expect(captions('planets-2027')).toContain('19 février 2027');
  });

  it('partir pour Mars : la durée, l’avance de Mars, l’attente, et les vrais voyages', () => {
    const fr = read('mars-launch-window');
    expect(fr('trip')).toBe('259');
    expect(Number(fr('swept')) + Number(fr('ahead'))).toBe(180);
    expect(fr('ahead')).toBe('44');
    // Les deux cercles du dessin : 5 cm, et 5 fois la distance de Mars.
    expect(5 * Number(fr('far').replace(',', '.'))).toBeCloseTo(7.6, 5);
    expect(fr('again')).toBe(read('mars-backwards')('again'));
    const mars = realTrips.filter((r) => r.to === 'mars');
    const months = mars.map(
      (r) => (Date.parse(r.arrive) - Date.parse(r.launch)) / 86_400_000 / 30.44
    );
    expect(Math.min(...months)).toBeGreaterThan(6.4);
    expect(Math.max(...months)).toBeLessThan(11);
    expect(Math.max(...months)).toBeGreaterThan(10.5);
    expect(mars.filter((r) => r.launch.startsWith('2020-07'))).toHaveLength(3);
  });

  it('le saut : la hauteur suit la pesanteur', () => {
    const fr = read('jump-on-other-worlds');
    expect(fr('moonWeak')).toBe('6,0');
    expect(fr('marsWeak')).toBe('2,6');
    expect(fr('moonJump')).toBe('300');
    expect(fr('marsJump')).toBe('130');
    expect(fr('earthTime')).toBe('0,6');
    expect(fr('moonTime')).toBe('3,9');
    expect(fr('marsTime')).toBe('1,7');
    expect(60 / 6.05).toBeCloseTo(10, 0);
    expect(60 / 2.634).toBeCloseTo(23, 0);
  });

  it('l’anneau B s’arrête à moins de 1 % de la résonance avec Mimas', () => {
    const fr = read('ring-gap');
    const [mimas, twice, edge] = ['mimas', 'twice', 'edge'].map((n) =>
      number(fr(n))
    );
    expect(mimas! / 1.587).toBeCloseTo(twice!, -3);
    expect(edge).toBe(117_500);
    expect(Math.abs(twice! / edge! - 1)).toBeLessThan(0.01);
  });

  it('les saisons de Mars : celles que la visite annonce', () => {
    const fr = read('mars-seasons');
    const said = captions('mars-seasons');
    for (const season of ['spring', 'summer', 'autumn'])
      expect(said).toContain(`${Math.round(number(fr(season)))}`);
    expect(said).toContain('45 % de lumière');
    expect(fr('light')).toBe('1,45');
    expect(fr('lightEarth')).toBe('1,07');
    expect(fr('yearRatio')).toBe('1,9');
    const total = ['spring', 'summer', 'autumn', 'winter'].reduce(
      (sum, season) => sum + number(fr(season)),
      0
    );
    expect(total).toBeCloseTo(readFact('mars', 'orbitPeriodDays')!, 0);
  });

  it('les saisons de la Terre diffèrent de moins de cinq jours, comme le dit la visite de Mars', () => {
    const days = Object.values(
      planetSeasons(Body.Earth, new Date('2026-03-01T00:00:00Z'), 365.25)
    ).map((season) => season.days);
    expect(Math.max(...days) - Math.min(...days)).toBeLessThan(5);
  });

  it('Jupiter pèse 318 Terres, avec Io comme avec Callisto', () => {
    const fr = read('weigh-jupiter');
    for (const name of ['io', 'callisto', 'card']) expect(fr(name)).toBe('318');
    expect(fr('titan')).toBe('95');
    expect(fr('saturn')).toBe('95');
    // La masse vient de la durée du tour : la changer change le résultat.
    const slow: FactReader = (body, fact) =>
      body === 'io' && fact === 'orbitPeriodDays'
        ? readFact(body, fact)! * 2
        : readFact(body, fact);
    expect(read('weigh-jupiter', slow)('io')).toBe('80');
  });

  it('Hale-Bopp : la fiche de classe et la visite disent la même distance au Soleil', () => {
    const fr = read('comet-tails');
    expect(fr('sun')).toBe('137');
    expect(number(fr('days'))).toBeCloseTo(
      (number(fr('length')) * 1e6) / 400 / 86_400,
      0
    );
    expect(captions('comet-tails')).toContain(`${fr('sun')} millions`);
    expect(number(fr('lag'))).toBeGreaterThan(4);
    expect(number(fr('lag'))).toBeLessThan(8);
  });
});
