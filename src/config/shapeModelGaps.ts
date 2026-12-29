/**
 * LES CORPS SANS MODÈLE DE FORME, ET POURQUOI — la recherche de sources, écrite une fois.
 *
 * Module PUR : il porte le résultat d'une recherche, pas un jugement. La confrontation au
 * catalogue et à l'inventaire vit dans `src/config/shapeModelGaps.test.ts`.
 *
 * POURQUOI CE FICHIER EXISTE. La règle de parité est claire : un manque se comble ou s'écrit avec
 * sa raison. `pnpm inventory:gaps` liste les corps « sans modèle de forme et plus petits que le
 * plus grand corps qui en a un », et cette liste se lisait NUE — sans dire si personne n'avait
 * cherché, ou si la source n'existe pas. Ce sont deux choses très différentes.
 *
 * CE QUI A ÉTÉ CHERCHÉ le 2026-09-29, et où :
 *
 *   - `non_mission/EAR_A_5_DDR_STOOKE_SHAPE_MODELS_V2_0` (la source d'Amalthée et de Protée) :
 *     Ida, Mathilde, Gaspra, Halley, Amalthée, Thébé, Larissa, Protée, Janus, Épiméthée,
 *     Prométhée, Pandore ;
 *   - `non_mission/EAR_A_5_DDR_SHAPE_MODELS_V2_1` (la source de Déimos) : Vesta, Ida, Mathilde,
 *     Gaspra et d'autres astéroïdes ;
 *   - `multi_mission/` : Mimas, Phœbé, Téthys, Dioné, Phobos.
 *
 * MIMAS EN EST SORTI, et c'est le résultat de cette recherche : son modèle est livré depuis le
 * lot 32. Les sept qui restent n'ont rien dans ces trois collections.
 *
 * LE CAS DES QUATRE LUNES DE PLUTON MÉRITE SA PROPRE PHRASE, parce qu'il était plausible que
 * New Horizons les ait modelées : le jeu dérivé de la mission est
 * `urn:nasa:pds:nh_derived:plutosystem_geophysics`, et sa description dit « Mosaics, Topographic
 * Maps, and Bond Albedo Maps for **Pluto and Charon** ». Ni Hydra, ni Nix, ni Kerberos, ni Styx.
 * Le premier essai avait rendu un HTTP 403, qui est un blocage d'agent et NON une absence :
 * conclure dessus aurait été la faute que le lot 28 a apprise sur Nature.
 * COMPLÉTÉ le 2026-12-28 : l'auteur des modèles de Nix et d'Hydre les a déposés lui-même sur figshare, hors du PDS. Ils sont livrés.
 * Pour Kerbéros et Styx il n'y a rien : New Horizons ne les a vues que sur dix et cinq pixels de large.
 */

/** Pourquoi un corps n'a pas de modèle de forme. Une raison par CAUSE, jamais une phrase libre. */
type ShapeGapReason =
  /**
   * Aucune des trois collections de formes du PDS ne le contient. C'est une absence CHERCHÉE,
   * pas une absence supposée.
   */
  | 'no-published-mesh'
  /**
   * La sonde qui aurait pu le modeler ne l'a pas fait : son jeu dérivé nomme d'autres corps.
   * Distingué de la cause précédente parce qu'il se rouvrira si la mission publie plus tard.
   */
  | 'mission-derived-set-excludes-it'
  /**
   * Un maillage EST publié, et sa source est nommée (`source`) ; son import est la vague suivante
   * des cibles de missions (2026-10-04). Un manque écrit, pas une absence : il se referme en
   * livrant le modèle, et la garde exige alors que l'entrée sorte d'ici.
   */
  | 'published-not-imported'
  /**
   * Le jeu est NOMMÉ par l'archive elle-même (`source`), mais son hôte refuse de le servir :
   * HTTP 403 sur tout `pdssbn.astro.umd.edu/holdings/`, mesuré le 2026-10-04, alors que les pages
   * de mission du même serveur répondent 200 et citent ces jeux. Une absence d'accès, pas de
   * source : à re-mesurer avant de conclure quoi que ce soit d'autre. RE-MESURÉ le 2026-10-07 :
   * inchangé, tout `/holdings/` (jeux PDS3 et `pds4-…`) en 403 depuis cette machine ET depuis un
   * autre réseau (WebFetch), alors que l'accueil et les index du serveur répondent 200.
   */
  | 'archive-refuses-access'
  /**
   * Rien trouvé, le 2026-10-04, dans les trois registres interrogés pour les cibles de missions :
   * le registre du PDS par cible (bundles ET collections), le dossier `SHAPE` de la PSA pour
   * Rosetta, et la table `asteroid_models` de DAMIT. Une absence CHERCHÉE.
   */
  | 'not-found-in-registries'
  /**
   * Plusieurs solutions publiées qui se contredisent, sans taille étalonnée (`source`) : en
   * importer une serait présenter un CHOIX comme une mesure, et son échelle viendrait du
   * catalogue, ce qui rendrait tautologique la garde du volume. Leucus, 2026-10-04.
   */
  | 'ambiguous-solutions'
  /**
   * Le jeu est servi, mais il ne déclare AUCUNE licence (`source`), et l'avis général de son
   * éditeur exclut les usages autres qu'éducatifs ou éditoriaux sans licence particulière. On
   * n'importe pas sur une licence supposée : 67P, lu le 2026-10-04. [SUPERSEDED le 2026-10-06 pour
   * 67P : les archives de l'ESA déclarent CC BY-NC 3.0 IGO, l'utilisateur l'a acceptée, son modèle est
   * livré. La cause reste pour un prochain jeu servi sans licence.]
   */
  | 'licence-not-stated'
  /**
   * Le jeu est servi et lisible, mais ce n'est PAS un maillage fermé (`source`) : des cartes
   * d'élévation de la seule face imagée. Importer l'un ferait passer une moitié de corps pour un
   * corps. Borrelly, relu le 2026-12-03 : l'hôte du PDS SBN répond de nouveau (200, témoin 404).
   */
  | 'partial-coverage-only'
  /**
   * L'agence de la mission a une forme, mais ne l'a pas publiée (`source`) : Torifune, survolé le 5 juillet 2026.
   * Distinct de l'absence cherchée, parce que celui-ci se refermera de lui-même : relire l'archive nommée.
   */
  | 'mission-model-not-released'
  /**
   * Aucune sonde ne l'a approché : ce qu'on sait de sa taille vient d'une étoile qu'il a cachée (`source`), ce qui donne au mieux
   * un ellipsoïde, jamais un maillage. Les lunes d'Hauméa, 2026-12-26.
   */
  | 'occultation-only';

export interface ShapeModelGap {
  /** Nom du corps au catalogue. */
  readonly body: string;
  /** Rayon moyen publié, en km, tel que la fiche le porte. */
  readonly radiusKm: number;
  readonly reason: ShapeGapReason;
  /** Le jeu publié, pour toute raison qui nomme un jeu (tout sauf les absences cherchées). */
  readonly source?: string;
}

/**
 * LES SEPT du 2026-09-29 (après que Mimas en est sorti), puis les cibles de missions du 2026-10-04. Chiffres LUS du catalogue ; le test les recompare et
 * rougit si un corps gagne un modèle et reste ici, ou en perd un et n'y est pas.
 */
export const SHAPE_MODEL_GAPS: readonly ShapeModelGap[] = [
  { body: 'enceladus', radiusKm: 252.1, reason: 'no-published-mesh' },
  { body: 'miranda', radiusKm: 235.8, reason: 'no-published-mesh' },
  { body: 'nereid', radiusKm: 170, reason: 'no-published-mesh' },
  // Nix et Hydre sont sorties d'ici le 2026-12-28 : leurs modèles sont sur figshare (Porter 2021), pas au PDS.
  { body: 'kerberos', radiusKm: 6, reason: 'mission-derived-set-excludes-it' },
  { body: 'styx', radiusKm: 5.2, reason: 'mission-derived-set-excludes-it' },
  // Les cibles de missions entrées au catalogue le 2026-10-04. Rayons LUS des fiches (diamètre
  // SBDB / 2), recomparés par le test.
  {
    body: 'leucus',
    radiusKm: 20.5,
    reason: 'ambiguous-solutions',
    source:
      'DAMIT, modèles convexes 6692 (pôle 321°, 77°) et 6693 (152°, 51°), qualité 1, taille non étalonnée',
  },
  // Wild 2 est sorti d'ici le 2026-12-03 : l'hôte du SBN sert de nouveau ses jeux (200, témoin 404).
  // Hartley 2 est sorti d'ici le 2026-12-03 : son rayon équivalent-volume (0,58 ± 0,018 km, PDS) concorde avec le modèle.
  { body: 'annefrank', radiusKm: 2.4, reason: 'not-found-in-registries' },
  { body: 'masursky', radiusKm: 5.372, reason: 'not-found-in-registries' },
  // Dinkinesh est sorti d'ici le 2026-12-29 : aucun modèle n'est publié, le sien est calculé ici depuis les photos (`stereo.py`).
  // Leucus, Eurybate et Oros ont un modèle convexe publié sans son maillage : ses trois dimensions sont dessinées depuis le 2026-12-29
  // (`config/articleShapes.ts`), et Polymèle l'est par les rayons du noyau de la mission.
  { body: 'eurybates', radiusKm: 34.65, reason: 'not-found-in-registries' },
  { body: 'polymele', radiusKm: 10.5375, reason: 'not-found-in-registries' },
  { body: 'orus', radiusKm: 30.25, reason: 'not-found-in-registries' },
  // Borrelly (corrigé le 2026-10-07, relu le 2026-12-03) : la page des types de données comète du
  // même hôte (`data_sb/comet_type.shtml`, § Shape Models) NOMME ce jeu. L'hôte le sert désormais
  // (dlrdem.tab, usgsdem.tab), mais ce sont des cartes d'élévation de la face vue par DS1, pas un
  // maillage fermé : il ne donne pas une forme entière.
  {
    body: 'borrelly',
    radiusKm: 2.4,
    reason: 'partial-coverage-only',
    source:
      "ds1-c-micas-5-borrelly-dem-v1.0 (cartes d'elevation de la face vue, pas un maillage ferme)",
  },
  { body: 'giacobini-zinner', radiusKm: 1, reason: 'not-found-in-registries' },
  {
    body: 'grigg-skjellerup',
    radiusKm: 1.3,
    reason: 'not-found-in-registries',
  },
  // Patrocle et Menoetius : rien au registre, seulement deux ellipsoïdes ajustés sur une occultation (Buie et al. 2015), dessinés
  // depuis le 2026-12-28 (`config/articleShapes.ts`) ; ce ne sont pas des maillages.
  { body: 'patroclus', radiusKm: 56.5, reason: 'not-found-in-registries' },
  // Didymos et Dimorphos sont sortis d'ici à la vague 4, lus en DSK chez NAIF.
  { body: 'menoetius', radiusKm: 52, reason: 'not-found-in-registries' },
  // Torifune (2026-12-23) : le communiqué de la JAXA parle du « shape model » de son équipe, susceptible d'être révisé,
  // et aucun fichier n'est servi. Ni le registre du PDS (témoin : Ryugu, trouvé) ni la table des astéroïdes de DAMIT
  // (témoin : Apophis, trouvé) ne connaissent ce corps. Fatka et al. 2026 (arXiv 2607.03276) ont calculé un modèle convexe
  // d'AVANT le survol ; ils n'en déposent que les paramètres, au CDS, et le disent aveugle aux creux.
  {
    body: 'torifune',
    radiusKm: 0.27,
    reason: 'mission-model-not-released',
    source:
      "JAXA, modele cite par le communique du 30 juillet 2026, absent de l'archive DARTS de Hayabusa2",
  },
  // Les lunes d'Hauméa (2026-12-26). L'ellipsoïde de Hi'iaka EST dessiné (`articleShapes`) ; Namaka n'a qu'une corde, son rayon est
  // une valeur de travail. La table des astéroïdes de DAMIT ne connaît pas Hauméa (témoin : Apophis, trouvé).
  {
    body: 'hiiaka',
    radiusKm: 185,
    reason: 'occultation-only',
    source: 'Fernández-Valenzuela et al. 2025, occultation du 2021-04-16',
  },
  {
    body: 'namaka',
    radiusKm: 75,
    reason: 'occultation-only',
    source: 'Rommel et al. 2025, occultation du 2025-03-16, une seule corde',
  },
  // La lune de Makémaké (2026-12-26) : un point lumineux sur les images de Hubble, son rayon est une valeur de travail.
  { body: 'mk2', radiusKm: 87.5, reason: 'not-found-in-registries' },
  // Xiangliu, la lune de Gonggong (2026-12-26) : un point lumineux elle aussi.
  { body: 'xiangliu', radiusKm: 100, reason: 'not-found-in-registries' },
  // Dactyle, la lune d'Ida (2026-12-29) : ses trois dimensions SONT dessinées (`articleShapes`) ; aucun maillage n'est publié.
  { body: 'dactyl', radiusKm: 0.695, reason: 'not-found-in-registries' },
  // Queta, la lune d'Eurybate (2026-12-29) : un point lumineux, sa taille est estimée.
  { body: 'queta', radiusKm: 0.6, reason: 'not-found-in-registries' },
  // Selam, la lune de Dinkinesh (2026-12-26) : ses deux lobes SONT dessinés (`articleShapes`), en ellipsoïdes ; l'article annonçait un
  // modèle de forme de Dinkinesh aux archives de la NASA pour 2024, il n'y est pas.
  { body: 'selam', radiusKm: 0.1408, reason: 'not-found-in-registries' },
  // Les lunes d'Orcus et de Quaoar (2026-12-26). L'ellipsoïde de Weywot EST dessiné (`articleShapes`) ; Vanth est une sphère.
  {
    body: 'vanth',
    radiusKm: 221.5,
    reason: 'occultation-only',
    source: 'Sickafoose et al. 2019, occultation du 2017-03-07',
  },
  {
    body: 'weywot',
    radiusKm: 73,
    reason: 'occultation-only',
    source:
      'Collyer et al. 2026, occultation du 2023-06-22 et images de Hubble',
  },
];

/** Les collections interrogées, pour que la prochaine recherche parte d'où celle-ci s'arrête. */
export const SHAPE_COLLECTIONS_SEARCHED: readonly string[] = [
  'non_mission/EAR_A_5_DDR_STOOKE_SHAPE_MODELS_V2_0',
  'non_mission/EAR_A_5_DDR_SHAPE_MODELS_V2_1',
  'multi_mission/',
  'urn:nasa:pds:nh_derived:plutosystem_geophysics',
  // 2026-10-04, pour les cibles de missions :
  'registre du PDS, par cible (Product_Bundle et Product_Collection)',
  'ESA PSA, INTERNATIONAL-ROSETTA-MISSION/SHAPE/ et les jeux de Steins et Lutetia',
  'DAMIT, table asteroid_models (témoin : Pallas 4395, Psyché 1806)',
  'pdssbn.astro.umd.edu, pages de mission Deep Impact, Stardust, DS1, EPOXI',
  // 2026-10-04, vague 4 : la même forme servie AILLEURS que l'hôte qui refuse.
  'NAIF, archive SPICE PDS4 de DART (dsk/), et serveur SPICE de l’ESA pour Hera (dsk/)',
  'NAIF, archives SPICE de New Horizons (PDS3) et de Lucy (PDS4) : Arrokoth et Donaldjohanson',
  'NAIF, archives SPICE de Deep Impact, EPOXI, Stardust et DS1 : antérieures au format DSK',
  // 2026-10-04, vague 5 : Tempel 1 et Šteins en sont sortis, lus dans l'archive de Rosetta.
  'NAIF, archive SPICE PDS3 de Rosetta (DATA/DSK/) et DSK génériques (generic_kernels/dsk/)',
  'miroir du PSI, collections non_mission de formes : aucune comète',
  // 2026-10-07 : l'index des comètes par type de données, qui nomme le jeu de Borrelly.
  'pds-smallbodies.astro.umd.edu/data_sb/comet_type.shtml (§ Shape Models)',
  // 2026-12-03 : l'hôte `pdssbn.astro.umd.edu/holdings/` répond de nouveau (200, témoin 404) ;
  // Wild 2 (Stardust) et Hartley 2 (EPOXI) sont importés, Borrelly (DS1) en cartes seules.
  'pdssbn.astro.umd.edu/holdings/ : jeux de formes de Wild 2, Hartley 2 et Borrelly',
  // 2026-12-03 (GAL-OBJECT-COVERAGE-001) : l'index entier de `pdssbn.astro.umd.edu/holdings/` relu, noms de jeux
  // contenant shape/dem/dtm/derived : Tempel 1, Hartley 2, Wild 2, Borrelly (cartes), DART, Arrokoth (Porter 2024,
  // déjà importé), Lutetia, Šteins, 67P ; aucun autre. Les produits `dtm/`, `albedo/` et `mosaic/` de
  // `pds4-nh_derived:plutosystem_geophysics` ne nomment que Pluton et Charon ; l'archive SPICE de Lucy chez NAIF
  // (`spice_kernels/dsk/`) ne porte que Donaldjohanson, aucun fichier pour Dinkinesh.
  'pdssbn.astro.umd.edu/holdings/ (index entier), NH plutosystem_geophysics (dtm, albedo, mosaic), NAIF Lucy dsk/',
  // 2026-12-23, pour Torifune : /pub/hayabusa2/ de DARTS (shape/ et paper/), Ryugu seul ; DAMIT, table `asteroids` relue.
  'data.darts.isas.jaxa.jp/pub/hayabusa2/ (shape/, paper/)',
  // 2026-12-28 : les dépôts des auteurs. Nix (12779948) et Hydre (12779975) de Simon Porter, CC BY 4.0 selon DataCite.
  'figshare (dépôts de Simon Porter : Shape Model of Nix, Shape Model of Hydra)',
];

/** Ce qu'on dit d'un manque, en une ligne, pour l'inventaire. */
export function shapeGapLine(gap: ShapeModelGap): string {
  switch (gap.reason) {
    case 'no-published-mesh':
      return 'aucun maillage publie dans les trois collections du PDS';
    case 'mission-derived-set-excludes-it':
      return 'jeu derive de New Horizons : Pluton et Charon seulement';
    case 'published-not-imported':
      return `maillage publie, import a venir : ${gap.source}`;
    case 'archive-refuses-access':
      return `jeu nomme, hote en HTTP 403 : ${gap.source}`;
    case 'not-found-in-registries':
      return 'aucun maillage au registre du PDS, a la PSA ni dans DAMIT';
    case 'ambiguous-solutions':
      return `solutions publiees contradictoires, non importees : ${gap.source}`;
    case 'licence-not-stated':
      return `jeu servi sans licence declaree, non importe : ${gap.source}`;
    case 'partial-coverage-only':
      return `jeu servi, mais pas un maillage ferme : ${gap.source}`;
    case 'mission-model-not-released':
      return `modele de la mission, pas encore publie : ${gap.source}`;
    case 'occultation-only':
      return `connu par une etoile cachee, pas un maillage : ${gap.source}`;
  }
}
