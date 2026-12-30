/* global Buffer, URL, URLSearchParams, fetch, process */
/** Génère les vecteurs binaires NASA/JPL Horizons consommés par l'application. */
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { refreshStartupManifest } from './lib/startup-manifest.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_DIR = resolve(ROOT, 'public/assets/ephemerides');
const API_URL = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const START_TIME = '1900-01-01';
const STOP_TIME = '2101-01-01';
const STEP_DAYS = 4;
/**
 * Pas plus fin pour les sondes dont la trajectoire a des événements rapides que 4 jours ne
 * résolvent pas : périhélie de Parker (190 km/s), périjoves de Juno et orbites saturniennes de
 * Cassini, arrivée de BepiColombo à Mercure, mise en route de JWST. Mesuré contre Horizons
 * (`pnpm ephemeris:validate`) avant le changement : erreur max 4,3e5 km (Parker), 1,56e6
 * (Juno), 4,1e5 (Cassini), 1,5e5 (BepiColombo), 1,5e4 (JWST). Ces fichiers pèsent 36 à
 * 85 Ko à 4 jours : le pas ciblé coûte peu, un pas global aurait quadruplé 29 Mo.
 */
const PROBE_EVENT_STEP_DAYS = 1;
const CENTER_IDS = {
  sun: '10',
  mercury: '199',
  // Centres des SEGMENTS DE SURVOL (ligne 45.10) : le CENTRE de la planète. Pour la Terre, le
  // segment est relatif à son centre (399) et s'ajoute à la Terre DESSINÉE au barycentre
  // Terre-Lune (fichier `earth`, cible 3), exactement comme la Lune y est placée.
  venus: '299',
  earth: '399',
  // Autour de la Lune, le segment s'ajoute à la Lune dessinée, qui n'a pas de fichier (`core/moonCentre.ts`).
  moon: '301',
  mars: '499',
  jupiter: '599',
  saturn: '699',
  uranus: '799',
  neptune: '899',
  pluto: '999',
  // Les PRIMAIRES de deux systèmes binaires (2026-10-04), et non leur barycentre : Horizons sert
  // le satellite relativement à ce corps, et c'est la géométrie de la PAIRE qui se voit.
  didymos: '920065803',
  patroclus: '920000617',
};
// IMPORTANT — le point-virgule final sur COMMAND force Horizons à chercher dans la base des
// PETITS corps (astéroïdes/comètes) plutôt que dans la table des corps majeurs/satellites.
// C'est correct et nécessaire pour désambiguïser un numéro de petit corps (ex. Cérès = astéroïde
// 1 — sans ';' Horizons pourrait matcher autre chose). C'est en revanche une erreur silencieuse
// pour un ID de planète/satellite majeur (ex. 699 = Saturne) : '699;' matche l'astéroïde 699 Hela
// au lieu de Saturne — un bug réel qui a affecté cette liste (voir fetchBody : la vérification
// du nom de cible sert de garde-fou définitif contre toute régression de ce type).
const BODIES = [
  // Coupés à l'époque depuis le lot 11b (cf. `requestSplitAtSolutionEpoch`) : leurs fichiers
  // précédents, d'une seule requête 1900-2101, s'écartaient de 0,5 à 1 km de plus de la
  // référence corrigée que ceux des quatorze corps coupés.
  // Pas mesurés au lot 12, par la règle du lot 11 (le plus grossier sous 20 km d'écart maximal,
  // décimation des fichiers livrés et interpolation par le code du service) : Cérès 16 jours
  // (14,7 km), Éris, Hauméa, Makémaké 64 jours (18,8 km).
  {
    name: 'ceres',
    target: '1;',
    expectedName: 'ceres',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 16,
    // La trajectoire que Dawn a mesurée (2026-12-24), et seulement là où l'en-tête d'Horizons la dit tirée de
    // ses données : ailleurs `2000001` sert une ancienne solution au sol, 76 km à côté de la nôtre en 2008.
    primary: {
      target: '2000001',
      insideJdTdb: 2457388.5,
      between: ['2012-01-01', '2067-01-08'],
    },
  },
  {
    name: 'eris',
    target: '136199;',
    expectedName: 'eris',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  {
    name: 'haumea',
    target: '136108;',
    expectedName: 'haumea',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  {
    name: 'makemake',
    target: '136472;',
    expectedName: 'makemake',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  // Lot 11 : les corps que seuls leurs éléments képlériens plaçaient (erreur moyenne sur
  // 1900-2100 de 1,4e4 km pour Sedna à 1,7e8 km pour Bennu). Mêmes COMMAND que
  // `scripts/validation-targets.json` : le binaire et sa validation lisent la même solution.
  //
  // Le pas n'est PAS celui des autres fichiers partout : c'est le plus grossier dont
  // l'interpolation, par le chemin même du service, reste sous 20 km d'écart MAXIMAL à des
  // vecteurs Horizons au pas d'un jour sur toute la plage (l'écart maximal déjà accepté du
  // fichier de Cérès, 19,6 km), et jamais plus fin que les 4 jours de tous les autres fichiers.
  // Mesuré par décimation de ces vecteurs d'un jour, écart moyen / maximal en km :
  //
  //   corps                    4 j            8 j           16 j          64 j
  //   Orcus, Quaoar, Gonggong,  0,002/0,006    0,004/0,017   0,043/0,215   5,2/19,3
  //   Sedna (identiques : c'est le ballant du Soleil autour du barycentre qui domine)
  //   Hygie                     0,025/0,077    0,336/1,2     5,0/19,3      572/8 160
  //   Ida                       0,034/0,068    0,456/1,06    6,8/17        486/3 910
  //   Vesta                     0,095/0,244    1,3/3,9       24/173
  //   Pallas                    0,074/0,361    1,0/5,8       15/92
  //   Psyché                    0,039/0,125    0,52/2,0      7,8/32
  //   Éros                      1,8/7,8        4,0/47
  //   Itokawa                   3,8/103        6,4/3 700
  //   Ryugu                     4,2/58         5,5/5 000
  //   Bennu                     5,9/1 150      8,2/13 400
  //   Halley                    0,6/485        8,1/6 670
  //
  // Les cinq derniers restent à 4 jours sans tenir les 20 km : leur écart maximal vient des
  // passages près de la Terre (Bennu, Itokawa, Ryugu) ou du périhélie (Halley), et il est de
  // cinq ordres de grandeur sous l'erreur des éléments qu'il remplace. Poids total 6,4 Mo, contre
  // 12,3 Mo au pas uniforme de 4 jours.
  //
  // `splitAtSolutionEpoch` : cf. `requestSplitAtSolutionEpoch`. Posé sur les quatorze, pas
  // seulement sur Itokawa et Ryugu où l'écart a été mesuré : partir de l'époque n'est jamais
  // moins juste, et c'est la seule manière de ne pas découvrir le prochain corps chaotique au
  // hasard d'une validation.
  {
    name: 'vesta',
    target: '4;',
    expectedName: 'vesta',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
    // Même règle que Cérès : 6 km d'écart en 2012, quand Dawn volait à 480 km du centre.
    primary: {
      target: '2000004',
      insideJdTdb: 2455927.5,
      between: ['2010-01-01', '2018-01-23'],
    },
  },
  {
    name: 'pallas',
    target: '2;',
    expectedName: 'pallas',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'hygiea',
    target: '10;',
    expectedName: 'hygiea',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 16,
  },
  {
    name: 'psyche',
    target: '16;',
    expectedName: 'psyche',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'ida',
    target: '243;',
    expectedName: 'ida',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 16,
  },
  {
    name: 'eros',
    target: '433;',
    expectedName: 'eros',
    center: 'sun',
    splitAtSolutionEpoch: true,
    // L'orbite établie par NEAR (page de l'objet -93), pendant son vol seulement : elle tient à 10 km de la
    // solution au sol de 1996 à 2001, puis s'en écarte de 110 km d'un coup (mesuré le 2026-12-24).
    primary: {
      target: '2000433',
      expectedName: '(2000433)',
      insideJdTdb: 2451545.5,
      between: ['1996-02-20', '2001-03-01'],
    },
  },
  {
    name: 'itokawa',
    target: '25143;',
    expectedName: 'itokawa',
    center: 'sun',
    splitAtSolutionEpoch: true,
  },
  {
    name: 'ryugu',
    target: '162173;',
    expectedName: 'ryugu',
    center: 'sun',
    splitAtSolutionEpoch: true,
  },
  {
    name: 'bennu',
    target: '101955;',
    expectedName: 'bennu',
    center: 'sun',
    // PAS de coupure : Horizons ne l'intègre pas, il le lit dans le fichier de trajectoire de la
    // mission OSIRIS-REx (en-tête « {source: ORX_merged_DE424} », sans ligne EPOCH), et la
    // requête longue coïncide avec une requête par liste de dates à 0,0 km (mesuré, lot 11).
    // Lu dans la réponse : « No ephemeris for target "101955 Bennu" prior to 1900-JAN-02 ».
    startTime: '1900-01-03',
  },
  // Numéro d'enregistrement de la solution de Horizons, le même que `validation-targets.json`.
  {
    name: 'halley',
    target: '90000030;',
    expectedName: 'halley',
    center: 'sun',
    splitAtSolutionEpoch: true,
  },
  // Pages des missions, vague 1 (2026-10-04) : les 23 cibles héliocentriques que le registre du
  // PDS déclare et que le catalogue n'avait pas. Mêmes COMMAND que `validation-targets.json` ;
  // pour une comète, l'enregistrement de la solution de l'apparition la plus proche (`CAP`),
  // dont la même requête rend bien `90000030` pour Halley.
  //
  // Le pas est MESURÉ par la règle du lot 11, ci-dessus, et désormais par un outil qui se
  // rejoue (`node scripts/measure-ephemeris-step.mjs`) : écart MAXIMAL en km du service de
  // production sur le fichier de 4 jours décimé à 8, 16, 32 et 64 jours, aux nœuds écartés.
  //
  //   corps                   8 j / 16 j / 32 j / 64 j                      pas retenu
  //   lutetia                 6,0 / 176,0 / 700,9 / 2 748                   → 8 j
  //   gaspra                  10,5 / 126,2 / 501,1 / 1 978                  → 8 j
  //   mathilde                9,2 / 271,5 / 1 085 / 4 329                   → 8 j
  //   steins                  6,1 / 170,6 / 677,5 / 2 682                   → 8 j
  //   annefrank               4,4 / 143,1 / 567,8 / 2 208                   → 8 j
  //   masursky                3,1 / 224,1 / 894,3 / 3 510                   → 8 j
  //   didymos                 414,7 / 1 498 / 4 358 / 12 215                → 1 j (cf. son entrée)
  //   dinkinesh               6,8 / 138,4 / 551,4 / 2 128                   → 8 j
  //   donaldjohanson          8,1 / 205,0 / 810,3 / 3 225                   → 8 j
  //   eurybates               0,1 / 1,5 / 23,1 / 1 974                      → 16 j
  //   polymele                0,1 / 1,5 / 24,4 / 1 860                      → 16 j
  //   leucus                  0,1 / 1,3 / 19,4 / 2 049                      → 32 j
  //   orus                    0,1 / 1,1 / 15,5 / 1 708                      → 32 j
  //   patroclus               0,1 / 2,0 / 30,5 / 1 304                      → 16 j
  //   apophis                 13 446 / 487 505 / 590 851 / 2 323 595        → 4 j
  //   arrokoth                0,2 / 0,2 / 2,4 / 19,3                        → 64 j
  //   tempel-1                48,5 / 774,1 / 31 232 / 122 157               → 4 j
  //   borrelly                107,9 / 1 703 / 27 368 / 101 639              → 4 j
  //   wild-2                  604 746 / 1 626 415 / 1 275 089 / 7 971 094   → 4 j
  //   hartley-2               731,9 / 11 289 / 452 736 / 1 255 009          → 4 j
  //   churyumov-gerasimenko   2 790 / 25 448 / 889 300 / 2 567 646          → 4 j
  //   giacobini-zinner        643,5 / 10 106 / 85 202 / 266 013             → 4 j
  //   grigg-skjellerup        1 818 / 27 134 / 159 748 / 479 665            → 4 j
  //
  // Wild 2 dès 8 jours : sa rencontre avec Jupiter de 1974 se joue en quelques jours. Didymos,
  // Apophis et les comètes restent au plancher pour la même famille de raison que Bennu et
  // Halley : un passage près d'une planète ou du périhélie.
  {
    name: 'lutetia',
    target: '21;',
    expectedName: 'lutetia',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'gaspra',
    target: '951;',
    expectedName: 'gaspra',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'mathilde',
    target: '253;',
    expectedName: 'mathilde',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
    // Même mission, même règle : 1 210,7 km au survol du 1997-06-27 (1 212 publiés), 1 165 sur la solution au sol.
    primary: {
      target: '2000253',
      expectedName: '(2000253)',
      insideJdTdb: 2450626.5,
      between: ['1996-02-28', '2001-02-01'],
    },
  },
  {
    name: 'steins',
    target: '2867;',
    expectedName: 'steins',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'annefrank',
    target: '5535;',
    expectedName: 'annefrank',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'masursky',
    target: '2685;',
    expectedName: 'masursky',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
  },
  {
    name: 'didymos',
    target: '65803;',
    expectedName: 'didymos',
    center: 'sun',
    splitAtSolutionEpoch: true,
    // Au pas d'UN jour et non de 4 (2026-10-05, décision de l'utilisateur, qui accepte les
    // octets) : au pas de 4 jours, l'interpolation de Didymos portait Dimorphos composé à
    // 15,85 km au pire, cent fois son diamètre. Cf. `docs/ARCHITECTURE.md` § « La position
    // composée d'un satellite de petit corps ».
    stepDays: 1,
    // Le primaire de la solution DART là où Horizons le sert : cf. `overlayPrimary`.
    primary: { target: '920065803', insideJdTdb: 2459000.5 },
  },
  {
    name: 'dinkinesh',
    target: '152830;',
    expectedName: 'dinkinesh',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
    // Les six cibles de Lucy que Horizons sert dans la solution de la MISSION (fin 2021 à début 2033,
    // 2026-12-24) : de 0,5 à 56 km de la solution au sol selon la cible, pour des passages à 431 km et plus.
    // Horizons ne les NOMME pas (« (20152830) ») : le nom attendu est ce numéro.
    primary: {
      target: '20152830',
      insideJdTdb: 2461000.5,
      expectedName: '(20152830)',
    },
  },
  {
    name: 'donaldjohanson',
    target: '52246;',
    expectedName: 'donaldjohanson',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 8,
    primary: {
      target: '20052246',
      insideJdTdb: 2461000.5,
      expectedName: '(20052246)',
    },
  },
  {
    name: 'eurybates',
    target: '3548;',
    expectedName: 'eurybates',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 16,
    primary: {
      target: '920003548',
      insideJdTdb: 2461000.5,
      expectedName: '(920003548)',
    },
  },
  {
    name: 'polymele',
    target: '15094;',
    expectedName: 'polymele',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 16,
    primary: {
      target: '920015094',
      insideJdTdb: 2461000.5,
      expectedName: '(920015094)',
    },
  },
  {
    name: 'leucus',
    target: '11351;',
    expectedName: 'leucus',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 32,
    primary: {
      target: '20011351',
      insideJdTdb: 2461000.5,
      expectedName: '(20011351)',
    },
  },
  {
    name: 'orus',
    target: '21900;',
    expectedName: 'orus',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 32,
    primary: {
      target: '20021900',
      insideJdTdb: 2461000.5,
      expectedName: '(20021900)',
    },
  },
  {
    name: 'patroclus',
    target: '617;',
    expectedName: 'patroclus',
    center: 'sun',
    splitAtSolutionEpoch: true,
    // 4 jours et non plus 16 (2026-10-05) : la grille de Menoetius, sans quoi le ballant du
    // primaire autour du barycentre (4,3 jours) ne se retire pas (`reflex`, cf. gravity.ts).
    stepDays: 4,
    primary: { target: '920000617', insideJdTdb: 2459000.5 },
  },
  {
    name: 'apophis',
    target: '99942;',
    expectedName: 'apophis',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
  },
  {
    // SEGMENT relatif à la TERRE (2026-12-25) : le 13 avril 2029, Apophis passe à 38 011 km du centre de la Terre,
    // qui plie sa route en quelques heures. Le fichier héliocentrique au pas de 4 jours ne connaît que le Soleil :
    // mesuré contre Horizons, il le plaçait jusqu'à 229 000 km de sa position du 11 au 17 avril, et à 41 038 km de
    // la Terre au plus près. Ailleurs dans le catalogue, aucun passage de petit corps ne demande ce fichier.
    // Bornes : là où l'écart du fichier héliocentrique retombe à celui du barycentre Terre-Lune (4 900 km, 0,2 %
    // de la distance), que porte toute position héliocentrique vue de la Terre. Pas : le plus grossier sous 20 km
    // au pire, décimé puis relu par le service (1 h : 0,9 km ; 3 h : 6,8 ; 4 h : 11,7 ; 6 h : 22,6).
    name: 'apophis-earth',
    target: '99942;',
    expectedName: 'apophis',
    center: 'earth',
    segmentOf: 'apophis',
    approach: true,
    startTime: '2029-04-09',
    stopTime: '2029-04-19',
    stepDays: 4 / 24,
  },
  {
    name: 'torifune',
    target: '98943;',
    expectedName: 'torifune',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
  },
  {
    name: 'arrokoth',
    target: '486958;',
    expectedName: 'arrokoth',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
    // La solution de la MISSION là où Horizons la sert (2026-12-24, fin 1993 à début 2034). La solution
    // au sol (JPL#3) s'en écarte de 21 668 km le jour du survol, surtout le long de la route : New
    // Horizons y passait 25 min trop tard et à 5 474 km au lieu des 3 537,7 km que la mission publie.
    primary: { target: '2486958', insideJdTdb: 2458484.5 },
  },
  {
    name: 'tempel-1',
    target: '90000192;',
    expectedName: 'tempel 1',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
    // L'année de Deep Impact, l'orbite que la mission a établie (`epoxi_merged`) : la sonde y passe à 500 km, la distance publiée, et non à
    // 113 km. En 2011 c'est l'inverse, la solution courante qui rend Stardust à 214 km (celle-ci est alors à 97 000 km) : d'où la borne.
    primary: {
      target: '1000093',
      insideJdTdb: 2453555.5,
      expectedName: '(1000093)',
      between: ['2005-01-03', '2005-12-31'],
    },
  },
  {
    name: 'borrelly',
    target: '90000306;',
    expectedName: 'borrelly',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
  },
  {
    name: 'wild-2',
    target: '90000863;',
    expectedName: 'wild 2',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
    // La solution courante est ajustée sur 2014-2024. En 2004 elle passe à 97 000 km de Stardust ; celle-ci (JPL
    // K103/10, observations de 1995 à 2012) à 236 km, la distance publiée. Avant 1995 elle reste la moins fausse :
    // 127 000 km de la solution de l'apparition de 1984, contre 1 056 000. Elles se rejoignent en octobre 2014, à
    // 3 600 km près : le raccord est là (mesuré le 2026-12-24).
    primary: {
      target: '90000861;',
      insideJdTdb: 2453006.5,
      between: ['1900-01-01', '2014-10-17'],
    },
  },
  {
    name: 'hartley-2',
    target: '90000960;',
    expectedName: 'hartley 2',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
    // L'orbite de la mission EPOXI, d'un an avant son passage à deux ans après : 694 km, la distance publiée.
    primary: { target: '1000041', insideJdTdb: 2455504.5 },
  },
  {
    name: 'churyumov-gerasimenko',
    target: '90000703;',
    expectedName: 'churyumov-gerasimenko',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
    // La solution de la MISSION là où Horizons la sert (2026-10-06) : rapportée à la solution
    // générale de la SBDB (90000703), Rosetta paraissait à 888-1 907 km de la comète en
    // 2014-2016, hors de sa sphère de Hill (220-670 km), donc jamais son satellite ; rapportée à
    // 1000012 (source `rosetta_merged`), elle est à ~170 km le 2015-07-26. Même classe de
    // défaut que Dimorphos et Menoetius (§ « La position composée d'un satellite de petit corps »).
    // Horizons ne NOMME pas cette solution (« (1000012) », source `rosetta_merged`) : le nom
    // attendu est donc celui-là, et la garde de `assertResolvedTarget` reste armée.
    primary: {
      target: '1000012',
      insideJdTdb: 2457230.5,
      expectedName: '(1000012)',
    },
  },
  {
    name: 'giacobini-zinner',
    target: '90000324;',
    expectedName: 'giacobini-zinner',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
  },
  {
    name: 'grigg-skjellerup',
    target: '90000378;',
    expectedName: 'grigg-skjellerup',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 4,
  },
  {
    name: 'orcus',
    target: '90482;',
    expectedName: 'orcus',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  {
    name: 'quaoar',
    target: '50000;',
    expectedName: 'quaoar',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  {
    name: 'gonggong',
    target: '225088;',
    expectedName: 'gonggong',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  {
    name: 'sedna',
    target: '90377;',
    expectedName: 'sedna',
    center: 'sun',
    splitAtSolutionEpoch: true,
    stepDays: 64,
  },
  // Jupiter et Uranus (lot 2b) : astronomy-engine y faisait 23 000 et 111 000 km d'erreur
  // moyenne contre Horizons sur 1900-2100, héritée telle quelle par toutes leurs lunes.
  { name: 'jupiter', target: '599', expectedName: 'jupiter', center: 'sun' },
  // Lot 12, parité : les corps qu'astronomy-engine plaçait seul reçoivent un fichier QUAND il
  // fait mieux, mesuré contre des vecteurs Horizons à un jour, dans le même repère. Mercure,
  // Vénus et le barycentre Terre-Lune à 8 jours (14,8 / 18,3 / 16,8 km d'écart maximal, contre
  // 2 637 / 1 428 km d'écart moyen pour astronomy-engine). Ganymède à 2 jours (80 km moyen
  // contre 170) et Callisto à 4 (120 contre 386), relatifs à Jupiter.
  //
  // PAS de fichier pour la Lune, Io et Europe, et c'est mesuré : leur interpolation entre deux
  // échantillons ne descend pas sous ce que fait astronomy-engine à un pas abordable (Lune 86 km
  // au pas de 2 jours contre 10,8 ; Io 362 au mieux contre 218 ; Europe 250 contre 119). Rapides
  // et fortement perturbées, elles feraient plusieurs dizaines de fois le poids pour y arriver.
  {
    name: 'mercury',
    target: '199',
    expectedName: 'mercury',
    center: 'sun',
    stepDays: 8,
  },
  {
    name: 'venus',
    target: '299',
    expectedName: 'venus',
    center: 'sun',
    stepDays: 8,
  },
  // La Terre est DESSINÉE au barycentre Terre-Lune (`positionBody`, cf. docs/ARCHITECTURE.md) :
  // son fichier est donc celui du barycentre (cible 3), et la Lune reste placée par rapport à
  // ce point par astronomy-engine.
  {
    name: 'earth',
    target: '3',
    expectedName: 'earth-moon barycenter',
    center: 'sun',
    stepDays: 8,
  },
  {
    name: 'ganymede',
    target: '503',
    expectedName: 'ganymede',
    center: 'jupiter',
    stepDays: 2,
  },
  {
    name: 'callisto',
    target: '504',
    expectedName: 'callisto',
    center: 'jupiter',
  },
  { name: 'uranus', target: '799', expectedName: 'uranus', center: 'sun' },
  { name: 'saturn', target: '699', expectedName: 'saturn', center: 'sun' },
  {
    name: 'enceladus',
    target: '602',
    expectedName: 'enceladus',
    center: 'saturn',
  },
  { name: 'rhea', target: '605', expectedName: 'rhea', center: 'saturn' },
  { name: 'titan', target: '606', expectedName: 'titan', center: 'saturn' },
  {
    name: 'iapetus',
    target: '608',
    expectedName: 'iapetus',
    center: 'saturn',
  },
  // Mars et Déimos à 8 jours, mesurés au lot 12 (16,4 et 7,6 km d'écart maximal) ; Phobos
  // reste à 4 (90 km au double du pas).
  {
    name: 'mars',
    target: '499',
    expectedName: 'mars',
    center: 'sun',
    stepDays: 8,
  },
  { name: 'phobos', target: '401', expectedName: 'phobos', center: 'mars' },
  {
    name: 'deimos',
    target: '402',
    expectedName: 'deimos',
    center: 'mars',
    stepDays: 8,
  },
  { name: 'neptune', target: '899', expectedName: 'neptune', center: 'sun' },
  {
    name: 'triton',
    target: '801',
    expectedName: 'triton',
    center: 'neptune',
    // Lot 12 : 17,4 km d'écart maximal au double du pas.
    stepDays: 8,
  },
  { name: 'pluto', target: '999', expectedName: 'pluto', center: 'sun' },
  { name: 'charon', target: '901', expectedName: 'charon', center: 'pluto' },
  {
    name: 'mimas',
    target: '601',
    expectedName: 'mimas',
    center: 'saturn',
  },
  {
    name: 'tethys',
    target: '603',
    expectedName: 'tethys',
    center: 'saturn',
  },
  { name: 'dione', target: '604', expectedName: 'dione', center: 'saturn' },
  {
    name: 'hyperion',
    target: '607',
    expectedName: 'hyperion',
    center: 'saturn',
  },
  {
    name: 'miranda',
    target: '705',
    expectedName: 'miranda',
    center: 'uranus',
  },
  { name: 'ariel', target: '701', expectedName: 'ariel', center: 'uranus' },
  {
    name: 'umbriel',
    target: '702',
    expectedName: 'umbriel',
    center: 'uranus',
  },
  {
    name: 'titania',
    target: '703',
    expectedName: 'titania',
    center: 'uranus',
  },
  {
    name: 'oberon',
    target: '704',
    expectedName: 'oberon',
    center: 'uranus',
  },
  {
    name: 'amalthea',
    target: '505',
    expectedName: 'amalthea',
    center: 'jupiter',
  },
  {
    name: 'proteus',
    target: '808',
    expectedName: 'proteus',
    center: 'neptune',
  },
  {
    name: 'nereid',
    target: '802',
    expectedName: 'nereid',
    center: 'neptune',
  },
  { name: 'styx', target: '905', expectedName: 'styx', center: 'pluto' },
  { name: 'nix', target: '902', expectedName: 'nix', center: 'pluto' },
  {
    name: 'kerberos',
    target: '904',
    expectedName: 'kerberos',
    center: 'pluto',
  },
  { name: 'hydra', target: '903', expectedName: 'hydra', center: 'pluto' },
  // Les satellites de deux cibles de missions (2026-10-04, vague 2). Horizons ne les sert que
  // sur une fenêtre BORNÉE, lue dans ses refus (« No ephemeris for target … prior to
  // 2000-JAN-02 », « after 2027-JUN-30 » pour Dimorphos (2030-DEC-30 jusqu'au 2026-11-03, relu ce jour), « after 2050-NOV-30 » pour Menoetius) :
  // hors d'elle, les éléments `relativeOrbitalElements` de la fiche prennent le relais.
  // Début au 2000-01-05, premier nœud de la grille commune de 4 jours partie de 1900-01-01 :
  // leurs échantillons tombent aux MÊMES instants que ceux des autres corps, et l'époque des
  // éléments de repli (2025-12-31) est celle de toutes les autres lunes.
  // Dimorphos est la reconstruction de DART (s547), avant ET après l'impact du 2022-09-26.
  {
    name: 'dimorphos',
    target: '120065803',
    expectedName: 'dimorphos',
    center: 'didymos',
    startTime: '2000-01-05',
    stopTime: '2027-06-29',
    // Au pas d'UN jour (2026-10-05) : l'intervalle qui contient l'impact ne se résout pas au
    // pas de 4 jours (44 heures à plus d'un diamètre, mesuré heure par heure), et le saut de
    // vitesse se lit dans l'en-tête d'Horizons (cf. `readImpulses`).
    stepDays: 1,
    impulses: ['DART impact was on'],
  },
  {
    name: 'menoetius',
    target: '120000617',
    expectedName: 'menoetius',
    center: 'patroclus',
    startTime: '2000-01-05',
    stopTime: '2050-11-29',
  },
  // Sondes spatiales — cibles JPL Horizons par ID négatif, pas de ';' final (contrairement aux
  // numéros de petits corps ambigus, ces IDs sont déjà uniques). `startTime` par corps évite de
  // demander des décennies de non-données à Horizons avant le lancement réel.
  {
    name: 'voyager1',
    target: '-31',
    expectedName: 'voyager 1',
    center: 'sun',
    // +1 jour après le lancement réel : Horizons n'a pas de vecteur au tout premier instant
    // (état initial encore indéterminé), une marge d'un jour tombe dans la couverture réelle.
    // `stopTime` : la solution de trajectoire Horizons pour une sonde est bornée dans le temps
    // (contrairement à la théorie planétaire) — au-delà, Horizons répond une erreur, pas des
    // données tronquées silencieusement. Bornes vérifiées une à une contre l'API réelle.
    startTime: '1977-09-06',
    stopTime: '2099-12-31',
  },
  {
    name: 'voyager2',
    target: '-32',
    expectedName: 'voyager 2',
    center: 'sun',
    startTime: '1977-08-21',
    stopTime: '2099-12-31',
  },
  {
    name: 'parker-solar-probe',
    target: '-96',
    expectedName: 'parker solar probe',
    center: 'sun',
    startTime: '2018-08-13',
    stopTime: '2029-12-31',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'jwst',
    target: '-170',
    // Horizons résout au nom complet "James Webb Space Telescope", pas au sigle.
    expectedName: 'james webb',
    center: 'sun',
    startTime: '2021-12-26',
    stopTime: '2031-08-23',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  // Vague C du catalogue (`docs/UNIVERSE_CATALOG.md`). Chaque fenêtre ci-dessous a été LUE
  // dans la réponse de Horizons, pas devinée : demander une fenêtre trop large fait répondre
  // « No ephemeris for target X prior to / after <date> », qui nomme les bornes réelles de la
  // solution de trajectoire. On se place un jour à l'intérieur de chaque côté.
  //
  // HUBBLE est délibérément ABSENT, et ce n'est pas un oubli. Il orbite à 540 km en 95
  // minutes : à l'échelle du Système solaire son marqueur se superposerait exactement à celui
  // de la Terre, et un échantillonnage à 4 jours ne représente rien d'une orbite de 95 minutes
  // — on afficherait un point faux à un endroit déjà occupé. Son ID Horizons est -48 si un
  // jour la couche instrument sait zoomer sur l'orbite terrestre.
  {
    name: 'new-horizons',
    target: '-98',
    expectedName: 'new horizons',
    center: 'sun',
    startTime: '2006-01-21',
    stopTime: '2049-12-31',
  },
  {
    name: 'cassini',
    target: '-82',
    expectedName: 'cassini',
    center: 'sun',
    // Mission TERMINÉE : plongée finale dans Saturne le 15 septembre 2017. Au-delà,
    // `getHeliocentricAU` rend `null` et la couche saute la sonde, une sonde détruite ne doit
    // pas continuer de voler. Ce fichier s'arrêtait au 2017-09-14 en affirmant que la solution
    // s'arrêtait là : FAUX, lu le 2026-10-15, Horizons sert Cassini jusqu'au 2017-09-15
    // 11:56:50 UT, et PROLONGE l'arc à travers Saturne (23 000 km du centre à 11:46). La
    // grille est donc calée à l'heure (TDB) pour que son dernier échantillon tombe sur la
    // dernière minute AVANT le niveau de 1 bar (10:45:32 UT, `pnpm contacts:generate`) : la
    // plongée entre dans la scène, la traversée de la planète n'y entre pas.
    startTime: '1997-10-17 10:46',
    stopTime: '2017-09-15 10:46',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'juno',
    target: '-61',
    expectedName: 'juno',
    center: 'sun',
    startTime: '2011-08-07',
    // Horizons ne sert plus Juno au-delà du 2028-09-02 01:37 UT (« No ephemeris for target
    // "Juno (spacecraft)" after », lu le 2026-10-11) ; le fichier livré allait jusqu'au
    // 2028-09-29, sur une solution antérieure que plus rien ne permettait de vérifier.
    stopTime: '2028-09-01',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'rosetta',
    target: '-226',
    expectedName: 'rosetta',
    center: 'sun',
    // Autre mission terminée : posée sur 67P le 30 septembre 2016.
    startTime: '2004-03-04',
    stopTime: '2016-10-03',
  },
  {
    name: 'bepicolombo',
    target: '-121',
    expectedName: 'bepicolombo',
    center: 'sun',
    startTime: '2018-10-22',
    stopTime: '2027-04-09',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    // SEGMENT relatif à Mercure (2026-10-06) : une fois en orbite, BepiColombo fait le tour de
    // Mercure en quelques heures (2 900 à 3 900 km du centre le 2027-03-15, Horizons), ce
    // qu'aucun fichier au pas d'UN jour ne décrit : l'application la plaçait jusqu'à 27 000 km
    // de la planète. Sur la phase `satelliteOf` dérivée, la position est donc celle de Mercure
    // plus ce vecteur, propagé à deux corps autour de Mercure entre deux ancres.
    //
    // Le pas se MESURE contre un tirage au pas de 10 min de la même phase : sans les
    // manœuvres, 12 h laissaient 3 118 km au pire (seize poussées de descente, de
    // décembre 2026 à mars 2027) ; avec elles, publiées en `impulses` et propagées d'un seul
    // côté, au plus 50 km après la capture (1,6 % de la distance à Mercure) et 127 km
    // avant, à 200 000 km. Le pas de 2 h ne faisait pas mieux au pire (103 km) pour six fois
    // les octets. Les manœuvres se LISENT dans le tirage fin (`core/impulseDetection.ts`) :
    // une trajectoire prédite se replanifie, et une liste écrite ici pourrirait.
    name: 'bepicolombo-mercury',
    target: '-121',
    expectedName: 'bepicolombo',
    center: 'mercury',
    segmentOf: 'bepicolombo',
    startTime: '2026-10-13',
    stopTime: '2027-04-09',
    stepDays: 0.5,
    impulseProbe: {
      stepDays: 10 / 1440,
      // Fond mesuré : 104 m au plus en 10 min ; poussées : 6 562 m au moins. Le seuil est
      // posé entre les deux ordres de grandeur, et le générateur imprime les deux.
      thresholdKm: 1,
    },
  },
  {
    name: 'osiris-rex',
    target: '-64',
    expectedName: 'osiris-rex',
    center: 'sun',
    startTime: '2016-09-10',
    stopTime: '2030-03-20',
  },
  {
    name: 'hayabusa2',
    target: '-37',
    // Horizons écrit « Hayabusa 2 », avec une espace ; la clé du catalogue n'en a pas.
    expectedName: 'hayabusa 2',
    center: 'sun',
    startTime: '2014-12-05',
    // Prolongée le 2026-12-23 (solution révisée le 2026-12-08, servie jusqu'au 2027-03-05) : la sonde quittait la
    // scène un mois avant ce jour.
    stopTime: '2027-03-05',
  },
  // SONDES DE L'ESA (2026-10-09). Bornes LUES dans Horizons ce jour (« No ephemeris for target
  // … prior to / after »), resserrées au jour plein : Solar Orbiter 2020-02-10 04:56 au
  // 2030-11-20 04:41 TDB, JUICE 2023-04-14 12:43 au 2031-07-21 06:30, Hera depuis le 2024-10-07
  // 16:08 (sa fin est à son entrée). Pas d'un jour : les trois enchaînent des survols (Vénus et la Terre, Mars pour Hera) que 4 jours ne résolvent pas.
  {
    name: 'solar-orbiter',
    target: '-144',
    expectedName: 'solar orbiter',
    center: 'sun',
    startTime: '2020-02-11',
    stopTime: '2030-11-19',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'juice',
    target: '-28',
    expectedName: 'juice',
    center: 'sun',
    startTime: '2023-04-15',
    stopTime: '2031-07-20',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'hera',
    target: '-91',
    expectedName: 'hera',
    center: 'sun',
    startTime: '2024-10-08',
    // Prolongée le 2026-12-23 : arrivée à Didymos le 2026-11-04, Horizons la sert jusqu'au 2027-01-13 00:00 TDB
    // (reconstruite jusqu'au 2026-11-01, PRÉDITE ensuite). À repousser à chaque nouvelle solution.
    stopTime: '2027-01-12',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  // ORBITEURS DE MARS DE L'ESA (ligne 45.11, pas 2, 2026-10-11). Bornes LUES dans Horizons ce
  // jour : Mars Express 2003-06-02 19:12 au 2033-01-01 00:01 TDB (reconstruite jusqu'au
  // 2026-09-23, prédite ensuite), ExoMars TGO 2016-03-14 08:14 au 2039-01-04 06:31 (ajustée
  // jusqu'au 2025-06-21, trajectoire de référence ensuite). Pas d'un jour pour le départ de la
  // Terre et l'arrivée à Mars ; autour de Mars, ce sont les SEGMENTS du plan
  // (`pnpm ephemeris:flybys`) qui placent la sonde, comme Juno autour de Jupiter.
  {
    name: 'mars-express',
    target: '-41',
    expectedName: 'mars express',
    center: 'sun',
    startTime: '2003-06-03',
    stopTime: '2032-12-31',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'exomars-tgo',
    target: '-143',
    expectedName: 'exomars16 tgo',
    center: 'sun',
    startTime: '2016-03-15',
    stopTime: '2039-01-03',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  // SONDES DE LA NASA VERS DES CORPS DU CATALOGUE (2026-12-24). Bornes LUES dans Horizons ce jour : Lucy
  // 2021-10-16 10:33 au 2033-03-13 16:42 TDB, DART 2021-11-24 07:17:53 à l'impact, Psyche
  // 2023-10-13 15:22 au 2029-02-27 12:19 (avant son arrivée), Europa Clipper 2024-10-14 16:15 au
  // 2034-09-03 04:46 (trajectoire de référence après le 2027-04-17).
  {
    name: 'lucy',
    target: '-49',
    expectedName: 'lucy',
    center: 'sun',
    startTime: '2021-10-17',
    stopTime: '2033-03-13',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'dart',
    target: '-135',
    expectedName: 'dart',
    center: 'sun',
    // Horizons prolonge DART jusqu'en 2099 en la posant sur Dimorphos. La grille est calée à la SECONDE pour que
    // son dernier échantillon tombe sur l'impact (en-tête d'Horizons : 23:14:24,183 UTC, soit 23:15:33,4 TDB).
    startTime: '2021-11-24 23:15:33',
    stopTime: '2022-09-26 23:15:33',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    // L'astéroïde porte déjà la clé « psyche ».
    name: 'psyche-spacecraft',
    target: '-255',
    expectedName: 'psyche (spacecraft)',
    center: 'sun',
    startTime: '2023-10-14',
    stopTime: '2029-02-27',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'europa-clipper',
    target: '-159',
    expectedName: 'europa clipper',
    center: 'sun',
    startTime: '2024-10-15',
    stopTime: '2034-09-03',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    // Horizons la sert dès le 2007-09-27 et la PRÉDIT jusqu'en 2043 en orbite de Cérès, en prévenant que les
    // événements de la fin de mission n'y sont pas. Le fichier s'arrête où finit la reconstruction.
    name: 'dawn',
    target: '-203',
    expectedName: 'dawn',
    center: 'sun',
    startTime: '2007-09-28',
    stopTime: '2018-10-31',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  // QUATRE MISSIONS FINIES dont les cibles étaient au catalogue (2026-12-24). Bornes LUES dans Horizons ce jour :
  // Galileo 1989-10-19 01:29 au 2003-09-30, MESSENGER 2004-08-03 07:14 au 2015-05-01 18:49, NEAR
  // 1996-02-19 02:00 au 2010-01-01, Stardust 1999-02-07 21:32 au 2011-03-13 (TDB).
  {
    // Horizons lui fait TRAVERSER Jupiter et repartir : la grille est calée pour finir sur la dernière minute avant
    // le niveau de 1 bar, comme Cassini à Saturne.
    name: 'galileo',
    target: '-77',
    expectedName: 'galileo',
    center: 'sun',
    startTime: '1989-10-19 18:58',
    stopTime: '2003-09-21 18:58',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    // Même piège à Mercure : l'arc passe sous la surface puis continue. Le dernier nœud tombe cinq secondes avant
    // le sol (`pnpm contacts:generate`), sur une fin de trajectoire PRÉDITE le 2015-04-02.
    name: 'messenger',
    target: '-236',
    expectedName: 'messenger',
    center: 'sun',
    startTime: '2004-08-03 19:28:00',
    stopTime: '2015-04-30 19:28:00',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    // Posée sur Éros le 2001-02-12, Horizons l'y garde jusqu'en 2010. Le fichier finit trois jours après, comme
    // celui de Rosetta : une sonde posée demande une ancre toutes les deux minutes, pour un point immobile.
    name: 'near-shoemaker',
    target: '-93',
    expectedName: 'near shoemaker',
    center: 'sun',
    startTime: '1996-02-20',
    stopTime: '2001-02-15',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'stardust',
    target: '-29',
    expectedName: 'stardust (bus)',
    center: 'sun',
    startTime: '1999-02-08',
    stopTime: '2011-03-12',
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  // OBJETS INTERSTELLAIRES (2026-10-08) : la solution d'Horizons, accélérations non
  // gravitationnelles comprises, au lieu du seul modèle à deux corps des éléments (122 919 km
  // d'écart au périhélie de 1I, 0,3 % de sa distance au Soleil). Bornes = la fenêtre affichée,
  // ±20 ans autour du périhélie (`config/interstellar.ts`), plus un jour de chaque côté : hors
  // de cette fenêtre l'application ne montre rien, il n'y a donc rien à servir. Mêmes COMMAND
  // que `scripts/derive-interstellar-elements.mjs`, nom rendu confronté de même.
  {
    name: 'oumuamua',
    target: '1I',
    expectedName: "1i/'oumuamua",
    center: 'sun',
    startTime: '1997-09-08',
    stopTime: '2037-09-11',
    // Le pas se MESURE par corps (2026-10-08, contre Horizons au pas d'une heure sur ±20 jours
    // autour du périhélie) : à 4 jours, 32 853 km pour 1I, qui passe à 0,26 UA ; à 1 jour, 141.
    // Borisov (2 UA, 2,9 km) et ATLAS (1,36 UA, 36,8 km) tiennent au pas de 4 jours.
    stepDays: PROBE_EVENT_STEP_DAYS,
  },
  {
    name: 'borisov',
    target: '2I',
    expectedName: 'borisov (c/2019 q4)',
    center: 'sun',
    startTime: '1999-12-07',
    stopTime: '2039-12-10',
    stepDays: 4,
  },
  {
    name: 'atlas',
    target: '3I',
    expectedName: 'atlas (c/2025 n1)',
    center: 'sun',
    startTime: '2005-10-28',
    stopTime: '2045-10-31',
    stepDays: 4,
  },
];

// Les sondes amorcées par `scripts/spacecraft-scaffold.mjs`, AVANT les segments, qui cherchent leur sonde ici.
BODIES.push(
  ...Object.entries(
    JSON.parse(
      await readFile(
        new URL('./horizons-spacecraft.json', import.meta.url),
        'utf8'
      )
    ).spacecraft
  ).map(([name, craft]) => ({ name, ...craft }))
);

/**
 * LES SEGMENTS DE SURVOL (ligne 45.10, 2026-10-11), un par rencontre planétaire qui en a
 * besoin, LUS dans le plan que `pnpm ephemeris:flybys --write` écrit
 * (`src/config/flybyEncounters.json`) : rencontre détectée sur la trajectoire vraie, intervalle
 * où le fichier héliocentrique échoue, pas le plus grossier dont la simulation tient la borne.
 * Aucune date ni aucun pas n'est écrit ici. Chaque segment est la position relative au CENTRE
 * de la planète, propagée à deux corps (hyperbole comprise) entre ses ancres.
 */
const FLYBY_PLAN = JSON.parse(
  await readFile(resolve(ROOT, 'src/config/flybyEncounters.json'), 'utf8')
);
const FLYBY_SEGMENTS = FLYBY_PLAN.encounters
  .filter((encounter) => encounter.segment)
  .flatMap((encounter) => {
    const probe = BODIES.find((entry) => entry.name === encounter.probe);
    if (!probe)
      throw new Error(
        `survol : sonde « ${encounter.probe} » absente de BODIES`
      );
    if (!encounter.segment.relativeTo && !CENTER_IDS[encounter.planet])
      throw new Error(
        `survol : aucun identifiant Horizons pour « ${encounter.planet} »`
      );
    const segment = {
      name: encounter.segment.name,
      target: probe.target,
      expectedName: probe.expectedName,
      center: encounter.planet,
      segmentOf: encounter.probe,
      // Un segment de SURVOL porte le drapeau ; une phase EN ORBITE est un segment ordinaire,
      // comme celui de BepiColombo autour de Mercure.
      ...(encounter.segment.kind === 'orbit' ? {} : { flyby: true }),
      // Les poussées que l'outil a TROUVÉES (mise en orbite), publiées telles quelles.
      ...(encounter.segment.impulses
        ? { plannedImpulses: encounter.segment.impulses }
        : {}),
      // Autour d'un PETIT CORPS, que Horizons ne sert pas toujours comme centre (Ryugu), le
      // segment est la sonde MOINS le corps tel que son fichier le dessine (cf. `fetchBody`).
      ...(encounter.segment.relativeTo
        ? { relativeTo: encounter.segment.relativeTo }
        : {}),
      startTime: encounter.segment.from,
      stopTime: encounter.segment.to,
      stepDays: encounter.segment.stepMinutes / 1440,
    };
    // Les DÉTAILS d'une phase autour d'un petit corps : quelques heures au pas de quelques
    // minutes, là où des manœuvres rapprochées cassent la phase (le service préfère le plus fin).
    const details = (encounter.segment.details ?? []).map((detail) => ({
      name: detail.name,
      target: probe.target,
      expectedName: probe.expectedName,
      center: encounter.planet,
      segmentOf: encounter.probe,
      detail: true,
      relativeTo: encounter.segment.relativeTo,
      ...(detail.impulses ? { plannedImpulses: detail.impulses } : {}),
      startTime: detail.from,
      stopTime: detail.to,
      stepDays: detail.stepMinutes / 1440,
    }));
    return [segment, ...details];
  });
BODIES.push(...FLYBY_SEGMENTS);
// Les lunes de planètes ajoutées par l'outil d'amorce (`scripts/entity-scaffold.mjs`), qui est seul à écrire ce fichier.
BODIES.push(
  ...Object.entries(
    JSON.parse(
      await readFile(new URL('./horizons-moons.json', import.meta.url), 'utf8')
    ).moons
  ).map(([name, moon]) => ({ name, ...moon })),
  // Et les petits corps, par `scripts/small-body-scaffold.mjs`.
  ...Object.entries(
    JSON.parse(
      await readFile(
        new URL('./horizons-small-bodies.json', import.meta.url),
        'utf8'
      )
    ).bodies
  ).map(([name, body]) => ({ name, ...body }))
);

/**
 * Le pas, dans l'unité la plus grossière qui l'exprime EXACTEMENT.
 *
 * Horizons n'accepte qu'un entier d'unités, et il accepte bien les MINUTES : vérifié à l'API le
 * 2026-09-28, `STEP_SIZE='15 m'` rend « Step-size : 15 minutes ». La version précédente
 * s'arrêtait aux heures et ARRONDISSAIT, si bien que tout pas sous une heure partait en
 * `'0 h'` : Horizons rend alors sa page d'erreur, et seule la vérification du nom de cible
 * l'attrapait, en disant « UNKNOWN », ce qui désigne le mauvais coupable. Les satellites
 * rapides ont besoin de ces minutes : Amalthée tourne en 11,96 h.
 */
function stepSize(stepDays, target) {
  if (Number.isInteger(stepDays)) return `'${stepDays} d'`;
  const hours = stepDays * 24;
  if (Number.isInteger(hours)) return `'${hours} h'`;
  const minutes = stepDays * 1440;
  if (!Number.isInteger(minutes))
    throw new Error(
      `${target}: le pas ${stepDays} j ne s'exprime pas en minutes entières ` +
        `(${minutes} min) — Horizons n'accepte qu'un entier d'unités`
    );
  if (minutes < 1)
    throw new Error(`${target}: pas trop fin pour Horizons (${minutes} min)`);
  return `'${minutes} m'`;
}

function buildUrl(
  target,
  center,
  startTime = START_TIME,
  stopTime = STOP_TIME,
  stepDays = STEP_DAYS
) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: `'${target}'`,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'VECTORS',
    CENTER: `500@${CENTER_IDS[center]}`,
    START_TIME: `'${startTime}'`,
    STOP_TIME: `'${stopTime}'`,
    STEP_SIZE: stepSize(stepDays, target),
    REF_PLANE: 'ECLIPTIC',
    REF_SYSTEM: 'ICRF',
    OUT_UNITS: 'AU-D',
    VEC_TABLE: '2',
    VEC_CORR: 'NONE',
    CSV_FORMAT: 'YES',
    TIME_DIGITS: 'FRACSEC',
    CAL_TYPE: 'GREGORIAN',
  });
  return `${API_URL}?${params}`;
}

/**
 * L'écart toléré entre deux pas : 0,2 ms. Un JD imprimé à 9 décimales et tenu en double (4,7e-10 j par cran) dépassait 1e-9 par pur arrondi
 * (Mars Pathfinder, pas de 2 min, 2026-12-30).
 */
const STEP_TOLERANCE_DAYS = 2e-9;

function parseVectors(result, name) {
  const start = result.indexOf('$$SOE');
  const end = result.indexOf('$$EOE');
  if (start < 0 || end <= start)
    throw new Error(`${name}: missing ephemeris block`);

  const rows = result
    .slice(start + 5, end)
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const fields = line.split(',').map((field) => field.trim());
      const jd = Number(fields[0]);
      const state = fields.slice(2, 8).map(Number);
      if (
        !Number.isFinite(jd) ||
        state.some((value) => !Number.isFinite(value))
      )
        throw new Error(`${name}: malformed row`);
      return { jd, state };
    });
  if (rows.length < 2) throw new Error(`${name}: not enough samples`);
  // Horizons imprime le JD à 9 décimales : sous la journée, la différence de deux lignes
  // s'écarte du pas demandé de ~4e-10 j (10 min devenaient 0,0069444440 j, soit une seconde de
  // dérive en fin de segment). Un pas est un nombre ENTIER de minutes (cf. `stepSize`) : on
  // publie celui-là quand la différence en est à moins de 1e-8 j.
  const measuredStep = rows[1].jd - rows[0].jd;
  const wholeMinutes = Math.round(measuredStep * 1440) / 1440;
  const stepDays =
    Math.abs(measuredStep - wholeMinutes) < 1e-8 ? wholeMinutes : measuredStep;
  for (let i = 1; i < rows.length; i++) {
    if (Math.abs(rows[i].jd - rows[i - 1].jd - stepDays) > STEP_TOLERANCE_DAYS)
      throw new Error(`${name}: non-uniform step at ${i}`);
  }
  return { rows, stepDays };
}

function encodeBinary(rows) {
  const buffer = Buffer.allocUnsafe(rows.length * 6 * 8);
  let offset = 0;
  for (const { state } of rows) {
    for (const value of state) {
      buffer.writeDoubleLE(value, offset);
      offset += 8;
    }
  }
  return buffer;
}

/**
 * Vérifie que Horizons a bien résolu la cible attendue plutôt qu'un homonyme numérique dans
 * une autre base (le bug qui a motivé cette fonction : '699;' matchait l'astéroïde 699 Hela
 * au lieu de Saturne — un résultat silencieusement plausible, jamais une erreur HTTP).
 */
function assertResolvedTarget(result, body) {
  const match = result.match(/Target body name:\s*([^\n{]+)/);
  const resolvedName = match?.[1]?.trim().toLowerCase() ?? '';
  if (!resolvedName.includes(body.expectedName)) {
    throw new Error(
      `${body.name}: Horizons resolved target "${body.target}" to "${resolvedName || 'UNKNOWN'}", expected a name containing "${body.expectedName}" — wrong COMMAND/CENTER, not a network error`
    );
  }
}

async function requestVectors(body, startTime, stopTime) {
  const response = await fetch(
    buildUrl(body.target, body.center, startTime, stopTime, body.stepDays),
    { headers: { 'User-Agent': 'Galaxy-Ephemeris-Generator/1.0' } }
  );
  if (!response.ok) throw new Error(`${body.name}: HTTP ${response.status}`);
  const payload = await response.json();
  if (typeof payload.result !== 'string')
    throw new Error(`${body.name}: invalid Horizons response`);
  assertResolvedTarget(payload.result, body);
  return payload.result;
}

/**
 * Deux requêtes, coupées à l'ÉPOQUE de la solution orbitale lue dans l'en-tête, au lieu d'une.
 *
 * Pour un petit corps, la réponse d'une requête 1900-2101 dépend de son étendue : comparée au
 * même instant TDB à une requête par liste de dates (lot 11), elle coïncide au début de la plage
 * et s'en écarte ensuite de plus en plus, comme une intégration partie de la première date
 * demandée qui accumulerait l'erreur de chaque rencontre planétaire. Itokawa, qui croise souvent
 * la Terre, s'écarte de 894 km en 2050 et de 14 663 km en 2098 ; Ryugu de 104 km en 2098. Coupé à
 * l'époque (2004 pour Itokawa), l'écart tombe sous 3 km sur toute la plage. Les deux moitiés
 * partent de l'époque, arrondie à un nœud de la grille pour que le pas reste uniforme, et
 * l'échantillon commun n'est gardé qu'une fois.
 */
async function requestSplitAtSolutionEpoch(body, startTime, stopTime) {
  const whole = await requestVectors(body, startTime, stopTime);
  const epoch = Number(whole.match(/EPOCH=\s*([\d.]+)/)?.[1]);
  if (!Number.isFinite(epoch))
    throw new Error(`${body.name}: no solution EPOCH in the Horizons header`);
  const { rows, stepDays } = parseVectors(whole, body.name);
  const first = rows[0].jd;
  const last = rows[rows.length - 1].jd;
  const node = first + Math.round((epoch - first) / stepDays) * stepDays;
  if (node <= first || node >= last) return whole;
  const before = await requestVectors(body, startTime, `JD ${node}`);
  const after = await requestVectors(body, `JD ${node}`, stopTime);
  return { before, after, node };
}

/**
 * Horizons refuse une demande trop longue, et un pas fin en fait une très vite : Encelade au pas
 * de six heures sur 1900-2100 vaut 293 660 lignes. On découpe donc en tranches, et les
 * FRONTIÈRES SE PRENNENT SUR LA GRILLE DU FICHIER LUI-MÊME (`JD <nœud>`), jamais sur une date
 * recalculée : le fichier est daté en TDB et une date ISO est comprise en UT, donc une
 * frontière calculée dériverait de ~69 s et le pas cesserait d'être uniforme au raccord.
 * L'échantillon commun à deux tranches n'est gardé qu'une fois, et l'uniformité est VÉRIFIÉE
 * au raccord comme elle l'est pour la coupe à l'époque.
 *
 * Une tranche ne dépasse JAMAIS la fin demandée : sans ce plafond le fichier débordait de deux
 * échantillons au-delà de `STOP_TIME`, donc le chemin découpé et le chemin d'un bloc ne
 * rendaient plus le même fichier, ce qu'un test compare octet pour octet.
 */
const MAX_ROWS_PER_REQUEST = 45_000;

// Un jour seul (« 2024-08-17 ») ou un jour et une heure (« 2024-08-17 18:00 », segments de
// survol), secondes comprises (« 2022-09-26 23:15:33 », l'impact de DART). Ne sert qu'à COMPTER
// les lignes : la requête garde la chaîne telle quelle. Une date illisible rendait `NaN`, donc
// zéro ligne et un fichier VIDE écrit sur le disque (2026-12-24) : elle est refusée.
const jdOfIso = (iso) => {
  const [day, time = '00:00'] = iso.split(' ');
  const ms = Date.parse(`${day}T${time.length === 5 ? `${time}:00` : time}Z`);
  if (!Number.isFinite(ms)) throw new Error(`date illisible : « ${iso} »`);
  return ms / 86_400_000 + 2440587.5;
};
const jdOfBound = (bound) =>
  typeof bound === 'string' && bound.startsWith('JD ')
    ? Number(bound.slice(3))
    : jdOfIso(bound);

async function requestChunked(body, startTime, stopTime) {
  const stepDays = body.stepDays ?? STEP_DAYS;
  const stopJd = jdOfIso(stopTime);
  const totalRows = Math.floor((stopJd - jdOfIso(startTime)) / stepDays) + 1;
  if (totalRows <= MAX_ROWS_PER_REQUEST)
    return parseVectors(
      await requestVectors(body, startTime, stopTime),
      body.name
    );

  const chunks = Math.ceil(totalRows / MAX_ROWS_PER_REQUEST);
  const spanDays = Math.ceil(totalRows / chunks) * stepDays;
  process.stdout.write(`${totalRows} lignes en ${chunks} tranches, `);

  let rows = [];
  let from = startTime;
  for (let guard = 0; guard <= chunks + 2; guard++) {
    const to = Math.min(jdOfBound(from) + spanDays, stopJd);
    const part = parseVectors(
      await requestVectors(body, from, `JD ${to.toFixed(9)}`),
      body.name
    );
    if (Math.abs(part.stepDays - stepDays) > 1e-9)
      throw new Error(
        `${body.name}: tranche au pas ${part.stepDays} j, attendu ${stepDays}`
      );
    if (rows.length === 0) rows = part.rows;
    else {
      const joint = rows[rows.length - 1].jd;
      if (Math.abs(part.rows[0].jd - joint) < 1e-9) part.rows.shift();
      else if (Math.abs(part.rows[0].jd - joint - stepDays) > 1e-9)
        throw new Error(
          `${body.name}: raccord non uniforme, ${joint} puis ${part.rows[0].jd}`
        );
      rows = rows.concat(part.rows);
    }
    const last = rows[rows.length - 1].jd;
    if (last + stepDays > stopJd) break;
    from = `JD ${(last + stepDays).toFixed(9)}`;
  }
  for (let i = 1; i < rows.length; i++) {
    if (Math.abs(rows[i].jd - rows[i - 1].jd - stepDays) > STEP_TOLERANCE_DAYS)
      throw new Error(`${body.name}: pas non uniforme à la ligne ${i}`);
  }
  return { rows, stepDays };
}

/**
 * LE PRIMAIRE D'UN SYSTÈME BINAIRE, LÀ OÙ HORIZONS LE SERT (2026-10-05).
 *
 * Le satellite d'un petit corps est stocké relativement au PRIMAIRE (`CENTER_IDS`), mais le
 * parent était lu sur sa solution AU SOL (`65803;`, `617;`), qui n'est pas ce corps : c'est une
 * autre orbite, ajustée sur l'astrométrie du couple non résolu. Mesuré contre Horizons, que l'on
 * a trouvé cohérent avec lui-même à 0,00 km (Dimorphos vu du Soleil = primaire vu du Soleil +
 * Dimorphos vu du primaire), TOUT l'écart du satellite composé venait de là : 112 km en 2002
 * pour Didymos, décroissant à 1-2 km en 2022-2024 ; de 59 à 502 km pour Patrocle, dont l'écart
 * se décompose exactement en −0,2202 × Menoetius + une constante lente (résidu sous 1,7 km).
 *
 * Sur l'intervalle où Horizons sert le primaire, ses vecteurs remplacent donc ceux de la
 * solution au sol, sur la MÊME grille. L'intervalle est SONDÉ par dichotomie à chaque génération
 * (le refus SPICE ne nomme aucune borne) et publié au manifeste ; le saut aux deux raccords est
 * imprimé, puisque c'est un changement de solution et non un mouvement.
 */
async function isCovered(body, target, jd) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: `'${target}'`,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'VECTORS',
    CENTER: `500@${CENTER_IDS[body.center]}`,
    TLIST: `'${jd}'`,
    VEC_TABLE: '1',
    CSV_FORMAT: 'YES',
  });
  const response = await fetch(`${API_URL}?${params}`, {
    headers: { 'User-Agent': 'Galaxy-Ephemeris-Generator/1.0' },
  });
  if (!response.ok) throw new Error(`${body.name}: HTTP ${response.status}`);
  const { result } = await response.json();
  return typeof result === 'string' && result.includes('$$SOE');
}

async function coverageEdge(body, target, inside, outside) {
  while (Math.abs(outside - inside) > 0.5) {
    const middle = (inside + outside) / 2;
    if (await isCovered(body, target, middle)) inside = middle;
    else outside = middle;
  }
  return inside;
}

const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';

/**
 * Les sauts de vitesse d'un corps, LUS dans l'en-tête d'Horizons et jamais saisis. L'entrée
 * déclare seulement la phrase qui ouvre la déclaration (`impulses: ['DART impact was on']`) ;
 * l'instant est celui que la même phrase donne en TDB (« equivalent to 2022-Sep-26
 * 23:15:33.365 TDB », coupé sur deux lignes dans la réponse). Une phrase absente, ou un instant
 * hors du fichier, fait ÉCHOUER la génération : un saut publié au mauvais endroit déformerait
 * l'intervalle qui le contient sans rien d'anormal à l'écran.
 */
async function readImpulses(body, rows) {
  const params = new URLSearchParams({
    format: 'json',
    COMMAND: `'${body.target}'`,
    OBJ_DATA: 'YES',
    MAKE_EPHEM: 'NO',
  });
  const response = await fetch(`${API_URL}?${params}`, {
    headers: { 'User-Agent': 'Galaxy-Ephemeris-Generator/1.0' },
  });
  if (!response.ok) throw new Error(`${body.name}: HTTP ${response.status}`);
  const { result } = await response.json();
  return body.impulses.map((phrase) => {
    const start = result.indexOf(phrase);
    const match =
      start === -1
        ? null
        : /equivalent to\s+(\d{4})-([A-Z][a-z]{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)\s+TDB/.exec(
            result.slice(start)
          );
    if (!match)
      throw new Error(
        `${body.name}: « ${phrase} » suivi d'un instant TDB introuvable dans l'en-tête Horizons`
      );
    const [, y, mon, d, h, mi, s] = match;
    const month = MONTHS.indexOf(mon) / 3;
    const ms =
      Date.UTC(Number(y), month, Number(d), Number(h), Number(mi)) +
      Number(s) * 1000;
    const jd = ms / 86_400_000 + 2_440_587.5;
    if (!(jd > rows[0].jd && jd < rows[rows.length - 1].jd))
      throw new Error(`${body.name}: saut au JD ${jd} hors du fichier`);
    process.stdout.write(`saut de vitesse au JD ${jd.toFixed(6)} TDB, `);
    return jd;
  });
}

async function overlayPrimary(body, rows, stepDays) {
  const { target } = body.primary;
  const first = rows[0].jd;
  const last = rows[rows.length - 1].jd;
  // Un point intérieur connu : le milieu de la grille des satellites de petits corps (2000-2050).
  const inside = Number(body.primary.insideJdTdb);
  if (!(await isCovered(body, target, inside)))
    throw new Error(
      `${body.name}: le primaire ${target} n'est pas servi au JD ${inside}`
    );
  // `between` : l'intervalle où l'en-tête d'Horizons dit la trajectoire tirée des données de la mission. Sans lui,
  // les bords sont ceux que le service couvre.
  const [low, high] = body.primary.between
    ? body.primary.between.map(
        (day) => Date.parse(day) / 86_400_000 + 2440587.5
      )
    : [
        await coverageEdge(body, target, inside, first),
        await coverageEdge(body, target, inside, last),
      ];
  const from = first + Math.ceil((low - first) / stepDays) * stepDays;
  const to = first + Math.floor((high - first) / stepDays) * stepDays;
  const primary = parseVectors(
    await requestVectors(
      {
        ...body,
        target,
        expectedName: body.primary.expectedName ?? body.expectedName,
      },
      `JD ${from.toFixed(9)}`,
      `JD ${to.toFixed(9)}`
    ),
    body.name
  );
  if (Math.abs(primary.stepDays - stepDays) > 1e-9)
    throw new Error(
      `${body.name}: primaire au pas ${primary.stepDays} j, attendu ${stepDays}`
    );
  const offset = Math.round((primary.rows[0].jd - first) / stepDays);
  const jump = (k) => {
    const a = rows[offset + k].state;
    const b = primary.rows[k].state;
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 149_597_870.7;
  };
  const jumps = [jump(0), jump(primary.rows.length - 1)];
  primary.rows.forEach((row, k) => {
    if (Math.abs(rows[offset + k].jd - row.jd) > 1e-9)
      throw new Error(`${body.name}: primaire hors grille au JD ${row.jd}`);
    rows[offset + k] = row;
  });
  process.stdout.write(
    `primaire ${target} du JD ${primary.rows[0].jd} au JD ${primary.rows.at(-1).jd} ` +
      `(saut aux raccords ${jumps.map((km) => `${km.toFixed(1)} km`).join(' / ')}), `
  );
  return {
    target,
    fromJdTdb: primary.rows[0].jd,
    toJdTdb: primary.rows.at(-1).jd,
  };
}

/**
 * Un SEGMENT dont les ancres sont espacées : tirage au pas fin, manœuvres DÉTECTÉES dans ce
 * tirage (`core/impulseDetection.ts`), puis une ancre gardée sur `stepDays / probe.stepDays`.
 * La gravité qui sert à détecter est celle que l'application emploie pour propager
 * (`attractorMu` du centre, lu au catalogue), chargée par `ssrLoadModule` comme les autres
 * scripts qui réutilisent `src/core/`.
 */
async function probeImpulses(body) {
  const probe = body.impulseProbe;
  const every = Math.round(body.stepDays / probe.stepDays);
  if (Math.abs(every * probe.stepDays - body.stepDays) > 1e-9)
    throw new Error(
      `${body.name}: le pas n'est pas un multiple du pas de sonde`
    );
  const { createServer } = await import('vite');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const loader = await createServer({
    configFile: REGISTRY_CONFIG,
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { alias: { '@': resolve(root, 'src') } },
  });
  try {
    const { detectImpulses, decimateAroundImpulses } =
      await loader.ssrLoadModule('/src/core/impulseDetection.ts');
    const { bodyDynamics } = await loader.ssrLoadModule(
      '/src/config/gravity.ts'
    );
    const mu = bodyDynamics()[body.center]?.attractorMu;
    if (!(mu > 0))
      throw new Error(
        `${body.name}: aucune masse au catalogue pour ${body.center}`
      );
    const fine = await requestChunked(
      { ...body, stepDays: probe.stepDays },
      body.startTime,
      body.stopTime
    );
    const found = detectImpulses(fine.rows, mu, probe.thresholdKm);
    process.stdout.write(
      `${found.impulses.length} manœuvres (résidu le plus faible ${found.weakestImpulseKm?.toFixed(3)} km ; ` +
        `fond médian ${found.backgroundMedianKm.toFixed(3)} km, max ${found.backgroundMaxKm.toFixed(3)} km), `
    );
    // Deux ordres de grandeur séparaient le fond des poussées à la mesure ; un fond qui
    // s'approche du seuil rendrait la détection arbitraire, et on le refuse.
    if (found.backgroundMaxKm > probe.thresholdKm / 3)
      throw new Error(
        `${body.name}: fond ${found.backgroundMaxKm} km trop près du seuil ${probe.thresholdKm} km`
      );
    return {
      rows: decimateAroundImpulses(fine.rows, every, found.impulses),
      stepDays: body.stepDays,
      impulses: found.impulses,
    };
  } finally {
    await loader.close();
  }
}

/**
 * UN SEGMENT AUTOUR D'UN PETIT CORPS (ligne 45.10, 2026-10-11) : la sonde et le corps, servis
 * tous deux depuis le Soleil sur la même grille, puis soustraits état par état. Horizons ne sert
 * un petit corps comme CENTRE que s'il porte un noyau de mission (Bennu, 67P ; ni Ryugu ni
 * Lutetia), et même alors c'est la solution de la MISSION, pas celle qui dessine le corps : la
 * paire que la scène montre est celle-ci. La commande du corps est celle que le plan a mesurée
 * (`relativeTo`, sa solution `primary` comprise).
 */
async function requestDifference(body) {
  const start = body.startTime;
  const stop = body.stopTime;
  const probe = await requestChunked({ ...body, center: 'sun' }, start, stop);
  const drawn = await requestChunked(
    {
      ...body,
      center: 'sun',
      target: body.relativeTo.command,
      expectedName: body.relativeTo.expect.toLowerCase(),
    },
    start,
    stop
  );
  if (
    probe.rows.length !== drawn.rows.length ||
    probe.rows.some((row, i) => Math.abs(row.jd - drawn.rows[i].jd) > 1e-9)
  )
    throw new Error(
      `${body.name}: grilles différentes pour ${body.target} et ${body.relativeTo.command}`
    );
  return {
    stepDays: probe.stepDays,
    rows: probe.rows.map((row, i) => ({
      jd: row.jd,
      state: row.state.map((v, k) => v - drawn.rows[i].state[k]),
    })),
  };
}

async function fetchBody(body) {
  process.stdout.write(`Fetching ${body.name}... `);
  let rows;
  let stepDays;
  let detectedImpulses;
  if (body.splitAtSolutionEpoch) {
    const split = await requestSplitAtSolutionEpoch(
      body,
      body.startTime,
      body.stopTime
    );
    if (typeof split === 'string') {
      ({ rows, stepDays } = parseVectors(split, body.name));
    } else {
      const before = parseVectors(split.before, body.name);
      const after = parseVectors(split.after, body.name);
      if (
        before.rows[before.rows.length - 1].jd !== split.node ||
        after.rows[0].jd !== split.node
      )
        throw new Error(`${body.name}: halves do not meet at JD ${split.node}`);
      rows = [...before.rows, ...after.rows.slice(1)];
      stepDays = before.stepDays;
      for (let i = 1; i < rows.length; i++) {
        if (
          Math.abs(rows[i].jd - rows[i - 1].jd - stepDays) > STEP_TOLERANCE_DAYS
        )
          throw new Error(`${body.name}: non-uniform step at ${i}`);
      }
      process.stdout.write(`split at JD ${split.node}, `);
    }
  } else if (body.impulseProbe) {
    ({
      rows,
      stepDays,
      impulses: detectedImpulses,
    } = await probeImpulses(body));
  } else if (body.relativeTo) {
    ({ rows, stepDays } = await requestDifference(body));
  } else {
    ({ rows, stepDays } = await requestChunked(
      body,
      body.startTime ?? START_TIME,
      body.stopTime ?? STOP_TIME
    ));
  }
  const primary = body.primary
    ? await overlayPrimary(body, rows, stepDays)
    : undefined;
  const impulses = body.impulses
    ? await readImpulses(body, rows)
    : (body.plannedImpulses ?? detectedImpulses);
  if (body.plannedImpulses)
    for (const jd of body.plannedImpulses) {
      if (jd <= rows[0].jd || jd >= rows.at(-1).jd)
        throw new Error(
          `${body.name}: poussée du plan hors du fichier (JD ${jd})`
        );
      if (rows.some((row) => Math.abs(row.jd - jd) < 1e-6))
        throw new Error(
          `${body.name}: poussée du plan posée sur une ancre (JD ${jd})`
        );
    }
  const binary = encodeBinary(rows);
  const hash = createHash('sha256').update(binary).digest('hex').slice(0, 12);
  const file = `${body.name}.${hash}.bin`;
  await writeFile(resolve(OUTPUT_DIR, file), binary);
  process.stdout.write(`${rows.length} samples\n`);
  return {
    file,
    target: body.target,
    center: body.center,
    startJdTdb: rows[0].jd,
    stepDays,
    sampleCount: rows.length,
    ...(primary ? { primary } : {}),
    ...(impulses ? { impulses } : {}),
    ...(body.segmentOf ? { segmentOf: body.segmentOf } : {}),
    ...(body.flyby ? { flyby: true } : {}),
    ...(body.detail ? { detail: true } : {}),
    ...(body.approach ? { approach: true } : {}),
  };
}

await mkdir(OUTPUT_DIR, { recursive: true });

/**
 * `--only a,b` : ne régénère QUE ces corps et garde les autres entrées du manifeste telles
 * quelles. Un `generate` complet refetcherait tout, et chaque solution Horizons raffinée
 * depuis changerait des fichiers sans rapport avec la modification voulue.
 */
const onlyIndex = process.argv.indexOf('--only');
/**
 * `--flybys` : régénère les SEGMENTS DE SURVOL du plan, et retire du manifeste ceux qui n'y
 * sont plus (leur nom porte `--`, réservé à ces segments). C'est la commande à rejouer après
 * `pnpm ephemeris:flybys --write`.
 */
const flybys = process.argv.includes('--flybys');
const only = flybys
  ? new Set(FLYBY_SEGMENTS.map((body) => body.name))
  : onlyIndex === -1
    ? null
    : new Set(process.argv[onlyIndex + 1].split(','));
// `--with-segments` : avec `--only`, les segments planifiés de ces sondes aussi.
if (only && process.argv.includes('--with-segments'))
  for (const segment of FLYBY_SEGMENTS)
    if (only.has(segment.segmentOf)) only.add(segment.name);
if (only) {
  const manifest = JSON.parse(
    await readFile(resolve(OUTPUT_DIR, 'manifest.json'), 'utf8')
  );
  const replaced = [];
  /**
   * La gravité publiée (`pnpm ephemeris:oblateness`) se perd ici, puisque `fetchBody` rend une entrée neuve. Elle vient du relevé
   * des faits et non du fichier, mais c'est l'outil qui la calcule : on DIT donc de le rejouer. Sans cela la lune repartirait sur
   * sa conique, et toute mesure faite dans la foulée serait fausse. Garde : `src/config/moonGravity.test.ts`.
   */
  const lostGravity = [];
  const lostReflex = [];
  /**
   * `generatedAt` ne se réécrit QUE si des octets ont changé.
   *
   * Sinon une régénération d'un seul corps produisait un diff qui ne décrit rien : le contenu
   * identique, la date d'exécution différente. C'est la même faute que le lot 25 a fermée pour le
   * relevé des faits — une date d'exécution n'appartient à rien — et une date par corps coûterait
   * 18 % du manifeste, qui est demandé à CHAQUE démarrage. Le champ dit donc désormais quand les
   * octets livrés ont changé pour la dernière fois, ce qui est vrai et utile.
   */
  let changedBytes = false;
  // Un segment que le plan ne porte plus s'en va : de toutes les sondes (`--flybys`), ou des sondes nommées (`--with-segments`).
  if (flybys || process.argv.includes('--with-segments')) {
    for (const [name, entry] of Object.entries(manifest.bodies)) {
      if (!name.includes('--') || only.has(name)) continue;
      if (!flybys && !only.has(name.split('--')[0])) continue;
      replaced.push(entry.file);
      delete manifest.bodies[name];
      changedBytes = true;
      process.stdout.write(`segment retiré du plan : ${name}\n`);
    }
  }
  for (const name of only) {
    const body = BODIES.find((entry) => entry.name === name);
    if (!body) throw new Error(`--only : corps inconnu « ${name} »`);
    const previous = manifest.bodies[name]?.file;
    const hadGravity =
      manifest.bodies[name]?.oblateness !== undefined ||
      manifest.bodies[name]?.orbitGmKm3S2 !== undefined;
    const hadReflex = manifest.bodies[name]?.reflex !== undefined;
    manifest.bodies[name] = await fetchBody(body);
    if (previous && previous !== manifest.bodies[name].file)
      replaced.push(previous);
    if (hadGravity) lostGravity.push(name);
    // Même cas pour le ballant publié (`pnpm ephemeris:reflex`), dérivé lui aussi du fichier.
    if (hadReflex) lostReflex.push(name);
    // Le nom du fichier EST son empreinte : s'il ne change pas, aucun octet livré n'a changé.
    if (previous !== manifest.bodies[name].file) changedBytes = true;
  }
  if (changedBytes) manifest.generatedAt = new Date().toISOString();
  await writeFile(
    resolve(OUTPUT_DIR, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );
  refreshStartupManifest(OUTPUT_DIR);
  // Les anciens fichiers ne partent qu'APRÈS l'écriture du manifeste. Une requête qui échouait
  // au milieu de la liste laissait sinon, sur disque, un manifeste désignant des fichiers déjà
  // supprimés (arrivé au lot 11, sur une réponse Horizons sans ligne EPOCH).
  for (const file of replaced) await unlink(resolve(OUTPUT_DIR, file));
  process.stdout.write(`Updated ${[...only].join(', ')}\n`);
  process.exitCode = 0;
  if (lostGravity.length > 0) {
    process.stdout.write(
      `
À FAIRE MAINTENANT : ${lostGravity.join(', ')} portait la gravité de sa planète. ` +
        `Rejouer « pnpm ephemeris:oblateness » avant toute mesure.
`
    );
    process.exitCode = 1;
  }
  if (lostReflex.length > 0) {
    process.stdout.write(
      `
À FAIRE MAINTENANT : ${lostReflex.join(', ')} portait un facteur de ballant dérivé du ` +
        `fichier remplacé. Rejouer « pnpm ephemeris:reflex » avant toute mesure.
`
    );
    process.exitCode = 1;
  }
  // Pas de process.exit() pendant qu'un fetch peut garder une connexion ouverte (plantage
  // libuv sous Windows, cf. check-deployed-bundle.mjs) : on sort par le chemin normal.
}

async function generateAll() {
  const manifest = {
    version: 1,
    source: 'NASA/JPL Horizons',
    generatedAt: new Date().toISOString(),
    frame: 'ECLIPTIC_J2000',
    center: 'SUN',
    units: 'AU-D',
    coverage: { start: START_TIME, stop: STOP_TIME },
    bodies: {},
  };

  for (const body of BODIES) manifest.bodies[body.name] = await fetchBody(body);

  const activeFiles = new Set(
    Object.values(manifest.bodies).map((body) => body.file)
  );
  for (const file of await readdir(OUTPUT_DIR)) {
    if (file.endsWith('.bin') && !activeFiles.has(file))
      await unlink(resolve(OUTPUT_DIR, file));
  }

  await writeFile(
    resolve(OUTPUT_DIR, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );
  refreshStartupManifest(OUTPUT_DIR);
  process.stdout.write(`Wrote ${OUTPUT_DIR}\n`);
}

if (!only) await generateAll();
