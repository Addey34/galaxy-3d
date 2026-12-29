/**
 * LA FICHE D'UNE LUNE DE PLANÈTE, CONSTRUITE DEPUIS CE QUE LES TABLES EN PUBLIENT. Pur : des lignes en entrée, la fiche en sortie.
 *
 * L'outil qui interroge les sources est `scripts/entity-scaffold.mjs`. Ici, une seule règle : rien qui ne vienne d'une table ne devient
 * une valeur. Ce qu'aucune ne publie devient une raison écrite, dans les quatre langues, celle que portent déjà les autres lunes.
 */
export const LOCALES = ['en', 'fr', 'es', 'pt-BR'];

/** Le nom de chaque planète, et son complément français (« d’Uranus »). */
const PLANETS = {
  jupiter: { en: 'Jupiter', fr: 'Jupiter', es: 'Júpiter', 'pt-BR': 'Júpiter' },
  saturn: { en: 'Saturn', fr: 'Saturne', es: 'Saturno', 'pt-BR': 'Saturno' },
  uranus: { en: 'Uranus', fr: 'Uranus', es: 'Urano', 'pt-BR': 'Urano' },
  neptune: { en: 'Neptune', fr: 'Neptune', es: 'Neptuno', 'pt-BR': 'Netuno' },
  mars: { en: 'Mars', fr: 'Mars', es: 'Marte', 'pt-BR': 'Marte' },
  pluto: { en: 'Pluto', fr: 'Pluton', es: 'Plutón', 'pt-BR': 'Plutão' },
};
/** L'adjectif anglais des fiches de satellites du NSSDCA. */
const NSSDCA_SHEET = {
  jupiter: 'Jovian',
  saturn: 'Saturnian',
  uranus: 'Uranian',
  neptune: 'Neptunian',
};
const of = (parent, locale) =>
  locale === 'fr' && parent === 'uranus'
    ? 'd’Uranus'
    : locale === 'fr'
      ? `de ${PLANETS[parent].fr}`
      : PLANETS[parent][locale];
const each = (build) =>
  Object.fromEntries(LOCALES.map((locale) => [locale, build(locale)]));

/** Un nombre écrit comme on l'écrit dans cette langue, avec une espace ordinaire en français (les insécables sont posées à la construction). */
const written = (value, locale, digits = 0) =>
  new Intl.NumberFormat(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  })
    .format(value)
    .replace(/[\u00a0\u202f]/g, ' ');
const rounded = (value, digits) => Number(value.toPrecision(digits));

/** Une lune lointaine sur une orbite inclinée ou allongée, à plus de cent rayons de sa planète. */
export const isIrregular = ({ periodDays }) => periodDays > 100;

function distanceText(km, locale) {
  if (km < 1e6) return `${written(rounded(km, 3), locale)} km`;
  const n = written(rounded(km / 1e6, 3), locale, 1);
  return {
    en: `${n} million km`,
    fr: `${n} millions de km`,
    es: `${n} millones de km`,
    'pt-BR': `${n} milhões de km`,
  }[locale];
}

function periodText(days, locale) {
  const [value, unit] =
    days < 2
      ? [days * 24, 'h']
      : days < 730
        ? [days, 'd']
        : [days / 365.25, 'y'];
  const n = written(value, locale, unit === 'd' && value >= 20 ? 0 : 1);
  return `${n} ${
    {
      h: { en: 'hours', fr: 'heures', es: 'horas', 'pt-BR': 'horas' },
      d: { en: 'days', fr: 'jours', es: 'días', 'pt-BR': 'dias' },
      y: { en: 'years', fr: 'ans', es: 'años', 'pt-BR': 'anos' },
    }[unit][locale]
  }`;
}

/** Ce que la fiche dit d'elle en trois phrases, tirées des seules tables. */
export function moonDescription({
  parent,
  years,
  diameterKm,
  sizeFromBrightness,
  distanceKm,
  periodDays,
  retrograde,
}) {
  const far = isIrregular({ periodDays });
  const [first, second] = years;
  return each((l) => {
    const planet = of(parent, l);
    const found = {
      en: second
        ? `spotted in ${first}, confirmed in ${second}`
        : `discovered in ${first}`,
      fr: second
        ? `repérée en ${first}, confirmée en ${second}`
        : `découverte en ${first}`,
      es: second
        ? `avistada en ${first}, confirmada en ${second}`
        : `descubierta en ${first}`,
      'pt-BR': second
        ? `avistada em ${first}, confirmada em ${second}`
        : `descoberta em ${first}`,
    }[l];
    const km = `${written(rounded(diameterKm, 2), l, 1)} km`;
    const distance = distanceText(distanceKm, l);
    const period = periodText(periodDays, l);
    const size = {
      en: sizeFromBrightness
        ? `Judging by its brightness, it is about ${km} across.`
        : `It is about ${km} across.`,
      fr: sizeFromBrightness
        ? `D’après son éclat, elle mesure environ ${km} de large.`
        : `Elle mesure environ ${km} de large.`,
      es: sizeFromBrightness
        ? `Según su brillo, mide unos ${km} de ancho.`
        : `Mide unos ${km} de ancho.`,
      'pt-BR': sizeFromBrightness
        ? `Pelo seu brilho, mede cerca de ${km} de largura.`
        : `Mede cerca de ${km} de largura.`,
    }[l];
    const way = !retrograde
      ? ''
      : {
          en: ', in the opposite direction to the planets around the Sun',
          fr: ', dans le sens opposé à celui des planètes autour du Soleil',
          es: ', en sentido contrario al de los planetas alrededor del Sol',
          'pt-BR': ', no sentido contrário ao dos planetas ao redor do Sol',
        }[l];
    return {
      en: `A small${far ? ', distant' : ''} moon of ${planet}, ${found}. ${size} It goes round the planet in ${period}, about ${distance} away${way}.`,
      fr: `Une petite lune${far ? ' lointaine' : ''} ${planet}, ${found}. ${size} Elle fait le tour de la planète en ${period}, à environ ${distance}${way}.`,
      es: `Una pequeña luna${far ? ' lejana' : ''} de ${planet}, ${found}. ${size} Da la vuelta al planeta en ${period}, a unos ${distance}${way}.`,
      'pt-BR': `Uma pequena lua${far ? ' distante' : ''} de ${planet}, ${found}. ${size} Dá a volta ao planeta em ${period}, a cerca de ${distance}${way}.`,
    }[l];
  });
}

/** Écart relatif admis entre une période publiée et celle du fichier. */
export const PERIOD_TOLERANCE = 5e-4;
const HORIZONS = 'jpl-horizons';
const PHYSICAL = 'jpl-ssd-satellite-physical-parameters';
const ELEMENTS = 'jpl-ssd-satellite-mean-elements';
const SHEET = 'nssdca-fact-sheets';

const REASONS = {
  noMass: (names) =>
    each(
      (l) =>
        ({
          en: `${names.en} is too light to have been weighed: JPL's satellite table publishes no mass for it.`,
          fr: `${names.fr} est trop légère pour avoir été pesée : la table des satellites de JPL n'en publie aucune masse.`,
          es: `${names.es} es demasiado ligera para haberse pesado: la tabla de satélites del JPL no publica ninguna masa.`,
          'pt-BR': `${names['pt-BR']} é leve demais para ter sido pesada: a tabela de satélites do JPL não publica nenhuma massa.`,
        })[l]
    ),
  uncertainMass: (names) =>
    each(
      (l) =>
        ({
          en: `Not really measured: the uncertainty JPL gives for the mass of ${names.en} is larger than the mass itself.`,
          fr: `Pas vraiment mesurée : l'incertitude que JPL donne à la masse de ${names.fr} dépasse la masse elle-même.`,
          es: `No medida realmente: la incertidumbre que el JPL da a la masa de ${names.es} supera la propia masa.`,
          'pt-BR': `Não medida de fato: a incerteza que o JPL dá à massa de ${names['pt-BR']} supera a própria massa.`,
        })[l]
    ),
  noGravity: {
    en: 'Surface gravity is derived from the mass, and none has been measured for this moon.',
    fr: "La gravité de surface se dérive de la masse, et aucune n'a été mesurée pour cette lune.",
    es: 'La gravedad en la superficie se deriva de la masa, y no se ha medido ninguna para esta luna.',
    'pt-BR':
      'A gravidade na superfície é derivada da massa, e nenhuma foi medida para esta lua.',
  },
  noTemperature: {
    en: "No temperature is published where its other figures come from: neither NASA's satellite fact sheets nor JPL's satellite tables carry one.",
    fr: "Aucune température n'est publiée là où viennent ses autres chiffres : ni les fiches des satellites de la NASA, ni les tables des satellites de JPL n'en portent.",
    es: 'No se publica ninguna temperatura allí donde se obtienen sus demás cifras: ni las hojas de datos de satélites de la NASA ni las tablas de satélites del JPL la incluyen.',
    'pt-BR':
      'Nenhuma temperatura é publicada onde vêm os seus outros números: nem as fichas dos satélites da NASA nem as tabelas de satélites do JPL a trazem.',
  },
  noPole: {
    en: 'The IAU report on rotational elements, which gives the spin axis of most moons shown here, publishes no pole for this body, so a tilt relative to its orbit cannot be derived.',
    fr: "Le rapport de l'UAI sur les éléments de rotation, qui donne l'axe de la plupart des lunes affichées ici, ne publie aucun pôle pour ce corps : son inclinaison sur son orbite ne peut donc pas en être dérivée.",
    es: 'El informe de la UAI sobre elementos de rotación, que da el eje de la mayoría de las lunas mostradas aquí, no publica ningún polo para este cuerpo, así que su inclinación respecto a su órbita no puede derivarse.',
    'pt-BR':
      'O relatório da UAI sobre elementos de rotação, que dá o eixo da maioria das luas mostradas aqui, não publica nenhum polo para este corpo, portanto a sua inclinação em relação à órbita não pode ser derivada.',
  },
  emptyRotation: (parent, names) => ({
    en: `NASA's ${NSSDCA_SHEET[parent]} satellite fact sheet leaves the rotation column empty for ${names.en}.`,
    fr: `La fiche des satellites ${of(parent, 'fr')} de la NASA laisse la colonne de rotation vide pour ${names.fr}.`,
    es: `La hoja de datos de los satélites de ${of(parent, 'es')} de la NASA deja vacía la columna de rotación para ${names.es}.`,
    'pt-BR': `A ficha dos satélites de ${of(parent, 'pt-BR')} da NASA deixa vazia a coluna de rotação para ${names['pt-BR']}.`,
  }),
  roundedRotation: (days) =>
    each((l) => {
      const n = written(days, l, 2);
      return {
        en: `NASA gives only a rounded figure: about ${n} day.`,
        fr: `La NASA n'en donne qu'une valeur arrondie : environ ${n} jour.`,
        es: `La NASA solo da un valor redondeado: unos ${n} días.`,
        'pt-BR': `A NASA dá apenas um valor arredondado: cerca de ${n} dia.`,
      }[l];
    }),
  unlistedRotation: {
    en: "No rotation is published where its other figures come from: JPL's satellite tables have no column for it.",
    fr: "Aucune rotation n'est publiée là où viennent ses autres chiffres : les tables des satellites de JPL n'ont pas de colonne pour elle.",
    es: 'No se publica ninguna rotación allí donde se obtienen sus demás cifras: las tablas de satélites del JPL no tienen columna para ella.',
    'pt-BR':
      'Nenhuma rotação é publicada onde vêm os seus outros números: as tabelas de satélites do JPL não têm coluna para ela.',
  },
};
const unknown = (reason, value) => ({
  ...(value === undefined ? {} : { value }),
  published: false,
  reason,
});

/** L'inverse de `src/core/srgb.ts` : une luminance linéaire, écrite entre 0 et 1 en sRGB. */
const srgbOf = (c) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

/** Un gris dont la luminance linéaire est celle que demande l'albédo (`core/displayAlbedo.ts`, 0,5 par unité) : son gain vaut 1. */
function plainGrey(albedo) {
  const byte = albedo
    ? Math.max(1, Math.round(srgbOf(albedo * 0.5) * 255))
    : 0x50;
  const hex = Math.min(255, byte).toString(16).padStart(2, '0');
  return `0x${hex}${hex}${hex}`;
}

/** Un rayon de même volume que l'ellipsoïde publié, à trois chiffres comme ses axes. */
export const meanRadius = (axes) =>
  axes.length === 3
    ? rounded(Math.cbrt(axes[0] * axes[1] * axes[2]), 3)
    : axes[0];

/**
 * @param moon `{ id, naif, parent, names, wiki, years }`
 * @param tables `{ physical, elements, sheet }` : sa ligne dans chacune, ou `undefined`
 * @param orbit éléments osculateurs dérivés de SON fichier (`derive-relative-elements.mjs --json`), et sa période sidérale moyenne si
 *   elle se mesure
 * @param kernel `{ pole, meridianDegPerDay, citation }` du noyau de l'UAI, ou `null`
 */
export function moonRecord(moon, tables, orbit, kernel) {
  const { id, parent, names } = moon;
  const { physical, elements, sheet } = tables;
  const far = isIrregular(elements);
  // Près de la planète, la période SIDÉRALE est au NSSDCA (celle de JPL suit le péricentre) ; loin d'elle, JPL est plus récent. Une table
  // ne vaut que si elle suit le fichier qui place la lune : à 1,14 jour au lieu de 1,154, Pallène passait de l'autre côté de Saturne en un an.
  const measured = orbit.meanPeriodDays;
  const follows = (days) =>
    !measured || Math.abs(measured / days - 1) < PERIOD_TOLERANCE;
  const useSheet =
    !far &&
    sheet?.siderealOrbitDays !== undefined &&
    follows(sheet.siderealOrbitDays);
  const source = useSheet ? SHEET : ELEMENTS;
  const distanceKm = useSheet
    ? sheet.semiMajorAxisKm
    : elements.semiMajorAxisKm;
  const publishedPeriod = useSheet
    ? sheet.siderealOrbitDays
    : elements.periodDays;
  // Loin de la planète le Soleil fait respirer la période d'un tour à l'autre : celle de la table reste.
  const fromFile = !far && !follows(publishedPeriod);
  const periodDays =
    measured && (fromFile || follows(publishedPeriod))
      ? measured
      : publishedPeriod;

  const sheetRadius =
    sheet?.radiiKm?.length > 0 ? meanRadius(sheet.radiiKm) : undefined;
  const radiusKm = physical?.meanRadiusKm ?? sheetRadius;
  if (!radiusKm)
    throw new Error(
      `${id} : aucune table ne publie sa taille, la fiche s'écrit à la main (précédent : MK2)`
    );
  const sizeFromBrightness = !physical?.meanRadiusKm && far;
  const weighed =
    physical?.gmKm3s2 > 0 && !(physical.gmSigma >= physical.gmKm3s2);
  const massReason = physical?.gmKm3s2
    ? REASONS.uncertainMass(names)
    : REASONS.noMass(names);

  // « S » se lit avec la période de la même fiche ; quand celle-ci ne tient pas, la rotation de l'UAI passe devant.
  const synchronous = sheet?.rotation === 'S' && (useSheet || !kernel);
  const spinDays = synchronous
    ? periodDays
    : kernel
      ? 360 / Math.abs(kernel.meridianDegPerDay)
      : (sheet?.rotationDays ?? periodDays);
  const rotationPeriod = synchronous
    ? { source: SHEET, method: 'derived', detail: 'synchronousRotation' }
    : kernel
      ? { source: 'naif-pck', method: 'derived', citation: kernel.citation }
      : unknown(
          sheet?.rotationDays
            ? REASONS.roundedRotation(sheet.rotationDays)
            : sheet
              ? REASONS.emptyRotation(parent, names)
              : REASONS.unlistedRotation
        );

  const grey = plainGrey(sheet?.visualGeometricAlbedo?.value);
  const camera = radiusKm >= 100 ? 0.6 : 0.5;
  return {
    $schema: '../schema/entity.schema.json',
    id,
    targetClass: 'satellite',
    source: 'catalogue',
    startup: false,
    ...(kernel ? { publishedRotation: true } : {}),
    gaps: { shapeModel: moon.shapeGap },
    config: {
      kind: 'moon',
      displayName: names,
      frame: 'parentRelative',
      rotationBody: PLANETS[parent].en,
      radius: radiusKm >= 50 ? 0.06 : radiusKm >= 5 ? 0.04 : 0.03,
      rotationSpeed: { $rotationHours: { $days: spinDays } },
      orbitalColor: '0x9a9a9a',
      fallbackColor: grey,
      relativeEphemeris: { kind: 'horizonsParentRelative' },
      relativeOrbitalElements: {
        semiMajorAxisAU: rounded(orbit.semiMajorAxisAU, 10),
        eccentricity: rounded(orbit.eccentricity, 6),
        inclinationRad: { $deg: Number(orbit.inclinationDeg.toFixed(4)) },
        ascendingNodeRad: { $deg: Number(orbit.ascendingNodeDeg.toFixed(4)) },
        argPerihelionRad: { $deg: Number(orbit.argPeriapsisDeg.toFixed(4)) },
        meanAnomalyAtEpochRad: {
          $deg: Number(orbit.meanAnomalyDeg.toFixed(4)),
        },
        epoch: { $date: orbit.epoch },
      },
      textureResolutions: {},
      realData: {
        orbitalInclination: { $deg: Number(orbit.inclinationDeg.toFixed(4)) },
        ascendingNode: { $deg: Number(orbit.ascendingNodeDeg.toFixed(4)) },
        description: moonDescription({
          parent,
          years: moon.years,
          diameterKm: radiusKm * 2,
          sizeFromBrightness,
          distanceKm,
          periodDays,
          retrograde: far && orbit.inclinationDeg > 90,
        }),
        wiki: moon.wiki,
      },
      cameraDistance: {
        educ: camera,
        explo: { $cameraFromRadiusKm: radiusKm },
      },
      loadPriority: 20,
    },
    facts: {
      radiusKm: physical?.meanRadiusKm
        ? {
            value: radiusKm,
            source: PHYSICAL,
            method: 'measured',
            ...(physical.meanRadiusSigma
              ? { uncertainty: physical.meanRadiusSigma }
              : {}),
          }
        : {
            value: radiusKm,
            source: SHEET,
            method:
              sizeFromBrightness || sheet.radiiKm.length === 3
                ? 'derived'
                : 'measured',
            ...(sizeFromBrightness
              ? { detail: 'radiusFromBrightness' }
              : sheet.radiiKm.length === 3
                ? { detail: 'volumetricRadius' }
                : {}),
          },
      massKg: weighed
        ? {
            value: { $gm: physical.gmKm3s2 },
            source: PHYSICAL,
            method: 'derived',
            uncertainty: { $gm: physical.gmSigma },
            detail: 'massFromGM',
          }
        : unknown(massReason),
      gravity: weighed
        ? {
            value: { $gm: physical.gmKm3s2, $radiusKm: radiusKm },
            source: PHYSICAL,
            method: 'derived',
            detail: 'gravityFromGM',
          }
        : unknown(REASONS.noGravity),
      meanTempC: unknown(REASONS.noTemperature),
      // Avec un pôle publié, l'outil la calcule ensuite, par les fonctions mêmes de la scène.
      axialTilt: unknown(REASONS.noPole, 0),
      distanceAU: { value: { $km: distanceKm }, source, method: 'measured' },
      orbitPeriodDays: fromFile
        ? { value: periodDays, source: HORIZONS, method: 'derived' }
        : { value: periodDays, source, method: 'measured' },
      rotationPeriod,
    },
    notes: {
      scaffold: `Fiche amorcée par scripts/entity-scaffold.mjs depuis les tables du JPL et du NSSDCA. Éléments osculateurs dérivés de son fichier Horizons (code ${moon.naif}).`,
    },
  };
}
