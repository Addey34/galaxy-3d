#!/usr/bin/env node
/* global Buffer, console, fetch, process */
/**
 * LES SITES D'ATTERRISSAGE DE LA LUNE ET DE MARS (lot 6, 2026-12-30) : où chaque engin s'est posé, le jour, et la finesse de l'image que
 * Galaxy sert à cet endroit. L'UAI ne nomme presque aucun de ces sites : sans ce fichier, Viking 1 ou Surveyor 1 ne se trouvaient ni dans
 * la recherche ni dans `?place=`, et leurs images fines restaient introuvables.
 *
 *   node scripts/generate-landing-sites.mjs [--check] [--refresh]
 *
 * AUCUNE POSITION N'EST ÉCRITE ICI : chacune est RELUE dans la page qui la publie (cache `.cache/landing-sites/`, `--refresh` la redemande),
 * par un motif qui capture les deux nombres ; un motif qui ne trouve rien est un échec. Lune : la table du NSSDCA, et seulement les engins
 * POSÉS que la sonde LRO a photographiés (note « d ») : Luna 9 et Luna 13 n'ont qu'une position approchée, à 10 km près ou plus, donc aucun
 * point. Mars : la table de l'ODE, les fichiers de parcours de la NASA pour Curiosity et Perseverance, un article pour
 * InSight, dont le RÉSUMÉ est lu dans Europe PMC (une base ouverte faite pour les programmes ; la page de l'éditeur oppose
 * un contrôle anti-robot, qu'on ne contourne pas).
 *
 * LES POINTS D'IMPACT DE LA LUNE (lot 16) viennent de la même table, même règle : la photo de LRO (note « d »). Une exception, LCROSS (note
 * « y ») : son cratère est dans une ombre perpétuelle qu'aucun appareil ne voit, sa position est mesurée par Marshall et al. 2012. Les
 * autres impacts n'ont qu'une position calculée, parfois à des dizaines de km près : aucun point.
 *
 * `imageM` est DÉRIVÉ des jeux de tuiles régionaux livrés : la finesse (m par pixel) de celui dont l'inventaire porte la tuile du site au
 * niveau le plus fin, `null` quand seule la base de la planète le montre.
 *
 * Écrit src/config/landingSites.json ; `--check` n'écrit rien et sort en code 1 si le fichier livré a dérivé.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/config/landingSites.json');
const CACHE = join(ROOT, '.cache/landing-sites');
const KM_PER_DEGREE = {
  moon: (1737.4 * Math.PI) / 180,
  mars: (3396.19 * Math.PI) / 180,
};

const metresBetween = (body, a, b) =>
  1000 *
  KM_PER_DEGREE[body] *
  Math.hypot(
    a.lat - b.lat,
    (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)
  );

const NSSDCA = {
  label: 'NASA NSSDCA',
  url: 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html',
};
const ODE = {
  label: 'NASA PDS, Orbital Data Explorer',
  url: 'https://ode.rsl.wustl.edu/mars/pagehelp/Content/Missions_Instruments/Landing_Sites.htm',
};

/**
 * Spirit et Opportunity : le premier point de leur route (`generate-rover-routes.mjs`, à lancer avant). La table de l'ODE les place à 261 et
 * 134 m de là, dans un autre calage : sur l'image livrée, la route qui en part passe à côté des cratères que ces rovers ont longés.
 * Zhurong : son atterrisseur, mesuré sur la photo livrée par le même script.
 */
const ROUTES = {
  label: 'NASA PDS Geosciences Node',
  url: 'https://an.rsl.wustl.edu/mera/AN/pages/mer/mer_traverse.htm',
};
const routeStart = (name) =>
  JSON.parse(
    readFileSync(join(ROOT, 'public/assets/routes/mars.json'), 'utf8')
  ).routes.find((route) => route.name === name);

/** Le nom de la table du NSSDCA → le nom affiché. Une ligne absente de cette liste est un engin écarté, dit par le journal. */
const MOON_NAMES = {
  'Surveyor 1': 'Surveyor 1',
  'Surveyor 3': 'Surveyor 3',
  'Surveyor 5': 'Surveyor 5',
  'Surveyor 6': 'Surveyor 6',
  'Surveyor 7': 'Surveyor 7',
  'Apollo 11 LM descent stage': 'Apollo 11',
  'Apollo 12 LM descent stage': 'Apollo 12',
  'Apollo 14 LM descent stage': 'Apollo 14',
  'Apollo 15 LM descent stage': 'Apollo 15',
  'Apollo 16 LM descent stage': 'Apollo 16',
  'Apollo 17 LM descent stage': 'Apollo 17',
  'Luna 16': 'Luna 16',
  'Luna 17': 'Luna 17',
  'Luna 20': 'Luna 20',
  'Luna 21': 'Luna 21',
  'Luna 23': 'Luna 23',
  'Luna 24': 'Luna 24',
  "Chang'e 3": "Chang'e 3",
  "Chang'e 4": "Chang'e 4",
  "Chang'e 5": "Chang'e 5",
  "Chang'e 6": "Chang'e 6",
  'Chandrayaan 3': 'Chandrayaan-3',
  SLIM: 'SLIM',
  'Odysseus (IM-1)': 'Odysseus',
  'Blue Ghost 1': 'Blue Ghost 1',
  'Intuitive Machines 2': 'Athena (IM-2)',
};

/** Les engins qui se sont écrasés sur la Lune : même table, même usage. */
const MOON_IMPACTS = {
  'Ranger 6': 'Ranger 6',
  'Ranger 7': 'Ranger 7',
  'Ranger 8': 'Ranger 8',
  'Ranger 9': 'Ranger 9',
  'Apollo 13 S-IVB': 'Apollo 13 S-IVB',
  'Apollo 14 S-IVB': 'Apollo 14 S-IVB',
  'Apollo 15 S-IVB': 'Apollo 15 S-IVB',
  'Apollo 16 S-IVB': 'Apollo 16 S-IVB',
  'Apollo 17 S-IVB': 'Apollo 17 S-IVB',
  'LCROSS Centaur': 'LCROSS Centaur',
  'LCROSS spacecraft': 'LCROSS',
  'GRAIL A': 'GRAIL A',
  'GRAIL B': 'GRAIL B',
  LADEE: 'LADEE',
  Beresheet: 'Beresheet',
  'Longjiang 2': 'Longjiang-2',
  Vikram: 'Vikram',
  'Hakuto-R Mission 1': 'Hakuto-R 1',
  'Luna 25': 'Luna 25',
  'Hakuto-R Mission 2': 'Hakuto-R 2',
};

const epmc = (doi) =>
  `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${doi}%22&resultType=core&format=json`;

const NUMBER = '(-?\\d+(?:\\.\\d+)?)';
const ode = (heading, extra = '') =>
  new RegExp(`${heading}${extra}\\s*${NUMBER}° ([NS])\\s*${NUMBER}° E`);
/**
 * DES ENGINS VUS SUR L'IMAGE LIVRÉE (lot 48, 2027-01-01). La position publiée tombait à côté de l'engin que l'image montre, jusqu'à 1,3 km
 * (Pathfinder, dans un autre calage) : celle-ci est MESURÉE sur nos tuiles, en y recalant par corrélation les vues où l'équipe de HiRISE
 * désigne l'engin (Viking 1 : 0,64 ; Pathfinder : 0,82), puis lue sur l'engin et son ombre. Viking 2 : l'image livrée est voilée, l'engin ne
 * s'y reconnaît pas ; seule la vue d'ensemble s'y recale, à une trentaine de mètres près. `quote` : la page qui montre ou situe l'engin le
 * dit encore ; `awayM` : l'écart à la position de la table, recalculé, sinon le script échoue.
 */
const hirise = (id) => `HiRISE ${id}, NASA/JPL-Caltech/University of Arizona`;
const PHOTOJOURNAL = 'https://science.nasa.gov/photojournal/';
const CONFIRMED =
  'The lander location has been confirmed by overlaying the lander-derived topographic contours';
const seenOnImage = (lat, lon, awayM, quote, table) => ({
  lat,
  lon,
  awayM,
  quote,
  table,
});
/** Mars : nom, jour de l'atterrissage (UTC ; Zhurong : le jour PUBLIÉ, heure de Pékin, 14 mai en UTC), page et motif de la position. */
const MARS = [
  [
    'Viking 1',
    '1976-07-20',
    {
      label: hirise('PSP_001521_2025'),
      url: `${PHOTOJOURNAL}viking-lander-1-thomas-a-mutch-memorial-station-imaged-from-orbit/`,
    },
    seenOnImage(
      22.27293,
      312.04856,
      234,
      CONFIRMED,
      ode('Viking Lander 1 Landing Site')
    ),
  ],
  [
    'Viking 2',
    '1976-09-03',
    {
      label: hirise('PSP_001501_2280'),
      url: `${PHOTOJOURNAL}viking-lander-2-gerald-a-soffen-memorial-station-imaged-from-orbit/`,
    },
    seenOnImage(
      47.669,
      134.2802,
      60,
      CONFIRMED,
      ode('Viking Lander 2 Landing Site')
    ),
  ],
  [
    'Mars Pathfinder',
    '1997-07-04',
    {
      label: hirise('PSP_001890_1995'),
      url: `${PHOTOJOURNAL}mars-pathfinder-landing-site-and-surroundings/`,
    },
    seenOnImage(
      19.07387,
      326.74138,
      1292,
      'Mars Pathfinder Landing Site and Surroundings',
      ode('Pathfinder Landing Site')
    ),
  ],
  [
    'Beagle 2',
    '2003-12-25',
    {
      label: 'Bridges et al. 2017',
      url: 'https://doi.org/10.1098/rsos.170785',
      read: epmc('10.1098/rsos.170785'),
    },
    new RegExp(`${NUMBER}°\\s*E, ${NUMBER}°\\s*N`),
  ],
  ['Spirit', '2004-01-04', ROUTES, 'route-start'],
  ['Opportunity', '2004-01-25', ROUTES, 'route-start'],
  [
    'Phoenix',
    '2008-05-25',
    {
      label: hirise('PSP_008591_2485'),
      url: 'https://www.uahirise.org/dtm/',
      // Le suivi radio, à une soixantaine de mètres de l'engin visible.
      read: 'https://an.rsl.wustl.edu/phx2008/help/landing_site.htm',
    },
    seenOnImage(
      68.21782,
      234.25009,
      129,
      '68.2188 N, 234.2508 E',
      ode('Phoenix Landing Site')
    ),
  ],
  [
    'Curiosity',
    '2012-08-06',
    {
      label: 'NASA/JPL-Caltech, Curiosity',
      url: 'https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints.json',
    },
    'first-waypoint',
  ],
  [
    'InSight',
    '2018-11-26',
    {
      label: 'Golombek et al. 2020',
      url: 'https://doi.org/10.1029/2020EA001248',
      read: epmc('10.1029/2020EA001248'),
    },
    new RegExp(`lander is located at ${NUMBER}°([NS]), ${NUMBER}°E`),
  ],
  [
    'Perseverance',
    '2021-02-18',
    {
      label: 'NASA/JPL-Caltech, Perseverance',
      url: 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json',
    },
    'first-waypoint',
  ],
  [
    'Zhurong',
    '2021-05-15',
    {
      label: 'HiRISE ESP_069665_2055, NASA/JPL-Caltech/University of Arizona',
      url: 'https://www.uahirise.org/dtm/',
    },
    'route-start',
  ],
];

const nmc = (id) =>
  `https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=${id}`;
/** Où chaque jour est PUBLIÉ : le texte cité doit s'y trouver, sinon le script échoue. */
const MARS_DAY = {
  'Viking 1': [nmc('1975-075C'), 'separated from the orbiter on 20 July'],
  'Viking 2': [nmc('1975-083C'), 'separated from the orbiter on 3 September'],
  'Mars Pathfinder': [
    nmc('1996-068A'),
    'impacted at 16:56:55 UT (12:56:55 p.m. EDT) on 4 July 1997',
  ],
  'Beagle 2': [
    'https://science.nasa.gov/photojournal/components-of-beagle-2-flight-system-on-mars/',
    'hardware from the Dec. 25, 2003, arrival at Mars',
  ],
  Spirit: [
    nmc('2003-027A'),
    'landing took place at 04:35 UT on 4 January 2004',
  ],
  Opportunity: [nmc('2003-032A'), 'atmospheric entry on 25 January 2004'],
  Phoenix: [nmc('2007-034A'), 'landing on Mars on 25 May 2008'],
  Curiosity: [nmc('2011-070A'), '05:32 UTC (1:32 EDT) on 6 August'],
  InSight: [nmc('2018-042A'), 'region on 26 November 2018'],
  Perseverance: [nmc('2020-052A'), 'landing took place on 18 February 2021'],
  Zhurong: [
    epmc('10.1038/s41598-021-00647-2'),
    'landed on Mars on February 18 and May 15, 2021',
  ],
};

/**
 * Vénus, Titan, les petits mondes et trois impacts (lot 17). Ici la position est RECOPIÉE, parce que ces textes n'ont pas de forme commune
 * (deux colonnes mêlées par la lecture optique, longitude vers l'ouest, degré lu « 0 ») : chaque entrée cite mot pour mot les passages
 * qui publient la position et le jour (`[page, passage]`), et le script échoue si l'un d'eux n'y est plus.
 *
 * VÉNUS : personne n'a photographié ces engins depuis l'orbite. `withinKm` est le rayon du cercle publié ; `null` : la source ne donne
 * aucune marge. Absent partout ailleurs. Venera 7 n'est pas là : aucune position relue dans une source ouverte. Le livre de la NASA date
 * l'arrivée de Venera 14 du 3 mars et celle de Venera 11 du 15 décembre, contre sa propre phrase (séparée le 23, entrée deux jours après) :
 * le jour de Venera 14 vient du NSSDCA.
 */
const GEOLOGY = {
  label: 'Basilevsky and Weitz 1992, NASA NTRS',
  url: 'https://ntrs.nasa.gov/citations/19930005108',
  read: 'https://ntrs.nasa.gov/api/citations/19930005108/downloads/19930005108.txt',
};
const BOOK = {
  label: 'Beyond Earth, NASA SP-2018-4041',
  url: 'https://www.nasa.gov/wp-content/uploads/2018/09/beyond-earth-tagged.pdf',
};
const nssdcaProbe = (id) => ({ label: 'NASA NSSDCA', url: nmc(id) });
const bioc = (id) =>
  `https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/${id}/unicode`;
const RYUGU_SAMPLES = {
  label: 'Nakamura et al. 2022',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9246647/',
  read: bioc('PMC9246647'),
};
const MASCOT = {
  label: 'Schröder et al. 2022',
  url: 'https://arxiv.org/abs/2209.00856',
  read: 'https://arxiv.org/html/2209.00856',
};
const ABYDOS = {
  label: 'Hoang et al. 2020',
  url: 'https://arxiv.org/abs/2008.03180',
  read: 'https://arxiv.org/html/2008.03180',
};
const DART = {
  label: 'Daly et al. 2023',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10115643/',
  read: bioc('PMC10115643'),
};
const ESA_HUYGENS = {
  label: 'ESA, Huygens landing site',
  url: 'https://sci.esa.int/cassini-huygens/55235-huygens-landing-site',
};
const ESA_SCHIAPARELLI = {
  label: 'ESA, Mars Reconnaissance Orbiter views Schiaparelli landing site',
  url: 'https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Exploration/ExoMars/Mars_Reconnaissance_Orbiter_views_Schiaparelli_landing_site',
};
const VENUS_CIRCLE_KM = 150;

/** Monde → nom, jour, latitude, longitude EST, source, passages, et pour Vénus le rayon du cercle. */
const QUOTED = {
  venus: [
    [
      'Venera 8',
      '1972-07-22',
      -10.7,
      335.25,
      GEOLOGY,
      [
        [GEOLOGY, '10.70°S, 335.25°E'],
        [BOOK, 'flyby bus at 07:40 UT on 22 July 1972'],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Venera 9',
      '1975-10-22',
      31.01,
      291.64,
      GEOLOGY,
      [
        [GEOLOGY, 'at 31.010N,'],
        [GEOLOGY, '291.640E.'],
        [BOOK, 'at 05:13:07 UT on 22 October'],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Venera 10',
      '1975-10-25',
      15.42,
      291.51,
      GEOLOGY,
      [
        [GEOLOGY, 'at 15.42°N,'],
        [GEOLOGY, '291.51'],
        [
          BOOK,
          'from its parent on 23 October and entered the atmosphere two days later',
        ],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Pioneer Venus Large Probe',
      '1978-12-09',
      4.4,
      304,
      nssdcaProbe('1978-078D'),
      [
        [
          nssdcaProbe('1978-078D'),
          'impacted the surface (4.4 N, 304 E) at 19:39:55 UT',
        ],
        [nssdcaProbe('1978-078D'), 'on 9 December at 18:45:32 UT'],
      ],
      null,
    ],
    [
      'Pioneer Venus North Probe',
      '1978-12-09',
      59.3,
      4.8,
      nssdcaProbe('1978-078E'),
      [
        [
          nssdcaProbe('1978-078E'),
          'touched down on the surface (59.3 N, 4.8 E) at',
        ],
        [nssdcaProbe('1978-078E'), 'reached Venus on 9 December 1978'],
      ],
      null,
    ],
    [
      'Pioneer Venus Night Probe',
      '1978-12-09',
      -28.7,
      56.7,
      nssdcaProbe('1978-078F'),
      [
        [
          nssdcaProbe('1978-078F'),
          'touched down on the surface (28.7 S, 56.7 E) at',
        ],
        [nssdcaProbe('1978-078F'), 'reached Venus on 9 December 1978'],
      ],
      null,
    ],
    [
      'Pioneer Venus Day Probe',
      '1978-12-09',
      -31.3,
      317,
      nssdcaProbe('1978-078G'),
      [
        [
          nssdcaProbe('1978-078G'),
          'touched down on the surface (31.3 S, 317 E) at',
        ],
        [nssdcaProbe('1978-078G'), 'reached Venus on 9 December 1978'],
      ],
      null,
    ],
    [
      'Venera 12',
      '1978-12-21',
      -7,
      294,
      BOOK,
      [
        [
          BOOK,
          'at 03:30 UT on 21 December 1978. Landing coordinates were 7° S / 294° E',
        ],
      ],
      null,
    ],
    [
      'Venera 11',
      '1978-12-25',
      -14,
      299,
      BOOK,
      [
        [
          BOOK,
          'On 23 December 1978, the lander separated from the flyby probe and entered the Venusian atmosphere two days later',
        ],
        [BOOK, 'Landing coordinates were 14° S / 299° longitude'],
      ],
      null,
    ],
    [
      'Venera 13',
      '1982-03-01',
      -7.55,
      303.69,
      GEOLOGY,
      [
        [GEOLOGY, 'at 7.55°S,'],
        [GEOLOGY, '303.69°E'],
        [BOOK, 'at 03:57:21 UT on March 1, 1982'],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Venera 14',
      '1982-03-05',
      -13.05,
      310.19,
      GEOLOGY,
      [
        [GEOLOGY, 'at 13.050S, 310.190E'],
        [
          'https://nssdc.gsfc.nasa.gov/imgcat/html/object_page/v14_yg06848.html',
          'at 13 S, 310 E on 5 March 1982',
        ],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Vega 1',
      '1985-06-11',
      8.1,
      175.85,
      GEOLOGY,
      [
        [GEOLOGY, 'at 8.10°N,'],
        [GEOLOGY, '175.85°E'],
        [BOOK, 'at 03:02:54 UT on 11 June 1985'],
      ],
      VENUS_CIRCLE_KM,
    ],
    [
      'Vega 2',
      '1985-06-15',
      -7.14,
      177.67,
      GEOLOGY,
      [
        [GEOLOGY, 'at7.14°S, 177.670E'],
        [BOOK, 'at 03:00:50 UT on 15 June 1985'],
      ],
      VENUS_CIRCLE_KM,
    ],
  ],
  titan: [
    [
      'Huygens',
      '2005-01-14',
      -10.3,
      167.7,
      ESA_HUYGENS,
      [
        [ESA_HUYGENS, '192.3 degrees west, 10.3 degrees south'],
        [BOOK, 'at 09:05:56 UT on 14 January 2005'],
      ],
    ],
  ],
  ryugu: [
    [
      'MASCOT',
      '2018-10-03',
      -22.31,
      317.15,
      MASCOT,
      [
        [MASCOT, '22.31^{\\circ} S and longitude 317.15'],
        [MASCOT, 'On 3 October 2018, a lander was released'],
      ],
    ],
    // Jours publiés, au Japon ; le premier contact a eu lieu le 21 février en UTC.
    [
      'Hayabusa2 TD1',
      '2019-02-22',
      4.3,
      206.47,
      RYUGU_SAMPLES,
      [
        [RYUGU_SAMPLES, 'On the 22nd of February 2019'],
        [RYUGU_SAMPLES, '4.30°N and 206.47°E'],
      ],
    ],
    [
      'Hayabusa2 TD2',
      '2019-07-11',
      10.13,
      300.595,
      RYUGU_SAMPLES,
      [
        [RYUGU_SAMPLES, 'On the 11th of July 2019'],
        [RYUGU_SAMPLES, '10.130°N and 300.595°E'],
      ],
    ],
  ],
  'churyumov-gerasimenko': [
    [
      'Philae',
      '2014-11-12',
      -8.04,
      358.4,
      ABYDOS,
      [
        [ABYDOS, 'Abydos is located at -1.60 ∘ longitude and -8.04 ∘ latitude'],
        [ABYDOS, 'on 12 November 2014'],
      ],
    ],
  ],
};
/** Les trois impacts d'ailleurs que la Lune ; celui de MESSENGER est lu, avec sa source, dans le relevé des contacts. */
const QUOTED_IMPACTS = {
  // « EDM », le nom du module : l'UAI a déjà donné Schiaparelli à un cratère de Mars.
  mars: [
    [
      'Schiaparelli EDM',
      '2016-10-19',
      -2.07,
      353.79,
      ESA_SCHIAPARELLI,
      [
        [
          ESA_SCHIAPARELLI,
          '353.79 degrees east longitude, 2.07 degrees south latitude',
        ],
        [ESA_SCHIAPARELLI, 'at 14:42 GMT on 19 October'],
      ],
    ],
  ],
  dimorphos: [
    [
      'DART',
      '2022-09-26',
      -8.84,
      264.3,
      DART,
      [
        [DART, '8.84 ± 0.45° S, 264.30 ± 0.47° E'],
        [DART, '26 September 2022 at 23:14:24.183'],
      ],
    ],
  ],
};

/**
 * Les sondes dont la TRAJECTOIRE reconstruite s'arrête sur le sol : la position est calculée par `pnpm contacts:generate`. Le même calcul
 * retrouve à 0,01° près six atterrisseurs de Mars, et Rosetta y finit à moins de 10 m de la surface du modèle 3D de la comète.
 */
const RECONSTRUCTED = {
  'near-shoemaker': 'NEAR Shoemaker',
  rosetta: 'Rosetta',
  'osiris-rex': 'OSIRIS-REx',
};

const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

/** Une page, en cache par l'empreinte de son adresse, réduite à son texte. */
async function page(url) {
  mkdirSync(CACHE, { recursive: true });
  const file = join(
    CACHE,
    `${createHash('sha1').update(url).digest('hex').slice(0, 16)}.txt`
  );
  if (!existsSync(file) || refresh) {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'spacecraft-catalogue/1.0 (node)' },
    });
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    writeFileSync(file, await response.text());
  }
  return readFileSync(file, 'utf8');
}

export const pageText = (html) =>
  html
    .replace(/[\r\n]+/g, ' ')
    .replace(/<\/t[rd]>/gi, ' | ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|#160|thinsp);/g, ' ')
    .replace(/&deg;/g, '°')
    .replace(/ +/g, ' ');

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' '
  );
export function isoDay(text) {
  const match = /^(\d{1,2}) (\w+) (\d{4})$/.exec(text.trim());
  const month = MONTHS.indexOf(match?.[2]);
  if (month < 0) throw new Error(`date illisible : ${text}`);
  return `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

const LANDED = {
  kind: /^(Crewed Landing|Soft Landing|Lander)$/,
  names: MOON_NAMES,
  notes: ['d'],
};
const CRASHED = { kind: /^Impact$/, names: MOON_IMPACTS, notes: ['d', 'y'] };

/**
 * L'engin LU SUR L'IMAGE LIVRÉE (lot 48) : latitude, longitude, puis l'écart en mètres au point du NSSDCA, recalculé à chaque passage. Ces
 * images sont recalées sur un modèle de terrain, ou posées telles quelles : l'engin y tombe de quelques mètres à quelques dizaines de mètres
 * du point publié. N'y entrent que les engins qu'on y reconnaît, un corps clair et son ombre, seuls de leur espèce autour du point.
 */
const SEEN_ON_LROC = {
  'Luna 16': [-0.51259, 56.36385, 34],
  'Luna 17': [38.23681, 325.00055, 58],
  'Surveyor 1': [-2.47471, 316.65999, 9],
  "Chang'e 3": [44.12105, 340.48879, 15],
  "Chang'e 5": [43.05864, 308.08523, 43],
  "Chang'e 6": [-41.6383, 206.01441, 11],
};
const LROC_NAC = {
  label: 'NASA NSSDCA, LROC NAC (NASA/GSFC/Arizona State University)',
  url: NSSDCA.url,
};
function readOnImage(site) {
  const seen = SEEN_ON_LROC[site.name];
  if (!seen) return site;
  const [lat, lon, awayM] = seen;
  const away = metresBetween('moon', { lat, lon }, site);
  if (Math.abs(away - awayM) > 1)
    throw new Error(`${site.name} : ${away.toFixed(1)} m du point du NSSDCA`);
  return { ...site, lat, lon, movedM: awayM, source: LROC_NAC };
}

/** Les engins posés, ou écrasés, de la table du NSSDCA dont la position est mesurée (photo de LRO : note « d »). */
export function moonSites(html, { kind, names, notes } = LANDED) {
  const sites = [];
  for (const row of html.split(/<tr[^>]*>/i)) {
    const cells = row
      .split(/<td[^>]*>/i)
      .map((c) => pageText(c).replaceAll('|', '').trim());
    const at = cells.findIndex((c) => kind.test(c));
    if (at < 1) continue;
    const source = cells[at - 1];
    const name = names[source];
    const position = /^(-?[\d.]+), (-?[\d.]+)$/.exec(cells[at + 3] ?? '');
    if (!name || !position || !notes.includes(cells[at + 4])) {
      console.log(`Lune : ${source} écarté (note « ${cells[at + 4]} »)`);
      continue;
    }
    sites.push(
      readOnImage({
        name,
        lat: Number(position[1]),
        lon: Number(position[2]),
        date: isoDay(cells[at + 1]),
        source: NSSDCA,
      })
    );
  }
  const missing = Object.values(names).filter(
    (n) => !sites.some((s) => s.name === n)
  );
  if (missing.length) throw new Error(`NSSDCA : ${missing.join(', ')} absents`);
  return sites;
}

async function marsSites() {
  const sites = [];
  for (const [name, date, source, pattern] of MARS) {
    const [dayUrl, dayText] = MARS_DAY[name];
    if (!pageText(await page(dayUrl)).includes(dayText))
      throw new Error(`${name} : le jour n'est plus publié à ${dayUrl}`);
    let lat;
    let lon;
    const raw =
      pattern === 'route-start' ? '' : await page(source.read ?? source.url);
    if (pattern === 'route-start') {
      ({ lat, lon } = routeStart(name));
      if (lon < 0) lon += 360;
    } else if (pattern === 'first-waypoint') {
      const [first] = JSON.parse(raw).features;
      ({ lat, lon } = first.properties);
      if (first.properties.dist_total_m !== 0)
        throw new Error(`${name} : le premier point n'est pas le départ`);
    } else if (pattern.quote) {
      ({ lat, lon } = pattern);
      if (!pageText(raw).includes(pattern.quote))
        throw new Error(`${name} : « ${pattern.quote} » n'est plus publié`);
      const m = pattern.table.exec(pageText(await page(ODE.url)));
      const away = metresBetween('mars', pattern, {
        lat: Number(m[1]) * (m[2] === 'S' ? -1 : 1),
        lon: Number(m[3]),
      });
      if (Math.abs(away - pattern.awayM) > 2)
        throw new Error(`${name} : ${away.toFixed(0)} m de la table de l'ODE`);
    } else {
      const m = pattern.exec(pageText(raw));
      if (!m) throw new Error(`${name} : position introuvable à ${source.url}`);
      if (m.length === 3) [lon, lat] = [Number(m[1]), Number(m[2])];
      else {
        lat = Number(m[1]) * (m[2] === 'S' ? -1 : 1);
        lon = Number(m[3]);
      }
    }
    sites.push({
      name,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5)),
      date,
      ...(pattern.awayM ? { movedM: pattern.awayM } : {}),
      source: { label: source.label, url: source.url },
    });
  }
  return sites;
}

/** Le texte où l'on cherche un passage. Un livre en PDF passe par `pdftotext` ; ses signes de degré, perdus, sont remis. */
const readTexts = new Map();
function quotedText(source) {
  const url = typeof source === 'string' ? source : (source.read ?? source.url);
  if (!readTexts.has(url)) readTexts.set(url, readText(url));
  return readTexts.get(url);
}

async function readText(url) {
  if (url.includes('/BioC_json/'))
    return JSON.parse(await page(url))
      .flatMap((c) => c.documents)
      .flatMap((d) => d.passages)
      .map((passage) => passage.text)
      .join(' ')
      .replace(/\s+/g, ' ');
  if (!url.endsWith('.pdf'))
    return pageText(await page(url)).replace(/\s+/g, ' ');
  const file = join(
    CACHE,
    `${createHash('sha1').update(url).digest('hex').slice(0, 16)}.pdf`
  );
  mkdirSync(CACHE, { recursive: true });
  if (!existsSync(file) || refresh) {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'spacecraft-catalogue/1.0 (node)' },
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.subarray(0, 5).toString() !== '%PDF-')
      throw new Error(`pas un PDF : ${url}`);
    writeFileSync(file, bytes);
  }
  return execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], {
    maxBuffer: 1 << 26,
  })
    .toString('utf8')
    .replace(/\s+/g, ' ');
}

async function quotedSites(entries) {
  const sites = [];
  const missing = [];
  for (const [name, date, lat, lon, source, proofs, withinKm] of entries) {
    for (const [where, passage] of proofs)
      if (!(await quotedText(where)).includes(passage))
        missing.push(`${name} : « ${passage} »`);
    sites.push({
      name,
      lat,
      lon,
      date,
      source: { label: source.label, url: source.url },
      ...(withinKm === undefined ? {} : { withinKm }),
    });
  }
  if (missing.length)
    throw new Error(
      `passages qui ne sont plus publiés : ${missing.join(' ; ')}`
    );
  return sites;
}

const contacts = JSON.parse(
  readFileSync(join(ROOT, 'src/seo/surfaceContacts.json'), 'utf8')
).contacts;
const reconstructed = (body) =>
  contacts
    .filter((c) => c.body === body && RECONSTRUCTED[c.probe])
    .map((c) => ({
      name: RECONSTRUCTED[c.probe],
      lat: c.latitudeDeg,
      lon: c.longitudeEastDeg,
      date: c.at.slice(0, 10),
      source: {
        label: 'NASA/JPL Horizons',
        url: 'https://ssd.jpl.nasa.gov/horizons/',
      },
    }));

const radiusKm = (body) => {
  const { value } = JSON.parse(
    readFileSync(join(ROOT, `src/registry/entities/${body}.json`), 'utf8')
  ).facts.radiusKm;
  return value.$diameterKm ? value.$diameterKm / 2 : value;
};

/** Largeur cadrée quand 2 km ne vont pas : le cercle de Vénus en entier, le désert de Huygens (carte à 180 m), un quart de rayon d'un petit monde. */
function frameKm(body) {
  if (body === 'venus') return 2 * VENUS_CIRCLE_KM;
  if (body === 'titan') return 60;
  const quarter = radiusKm(body) / 4;
  return quarter < 2 ? Number(quarter.toPrecision(2)) : null;
}

/** La finesse, en mètres par pixel, de l'image régionale qui montre ce point, ou `null`. */
export function imageMetres(body, lat, lon) {
  const signed = lon > 180 ? lon - 360 : lon;
  const dir = join(ROOT, 'src/registry/products/tilesets');
  let best = null;
  for (const file of readdirSync(dir)) {
    const fiche = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (!fiche.regional || fiche.body !== body) continue;
    const inventory = join(
      ROOT,
      'scripts/pending-publication',
      fiche.id,
      'objects.json'
    );
    const level = fiche.service.maxLevel;
    const deg = 180 / 2 ** level;
    const tile = `${level}/${Math.floor((90 - lat) / deg)}/${Math.floor((signed + 180) / deg)}.jpg`;
    const [w, s, e, n] = fiche.coverage.bbox;
    const covered = existsSync(inventory)
      ? // Une tuile complétée par la carte générale (`share`) ne prouve pas que l'image montre CE point ; à un pixel noir près, si :
        // l'ombre de l'atterrisseur de Zhurong.
        JSON.parse(readFileSync(inventory, 'utf8')).objects.some(
          (o) => (o.share ?? 1) === 1 && o.path.endsWith(`/${tile}`)
        )
      : signed > w && signed < e && lat > s && lat < n;
    if (!covered) continue;
    const exact =
      ((KM_PER_DEGREE[body] ?? (radiusKm(body) * Math.PI) / 180) * 1000) /
      fiche.publishedPixelsPerDegree;
    const metres = exact < 2 ? Number(exact.toFixed(1)) : Math.round(exact);
    best = best === null ? metres : Math.min(best, metres);
  }
  return best;
}

const table = await page(NSSDCA.url);
const bodies = {
  moon: moonSites(table),
  mars: await marsSites(),
  venus: await quotedSites(QUOTED.venus),
  titan: await quotedSites(QUOTED.titan),
  eros: reconstructed('eros'),
  ryugu: await quotedSites(QUOTED.ryugu),
  bennu: reconstructed('bennu'),
  'churyumov-gerasimenko': [
    ...(await quotedSites(QUOTED['churyumov-gerasimenko'])),
    ...reconstructed('churyumov-gerasimenko'),
  ],
};
const messenger = contacts.find((c) => c.probe === 'messenger').published;
const impacts = {
  moon: moonSites(table, CRASHED),
  mercury: [
    {
      name: 'MESSENGER',
      lat: messenger.latitudeDeg,
      lon: messenger.longitudeDeg,
      date: messenger.at.slice(0, 10),
      source: { label: messenger.name, url: messenger.url },
    },
  ],
  mars: await quotedSites(QUOTED_IMPACTS.mars),
  dimorphos: await quotedSites(QUOTED_IMPACTS.dimorphos),
};
for (const [body, sites] of [
  ...Object.entries(bodies),
  ...Object.entries(impacts),
]) {
  sites.sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)
  );
  const frame = frameKm(body);
  for (const site of sites) {
    site.imageM = imageMetres(body, site.lat, site.lon);
    if (frame !== null) site.frameKm = frame;
  }
  console.log(
    `${body} : ${sites.length} sites, ${sites.filter((s) => s.imageM).length} sous une image fine ; sans : ${sites
      .filter((s) => !s.imageM)
      .map((s) => s.name)
      .join(', ')}`
  );
}
const text = `${JSON.stringify({ generatedBy: 'pnpm landings:generate', bodies, impacts }, null, 2)}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) {
    console.error(
      'src/config/landingSites.json a dérivé : pnpm landings:generate'
    );
    process.exit(1);
  }
} else writeFileSync(OUT, text);
