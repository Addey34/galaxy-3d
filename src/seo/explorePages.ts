/**
 * `/explore/` : la porte d'entrée d'un NOUVEAU visiteur (GAL-PRODUCT-MATURITY-002). Ni `/research/` (vérifier et
 * citer) ni `/activities/` (la classe) ne répondaient à « que puis-je explorer, et par où commencer ». Une page
 * de documentation de plus, sans script : la scène à la racine reste inchangée.
 *
 * Chaque chemin proposé est un permalien que l'application lit déjà, ou un geste nommé avec le libellé même du
 * bouton (lu dans les dictionnaires). Les visites, les expériences du laboratoire et leurs nombres sont reçus du
 * registre par le plugin de `vite.config.ts` : rien n'est recopié ici. `explorePages.test.ts` relit chaque
 * adresse avec les analyseurs de l'application.
 *
 * Module PUR : données en entrée, pages en sortie.
 */
import { messages } from '@/i18n/allDictionaries';
import type { MessageKey, Locale } from '@/i18n/locales';
import { bodyPagePath, escapeHtml } from './bodyLandingPage';
import {
  ACTIVITIES_SLUG,
  EXPLORE_SLUG,
  MISSIONS_SLUG,
  PLACES_SLUG,
  docPath,
  docSection,
  type DocPage,
  type DocText,
} from './documentPage';

export interface ExplorePageInputs {
  origin: string;
  /** Date ISO des données publiées, la même que `/sources`. */
  updated: string;
  /** Les visites, dans l'ordre du catalogue, avec leur titre dans les quatre langues. */
  tours: readonly { id: string; title: DocText }[];
  /** Les expériences du laboratoire (`ui/labExperiments`) : seules leurs clés de texte. */
  experiments: readonly { titleKey: MessageKey; blurbKey: MessageKey }[];
}

/**
 * Les adresses proposées, SANS la page de corps : `corps` puis la requête. Chacune est relue par le test avec
 * l'analyseur de l'application qui la sert.
 */
export const EXPLORE_VIEWS = {
  app: { body: 'earth', query: '' },
  earth: { body: 'earth', query: '' },
  weather: { body: 'earth', query: 'preset=earth-weather' },
  trueScale: { body: 'earth', query: 'mode=explo' },
  // Une pleine lune (3 janvier 2026, 10:03 UTC) : à la date du jour, le cratère peut être dans la nuit.
  moonPlace: {
    body: 'moon',
    query: 'mode=explo&date=2026-01-03T10:00:00Z&place=Tycho',
  },
  mars: { body: 'mars', query: '' },
  pluto: { body: 'pluto', query: '' },
  neighbourhood: { body: 'earth', query: 'view=neighbourhood' },
  system: { body: 'earth', query: 'view=system&host=trappist-1' },
  deepSpace: { body: 'earth', query: 'view=deepspace' },
} as const;

export function exploreHref(
  view: { body: string; query: string },
  locale: Locale
): string {
  const path = `/${bodyPagePath(view.body, locale)}/`;
  return view.query ? `${path}?${view.query}` : path;
}

const TEXT = {
  title: {
    en: 'Explore Galaxy',
    fr: 'Découvrir Galaxy',
    es: 'Descubrir Galaxy',
    'pt-BR': 'Conhecer a Galaxy',
  },
  description: {
    en: 'What you can explore in Galaxy and how to start: the Earth, the solar system and its missions, surfaces and relief, a science laboratory, neighbouring stars, guided tours.',
    fr: 'Ce que vous pouvez explorer dans Galaxy et par où commencer : la Terre, le système solaire et ses missions, surfaces et relief, laboratoire, étoiles proches, visites guidées.',
    es: 'Qué se puede explorar en Galaxy y por dónde empezar: la Tierra, el sistema solar y sus misiones, superficies y relieve, un laboratorio, estrellas cercanas y visitas guiadas.',
    'pt-BR':
      'O que dá para explorar na Galaxy e por onde começar: a Terra, o sistema solar e suas missões, superfícies e relevo, um laboratório, estrelas próximas e visitas guiadas.',
  },
  intro: {
    en: 'Galaxy is an interactive 3D view of the solar system and its neighbourhood that runs in the browser: you move through it, change the date, and read where what you see comes from. It needs JavaScript and WebGL. Each link below opens the application in this language.',
    fr: 'Galaxy est une vue 3D interactive du système solaire et de son voisinage, dans le navigateur : on s’y déplace, on change la date et on lit d’où vient ce qu’on voit. Il faut JavaScript et WebGL. Chaque lien ci-dessous ouvre l’application dans cette langue.',
    es: 'Galaxy es una vista 3D interactiva del sistema solar y de su entorno que funciona en el navegador: te mueves por ella, cambias la fecha y lees de dónde viene lo que ves. Necesita JavaScript y WebGL. Cada enlace siguiente abre la aplicación en este idioma.',
    'pt-BR':
      'A Galaxy é uma visão 3D interativa do sistema solar e de sua vizinhança que roda no navegador: você se move por ela, muda a data e lê de onde vem o que vê. Ela precisa de JavaScript e WebGL. Cada link abaixo abre o aplicativo neste idioma.',
  },
  startHeading: {
    en: 'Start here',
    fr: 'Commencer',
    es: 'Empezar',
    'pt-BR': 'Começar',
  },
  open: {
    en: 'Open the application',
    fr: 'Ouvrir l’application',
    es: 'Abrir la aplicación',
    'pt-BR': 'Abrir o aplicativo',
  },
  gestures: {
    en: 'Drag to turn the view, scroll or pinch to zoom, and click a body to fly to it.',
    fr: 'Glissez pour tourner la vue, utilisez la molette ou pincez pour zoomer, et cliquez un corps pour y voler.',
    es: 'Arrastra para girar la vista, usa la rueda o pellizca para acercar, y haz clic en un cuerpo para volar hasta él.',
    'pt-BR':
      'Arraste para girar a vista, use a roda ou aproxime os dedos para dar zoom, e clique em um corpo para voar até ele.',
  },
  search: {
    en: 'The search button, or the / key, finds bodies, probes, named places, tours and laboratory experiments.',
    fr: 'Le bouton de recherche, ou la touche /, trouve les corps, les sondes, les lieux nommés, les visites et les expériences du laboratoire.',
    es: 'El botón de búsqueda, o la tecla /, encuentra cuerpos, sondas, lugares con nombre, visitas y experimentos del laboratorio.',
    'pt-BR':
      'O botão de busca, ou a tecla /, encontra corpos, sondas, lugares nomeados, visitas e experimentos do laboratório.',
  },
  earthHeading: {
    en: 'The Earth and what happens on it',
    fr: 'La Terre et ce qui s’y passe',
    es: 'La Tierra y lo que ocurre en ella',
    'pt-BR': 'A Terra e o que acontece nela',
  },
  earthLink: {
    en: 'Look at the Earth',
    fr: 'Regarder la Terre',
    es: 'Mirar la Tierra',
    'pt-BR': 'Olhar a Terra',
  },
  weatherLink: {
    en: 'Open the Earth with clouds, rain and temperature on',
    fr: 'Ouvrir la Terre avec nuages, pluie et température affichés',
    es: 'Abrir la Tierra con nubes, lluvia y temperatura activadas',
    'pt-BR': 'Abrir a Terra com nuvens, chuva e temperatura ligadas',
  },
  weather: {
    en: 'The “{weather}” button turns layers on one by one; each shows its source, the real date of its data and its status, and a model is never labelled as an observation. “{events}” adds the earthquakes of the USGS catalogue and the natural events reported by NASA EONET.',
    fr: 'Le bouton « {weather} » allume les couches une à une ; chacune affiche sa source, la date réelle de ses données et son statut, et un modèle n’est jamais présenté comme une observation. « {events} » ajoute les séismes du catalogue de l’USGS et les événements naturels rapportés par NASA EONET.',
    es: 'El botón «{weather}» activa las capas una a una; cada una muestra su fuente, la fecha real de sus datos y su estado, y un modelo nunca se presenta como una observación. «{events}» añade los terremotos del catálogo del USGS y los eventos naturales comunicados por NASA EONET.',
    'pt-BR':
      'O botão “{weather}” liga as camadas uma a uma; cada uma mostra sua fonte, a data real dos dados e seu status, e um modelo nunca é apresentado como observação. “{events}” acrescenta os terremotos do catálogo do USGS e os eventos naturais relatados pelo NASA EONET.',
  },
  spaceHeading: {
    en: 'The solar system and its missions',
    fr: 'Le système solaire et ses missions',
    es: 'El sistema solar y sus misiones',
    'pt-BR': 'O sistema solar e suas missões',
  },
  trueScaleLink: {
    en: 'Open the solar system at true scale',
    fr: 'Ouvrir le système solaire à la vraie échelle',
    es: 'Abrir el sistema solar a escala real',
    'pt-BR': 'Abrir o sistema solar em escala real',
  },
  space: {
    en: 'Planets, moons, small bodies and probes are placed at the date of the scene, which you can move into the past or the future. The educational mode compresses distances so that everything fits; the exploration mode keeps real sizes and distances, so a distant body can be too small to see.',
    fr: 'Planètes, lunes, petits corps et sondes sont placés à la date de la scène, que vous pouvez déplacer dans le passé ou le futur. Le mode éducatif compresse les distances pour que tout tienne ; le mode exploration garde les tailles et distances réelles : un corps lointain peut être trop petit pour être vu.',
    es: 'Planetas, lunas, cuerpos pequeños y sondas se sitúan en la fecha de la escena, que puedes llevar al pasado o al futuro. El modo educativo comprime las distancias para que todo quepa; el modo exploración conserva tamaños y distancias reales, así que un cuerpo lejano puede ser demasiado pequeño para verse.',
    'pt-BR':
      'Planetas, luas, corpos pequenos e sondas são posicionados na data da cena, que você pode levar ao passado ou ao futuro. O modo educativo comprime as distâncias para tudo caber; o modo exploração mantém tamanhos e distâncias reais, então um corpo distante pode ser pequeno demais para ser visto.',
  },
  journalLink: {
    en: 'Open Pluto, then its mission journal',
    fr: 'Ouvrir Pluton, puis son journal de mission',
    es: 'Abrir Plutón y después su diario de misión',
    'pt-BR': 'Abrir Plutão e depois seu diário de missão',
  },
  journal: {
    en: 'The “{journal}” button of a card lists the dated moments and observations of a world’s or a probe’s missions, and shows one of them in the scene.',
    fr: 'Le bouton « {journal} » d’une fiche liste les moments datés et les observations des missions d’un monde ou d’une sonde, et montre l’un d’eux dans la scène.',
    es: 'El botón «{journal}» de una ficha enumera los momentos fechados y las observaciones de las misiones de un mundo o de una sonda, y muestra uno de ellos en la escena.',
    'pt-BR':
      'O botão “{journal}” de uma ficha lista os momentos datados e as observações das missões de um mundo ou de uma sonda, e mostra um deles na cena.',
  },
  missionsLink: {
    en: 'Missions declared by the Planetary Data System',
    fr: 'Les missions déclarées par le Planetary Data System',
    es: 'Las misiones declaradas por el Planetary Data System',
    'pt-BR': 'As missões declaradas pelo Planetary Data System',
  },
  surfaceHeading: {
    en: 'Surfaces and relief',
    fr: 'Surfaces et relief',
    es: 'Superficies y relieve',
    'pt-BR': 'Superfícies e relevo',
  },
  moonLink: {
    en: 'Open the full Moon of 3 January 2026 turned to the crater Tycho, then come closer',
    fr: 'Ouvrir la pleine lune du 3 janvier 2026 tournée vers le cratère Tycho, puis approcher',
    es: 'Abrir la luna llena del 3 de enero de 2026 orientada hacia el cráter Tycho y acercarse',
    'pt-BR':
      'Abrir a lua cheia de 3 de janeiro de 2026 voltada para a cratera Tycho e se aproximar',
  },
  marsLink: {
    en: 'Look at Mars',
    fr: 'Regarder Mars',
    es: 'Mirar Marte',
    'pt-BR': 'Olhar Marte',
  },
  surface: {
    en: 'Come closer and published mosaics are loaded for the worlds that have one, with their source and dates in the banner. Where heights were measured, “{measure}” on the card gives the distance between two points, the elevation profile and the slopes; a point without data is said to be without data.',
    fr: 'En approchant, les mosaïques publiées se chargent pour les mondes qui en ont une, avec leur source et leurs dates dans le bandeau. Là où des hauteurs ont été mesurées, « {measure} » sur la fiche donne la distance entre deux points, le profil d’altitude et les pentes ; un point sans donnée est dit sans donnée.',
    es: 'Al acercarte se cargan los mosaicos publicados de los mundos que tienen uno, con su fuente y sus fechas en el aviso. Donde se midieron alturas, «{measure}» en la ficha da la distancia entre dos puntos, el perfil de altitud y las pendientes; un punto sin datos se indica como tal.',
    'pt-BR':
      'Ao se aproximar, os mosaicos publicados são carregados para os mundos que têm um, com a fonte e as datas no aviso. Onde as alturas foram medidas, “{measure}” na ficha dá a distância entre dois pontos, o perfil de altitude e as declividades; um ponto sem dado é indicado como tal.',
  },
  placesLink: {
    en: 'Pages of great named features',
    fr: 'Les pages des grandes formations nommées',
    es: 'Páginas de las grandes formaciones con nombre',
    'pt-BR': 'Páginas das grandes formações nomeadas',
  },
  labHeading: {
    en: 'The science laboratory ({count} experiments)',
    fr: 'Le laboratoire scientifique ({count} expériences)',
    es: 'El laboratorio científico ({count} experimentos)',
    'pt-BR': 'O laboratório científico ({count} experimentos)',
  },
  lab: {
    en: 'Open it with the “{lab}” button of the application, or type the name of an experiment in the search.',
    fr: 'Il s’ouvre avec le bouton « {lab} » de l’application, ou en tapant le nom d’une expérience dans la recherche.',
    es: 'Se abre con el botón «{lab}» de la aplicación, o escribiendo el nombre de un experimento en la búsqueda.',
    'pt-BR':
      'Ele se abre pelo botão “{lab}” do aplicativo, ou digitando o nome de um experimento na busca.',
  },
  universeHeading: {
    en: 'Neighbouring stars, exoplanets and deep space',
    fr: 'Étoiles voisines, exoplanètes et espace profond',
    es: 'Estrellas vecinas, exoplanetas y espacio profundo',
    'pt-BR': 'Estrelas vizinhas, exoplanetas e espaço profundo',
  },
  neighbourhoodLink: {
    en: 'The stars around the Sun, in 3D',
    fr: 'Les étoiles autour du Soleil, en 3D',
    es: 'Las estrellas alrededor del Sol, en 3D',
    'pt-BR': 'As estrelas ao redor do Sol, em 3D',
  },
  systemLink: {
    en: 'The planetary system of TRAPPIST-1',
    fr: 'Le système planétaire de TRAPPIST-1',
    es: 'El sistema planetario de TRAPPIST-1',
    'pt-BR': 'O sistema planetário de TRAPPIST-1',
  },
  deepLink: {
    en: 'Clusters, nebulae and nearby galaxies',
    fr: 'Amas, nébuleuses et galaxies proches',
    es: 'Cúmulos, nebulosas y galaxias cercanas',
    'pt-BR': 'Aglomerados, nebulosas e galáxias próximas',
  },
  universe: {
    en: 'Exoplanets are catalogue entries of the NASA Exoplanet Archive, drawn from the values the archive publishes, not from images. Deep space objects are placed from a distance published by a cited article.',
    fr: 'Les exoplanètes sont des entrées de catalogue de la NASA Exoplanet Archive, tracées d’après les valeurs que l’archive publie et non d’après des images. Les objets du ciel profond sont placés à partir d’une distance publiée par un article cité.',
    es: 'Los exoplanetas son entradas de catálogo del NASA Exoplanet Archive, dibujadas a partir de los valores que publica el archivo y no de imágenes. Los objetos de espacio profundo se sitúan a partir de una distancia publicada por un artículo citado.',
    'pt-BR':
      'Os exoplanetas são entradas de catálogo do NASA Exoplanet Archive, desenhadas a partir dos valores que o arquivo publica, não de imagens. Os objetos do espaço profundo são posicionados a partir de uma distância publicada por um artigo citado.',
  },
  toursHeading: {
    en: 'Guided tours ({count})',
    fr: 'Visites guidées ({count})',
    es: 'Visitas guiadas ({count})',
    'pt-BR': 'Visitas guiadas ({count})',
  },
  tours: {
    en: 'A tour moves the camera and the date, and explains each step. You can pause it or leave it at any time.',
    fr: 'Une visite déplace la caméra et la date, et explique chaque étape. Vous pouvez la mettre en pause ou la quitter à tout moment.',
    es: 'Una visita mueve la cámara y la fecha, y explica cada paso. Puedes pausarla o salir en cualquier momento.',
    'pt-BR':
      'Uma visita move a câmera e a data e explica cada etapa. Você pode pausar ou sair a qualquer momento.',
  },
  classroomLink: {
    en: 'Printable classroom activities',
    fr: 'Fiches d’activité imprimables pour la classe',
    es: 'Fichas de actividades imprimibles para clase',
    'pt-BR': 'Fichas de atividades imprimíveis para a aula',
  },
  trustHeading: {
    en: 'Where the values come from',
    fr: 'D’où viennent les valeurs',
    es: 'De dónde vienen los valores',
    'pt-BR': 'De onde vêm os valores',
  },
  trust: {
    en: 'Positions are compared with those of NASA/JPL Horizons, and the measured gaps are published body by body. Each value shown on a card cites its source, and the sources page gives the date it was read; when there is no value to publish, the card says why.',
    fr: 'Les positions sont comparées à celles de NASA/JPL Horizons, et les écarts mesurés sont publiés corps par corps. Chaque valeur d’une fiche cite sa source, et la page des sources donne sa date de lecture ; quand aucune valeur n’est publiable, la fiche dit pourquoi.',
    es: 'Las posiciones se comparan con las de NASA/JPL Horizons, y las diferencias medidas se publican cuerpo por cuerpo. Cada valor de una ficha cita su fuente, y la página de fuentes indica su fecha de lectura; cuando no hay valor que publicar, la ficha explica por qué.',
    'pt-BR':
      'As posições são comparadas com as do NASA/JPL Horizons, e as diferenças medidas são publicadas corpo por corpo. Cada valor de uma ficha cita sua fonte, e a página de fontes informa a data de leitura; quando não há valor a publicar, a ficha explica por quê.',
  },
  methodologyLink: {
    en: 'Methodology',
    fr: 'Méthodologie',
    es: 'Metodología',
    'pt-BR': 'Metodologia',
  },
  sourcesLink: {
    en: 'Sources and credits',
    fr: 'Sources et crédits',
    es: 'Fuentes y créditos',
    'pt-BR': 'Fontes e créditos',
  },
} satisfies Record<string, DocText>;

export function explorePage(
  inputs: ExplorePageInputs,
  locale: Locale
): DocPage {
  const text = (key: keyof typeof TEXT): string =>
    escapeHtml(TEXT[key][locale]);
  /** Une phrase dont les emplacements reçoivent un LIBELLÉ de l'application ou un nombre dérivé. */
  const filled = (
    key: keyof typeof TEXT,
    slots: Record<string, string>
  ): string =>
    escapeHtml(
      TEXT[key][locale].replace(/\{(\w+)\}/g, (_, name: string) => {
        const value = slots[name];
        if (value === undefined) throw new Error(`emplacement {${name}} vide`);
        return value;
      })
    );
  const label = (key: MessageKey): string => messages[locale][key];
  const link = (href: string, name: keyof typeof TEXT): string =>
    `<a href="${escapeHtml(href)}">${text(name)}</a>`;
  const view = (
    id: keyof typeof EXPLORE_VIEWS,
    name: keyof typeof TEXT
  ): string => link(exploreHref(EXPLORE_VIEWS[id], locale), name);
  const list = (...items: string[]): string =>
    `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
  const paragraph = (html: string): string => `<p>${html}</p>`;

  const experiments = list(
    ...inputs.experiments.map(
      (e) =>
        `<strong>${escapeHtml(label(e.titleKey))}</strong>: ${escapeHtml(label(e.blurbKey))}`
    )
  );
  const tours = list(
    ...inputs.tours.map(
      (tour) =>
        `<a href="${escapeHtml(exploreHref({ body: 'earth', query: `tour=${tour.id}` }, locale))}">${escapeHtml(tour.title[locale])}</a>`
    )
  );

  return {
    slug: EXPLORE_SLUG,
    locale,
    canonical: `${inputs.origin}${docPath(EXPLORE_SLUG, locale)}`,
    title: TEXT.title[locale],
    description: TEXT.description[locale],
    updated: inputs.updated,
    body: [
      `      ${paragraph(text('intro'))}`,
      docSection(
        'start',
        TEXT.startHeading[locale],
        paragraph(`<strong>${view('app', 'open')}</strong>`) +
          list(text('gestures'), text('search'))
      ),
      docSection(
        'earth',
        TEXT.earthHeading[locale],
        list(view('earth', 'earthLink'), view('weather', 'weatherLink')) +
          paragraph(
            filled('weather', {
              weather: label('weather.trigger.aria'),
              events: label('earthEvents.trigger.aria'),
            })
          )
      ),
      docSection(
        'missions',
        TEXT.spaceHeading[locale],
        list(
          view('trueScale', 'trueScaleLink'),
          view('pluto', 'journalLink'),
          link(docPath(MISSIONS_SLUG, locale), 'missionsLink')
        ) +
          paragraph(text('space')) +
          paragraph(filled('journal', { journal: label('journal.openButton') }))
      ),
      docSection(
        'surfaces',
        TEXT.surfaceHeading[locale],
        list(
          view('moonPlace', 'moonLink'),
          view('mars', 'marsLink'),
          link(docPath(PLACES_SLUG, locale), 'placesLink')
        ) + paragraph(filled('surface', { measure: label('measure.trigger') }))
      ),
      docSection(
        'laboratory',
        TEXT.labHeading[locale].replace(
          '{count}',
          String(inputs.experiments.length)
        ),
        paragraph(filled('lab', { lab: label('lab.open') })) + experiments
      ),
      docSection(
        'universe',
        TEXT.universeHeading[locale],
        list(
          view('neighbourhood', 'neighbourhoodLink'),
          view('system', 'systemLink'),
          view('deepSpace', 'deepLink')
        ) + paragraph(text('universe'))
      ),
      docSection(
        'tours',
        TEXT.toursHeading[locale].replace(
          '{count}',
          String(inputs.tours.length)
        ),
        paragraph(text('tours')) +
          tours +
          paragraph(link(docPath(ACTIVITIES_SLUG, locale), 'classroomLink'))
      ),
      docSection(
        'trust',
        TEXT.trustHeading[locale],
        paragraph(text('trust')) +
          list(
            link(docPath('methodology', locale), 'methodologyLink'),
            link(docPath('sources', locale), 'sourcesLink')
          )
      ),
    ].join('\n'),
  };
}
