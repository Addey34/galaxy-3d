/**
 * SCHÉMA D'UNE ACTIVITÉ PÉDAGOGIQUE (`src/registry/activities/*.json`) — lot 58.
 *
 * Même contrat que les visites (`tour.ts`) : ce schéma Zod est la SEULE déclaration, le type en
 * sort par `z.infer`, le JSON Schema commité (`activity.schema.json`) en est généré par
 * `pnpm schema:generate` et comparé octet pour octet par un test. Zod reste en `devDependency`.
 *
 * LA FORME est celle des fiches « teach with space » de l'ESA, que le réseau ESERO relaie (lue à
 * la source le 2026-10-18, fiche PR45 « Une année sur la Terre », cf.
 * `docs/private/EDUCATION_LOT58.md`) : en bref (matières, âge, difficulté, durée, matériel),
 * objectifs, puis des parties qui portent chacune un déroulé pour l'enseignant, des consignes et
 * des questions pour l'élève, et le corrigé À CÔTÉ du déroulé, comme dans le guide de l'ESA.
 *
 * CE QUE CE SCHÉMA INTERDIT : une réponse tapée de mémoire. Un corrigé porte des emplacements
 * (`{inclinaison}`) que remplissent des VALEURS déclarées, chacune un fait sourcé d'une fiche de
 * corps ou une mesure de la scène (`core/activityMeasures.ts`), et chaque réponse nomme au moins
 * une valeur comme preuve. Le texte ne peut donc pas affirmer un nombre que rien ne calcule.
 */
import { z } from 'zod';
import { APSIS_EVENTS, SEASON_EVENTS } from '@/core/activityMeasures';
import { PLANET_SEASONS } from '@/core/planetSeasons';
import { ROUTE_NAMES } from '@/core/roverRoutes';

/** Les quatre langues, obligatoires, comme dans tout le registre depuis le lot 20. */
const localized = z
  .object({
    en: z.string().min(1),
    fr: z.string().min(1),
    es: z.string().min(1),
    'pt-BR': z.string().min(1),
  })
  .strict();

const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'kebab-case');
/** Le nom d'une valeur, tel qu'il s'écrit entre accolades dans un texte : `{periheliePlusTot}`. */
const slotName = z.string().regex(/^[a-z][a-zA-Z0-9]*$/, 'camelCase');

/** Nombre de décimales affichées : la précision que la phrase revendique, ni plus ni moins. */
const decimals = z.number().int().min(0).max(4);

/**
 * Une valeur que le corrigé cite : `fact`, ou l'une des mesures de la scène, nommée par la
 * fonction de `core/activityMeasures.ts` qui la calcule. `agrees` confronte une MESURE de la scène à une autre valeur
 * (le plus souvent le fait sourcé qu'elle illustre) : `src/config/activities.test.ts` l'exige, à
 * la tolérance déclarée, pour chaque année du domaine.
 */
const agrees = z
  .object({ value: slotName, tolerance: z.number().positive() })
  .strict();

/** Les faits dont une activité sait prendre le rapport : fermé, un fait s'ajoute avec l'activité qui le cite. */
const RATIO_FACTS = [
  'orbitPeriodDays',
  'radiusKm',
  'distanceAU',
  'massKg',
] as const;

/** Les grandeurs qu'une activité sait tirer d'un événement de mission : fermé, comme `RATIO_FACTS`. */
const MISSION_QUANTITIES = [
  'speedKmS',
  'angularDeg',
  'crossingSeconds',
  'crossingTime',
  'timesCloser',
  'sunlight',
] as const;

/** Ce qu'une activité sait tirer de la masse et du rayon d'un corps, puis de sa rotation et de son année. */
const GRAVITY_QUANTITIES = [
  'timesWeakerThanEarth',
  'escapeSpeedMs',
  'fallSeconds',
  /** Hauteur, en cm, et durée d'un saut qui monte de cinquante centimètres sur la Terre. */
  'jumpCm',
  'jumpSeconds',
] as const;
const SPIN_QUANTITIES = [
  'solarDays',
  'solarDayYears',
  'solarDayTime',
  'turnsPerYear',
] as const;

/** Ce qu'une activité sait tirer d'une éclipse de Soleil datée : la largeur apparente des deux disques, et le temps de nuit en un lieu. */
const ECLIPSE_QUANTITIES = [
  'moonWidthDeg',
  'sunWidthDeg',
  'totality',
  'totalityStill',
] as const;

/** Ce qu'une activité sait tirer du trajet d'un groupe de taches sur le Soleil. */
const SPOT_QUANTITIES = [
  'startDeg',
  'endDeg',
  'movedDeg',
  'turnDays',
  'starTurnDays',
] as const;

/** Ce qu'une activité sait tirer d'une boule de feu. */
const ROUTE_QUANTITIES = [
  'metres',
  'minutes',
  'sols',
  'kmPerHour',
  'minutesPerKm',
  'solsPerKm',
] as const;

/** Ce qu'une activité sait tirer du passage de Vénus de 1769 : l'écart des durées, et la distance du Soleil qu'il donne. */
const TRANSIT_QUANTITIES = ['gap', 'millionKm', 'trueMillionKm'] as const;

const FIREBALL_QUANTITIES = [
  'energyKt',
  'speedKmS',
  'timesTnt',
  'massTonnes',
  'widthM',
] as const;

/** Un rectangle de la carte, en degrés : sud, nord, ouest, est. */
const mapBox = z
  .object({
    south: z.number().min(-90).max(90),
    north: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    east: z.number().min(-180).max(180),
  })
  .strict()
  .refine((b) => b.south < b.north && b.west < b.east);

const value = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('fact'),
      body: kebab,
      /**
       * Les seuls faits qu'une activité sait lire, en degrés. Fermé et minimal : un fait s'ajoute
       * avec l'activité qui le cite.
       */
      fact: z.enum(['axialTilt', 'orbitPeriodDays']),
      /** `complement90` : 90° moins le fait, la latitude du cercle polaire pour l'inclinaison. */
      form: z.enum(['value', 'complement90']).optional(),
      decimals,
    })
    .strict(),
  /**
   * Le RAPPORT d'un même fait de deux corps du catalogue (`outer` / `inner`), chacun lu dans la
   * fiche du corps : les périodes de deux lunes (« La danse des lunes de Jupiter »), les rayons
   * du Soleil et de la Lune, leurs distances à la Terre (« Pourquoi une éclipse totale ? »).
   * Rien n'est recopié dans l'activité.
   */
  z
    .object({
      kind: z.literal('factRatio'),
      fact: z.enum(RATIO_FACTS),
      outer: kebab,
      inner: kebab,
      /** Le rapport ÉLEVÉ à une puissance : 1,5 pour la troisième loi de Kepler, 2 pour une surface ou une lumière, 3 pour un volume. */
      power: z.union([z.literal(1.5), z.literal(2), z.literal(3)]).optional(),
      decimals,
    })
    .strict(),
  /**
   * Une grandeur d'un ÉVÉNEMENT DE MISSION, lue dans le relevé de sa trajectoire (`src/seo/*.json`) par le même sélecteur que les
   * visites (`core/missionEvents.ts`), jamais recopiée. `angularDeg` et les deux `crossing…` lisent aussi le rayon du corps survolé ;
   * `timesCloser` et `sunlight` comparent la distance au Soleil à celle de la Terre (rapport, puis son carré).
   */
  z
    .object({
      kind: z.literal('missionEvent'),
      craft: kebab,
      event: z.enum(['flyby', 'perihelion']),
      body: kebab.optional(),
      occurrence: z.number().int().positive().optional(),
      quantity: z.enum(MISSION_QUANTITIES),
      decimals,
    })
    .strict(),
  /**
   * Le temps que met un signal radio pour couvrir la distance moyenne d'une planète au Soleil, aller simple ou aller-retour. La Terre
   * étant tout près du Soleil à cette échelle, c'est à quelques minutes près le temps depuis la Terre : la fiche doit le dire.
   */
  z
    .object({
      kind: z.literal('lightTime'),
      body: kebab,
      trip: z.enum(['one-way', 'return']),
    })
    .strict(),
  /**
   * Ce que donnent la masse et le rayon d'un corps, lus dans sa fiche : combien de fois sa pesanteur est plus faible que celle de la
   * Terre, la vitesse qui suffit pour en partir (m/s), le temps d'une chute d'un mètre (s). Corps supposé rond et immobile.
   */
  z
    .object({
      kind: z.literal('gravity'),
      body: kebab,
      quantity: z.enum(GRAVITY_QUANTITIES),
      /** Arrondi au multiple de ce nombre : 1000 pour « environ 66 000 fois ». */
      roundTo: z.number().int().positive().optional(),
      decimals,
    })
    .strict(),
  /**
   * Ce que donnent la rotation et l'année d'un corps qui tourne dans le sens de sa course : le temps d'un midi à l'autre, en jours
   * terrestres, en années du corps ou en heures, et le nombre de tours sur lui-même par année.
   */
  z
    .object({
      kind: z.literal('spin'),
      body: kebab,
      quantity: z.enum(SPIN_QUANTITIES),
      decimals,
    })
    .strict(),
  /**
   * Une éclipse de Soleil datée, calculée (`core/eclipseStay.ts`) : la largeur apparente de la Lune ou du Soleil vue du centre de la
   * Terre, ou le temps pendant lequel le Soleil est entièrement caché en un lieu, arrondi à `roundTo` secondes. `totalityStill` : le même
   * temps si le sol ne tournait pas.
   */
  z
    .object({
      kind: z.literal('solarEclipse'),
      at: z.iso.datetime(),
      quantity: z.enum(ECLIPSE_QUANTITIES),
      place: z
        .object({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .strict()
        .optional(),
      roundTo: z.number().int().positive().optional(),
      decimals,
    })
    .strict(),
  /** La distance moyenne au centre de `body` (km) d'un satellite qui en fait le tour en `periodHours` : la troisième loi de Kepler. */
  z
    .object({
      kind: z.literal('orbitRadius'),
      body: kebab,
      periodHours: z.number().positive().optional(),
      /** À la place d'une durée : `turns` tours pendant que cette lune en fait un. */
      resonance: z
        .object({ moon: kebab, turns: z.number().int().positive() })
        .strict()
        .optional(),
      roundTo: z.number().int().positive().optional(),
      decimals,
    })
    .strict(),
  /**
   * Le diamètre APPARENT d'un corps vu de la Terre, en degrés : 2·atan(rayon / distance), le
   * rayon lu dans la fiche de `body`, la distance moyenne (le demi-grand axe du NSSDCA) dans la
   * fiche de `distanceOf` (la Terre pour le Soleil, la Lune pour elle-même).
   */
  z
    .object({
      kind: z.literal('angularSize'),
      body: kebab,
      distanceOf: kebab,
      decimals,
    })
    .strict(),
  z
    .object({
      kind: z.enum(['subsolarLatitude', 'polarDayLatitude']),
      event: z.enum(SEASON_EVENTS),
      /** Affiche la valeur sans signe : l'hémisphère est dit par le texte (« 23,4° S »). */
      absolute: z.boolean().optional(),
      decimals,
      agrees: agrees.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('dayLength'),
      event: z.enum(SEASON_EVENTS),
      latitude: z.number().min(-66).max(66),
      longitude: z.number().min(-180).max(180),
    })
    .strict(),
  z
    .object({
      kind: z.literal('apsisDate'),
      event: z.enum(APSIS_EVENTS),
      /** Sur le domaine d'années de la fiche, la date la plus précoce ou la plus tardive. */
      bound: z.enum(['earliest', 'latest']),
    })
    .strict(),
  z
    .object({
      kind: z.enum(['apsisGapPercent', 'apsisFluxGainPercent']),
      decimals,
    })
    .strict(),
  /**
   * Un groupe de taches suivi d'un jour à l'autre, lu dans les relevés livrés (`public/assets/sun/`) : son écart au milieu du disque au
   * premier ou au dernier jour, l'angle parcouru, et la durée d'un tour qui s'en déduit, vue de la Terre puis devant les étoiles.
   */
  /**
   * Une boule de feu (lot 42), désignée par son instant exact : ses mesures, et ce qu'on en tire. `timesTnt` : l'énergie d'un kilogramme à
   * cette vitesse, en kilogrammes de TNT ; `widthM` : le diamètre d'une boule de cette masse, d'où `densityKgM3`.
   */
  z
    .object({
      kind: z.literal('fireball'),
      at: z.iso.datetime(),
      quantity: z.enum(FIREBALL_QUANTITIES),
      densityKgM3: z.number().positive().optional(),
      roundTo: z.number().positive().optional(),
      decimals,
    })
    .strict(),
  /**
   * Le passage de Vénus de 1769 (lot 65), vu de Vardø et de Tahiti. `gap` : ce que la Norvège a compté de plus, `atMillionKm` : ce que le
   * calcul donne si le Soleil est à cette distance ; `millionKm` : la distance qui redonne l'écart mesuré ; `trueMillionKm` : la vraie.
   */
  z
    .object({
      kind: z.literal('transit1769'),
      quantity: z.enum(TRANSIT_QUANTITIES),
      which: z.enum(['whole', 'inside']),
      atMillionKm: z.number().min(100).max(200).optional(),
    })
    .strict(),
  /**
   * Les météorites VUES tomber dans un rectangle de la carte (lot 50), de `fromYear` à `untilYear` compris, d'après le catalogue livré.
   * `perMkm2` : par million de km² ; `timesDenser` : par rapport au rectangle de `than` ; `worldwidePerYear` : ce que donnerait la Terre
   * entière, regardée aussi bien.
   */
  z
    .object({
      kind: z.literal('meteorites'),
      box: mapBox,
      than: mapBox.optional(),
      fromYear: z.number().int().optional(),
      untilYear: z.number().int().optional(),
      quantity: z.enum([
        'falls',
        'areaMkm2',
        'perMkm2',
        'timesDenser',
        'worldwidePerYear',
      ]),
      roundTo: z.number().positive().optional(),
      decimals,
    })
    .strict(),
  z
    .object({
      kind: z.literal('spotDrift'),
      group: z.number().int().positive(),
      from: z.iso.datetime(),
      to: z.iso.datetime(),
      quantity: z.enum(SPOT_QUANTITIES),
      decimals,
    })
    .strict(),
  /**
   * Un bord de l'intervalle que décrit une ÉDITION annuelle d'imagerie (« Le delta du Nil »), lu
   * dans la fiche de tuiles de l'édition, jamais recopié : un mois et une année, parce que c'est
   * la précision d'une mosaïque (elle assemble des mois de passages, pas un jour).
   */
  /**
   * Deux mobiles qui se retrouvent alignés : la lunaison, ou le rendez-vous de deux planètes. `dailyDelay` : le retard d'un jour à l'autre.
   * `tripDays` : la durée du voyage d'une demi-ellipse de l'une à l'autre ; `sweptDegrees` : le chemin que l'autre fait pendant ce temps ;
   * `aheadDegrees` : l'avance qu'elle doit donc avoir au départ.
   */
  z
    .object({
      kind: z.literal('synodic'),
      inner: kebab,
      outer: kebab,
      quantity: z.enum([
        'days',
        'dailyDelay',
        'tripDays',
        'sweptDegrees',
        'aheadDegrees',
      ]),
      decimals,
    })
    .strict(),
  /**
   * Un trajet au sol (lot 47), lu dans les routes livrées (`public/assets/routes/`) : sur la Lune entre deux instants (la voiture, ou à pied
   * le premier des deux hommes), sur Mars entre deux jours martiens, le premier exclu. Un vol compte ses minutes, un rover ses jours.
   */
  z
    .object({
      kind: z.literal('route'),
      route: z.enum(ROUTE_NAMES),
      from: z.union([z.iso.datetime(), z.number().int()]),
      to: z.union([z.iso.datetime(), z.number().int()]),
      quantity: z.enum(ROUTE_QUANTITIES),
      roundTo: z.number().positive().optional(),
      decimals,
    })
    .strict(),
  /**
   * Des échantillons rapportés (lot 49), lus dans `config/returnedSampleIndex.json` et ajoutés quand il y en a plusieurs. `barMm` : la
   * longueur d'une barre à un millimètre pour `gramsPerMm` ; `timesHeavier` : par rapport à celui de `than`.
   */
  z
    .object({
      kind: z.literal('sample'),
      missions: z.array(kebab).min(1),
      quantity: z.enum(['kilograms', 'grams', 'barMm', 'timesHeavier']),
      gramsPerMm: z.number().positive().optional(),
      than: kebab.optional(),
      roundTo: z.number().positive().optional(),
      decimals,
    })
    .strict(),
  /** La masse de `planet` en masses de la Terre, tirée de la distance et de la durée d'une de ses lunes (loi de Kepler). */
  z
    .object({
      kind: z.literal('centralMass'),
      planet: kebab,
      moon: kebab,
      decimals,
    })
    .strict(),
  /** Le recul apparent d'une planète extérieure autour d'une opposition. */
  z
    .object({
      kind: z.literal('retrograde'),
      body: kebab,
      opposition: z.iso.datetime(),
      quantity: z.enum(['start', 'end', 'days', 'degrees']),
      decimals,
    })
    .strict(),
  /** La distance de la Terre à une planète un jour donné, ou ce qu'elle a pris DEPUIS un autre jour : en km, ou en temps de lumière. */
  z
    .object({
      kind: z.literal('earthDistance'),
      body: kebab,
      at: z.iso.datetime(),
      since: z.iso.datetime().optional(),
      quantity: z.enum(['millionKm', 'minutes', 'seconds']),
      decimals,
    })
    .strict(),
  /** Combien de fois plus de soleil une planète reçoit au plus près qu'au plus loin de son orbite. */
  z
    .object({ kind: z.literal('sunlightRange'), body: kebab, decimals })
    .strict(),
  /** La durée d'une saison de l'hémisphère nord d'une planète, en jours terrestres. */
  z
    .object({
      kind: z.literal('planetSeason'),
      body: kebab,
      season: z.enum(PLANET_SEASONS),
      after: z.iso.datetime(),
      decimals,
    })
    .strict(),
  /** Une comète à une date : ce que sa fiche dessine (`core/cometTails.ts`). */
  z
    .object({
      kind: z.literal('comet'),
      body: kebab,
      at: z.iso.datetime(),
      quantity: z.enum([
        'sunMillionKm',
        'lengthMillionKm',
        'speedKmS',
        'windDays',
        'lagDeg',
      ]),
      decimals,
    })
    .strict(),
  /** Le bord d'un anneau de Saturne, lu dans l'occultation de Voyager 2 que la scène dessine : là où il devient transparent après `afterKm`. */
  z
    .object({
      kind: z.literal('ringEdge'),
      afterKm: z.number().positive(),
      roundTo: z.number().int().positive().optional(),
      decimals,
    })
    .strict(),
  z
    .object({
      kind: z.literal('imageryEdition'),
      body: kebab,
      edition: z.number().int().min(2000).max(2100),
      bound: z.enum(['from', 'to']),
    })
    .strict(),
]);

/** Les mesures de la SCÈNE : celles qui se calculent année par année, donc qui exigent `years`. */
const SCENE_MEASURES: readonly string[] = [
  'subsolarLatitude',
  'polarDayLatitude',
  'dayLength',
  'apsisDate',
  'apsisGapPercent',
  'apsisFluxGainPercent',
];

const question = z
  .object({
    id: kebab,
    prompt: localized,
    /** Le corrigé, avec ses emplacements `{valeur}`. */
    answer: localized,
    /** Les valeurs qui PROUVENT la réponse ; au moins une, et toutes déclarées. */
    evidence: z.array(slotName).min(1),
    /**
     * Les NIVEAUX DE LECTURE (lot 58, pas 3), choisis par l'utilisateur le 2026-10-19 : un
     * prolongement gradué dans la même fiche, sur les mêmes valeurs, comme la fiche PR45 de l'ESA
     * (« Les élèves plus âgés peuvent également… »). Absent : la question du niveau de la fiche
     * (`ages`). Un niveau ne duplique aucun fait, il pose une autre question sur les mêmes.
     */
    level: z.enum(['high', 'advanced']).optional(),
  })
  .strict();

const part = z
  .object({
    title: localized,
    /** Le déroulé, côté enseignant (« Exercice » dans les fiches de l'ESA). */
    teacher: localized,
    /** Les consignes de la fiche élève, dans l'ordre. */
    steps: z.array(localized).min(1),
    questions: z.array(question).min(1),
  })
  .strict();

const SLOT = /\{([^{}]*)\}/g;

export const activitySchema = z
  .object({
    $schema: z.literal('../schema/activity.schema.json'),
    id: kebab,
    title: localized,
    summary: localized,
    /** La visite guidée que l'élève joue (`?tour=<id>`), qui doit exister au registre des visites. */
    tour: kebab,
    ages: z
      .object({
        from: z.number().int().min(5).max(18),
        to: z.number().int().min(5).max(18),
      })
      .strict(),
    durationMinutes: z.number().int().positive(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    subjects: z
      .array(
        z.enum([
          'mathematics',
          'physics',
          'geography',
          'earthScience',
          'astronomy',
        ])
      )
      .min(1),
    objectives: z.array(localized).min(1),
    material: z.array(localized).min(1),
    /**
     * Les années sur lesquelles les mesures de la scène sont calculées, et que la fiche
     * imprimée annonce. Une activité ne dépend donc pas du jour où elle est construite.
     * Absent seulement pour une activité sans mesure de la scène (aucune ne dépend d'une année).
     */
    years: z
      .object({
        from: z.number().int().min(1900),
        to: z.number().int().max(2100),
      })
      .strict()
      .optional(),
    values: z.record(slotName, value),
    parts: z.array(part).min(1),
  })
  .strict()
  .superRefine((record, ctx) => {
    if (record.ages.from > record.ages.to)
      ctx.addIssue({
        code: 'custom',
        path: ['ages'],
        message: 'âges inversés',
      });
    if (record.years && record.years.from > record.years.to)
      ctx.addIssue({
        code: 'custom',
        path: ['years'],
        message: 'années inversées',
      });
    if (
      !record.years &&
      Object.values(record.values).some((v) => SCENE_MEASURES.includes(v.kind))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['years'],
        message:
          'une mesure de la scène se calcule sur un domaine d’années : `years` est requis',
      });
    const declared = new Set(Object.keys(record.values));
    const used = new Set<string>();
    for (const [name, v] of Object.entries(record.values)) {
      if (v.kind === 'factRatio' && v.outer === v.inner)
        ctx.addIssue({
          code: 'custom',
          path: ['values', name],
          message: 'un rapport de faits demande deux corps différents',
        });
      if (
        v.kind === 'orbitRadius' &&
        (v.periodHours === undefined) === (v.resonance === undefined)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['values', name],
          message: 'un rayon d’orbite part d’une durée ou d’une résonance',
        });
      if (
        v.kind === 'missionEvent' &&
        (v.event === 'flyby') !== (v.body !== undefined)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['values', name, 'body'],
          message: 'un survol nomme son corps, un périhélie non',
        });
      if (
        v.kind === 'solarEclipse' &&
        v.quantity.startsWith('totality') !== (v.place !== undefined)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['values', name, 'place'],
          message: 'une durée se compte en un lieu, une largeur apparente non',
        });
      if ('agrees' in v && v.agrees !== undefined) {
        used.add(v.agrees.value);
        if (!declared.has(v.agrees.value) || v.agrees.value === name)
          ctx.addIssue({
            code: 'custom',
            path: ['values', name, 'agrees', 'value'],
            message: `« ${v.agrees.value} » n'est pas une autre valeur déclarée`,
          });
      }
    }
    // Les emplacements : déclarés, et LES MÊMES dans les quatre langues, sans quoi une traduction
    // pourrait taire un nombre que les autres affirment.
    const checkSlots = (
      texts: Record<string, string>,
      path: (string | number)[]
    ): void => {
      const perLanguage = Object.entries(texts).map(
        ([lang, text]) =>
          [lang, [...text.matchAll(SLOT)].map((m) => m[1]!).sort()] as const
      );
      const reference = perLanguage[0]![1].join(',');
      for (const [lang, slots] of perLanguage) {
        if (slots.join(',') !== reference)
          ctx.addIssue({
            code: 'custom',
            path: [...path, lang],
            message: `emplacements différents de l'anglais : ${slots.join(', ')}`,
          });
        for (const name of slots) {
          used.add(name);
          if (!declared.has(name))
            ctx.addIssue({
              code: 'custom',
              path: [...path, lang],
              message: `emplacement « {${name}} » non déclaré`,
            });
        }
      }
    };
    record.parts.forEach((p, pi) => {
      p.steps.forEach((step, si) =>
        checkSlots(step, ['parts', pi, 'steps', si])
      );
      p.questions.forEach((q, qi) => {
        const where = ['parts', pi, 'questions', qi];
        for (const name of q.evidence) {
          used.add(name);
          if (!declared.has(name))
            ctx.addIssue({
              code: 'custom',
              path: [...where, 'evidence'],
              message: `preuve « ${name} » non déclarée`,
            });
        }
        checkSlots(q.prompt, [...where, 'prompt']);
        checkSlots(q.answer, [...where, 'answer']);
      });
    });
    for (const name of declared)
      if (!used.has(name))
        ctx.addIssue({
          code: 'custom',
          path: ['values', name],
          message: `valeur « ${name} » déclarée mais citée nulle part`,
        });
  });

export type ActivityRecord = z.infer<typeof activitySchema>;
export type ActivityValue = ActivityRecord['values'][string];

export function activityJsonSchemaText(): string {
  return `${JSON.stringify(z.toJSONSchema(activitySchema, { io: 'input' }), null, 2)}\n`;
}
