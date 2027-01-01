import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isLocalizedText } from '@/i18n/localizedOrKey';
import { CELESTIAL_CONFIG } from './bodies';
import { forEachBody } from './catalog';
import {
  G_SI,
  gravityFromGM,
  gravityFromMass,
  massFromDensity,
  massFromGM,
} from './factSources';
import { FACT_SOURCES, factSource } from './factSourceRegistry';
import { ARTICLE_SHAPES } from './articleShapes';
import snapshot from './factSources.snapshot.json';
import publishedOrbits from './publishedOrbits.json';
import measuredSpin from '../../scripts/measured-spin.json';
import { shapeModelSize } from './shapeModelFixture';
import {
  ALL_FACT_FIELDS,
  DATE_FACTS,
  NAME_FACTS,
  TIME_VARYING_FACTS,
  bodyFact,
  displayedAbsoluteUncertainty,
  displayedUncertainty,
  factValue,
} from '@/core/bodyFacts';
import { NAVIGABLE_TARGETS } from './navigable';
import { SPACECRAFT_MISSIONS } from './spacecraft';
import { KM_PER_AU } from '@/core/ScaleService';
import { PLANETS_TO_SUN_MASS_RATIO } from '@/core/kepler';
import { DEG_TO_RAD as D2R, RAD_TO_DEG } from '@/core/MathConstants';
import {
  angleBetween,
  centuriesFromJ2000,
  equatorialToEcliptic,
  orbitNormalFromElements,
  orbitNormalFromPositions,
  spinAngularMomentum,
  type NutationAngles,
  type Vec3,
} from '@/core/iauPole';
import { JupiterMoons } from 'astronomy-engine';
import type { CelestialBodyConfig, FactField, FactProvenance } from '@/types';

/**
 * FAITS SOURCÉS — un chiffre affiché sur la fiche d'un corps ou sur sa page publique est une
 * affirmation scientifique. Ce fichier tient trois promesses :
 *
 *   1. aucun fait affiché sans provenance (source du registre, méthode, date s'il évolue) ;
 *   2. aucune source secondaire : pas de Wikipédia, que des agences, bases d'agences et articles ;
 *   3. chaque valeur citée est CONFRONTÉE à sa source, telle que `scripts/snapshot-fact-sources.mjs`
 *      l'a lue (`factSources.snapshot.json`). Une citation qu'aucun test ne vérifie ne vaut pas
 *      mieux que pas de citation : le catalogue citait des valeurs qu'aucune source ne portait
 *      (gravité de Jupiter 24,79 m/s², Titanie 788,4 km, masse de Kerberos dix fois trop faible).
 */

const FIELDS: FactField[] = [...ALL_FACT_FIELDS];

/**
 * Tout ce qui porte une fiche, catalogue ET couche instrument : les onze sondes et les trois
 * objets interstellaires affichent leurs faits par la même règle (`core/bodyFacts.ts`) et dans
 * la même fiche (`ui/bodyInfo.ts`). Les laisser hors de ce fichier, c'est exactement ce qui a
 * permis à leur date de lancement de vivre des mois sans source.
 */
const bodies: { name: string; cfg: CelestialBodyConfig }[] = [];
forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
  if (config.kind !== 'skybox') bodies.push({ name, cfg: config });
});
for (const [name, cfg] of NAVIGABLE_TARGETS) bodies.push({ name, cfg });

const relativeError = (actual: number, expected: number): number =>
  expected === 0
    ? Math.abs(actual)
    : Math.abs(actual - expected) / Math.abs(expected);

describe('faits affichés : provenance obligatoire', () => {
  it('couvre tout le catalogue', () => {
    expect(bodies.length).toBeGreaterThanOrEqual(50);
  });

  it('ne publie aucune valeur sans source', () => {
    // Le cœur du lot : une valeur présente dans le catalogue, affichable, et sans provenance.
    // `core/bodyFacts` la montrerait « pas encore sourcée » ; le catalogue doit le dire lui-même
    // (`unknown: NOT_YET_SOURCED`) ou citer sa source.
    const unsourced: string[] = [];
    for (const { name, cfg } of bodies)
      for (const field of FIELDS) {
        const entry = bodyFact(cfg, field);
        if (
          entry.status === 'unknown' &&
          entry.reason.unsourced &&
          !cfg.realData?.unknown?.[field]
        )
          unsourced.push(`${name}.${field}`);
      }
    expect(
      unsourced,
      'valeurs affichables sans provenance : citer la source (realData.sources) ou déclarer NOT_YET_SOURCED'
    ).toEqual([]);
  });

  it('une incertitude affichée est dans l’unité de sa valeur : jamais plus grande qu’elle', () => {
    // L'obliquité vit en radians et se publie en degrés : « 5 ± 3 » recopié tel quel aurait affiché
    // « 5° (± 3 438 %) » sur la fiche de Torifune, sans qu'aucune autre garde ne le voie (2026-12-23).
    const wrong: string[] = [];
    for (const { name, cfg } of bodies)
      for (const field of FIELDS) {
        const entry = bodyFact(cfg, field);
        const absolute = displayedAbsoluteUncertainty(entry);
        const relative =
          absolute !== null &&
          entry.status === 'value' &&
          entry.value.kind === 'number'
            ? Math.abs(absolute / entry.value.value)
            : displayedUncertainty(entry);
        if (relative !== null && relative > 1)
          wrong.push(`${name}.${field} : ± ${Math.round(relative * 100)} %`);
      }
    expect(wrong).toEqual([]);
  });

  it('ne cite qu’une source du registre, jamais Wikipédia', () => {
    for (const { name, cfg } of bodies)
      for (const [field, provenance] of Object.entries(
        cfg.realData?.sources ?? {}
      )) {
        const source = factSource(provenance.source);
        expect(
          source,
          `${name}.${field} : source inconnue ${provenance.source}`
        ).toBeDefined();
      }
    for (const [id, source] of Object.entries(FACT_SOURCES)) {
      const url = new URL(source.url);
      expect(url.protocol, id).toBe('https:');
      expect(url.hostname, id).not.toMatch(/wikipedia|wikimedia|wikidata/);
      expect(source.accessed, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('n’a aucune source orpheline dans le registre', () => {
    const used = new Set<string>();
    for (const { cfg } of bodies)
      for (const provenance of Object.values(cfg.realData?.sources ?? {}))
        used.add(provenance.source);
    expect(Object.keys(FACT_SOURCES).filter((id) => !used.has(id))).toEqual([]);
  });

  it('date chaque fait qui évolue', () => {
    for (const { name, cfg } of bodies)
      for (const field of TIME_VARYING_FACTS) {
        const provenance = cfg.realData?.sources?.[field];
        if (!provenance) continue;
        expect(provenance.asOf, `${name}.${field}`).toMatch(
          /^\d{4}-\d{2}(-\d{2})?$/
        );
      }
  });

  it('ne déclare pas de provenance pour une valeur absente ou non affichée', () => {
    // Une provenance qui ne décrit rien d'affiché ment en silence : elle survivrait au retrait de
    // la valeur et ferait croire à une source vérifiée.
    const stray: string[] = [];
    for (const { name, cfg } of bodies)
      for (const field of Object.keys(
        cfg.realData?.sources ?? {}
      ) as FactField[])
        if (bodyFact(cfg, field).status !== 'value')
          stray.push(`${name}.${field}`);
    expect(stray).toEqual([]);
  });
});

// ── Confrontation aux sources ────────────────────────────────────────────────────────────────

/** `absolute` : tolérance dans l'unité du champ plutôt que relative (obliquité). */
type Expected = { values: number[]; tolerance: number; absolute?: boolean };

/** Tolérance relative : l'arrondi d'affichage le plus fin (4 chiffres significatifs). */
const MEASURED = 1e-3;

// `surfacePressure` (objet, 2026-10-07) n'est pas un fait affiché : lu par
// `scripts/measure-display-albedo.mjs`, pas ici.
const nssdca = snapshot.nssdca.bodies as unknown as Record<
  string,
  Record<string, number | string>
>;
/**
 * L'atmosphère d'une géante (lot 51) ou d'une planète à surface (2026-10-28), telle que le relevé l'a lue : un nombre, ou un intervalle
 * `[min, max]` quand la fiche en publie un (Neptune).
 */
const ATMOSPHERE_FIELDS: ReadonlySet<FactField> = new Set<FactField>([
  'temperature1BarK',
  'temperature01BarK',
  'density1BarKgM3',
  'scaleHeightKm',
  'meanMolecularWeight',
  'windSpeedMs',
  'surfacePressureBar',
  'surfaceDensityKgM3',
]);
function atmosphereOf(
  name: string,
  field: FactField
): number | number[] | Record<string, number> {
  const body = (
    snapshot.nssdca.bodies as unknown as Record<
      string,
      {
        atmosphere?: Record<string, number | number[] | Record<string, number>>;
      }
    >
  )[name];
  const value = body?.atmosphere?.[field];
  if (value === undefined)
    throw new Error(`${name}.${field} : absent du relevé de l'atmosphère`);
  return value;
}
const nssdcaSat = snapshot.nssdcaSatellites as Record<
  string,
  {
    semiMajorAxisKm: number;
    siderealOrbitDays: number;
    rotation: string | null;
    radiiKm?: number[];
  }
>;
const phys = snapshot.jplSatellites.physicalParameters.bodies as Record<
  string,
  {
    gmKm3s2: number | null;
    gmSigma: number | null;
    meanRadiusKm: number;
    meanRadiusSigma: number;
  }
>;
const elem = snapshot.jplSatellites.meanElements.bodies as Record<
  string,
  { semiMajorAxisKm: number; periodDays: number }
>;
const nssdcaMaster = snapshot.nssdcaMasterCatalog as Record<
  string,
  {
    cosparId: string;
    name: string;
    launchDate: string;
    launchVehicle: string | null;
    launchSite: string | null;
    massKg: number | null;
    launchMassMentions: string[];
  }
>;
const horizonsObject = snapshot.horizonsObjectData as Record<
  string,
  { command: string; name: string; text: string }
>;

/**
 * EN-TÊTE D'OBJET HORIZONS (sondes de l'ESA, 2026-10-09) : la fiche cite
 * `Horizons <commande>: "<phrase>"`, et la phrase doit se trouver MOT POUR MOT dans l'en-tête
 * relevé de CETTE commande. C'est ce qui rend une valeur en prose retrouvable et vérifiable,
 * comme l'identifiant COSPAR l'est pour le Master Catalog.
 */
function horizonsQuote(name: string, citation: string | undefined): string {
  const row = horizonsObject[name];
  if (!row)
    throw new Error(`${name} : absente du relevé des en-têtes Horizons`);
  const match = /^Horizons (-?\d+): "(.+)"$/.exec(citation ?? '');
  if (!match) throw new Error(`${name} : citation « ${citation} » mal formée`);
  if (match[1] !== row.command)
    throw new Error(`${name} : commande ${match[1]} ≠ relevé ${row.command}`);
  if (!row.text.includes(match[2]))
    throw new Error(`${name} : « ${match[2]} » absente de l'en-tête Horizons`);
  return match[2];
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
/**
 * La date d'une phrase d'Horizons, sous ses formes publiées : `2020-Feb-10`, `2022-Aug-4`, `2019-July-22`, `Sep. 24, 2025`, `April 14, 2023`, `May 9th, 2003`, et
 * `April 1 @ 22:35:12` (Artemis II), qui ne dit pas l'année : seuls le mois et le jour sont alors vérifiés.
 */
function quotedDate(quote: string, published: string): string | null {
  const iso = /(\d{4})-([A-Z][a-z]{2})[a-z]*-(\d{1,2})/.exec(quote);
  const prose = /([A-Z][a-z]+)\.? (\d{1,2})(?:(?:th)?, (\d{4})| @)/.exec(quote);
  const european = /(\d{1,2}) ([A-Z][a-z]+) (\d{4})/.exec(quote);
  const [year, month, day] = iso
    ? [iso[1], iso[2], iso[3]]
    : european
      ? [european[3], european[2]!.slice(0, 3), european[1]]
      : prose
        ? [prose[3] ?? published.slice(0, 4), prose[1]!.slice(0, 3), prose[2]]
        : [];
  const index = MONTHS.indexOf(month ?? '');
  if (index < 0) return null;
  return `${year}-${String(index + 1).padStart(2, '0')}-${day!.padStart(2, '0')}`;
}

/** Pages d'agence qui publient le lancement d'un engin, quand ni le NSSDCA ni l'en-tête d'Horizons ne le font (ISO, 2026-12-31). */
const AGENCY_LAUNCHES: ReadonlySet<string> = new Set(['esa-iso']);
function agencyQuote({
  source,
  citation,
}: {
  source: string;
  citation?: string;
}): string {
  const { verifiedQuotes } = (
    snapshot.articles as Record<string, { verifiedQuotes: string[] }>
  )[source]!;
  if (!citation || !verifiedQuotes.includes(citation))
    throw new Error(`${source} : « ${citation} » n'est pas une citation lue`);
  return citation;
}

const sbdbInterstellar = snapshot.sbdbInterstellar as Record<
  string,
  {
    fullname: string;
    eccentricity: { value: number; sigma: number | null };
    perihelionAU: { value: number; sigma: number | null };
    absoluteMagnitude: { value: number; sigma: number | null } | null;
    cometTotalMagnitude: { value: number; sigma: number | null } | null;
    firstObservation: string;
    observationsUsed: number;
    solutionDate: string;
  }
>;
const nasaScience = snapshot.nasaScienceBodies as Record<
  string,
  { url: string; sentence: string; celsius: number[] }
>;
const sbdb = snapshot.sbdb as Record<
  string,
  {
    // `sigma` peut être une chaîne : la SBDB publie des incertitudes asymétriques
    // (« -1/+4 » pour le diamètre de 16 Psyché), conservées telles quelles.
    diameterKm: {
      value: number;
      sigma: number | string | null;
      // `null` : la SBDB ne cite aucune source (Gaspra, Mathilde).
      ref: string | null;
    } | null;
    gmKm3s2: {
      value: number;
      sigma: number | string | null;
      ref: string;
      notes: string | null;
    } | null;
    /** g/cm³, sauf quand la base change d'unité sans le dire (Dinkinesh : « 2400 »). */
    densityGcm3: {
      value: number;
      sigma: number | string | null;
      ref: string | null;
    } | null;
    rotationHours: { value: number; ref: string; notes: string | null } | null;
    pole: { value: number[]; ref: string } | null;
    confirmedSatellites: number;
    /** Le jour où CETTE réponse a été lue : la SBDB ne date pas son compte de satellites. */
    retrieved: string;
  }
>;

const num = (v: number | string | undefined): number => Number(v);

/**
 * Valeurs d'articles, transcrites depuis les citations que le script a retrouvées MOT POUR MOT
 * dans le texte publié (`snapshot.articles[id].verifiedQuotes`). La transcription reste humaine ;
 * le texte qu'elle transcrit, lui, est vérifié, et ce test exige que la citation y figure.
 */
/** Les lunes placées d'après `publishedOrbits.json` : ni le noyau de NAIF ni la SBDB ne les décrivent. */
const DWARF_MOONS = new Set([
  ...Object.keys(publishedOrbits.moons),
  ...Object.keys(publishedOrbits.fixed),
]);
/** Orcus sans Vanth : la masse du système divisée par 1 + 0,16. */
const ORCUS_KG = 6.32e20 / 1.16;
const PLUTO_MOON_TILTS =
  'relative to the Pluto-Charon pole direction are 91°, 123°, 96°, and 110° for SNKH';
const WEYWOT_MASS =
  'the mass of its satellite, Weywot, to be (1.485 ± 0.360) × 1018 kg';

const DINKINESH_MASSES =
  'If we assume that all of the components have an equal density, the component masses of Dinkinesh and Selam are MD = 4.67 × 1011 and MS = 0.28 × 1011 kg';

const HYGIEA_MASS =
  "Our shape and our best estimate of Hygiea's mass, (8.32 ± 0.80) × 1019 kg";
const HYGIEA_SPIN =
  'We found a rotational pole of right ascension 319 ± 3°, declination -46 ± 3° and a rotation period of 13.82559 ± 0.00005 h';
const LEUCUS_TABLE =
  '445.683 ± 0.007 208 +77 248 +58 3 13 10 2456378.0 -76.129 60.014 19.38596 ± 0.00030 0.043 ± 0.002';
const PATROCLUS_SIZES =
  'A volume-equivalent spherical size for Patroclus is D1 = 113 km and Menoetius is D2 = 104 km';
/** Le pôle publié de l'orbite mutuelle : 234,2° et -62,11° en écliptique. */
const PATROCLUS_ORBIT_POLE: Vec3 = ((lon: number, lat: number): Vec3 => [
  Math.cos(lat) * Math.cos(lon),
  Math.cos(lat) * Math.sin(lon),
  Math.sin(lat),
])(234.2 * D2R, -62.11 * D2R);
const DIDYMOS_ORBIT =
  'Mean Separation of Component Centerse [km] 1.20 ± 0.03 1.189 ± 0.017 1.152 ± 0.018';
/** La masse du couple par la troisième loi de Kepler, à deux chiffres comme la table : 1,189 km et 11,921493 h, avant l'impact. */
const DIDYMOS_MASS_KG = Number(
  (((2 * Math.PI) / (11.921493 * 3600)) ** 2 * (1189 ** 3 / G_SI)).toPrecision(
    2
  )
);

/** Le rayon de même volume du modèle livré, au nombre de chiffres que la fiche en garde. */
const modelRadius = (name: string, digits: number): number =>
  Number(shapeModelSize(name).radiusKm.toPrecision(digits));

const SALACIA_MASS = 'Msys = (486.1 ± 7.5) × 1018 kg';
const SALACIA_LOCKED =
  'Salacia and Actaea are tidally locked to the mutual orbital period in a fully synchronous configuration';
const KLEOPATRA_AXES = 'or the semimajor axes 499 and 655 km';
const KLEOPATRA_MOONS =
  'the sizes of the outer and inner satellites were estimated to 8.9±1.6 km and 6.9±1.6 km respectively';
const KALLIOPE_SIZE = 'The volume-equivalent diameters of (22), D1 = 151.0 km';
const PETIT_PRINCE =
  'Petit-Prince (Diameter~7 km) and S/2004 (45) 1 (Diameter~5 km). The two moons orbit at 1165 and 610 km';
const HEKTOR_MASS =
  'Mass (1018 kg) 1.4 Equivalent Diameter Primary (km) 7.9 26';
/** L'inclinaison d'un axe équatorial sur l'orbite de la fiche, en radians, au dixième de degré que la fiche écrit. */
const tiltOf = (pole: [number, number], body: string): number =>
  Number(obliquityFromPole(pole, CELESTIAL_CONFIG.bodies[body]!).toFixed(1)) *
  D2R;
const chironRingPole = (): [number, number] => {
  const { rotation } = ARTICLE_SHAPES.get('chiron')!;
  return [rotation.poleRaDeg[0]!, rotation.poleDecDeg[0]!];
};

const ARTICLE_VALUES: Record<
  string,
  Record<string, Partial<Record<FactField, { value: number; quote: string }>>>
> = {
  'lamy-2025-uranus': {
    uranus: {
      rotationPeriod: {
        value: 17.247864,
        quote: 'extremely precise rotation period of 17.247864 ± 0.000010 h',
      },
    },
  },
  'sicardy-2011-eris': {
    eris: {
      radiusKm: { value: 1163, quote: 'radius 1,163 ± 6 kilometres' },
      massKg: {
        value: massFromDensity(2.52, 1163),
        quote: 'density 2.52 ± 0.05 grams per cm3',
      },
      gravity: {
        value: gravityFromGM((massFromDensity(2.52, 1163) * G_SI) / 1e9, 1163),
        quote: 'density 2.52 ± 0.05 grams per cm3',
      },
    },
  },
  'szakats-2023-eris': {
    eris: { rotationPeriod: { value: 15.8 * 24, quote: 'P = 15.8 d' } },
  },
  'dunham-2019-haumea': {
    haumea: {
      radiusKm: {
        // La sphère de même volume, au kilomètre.
        value: Math.round(Math.cbrt(1050 * 840 * 537)),
        quote: 'axes of best fit a = 1050 km, b = 840 km, and c = 537 km',
      },
    },
  },
  'proudfoot-2024-haumea': {
    haumea: {
      massKg: {
        value: 3952.44e18,
        quote:
          'MP 3952.44-11.03 +11.09 3952.62-9.09 +9.33 Mass, Haumea (1018 kg)',
      },
      axialTilt: {
        value: 87.1 * D2R,
        quote: "find Haumea's obliquity to be 87.1",
      },
    },
    // Ses lunes : masses et demi-grands axes de la même table ; la période se calcule sur l'éphéméride que l'article joint
    // (`publishedOrbits.json`, refait par `pnpm moons:published --check`).
    hiiaka: {
      massKg: { value: 12.13e18, quote: 'MH 12.13-3.11 +3.22 6.65-1.52 +1.67' },
      distanceAU: { value: 49371 / KM_PER_AU, quote: 'aH 49371-45 +45' },
      orbitPeriodDays: {
        value: publishedOrbits.moons.hiiaka.siderealPeriodDays,
        quote: 'created an ephemeris of the system',
      },
    },
    namaka: {
      massKg: {
        value: 1.18e18,
        quote: 'MN 1.18-0.25 +0.25 1.1-0.18 +0.17 Mass, Namaka (1018 kg)',
      },
      distanceAU: { value: 25506 / KM_PER_AU, quote: 'aN 25506-36 +36' },
      orbitPeriodDays: {
        value: publishedOrbits.moons.namaka.siderealPeriodDays,
        quote: 'created an ephemeris of the system',
      },
    },
  },
  'fernandez-valenzuela-2025-hiiaka': {
    hiiaka: {
      radiusKm: {
        value: 370 / 2,
        quote: 'volume-equivalent diameter of 370 ? 20 km',
      },
      rotationPeriod: {
        value: 9.68,
        quote: 'rapid rotation (9.68 ? 0.02 hours)',
      },
    },
  },
  'bamberger-2025-mk2': {
    mk2: {
      distanceAU: {
        value: publishedOrbits.fixed.mk2.elements.semiMajorAxisKm / KM_PER_AU,
        quote: 'Table 1. Measured positions of MK2.',
      },
      orbitPeriodDays: {
        value: publishedOrbits.fixed.mk2.siderealPeriodDays,
        quote: 'Table 1. Measured positions of MK2.',
      },
    },
  },
  'brown-2013-makemake': {
    makemake: {
      radiusKm: {
        value: 1434 / 2,
        quote: 'measured equatorial diameter of 1434 +/- 14 km',
      },
    },
  },
  'kiss-2019-gonggong': {
    gonggong: {
      radiusKm: { value: 615, quote: 'a size of 1230$\\pm$50 km' },
      massKg: { value: 1.75e21, quote: 'system mass of 1.75x10$^{21}$ kg' },
      gravity: {
        value: gravityFromGM((1.75e21 * G_SI) / 1e9, 615),
        quote: 'system mass of 1.75x10$^{21}$ kg',
      },
    },
    xiangliu: {
      distanceAU: {
        value:
          publishedOrbits.fixed.xiangliu.elements.semiMajorAxisKm / KM_PER_AU,
        quote: 'in late 2017 we have been able to determine the orbit',
      },
      orbitPeriodDays: {
        value: publishedOrbits.fixed.xiangliu.siderealPeriodDays,
        quote: 'in late 2017 we have been able to determine the orbit',
      },
    },
  },
  'pal-2012-sedna': {
    sedna: { radiusKm: { value: 497.5, quote: '995 +/- 80 km' } },
  },
  'brown-2010-orcus': {
    vanth: {
      distanceAU: {
        value: 8980 / KM_PER_AU,
        quote:
          'a period of 9.5393 +-0.0001 days and semimajor axis of 8980+-20 km',
      },
      orbitPeriodDays: {
        value: 9.5393,
        quote:
          'a period of 9.5393 +-0.0001 days and semimajor axis of 8980+-20 km',
      },
    },
  },
  'brown-butler-2018': {
    orcus: {
      radiusKm: {
        value: 910 / 2,
        quote: 'We find that Orcus has a diameter of 910-40 +50 km and',
      },
    },
  },
  'brown-butler-2023': {
    // La masse du système que cet article reprend de Brown et al. 2010, partagée par le rapport qu'il mesure.
    orcus: {
      massKg: { value: ORCUS_KG, quote: 'mass of 6.32 ? 1020 kg' },
      gravity: {
        value: gravityFromGM((ORCUS_KG * G_SI) / 1e9, 910 / 2),
        quote:
          'Vanth-Orcus barycentric motion, we find a Vanth-Orcus mass ratio of 0.16?0.02',
      },
    },
    vanth: {
      massKg: {
        value: 8.7e19,
        quote: 'Derived values 8.7 ? 0.8 ? 1019 < 1.4 ? 1020',
      },
      gravity: {
        value: gravityFromGM((8.7e19 * G_SI) / 1e9, 443 / 2),
        quote: 'Derived values 8.7 ? 0.8 ? 1019 < 1.4 ? 1020',
      },
    },
    dysnomia: {
      radiusKm: {
        value: 615 / 2,
        quote: 'size for Dysnomia of 615+-6500km, with an albedo',
      },
    },
  },
  // LES PETITS MONDES CÉLÈBRES ET LEURS LUNES (2026-12-29).
  'morgado-2021-chariklo': {
    chariklo: {
      radiusKm: {
        value: 124.8,
        quote: 'volume equivalent radius of 124.8+3.0 -2.3',
      },
      rotationPeriod: {
        value: 7.004,
        quote:
          "Chariklo's rotational period is known and equals 7.004 ± 0.036 (Fornasier et al. 2014)",
      },
      axialTilt: {
        value: tiltOf([151.03, 41.81], 'chariklo'),
        quote: 'Pole orientation (Dec) +41.81 ± 0.07 deg',
      },
    },
  },
  'braga-ribas-2023-chiron': {
    chiron: {
      radiusKm: {
        value: 98,
        quote:
          'a semi-axis of a = 126 ± 22 km, b = 109 ± 19 km, and c = 68 ± 13 km, implying in a volume-equivalent radius of Rvol= 98 ± 17 km',
      },
      rotationPeriod: {
        value: 5.917813,
        quote: 'synodic rotation period of P = 5.917813 ± 0.000007 h',
      },
    },
  },
  'pereira-2025-chiron-rings': {
    chiron: {
      axialTilt: {
        value: tiltOf(chironRingPole(), 'chiron'),
        quote: 'with a mean pole orientation of = 151 ± 4 and = 20 ± 6',
      },
    },
  },
  'collyer-2025-salacia': {
    salacia: {
      radiusKm: {
        value: 433,
        quote: '(866 ± 37 km and 290 ± 21 km, respectively)',
      },
      massKg: { value: 4.861e20, quote: SALACIA_MASS },
      gravity: { value: gravityFromMass(4.861e20, 433), quote: SALACIA_MASS },
      rotationPeriod: { value: 5.49389 * 24, quote: SALACIA_LOCKED },
    },
    actaea: {
      radiusKm: {
        value: 145,
        quote: '(866 ± 37 km and 290 ± 21 km, respectively)',
      },
      orbitPeriodDays: {
        value: 5.49389,
        quote: 'period of Actaea, 5.49389 ± 0.00001 days (Table 2)',
      },
      rotationPeriod: { value: 5.49389 * 24, quote: SALACIA_LOCKED },
    },
  },
  'lellouch-2017-varuna': {
    varuna: {
      radiusKm: {
        value: 334,
        quote: '(668+154 -86 km, Lellouch et al., 2013)',
      },
    },
  },
  'fernandez-valenzuela-2019-varuna': {
    varuna: {
      rotationPeriod: {
        value: 6.34358,
        quote: 'a period of 6.34358 ± 0.00005 h',
      },
    },
  },
  'kilic-2026-ixion': {
    ixion: {
      radiusKm: { value: 348.39, quote: 'Requiv = ab = 348.39-4.43' },
    },
  },
  'souami-2020-varda': {
    varda: {
      radiusKm: {
        value: 370,
        quote:
          'area-equivalent radius Requiv = (370 ± 7) km and geometric albedo pv = 0.099 ± 0.002',
      },
    },
  },
  'proudfoot-2026-varda': {
    varda: {
      massKg: { value: 2.675e20, quote: 'Msys 267.5-4.8 +4.9' },
      gravity: {
        value: gravityFromMass(2.675e20, 370),
        quote: 'Msys 267.5-4.8 +4.9',
      },
    },
    ilmare: {
      radiusKm: {
        value: Number((370 / 1.95).toFixed(1)),
        quote: 'of 1.95 (W. M.',
      },
      distanceAU: { value: 4815 / KM_PER_AU, quote: 'a 4815-29 +29' },
      orbitPeriodDays: {
        value: 5.750824,
        quote: 'Porb 5.750824-0.000016 +0.000016',
      },
    },
  },
  'hanus-2020-interamnia': {
    interamnia: {
      massKg: {
        value: 3.79e19,
        quote: 'estimate of its mass (3.79 ± 1.28) × 1019 kg',
      },
      gravity: {
        value: gravityFromMass(3.79e19, 166),
        quote: 'estimate of its mass (3.79 ± 1.28) × 1019 kg',
      },
    },
  },
  'liu-2025-tsuchinshan-atlas': {
    'tsuchinshan-atlas': {
      radiusKm: {
        value: 5.9,
        quote:
          'we estimated the upper limit of the nucleus radius to be $\\sim\\!5.9\\pm0.2$ km, assuming a geometric albedo of 0.04',
      },
    },
  },
  'sekanina-kracht-2015-ison': {
    ison: {
      radiusKm: {
        value: 0.5,
        quote: 'was 1.0 ± 0.07 km,7 which of course is still an upper limit',
      },
    },
  },
  'hui-li-2018-siding-spring': {
    'siding-spring': {
      radiusKm: {
        value: 0.5,
        quote: '0.5 km as the nucleus size of C/2013 A1',
      },
    },
  },
  'li-2016-siding-spring': {
    'siding-spring': {
      rotationPeriod: {
        value: 8,
        quote:
          'determined from the periodic brightness variation in the coma to be 8.00$\\pm$0.08 hours',
      },
    },
  },
  'okoth-2026-mcnaught': {
    mcnaught: {
      rotationPeriod: {
        value: 11.8,
        quote: 'rotation period of 11.8 ± 0.5 h',
      },
    },
  },
  'sekanina-chodas-2012-lovejoy': {
    lovejoy: {
      radiusKm: {
        value: 0.0875,
        quote: 'as large as 150-200 meters in diameter',
      },
    },
  },
  'ye-2020-pons-brooks': {
    'pons-brooks': {
      radiusKm: {
        value: 17,
        quote:
          'We derive a nucleus radius of $17\\pm6$ km from the nucleus photometry, though this number is likely an overestimation',
      },
    },
  },
  'jewitt-2018-311p': {
    '311p-panstarrs': {
      radiusKm: { value: 0.19, quote: 'circle with radius 190±30 m' },
    },
  },
  'moskovitz-2020-duende': {
    duende: {
      radiusKm: {
        value: Number((Math.cbrt(20 * 20 * 40) / 2000).toFixed(4)),
        quote:
          'ellipsoid 20 meters along its short axes and 40 meters along its major axis',
      },
    },
  },
  'cneos-2008-tc3': {
    '2008-tc3': {
      radiusKm: {
        value: 0.00175,
        quote: 'it was estimated to be in the range of 2-5 meters in diameter',
      },
    },
  },
  'sheppard-2018-chiminigagua': {
    chiminigagua: {
      radiusKm: {
        value: 765 / 2,
        quote: 'giving an effective diameter of D = 765 +80-85 km',
      },
    },
  },
  'pal-2012-dziewanna': {
    dziewanna: {
      radiusKm: {
        value: 235,
        quote:
          'The derived diameter of Sedna and 2010 EK139 are 995 +/- 80 km and 470 +35/-10 km',
      },
    },
  },
  'nssdca-shoemaker-levy-9': {
    'shoemaker-levy-9': {
      radiusKm: {
        value: 1,
        quote: 'fragments with diameters estimated at up to 2 kilometers',
      },
    },
  },
  'rivkin-2025-yr4': {
    '2024-yr4': {
      radiusKm: {
        value: 0.03,
        quote: 'observe 2024 YR4 and find a diameter of 60± 7 m',
      },
      rotationPeriod: {
        value: Number((19.46 / 60).toFixed(5)),
        quote: "2024 YR4's spin period is 19.46 minutes",
      },
    },
  },
  'nasa-neowise': {
    neowise: {
      radiusKm: {
        value: 2.5,
        quote: 'roughly 5 kilometers (3 miles) in diameter',
      },
    },
  },
  'rommel-2023-mani': {
    mani: {
      radiusKm: {
        value: 398,
        quote: 'a projected area-equivalent diameter of 796 ± 24 km',
      },
    },
  },
  'dias-oliveira-2017-achlys': {
    achlys: {
      radiusKm: {
        value: 386,
        quote: 'the equivalent radius of the body, Req = 386 ± 6 km',
      },
    },
  },
  'vilenius-2012-chaos': {
    chaos: {
      radiusKm: {
        value: 300,
        quote: '19521 Chaos 600+140 -130 0.050+0.030 -0.016',
      },
    },
  },
  'buie-2020-leleakuhonua': {
    leleakuhonua: {
      radiusKm: {
        value: 110,
        quote:
          'the radius is r = 110-10 +14 km corresponding to a geometric albedo pV = 0.21-0.05 +0.03',
      },
    },
  },
  'santos-sanz-2022-huya': {
    huya: {
      radiusKm: {
        value: 205.5,
        quote: 'the projected area-equivalent diameter is of 411.0 ± 7.3 km',
      },
      rotationPeriod: {
        value: 6.725,
        quote: 'Lomb-Scargle periodogram is 6.725 ± 0.006 h',
      },
    },
  },
  'rommel-2025-huya': {
    huya: {
      massKg: { value: 4.52e19, quote: 'a 45.2-1.5 +1.6 44.9' },
      gravity: {
        value: gravityFromMass(4.52e19, 205.5),
        quote: 'a 45.2-1.5 +1.6 44.9',
      },
    },
    'huya-moon': {
      radiusKm: {
        value: 106.5,
        quote: 'of 406 ± 16 km and 213 ± 30 km, respectively',
      },
      distanceAU: { value: 1898 / KM_PER_AU, quote: 'e 1898-21 +22 1895' },
      // L'article juge sa période mal ajustée ; celle de la fiche passe par ses huit positions (`article-orbit-moons.mjs`).
      orbitPeriodDays: {
        value: Number(publishedOrbits.fixed['huya-moon'].siderealPeriodDays),
        quote: '3.46293-0.00001 +0.00001',
      },
    },
  },
  'grundy-2019-gkunhomdima': {
    gkunhomdima: {
      radiusKm: {
        value: 316,
        quote: 'of 632 ± 34 km, corresponding to a sphere with the volume of',
      },
      massKg: {
        value: 1.361e20,
        quote: 'We find a system mass of (1.361 ± 0.033) × 1020 kg',
      },
      gravity: {
        value: gravityFromMass(1.361e20, 316),
        quote: 'We find a system mass of (1.361 ± 0.033) × 1020 kg',
      },
    },
    'goe-hu': {
      radiusKm: { value: 71, quote: 'smaller, or 142 ± 8 km' },
      distanceAU: { value: 6035 / KM_PER_AU, quote: '6035 ± 48' },
      orbitPeriodDays: { value: 11.31473, quote: '11.31473 ± 0.00016' },
    },
  },
  'carry-2019-daphne': {
    daphne: {
      massKg: { value: 6.1e18, quote: 'M (×1018 kg) 6.10' },
      gravity: {
        value: gravityFromMass(6.1e18, 93.5),
        quote: 'M (×1018 kg) 6.10',
      },
    },
    peneius: {
      radiusKm: {
        value: 1.2,
        quote: '187 ± 21.5 km, we derive a diameter of 2.4',
      },
      distanceAU: { value: 463.5 / KM_PER_AU, quote: 'and 463.5 ± 22.8' },
      orbitPeriodDays: {
        value: 1.137446,
        quote: 'P (day) 1.137 446 ± 0.000 009',
      },
    },
  },
  'sharkey-2026-kamooalewa': {
    kamooalewa: {
      radiusKm: {
        value: 0.009,
        quote:
          'find a mean diameter of D = 18 ± 2m and best-fit visible albedo pV = 0.59-0.17 +0.25',
      },
      rotationPeriod: {
        value: 27.9 / 60,
        quote: 'we find a period of 27.900-0.003 +0.002 minutes',
      },
    },
  },
  'jpl-radar-toutatis': {
    toutatis: {
      radiusKm: {
        value: modelRadius('toutatis', 3),
        quote:
          "The asteroid's maximum extents along the principal axes are (1.92, 2.29, 4.60)",
      },
    },
  },
  'marchis-2021-kleopatra': {
    kleopatra: {
      massKg: {
        value: 2.97e18,
        quote: 'km and mass (2.97 ± 0.32) × 1018 kg',
      },
      gravity: {
        value: gravityFromMass(2.97e18, 62.0),
        quote: 'km and mass (2.97 ± 0.32) × 1018 kg',
      },
    },
  },
  'broz-2021-kleopatra': {
    alexhelios: {
      distanceAU: { value: 655 / KM_PER_AU, quote: KLEOPATRA_AXES },
    },
    cleoselene: {
      distanceAU: { value: 499 / KM_PER_AU, quote: KLEOPATRA_AXES },
    },
  },
  'broz-2022-kleopatra': {
    alexhelios: {
      orbitPeriodDays: {
        value: publishedOrbits.fixed.alexhelios.siderealPeriodDays,
        quote: 'by a factor of approximately 1.02246',
      },
    },
    cleoselene: {
      orbitPeriodDays: {
        value: publishedOrbits.fixed.cleoselene.siderealPeriodDays,
        quote:
          'These mean keplerian periods are different from osculating periods',
      },
    },
  },
  'descamps-2011-kleopatra': {
    alexhelios: { radiusKm: { value: 4.45, quote: KLEOPATRA_MOONS } },
    cleoselene: { radiusKm: { value: 3.45, quote: KLEOPATRA_MOONS } },
  },
  'berthier-2014-sylvia': {
    sylvia: {
      massKg: {
        value: 1.476e19,
        quote: 'MS = 1.476 ± 0.128 1019 kg from Romulus',
      },
      gravity: {
        value: gravityFromMass(1.476e19, 138.5),
        quote: 'MS = 1.476 ± 0.128 1019 kg from Romulus',
      },
    },
    romulus: {
      radiusKm: {
        value: 11.55,
        quote: 'a surface-area equivalent diameter DS = 23.1 ± 0.7 km',
      },
      distanceAU: {
        value: 1351.7 / KM_PER_AU,
        quote: '684.4 ± 109.7 1351.7 ± 151.0',
      },
      orbitPeriodDays: {
        value: 3.641191,
        quote: '1.356654 ± 5.9 × 10-5 3.641191 ± 1.98 × 10-4',
      },
    },
    remus: {
      radiusKm: {
        value: 3.5,
        quote: 'with a diameter respectively estimated to 7 km and 18 km',
      },
      distanceAU: {
        value: 684.4 / KM_PER_AU,
        quote: '684.4 ± 109.7 1351.7 ± 151.0',
      },
      orbitPeriodDays: {
        value: 1.356654,
        quote: '1.356654 ± 5.9 × 10-5 3.641191 ± 1.98 × 10-4',
      },
    },
  },
  'marchis-2010-eugenia': {
    eugenia: {
      // La masse du Soleil de l'UAI (GM nominal, G de CODATA 2018), arrondie à quatre chiffres comme la fiche.
      massKg: {
        value: Number((2.83e-12 * (1.3271244e20 / 6.6743e-11)).toPrecision(4)),
        quote: 'the mass of Eugenia (2.83E-12',
      },
      gravity: {
        value: gravityFromMass(5.627e18, 94.0),
        quote: 'the mass of Eugenia (2.83E-12',
      },
    },
    'petit-prince': {
      radiusKm: { value: 3.5, quote: PETIT_PRINCE },
      distanceAU: { value: 1165 / KM_PER_AU, quote: PETIT_PRINCE },
      // Un tour, en jours : l'article publie la vitesse, en radians par jour.
      orbitPeriodDays: {
        value: Number(((2 * Math.PI) / 1.3322).toFixed(4)),
        quote: 'Mean motion 1.3322 3.5047',
      },
    },
  },
  'marchis-2008-binaries': {
    linus: {
      distanceAU: { value: 1095 / KM_PER_AU, quote: '1095 ± 11 1180 ± 8' },
      orbitPeriodDays: {
        value: publishedOrbits.fixed.linus.siderealPeriodDays,
        quote: '3.596± 0.001 4.765 ± 0.001',
      },
    },
  },
  'broz-2023-kalliope': {
    kalliope: {
      radiusKm: { value: 75.5, quote: KALLIOPE_SIZE },
      // La somme des masses, en masses solaires, moins la part de Linus : quatre chiffres, comme la fiche.
      massKg: {
        value: Number(
          (
            (3.902028e-12 * (1.3271244e20 / 6.6743e-11)) /
            (1 + 6.129e-3)
          ).toPrecision(4)
        ),
        quote: '3.902028 · 10-12 3.902434 · 10-12 1',
      },
      gravity: { value: gravityFromMass(7.712e18, 75.5), quote: KALLIOPE_SIZE },
    },
    linus: {
      radiusKm: {
        value: 14,
        quote: 'we confirmed the size of Linus, (28 ± 1) km',
      },
    },
  },
  'pajuelo-2018-camilla': {
    camilla: {
      massKg: {
        value: 1.12e19,
        quote: 'Combining the mass of (1.12 ± 0.01) × 1019 kg',
      },
      gravity: {
        value: gravityFromMass(1.12e19, 130),
        quote: 'Combining the mass of (1.12 ± 0.01) × 1019 kg',
      },
    },
    'camilla-s1': {
      radiusKm: {
        value: 6.35,
        quote: 'implies a size of 12.7 ± 3.5 km for S1',
      },
      distanceAU: { value: 1247.8 / KM_PER_AU, quote: '1247.8 ± 3.8' },
      orbitPeriodDays: {
        value: 3.71234,
        quote: 'P (day) 3.712 34 ± 0.000 04',
      },
    },
    'camilla-s2': {
      radiusKm: {
        value: 2,
        quote: 'this magnitude difference implies a size of 4.0 ± 1.2 km',
      },
      distanceAU: {
        value: 643.8 / KM_PER_AU,
        quote: '7.8 1.376 643.8 Orbital elements EQJ2000',
      },
      orbitPeriodDays: {
        value: publishedOrbits.fixed['camilla-s2'].siderealPeriodDays,
        quote: '7.8 1.376 643.8 Orbital elements EQJ2000',
      },
    },
  },
  'marchis-2014-hektor': {
    hektor: {
      massKg: { value: 7.9e18, quote: HEKTOR_MASS },
      gravity: {
        value: gravityFromMass(7.9e18, 87.5),
        quote: HEKTOR_MASS,
      },
    },
    skamandrios: {
      radiusKm: {
        value: 6,
        quote: 'we estimate the moon to have a diameter of 12 ± 3 km',
      },
      orbitPeriodDays: {
        value: 2.9651,
        quote: 'Period (days) 623.5 0.0003 2.9651',
      },
    },
  },
  'sickafoose-2019-vanth': {
    vanth: {
      radiusKm: {
        value: 443 / 2,
        quote: '443+/-10 km to be placed on Vanth`s size',
      },
    },
  },
  'holler-2021-dysnomia': {
    dysnomia: {
      distanceAU: {
        value: 37273 / KM_PER_AU,
        quote: '37636?216 37332?94 37273?64',
      },
      orbitPeriodDays: {
        value: 15.785899,
        quote: 'orbital period of 15.785899?0.000050 days',
      },
    },
  },
  'proudfoot-2025-weywot': {
    weywot: {
      distanceAU: { value: 13329 / KM_PER_AU, quote: '13329-19 +19' },
      orbitPeriodDays: {
        value: publishedOrbits.fixed.weywot.siderealPeriodDays,
        quote: 'Observed Astrometric Positions of Weywot',
      },
    },
  },
  'collyer-2026-weywot': {
    weywot: {
      radiusKm: { value: 73, quote: 'Volumetric radius (km) req 73-5 +5' },
    },
  },
  'weaver-2016-pluto-moons': {
    styx: { axialTilt: { value: 91 * D2R, quote: PLUTO_MOON_TILTS } },
    kerberos: { axialTilt: { value: 96 * D2R, quote: PLUTO_MOON_TILTS } },
  },
  'levison-2024-dinkinesh': {
    // La SBDB donne la masse du couple et, pour jour de Dinkinesh, le tour de sa lune : ces trois valeurs la remplacent.
    dinkinesh: {
      massKg: { value: 4.67e11, quote: DINKINESH_MASSES },
      axialTilt: {
        value: 178.7 * D2R,
        quote: 'that its obliquity 178.7 ± 0.5',
      },
      rotationPeriod: {
        value: 3.7387,
        quote: 'giving a spin period of P = 3.7387 ± 0.0013 hr',
      },
    },
    selam: {
      // Le rayon de la boule de même volume que les deux lobes.
      radiusKm: {
        value: Number((Math.cbrt(212 ** 3 + 234 ** 3) / 2000).toFixed(4)),
        quote:
          'equivalent spherical diameters of 212 ± 21 m and 234 ± 23 m for the inner and outer lobes of Selam',
      },
      massKg: { value: 0.28e11, quote: DINKINESH_MASSES },
      distanceAU: {
        value: 3.11 / KM_PER_AU,
        quote: 'Selam to be 3.11 ± 0.05 km at the time of the flyby',
      },
      orbitPeriodDays: {
        value: Number((52.67 / 24).toFixed(7)),
        quote: 'thereby orbits Dinkinesh with a period of 52.67 hrs',
      },
      rotationPeriod: {
        value: Number((52.67 / 24).toFixed(7)) * 24,
        quote: 'thereby orbits Dinkinesh with a period of 52.67 hrs',
      },
    },
  },
  'margoti-2026-quaoar-shape': {
    quaoar: {
      radiusKm: {
        value: 1115.7 / 2,
        quote: 'equivalent radius of 557.8±4.7 km (diameter of 1115.7±',
      },
      massKg: {
        value: massFromDensity(1.663, 1115.7 / 2),
        quote: 'bulk density of 1.663 ± 0.127 g cm-3',
      },
      rotationPeriod: { value: 17.6792, quote: 'P = 17.6792-0.0186 +0.0214 h' },
      // L'angle entre ce pôle et la normale de l'orbite de la fiche.
      axialTilt: {
        value: 19.4 * D2R,
        quote: '0 = 259.6+00..67 550 0 = 55.1+00..11',
      },
    },
    weywot: {
      massKg: { value: 1.485e18, quote: WEYWOT_MASS },
      gravity: {
        value: gravityFromGM((1.485e18 * G_SI) / 1e9, 73),
        quote: WEYWOT_MASS,
      },
    },
  },
  'jaxa-2026-torifune': {
    torifune: {
      radiusKm: {
        value: 540 / 2 / 1000,
        quote:
          'Torifune is estimated to have a major axis of approximately 840 m, a minor axis of approximately 340 m, and an average diameter of 540 m.',
      },
    },
  },
  'popescu-2025-torifune': {
    torifune: {
      rotationPeriod: {
        value: 5.021516,
        quote: 'rotation period $P~=~5.021516\\pm0.000106$ h',
      },
      axialTilt: {
        value: 5 * D2R,
        quote:
          '$ε= 5^{\\circ} \\pm 3^{\\circ}$ which indicate a prograde rotation',
      },
    },
  },
  // LA TAILLE DES MONDES QUI ONT UN MODÈLE DE FORME (2026-12-27). `modelRadius` relit le modèle livré, à la précision de la fiche.
  'marchi-2026-donaldjohanson': {
    donaldjohanson: {
      radiusKm: {
        value: modelRadius('donaldjohanson', 2),
        quote:
          'with overall dimensions 8.8 kilometers (km) by 4.4 km by 3.1 km',
      },
    },
  },
  'pds-wild2-shape': {
    'wild-2': {
      radiusKm: {
        value: modelRadius('wild-2', 2),
        quote: 'This ellipsoid had the dimensions of 1.350 x 2.002x 2.607 km',
      },
    },
  },
  'pds-67p-shape': {
    'churyumov-gerasimenko': {
      radiusKm: {
        value: modelRadius('churyumov-gerasimenko', 3),
        quote: 'DSK SPC SHAP5, SPG SHAP4S, and RMOC MTP019 shape models',
      },
    },
  },
  'pds-stooke-shapes': {
    halley: {
      radiusKm: {
        value: modelRadius('halley', 2),
        quote:
          'This data set contains Philip Stooke shape models for 243 Ida, 253 Mathilde, 951 Gaspra, comet Halley',
      },
    },
  },
  'pds-tempel1-shape': {
    'tempel-1': {
      radiusKm: {
        value: 2.83,
        quote: 'Radius of eq. volume sphere: 2.83 +/- 0.1 km',
      },
    },
  },
  'porter-2026-arrokoth': {
    arrokoth: {
      radiusKm: {
        value: 19.896 / 2,
        quote:
          'Diameter of a Sphere of Equal Volume: 19.896 km 17.349 km 13.845 km',
      },
      rotationPeriod: {
        value: 15.4453,
        quote: 'Rotational Period 15.4453 hours',
      },
      axialTilt: {
        value: 100.39 * D2R,
        quote: 'Pole inclination to heliocentric orbit 100.39',
      },
    },
  },
  'vernazza-2020-hygiea': {
    hygiea: {
      radiusKm: {
        value: 217,
        quote: 'a volume equivalent radius of 217 (±7) km',
      },
      massKg: { value: 8.32e19, quote: HYGIEA_MASS },
      gravity: { value: gravityFromMass(8.32e19, 217), quote: HYGIEA_MASS },
      rotationPeriod: { value: 13.82559, quote: HYGIEA_SPIN },
      axialTilt: {
        // L'angle entre ce pôle, à 3 degrés près, et l'axe de l'orbite : arrondi au degré.
        value:
          Math.round(
            obliquityFromPole([319, -46], CELESTIAL_CONFIG.bodies.hygiea)
          ) * D2R,
        quote: HYGIEA_SPIN,
      },
    },
  },
  'farnham-thomas-2013-hartley2': {
    'hartley-2': {
      radiusKm: {
        value: 0.58,
        quote: 'Radius of eq. volume sphere: 0.58 +/- 0.018 km',
      },
    },
  },
  'richardson-2024-didymos': {
    didymos: {
      radiusKm: {
        value: 730 / 2 / 1000,
        quote:
          'Volume-Equivalent Diameter of Primaryb [m] 780 ± 30 730 ± 17 assumed unchanged',
      },
      massKg: { value: DIDYMOS_MASS_KG, quote: DIDYMOS_ORBIT },
      rotationPeriod: {
        value: 2.26,
        quote:
          'Primary Rotation Periodj [h] 2.2600 ± 0.0001 2.2600 ± 0.0001 2.260 ± 0.001',
      },
      gravity: {
        value: gravityFromMass(DIDYMOS_MASS_KG, 0.365),
        quote: DIDYMOS_ORBIT,
      },
    },
    dimorphos: {
      distanceAU: {
        value: 1.152 / KM_PER_AU,
        quote:
          'Mean Separation of Component Centerse [km] 1.20 ± 0.03 1.189 ± 0.017 1.152 ± 0.018',
      },
      radiusKm: {
        value: 150.0 / 2 / 1000,
        quote:
          'Volume-Equivalent Diameter of Secondaryc [m] 164 ± 18 150.0 ± 2.5 assumed unchanged',
      },
      orbitPeriodDays: {
        value: 11.3674 / 24,
        quote:
          'Mutual Orbital Periodh [h] 11.921629 ± 0.000003 11.921493 ± 0.000016 11.3674 ± 0.0004',
      },
    },
  },
  'nasa-dactyl': {
    dactyl: {
      radiusKm: {
        value: Number(Math.cbrt(0.8 * 0.7 * 0.6).toFixed(3)),
        quote:
          'The satellite is approximately egg-shaped, measuring about 1.2 x 1.4 x 1.6 kilometers',
      },
    },
  },
  'brown-2021-queta': {
    eurybates: {
      massKg: {
        value: 1.51e17,
        quote:
          'we derive a mass of Eurybates of $1.51\\pm0.03 \\times 10^{17}$ kg',
      },
      gravity: {
        value: gravityFromGM((1.51e17 * G_SI) / 1e9, 34.65),
        quote:
          'we derive a mass of Eurybates of $1.51\\pm0.03 \\times 10^{17}$ kg',
      },
    },
    queta: {
      distanceAU: {
        value: publishedOrbits.fixed.queta.elements.semiMajorAxisKm / KM_PER_AU,
        quote:
          'Queta orbits Eurybates with a semimajor axis of $2350\\pm11$ km at a period of $82.46\\pm0.06$ days and an eccentricity of $0.125\\pm0.009$',
      },
      orbitPeriodDays: {
        value: publishedOrbits.fixed.queta.siderealPeriodDays,
        quote:
          'Queta orbits Eurybates with a semimajor axis of $2350\\pm11$ km at a period of $82.46\\pm0.06$ days and an eccentricity of $0.125\\pm0.009$',
      },
    },
  },
  'mottola-2023-eurybates-orus': {
    eurybates: {
      radiusKm: {
        value: 69.3 / 2,
        quote: '77.5 71.3 61.8 1.09 1.15 69.3 ± 1.4',
      },
      rotationPeriod: {
        value: 8.7027283,
        quote:
          'Eurybates 8.7027283 ± 0.0000029 320, -60 7, -67 3, 5 150 158 2,448,765.0 65.418 229.156 992.79211 ± 0.00033',
      },
    },
    orus: {
      radiusKm: {
        value: 60.5 / 2,
        quote: '70.7 63.0 51.4 1.12 1.23 60.5 ± 0.9',
      },
      axialTilt: {
        value: 154 * D2R,
        quote:
          'Orus 13.486190 ± 0.000017 33, -59 54, -42 3, 5 149 154 2,455,116.0 60.854 17.413 640.65535 ± 0.00081',
      },
      rotationPeriod: {
        value: 13.48619,
        quote:
          'Orus 13.486190 ± 0.000017 33, -59 54, -42 3, 5 149 154 2,455,116.0 60.854 17.413 640.65535 ± 0.00081',
      },
    },
  },
  'mottola-2020-leucus': {
    leucus: {
      radiusKm: {
        value: 41 / 2,
        quote: 'diameter of the convex model is D = 41.0 ± 0.7 km',
      },
      axialTilt: { value: 10 * D2R, quote: LEUCUS_TABLE },
      rotationPeriod: { value: 445.683, quote: LEUCUS_TABLE },
    },
  },
  'buie-2015-patroclus': {
    patroclus: { radiusKm: { value: 113 / 2, quote: PATROCLUS_SIZES } },
    menoetius: { radiusKm: { value: 104 / 2, quote: PATROCLUS_SIZES } },
  },
  'grundy-2018-patroclus': {
    patroclus: {
      axialTilt: {
        // Les deux corps tournent autour du pôle de leur orbite mutuelle, publié à un degré près : l'angle se dit au degré.
        value:
          Math.round(
            angleBetween(
              PATROCLUS_ORBIT_POLE,
              orbitNormalOf('patroclus', CELESTIAL_CONFIG.bodies.patroclus)
                .normal
            ) / D2R
          ) * D2R,
        quote: '= 234.2 ± 1.2 degrees, and',
      },
    },
    menoetius: {
      distanceAU: {
        value: 688.5 / KM_PER_AU,
        quote: 'Semimajor axis (km) a 688.5 ± 4.7',
      },
      orbitPeriodDays: {
        value: 4.28268,
        quote: 'Period (days) P 4.282680 ± 0.000063',
      },
    },
  },
  'kiss-2016-nereid': {
    nereid: {
      rotationPeriod: {
        value: 11.594,
        quote: 'rotation period of P=11.594(+/-)0.017 h',
      },
    },
  },
};

const naif = snapshot.naifRotation as unknown as {
  kernel: string;
  systems: Record<string, NutationAngles>;
  bodies: Record<
    string,
    {
      naifId: number;
      system: number | null;
      /** Le noyau d'une mission, quand le noyau générique ne connaît pas ce corps. */
      kernel?: string;
      /** Le modèle de DAMIT d'où vient cette rotation, quand elle ne vient d'aucun noyau. */
      damitModel?: number;
      /** La taille mesurée avec ce modèle ; `null` pour une forme sans échelle. */
      damitDiameterKm?: { value: number; sigma: number } | null;
      /** L'article d'où viennent l'axe et la période, quand la forme vient du radar. */
      article?: string;
      rotation: {
        poleRaDeg: number[];
        poleDecDeg: number[];
        nutPrecRa: number[] | null;
        nutPrecDec: number[] | null;
        pmRateDegPerDay: number;
        /** Un noyau que son dégazage accélère : la dérive mesurée (`scripts/measured-spin.json`). */
        pmDrift?: number[][];
      } | null;
    }
  >;
};

/**
 * L'époque des éléments de repli des satellites : la MÊME pour tout le catalogue, et cette
 * unicité est vérifiée ici plutôt que recopiée. Elle sert aussi aux quatre lunes galiléennes,
 * qui n'ont pas d'éléments — astronomy-engine les place — pour que les vingt-trois obliquités
 * dérivées le soient toutes au même instant. Les lunes d'Hauméa n'en sont pas : Horizons ne les sert pas, leur époque est celle
 * de l'article qui les place (`publishedOrbit`), et leur obliquité n'est pas publiée.
 */
const fileOf = (
  JSON.parse(
    readFileSync(resolve('public/assets/ephemerides/manifest.json'), 'utf8')
  ) as {
    bodies: Record<
      string,
      {
        file: string;
        startJdTdb: number;
        stepDays: number;
        sampleCount: number;
      }
    >;
  }
).bodies;

/**
 * Période sidérale moyenne qu'un fichier parcourt, tour par tour : la longitude écliptique de chaque échantillon, dépliée. La période
 * attendue ne sert qu'à compter les tours sautés entre deux échantillons ; à deux pour cent près, elle ne change pas le résultat.
 */
function siderealPeriodOfFile(name: string, roughDays: number): number {
  const { file, stepDays, sampleCount } = fileOf[name]!;
  const samples = new Float64Array(
    readFileSync(resolve('public/assets/ephemerides', file)).buffer.slice(0)
  );
  const turnsPerStep = stepDays / roughDays;
  let turns = 0;
  let previous = 0;
  for (let i = 0; i < sampleCount; i++) {
    const longitude =
      Math.atan2(samples[6 * i + 1]!, samples[6 * i]!) / (2 * Math.PI);
    if (i > 0) {
      const slip = longitude - previous - turnsPerStep;
      turns += turnsPerStep + slip - Math.round(slip);
    }
    previous = longitude;
  }
  return ((sampleCount - 1) * stepDays) / turns;
}

const ORBIT_EPOCH = (() => {
  const epochs = new Set<number>();
  for (const { name, cfg } of bodies) {
    if (!cfg.relativeOrbitalElements || cfg.publishedOrbit) continue;
    const epoch = cfg.relativeOrbitalElements.epoch.getTime();
    const { startJdTdb, stepDays, sampleCount } = fileOf[name]!;
    const end = startJdTdb + (sampleCount - 1) * stepDays;
    // Un fichier qui s'arrête avant l'époque commune donne son dernier état (Daphnis, 2018) ; aucun pôle publié n'en dépend.
    if (Math.abs(epoch / 86_400_000 + 2_440_587.5 - end) < 1) {
      expect(cfg.realData?.axialTilt ?? 0, name).toBe(0);
      continue;
    }
    epochs.add(epoch);
  }
  if (epochs.size !== 1)
    throw new Error(
      `éléments de repli : ${epochs.size} époques différentes, la dérivation en suppose une`
    );
  return new Date([...epochs][0]);
})();

/**
 * Normale de l'orbite d'un corps, en écliptique, prise LÀ OÙ SON ORBITE EST DÉCRITE : les
 * éléments que sa fiche déclare, ou, quand elle n'en déclare pas parce qu'astronomy-engine
 * place le corps, astronomy-engine lui-même. C'est la seule entrée de la dérivation qui ne
 * vienne pas du noyau de NAIF.
 */
function orbitNormalOf(
  name: string,
  cfg: CelestialBodyConfig
): { normal: Vec3; epoch: Date } {
  const elements = cfg.relativeOrbitalElements ?? cfg.orbitalElements;
  if (elements)
    return {
      normal: orbitNormalFromElements(
        elements.inclinationRad,
        elements.ascendingNodeRad
      ),
      epoch: elements.epoch,
    };
  const moon = cfg.relativeEphemeris;
  if (moon?.kind !== 'jupiterMoon')
    throw new Error(`${name} : aucune orbite d'où tirer une normale`);
  const state = JupiterMoons(ORBIT_EPOCH)[moon.moon];
  return {
    normal: equatorialToEcliptic(
      orbitNormalFromPositions(
        [state.x, state.y, state.z],
        [state.x + state.vx, state.y + state.vy, state.z + state.vz]
      )
    ),
    epoch: ORBIT_EPOCH,
  };
}

/** Obliquité (degrés) entre un pôle RA/Dec J2000 et la normale d'une orbite écliptique (i, Ω). */
function obliquityFromPole(
  poleDeg: number[],
  cfg: CelestialBodyConfig
): number {
  const [ra, dec] = poleDeg.map((d) => d * D2R);
  const eps = (84381.448 / 3600) * D2R;
  const eq = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const ecl = [
    eq[0],
    Math.cos(eps) * eq[1] + Math.sin(eps) * eq[2],
    -Math.sin(eps) * eq[1] + Math.cos(eps) * eq[2],
  ];
  const el = cfg.orbitalElements!;
  const normal = [
    Math.sin(el.inclinationRad) * Math.sin(el.ascendingNodeRad),
    -Math.sin(el.inclinationRad) * Math.cos(el.ascendingNodeRad),
    Math.cos(el.inclinationRad),
  ];
  const dot = ecl.reduce((sum, v, k) => sum + v * normal[k], 0);
  return Math.acos(Math.max(-1, Math.min(1, dot))) * RAD_TO_DEG;
}

/**
 * Ce que la source dit pour ce champ, dans l'unité du catalogue (heures pour la rotation, radians
 * pour l'obliquité). Plusieurs valeurs possibles quand une fiche publie plusieurs définitions
 * (rayon moyen ou équatorial) : la valeur du catalogue doit correspondre à l'une d'elles, et le
 * test suivant exige alors une précision (`detail`) quand ce n'est pas la définition par défaut.
 */
/** La clé du message de précision d'une provenance (`detail.massFromDensity`), ou rien. */
const detailKey = (p: FactProvenance): string | undefined =>
  p.detail && 'message' in p.detail ? String(p.detail.message) : undefined;

/**
 * La densité SBDB d'un corps, en g/cm³, ou l'échec. La base change parfois d'unité sans le dire
 * (Dinkinesh : « 2400 », des kg/m³) : une densité hors de l'échelle d'un corps solide refuse.
 */
function sbdbDensity(
  row: (typeof sbdb)[string],
  fail: (why: string) => never
): { value: number; ref: string | null } {
  const density = row.densityGcm3 ?? fail('aucune densité publiée');
  if (!(density.value > 0.1 && density.value < 10))
    fail(`densité ${density.value} hors de l'échelle des g/cm³`);
  if (density.ref !== row.diameterKm?.ref)
    fail('densité et diamètre ne viennent pas de la même référence');
  return density;
}

function expected(
  name: string,
  cfg: CelestialBodyConfig,
  field: FactField,
  p: FactProvenance
): Expected {
  const fail = (why: string): never => {
    throw new Error(`${name}.${field} (${p.source}) : ${why}`);
  };
  switch (p.source) {
    // Le profil de la sonde Huygens (2026-10-28) : le point de surface écrit par
    // `pnpm atmosphere:generate`, lu ici dans le fichier LIVRÉ, première ligne à altitude 0.
    case 'pds-huygens-hasi': {
      if (field !== 'surfacePressureBar')
        fail('aucune règle de confrontation pour ce champ');
      const profile = JSON.parse(
        readFileSync(
          resolve(
            import.meta.dirname,
            `../../public/assets/atmosphere-profiles/${name}.json`
          ),
          'utf-8'
        )
      ) as { surface?: { pressureBar: number } };
      const surface = profile.surface;
      if (surface === undefined) return fail('profil sans point de surface');
      return { values: [surface.pressureBar], tolerance: 0 };
    }
    case 'nssdca-fact-sheets': {
      const sat = nssdcaSat[name];
      const sheet = nssdca[name];
      if (
        sat &&
        (field === 'distanceAU' ||
          field === 'orbitPeriodDays' ||
          field === 'rotationPeriod')
      ) {
        if (field === 'distanceAU')
          return {
            values: [sat.semiMajorAxisKm / KM_PER_AU],
            tolerance: MEASURED,
          };
        if (field === 'orbitPeriodDays')
          return { values: [sat.siderealOrbitDays], tolerance: MEASURED };
        if (sat.rotation !== 'S')
          fail('rotation non synchrone selon la source');
        return { values: [sat.siderealOrbitDays * 24], tolerance: MEASURED };
      }
      if (sat && field === 'radiusKm') {
        const radii = sat.radiiKm ?? fail('taille absente de la fiche');
        if (radii.length === 3 && detailKey(p) !== 'detail.volumetricRadius')
          fail('trois axes publiés : la fiche doit dire que le rayon en vient');
        return {
          values: [
            radii.length === 3
              ? Math.cbrt(radii[0]! * radii[1]! * radii[2]!)
              : radii[0]!,
          ],
          tolerance: 5e-3,
        };
      }
      // Les petites lunes de Pluton (2026-10-07) : leur rotation est lue dans le tableau « Other
      // Moons of Pluto » de la fiche de Pluton, leur seule source de rotation.
      const plutoMoon = (
        snapshot.nssdca as unknown as {
          plutoSmallMoons?: {
            bodies: Record<string, { rotationPeriodDays: number }>;
          };
        }
      ).plutoSmallMoons?.bodies[name];
      if (plutoMoon && field === 'rotationPeriod')
        return {
          values: [plutoMoon.rotationPeriodDays * 24],
          tolerance: MEASURED,
        };
      if (!sheet) fail('corps absent des fiches');
      if (ATMOSPHERE_FIELDS.has(field)) {
        const published = atmosphereOf(name, field);
        if (typeof published !== 'number')
          fail(
            'la source publie un INTERVALLE ou des BANDES, la fiche un nombre'
          );
        // L'incertitude absolue de la densité de surface (Mars : « ~0.016 +/- 0.006 kg/m3 ») est
        // celle de la source, ni plus ni moins : absente de la fiche, la valeur se lirait exacte.
        if (field === 'surfaceDensityKgM3') {
          const sigma = (
            snapshot.nssdca.bodies as unknown as Record<
              string,
              { atmosphere?: { surfaceDensitySigmaKgM3?: number } }
            >
          )[name]?.atmosphere?.surfaceDensitySigmaKgM3;
          if (cfg.realData?.sources?.[field]?.uncertainty !== sigma)
            fail(
              `incertitude ${cfg.realData?.sources?.[field]?.uncertainty} ≠ sigma publié ${sigma}`
            );
        }
        return { values: [published as number], tolerance: 0 };
      }
      switch (field) {
        case 'radiusKm':
          return {
            values: [sheet.volumetricMeanRadiusKm, sheet.equatorialRadiusKm]
              .filter((v) => v !== undefined)
              .map(num),
            tolerance: MEASURED,
          };
        case 'massKg':
          return {
            values: [
              sheet.mass1e24Kg !== undefined
                ? num(sheet.mass1e24Kg) * 1e24
                : num(sheet.mass1e21Kg) * 1e21,
            ],
            tolerance: MEASURED,
          };
        case 'gravity':
          return {
            values: [
              sheet.meanGravity,
              sheet.surfaceGravity,
              sheet.surfaceGravityEq,
            ]
              .filter((v) => v !== undefined)
              .map(num),
            tolerance: 0.006,
          };
        case 'meanTempC':
          if (sheet.effectiveTemperatureK !== undefined)
            return {
              values: [num(sheet.effectiveTemperatureK) - 273.15],
              tolerance: 1e-6,
            };
          return { values: [num(sheet.meanTemperatureC)], tolerance: 1e-6 };
        case 'distanceAU':
          return {
            values: [
              sheet.semiMajorAxisAU !== undefined
                ? num(sheet.semiMajorAxisAU)
                : (num(sheet.semiMajorAxis1e6Km) * 1e6) / KM_PER_AU,
            ],
            tolerance: MEASURED,
          };
        case 'orbitPeriodDays':
          return {
            values: [num(sheet.siderealOrbitDays)],
            tolerance: MEASURED,
          };
        case 'rotationPeriod':
          return {
            values: [
              sheet.siderealRotationHours !== undefined
                ? Math.abs(num(sheet.siderealRotationHours))
                : num(sheet.siderealRotationDays) * 24,
            ],
            tolerance: MEASURED,
          };
        case 'axialTilt':
          return { values: [num(sheet.obliquityDeg) * D2R], tolerance: 1e-6 };
        case 'moonCount':
          if (p.asOf !== sheet.updated)
            fail(`date ${p.asOf} ≠ mise à jour de la fiche ${sheet.updated}`);
          return { values: [num(sheet.moonCount)], tolerance: 0 };
      }
      break;
    }
    case 'jpl-ssd-satellite-physical-parameters': {
      const row = phys[name] ?? fail('satellite absent de la table');
      if (field === 'radiusKm') {
        if (p.uncertainty !== row.meanRadiusSigma) fail('incertitude ≠ table');
        return { values: [row.meanRadiusKm], tolerance: 1e-9 };
      }
      if (row.gmKm3s2 === null || row.gmKm3s2 === 0) fail('aucun GM publié');
      const gm = row.gmKm3s2!;
      if (field === 'massKg') {
        if (p.method !== 'derived') fail('la masse se DÉRIVE du GM');
        if (
          p.uncertainty !== undefined &&
          relativeError(p.uncertainty, massFromGM(row.gmSigma!)) > 1e-9
        )
          fail('incertitude ≠ table');
        return { values: [massFromGM(gm)], tolerance: 1e-9 };
      }
      if (field === 'gravity')
        return {
          values: [gravityFromGM(gm, row.meanRadiusKm)],
          tolerance: 1e-9,
        };
      break;
    }
    case 'jpl-ssd-satellite-mean-elements': {
      const row = elem[name] ?? fail('satellite absent de la table');
      if (field === 'distanceAU')
        return { values: [row.semiMajorAxisKm / KM_PER_AU], tolerance: 1e-9 };
      if (field === 'orbitPeriodDays')
        return { values: [row.periodDays], tolerance: MEASURED };
      break;
    }
    case 'nssdca-master-catalog': {
      const row = nssdcaMaster[name] ?? fail('sonde absente du relevé NSSDCA');
      if (p.citation !== `NSSDCA/COSPAR ${row.cosparId}`)
        fail(`citation « ${p.citation} » ≠ identifiant ${row.cosparId}`);
      if (field === 'massKg') {
        // Le champ « Mass » du catalogue n'a pas le même sens partout : quand la fiche elle-même
        // parle d'une masse au lancement, la valeur publiée doit le DIRE (`detail`).
        if (row.launchMassMentions.length > 0 && !p.detail)
          fail(
            'la page cite une masse au lancement différente : la fiche doit préciser ce qu’elle publie'
          );
        return { values: [row.massKg!], tolerance: 0 };
      }
      break;
    }
    case 'jpl-horizons-object-data': {
      const quote = horizonsQuote(name, p.citation);
      if (field === 'massKg') {
        // INTEGRAL : l'en-tête d'Horizons écrit sa masse en tonnes (2026-12-31).
        const tonnes = /(\d+(?:\.\d+)?) tonnes/.exec(quote);
        if (tonnes) return { values: [Number(tonnes[1]) * 1000], tolerance: 0 };
        const kg = /(\d[\d,]*(?:\.\d+)?)(?: kg|-kilogram)/.exec(quote);
        if (!kg) fail(`aucune masse en kg dans « ${quote} »`);
        return { values: [Number(kg![1].replace(',', ''))], tolerance: 0 };
      }
      break;
    }
    case 'jpl-sbdb': {
      // Un interstellaire n'est pas dans le relevé `sbdb` (diamètre, GM, rotation) : ses deux
      // faits sont traités d'abord, avant que l'absence de ligne ne fasse échouer.
      const row = sbdbInterstellar[name]
        ? ({} as (typeof sbdb)[string])
        : (sbdb[name] ?? fail('corps absent de la SBDB'));
      // Une référence VIDE à la source (la SBDB n'en cite aucune pour le diamètre de Gaspra ni
      // pour celui de Mathilde) veut dire : aucune citation dans la fiche. Le schéma refuse
      // une citation vide, et en écrire une inventée serait pire (2026-10-04).
      const cite = (ref: string | null | undefined): void => {
        const expected = ref ? ref : undefined;
        if (p.citation !== expected)
          fail(`citation « ${p.citation} » ≠ référence SBDB « ${ref} »`);
      };
      switch (field) {
        case 'eccentricity':
        case 'perihelionAU':
        case 'absoluteMagnitude': {
          const inter =
            sbdbInterstellar[name] ?? fail('objet absent du relevé SBDB');
          const reference = `orbit solution ${inter.solutionDate.slice(0, 10)}, ${inter.observationsUsed} observations`;
          if (p.citation !== reference)
            fail(`citation « ${p.citation} » ≠ solution « ${reference} »`);
          const published =
            inter[field] ??
            fail(`la SBDB ne publie pas ${field} pour cet objet`);
          if (p.uncertainty !== (published.sigma ?? undefined))
            fail(
              `incertitude ${p.uncertainty} ≠ sigma publié ${published.sigma}`
            );
          return { values: [published.value], tolerance: 1e-12 };
        }
        case 'radiusKm':
          cite(row.diameterKm?.ref);
          return { values: [row.diameterKm!.value / 2], tolerance: 1e-9 };
        case 'massKg': {
          if (detailKey(p) === 'detail.massFromDensity') {
            cite(sbdbDensity(row, fail).ref);
            return {
              values: [
                massFromDensity(
                  sbdbDensity(row, fail).value,
                  row.diameterKm!.value / 2
                ),
              ],
              tolerance: 1e-9,
            };
          }
          cite(row.gmKm3s2?.ref);
          const published = row.gmKm3s2?.notes?.match(
            /published mass of ([\d.e+]+) kg/
          )?.[1];
          return {
            values: [
              massFromGM(row.gmKm3s2!.value),
              ...(published ? [Number(published)] : []),
            ],
            tolerance: 1e-9,
          };
        }
        case 'gravity':
          if (detailKey(p) === 'detail.gravityFromMass') {
            cite(sbdbDensity(row, fail).ref);
            const radius = row.diameterKm!.value / 2;
            return {
              values: [
                gravityFromMass(
                  massFromDensity(sbdbDensity(row, fail).value, radius),
                  radius
                ),
              ],
              tolerance: 1e-9,
            };
          }
          cite(row.gmKm3s2?.ref);
          return {
            values: [
              gravityFromGM(row.gmKm3s2!.value, row.diameterKm!.value / 2),
            ],
            tolerance: 1e-9,
          };
        case 'rotationPeriod':
          cite(row.rotationHours?.ref);
          if (
            row.rotationHours?.notes?.includes('less than full coverage') &&
            !p.detail
          )
            fail(
              'la source signale une couverture incomplète : la fiche doit le dire (detail)'
            );
          return { values: [row.rotationHours!.value], tolerance: 1e-6 };
        case 'axialTilt':
          cite(row.pole?.ref);
          return {
            values: [obliquityFromPole(row.pole!.value, cfg) * D2R],
            tolerance: 0.06 * D2R,
            absolute: true,
          };
        case 'moonCount':
          // La SBDB ne date pas son compte de satellites : la date affichée est alors celle de
          // LA RÉPONSE qui le porte, jamais celle du dernier relevé (ligne 23.1).
          if (p.asOf !== row.retrieved)
            fail(`date ${p.asOf} ≠ lecture de la source ${row.retrieved}`);
          return { values: [row.confirmedSatellites], tolerance: 0 };
      }
      break;
    }
    case 'naif-lucy-pck':
    case 'naif-eurybates-pck':
    case 'naif-polymele-pck':
    case 'naif-rosetta-pck':
    case 'naif-new-horizons-pck':
    case 'naif-pck': {
      const entry = naif.bodies[name] ?? fail('corps absent du relevé NAIF');
      // Chaque noyau est une source : son adresse finit par le nom du fichier relevé.
      if (!FACT_SOURCES[p.source].url.endsWith(entry.kernel ?? naif.kernel))
        fail(`le noyau relevé est ${entry.kernel ?? naif.kernel}`);
      const reference = `${entry.kernel ?? naif.kernel}, BODY${entry.naifId}`;
      if (p.citation !== reference)
        fail(`citation « ${p.citation} » ≠ « ${reference} »`);
      if (field === 'rotationPeriod') {
        if (p.method !== 'derived') fail('la période se DÉRIVE du taux publié');
        const turn = entry.rotation ?? fail('le noyau ne publie aucun taux');
        // La fiche arrondit au centième d'heure.
        return {
          // Le signe est celui du pôle NORD céleste : les petites lunes d'Uranus tournent avec leur planète, et leur jour est positif.
          values: [
            (360 /
              (cfg.frame === 'parentRelative'
                ? Math.abs(turn.pmRateDegPerDay)
                : turn.pmRateDegPerDay)) *
              24,
          ],
          tolerance: 0.0051,
          absolute: true,
        };
      }
      if (field !== 'axialTilt') break;
      if (p.method !== 'derived') fail('l’obliquité se DÉRIVE du pôle publié');
      const rotation =
        entry.rotation ?? fail('le noyau ne publie aucun pôle pour ce corps');
      const { normal, epoch } = orbitNormalOf(name, cfg);
      const spin = equatorialToEcliptic(
        spinAngularMomentum(
          {
            ...rotation,
            nutPrecRa: rotation.nutPrecRa ?? undefined,
            nutPrecDec: rotation.nutPrecDec ?? undefined,
          },
          naif.systems[String(entry.system)] ?? [],
          centuriesFromJ2000(epoch)
        )
      );
      // Tolérance ABSOLUE de 0,0051° : la fiche publie l'obliquité arrondie au centième de
      // degré, et un arrondi au centième s'écarte au plus de 0,005. Ce n'est pas la précision
      // de la MESURE (le rapport de l'UAI s'attribue 0,1°), c'est celle de la RECOPIE.
      return {
        values: [angleBetween(spin, normal)],
        tolerance: 0.0051 * D2R,
        absolute: true,
      };
    }
    case 'damit': {
      // Le modèle de rotation publié avec le modèle de forme que la scène dessine.
      const { damitModel, damitDiameterKm, rotation } =
        naif.bodies[name] ?? fail('corps absent du relevé DAMIT');
      if (!p.citation?.startsWith(`DAMIT ${damitModel}, `))
        fail('un autre modèle');
      if (field === 'radiusKm')
        return { values: [damitDiameterKm!.value / 2], tolerance: 1e-9 };
      if (field === 'rotationPeriod')
        return {
          values: [(360 / rotation!.pmRateDegPerDay) * 24],
          tolerance: 0.000005,
          absolute: true,
        };
      if (field !== 'axialTilt') break;
      const spin = equatorialToEcliptic(
        spinAngularMomentum(
          { ...rotation!, nutPrecRa: undefined, nutPrecDec: undefined },
          [],
          0
        )
      );
      return {
        values: [angleBetween(spin, orbitNormalOf(name, cfg).normal)],
        tolerance: 0.051 * D2R,
        absolute: true,
      };
    }
    // Moshup : la forme du radar, l'axe et la période de l'article que le relevé des rotations nomme.
    case 'scheirich-2019-moshup': {
      const { article, rotation } =
        naif.bodies[name] ?? fail('corps absent du relevé');
      if (article !== p.source) fail('un autre article');
      if (field === 'rotationPeriod')
        return {
          values: [(360 / rotation!.pmRateDegPerDay) * 24],
          tolerance: 0.00005,
          absolute: true,
        };
      if (field !== 'axialTilt') break;
      const spin = equatorialToEcliptic(
        spinAngularMomentum(
          { ...rotation!, nutPrecRa: undefined, nutPrecDec: undefined },
          [],
          0
        )
      );
      return {
        values: [angleBetween(spin, orbitNormalOf(name, cfg).normal)],
        tolerance: 0.051 * D2R,
        absolute: true,
      };
    }
    case 'esa-67p-attitude': {
      // La dernière vitesse que l'ESOC a mesurée : le mouvement uniforme du noyau, plus la dérive au dernier nœud.
      const { pmRateDegPerDay, pmDrift } = naif.bodies[name]!.rotation!;
      const file = FACT_SOURCES[p.source].url.split('/').pop();
      if (p.citation !== `${file}, 67P/C-G_CK`) fail('un autre fichier');
      const { attitude } = measuredSpin['churyumov-gerasimenko'];
      if (!Object.keys(attitude).at(-1)!.endsWith(file!))
        fail('ce n’est pas le dernier fichier lu');
      if (field !== 'rotationPeriod') break;
      const turn = (rate: number) => (360 / (pmRateDegPerDay + rate)) * 24;
      // Les deux nombres que la fiche écrit en toutes lettres.
      expect(turn(pmDrift![0]![2]!).toFixed(2)).toBe('12.40');
      expect(
        Math.round(60 * (turn(pmDrift![0]![2]!) - turn(pmDrift!.at(-1)![2]!)))
      ).toBe(21);
      return {
        values: [turn(pmDrift!.at(-1)![2]!)],
        tolerance: 0.0005,
        absolute: true,
      };
    }
    case 'nasa-science-bodies': {
      const row =
        nasaScience[name] ?? fail('corps absent du relevé NASA Science');
      if (p.citation !== row.url)
        fail(`citation « ${p.citation} » ≠ page « ${row.url} »`);
      if (field !== 'meanTempC') break;
      // Plusieurs valeurs dans la phrase relevée veulent dire une PLAGE : la page ne publie
      // alors pas de moyenne, et la fiche n'a pas le droit d'en afficher une.
      if (row.celsius.length !== 1)
        fail('la page publie une plage, pas une moyenne');
      return { values: [row.celsius[0]], tolerance: 0 };
    }
    case 'jpl-horizons': {
      // Une lune dont aucune table ne suit la période : la moyenne sidérale de SON fichier, recomptée tour par tour.
      if (cfg.frame === 'parentRelative' && field === 'orbitPeriodDays')
        return {
          values: [siderealPeriodOfFile(name, cfg.realData!.orbitPeriodDays!)],
          tolerance: 2e-5,
        };
      const el = cfg.orbitalElements ?? fail('pas d’éléments orbitaux');
      if (field === 'distanceAU')
        return { values: [el.semiMajorAxisAU], tolerance: 1e-12 };
      if (field === 'orbitPeriodDays') {
        // Troisième loi de Kepler ; barycentrique : même μ que la propagation (planètes incluses).
        const days =
          (365.256 * Math.pow(el.semiMajorAxisAU, 1.5)) /
          (el.barycentric ? Math.sqrt(1 + PLANETS_TO_SUN_MASS_RATIO) : 1);
        return { values: [days], tolerance: 1e-9 };
      }
      break;
    }
    default: {
      if (p.source.startsWith('nasa-science-')) {
        const planet = p.source
          .replace('nasa-science-', '')
          .replace('-moons', '');
        const row = (
          snapshot.nasaMoonCounts as Record<
            string,
            { moonCount: number; asOf: string | null; retrieved: string }
          >
        )[planet];
        if (planet !== name) fail('page d’une autre planète');
        // La page dit « as of August 2026 », ou elle ne dit rien : dans ce second cas la date
        // affichée est celle où CETTE page a été lue. C'est arrivé à Jupiter le 2026-09-28,
        // dont la page a perdu sa mention.
        const asOf = row.asOf ?? row.retrieved;
        if (p.asOf !== asOf) fail(`date ${p.asOf} ≠ date de la source ${asOf}`);
        return { values: [row.moonCount], tolerance: 0 };
      }
      const article = ARTICLE_VALUES[p.source]?.[name]?.[field];
      if (article) {
        const verified = (
          snapshot.articles as Record<string, { verifiedQuotes: string[] }>
        )[p.source];
        if (!verified?.verifiedQuotes.includes(article.quote))
          fail(`citation non vérifiée dans la source : ${article.quote}`);
        return { values: [article.value], tolerance: 1e-9 };
      }
    }
  }
  return fail('aucune règle de confrontation pour ce champ');
}

describe('faits affichés : confrontés à leur source', () => {
  const cases: [
    string,
    string,
    CelestialBodyConfig,
    FactField,
    FactProvenance,
  ][] = [];
  for (const { name, cfg } of bodies)
    for (const [field, provenance] of Object.entries(
      cfg.realData?.sources ?? {}
    )) {
      // Les faits DATÉS ont leur propre confrontation, juste en dessous : une date ne se
      // compare pas à une tolérance relative.
      if (DATE_FACTS.has(field as FactField)) continue;
      if (NAME_FACTS.has(field as FactField)) continue;
      cases.push([
        `${name}.${field}`,
        name,
        cfg,
        field as FactField,
        provenance,
      ]);
    }

  it('confronte un nombre substantiel de faits', () => {
    expect(cases.length).toBeGreaterThan(300);
  });

  it.each(cases)('%s', (_label, name, cfg, field, provenance) => {
    const factual = factValue(cfg, field)!;
    // Un INTERVALLE publié (lot 51) : ses deux bornes sont celles de la source, exactement, et
    // seule la fiche du NSSDCA en publie aujourd'hui.
    // Deux maxima par bande de latitude (les vents de Jupiter et de Saturne) : les trois nombres
    // de la source, exactement.
    if (factual.kind === 'latitudeBands') {
      expect(provenance.source, `${name}.${field}`).toBe('nssdca-fact-sheets');
      const { kind: _kind, ...bands } = factual;
      expect(bands, `${name}.${field}`).toEqual(atmosphereOf(name, field));
      return;
    }
    if (factual.kind === 'range') {
      expect(provenance.source, `${name}.${field}`).toBe('nssdca-fact-sheets');
      expect([factual.min, factual.max], `${name}.${field}`).toEqual(
        atmosphereOf(name, field)
      );
      return;
    }
    // Cette confrontation-ci est NUMÉRIQUE ; les faits datés ont la leur, plus bas.
    if (factual.kind !== 'number')
      throw new Error(
        `${name}.${field} : fait daté dans la confrontation numérique`
      );
    const value = factual.value;
    const { values, tolerance, absolute } = expected(
      name,
      cfg,
      field,
      provenance
    );
    const errors = values.map((v) =>
      absolute ? Math.abs(value - v) : relativeError(value, v)
    );
    const best = Math.min(...errors);
    expect(
      best,
      `${name}.${field} = ${value}, source ${provenance.source} : ${values.join(' ou ')}`
    ).toBeLessThanOrEqual(tolerance === 0 ? 0 : tolerance);
    // Une définition autre que la première (rayon équatorial plutôt que moyen) doit se dire.
    if (errors[0] > tolerance && !provenance.detail)
      throw new Error(
        `${name}.${field} : valeur conforme à une définition secondaire sans « detail »`
      );
  });
});

/**
 * FAITS DATÉS. Une date de lancement ou une première observation ne se compare pas avec une
 * tolérance : c'est la date de la source, ou ce n'en est pas une. Le relevé porte l'identifiant
 * COSPAR ou la solution d'orbite, et la fiche doit citer exactement celui-là : c'est ce qui
 * rend la valeur retrouvable par un lecteur, puisque le registre ne porte qu'une URL de base.
 */
describe('faits datés : confrontés à leur source', () => {
  const cases: [string, string, CelestialBodyConfig, FactField][] = [];
  for (const { name, cfg } of bodies)
    for (const field of DATE_FACTS)
      if (cfg.realData?.sources?.[field])
        cases.push([`${name}.${field}`, name, cfg, field]);

  it('couvre chaque sonde et chaque interstellaire', () => {
    expect(cases.length).toBe(
      SPACECRAFT_MISSIONS.length +
        [...NAVIGABLE_TARGETS.values()].filter((t) => t.kind === 'interstellar')
          .length
    );
  });

  it.each(cases)('%s', (_label, name, cfg, field) => {
    const factual = factValue(cfg, field)!;
    expect(factual.kind, `${name}.${field}`).toBe('date');
    const iso = factual.kind === 'date' ? factual.iso : '';
    const provenance = cfg.realData!.sources![field]!;
    if (
      field === 'launchDate' &&
      provenance.source === 'jpl-horizons-object-data'
    ) {
      const quote = horizonsQuote(name, provenance.citation);
      expect(quotedDate(quote, iso), `${name}.launchDate`).toBe(iso);
      return;
    }
    if (field === 'launchDate' && AGENCY_LAUNCHES.has(provenance.source)) {
      const quote = agencyQuote(provenance);
      expect(quotedDate(quote, iso), `${name}.launchDate`).toBe(iso);
      return;
    }
    if (field === 'launchDate') {
      const row = nssdcaMaster[name];
      expect(row, `${name} absente du relevé NSSDCA`).toBeDefined();
      expect(provenance.source).toBe('nssdca-master-catalog');
      expect(provenance.citation).toBe(`NSSDCA/COSPAR ${row.cosparId}`);
      expect(iso, `${name}.launchDate`).toBe(row.launchDate);
      return;
    }
    const row = sbdbInterstellar[name];
    expect(row, `${name} absent du relevé SBDB`).toBeDefined();
    expect(provenance.source).toBe('jpl-sbdb');
    expect(iso, `${name}.firstObservation`).toBe(row.firstObservation);
  });

  it('cite la couverture Horizons qui commence après le lancement publié', () => {
    // Deux chemins indépendants pour la même date : le relevé NSSDCA d'un côté, la borne basse
    // du manifeste d'éphémérides de l'autre. Une erreur d'identifiant COSPAR ferait diverger
    // les deux, même si la page lue existait bel et bien.
    for (const mission of SPACECRAFT_MISSIONS) {
      const row = nssdcaMaster[mission.name];
      if (row) {
        expect(mission.launchDate, mission.name).toBe(row.launchDate);
        continue;
      }
      // Sans fiche au Master Catalog, la date se lit dans l'en-tête Horizons, qui doit être là.
      expect(horizonsObject[mission.name], mission.name).toBeDefined();
    }
  });
});

/**
 * FAITS NOMMÉS. Un lanceur ou un site de lancement est la chaîne que la source écrit, recopiée
 * à l'identique : c'est la seule raison pour laquelle `FactValue` admet un nom (voir
 * `core/bodyFacts.ts`). Aucune tolérance, aucune normalisation, pas même de la casse : une
 * chaîne réécrite par nous, traduite ou « corrigée », doit échouer ici.
 */
describe('faits nommés : recopiés de leur source', () => {
  const cases: [string, string, CelestialBodyConfig, FactField][] = [];
  for (const { name, cfg } of bodies)
    for (const field of NAME_FACTS)
      if (cfg.realData?.sources?.[field])
        cases.push([`${name}.${field}`, name, cfg, field]);

  it('couvre le lanceur et le site de chaque sonde', () => {
    // Un lanceur ou un site que sa source ne nomme pas est DÉCLARÉ non publié, avec sa raison, et compte pour vu.
    const unpublished = SPACECRAFT_MISSIONS.flatMap(({ name }) => {
      const { facts } = JSON.parse(
        readFileSync(resolve(`src/registry/spacecraft/${name}.json`), 'utf8')
      ) as { facts: Record<string, { published?: false }> };
      return [...NAME_FACTS].filter(
        (field) => facts[field]?.published === false
      );
    });
    expect(cases.length + unpublished.length).toBe(
      2 * SPACECRAFT_MISSIONS.length
    );
  });

  it.each(cases)('%s', (_label, name, cfg, field) => {
    const factual = factValue(cfg, field)!;
    expect(factual.kind, `${name}.${field}`).toBe('name');
    const text = factual.kind === 'name' ? factual.text : '';
    const provenance = cfg.realData!.sources![field]!;
    if (provenance.source === 'jpl-horizons-object-data') {
      // La chaîne affichée est dans la phrase citée, telle quelle, casse comprise.
      expect(horizonsQuote(name, provenance.citation)).toContain(text);
      return;
    }
    if (AGENCY_LAUNCHES.has(provenance.source)) {
      expect(agencyQuote(provenance)).toContain(text);
      return;
    }
    const row = nssdcaMaster[name];
    expect(row, `${name} absente du relevé NSSDCA`).toBeDefined();
    expect(provenance.source).toBe('nssdca-master-catalog');
    expect(provenance.citation).toBe(`NSSDCA/COSPAR ${row.cosparId}`);
    expect(text, `${name}.${field}`).toBe(
      field === 'launchVehicle' ? row.launchVehicle : row.launchSite
    );
  });
});

/**
 * SOLUTION ÉPINGLÉE. Quand la SBDB remplace une solution complète par une solution temporaire,
 * le relevé garde l'ancienne et écrit ce que la source sert (`pinned`). Deux choses se tiennent :
 * la solution gardée est bien celle que la fiche du registre cite, et ce que la source sert est
 * déclaré temporaire. Sans la seconde, une vraie nouvelle solution serait ignorée en silence.
 */
describe('solution SBDB épinglée', () => {
  it('garde la solution que la fiche cite, face à une solution temporaire', () => {
    const pinned = Object.entries(sbdbInterstellar).filter(
      ([, row]) => 'pinned' in row
    );
    expect(pinned.map(([name]) => name)).toEqual(['atlas']);
    for (const [name, row] of pinned) {
      const kept = row as unknown as {
        solutionDate: string;
        pinned: { liveSeen: { comment: string; solutionDate: string } };
      };
      const cfg = bodies.find((b) => b.name === name)!.cfg;
      expect(cfg.realData?.sources?.eccentricity?.citation, name).toContain(
        `orbit solution ${kept.solutionDate.slice(0, 10)}`
      );
      expect(kept.pinned.liveSeen.comment, name).toMatch(/temporary/i);
      expect(kept.pinned.liveSeen.solutionDate, name).not.toBe(
        kept.solutionDate
      );
    }
  });
});

/**
 * MAGNITUDE ABSOLUE. La raison affichée pour les deux comètes AFFIRME quelque chose de la
 * source : qu'elle ne publie pas H, et qu'elle publie M1 à la place. Les deux moitiés sont
 * confrontées au relevé, et dans l'autre sens aussi : un objet pour lequel la SBDB publie H
 * doit l'afficher, pas une raison.
 */
describe('magnitude absolue des interstellaires : H affichée, ou la raison vérifiée', () => {
  const interstellar = bodies.filter(({ cfg }) => cfg.kind === 'interstellar');

  it('couvre les trois interstellaires', () => {
    expect(interstellar.length).toBe(3);
  });

  it.each(interstellar.map(({ name, cfg }) => [name, cfg] as const))(
    '%s',
    (name, cfg) => {
      const row = sbdbInterstellar[name];
      expect(row, `${name} absent du relevé SBDB`).toBeDefined();
      const reason = cfg.realData?.unknown?.absoluteMagnitude;
      if (row.absoluteMagnitude) {
        expect(reason, `${name} : la SBDB publie H`).toBeUndefined();
        expect(cfg.realData?.sources?.absoluteMagnitude?.source).toBe(
          'jpl-sbdb'
        );
        return;
      }
      expect(reason, `${name} : ni H ni raison`).toBeDefined();
      expect(reason!.unsourced).toBeUndefined();
      expect(row.cometTotalMagnitude, `${name} : la raison cite M1`).not.toBe(
        null
      );
      expect(
        isLocalizedText(reason!),
        `${name} : raison propre à la fiche`
      ).toBe(true);
      if (!isLocalizedText(reason!))
        throw new Error(`${name} : raison par clé, pas un texte de fiche`);
      expect(reason.en).toMatch(/\bM1\b/);
      expect(reason.fr).toMatch(/\bM1\b/);
    }
  );
});

/**
 * RAISONS CONFRONTÉES À LEUR SOURCE. Une valeur citée sans source ne vaut rien, et le lot 4 l'a
 * réglé ; une RAISON qui parle d'une source et que personne ne vérifie est exactement le même
 * défaut, une phrase de plus. « La base des petits corps ne publie pas de température » est une
 * affirmation sur une source : elle se vérifie contre le relevé de cette source.
 *
 * Ces gardes tiennent les quatre-vingt-huit raisons rédigées du catalogue, dont les soixante-trois
 * du lot 23, dans les deux sens : un
 * corps dont la source publie la grandeur ne peut PAS écrire qu'elle ne la publie pas, et un
 * corps dont elle ne la publie pas doit l'écrire plutôt que de laisser un champ muet.
 */
describe('raisons rédigées : confrontées à leur source', () => {
  const reasonOf = (cfg: CelestialBodyConfig, field: FactField) =>
    cfg.realData?.unknown?.[field];
  const written = (field: FactField) =>
    bodies.filter(({ cfg }) => {
      const reason = reasonOf(cfg, field);
      return reason !== undefined && reason.unsourced !== true;
    });
  const sbdbPhysical = snapshot.sbdb as Record<
    string,
    { physicalParameterNames: string[] }
  >;
  const nasaBodies = snapshot.nasaScienceBodies as Record<
    string,
    { url: string; sentence: string; celsius: number[] }
  >;
  const jplColumns = snapshot.jplSatellites.physicalParameters
    .columns as string[];

  it('aucune température que nous tenons n’est passée sous silence', () => {
    // Le sens qui compte : une raison ne peut pas dire « personne ne publie » d'un chiffre qui
    // est dans un de nos relevés. La garde regarde les quatre relevés qui pourraient en porter.
    const held: string[] = [];
    for (const { name } of written('meanTempC')) {
      if (
        nssdcaSat[name] &&
        (nssdcaSat[name] as { publishesTemperature?: boolean })
          .publishesTemperature
      )
        held.push(`${name} : fiche NSSDCA des satellites`);
      if (nssdca[name]?.meanTemperatureC !== undefined)
        held.push(`${name} : fiche NSSDCA`);
      if (
        sbdbPhysical[name]?.physicalParameterNames.some((parameter) =>
          /temp/i.test(parameter)
        )
      )
        held.push(`${name} : paramètres physiques SBDB`);
      if (nasaBodies[name]?.celsius.length === 1)
        held.push(`${name} : page NASA Science`);
    }
    expect(held).toEqual([]);
  });

  it('une raison qui refuse une plage en cite les bornes', () => {
    // L'autre sens : quand la page de la NASA publie plusieurs températures, la fiche n'a pas le
    // droit de les taire. Elle dit que c'est une plage, et elle l'écrit avec ses nombres.
    for (const [name, row] of Object.entries(nasaBodies)) {
      if (row.celsius.length === 1) continue;
      const cfg = bodies.find((b) => b.name === name)?.cfg;
      const reason = reasonOf(cfg!, 'meanTempC');
      expect(reason, `${name} : plage publiée, aucune raison`).toBeDefined();
      if (!isLocalizedText(reason!))
        throw new Error(`${name} : raison par clé`);
      for (const value of row.celsius)
        for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const)
          expect(
            reason[locale],
            `${name}.${locale} ne cite pas ${value}`
          ).toContain(String(value));
    }
  });

  it('l’obliquité manque exactement là où ni le noyau ni un article ne publient de pôle', () => {
    // La raison affirme que TOUTES les autres lunes affichées ici ont un axe publié. C'est une
    // affirmation sur le catalogue entier, donc elle se vérifie sur le catalogue entier.
    for (const [name, entry] of Object.entries(naif.bodies)) {
      const cfg = bodies.find((b) => b.name === name)?.cfg;
      if (!cfg) continue;
      const status = bodyFact(cfg, 'axialTilt').status;
      // DART a changé la rotation de Dimorphos : le pôle de son noyau, droit sur l'orbite, ne vaut que pour avant.
      if (name === 'dimorphos') {
        const { poleRaDeg, poleDecDeg } = entry.rotation!;
        const [ra, dec] = [poleRaDeg[0]! * D2R, poleDecDeg[0]! * D2R];
        const pole = equatorialToEcliptic([
          Math.cos(dec) * Math.cos(ra),
          Math.cos(dec) * Math.sin(ra),
          Math.sin(dec),
        ]);
        expect(
          angleBetween(pole, orbitNormalOf(name, cfg).normal) / D2R
        ).toBeLessThan(1);
        expect(status).toBe('unknown');
        expect(reasonOf(cfg, 'axialTilt')?.unsourced).toBeUndefined();
        continue;
      }
      // Les petites lunes de Pluton : New Horizons a mesuré leur axe, absent du noyau.
      if (entry.rotation || ARTICLE_SHAPES.get(name)?.imaged)
        expect(status, `${name} : pôle publié mais aucune obliquité`).toBe(
          'value'
        );
      else {
        expect(status, `${name} : aucun pôle, aucune raison`).toBe('unknown');
        expect(reasonOf(cfg, 'axialTilt')?.unsourced).toBeUndefined();
      }
    }
  });

  it('une obliquité refusée à un petit corps est une absence de pôle à la SBDB', () => {
    for (const { name } of written('axialTilt')) {
      // Les lunes d'Hauméa ne sont ni au noyau ni à la SBDB : leur raison cite les articles (test suivant et `articleShapes`).
      if (naif.bodies[name] || DWARF_MOONS.has(name)) continue;
      const row = sbdb[name];
      expect(row, `${name} : ni noyau NAIF ni relevé SBDB`).toBeDefined();
      expect(row.pole, `${name} : la SBDB publie un pôle`).toBeNull();
    }
  });

  it('une masse ou une gravité refusée est une absence de GM chez celui qui la publierait', () => {
    for (const field of ['massKg', 'gravity'] as const)
      for (const { name } of written(field)) {
        if (phys[name]) {
          const { gmKm3s2, gmSigma } = phys[name];
          // Une incertitude plus grande que la valeur n'est pas une mesure (Adrastée).
          expect(
            gmKm3s2 && !(gmSigma! >= gmKm3s2),
            `${name} : JPL publie un GM`
          ).toBeFalsy();
          continue;
        }
        if (!sbdb[name]) continue;
        // Orcus publie sa masse (masse du système) et refuse sa gravité, faute de rayon : le
        // GM n'est pas le sujet de cette raison-là.
        if (
          bodyFact(bodies.find((b) => b.name === name)!.cfg, 'massKg')
            .status === 'value'
        )
          continue;
        expect(sbdb[name].gmKm3s2, `${name} : la SBDB publie un GM`).toBeNull();
        // Ni une densité qui, avec le diamètre de la même référence, DONNE la masse : la
        // fiche de Didymos la refusait « faute de GM » alors que la base publie les deux
        // (2026-10-04).
        const density = sbdb[name].densityGcm3;
        expect(
          density !== null &&
            density.value > 0.1 &&
            density.value < 10 &&
            density.ref === sbdb[name].diameterKm?.ref,
          `${name} : la SBDB publie densité et diamètre, la masse se dérive`
        ).toBe(false);
      }
  });

  it('une rotation refusée est une colonne vide chez celui qui la publierait', () => {
    for (const { name } of written('rotationPeriod')) {
      if (nssdcaSat[name]) {
        const reason = bodies.find((b) => b.name === name)!.cfg.realData!
          .unknown!.rotationPeriod!;
        // « S » = synchrone, donc une période publiée : la fiche ne pourrait pas la refuser.
        // « C » = chaotique, et une raison qui invoque le chaos doit le tenir de la fiche.
        expect(
          nssdcaSat[name].rotation,
          `${name} : la fiche NSSDCA publie une rotation`
        ).not.toBe('S');
        if (
          isLocalizedText(reason) &&
          /chaotic|chaotique|caótica|caotic/i.test(reason.en + reason.fr)
        )
          expect(nssdcaSat[name].rotation, `${name} : chaos non publié`).toBe(
            'C'
          );
        continue;
      }
      if (sbdb[name]) {
        if (name === 'toutatis') {
          // Il culbute : la SBDB range sous « rotation » la plus longue de ses deux périodes, 7,4 jours dans l'article qui les sépare.
          expect(
            snapshot.articles['jpl-radar-toutatis'].verifiedQuotes
          ).toContain('rotation about the long axis) and 7.4 days');
          expect(sbdb[name].rotationHours!.value / 24).toBeCloseTo(7.4, 0);
          continue;
        }
        expect(
          sbdb[name].rotationHours,
          `${name} : la SBDB publie une rotation`
        ).toBeNull();
        continue;
      }
      // Les quatre petites lunes de Pluton n'ont ni fiche NSSDCA ni entrée SBDB : leurs chiffres
      // viennent de la table de JPL, dont la raison dit qu'elle n'a pas de colonne de rotation.
      expect(
        jplColumns.some((column) => /rotation/i.test(column)),
        `${name} : la table JPL a une colonne de rotation`
      ).toBe(false);
    }
  });

  it('les colonnes de la table JPL ne portent aucune température', () => {
    expect(jplColumns.some((column) => /temp/i.test(column))).toBe(false);
    expect(jplColumns.length).toBeGreaterThan(4);
  });

  it('l’inclinaison de Quaoar est celle du pôle que l’article ajuste', () => {
    const { cfg } = bodies.find((b) => b.name === 'quaoar')!;
    const { poleRaDeg, poleDecDeg } =
      snapshot.articles['margoti-2026-quaoar-shape'].shapeOf[0]!.rotation;
    expect(
      obliquityFromPole([...poleRaDeg, ...poleDecDeg], cfg) -
        cfg.realData!.axialTilt! / D2R
    ).toBeCloseTo(0, 1);
  });

  it('une description ne contredit pas les faits de sa fiche', () => {
    // Relu le 2026-12-26 : cinq descriptions disaient autre chose que les chiffres affichés au-dessus d'elles.
    const cfgOf = (name: string) => bodies.find((b) => b.name === name)!.cfg;
    const says = (name: string, value: string) => {
      const text = cfgOf(name).realData!.description!;
      expect(text.en, name).toContain(value);
      for (const locale of ['fr', 'es', 'pt-BR'] as const)
        expect(text[locale], `${name}.${locale}`).toContain(
          value.replace('.', ',')
        );
    };
    for (const name of ['styx', 'nix', 'kerberos']) {
      const { rotationSpeed, realData } = cfgOf(name);
      const days = (2 * Math.PI) / Math.abs(rotationSpeed) / 86_400;
      says(name, days.toFixed(2));
      expect(realData!.description!.en, name).toContain('New Horizons');
    }
    const massOf = (name: string) => cfgOf(name).realData!.massKg!;
    const planets = bodies
      .filter(({ cfg }) => cfg.kind === 'planet')
      .reduce((sum, { name }) => sum + massOf(name), 0);
    const share = massOf('sun') / (massOf('sun') + planets);
    expect(Math.abs(share * 100 - 99.86)).toBeLessThan(0.01);
    says('sun', '99.86');
    const farthest = (name: string) => {
      const o = cfgOf(name).orbitalElements!;
      return o.semiMajorAxisAU * (1 + o.eccentricity);
    };
    expect(farthest('eris') / farthest('pluto')).toBeCloseTo(2, 1);
  });

  it('une raison qui cite un article en cite les nombres vérifiés', () => {
    // Une fiche qui refuse un chiffre DIT ce que la mesure a donné. Ces nombres sont
    // ceux des citations que `facts:snapshot` a retrouvées mot pour mot dans l'article.
    const quoted = (id: string) =>
      (snapshot.articles as Record<string, { verifiedQuotes: string[] }>)[
        id
      ].verifiedQuotes.join(' ');
    const cases: [string, FactField, string, string[]][] = [
      ['haumea', 'gravity', 'dunham-2019-haumea', ['1050', '840', '537']],
      [
        'quaoar',
        'gravity',
        'margoti-2026-quaoar-shape',
        ['620.7', '546.5', '511.5'],
      ],
      ['namaka', 'radiusKm', 'rommel-2025-namaka', ['83', '2']],
      ['namaka', 'radiusKm', 'proudfoot-2024-haumea', ['75']],
      ['dysnomia', 'massKg', 'brown-butler-2023', ['1.4']],
      ['makemake', 'massKg', 'bamberger-2025-mk2', ['2.69', '2.1']],
      ['mk2', 'radiusKm', 'parker-2016-mk2', ['175', '4']],
      ['xiangliu', 'radiusKm', 'kiss-2019-gonggong', ['100']],
      ['queta', 'radiusKm', 'noll-2020-queta', ['1.2', '0.4']],
    ];
    for (const [name, field, article, numbers] of cases) {
      const cfg = bodies.find((b) => b.name === name)!.cfg;
      const reason = reasonOf(cfg, field);
      expect(reason, `${name}.${field}`).toBeDefined();
      const source = quoted(article).replace(/[,\s]/g, '');
      if (!isLocalizedText(reason!))
        throw new Error(`${name} : raison par clé`);
      for (const value of numbers) {
        expect(source, `${article} ne porte pas ${value}`).toContain(value);
        for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const)
          expect(
            reason[locale],
            `${name}.${field}.${locale} ne cite pas ${value}`
          ).toContain(locale === 'en' ? value : value.replace('.', ','));
      }
    }
  });
});

it('Didymos : la masse tirée de l’orbite de sa lune tient dans celle que la même table publie', () => {
  const quote = snapshot.articles[
    'richardson-2024-didymos'
  ].verifiedQuotes.find((q) => q.startsWith('Total Mass of System'))!;
  // « 5.55 ± 0.42 5.3 ± 0.2 » : la seconde valeur est celle d'après DART.
  const [, , mass, error] = quote.match(/\d+\.\d+/g)!.map(Number);
  expect([mass, error]).toEqual([5.3, 0.2]);
  expect(Math.abs(DIDYMOS_MASS_KG / 1e11 - mass!)).toBeLessThanOrEqual(error!);
});

describe('une taille lue sur un modèle de forme est celle que la mission publie', () => {
  /** Les trois dimensions que l'archive ou l'article écrit pour le même corps. */
  const PUBLISHED_SIZES_KM: Record<string, [number, number, number]> = {
    donaldjohanson: [8.8, 4.4, 3.1],
  };

  it.each(Object.entries(PUBLISHED_SIZES_KM))(
    '%s : le modèle livré a les dimensions de l’article, au dixième',
    (name, published) => {
      const { sizesKm } = shapeModelSize(name);
      expect(sizesKm.map((size) => Number(size.toFixed(1)))).toEqual(published);
    }
  );

  it('Wild 2 : l’ellipsoïde que l’archive ajuste au modèle a le même volume, à 2 % près sur le rayon', () => {
    const fitted = Math.cbrt(1.35 * 2.002 * 2.607);
    expect(
      Math.abs(shapeModelSize('wild-2').radiusKm / fitted - 1)
    ).toBeLessThan(0.02);
  });
});
