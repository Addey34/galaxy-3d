/** Pourquoi un corps n'a pas de modèle de forme. Une raison par CAUSE, jamais une phrase libre (`gaps.shapeModel` de sa fiche). */
export const SHAPE_GAP_REASONS = [
  /**
   * Aucune des trois collections de formes du PDS ne le contient. C'est une absence CHERCHÉE,
   * pas une absence supposée.
   */
  'no-published-mesh',
  /**
   * La sonde qui aurait pu le modeler ne l'a pas fait : son jeu dérivé nomme d'autres corps.
   * Distingué de la cause précédente parce qu'il se rouvrira si la mission publie plus tard.
   */
  'mission-derived-set-excludes-it',
  /**
   * Un maillage EST publié, et sa source est nommée (`source`) ; son import est la vague suivante
   * des cibles de missions (2026-10-04). Un manque écrit, pas une absence : il se referme en
   * livrant le modèle, et la garde exige alors que l'entrée sorte d'ici.
   */
  'published-not-imported',
  /**
   * Le jeu est NOMMÉ par l'archive elle-même (`source`), mais son hôte refuse de le servir :
   * HTTP 403 sur tout `pdssbn.astro.umd.edu/holdings/`, mesuré le 2026-10-04, alors que les pages
   * de mission du même serveur répondent 200 et citent ces jeux. Une absence d'accès, pas de
   * source : à re-mesurer avant de conclure quoi que ce soit d'autre. RE-MESURÉ le 2026-10-07 :
   * inchangé, tout `/holdings/` (jeux PDS3 et `pds4-…`) en 403 depuis cette machine ET depuis un
   * autre réseau (WebFetch), alors que l'accueil et les index du serveur répondent 200.
   * Le 2026-12-29, `sbnarchive.psi.edu` oppose à son tour un contrôle anti-robot (403) : les formes de dix petites lunes de Saturne
   * (Thomas, Joseph et Ansty, 2018), de Thébé, de Larissa et de Phœbé y sont. Un contrôle ne se contourne pas : à prendre à la main.
   */
  'archive-refuses-access',
  /**
   * Rien trouvé, le 2026-10-04, dans les trois registres interrogés pour les cibles de missions :
   * le registre du PDS par cible (bundles ET collections), le dossier `SHAPE` de la PSA pour
   * Rosetta, et la table `asteroid_models` de DAMIT. Une absence CHERCHÉE.
   */
  'not-found-in-registries',
  /**
   * Plusieurs solutions publiées qui se contredisent, sans taille étalonnée (`source`) : en
   * importer une serait présenter un CHOIX comme une mesure, et son échelle viendrait du
   * catalogue, ce qui rendrait tautologique la garde du volume. Leucus, 2026-10-04.
   */
  'ambiguous-solutions',
  /**
   * Le jeu est servi, mais il ne déclare AUCUNE licence (`source`), et l'avis général de son
   * éditeur exclut les usages autres qu'éducatifs ou éditoriaux sans licence particulière. On
   * n'importe pas sur une licence supposée : 67P, lu le 2026-10-04. [SUPERSEDED le 2026-10-06 pour
   * 67P : les archives de l'ESA déclarent CC BY-NC 3.0 IGO, l'utilisateur l'a acceptée, son modèle est
   * livré. La cause reste pour un prochain jeu servi sans licence.]
   */
  'licence-not-stated',
  /**
   * Le jeu est servi et lisible, mais ce n'est PAS un maillage fermé (`source`) : des cartes
   * d'élévation de la seule face imagée. Importer l'un ferait passer une moitié de corps pour un
   * corps. Borrelly, relu le 2026-12-03 : l'hôte du PDS SBN répond de nouveau (200, témoin 404).
   */
  'partial-coverage-only',
  /**
   * L'agence de la mission a une forme, mais ne l'a pas publiée (`source`) : Torifune, survolé le 5 juillet 2026.
   * Distinct de l'absence cherchée, parce que celui-ci se refermera de lui-même : relire l'archive nommée.
   */
  'mission-model-not-released',
  /**
   * Aucune sonde ne l'a approché : ce qu'on sait de sa taille vient d'une étoile qu'il a cachée (`source`), ce qui donne au mieux
   * un ellipsoïde, jamais un maillage. Les lunes d'Hauméa, 2026-12-26.
   */
  'occultation-only',
] as const;

export type ShapeGapReason = (typeof SHAPE_GAP_REASONS)[number];
