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
import { ENTITY_RECORDS } from '@/registry/entities';
import type { ShapeGapReason } from './shapeGapReasons';

export interface ShapeModelGap {
  /** Nom du corps au catalogue. */
  readonly body: string;
  readonly reason: ShapeGapReason;
  /** Le jeu publié, pour toute raison qui nomme un jeu (tout sauf les absences cherchées). */
  readonly source?: string;
}

/**
 * Les corps sans modèle, LUS de leurs fiches (`gaps.shapeModel`, 2026-12-29) : la raison voyage avec le monde, et en ajouter un ne
 * touche plus ce fichier. Le test exige que ce soient exactement ceux que l'inventaire signale.
 */
export const SHAPE_MODEL_GAPS: readonly ShapeModelGap[] =
  ENTITY_RECORDS.flatMap(({ id, gaps }) =>
    gaps?.shapeModel
      ? [
          {
            body: id,
            reason: gaps.shapeModel.reason as ShapeGapReason,
            ...(gaps.shapeModel.source
              ? { source: gaps.shapeModel.source }
              : {}),
          },
        ]
      : []
  );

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
