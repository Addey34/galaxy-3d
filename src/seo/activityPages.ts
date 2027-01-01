/**
 * LES FICHES D'ACTIVITÉ IMPRIMABLES (lot 58) : `/activities/` et une page par activité,
 * `/activities/seasons/`, dans les quatre langues. Module PUR : le plugin de `vite.config.ts` lui
 * passe le registre et le catalogue.
 *
 * La page suit l'ordre des fiches « teach with space » de l'ESA (lu à la source, cf.
 * `registry/schema/activity.ts`) : en bref, objectifs, guide de l'enseignant AVEC le corrigé,
 * puis la fiche élève, qui commence sur une nouvelle feuille à l'impression (`docs.css`). Chaque
 * nombre du corrigé est rempli par `core/activityValues.ts`, jamais écrit ici.
 *
 * Le lien vers la scène est la page de la Terre dans la langue de la fiche, avec `?tour=` : la
 * scène démarre dans cette langue (lot 56) et lance la visite (lot 58). Il est aussi IMPRIMÉ en
 * clair dans la fiche élève, parce qu'un lien ne se clique pas sur du papier.
 */
import type { CelestialConfig } from '@/types';
import type { Locale } from '@/i18n/locales';
import type { ActivityRecord } from '@/registry/schema/activity';
import type { TourScript } from '@/core/tourEngine';
import { ECLIPSE_TABLE_SOURCE } from '@/core/eclipseStay';
import {
  evaluateActivityValues,
  fillSlots,
  type EvaluatedValue,
  type ActivityFact,
} from '@/core/activityValues';
import {
  catalogueFactProvenance,
  catalogueEditionReader,
  catalogueFactReader,
  editionTileset,
} from '@/config/activityFacts';
import { activityEvent, catalogueEventReader } from './activityEvents';
import {
  COMET_READINGS_ACCESSED,
  RING_SOURCE_URL,
  catalogueCometReader,
  catalogueRingEdgeReader,
} from './activitySky';
import { catalogueSpotReader } from './activitySpots';
import { SOURCES_1769, TRANSITS_READ } from '@/config/sunTransits';
import { catalogueFireballReader, FIREBALL_FILE } from './activityFireballs';
import { METEORITE_FILE } from './activityMeteorites';
import returnedSamples from '@/config/returnedSampleIndex.json';
import { catalogueRouteReader, routeSource } from './activityRoutes';
import SPOT_SOURCE from '@/registry/providers/noaa-swpc-solar-regions.json';
import COMET_TAILS from '@/config/cometTails.json';
import { factSource } from '@/config/factSourceRegistry';
import type { CometTailFacts } from '@/ui/cometTailsBlock';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import { flattenBodies } from '@/config/catalog';
import { bodyPagePath, escapeHtml, trimForMeta } from './bodyLandingPage';
import {
  ACTIVITIES_SLUG,
  docPath,
  docSection,
  type DocPage,
  type DocText,
} from './documentPage';
import { longDay } from './instrumentLandingPage';

/**
 * La source du FORMAT, lue le 2026-10-18 (journal du lot 58). Une constante et non une fiche de
 * fournisseur : elle ne fonde aucun fait affiché, elle dit d'où vient la forme de la page.
 */
const ESA_FORMAT_SOURCE = {
  publisher: 'ESA Education',
  title: 'One year on Earth: Understanding seasons (teach with space, PR45)',
  url: 'https://www.esa.int/Education/Teachers_Corner/One_year_on_Earth_-_Understanding_seasons_Teach_with_space_PR45',
  accessed: '2026-10-18',
} as const;

/** Le nom de la grandeur lue, dans la ligne de source : un fait ajouté à une activité s'y nomme. */
const QUANTITY: Record<ActivityFact, Record<Locale, string>> = {
  massKg: { en: 'mass', fr: 'masse', es: 'masa', 'pt-BR': 'massa' },
  rotationPeriod: {
    en: 'rotation period',
    fr: 'période de rotation',
    es: 'período de rotación',
    'pt-BR': 'período de rotação',
  },
  axialTilt: {
    en: 'axial tilt',
    fr: 'inclinaison axiale',
    es: 'inclinación axial',
    'pt-BR': 'inclinação axial',
  },
  orbitPeriodDays: {
    en: 'orbital period',
    fr: 'période orbitale',
    es: 'período orbital',
    'pt-BR': 'período orbital',
  },
  radiusKm: {
    en: 'radius',
    fr: 'rayon',
    es: 'radio',
    'pt-BR': 'raio',
  },
  distanceAU: {
    en: 'mean distance (semi-major axis)',
    fr: 'distance moyenne (demi-grand axe)',
    es: 'distancia media (semieje mayor)',
    'pt-BR': 'distância média (semieixo maior)',
  },
};

/**
 * Une grandeur DÉRIVÉE (la période d'une planète naine, tirée de ses éléments orbitaux par la
 * troisième loi de Kepler) ne se présente pas comme une mesure lue : la ligne de source le dit.
 */
const DERIVED: Record<Locale, string> = {
  en: ', derived from the orbital elements',
  fr: ', dérivée des éléments orbitaux',
  es: ', derivado de los elementos orbitales',
  'pt-BR': ', derivado dos elementos orbitais',
};

/** Un rayon dérivé vient d'un diamètre publié : la moitié, pas une orbite. */
const HALVED: Record<Locale, string> = {
  en: ', half of the published diameter',
  fr: ', la moitié du diamètre publié',
  es: ', la mitad del diámetro publicado',
  'pt-BR': ', metade do diâmetro publicado',
};

/** La masse d'un petit corps ou d'une lune sort de son attraction mesurée, divisée par la constante G. */
const WEIGHED: Record<Locale, string> = {
  en: ', derived from its measured pull',
  fr: ', tirée de son attraction mesurée',
  es: ', deducida de su atracción medida',
  'pt-BR': ', deduzida da sua atração medida',
};

const TEXT = {
  indexTitle: {
    en: 'Classroom activities',
    fr: 'Activités pour la classe',
    es: 'Actividades para el aula',
    'pt-BR': 'Atividades para a sala de aula',
  },
  indexDescription: {
    en: 'Ready-to-use classroom activities built on Galaxy: teacher guide, answer key and printable pupil sheet.',
    fr: 'Des activités prêtes à l’emploi construites sur Galaxy : guide de l’enseignant, corrigé et fiche élève imprimable.',
    es: 'Actividades listas para usar construidas sobre Galaxy: guía del docente, respuestas y ficha del alumno imprimible.',
    'pt-BR':
      'Atividades prontas para usar construídas sobre o Galaxy: guia do professor, respostas e ficha do aluno para imprimir.',
  },
  indexIntro: {
    en: 'Each activity follows the layout of ESA’s “teach with space” sheets: at a glance, objectives, a teacher guide with the answer key, then a pupil sheet that starts on a new page when printed. Every figure of an answer key is computed by Galaxy or quoted from a sourced fact, and a test holds it.',
    fr: 'Chaque activité suit la présentation des fiches « teach with space » de l’ESA : en bref, objectifs, un guide de l’enseignant avec le corrigé, puis une fiche élève qui commence sur une nouvelle page à l’impression. Chaque nombre d’un corrigé est calculé par Galaxy ou cité d’un fait sourcé, et un test le tient.',
    es: 'Cada actividad sigue la presentación de las fichas «teach with space» de la ESA: en resumen, objetivos, una guía del docente con las respuestas y luego una ficha del alumno que empieza en una página nueva al imprimir. Cada cifra de las respuestas la calcula Galaxy o se cita de un dato con fuente, y una prueba la sostiene.',
    'pt-BR':
      'Cada atividade segue a apresentação das fichas “teach with space” da ESA: resumo, objetivos, um guia do professor com as respostas e depois uma ficha do aluno que começa em uma nova página ao imprimir. Cada número das respostas é calculado pelo Galaxy ou citado de um dado com fonte, e um teste o garante.',
  },
  atAGlance: {
    en: 'At a glance',
    fr: 'En bref',
    es: 'En resumen',
    'pt-BR': 'Resumo',
  },
  subjects: {
    en: 'Subjects',
    fr: 'Matières',
    es: 'Materias',
    'pt-BR': 'Disciplinas',
  },
  ages: {
    en: 'Age range',
    fr: 'Tranche d’âge',
    es: 'Edades',
    'pt-BR': 'Faixa etária',
  },
  agesValue: {
    en: '{from} to {to} years old',
    fr: '{from} à {to} ans',
    es: 'de {from} a {to} años',
    'pt-BR': 'de {from} a {to} anos',
  },
  difficulty: {
    en: 'Difficulty',
    fr: 'Difficulté',
    es: 'Dificultad',
    'pt-BR': 'Dificuldade',
  },
  duration: {
    en: 'Lesson time',
    fr: 'Durée de la leçon',
    es: 'Duración de la clase',
    'pt-BR': 'Duração da aula',
  },
  minutes: {
    en: '{n} minutes',
    fr: '{n} minutes',
    es: '{n} minutos',
    'pt-BR': '{n} minutos',
  },
  material: {
    en: 'Material',
    fr: 'Matériel',
    es: 'Material',
    'pt-BR': 'Material',
  },
  scene: {
    en: 'Scene to open',
    fr: 'Scène à ouvrir',
    es: 'Escena que abrir',
    'pt-BR': 'Cena para abrir',
  },
  objectives: {
    en: 'Learning objectives',
    fr: 'Objectifs pédagogiques',
    es: 'Objetivos de aprendizaje',
    'pt-BR': 'Objetivos de aprendizagem',
  },
  teacherGuide: {
    en: 'Teacher guide and answer key',
    fr: 'Guide de l’enseignant et corrigé',
    es: 'Guía del docente y respuestas',
    'pt-BR': 'Guia do professor e respostas',
  },
  answerKey: {
    en: 'Answer key',
    fr: 'Corrigé',
    es: 'Respuestas',
    'pt-BR': 'Respostas',
  },
  computedNote: {
    en: 'Figures computed by Galaxy for the years {from} to {to}, with the same code as the scene; dates in Universal Time. Quoted facts:',
    fr: 'Valeurs calculées par Galaxy pour les années {from} à {to}, avec le code même de la scène ; dates en temps universel. Faits cités :',
    es: 'Valores calculados por Galaxy para los años {from} a {to}, con el mismo código que la escena; fechas en tiempo universal. Datos citados:',
    'pt-BR':
      'Valores calculados pelo Galaxy para os anos de {from} a {to}, com o mesmo código da cena; datas em tempo universal. Dados citados:',
  },
  factLine: {
    en: '{body}, {quantity}: {publisher}, {title}, read on {date}.',
    fr: '{body}, {quantity} : {publisher}, {title}, lu le {date}.',
    es: '{body}, {quantity}: {publisher}, {title}, consultado el {date}.',
    'pt-BR': '{body}, {quantity}: {publisher}, {title}, consultado em {date}.',
  },
  editionLine: {
    en: '{title}: {credit}; product sheet read on {date}.',
    fr: '{title} : {credit} ; fiche du produit relue le {date}.',
    es: '{title}: {credit}; ficha del producto consultada el {date}.',
    'pt-BR': '{title}: {credit}; ficha do produto consultada em {date}.',
  },
  eventLine: {
    en: '{craft}, trajectory “{solution}”: NASA/JPL Horizons, read on {date}.',
    fr: '{craft}, trajectoire « {solution} » : NASA/JPL Horizons, lue le {date}.',
    es: '{craft}, trayectoria «{solution}»: NASA/JPL Horizons, consultada el {date}.',
    'pt-BR':
      '{craft}, trajetória “{solution}”: NASA/JPL Horizons, consultada em {date}.',
  },
  spotLine: {
    en: 'Sun, positions of the sunspot groups: {publisher}, {title}, read on {date}.',
    fr: 'Soleil, positions des groupes de taches : {publisher}, {title}, lu le {date}.',
    es: 'Sol, posiciones de los grupos de manchas: {publisher}, {title}, consultado el {date}.',
    'pt-BR':
      'Sol, posições dos grupos de manchas: {publisher}, {title}, consultado em {date}.',
  },
  routeLine: {
    en: '{route}, positions on the ground: {label}, read on {date}.',
    fr: '{route}, positions au sol : {label}, lu le {date}.',
    es: '{route}, posiciones en el suelo: {label}, consultado el {date}.',
    'pt-BR': '{route}, posições no solo: {label}, consultado em {date}.',
  },
  fireballLine: {
    en: 'Fireballs, energy and speed: {publisher}, read on {date}.',
    fr: 'Boules de feu, énergie et vitesse : {publisher}, lu le {date}.',
    es: 'Bolas de fuego, energía y velocidad: {publisher}, consultado el {date}.',
    'pt-BR':
      'Bolas de fogo, energia e velocidade: {publisher}, consultado em {date}.',
  },
  eventNote: {
    en: 'Every figure of the answer key is calculated from the trajectory of the mission and the sourced facts of the body cards, not typed. Sources:',
    fr: 'Chaque valeur du corrigé est calculée d’après la trajectoire de la mission et les faits sourcés des fiches des corps, et non tapée. Sources :',
    es: 'Cada valor de las respuestas se calcula a partir de la trayectoria de la misión y de los hechos con fuente de las fichas de los cuerpos, no se escribe a mano. Fuentes:',
    'pt-BR':
      'Cada valor das respostas é calculado a partir da trajetória da missão e dos fatos com fonte das fichas dos corpos, e não digitado. Fontes:',
  },
  factsNote: {
    en: 'Every figure of the answer key is read from the sourced facts of the body cards, not typed. Sources:',
    fr: 'Chaque valeur du corrigé est lue dans les faits sourcés des fiches des corps, et non tapée. Sources :',
    es: 'Cada valor de las respuestas se lee de los hechos con fuente de las fichas de los cuerpos, no se escribe a mano. Fuentes:',
    'pt-BR':
      'Cada valor das respostas é lido dos fatos com fonte das fichas dos corpos, e não digitado. Fontes:',
  },
  sampleLine: {
    en: 'Weight of the samples: {publisher}, {title}, read on {date}.',
    fr: 'Poids des échantillons : {publisher}, {title}, lu le {date}.',
    es: 'Peso de las muestras: {publisher}, {title}, consultado el {date}.',
    'pt-BR': 'Peso das amostras: {publisher}, {title}, consultado em {date}.',
  },
  sampleNote: {
    en: 'The weights are the published ones; lengths and ratios are worked out from them.',
    fr: 'Les poids sont ceux qui sont publiés ; les longueurs et les rapports en sont calculés.',
    es: 'Los pesos son los publicados; las longitudes y las razones se calculan a partir de ellos.',
    'pt-BR':
      'Os pesos são os publicados; os comprimentos e as razões são calculados a partir deles.',
  },
  routeNote: {
    en: 'Every distance and duration of the answer key is calculated from the published positions, and the speeds follow from them; none is typed. Sources:',
    fr: 'Chaque distance et chaque durée du corrigé est calculée d’après les positions publiées, et les vitesses s’en déduisent ; rien n’est tapé à la main. Sources :',
    es: 'Cada distancia y cada duración de las respuestas se calcula a partir de las posiciones publicadas, y las velocidades se deducen de ellas; nada se escribe a mano. Fuentes:',
    'pt-BR':
      'Cada distância e cada duração das respostas é calculada a partir das posições publicadas, e as velocidades resultam delas; nada é digitado. Fontes:',
  },
  meteoriteLine: {
    en: 'Meteorites: {publisher}, {title}, by {author}, {licence}, read on {date}.',
    fr: 'Météorites : {publisher}, {title}, par {author}, {licence}, lu le {date}.',
    es: 'Meteoritos: {publisher}, {title}, por {author}, {licence}, consultado el {date}.',
    'pt-BR':
      'Meteoritos: {publisher}, {title}, por {author}, {licence}, consultado em {date}.',
  },
  meteoriteNote: {
    en: 'The falls are counted in the published catalogue; areas, densities and the estimate are worked out from them.',
    fr: 'Les chutes sont comptées dans le catalogue publié ; les surfaces, les densités et l’estimation en sont calculées.',
    es: 'Las caídas se cuentan en el catálogo publicado; las superficies, las densidades y la estimación se calculan a partir de ellas.',
    'pt-BR':
      'As quedas são contadas no catálogo publicado; as áreas, as densidades e a estimativa são calculadas a partir delas.',
  },
  transitLine: {
    en: 'Durations of 1769: {who}.',
    fr: 'Durées de 1769 : {who}.',
    es: 'Duraciones de 1769: {who}.',
    'pt-BR': 'Durações de 1769: {who}.',
  },
  transitNote: {
    en: 'The measurements of 1769 are those of the observers, as published; the distances are calculated by Galaxy from the true positions of Venus (NASA/JPL Horizons). Sources:',
    fr: 'Les mesures de 1769 sont celles des observateurs, telles que publiées ; les distances sont calculées par Galaxy d’après la vraie position de Vénus (NASA/JPL Horizons). Sources :',
    es: 'Las medidas de 1769 son las de los observadores, tal como se publicaron; las distancias las calcula Galaxy a partir de la posición verdadera de Venus (NASA/JPL Horizons). Fuentes:',
    'pt-BR':
      'As medidas de 1769 são as dos observadores, como publicadas; as distâncias são calculadas pelo Galaxy a partir da posição verdadeira de Vênus (NASA/JPL Horizons). Fontes:',
  },
  fireballNote: {
    en: 'The measurements and results of the answer key are read from the published record of the fireballs or calculated from it. Source:',
    fr: 'Les mesures et les résultats du corrigé sont lus dans le relevé publié des boules de feu ou calculés d’après lui. Source :',
    es: 'Las medidas y los resultados de las respuestas se leen en el registro publicado de las bolas de fuego o se calculan a partir de él. Fuente:',
    'pt-BR':
      'As medidas e os resultados das respostas são lidos no registro publicado das bolas de fogo ou calculados a partir dele. Fonte:',
  },
  eclipseNote: {
    en: 'Every figure of the answer key is calculated by Galaxy from the motions of the Sun and the Moon, not typed. The method finds the durations of published tables to the second. Source:',
    fr: 'Chaque valeur du corrigé est calculée par Galaxy d’après les mouvements du Soleil et de la Lune, et non tapée. La méthode retrouve à la seconde les durées des tables publiées. Source :',
    es: 'Cada valor de las respuestas lo calcula Galaxy a partir de los movimientos del Sol y de la Luna, no se escribe a mano. El método encuentra las duraciones de las tablas publicadas con una precisión de un segundo. Fuente:',
    'pt-BR':
      'Cada valor das respostas é calculado pelo Galaxy a partir dos movimentos do Sol e da Lua, e não digitado. O método reencontra as durações das tabelas publicadas com precisão de um segundo. Fonte:',
  },
  skyNote: {
    en: 'Every figure of the answer key is calculated by Galaxy from the positions of the bodies in the scene and from the sourced facts of their cards, not typed. Sources:',
    fr: 'Chaque valeur du corrigé est calculée par Galaxy d’après la position des corps dans la scène et les faits sourcés de leurs fiches, et non tapée. Sources :',
    es: 'Cada valor de las respuestas lo calcula Galaxy a partir de la posición de los cuerpos en la escena y de los hechos con fuente de sus fichas, no se escribe a mano. Fuentes:',
    'pt-BR':
      'Cada valor das respostas é calculado pelo Galaxy a partir da posição dos corpos na cena e dos fatos com fonte das suas fichas, e não digitado. Fontes:',
  },
  motionLine: {
    en: 'Positions of the planets: Astronomy Engine library, as in the scene.',
    fr: 'Positions des planètes : bibliothèque Astronomy Engine, comme dans la scène.',
    es: 'Posiciones de los planetas: biblioteca Astronomy Engine, como en la escena.',
    'pt-BR':
      'Posições dos planetas: biblioteca Astronomy Engine, como na cena.',
  },
  ringLine: {
    en: 'Edge of the ring: Voyager 2, starlight seen through the rings on 25 August 1981 (PDS Ring-Moon Systems Node).',
    fr: 'Bord de l’anneau : Voyager 2, lumière d’une étoile vue à travers les anneaux le 25 août 1981 (PDS Ring-Moon Systems Node).',
    es: 'Borde del anillo: Voyager 2, luz de una estrella vista a través de los anillos el 25 de agosto de 1981 (PDS Ring-Moon Systems Node).',
    'pt-BR':
      'Borda do anel: Voyager 2, luz de uma estrela vista através dos anéis em 25 de agosto de 1981 (PDS Ring-Moon Systems Node).',
  },
  cometLine: {
    en: 'Comet: position from JPL Horizons, tail length set by a dated reading ({label}), read on {date}.',
    fr: 'Comète : position de JPL Horizons, longueur de queue réglée sur un relevé daté ({label}), lu le {date}.',
    es: 'Cometa: posición de JPL Horizons, longitud de la cola ajustada a una medida fechada ({label}), consultada el {date}.',
    'pt-BR':
      'Cometa: posição do JPL Horizons, comprimento da cauda ajustado a uma medida datada ({label}), consultada em {date}.',
  },
  eclipseLine: {
    en: '{publisher}, “{title}”, read on {date}.',
    fr: '{publisher}, « {title} », lu le {date}.',
    es: '{publisher}, «{title}», consultado el {date}.',
    'pt-BR': '{publisher}, “{title}”, consultado em {date}.',
  },
  editionNote: {
    en: 'Image dates quoted from the product sheets of the imagery editions, not computed. Sources:',
    fr: 'Dates des images citées depuis les fiches de produit des éditions d’imagerie, et non calculées. Sources :',
    es: 'Fechas de las imágenes citadas de las fichas de producto de las ediciones de imágenes, no calculadas. Fuentes:',
    'pt-BR':
      'Datas das imagens citadas das fichas de produto das edições de imagens, não calculadas. Fontes:',
  },
  pupilSheet: {
    en: 'Pupil sheet',
    fr: 'Fiche élève',
    es: 'Ficha del alumno',
    'pt-BR': 'Ficha do aluno',
  },
  pupilLink: {
    en: 'Address of the scene:',
    fr: 'Adresse de la scène :',
    es: 'Dirección de la escena:',
    'pt-BR': 'Endereço da cena:',
  },
  formatSource: {
    en: 'Format of this sheet',
    fr: 'Format de cette fiche',
    es: 'Formato de esta ficha',
    'pt-BR': 'Formato desta ficha',
  },
  formatText: {
    en: 'The layout follows ESA’s “teach with space” sheets, which the ESERO network relays to teachers. Reference read on {date}:',
    fr: 'La présentation suit les fiches « teach with space » de l’ESA, que le réseau ESERO relaie auprès des enseignants. Référence lue le {date} :',
    es: 'La presentación sigue las fichas «teach with space» de la ESA, que la red ESERO hace llegar a los docentes. Referencia consultada el {date}:',
    'pt-BR':
      'A apresentação segue as fichas “teach with space” da ESA, que a rede ESERO divulga aos professores. Referência consultada em {date}:',
  },
  all: {
    en: 'All activities',
    fr: 'Toutes les activités',
    es: 'Todas las actividades',
    'pt-BR': 'Todas as atividades',
  },
} as const satisfies Record<string, DocText>;

const SUBJECT: Record<ActivityRecord['subjects'][number], DocText> = {
  physics: { en: 'physics', fr: 'physique', es: 'física', 'pt-BR': 'física' },
  geography: {
    en: 'geography',
    fr: 'géographie',
    es: 'geografía',
    'pt-BR': 'geografia',
  },
  mathematics: {
    en: 'mathematics',
    fr: 'mathématiques',
    es: 'matemáticas',
    'pt-BR': 'matemática',
  },
  earthScience: {
    en: 'Earth science',
    fr: 'sciences de la Terre',
    es: 'ciencias de la Tierra',
    'pt-BR': 'ciências da Terra',
  },
  astronomy: {
    en: 'astronomy',
    fr: 'astronomie',
    es: 'astronomía',
    'pt-BR': 'astronomia',
  },
};

const DIFFICULTY: Record<ActivityRecord['difficulty'], DocText> = {
  easy: { en: 'easy', fr: 'facile', es: 'fácil', 'pt-BR': 'fácil' },
  medium: { en: 'medium', fr: 'moyenne', es: 'media', 'pt-BR': 'média' },
  hard: { en: 'hard', fr: 'difficile', es: 'difícil', 'pt-BR': 'difícil' },
};

type Level = NonNullable<
  ActivityRecord['parts'][number]['questions'][number]['level']
>;

/** Les niveaux de lecture, tels que la fiche les nomme (pas 3, choix de l'utilisateur). */
const LEVEL: Record<Level, DocText> = {
  high: {
    en: 'To go further, upper secondary:',
    fr: 'Pour aller plus loin, lycée :',
    es: 'Para ir más lejos, bachillerato:',
    'pt-BR': 'Para ir além, ensino médio:',
  },
  advanced: {
    en: 'To go further, advanced:',
    fr: 'Pour aller plus loin, niveau avancé :',
    es: 'Para ir más lejos, nivel avanzado:',
    'pt-BR': 'Para ir além, nível avançado:',
  },
};

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

export interface ActivityPageInputs {
  activities: readonly ActivityRecord[];
  tours: readonly TourScript[];
  config: CelestialConfig;
  origin: string;
}

const activitySlug = (activity: Pick<ActivityRecord, 'id'>): string =>
  `${ACTIVITIES_SLUG}/${activity.id}`;

/** La scène que l'élève ouvre : la page de la Terre dans la langue de la fiche, et sa visite. */
export function activitySceneHref(
  activity: Pick<ActivityRecord, 'tour'>,
  locale: Locale
): string {
  return `/${bodyPagePath('earth', locale)}/?tour=${activity.tour}`;
}

/** Les valeurs que Galaxy calcule sur des positions, et celles qui viennent d'astronomy-engine. */
const MOTION_KINDS: ReadonlySet<string> = new Set([
  'retrograde',
  'sunlightRange',
  'planetSeason',
]);
const COMPUTED_KINDS: ReadonlySet<string> = new Set([
  ...MOTION_KINDS,
  'comet',
  'ringEdge',
]);

const list = (items: readonly string[], ordered = false): string => {
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag}>${items.map((item) => `<li>${item}</li>`).join('')}</${tag}>`;
};

function factLines(
  activity: ActivityRecord,
  config: CelestialConfig,
  locale: Locale
): { lines: string[]; latest: string; computed: boolean } {
  const seen = new Set<string>();
  let computed = false;
  const lines: string[] = [];
  let latest = '';
  for (const value of Object.values(activity.values)) {
    if (value.kind === 'imageryEdition') {
      const key = `${value.body}.edition.${value.edition}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const tileset = editionTileset(value.body, value.edition);
      if (!tileset?.verified)
        throw new Error(`activité ${activity.id} : ${key} sans fiche relue`);
      lines.push(
        escapeHtml(
          fill(TEXT.editionLine[locale], {
            title: tileset.title,
            credit: tileset.credit,
            date: longDay(tileset.verified, locale),
          })
        )
      );
      if (tileset.verified > latest) latest = tileset.verified;
      continue;
    }
    if (value.kind === 'missionEvent') {
      const { craft, event, body, occurrence } = value;
      const detail = activityEvent({ craft, event, body, occurrence })?.detail;
      const mission = SPACECRAFT_MISSIONS.find((m) => m.name === craft);
      if (!detail || !mission)
        throw new Error(
          `activité ${activity.id} : ${craft} ${event} sans relevé`
        );
      const key = `${craft}.${detail.solution}`;
      if (!seen.has(key)) {
        seen.add(key);
        lines.push(
          escapeHtml(
            fill(TEXT.eventLine[locale], {
              craft: mission.displayName[locale],
              solution: detail.solution,
              date: longDay(detail.retrieved, locale),
            })
          )
        );
      }
      if (detail.retrieved > latest) latest = detail.retrieved;
    }
    if (value.kind === 'transit1769' && !seen.has('1769')) {
      seen.add('1769');
      for (const { by, title, url } of Object.values(SOURCES_1769))
        lines.push(
          `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
            fill(TEXT.transitLine[locale], { who: `${by}, ${title}` })
          )}</a>`
        );
      if (TRANSITS_READ > latest) latest = TRANSITS_READ;
    }
    if (value.kind === 'fireball' && !seen.has(FIREBALL_FILE.source.url)) {
      const { publisher, url } = FIREBALL_FILE.source;
      seen.add(url);
      lines.push(
        `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
          fill(TEXT.fireballLine[locale], {
            publisher,
            date: longDay(FIREBALL_FILE.retrieved, locale),
          })
        )}</a>`
      );
      if (FIREBALL_FILE.retrieved > latest) latest = FIREBALL_FILE.retrieved;
    }
    if (value.kind === 'meteorites' && !seen.has(METEORITE_FILE.source.url)) {
      const { publisher, title, author, licence, url } = METEORITE_FILE.source;
      seen.add(url);
      lines.push(
        `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
          fill(TEXT.meteoriteLine[locale], {
            publisher,
            title,
            author,
            licence,
            date: longDay(METEORITE_FILE.retrieved, locale),
          })
        )}</a>`
      );
      if (METEORITE_FILE.retrieved > latest) latest = METEORITE_FILE.retrieved;
    }
    if (value.kind === 'route' && !seen.has(`route ${value.route}`)) {
      const { label, url, asOf } = routeSource(value.route);
      seen.add(`route ${value.route}`);
      lines.push(
        `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
          fill(TEXT.routeLine[locale], {
            route: value.route,
            label,
            date: longDay(asOf, locale),
          })
        )}</a>`
      );
      if (asOf > latest) latest = asOf;
    }
    if (value.kind === 'sample')
      for (const sample of returnedSamples.samples) {
        if (!value.missions.includes(sample.id)) continue;
        // La première source d'un échantillon est celle qui le pèse.
        const key = sample.sources[0] as keyof typeof returnedSamples.sources;
        const { publisher, title, url, retrieved } =
          returnedSamples.sources[key];
        if (seen.has(url)) continue;
        seen.add(url);
        lines.push(
          `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
            fill(TEXT.sampleLine[locale], {
              publisher,
              title,
              date: longDay(retrieved, locale),
            })
          )}</a>`
        );
        if (retrieved > latest) latest = retrieved;
      }
    if (value.kind === 'spotDrift' && !seen.has(SPOT_SOURCE.url)) {
      const { publisher, title, url, accessed } = SPOT_SOURCE;
      seen.add(url);
      lines.push(
        `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
          fill(TEXT.spotLine[locale], {
            publisher,
            title,
            date: longDay(accessed, locale),
          })
        )}</a>`
      );
      if (accessed > latest) latest = accessed;
    }
    if (value.kind === 'ringEdge' && !seen.has(RING_SOURCE_URL)) {
      seen.add(RING_SOURCE_URL);
      lines.push(
        `<a href="${escapeHtml(RING_SOURCE_URL)}" rel="noopener noreferrer">${escapeHtml(TEXT.ringLine[locale])}</a>`
      );
    }
    if (value.kind === 'comet') {
      const tail = (COMET_TAILS as Record<string, CometTailFacts>)[value.body];
      const url = tail?.observed?.url;
      if (!tail || !url)
        throw new Error(
          `activité ${activity.id} : ${value.body} sans longueur de queue relevée`
        );
      if (!seen.has(url)) {
        seen.add(url);
        lines.push(
          `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
            fill(TEXT.cometLine[locale], {
              label: tail.observed!.label,
              date: longDay(COMET_READINGS_ACCESSED, locale),
            })
          )}</a>`
        );
      }
      if (COMET_READINGS_ACCESSED > latest) latest = COMET_READINGS_ACCESSED;
    }
    if (COMPUTED_KINDS.has(value.kind)) computed = true;
    if (MOTION_KINDS.has(value.kind) && !seen.has('motion')) {
      seen.add('motion');
      lines.push(escapeHtml(TEXT.motionLine[locale]));
    }
    if (value.kind === 'solarEclipse' && !seen.has(ECLIPSE_TABLE_SOURCE.url)) {
      const { publisher, title, url, accessed } = ECLIPSE_TABLE_SOURCE;
      seen.add(url);
      lines.push(
        `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(
          fill(TEXT.eclipseLine[locale], {
            publisher,
            title,
            date: longDay(accessed, locale),
          })
        )}</a>`
      );
      if (accessed > latest) latest = accessed;
    }
    // Les faits que la valeur LIT dans le catalogue : un fait seul, ou les deux périodes d'un rapport.
    const read: { body: string; fact: keyof typeof QUANTITY }[] =
      value.kind === 'fact'
        ? [{ body: value.body, fact: value.fact }]
        : value.kind === 'factRatio'
          ? [
              { body: value.outer, fact: value.fact },
              { body: value.inner, fact: value.fact },
            ]
          : value.kind === 'angularSize'
            ? [
                { body: value.body, fact: 'radiusKm' },
                { body: value.distanceOf, fact: 'distanceAU' },
              ]
            : value.kind === 'lightTime'
              ? [{ body: value.body, fact: 'distanceAU' }]
              : value.kind === 'gravity'
                ? [
                    { body: value.body, fact: 'massKg' },
                    { body: value.body, fact: 'radiusKm' },
                    ...(value.quantity === 'timesWeakerThanEarth' ||
                    value.quantity.startsWith('jump')
                      ? ([
                          { body: 'earth', fact: 'massKg' },
                          { body: 'earth', fact: 'radiusKm' },
                        ] as const)
                      : []),
                  ]
                : value.kind === 'spin'
                  ? [
                      { body: value.body, fact: 'rotationPeriod' },
                      { body: value.body, fact: 'orbitPeriodDays' },
                    ]
                  : value.kind === 'fireball' ||
                      value.kind === 'route' ||
                      value.kind === 'transit1769' ||
                      value.kind === 'meteorites' ||
                      value.kind === 'sample'
                    ? []
                    : value.kind === 'spotDrift'
                      ? value.quantity === 'starTurnDays'
                        ? [{ body: 'earth', fact: 'orbitPeriodDays' }]
                        : []
                      : value.kind === 'orbitRadius'
                        ? [
                            { body: value.body, fact: 'massKg' },
                            ...(value.resonance
                              ? ([
                                  {
                                    body: value.resonance.moon,
                                    fact: 'orbitPeriodDays',
                                  },
                                ] as const)
                              : []),
                          ]
                        : value.kind === 'synodic'
                          ? [
                              { body: value.inner, fact: 'orbitPeriodDays' },
                              { body: value.outer, fact: 'orbitPeriodDays' },
                            ]
                          : value.kind === 'centralMass'
                            ? [
                                { body: value.moon, fact: 'distanceAU' },
                                { body: value.moon, fact: 'orbitPeriodDays' },
                                { body: 'earth', fact: 'massKg' },
                              ]
                            : value.kind === 'missionEvent' &&
                                value.body !== undefined &&
                                value.quantity !== 'speedKmS'
                              ? [{ body: value.body, fact: 'radiusKm' }]
                              : [];
    for (const { body: bodyId, fact } of read) {
      const key = `${bodyId}.${fact}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const provenance = catalogueFactProvenance(config, bodyId, fact);
      const source = provenance && factSource(provenance.source);
      if (!source)
        throw new Error(`activité ${activity.id} : ${key} sans source`);
      const body = flattenBodies(config).get(bodyId)?.displayName?.[locale];
      if (!body)
        throw new Error(`activité ${activity.id} : corps ${bodyId} sans nom`);
      lines.push(
        escapeHtml(
          fill(TEXT.factLine[locale], {
            body,
            quantity:
              QUANTITY[fact][locale] +
              (provenance?.method !== 'derived'
                ? ''
                : fact === 'radiusKm'
                  ? HALVED[locale]
                  : fact === 'massKg'
                    ? WEIGHED[locale]
                    : DERIVED[locale]),
            publisher: source.publisher,
            title: source.title,
            date: longDay(source.accessed, locale),
          })
        )
      );
      if (source.accessed > latest) latest = source.accessed;
    }
  }
  return { lines, latest, computed };
}

function activityPage(
  activity: ActivityRecord,
  inputs: ActivityPageInputs,
  locale: Locale
): DocPage {
  const { config, origin } = inputs;
  const values: Record<string, EvaluatedValue> = evaluateActivityValues(
    activity,
    catalogueFactReader(config),
    catalogueEditionReader,
    catalogueEventReader,
    catalogueSpotReader,
    catalogueCometReader,
    catalogueRingEdgeReader,
    catalogueFireballReader,
    catalogueRouteReader,
    METEORITE_FILE
  );
  const text = (t: DocText | Record<Locale, string>): string =>
    escapeHtml(t[locale]);
  const slotted = (t: Record<Locale, string>): string =>
    escapeHtml(fillSlots(t[locale], values, locale));
  // Un prolongement gradué (pas 3) porte son niveau EN TÊTE de la question, dans le corrigé comme
  // sur la fiche élève : c'est la même question, pour un autre lecteur.
  const levelTag = (level: Level | undefined): string =>
    level === undefined
      ? ''
      : `<span class="activity-level">${escapeHtml(LEVEL[level][locale])}</span> `;
  const tour = inputs.tours.find((t) => t.id === activity.tour);
  if (!tour) throw new Error(`activité ${activity.id} : visite inconnue`);
  const sceneHref = activitySceneHref(activity, locale);
  const sceneUrl = `${origin}${sceneHref}`;

  const glance = `<dl class="activity-glance">${[
    [
      TEXT.subjects,
      activity.subjects.map((s) => SUBJECT[s][locale]).join(', '),
    ],
    [
      TEXT.ages,
      fill(TEXT.agesValue[locale], {
        from: String(activity.ages.from),
        to: String(activity.ages.to),
      }),
    ],
    [TEXT.difficulty, DIFFICULTY[activity.difficulty][locale]],
    [
      TEXT.duration,
      fill(TEXT.minutes[locale], { n: String(activity.durationMinutes) }),
    ],
  ]
    .map(
      ([label, value]) =>
        `<div><dt>${escapeHtml((label as DocText)[locale])}</dt><dd>${escapeHtml(value as string)}</dd></div>`
    )
    .join('')}<div><dt>${text(TEXT.material)}</dt><dd>${list(
    activity.material.map(text)
  )}</dd></div><div><dt>${text(TEXT.scene)}</dt><dd><a href="${escapeHtml(sceneHref)}">${escapeHtml(tour.title[locale])}</a></dd></div></dl>`;

  const facts = factLines(activity, config, locale);
  const teacher = activity.parts
    .map(
      (part, index) =>
        `<h3>${index + 1}. ${text(part.title)}</h3><p>${text(part.teacher)}</p>` +
        `<h4>${text(TEXT.answerKey)}</h4><dl class="activity-answers">${part.questions
          .map(
            (q) =>
              `<div><dt>${levelTag(q.level)}${slotted(q.prompt)}</dt><dd>${slotted(q.answer)}</dd></div>`
          )
          .join('')}</dl>`
    )
    .join('');
  const computed =
    `<p class="activity-note">${escapeHtml(
      activity.years
        ? fill(TEXT.computedNote[locale], {
            from: String(activity.years.from),
            to: String(activity.years.to),
          })
        : Object.values(activity.values).some(
              (v) => v.kind === 'imageryEdition'
            )
          ? TEXT.editionNote[locale]
          : Object.values(activity.values).some(
                (v) => v.kind === 'missionEvent'
              )
            ? TEXT.eventNote[locale]
            : Object.values(activity.values).some(
                  (v) => v.kind === 'solarEclipse'
                )
              ? TEXT.eclipseNote[locale]
              : Object.values(activity.values).some(
                    (v) => v.kind === 'fireball'
                  )
                ? TEXT.fireballNote[locale]
                : Object.values(activity.values).some(
                      (v) => v.kind === 'transit1769'
                    )
                  ? TEXT.transitNote[locale]
                  : Object.values(activity.values).some(
                        (v) => v.kind === 'meteorites'
                      )
                    ? TEXT.meteoriteNote[locale]
                    : Object.values(activity.values).some(
                          (v) => v.kind === 'sample'
                        )
                      ? TEXT.sampleNote[locale]
                      : Object.values(activity.values).some(
                            (v) => v.kind === 'route'
                          )
                        ? TEXT.routeNote[locale]
                        : facts.computed
                          ? TEXT.skyNote[locale]
                          : TEXT.factsNote[locale]
    )}</p>` + list(facts.lines);

  const pupil =
    `<p class="activity-pupil-title">${text(activity.title)}</p>` +
    `<p>${text(TEXT.pupilLink)} <span class="activity-url">${escapeHtml(sceneUrl)}</span></p>` +
    activity.parts
      .map(
        (part, index) =>
          `<h3>${index + 1}. ${text(part.title)}</h3>` +
          list(part.steps.map(slotted), true) +
          part.questions
            .map(
              (q) =>
                `<p class="activity-question">${levelTag(q.level)}${slotted(q.prompt)}</p><div class="activity-lines" aria-hidden="true"></div>`
            )
            .join('')
      )
      .join('');

  const format = `<p>${escapeHtml(
    fill(TEXT.formatText[locale], {
      date: longDay(ESA_FORMAT_SOURCE.accessed, locale),
    })
  )} <a href="${escapeHtml(ESA_FORMAT_SOURCE.url)}" rel="noopener noreferrer">${escapeHtml(ESA_FORMAT_SOURCE.publisher)}, ${escapeHtml(ESA_FORMAT_SOURCE.title)}</a>.</p><p class="activity-screen-only"><a href="${docPath(ACTIVITIES_SLUG, locale)}">${text(TEXT.all)}</a></p>`;

  const slug = activitySlug(activity);
  return {
    slug,
    locale,
    canonical: `${origin}${docPath(slug, locale)}`,
    title: activity.title[locale],
    description: trimForMeta(activity.summary[locale], 160),
    updated: facts.latest,
    body: [
      `      <p>${text(activity.summary)}</p>`,
      docSection('at-a-glance', TEXT.atAGlance[locale], glance),
      docSection(
        'objectives',
        TEXT.objectives[locale],
        list(activity.objectives.map(text))
      ),
      docSection('teacher', TEXT.teacherGuide[locale], teacher + computed),
      docSection('pupil', TEXT.pupilSheet[locale], pupil).replace(
        '<h2 id="pupil">',
        '<h2 id="pupil" class="activity-pupil">'
      ),
      docSection('format', TEXT.formatSource[locale], format),
    ].join('\n'),
  };
}

function indexPage(inputs: ActivityPageInputs, locale: Locale): DocPage {
  const items = inputs.activities.map(
    (activity) =>
      `<a href="${docPath(activitySlug(activity), locale)}">${escapeHtml(activity.title[locale])}</a>: ${escapeHtml(activity.summary[locale])}`
  );
  const updated = inputs.activities
    .map((a) => factLines(a, inputs.config, locale).latest)
    .sort()
    .at(-1)!;
  return {
    slug: ACTIVITIES_SLUG,
    locale,
    canonical: `${inputs.origin}${docPath(ACTIVITIES_SLUG, locale)}`,
    title: TEXT.indexTitle[locale],
    description: TEXT.indexDescription[locale],
    updated,
    body: `      <p>${escapeHtml(TEXT.indexIntro[locale])}</p>\n      <section>${list(items)}</section>`,
  };
}

/** L'index et une page par activité, dans une langue. */
export function activityPages(
  inputs: ActivityPageInputs,
  locale: Locale
): DocPage[] {
  return [
    indexPage(inputs, locale),
    ...inputs.activities.map((activity) =>
      activityPage(activity, inputs, locale)
    ),
  ];
}
