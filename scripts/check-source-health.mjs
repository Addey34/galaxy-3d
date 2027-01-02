#!/usr/bin/env node
/* global console, process, fetch, URL, AbortSignal */
/**
 * LES SOURCES DONT CE DÉPÔT DÉPEND SONT-ELLES ENCORE VIVANTES ? Lu, pas supposé.
 *
 * POURQUOI. Trois lots ont été bloqués par une source muette, et les trois fois c'est un sondage
 * À LA MAIN qui l'a révélé : au lot 25, quatre fiches du Master Catalog du NSSDCA servaient leur
 * page « Errors and Messages » en HTTP 200 ; au lot 27, Magellan, Cassini et Galileo faisaient de
 * même. Entre les deux, personne ne regardait. `pnpm ci:health` rend ce service pour la CI ; ce
 * script le rend pour les sources, avec le même principe et les mêmes refus.
 *
 * UN CODE HTTP NE PROUVE RIEN, et c'est tout l'objet. Le NSSDCA sert ses erreurs en 200 ; la
 * réécriture SPA de Firebase rend `index.html` pour tout chemin inconnu. Une source est donc jugée
 * sur un MARQUEUR trouvé dans sa réponse, jamais sur son statut. Chaque marqueur a été LU sur une
 * vraie réponse, et le commentaire dit laquelle.
 *
 * QUATRE VERDICTS, et la distinction est tout l'intérêt :
 *   - VIVANTE : la réponse porte son marqueur ;
 *   - MUETTE : une réponse est arrivée et ne porte PAS son marqueur (code 1). C'est le cas du
 *     NSSDCA, et c'est celui qu'aucun contrôle de statut n'attrape ;
 *   - DÉTOURNÉE : la réponse vient d'un AUTRE hôte, donc d'un portail intercalé (code 2). Mesuré
 *     le 2026-09-29 : nature.com renvoie vers `idp.nature.com/transit`, qui pose un cookie puis
 *     rebondit en JavaScript ; `curl -L` traverse, `fetch` s'arrête là. La dire « muette »
 *     accuserait Nature d'avoir perdu son article, ce qui est faux, et un guetteur qui crie au
 *     loup finit ignoré ;
 *   - NON MESURÉE : rien n'est arrivé, réseau ou délai (code 2). « Je n'ai pas pu mesurer » n'est
 *     PAS « tout va bien », leçon du lot 24 reprise telle quelle.
 *
 * LA LISTE SE DÉRIVE, elle ne s'écrit pas. Elle vient du relevé des faits livré
 * (`src/config/factSources.snapshot.json`, qui enregistre l'`url` de chaque entrée) et des fiches
 * de jeux de tuiles (leur lien `describedby`, c'est-à-dire leurs capabilities WMTS). Ajouter une
 * source au projet l'ajoute donc ici sans que personne y pense, ce qui est exactement ce qui a
 * manqué.
 *
 * Aucune dépendance, aucun `jq` (il n'est pas installé sur la machine de développement), aucun
 * serveur : un `node` nu suffit, comme pour `check-ci-health.mjs`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** L'origine du service de données, lue dans `src/core/galaxyData.ts` (son seul propriétaire). */
const GALAXY_DATA_ORIGIN = (() => {
  const source = readFileSync(join(ROOT, 'src/core/galaxyData.ts'), 'utf8');
  const origin = /GALAXY_DATA_ORIGIN = '([^']+)'/.exec(source)?.[1];
  if (!origin)
    throw new Error(
      'GALAXY_DATA_ORIGIN introuvable dans src/core/galaxyData.ts'
    );
  return origin;
})();

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const asMarkdown = argv.includes('--markdown');
const only = (() => {
  const i = argv.indexOf('--only');
  return i === -1 ? null : argv[i + 1];
})();
const timeoutMs = (() => {
  const i = argv.indexOf('--timeout');
  return i === -1 ? 30_000 : Number(argv[i + 1]);
})();

// ───────────────────────────── les marqueurs ─────────────────────────────

/** Chaque page d'instruments, et un mot qu'elle doit porter. Le registre SPASE compte pour une seule fiche. */
export function payloadPages() {
  const { spacecraft } = JSON.parse(
    readFileSync(join(ROOT, 'scripts/craft-payload-targets.json'), 'utf8')
  );
  const pages = new Map([
    [
      'https://raw.githubusercontent.com/hpde/SMWG/master/Instrument/ACE/CRIS.xml',
      'Cosmic Ray Isotope Spectrometer',
    ],
  ]);
  // Sans sigle, le nom moins sa première lettre : la fiche la met en capitale, pas toujours la page.
  for (const { url, instruments } of Object.values(spacecraft))
    if (url)
      pages.set(url, instruments[0].short ?? instruments[0].name.slice(1));
  return [...pages].map(([url, word]) => ({ url, word }));
}

/** Les fichiers d'où viennent les routes des rovers (lot 41), DÉRIVÉS du fichier livré : l'adresse que chaque route cite. */
export const routePages = () => [
  ...new Set(
    JSON.parse(
      readFileSync(join(ROOT, 'public/assets/routes/mars.json'), 'utf8')
    ).routes.map((route) => route.source.url)
  ),
];

/** Les pages lues pour les frontières du Système solaire (lot 36), avec un mot relu sur chacune le 2026-12-31 ; `frontiers.test` les compare à la carte. */
export const FRONTIER_PAGES = [
  {
    url: 'https://www.esa.int/Enabling_Support/Operations/What_are_Lagrange_points',
    word: '1.5 million',
  },
  {
    url: 'https://science.nasa.gov/solar-system/resources/faq/what-are-lagrange-points/',
    word: 'equilateral triangles',
  },
  {
    url: 'https://science.nasa.gov/mission/voyager/interstellar-mission/',
    word: 'at 94 AU',
  },
  {
    url: 'https://science.nasa.gov/solar-system/oort-cloud/facts/',
    word: '100,000',
  },
  {
    url: 'https://science.nasa.gov/jupiter/jupiter-facts/',
    word: 'as far as Saturn',
  },
  {
    url: 'https://www.nasa.gov/solar-system/cassini-catches-titan-naked-in-the-solar-wind/',
    word: 'Titan spends about 95 percent',
  },
];

/** Les pages dont viennent les coupes (lot 35), et un nombre que chacune doit porter : le premier que `interiors:generate` y cherche. */
export function interiorPages() {
  const { worlds } = JSON.parse(
    readFileSync(join(ROOT, 'scripts/interior-targets.json'), 'utf8')
  );
  const pages = new Map();
  for (const { sources, layers, noteQuotes = [] } of Object.values(worlds))
    for (const { source, quote } of [
      ...layers.flatMap(({ given }) => given ?? []),
      ...noteQuotes,
    ])
      if (!pages.has(sources[source]))
        pages.set(sources[source], quote.match(/[\d.,]{2,}|[A-Za-z]{5,}/)[0]);
  return [...pages].map(([url, word]) => ({ url, word }));
}

/** Les pages des échantillons rapportés (lot 49), hors PDF, et le début de la première phrase que `samples:generate` y cherche. */
export function samplePages() {
  const { sources, samples } = JSON.parse(
    readFileSync(join(ROOT, 'scripts/returned-sample-targets.json'), 'utf8')
  );
  const pages = new Map();
  for (const { source, quote } of samples.flatMap(({ proofs }) => proofs)) {
    const { url } = sources[source];
    if (!pages.has(url) && !url.endsWith('.pdf'))
      pages.set(url, quote.match(/[\d.,]{4,}|[A-Za-z]{5,}/)[0]);
  }
  return [...pages].map(([url, word]) => ({ url, word }));
}

/** L'article que `craters:generate` lit (lot 51) : sa table, servie par l'API d'Europe PMC. */
export const CRATER_PAGES = [
  {
    url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6987741/fullTextXML',
    word: 'Terrestrial Impact Structures',
  },
];

/** Les pages que `cyclones:generate` lit (lot 59), et celle de la NASA qui dit dans quel sens tournent les tempêtes. */
export const CYCLONE_PAGES = [
  {
    url: 'https://www.ncei.noaa.gov/products/international-best-track-archive',
    word: 'IBTrACS',
  },
  { url: 'https://www.nhc.noaa.gov/aboutsshws.php', word: 'Saffir-Simpson' },
  {
    url: 'https://oceanservice.noaa.gov/facts/cyclone.html',
    word: 'North Atlantic',
  },
  {
    url: 'https://spaceplace.nasa.gov/hurricanes/en/',
    word: 'counterclockwise',
  },
];

/** La liste que `flares:generate` lit (lot 60), et la page de la NASA qui dit ce qu'est une éruption. */
export const FLARE_PAGES = [
  {
    url: 'https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/multi/l2/data/xrsf-l2-flrpt_science/csv/',
    word: 'sci_xrsf-l2-flrpt_geo_metadata.json',
  },
  {
    url: 'https://science.nasa.gov/sun/solar-storms-and-flares/',
    word: 'intense burst of radiation',
  },
];

/** Ce que `ancientearth:generate` lit (lot 63), hors archives : les deux fiches de Zenodo, et la page des plaques. */
export const ANCIENT_PAGES = [
  { url: 'https://zenodo.org/records/5460860', word: 'PALEOMAP' },
  { url: 'https://zenodo.org/records/10596610', word: 'PALEOMAP' },
  { url: 'https://github.com/fraxen/tectonicplates', word: 'Nordpil' },
];

/** Ce que `flashes:generate` lit (lot 62), hors PDF : la liste de la NASA, et les pages des cratères neufs. */
export const FLASH_PAGES = [
  {
    url: 'https://www.nasa.gov/meteoroid-environment-office/lunar-impact-monitoring/lunar-impacts/',
    word: 'alamo_lunar_impact_observations443.pdf',
  },
  { url: 'https://arxiv.org/html/2403.19613v1', word: 'NELIOTA' },
  { url: 'https://lroc.im-ldi.com/posts/770', word: '17 March 2013' },
  { url: 'https://lroc.im-ldi.com/posts/810', word: '339.599' },
  { url: 'https://lroc.im-ldi.com/images/1501', word: 'McGetchin' },
];

/** Ce que `tsunamis:generate` lit (lot 67) : les pages qui portent les phrases citées. */
export const TSUNAMI_PAGES = [
  {
    url: 'https://www.tsunami.gov/?page=tsunamiFAQ',
    word: 'Global Historical Tsunami Database',
  },
  {
    url: 'https://www.usgs.gov/centers/pcmsc/science/tsunami-generation-2004-m91-sumatra-andaman-earthquake',
    word: 'took approximately 8 minutes',
  },
  {
    url: 'https://www.usgs.gov/centers/pcmsc/news/depth-surprising-tsunamis-caused-explosive-eruption-tonga',
    word: 'Port San Luis',
  },
  {
    url: 'https://earthquake.usgs.gov/earthquakes/events/1906calif/18april/casualties.php',
    word: 'over 3000 deaths',
  },
];

/** Ce que `belt:generate` lit (lot 89). */
export const BELT_PAGES = [
  {
    url: 'https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=pdes,a&sb-class=TJN&limit=1',
    word: 'Small-Body DataBase',
  },
  {
    url: 'https://ssd.jpl.nasa.gov/diagrams/mb_hist.html',
    word: 'mean-motion resonances',
  },
  {
    url: 'https://science.nasa.gov/mission/dawn/faq/',
    word: 'mostly empty space',
  },
];

/** Ce que `forests:generate` lit (lot 87). */
export const FOREST_PAGES = [
  {
    url: 'https://zenodo.org/api/records/19485190',
    word: 'drivers_forest_loss_1km_2001_2025',
  },
  {
    url: 'https://ourworldindata.org/grapher/tree-cover-loss-by-dominant-driver.csv?csvType=filtered&country=OWID_WRL&useColumnShortNames=true',
    word: 'tree_cover_loss_ha__category_logging',
  },
  {
    url: 'https://www.wri.org/insights/forest-loss-drivers-data-trends',
    word: 'permanent land use change',
  },
];

/** Ce que `ozone:generate` lit (lot 86). */
export const OZONE_PAGES = [
  {
    url: 'https://ozonewatch.gsfc.nasa.gov/meteorology/figures/ozone/to3area_0907-1013_toms+omi+omps.txt',
    word: 'SH ozone hole area',
  },
  {
    url: 'https://ozonewatch.gsfc.nasa.gov/facts/hole_SH.html',
    word: '220 Dobson Units',
  },
  {
    url: 'https://wmo.int/media/press-release/ozone-layer-recovery-track-helping-avoid-global-warming-05degc',
    word: '2066 over the Antarctic',
  },
];

/** Ce que `orbitcrowd:generate` lit, en plus du catalogue de `launches:generate` (lot 85). */
export const ORBIT_CROWD_PAGES = [
  {
    url: 'https://www.esa.int/Space_Safety/Space_Debris/ESA_Space_Environment_Report_2025',
    word: 'larger than 1 cm',
  },
];

/** Ce que `nightlights:generate` lit (lot 84). */
export const NIGHT_LIGHTS_PAGES = [
  {
    url: 'https://zenodo.org/api/records/20558766',
    word: 'bloomtopcode_fix.zip',
  },
  {
    url: 'https://www.statistiques.developpement-durable.gouv.fr/la-pollution-lumineuse-en-france-en-2023-0',
    word: 'pollution lumineuse',
  },
  {
    url: 'https://www.hrw.org/news/2015/03/12/syria-83-lights-extinguished-after-4-years-crisis',
    word: '83%',
  },
  {
    url: 'https://svs.gsfc.nasa.gov/31099',
    word: 'rapid electrification',
  },
  {
    url: 'https://www.eurekalert.org/news-releases/928341',
    word: '49%',
  },
];

/** Ce que `redspot:generate` lit (lot 83). */
export const RED_SPOT_PAGES = [
  {
    url: 'https://www.nasa.gov/news-release/nasas-hubble-shows-jupiters-great-red-spot-is-smaller-than-ever-measured/',
    word: '25,500 miles',
  },
  {
    url: 'https://science.nasa.gov/missions/juno/jupiters-great-red-spot-getting-taller-as-it-shrinks/',
    word: '1831',
  },
];

/** Ce que `oceanfloor:generate` lit (lot 82), hors des pages déjà surveillées. */
export const OCEAN_FLOOR_PAGES = [
  {
    url: 'https://svs.gsfc.nasa.gov/3487/',
    word: 'mid-ocean ridges start to appear',
  },
  {
    url: 'https://oceanservice.noaa.gov/facts/oceandepth.html',
    word: 'Challenger Deep',
  },
  {
    url: 'https://oceanexplorer.noaa.gov/ocean-fact/mid-ocean-ridge/',
    word: '65,000 kilometers',
  },
  {
    url: 'https://oceanservice.noaa.gov/facts/highestpoint.html',
    word: '10,210 meters',
  },
  {
    url: 'https://oceanservice.noaa.gov/facts/exploration.html',
    word: 'global seafloor',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Messinian_salinity_crisis',
    word: 'Messinian',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Zealandia',
    word: '94%',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Eiffel_Tower',
    word: '330 m',
  },
];

/** Ce que `rivers:generate` lit (lot 81). */
export const RIVER_PAGES = [
  {
    url: 'https://zenodo.org/records/7936280',
    word: 'Hydro IHU',
  },
  {
    url: 'https://www.nps.gov/miss/riverfacts.htm',
    word: 'about three months',
  },
  {
    url: 'https://www.nps.gov/places/triple-divide-exhibit-geology-tour.htm',
    word: 'Hudson Bay',
  },
  {
    url: 'https://www.aboutswitzerland.eda.admin.ch/en/lakes-and-rivers',
    word: 'Inn into the Black Sea',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Amazon_River',
    word: 'global riverine',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Endorheic_basin',
    word: 'Caspian Sea',
  },
];

/** Ce que `population:generate` lit (lot 80). */
export const POPULATION_PAGES = [
  {
    url: 'https://zenodo.org/records/23208896',
    word: 'HYDE 3.3',
  },
  {
    url: 'https://education.nationalgeographic.org/resource/development-agriculture/',
    word: 'from some five million people',
  },
  {
    url: 'https://eprints.whiterose.ac.uk/id/eprint/154711/',
    word: '60.5 million',
  },
  {
    url: 'https://ourworldindata.org/population-growth',
    word: 'In 1800',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Valeriepieris_circle',
    word: 'Mong Khet',
  },
];

/** Ce que `travellers:generate` lit (lot 79) ; les articles de PMC, qui opposent parfois un contrôle aux scripts, n'y sont pas. */
export const TRAVELLER_PAGES = [
  {
    url: 'https://datarepository.movebank.org/',
    word: 'Movebank',
  },
  {
    url: 'https://www.usgs.gov/centers/alaska-science-center/news/juvenile-bar-tailed-godwit-b6-sets-world-record',
    word: 'godwit',
  },
  {
    url: 'https://www.gi.alaska.edu/alaska-science-forum/bar-tailed-godwits-nonstop-new-zealand',
    word: 'godwit',
  },
  {
    url: 'https://www.antarctica.gov.au/magazine/issue-35-december-2018/science/hungry-humpbacks-take-migratory-snack-breaks/',
    word: 'humpback',
  },
  {
    url: 'https://www.umt.edu/osprey/timeline/',
    word: 'return to the same nest year after year',
  },
  {
    url: 'https://svs.gsfc.nasa.gov/11333/',
    word: 'Fences blocked this zebra migration',
  },
];

/** Ce que `gravity:generate` lit (lot 78). */
export const GRAVITY_PAGES = [
  {
    url: 'https://pds-geosciences.wustl.edu/missions/grail/',
    word: 'GRAIL',
  },
  {
    url: 'https://pgda.gsfc.nasa.gov/products/57',
    word: 'GMM-3',
  },
  {
    url: 'https://webarchive.library.unt.edu/eot2008/20090514225409mp_/http://science.nasa.gov/headlines/y2006/06nov_loworbit.htm',
    word: 'only 35 days and 425 orbits',
  },
  {
    url: 'https://news.mit.edu/2013/an-answer-to-why-lunar-gravity-is-so-uneven-0530',
    word: 'creating a mascon',
  },
  {
    url: 'https://www.purdue.edu/newsroom/releases/2013/Q2/purdue-led-team-solves-one-of-the-moons-mysteries.html',
    word: 'observed on Mars and Mercury',
  },
  {
    url: 'https://svs.gsfc.nasa.gov/12181/',
    word: 'low-gravity regions',
  },
];

/** Ce que `drift:generate` lit (lot 77). */
export const DRIFT_PAGES = [
  {
    url: 'https://erddap.aoml.noaa.gov/gdp/erddap/info/drifter_6hour_qc/index.html',
    word: 'Global Drifter Program',
  },
  {
    url: 'https://wsvn.com/news/local/2015-message-in-a-bottle-written-by-palmetto-bay-girl-reaches-france/',
    word: 'Normandy, France',
  },
  {
    url: 'https://en.wikipedia.org/wiki/Friendly_Floatees_spill',
    word: '28,800',
  },
  {
    url: 'https://visit.museum.wa.gov.au/learn/news-stories/132-year-old-message-bottle-found-on-wa-beach',
    word: '12 June 1886',
  },
  {
    url: 'https://marinedebris.noaa.gov/discover-marine-debris/garbage-patches',
    word: 'gyres',
  },
];

/** Ce que `magneticpole:generate` lit (lot 76). */
export const MAGNETIC_PAGES = [
  {
    url: 'https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles',
    word: 'James Clark Ross',
  },
  {
    url: 'https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field',
    word: 'IGRF',
  },
  {
    url: 'https://www.esa.int/Applications/Observing_the_Earth/FutureEO/Swarm/Magnetic_north_and_the_elongating_blob',
    word: 'swirling liquid iron',
  },
  {
    url: 'https://britgeopeople.blogspot.com/2019/08/when-zero-meets-zero-by-ciaran-beggan.html',
    word: 'first time in about 360 years',
  },
  {
    url: 'https://www.ncei.noaa.gov/news/airport-runway-names-shift-magnetic-field',
    word: 'renamed runway 1L-19R to 2L-20R',
  },
  {
    url: 'https://geomag.nrcan.gc.ca/mag_fld/magdec-en.php',
    word: 'weak horizontal component',
  },
  {
    url: 'https://www.usgs.gov/faqs/it-true-earths-magnetic-field-occasionally-reverses-its-polarity',
    word: '780,000 years ago',
  },
];

/** Ce que `seaice:generate` lit (lot 75). */
export const SEA_ICE_PAGES = [
  {
    url: 'https://nsidc.org/data/g02135/versions/4',
    word: 'a98x-0f50',
  },
  {
    url: 'https://nsidc.org/learn/parts-cryosphere/sea-ice/science-sea-ice',
    word: 'threshold of 15 percent',
  },
  {
    url: 'https://www.climate.gov/news-features/understanding-climate/understanding-climate-antarctic-sea-ice-extent',
    word: 'The Antarctic is a continent surrounded by a vast ocean',
  },
  {
    url: 'https://science.nasa.gov/earth/earth-observatory/sea-ice/',
    word: 'raise ocean levels',
  },
];

/** Ce que `warming:generate` lit (lot 74). */
export const WARMING_PAGES = [
  {
    url: 'https://data.giss.nasa.gov/gistemp/',
    word: 'GISS Surface Temperature Analysis',
  },
  {
    url: 'https://science.nasa.gov/earth/earth-observatory/arctic-amplification-81214/',
    word: 'The loss of sea ice is one of the most cited reasons',
  },
  {
    url: 'https://www.psu.edu/news/earth-and-mineral-sciences/story/ocean-atmosphere-equally-responsible-atlantic-cold-blob-scientists',
    word: 'cold blob',
  },
  {
    url: 'https://oceanservice.noaa.gov/facts/ninonina.html',
    word: 'trade winds weaken',
  },
];

/** Ce que `moonheat:generate` lit (lot 73). */
export const MOON_HEAT_PAGES = [
  {
    url: 'https://pds-geosciences.wustl.edu/missions/lro/diviner.htm',
    word: 'Diviner',
  },
  {
    url: 'https://www.diviner.ucla.edu/single-post/2018/04/20/new-diviner-level-4-data-products',
    word: 'Diviner',
  },
  {
    url: 'https://science.nasa.gov/image-detail/hermite/',
    word: 'the coldest place ever measured in the Solar System',
  },
  {
    url: 'https://www.nasa.gov/missions/lro/nasas-lro-finds-lunar-pits-harbor-comfortable-temperatures/',
    word: 'remaining at around 63 F or 17 C',
  },
  {
    url: 'https://www.colorado.edu/today/2026/04/07/water-moon-new-study-narrows-down-most-likely-locations',
    word: 'Haworth',
  },
];

/** Ce que `dustdevils:generate` lit (lot 72). */
export const DUST_DEVIL_PAGES = [
  {
    url: 'https://science.nasa.gov/photojournal/mars-whirling-dust-devil/',
    word: 'roughly 12 miles (20 kilometers) high',
  },
  {
    url: 'https://science.nasa.gov/photojournal/the-serpent-dust-devil-of-mars/',
    word: 'more than half a mile (800 meters) in height',
  },
  {
    url: 'https://science.nasa.gov/photojournal/martian-whirlwind-takes-the-thorofare/',
    word: 'full height at about 1.2 miles (2 kilometers)',
  },
  {
    url: 'https://science.nasa.gov/photojournal/perserverance-captures-crater-rim-dust-devil-eating-its-own/',
    word: '210 feet (65 meters) wide',
  },
  {
    url: 'https://science.nasa.gov/photojournal/nasas-perseverance-records-a-martian-dust-devil/',
    word: 'the first time any such recording has been made',
  },
  {
    url: 'https://svs.gsfc.nasa.gov/11265',
    word: 'Martian dust devils spontaneously form',
  },
];

/** Ce que `launches:generate` lit (lot 71). */
export const LAUNCH_PAGES = [
  {
    url: 'https://planet4589.org/space/gcat/',
    word: 'released under the Creative Commons CC-BY licence',
  },
  {
    url: 'https://www.planetary.org/articles/3450',
    word: 'Typical Vandenberg launches head southward',
  },
  {
    url: 'https://www.asi.it/en/the-agency/the-space-centers/luigi-broglio-space-center/',
    word: 'A total of 9 satellites took off',
  },
];

/** Ce que `sealevel:generate` lit (lot 70) : les pages qui portent les niveaux et les faits cités. */
export const SEA_LEVEL_PAGES = [
  {
    url: 'https://www.usgs.gov/faqs/how-would-sea-level-change-if-all-glaciers-melted',
    word: 'rise approximately 70 meters',
  },
  {
    url: 'https://pubs.usgs.gov/fs/fs2-00/',
    word: 'last glacial maximum',
  },
  {
    url: 'https://www.climate.gov/news-features/understanding-climate/climate-change-global-sea-level',
    word: 'since 1880',
  },
  {
    url: 'https://utmsi.utexas.edu/?p=1796',
    word: 'Doggerland',
  },
  {
    url: 'https://news.griffith.edu.au/2023/12/21/australian-atlantis-ancient-submerged-landscapes-reveal-a-mosaic-of-human-habitation/',
    word: 'Sahul',
  },
  {
    url: 'https://news.cnrs.fr/articles/the-mysteries-of-the-cosquer-cave',
    word: 'a depth of 37 metres',
  },
  {
    url: 'https://oceanservice.noaa.gov/facts/glacial-adjustment.html',
    word: 'glacial isostatic adjustment',
  },
  {
    url: 'https://www.nps.gov/bela/learn/beringia.htm',
    word: 'flat grassy treeless plain',
  },
  {
    url: 'https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/spratt2016/spratt2016.txt',
    word: 'Spratt',
  },
];

/** Ce que `eruptions:generate` lit (lot 69) : les pages qui portent les hauteurs et les bilans cités. */
export const ERUPTION_PAGES = [
  {
    url: 'https://www.usgs.gov/faqs/which-volcanic-eruptions-were-deadliest',
    word: 'Major Cause',
  },
  {
    url: 'https://volcano.oregonstate.edu/santorini',
    word: '23 miles (36 km) high',
  },
  {
    url: 'https://volcano.oregonstate.edu/vesuvius',
    word: '20 miles (32 km) tall',
  },
  {
    url: 'https://volcano.oregonstate.edu/pelee',
    word: 'destroyed the city of St. Pierre',
  },
  {
    url: 'https://volcano.oregonstate.edu/nevado-del-ruiz',
    word: 'reached the town of Armero',
  },
  {
    url: 'https://scied.ucar.edu/learning-zone/how-climate-works/mount-tambora-and-year-without-summer',
    word: 'Snow fell in New England',
  },
  {
    url: 'https://science.nasa.gov/earth/earth-observatory/mount-tambora-volcano-sumbawa-island-indonesia-39412/',
    word: '6 kilometers (3.7 miles) in diameter',
  },
  {
    url: 'https://www.nps.gov/articles/000/plinian-eruptions.htm',
    word: 'more than 100,000 feet (30 km)',
  },
  {
    url: 'https://pubs.usgs.gov/fs/2000/fs036-00/',
    word: 'about 80,000 feet',
  },
  {
    url: 'https://pubs.usgs.gov/fs/1997/fs113-97/',
    word: '22 miles (35 kilometers) into the air',
  },
  {
    url: 'https://science.nasa.gov/earth/earth-observatory/tonga-volcano-plume-reached-the-mesosphere-149474/',
    word: '58 kilometers',
  },
];

/** Ce que `lightning:generate` lit (lot 68) : les pages qui portent les phrases citées. */
export const LIGHTNING_PAGES = [
  {
    url: 'https://www.uah.edu/news/research/earth-system-science-centers-lightning-research-is-vital',
    word: 'closer to 46 flashes per second',
  },
  {
    url: 'https://www.nasa.gov/centers-and-facilities/marshall/earths-new-lightning-capital-revealed/',
    word: 'about 233 flashes per square kilometer per year',
  },
  {
    url: 'https://www.nssl.noaa.gov/education/svrwx101/lightning/',
    word: 'small hail particles called graupel',
  },
  {
    url: 'https://www.weather.gov/safety/lightning-safety',
    word: 'There is no safe place outside when thunderstorms are in the area',
  },
  {
    url: 'https://science.nasa.gov/photojournal/nasas-juno-mission-captures-lightning-on-jupiter/',
    word: 'can be seen most often near the poles',
  },
];

/** Ce que `icejets:generate` lit (lot 66) : les pages qui portent les nombres cités, et la carte des geysers. */
export const ICE_JET_PAGES = [
  {
    url: 'https://science.nasa.gov/resource/surveyors-map-of-enceladus-geyser-basin/',
    word: 'all 100 geysers have been plotted',
  },
  {
    url: 'https://science.nasa.gov/photojournal/tritons-dark-plume/',
    word: 'rises vertically nearly eight kilometers',
  },
  {
    url: 'https://science.nasa.gov/photojournal/hubble-sees-recurring-plume-erupting-from-europa/',
    word: 'rises about 62 miles (100 kilometers)',
  },
  {
    url: 'https://www.eurekalert.org/news-releases/1128508',
    word: 'less than 90% confidence',
  },
];

/** Ce que `marscraters:generate` lit (lot 64) : la fiche du catalogue, les deux pages de la NASA, et le résumé de l'article sur le rythme. */
export const NEW_CRATER_PAGES = [
  {
    url: 'https://zenodo.org/api/records/6604912',
    word: 'Daubar_2022_catalog_tableS1.xlsx',
  },
  {
    url: 'https://www.nasa.gov/missions/insight/nasas-insight-lander-detects-stunning-meteoroid-impact-on-mars/',
    word: 'The crater was formed Dec. 24, 2021',
  },
  {
    url: 'https://www.nasa.gov/news-release/nasa-mars-weather-camera-helps-find-new-crater-on-red-planet',
    word: 'spans 159 by 143 feet',
  },
  {
    url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:10.1038/s41550-024-02301-z&format=json&resultType=core',
    word: '280-360 craters',
  },
];

/** Les passages devant le Soleil (lot 65) : les deux catalogues de la NASA que le calcul retrouve. */
export const TRANSIT_PAGES = [
  {
    url: 'https://eclipse.gsfc.nasa.gov/transit/catalog/VenusCatalog.html',
    word: '1769 Jun 03',
  },
  {
    url: 'https://eclipse.gsfc.nasa.gov/transit/catalog/MercuryCatalog.html',
    word: '2032 Nov 13',
  },
];

/** Le dépôt que `marsdust:generate` lit (lot 52) : sa fiche, servie par l'API de figshare. */
export const DUST_PAGES = [
  {
    url: 'https://api.figshare.com/v2/articles/24573205',
    word: 'OpenMARS',
  },
];

/** Les pages des météorites (lot 50), hors PDF : le catalogue, et le début de la première phrase que `meteorites:generate` cherche. */
export function meteoritePages() {
  const { sources, worlds } = JSON.parse(
    readFileSync(join(ROOT, 'scripts/meteorite-targets.json'), 'utf8')
  );
  const pages = new Map([
    ['https://data.nhm.ac.uk/dataset/metcat', 'Catalogue of Meteorites'],
    ['https://arxiv.org/abs/1804.07229', 'meteorite source regions'],
    [
      'https://pds-geosciences.wustl.edu/missions/apollo/seismic_event_catalog.htm',
      'Seismic Experiment',
    ],
    ['https://doi.org/10.12686/a21', 'Mars Seismic Catalogue'],
    [
      'https://iopscience.iop.org/article/10.3847/PSJ/ad4346',
      'which varies between about 6000 and 12,000 GW',
    ],
    [
      'https://ember-energy.org/latest-insights/global-electricity-review-2026/electricity-demand-and-supply-trends/',
      '31,779 TWh',
    ],
    [
      'https://pds-geosciences.wustl.edu/mer/mer1_mer2-m-pancam-5-atmos-opacity-v1/merao_1xxx/',
      'merao_1xxx',
    ],
    [
      'https://www.planetary.org/articles/06-mer-update-planet-encircling-dust-cloud',
      '645 watt-hours',
    ],
    ['https://arxiv.org/abs/2508.08409', 'meteorite-asteroid pairs'],
  ]);
  for (const { source, quote } of Object.values(worlds).flatMap(
    ({ proofs }) => proofs
  )) {
    const { url } = sources[source];
    if (!pages.has(url) && !url.endsWith('.pdf'))
      pages.set(url, quote.match(/[A-Za-z]{7,}/)[0]);
  }
  return [...pages].map(([url, word]) => ({ url, word }));
}

/**
 * Ce qu'une réponse doit contenir pour que la source soit dite vivante.
 *
 * Un marqueur est soit DÉRIVÉ de l'URL (le meilleur cas : rien à maintenir), soit déclaré ici
 * pour un préfixe, avec la date où il a été lu sur une vraie réponse. L'ordre compte : le premier
 * préfixe qui correspond gagne.
 */
const MARKERS = [
  /**
   * Les pages d'agence dont viennent les instruments (lot 32), DÉRIVÉES de leurs cibles : le marqueur est le
   * premier instrument déclaré, celui que `pnpm payloads:generate` y cherche.
   */
  ...payloadPages().map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: "page d'instruments",
  })),
  /** Les pages des coupes (lot 35), dérivées de leurs cibles de la même façon. */
  ...interiorPages().map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: "page d'intérieur",
  })),
  ...samplePages().map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: "page d'échantillons",
  })),
  ...CYCLONE_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page des cyclones',
  })),
  ...FLARE_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page des éruptions du Soleil',
  })),
  ...ANCIENT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page de la Terre d’autrefois',
  })),
  ...FLASH_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page des éclairs de la Lune',
  })),
  ...BELT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'ceinture d’astéroïdes',
  })),
  ...FOREST_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'forêts perdues',
  })),
  ...OZONE_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'couche d’ozone',
  })),
  ...ORBIT_CROWD_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'objets en orbite',
  })),
  ...NIGHT_LIGHTS_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'lumières de la nuit',
  })),
  ...RED_SPOT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'Grande Tache rouge',
  })),
  ...OCEAN_FLOOR_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'fond des mers',
  })),
  ...RIVER_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'chemin de la pluie',
  })),
  ...POPULATION_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'habitants de la Terre',
  })),
  ...TRAVELLER_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'voyages des animaux',
  })),
  ...GRAVITY_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'pesanteur de la Lune et de Mars',
  })),
  ...DRIFT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'bouteilles à la mer',
  })),
  ...MAGNETIC_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'pôle magnétique',
  })),
  ...SEA_ICE_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'banquise',
  })),
  ...WARMING_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'réchauffement de la Terre',
  })),
  ...MOON_HEAT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'température de la Lune',
  })),
  ...DUST_DEVIL_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'tourbillons de Mars',
  })),
  ...LAUNCH_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'bases de lancement',
  })),
  ...SEA_LEVEL_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'niveau de la mer',
  })),
  ...ERUPTION_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'grandes éruptions',
  })),
  ...LIGHTNING_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'foudre',
  })),
  ...TSUNAMI_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'tsunamis',
  })),
  ...ICE_JET_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'jets des mondes glacés',
  })),
  ...NEW_CRATER_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'cratères neufs de Mars',
  })),
  ...TRANSIT_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'passages devant le Soleil',
  })),
  ...CRATER_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'liste des cratères',
  })),
  ...DUST_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'poussière de Mars',
  })),
  ...meteoritePages().map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page des météorites',
  })),
  {
    prefix: 'https://cneos.jpl.nasa.gov/fireballs/',
    marker: () => 'U.S. Government sensor',
    what: 'boules de feu du CNEOS',
  },
  ...routePages().map((url) => ({
    prefix: url,
    marker: () =>
      url.endsWith('.json')
        ? 'FeatureCollection'
        : 'Traverse Data and Crater DTMs',
    what: 'route d’un rover sur Mars',
  })),
  ...FRONTIER_PAGES.map(({ url, word }) => ({
    prefix: url,
    marker: () => word,
    what: 'page des frontières du Système solaire',
  })),
  {
    prefix: 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/',
    // Lu au lot 25 : c'est LA marque qui distingue une fiche servie d'une page « Errors and
    // Messages », que ce site rend en HTTP 200.
    marker: () => 'NSSDCA/COSPAR ID',
    what: 'fiche du Master Catalog',
  },
  {
    prefix: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
    // Lu le 2026-09-29 sur l'index des fiches, présent cinq fois.
    marker: () => 'Planetary Fact Sheet',
    what: 'fiche planétaire',
  },
  {
    prefix: 'https://ssd.jpl.nasa.gov/sats/',
    // Lu le 2026-09-29 : les tables de satellites portent leurs noms.
    marker: () => 'Enceladus',
    what: 'table des satellites',
  },
  {
    prefix: 'https://echo.jpl.nasa.gov/asteroids/4179_Toutatis/',
    // Lu le 2027-01-01 : la phrase qui donne ses dimensions, coupée par un retour à la ligne dans la page.
    marker: () => 'maximum extents along the',
    what: 'page radar de Toutatis (JPL)',
  },
  {
    prefix: 'https://ssd.jpl.nasa.gov/planets/',
    // Lu le 2026-10-01 : la page des découvertes de planètes porte ce titre de section.
    marker: () => 'Discovery Circumstances',
    what: 'découvertes des planètes (JPL)',
  },
  {
    prefix: 'https://ssd.jpl.nasa.gov/api/horizons.api',
    // Lu le 2026-10-09 : l'en-tête d'un objet commence par sa date de révision ; une commande
    // inconnue rend « No such record », sans elle. Sans les deux-points : NEAR (-93) écrit « Revised : », avec une
    // espace, et le contrôle l'a dite muette à tort jusqu'au 2026-12-28.
    marker: () => 'Revised',
    what: "en-tête d'objet Horizons",
  },
  {
    prefix: 'https://ssd-api.jpl.nasa.gov/sbdb.api',
    marker: () => '"object"',
    what: 'API du Small-Body Database',
  },
  {
    prefix: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/',
    // Lu le 2026-09-29 : le noyau PCK déclare les rayons corps par corps.
    marker: () => 'BODY399_RADII',
    what: 'noyau PCK générique',
  },
  {
    prefix:
      'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/',
    // Lu le 2026-12-28 : le commentaire d'un noyau de satellites imprime la table des masses de ses corps.
    marker: () => 'Bodies on the File:',
    what: 'gravité des planètes dans l’éphéméride de leurs lunes',
  },
  {
    prefix: 'https://galaxy.adrianguichard.dev/assets/imagery/',
    // DÉRIVÉ (lot 66) : le manifeste de cuisson d'une mosaïque porte l'identifiant du dossier qui
    // le contient. Une réécriture SPA (la coquille, en HTTP 200) ne le porte jamais.
    marker: (url) => {
      const parts = new URL(url).pathname.split('/').filter(Boolean);
      return `"id": "${parts[parts.length - 2] ?? ''}"`;
    },
    what: 'manifeste de mosaïque cuite',
  },
  {
    // Lus le 2026-12-30 : la phrase qui date la découverte de 2024 YR4, puis celle de Hyakutake. Une adresse inconnue rend 404.
    prefix: 'https://www.esa.int/Space_Safety/Planetary_Defence/',
    marker: () => '2024 YR4 was discovered on',
    what: 'page de l’ESA',
  },
  {
    // DÉRIVÉ, et lu le 2026-12-31 : une circulaire porte son numéro, « MPEC 2023-D77 » à l'adresse K23/K23D77.
    prefix: 'https://minorplanetcenter.net/mpec/',
    marker: (url) => {
      const [, century, year, half] = /\/([JK])(\d\d)([A-Z])\w+\.html$/.exec(
        url
      );
      return `MPEC ${century === 'J' ? 19 : 20}${year}-${half}`;
    },
    what: 'circulaire du Minor Planet Center',
  },
  {
    // Lus le 2026-12-31 : la phrase qui date la découverte, ou donne la taille.
    prefix: 'https://sci.esa.int/web/soho/-/40529-',
    marker: () => 'discovered by Rob McNaught',
    what: 'page de l’ESA',
  },
  {
    prefix: 'https://sci.esa.int/web/herschel/-/54802-',
    marker: () => 'Discovered on 3 January 2013',
    what: 'page de l’ESA',
  },
  {
    prefix: 'https://sci.esa.int/web/hubble/-/53140-',
    marker: () => 'discovered by Micheli et al. on 27 August 2013',
    what: 'page de l’ESA',
  },
  {
    prefix:
      'https://www.esa.int/ESA_Multimedia/Images/2013/04/Comet_Shoemaker-Levy_9_',
    marker: () => 'David Levy on 24 March 1993',
    what: 'page de l’ESA',
  },
  {
    prefix:
      'https://www.esa.int/Science_Exploration/Space_Science/Preparing_for_Comet_ISON',
    marker: () => 'images taken on 21 September 2012',
    what: 'page de l’ESA',
  },
  {
    prefix:
      'https://www.esa.int/Science_Exploration/Space_Science/ISO_overview',
    marker: () => 'ISO was launched by an Ariane 44P launcher',
    what: 'page de l’ESA',
  },
  {
    prefix: 'https://cneos.jpl.nasa.gov/news/2008tc3.html',
    marker: () => 'Richard Kowalski, at the Catalina Sky Survey',
    what: 'page du CNEOS (JPL)',
  },
  {
    prefix: 'https://nssdc.gsfc.nasa.gov/planetary/comet.html',
    marker: () => '20 discernable fragments',
    what: 'page du NSSDCA',
  },
  {
    prefix: 'https://sci.esa.int/web/soho/',
    marker: () => 'Discovered by Yuji Hyakutake',
    what: 'page de l’ESA',
  },
  {
    // Lu le 2026-12-30 : un article déposé à la NASA, en PDF. Témoin : un numéro inventé rend une page d'erreur, sans cet en-tête.
    prefix: 'https://ntrs.nasa.gov/api/citations/',
    marker: () => '%PDF-',
    what: 'article déposé à la NASA (PDF)',
  },
  {
    // Le survol de Dinkinesh par Lucy : la phrase qui date la découverte de Selam (`sbdbCorrections`).
    prefix: 'https://www.nasa.gov/image-article/nasas-lucy-spacecraft-',
    marker: () => 'the satellite is behind the primary asteroid',
    what: 'page de la NASA',
  },
  {
    // Lu le 2026-12-29 : une image inconnue rend l'accueil du Photojournal en HTTP 200, sans la phrase qui porte la taille de Dactyle.
    prefix: 'https://photojournal.jpl.nasa.gov/catalog/PIA00297',
    marker: () => 'approximately egg-shaped',
    what: 'légende d’une photo de la NASA',
  },
  {
    prefix: 'https://science.nasa.gov/',
    // DÉRIVÉ : le dernier segment du chemin est le sujet de la page.
    marker: (url) => {
      const parts = new URL(url).pathname.split('/').filter(Boolean);
      return parts[parts.length - 1] ?? '';
    },
    what: 'page NASA Science',
  },
  {
    prefix: 'https://global.jaxa.jp/press/',
    // Lu le 2026-12-23 : un communiqué porte sa date de publication, « July 30, 2026 (JST) ». Témoin : une adresse
    // qui n'existe pas rend 404 sans elle.
    marker: () => '(JST)',
    what: 'communiqué de la JAXA',
  },
  {
    prefix: 'https://arxiv.org/abs/',
    // DÉRIVÉ : l'identifiant de l'article, que la page affiche en toutes lettres. Avant 2007 il porte sa rubrique et
    // une barre (`astro-ph/0005050`) : tout ce qui suit `/abs/`, pas le dernier segment.
    marker: (url) => `arXiv:${new URL(url).pathname.slice('/abs/'.length)}`,
    what: 'résumé arXiv',
  },
  {
    // Lu le 2026-12-27 : la version HTML d'un article porte son identifiant, version comprise. Témoin : un numéro inventé rend 404.
    prefix: 'https://arxiv.org/html/',
    marker: (url) => `arXiv:${new URL(url).pathname.split('/').pop()}`,
    what: 'article arXiv',
  },
  {
    // Lu le 2026-12-27 : le résumé porte son numéro PubMed. Témoin : un numéro inventé rend une liste VIDE, en 200.
    prefix:
      'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed',
    marker: (url) =>
      `<PMID Version="1">${new URL(url).searchParams.get('id')}<`,
    what: 'résumé PubMed (NCBI)',
  },
  {
    // Lu le 2026-12-27 : un PDF commence par cette signature, qu'une page d'erreur n'a pas (témoin : 404 en HTML).
    prefix: 'https://www.eso.org/public/archives/releases/sciencepapers/',
    marker: () => '%PDF-',
    what: "article déposé par l'ESO",
  },
  {
    prefix: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc',
    // Lu le 2026-12-26 : l'interface ouverte du NCBI rend le texte de l'article, qui porte son propre identifiant.
    marker: (url) => `>PMC${new URL(url).searchParams.get('id')}<`,
    what: 'article de PubMed Central (NCBI)',
  },
  {
    prefix: 'https://iopscience.iop.org/article/',
    // Lu le 2026-12-26 : la page porte le DOI de l'article dans ses métadonnées. Témoin : un DOI inventé rend une page sans elles.
    marker: (url) =>
      `name="citation_doi" content="${new URL(url).pathname.replace('/article/', '')}"`,
    what: 'article IOP Science',
  },
  {
    prefix: 'https://www.nature.com/articles/',
    // Lu le 2026-09-29 : l'identifiant de l'article figure dans la page servie ; « nature » seul
    // ne vaut rien, il figure aussi dans les pages d'erreur du site.
    marker: (url) => new URL(url).pathname.split('/').pop() ?? '',
    what: 'article Nature',
  },
  {
    // Les étiquettes des grilles polaires de LOLA (lot 10).
    prefix: 'https://pds-geosciences.wustl.edu/lro/',
    marker: () => 'PDS_VERSION_ID',
    what: 'étiquette PDS3',
  },
  {
    prefix: 'https://trek.nasa.gov/tiles/',
    marker: () => '<Capabilities',
    what: 'capabilities WMTS',
  },
  {
    // L'imagerie de la Terre (lot 48) : les capabilities de NASA GIBS en EPSG:4326, lues le
    // 2026-10-12 (5 318 465 o, racine `<Capabilities`).
    prefix: 'https://gibs.earthdata.nasa.gov/wmts/',
    marker: () => '<Capabilities',
    what: 'capabilities WMTS',
  },
  {
    // Sentinel-2 cloudless d'EOX (lot 48) : capabilities lues le 2026-10-13 (67 911 o, racine
    // `<Capabilities`). EOX limite son débit sous forte charge et REDIRIGE alors vers une page :
    // le marqueur, absent de cette page, la distingue d'une réponse valide.
    prefix: 'https://tiles.maps.eox.at/wmts/',
    marker: () => '<Capabilities',
    what: 'capabilities WMTS',
  },
  {
    // Les termes descripteurs de l'UAI (lot 55), lus le 2026-10-17 : la table porte cette colonne,
    // qu'une page d'erreur servie en 200 n'aurait pas. Avant la page d'accueil du gazetteer, dont
    // le préfixe la contient.
    prefix: 'https://planetarynames.wr.usgs.gov/DescriptorTerms',
    marker: () => 'Feature (Designation)',
    what: 'termes descripteurs',
  },
  {
    // Le gazetteer de l'UAI lui-même (lot 37), qui n'était surveillé par rien jusqu'au lot 55 :
    // sa page d'accueil porte ce titre (lu le 2026-10-17).
    prefix: 'https://planetarynames.wr.usgs.gov/',
    marker: () => '<title>Planetary Names</title>',
    what: 'page du gazetteer',
  },
  {
    // L'orthophoto de l'IGN (lot 53, pas 4) : capacités WMS de la Géoplateforme lues le
    // 2026-10-16 (948 422 o, racine `<WMS_Capabilities`).
    prefix: 'https://data.geopf.fr/wms-r',
    marker: () => '<WMS_Capabilities',
    what: 'capacités WMS',
  },
  {
    // La fiche ISO 19115 de la BD ORTHO®, qui porte sa licence : lue le 2026-10-16 (165 948 o,
    // un `<mdb:MD_Metadata` dans la réponse CSW). Un identifiant inconnu rend une réponse vide.
    prefix: 'https://data.geopf.fr/csw',
    marker: () => '<mdb:MD_Metadata',
    what: 'métadonnées ISO 19115 (CSW)',
  },
  {
    // Les photographies aériennes de l'USGS (lot 7) : description du service lue le 2026-12-30.
    prefix: 'https://basemap.nationalmap.gov/arcgis/rest/services/',
    marker: () => '"serviceDescription"',
    what: 'description du service de tuiles',
  },
  {
    prefix: 'https://oderest.rsl.wustl.edu/',
    /**
     * Lu le 2026-09-30 sur une réponse RÉELLE : l'ODE rend ses erreurs en HTTP 200, avec
     * `"Status": "ERROR"` (« Invalid IIPT »), et ses réponses valides avec `"Status": "Success"`.
     * Le code HTTP ne dit donc rien, et c'est ce statut qui tranche.
     */
    marker: () => '"Status": "Success"',
    what: 'Orbital Data Explorer (PDS Geosciences Node)',
  },
  {
    prefix: 'https://pds.nasa.gov/api/search/',
    /**
     * Lu le 2026-09-30 sur les réponses RÉELLES des requêtes que les générateurs emploient : le
     * NOM de l'entité est la propriété que le registre rend, et son absence voudrait dire que le
     * schéma a changé sous nous. Un code 200 ne suffirait pas : cette API rend 200 avec
     * `hits: 0` pour une requête dont la syntaxe ne correspond à rien, ce que le lot 36 avait
     * déjà payé sur cette même API.
     *
     * LE MARQUEUR SE DÉRIVE DE LA CLASSE INTERROGÉE, il ne s'écrit pas une fois par requête. Le
     * lot 42 interroge `pds:Instrument_Host`, dont la réponse ne contient AUCUN
     * `pds:Investigation.pds:name` : hériter du marqueur des missions par le seul préfixe aurait
     * déclaré cette source MUETTE alors qu'elle répond, et un guetteur qui crie au loup finit
     * ignoré. Une classe nouvelle est donc couverte sans que personne y pense.
     */
    marker: (url) => {
      const q = new URL(url).searchParams.get('q') ?? '';
      const cls = /pds:([A-Za-z_]+)\.pds:/.exec(q)?.[1];
      return cls ? `pds:${cls}.pds:name` : 'pds:Investigation.pds:name';
    },
    what: 'registre de contexte du PDS',
  },
  {
    prefix: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp',
    /**
     * La page de description d'un jeu PDS3 (GAL-OBJECT-COVERAGE-001, Hartley 2 : rayon du volume
     * équivalent). Lue le 2026-12-03 sur la réponse RÉELLE (17 345 o, HTTP 200) : l'identifiant du
     * jeu, tel que l'adresse le demande, y figure deux fois ; une page d'un jeu inconnu ne le porte
     * pas (témoin `dsid=NO-SUCH-DATASET-ZZZ` : 0 occurrence). Le marqueur se DÉRIVE de l'adresse
     * (le paramètre `dsid`, décodé), pour qu'un second jeu cité plus tard soit couvert sans
     * que personne y pense.
     */
    marker: (url) => new URL(url).searchParams.get('dsid') ?? 'dsid',
    what: 'page de description d’un jeu PDS3',
  },
  {
    prefix: GALAXY_DATA_ORIGIN,
    /**
     * LE SERVICE DE DONNÉES DE GALAXY (lot 46, 2026-10-12), notre propre serveur. Le marqueur est
     * la signature du format, lue sur le manifeste réel. Mais sa panne la plus probable n'est
     * pas le silence : c'est une INGESTION arrêtée, qui laisse le manifeste répondre, de plus en
     * plus vieux. D'où `fresh` : la dernière ANALYSE doit dater de moins de 24 h (un cycle toutes
     * les 6 h, publié avec environ 5 h de délai), sans quoi la source est dite muette.
     *
     * L'ARCHIVE aussi : le manifeste déclare la couverture qu'il a lue chez ARCO-ERA5 à chaque
     * passage. Absente, la VM ne joint plus cette source ; une fin d'ERA5T de plus de 30 jours,
     * la copie publique ne suit plus (mesuré le 2026-10-12 : neuf jours de retard). Une seule
     * sonde, la nôtre, couvre donc les deux dépendances amont.
     */
    marker: () => '"format":"GXF1"',
    fresh: (body, now) => {
      const manifest = JSON.parse(body);
      const archiveEnd = manifest.archive?.era5t?.to;
      if (!archiveEnd) return 'aucune archive ERA5 au manifeste';
      const archiveDays = (now - stampMs(archiveEnd)) / 86_400_000;
      if (archiveDays > 30)
        return `archive ERA5T arrêtée au ${archiveEnd}, ${Math.round(archiveDays)} j de retard (plus de 30)`;
      const times = Object.entries(manifest.times ?? {});
      const analyses = times
        .filter(([, entry]) => entry.kind === 'analysis')
        .map(([stamp]) => stamp)
        .sort();
      const newest = analyses.at(-1);
      if (!newest) return 'aucune analyse au manifeste';
      const hours = (now - stampMs(newest)) / 3_600_000;
      return hours > 24
        ? `dernière analyse ${newest}, vieille de ${Math.round(hours)} h (plus de 24 h)`
        : null;
    },
    what: 'service de données de Galaxy (manifeste)',
  },
];

/** `AAAAMMJJHH` → instant UTC, la convention du service de données. */
function stampMs(stamp) {
  return Date.UTC(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
    Number(stamp.slice(8, 10))
  );
}

export const MARKER_RULES = MARKERS;

/** Node ne dit que « fetch failed » ; la vraie raison (certificat expiré, nom inconnu) est dans `cause`. */
export const failureDetail = (error) =>
  [error?.message ?? error, error?.cause?.message]
    .filter(Boolean)
    .join(' : ')
    .slice(0, 160);

/** La règle qui s'applique à cette URL, ou `undefined` si aucune n'est déclarée. */
export const markerFor = (url) => MARKERS.find((m) => url.startsWith(m.prefix));

/**
 * LE VERDICT D'UNE RÉPONSE, sans réseau : c'est la partie qui se teste.
 *
 * `finalUrl` est l'adresse où le client a ATTERRI, qui n'est pas toujours celle demandée.
 */
export function judgeResponse({
  url,
  finalUrl,
  body,
  status,
  now = Date.now(),
}) {
  const rule = markerFor(url);
  if (!rule)
    return { url, verdict: 'sans-marqueur', detail: 'aucun marqueur déclaré' };
  let expected = rule.marker(url);
  let alive = String(body)
    .toLowerCase()
    .includes(String(expected).toLowerCase());
  // Une réponse vivante mais PÉRIMÉE ne sert pas mieux qu'une réponse muette.
  const stale = alive && rule.fresh ? rule.fresh(String(body), now) : null;
  if (stale) {
    alive = false;
    expected = stale;
  }
  const landedElsewhere = new URL(finalUrl ?? url).host !== new URL(url).host;
  return {
    url,
    what: rule.what,
    verdict: alive ? 'vivante' : landedElsewhere ? 'détournée' : 'muette',
    status,
    bytes: String(body).length,
    expected,
    finalUrl: landedElsewhere ? (finalUrl ?? url) : undefined,
  };
}

/** Le code de sortie que ces résultats commandent. Un seul endroit décide. */
export function exitCodeFor(results) {
  const has = (v) => results.some((r) => r.verdict === v);
  if (has('muette')) return 1;
  if (has('non-mesurée') || has('détournée') || has('sans-marqueur')) return 2;
  return 0;
}

// ───────────────────────────── la liste, DÉRIVÉE ─────────────────────────────

/**
 * Le fragment d'une URL n'est JAMAIS envoyé au serveur : les 22 adresses `sbdb_lookup.html#/?sstr=`
 * du relevé désignent une seule et même page, et la donnée vient en réalité de l'API. On sonde
 * donc l'API, une fois, ce qui est la dépendance réelle.
 */
const SBDB_PAGE = 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html';
const SBDB_API = 'https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=1&phys-par=1';

export function derivedSources() {
  const urls = new Set([`${GALAXY_DATA_ORIGIN}/gfs/manifest.json`]);
  const snapshot = JSON.parse(
    readFileSync(join(ROOT, 'src/config/factSources.snapshot.json'), 'utf8')
  );
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.url === 'string') urls.add(value.url.split('#')[0]);
    for (const key of Object.keys(value)) walk(value[key]);
  };
  walk(snapshot);

  if (urls.delete(SBDB_PAGE)) urls.add(SBDB_API);

  /**
   * L'API du registre de contexte du PDS, DÉRIVÉE de l'index des missions (lot 40) : c'est le
   * générateur qui écrit l'URL qu'il interroge, et ce guetteur la relit. Personne ne la tient à
   * deux endroits, donc elle ne peut pas diverger.
   */
  const missions = JSON.parse(
    readFileSync(join(ROOT, 'src/config/missionIndex.json'), 'utf8')
  );
  if (typeof missions.provider?.api === 'string')
    urls.add(missions.provider.api);

  /**
   * Le gazetteer de l'UAI (lot 37) et ses termes descripteurs (lot 55), DÉRIVÉS de ce que leurs
   * générateurs ont écrit : la page d'accueil citée par l'index, la page des termes par leur relevé.
   */
  const gazetteer = JSON.parse(
    readFileSync(join(ROOT, 'src/config/gazetteerIndex.json'), 'utf8')
  );
  if (typeof gazetteer.provider?.url === 'string')
    urls.add(gazetteer.provider.url);
  const terms = JSON.parse(
    readFileSync(join(ROOT, 'src/seo/descriptorTerms.json'), 'utf8')
  );
  if (typeof terms.source === 'string') urls.add(terms.source);

  /** Idem pour l'Orbital Data Explorer, DÉRIVÉ de l'index des formations observées (ligne 40.3). */
  const places = JSON.parse(
    readFileSync(join(ROOT, 'src/config/placeObservationIndex.json'), 'utf8')
  );
  if (typeof places.provider?.api === 'string') urls.add(places.provider.api);

  /** Idem pour l'API des porteurs d'instruments, DÉRIVÉE de l'index des instruments (lot 42). */
  const instruments = JSON.parse(
    readFileSync(join(ROOT, 'src/config/instrumentIndex.json'), 'utf8')
  );
  if (typeof instruments.provider?.api === 'string')
    urls.add(instruments.provider.api);

  for (const { url } of payloadPages()) urls.add(url);
  for (const { url } of [
    ...interiorPages(),
    ...samplePages(),
    ...meteoritePages(),
    ...CRATER_PAGES,
    ...CYCLONE_PAGES,
    ...DUST_PAGES,
    ...FLARE_PAGES,
    ...ANCIENT_PAGES,
    ...FLASH_PAGES,
    ...BELT_PAGES,
    ...FOREST_PAGES,
    ...OZONE_PAGES,
    ...ORBIT_CROWD_PAGES,
    ...NIGHT_LIGHTS_PAGES,
    ...RED_SPOT_PAGES,
    ...OCEAN_FLOOR_PAGES,
    ...RIVER_PAGES,
    ...POPULATION_PAGES,
    ...TRAVELLER_PAGES,
    ...GRAVITY_PAGES,
    ...DRIFT_PAGES,
    ...MAGNETIC_PAGES,
    ...SEA_ICE_PAGES,
    ...WARMING_PAGES,
    ...MOON_HEAT_PAGES,
    ...DUST_DEVIL_PAGES,
    ...LAUNCH_PAGES,
    ...SEA_LEVEL_PAGES,
    ...ERUPTION_PAGES,
    ...LIGHTNING_PAGES,
    ...TSUNAMI_PAGES,
    ...ICE_JET_PAGES,
    ...NEW_CRATER_PAGES,
    ...TRANSIT_PAGES,
    ...FRONTIER_PAGES,
  ])
    urls.add(url);
  for (const url of routePages()) urls.add(url);
  urls.add('https://cneos.jpl.nasa.gov/fireballs/');

  /**
   * Les sources de la découverte (lot 44), DÉRIVÉES de l'index : chaque affirmation cite l'adresse
   * qu'elle a lue, et l'API de SBDB est sondée une fois, comme pour le relevé des faits.
   */
  const discovery = JSON.parse(
    readFileSync(join(ROOT, 'src/config/discoveryIndex.json'), 'utf8')
  );
  for (const entry of Object.values(discovery.bodies ?? {}))
    for (const claim of entry.claims ?? []) {
      const url = claim.url.split('#')[0];
      urls.add(url === SBDB_PAGE ? SBDB_API : url);
    }
  // Les articles des croyances réfutées (ligne 22.10, front des croyances).
  for (const entry of Object.values(discovery.bodies ?? {}))
    for (const claim of entry.refuted ?? []) urls.add(claim.url);
  // Et chaque liste de satellites, qui DÉCLARE sa source (ligne 22.10, pas 2).
  for (const system of Object.values(discovery.systems ?? {})) {
    const url = system.url.split('#')[0];
    urls.add(url === SBDB_PAGE ? SBDB_API : url);
  }

  for (const kind of ['tilesets', 'polarcaps']) {
    const dir = join(ROOT, 'src/registry/products', kind);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const fiche = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      for (const link of fiche.links ?? [])
        if (link.rel === 'describedby') urls.add(link.href);
    }
  }
  return [...urls].sort();
}

// ───────────────────────────── le sondage ─────────────────────────────

async function probe(url) {
  const rule = markerFor(url);
  if (!rule)
    return { url, verdict: 'sans-marqueur', detail: 'aucun marqueur déclaré' };
  let response;
  let body;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      // S'IDENTIFIER, sinon un blocage d'agent passe pour une source morte. Mesuré le
      // 2026-09-29 : nature.com rend un 303 puis une page de 3 036 octets à un client anonyme,
      // et 470 508 octets à un client identifié. Un guetteur qui confond les deux crie au loup,
      // et un guetteur qui crie au loup finit ignoré.
      headers: {
        'User-Agent':
          'Galaxy-Source-Health/1.0 (+https://galaxy.adrianguichard.dev)',
      },
    });
    body = await response.text();
  } catch (error) {
    // Rien n'est arrivé : on ne SAIT pas, et on ne prétend pas que tout va bien.
    return {
      url,
      what: rule.what,
      verdict: 'non-mesurée',
      detail: failureDetail(error),
    };
  }
  return judgeResponse({
    url,
    finalUrl: response.url,
    body,
    status: response.status,
  });
}

/**
 * L'EXÉCUTION est refermée : importer ce module ne doit rien sonder, sans quoi la garde qui
 * l'éprouve déclencherait soixante requêtes réseau à chaque lancement de `pnpm verify`.
 */
async function main() {
  const sources = derivedSources().filter((u) => !only || u.includes(only));
  const results = [];
  for (const url of sources) results.push(await probe(url));

  const mute = results.filter((r) => r.verdict === 'muette');
  const unmeasured = results.filter((r) => r.verdict === 'non-mesurée');
  const unmarked = results.filter((r) => r.verdict === 'sans-marqueur');
  const diverted = results.filter((r) => r.verdict === 'détournée');
  const alive = results.filter((r) => r.verdict === 'vivante');

  if (asJson) {
    console.log(
      JSON.stringify({ results, mute, unmeasured, unmarked, diverted }, null, 2)
    );
  } else if (asMarkdown) {
    // Corps d'issue : ce que le guetteur ouvre doit se lire sans ouvrir un journal.
    console.log(
      `## Des sources dont Galaxy dépend ne répondent plus

` +
        `${alive.length} vivantes, ${mute.length} muettes, ${unmeasured.length} non mesurées, ` +
        `${diverted.length} détournées, ${unmarked.length} sans marqueur ` +
        `(${results.length} au total, DÉRIVÉES du dépôt).
`
    );
    if (mute.length > 0) {
      console.log(`
### Muettes : une réponse est arrivée SANS son marqueur
`);
      console.log(
        `Un code HTTP ne prouve rien ici : ces adresses répondent, mais ce qu'elles servent ` +
          `n'est pas ce dont le projet dépend.
`
      );
      for (const r of mute)
        console.log(
          `- \`${r.url}\` — ${r.status}, ${r.bytes} octets, sans « ${r.expected} » (${r.what})`
        );
    }
    for (const [title, rows] of [
      ['Détournées : un portail intercalé, pas une source morte', diverted],
      ['Non mesurées : rien n’est arrivé', unmeasured],
      ['Sans marqueur déclaré', unmarked],
    ])
      if (rows.length > 0) {
        console.log(`
### ${title}
`);
        for (const r of rows)
          console.log(
            `- \`${r.url}\`${r.finalUrl ? ` → \`${r.finalUrl}\`` : ''}${r.detail ? ` — ${r.detail}` : ''}`
          );
      }
  } else {
    console.log(
      `SOURCES : ${alive.length} vivantes, ${mute.length} muettes, ` +
        `${unmeasured.length} non mesurées, ${diverted.length} détournées, ` +
        `${unmarked.length} sans marqueur ` +
        `(${results.length} au total, DÉRIVÉES du dépôt)\n`
    );
    for (const r of mute)
      console.log(
        `  MUETTE      ${r.url}\n              ${r.status}, ${r.bytes} octets, ` +
          `sans « ${r.expected} » — ${r.what}`
      );
    for (const r of unmeasured)
      console.log(`  NON MESURÉE ${r.url}\n              ${r.detail}`);
    for (const r of diverted)
      console.log(
        `  DÉTOURNÉE   ${r.url}
                portail intercalé : ${r.finalUrl}`
      );
    for (const r of unmarked) console.log(`  SANS MARQUEUR ${r.url}`);
    if (
      mute.length + unmeasured.length + unmarked.length + diverted.length ===
      0
    )
      console.log('  toutes les sources répondent avec leur marqueur.');
    console.log(
      `\nVERDICT : ${
        mute.length > 0
          ? 'des sources sont MUETTES'
          : unmeasured.length + diverted.length + unmarked.length > 0
            ? 'je n’ai pas pu tout mesurer'
            : 'toutes les sources sont VIVANTES'
      }`
    );
  }

  // UN SEUL endroit décide du code de sortie, et c'est celui que la garde éprouve.
  process.exitCode = exitCodeFor(results);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
