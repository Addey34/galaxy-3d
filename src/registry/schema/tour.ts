/**
 * SCHÉMA D'UNE VISITE GUIDÉE (`src/registry/tours/*.json`) — lot 21.
 *
 * Même contrat que les quatre autres registres : ce schéma Zod est la SEULE déclaration, le type
 * en sort par `z.infer`, le JSON Schema commité (`tour.schema.json`) en est généré par
 * `pnpm schema:generate` et comparé octet pour octet par un test. Zod reste en `devDependency` :
 * rien ici n'atteint le bundle client (`bundleIsolation.test.ts`).
 *
 * CE QUE CE SCHÉMA EXISTE POUR PERMETTRE : qu'un enseignant décrive sa leçon sans que personne ne
 * touche à TypeScript. Le vocabulaire des étapes est donc FERMÉ et nommé, comme les formes
 * déclarées du registre d'entités (`{"$deg": …}`) : une fiche ne porte pas d'expression, elle
 * choisit parmi des formes que le moteur (`core/tourEngine.ts`) sait exécuter.
 */
import { JET_WORLDS } from '@/core/iceJets';
import { ERUPTION_VIEWS } from '@/core/eruptions';
import { TOLD_SITES } from '@/core/launchSites';
import { DEVIL_VIEWS } from '@/core/dustDevils';
import { HEAT_VIEWS } from '@/core/moonHeat';
import { DRIFT_PLACES } from '@/core/drift';
import { GRAVITY_PLACES, GRAVITY_WORLDS } from '@/core/gravityMap';
import { OCEAN_VIEWS } from '@/core/oceanFloor';
import { PEOPLE_VIEWS } from '@/core/population';
import { RED_SPOT_IDS } from '@/core/redSpot';
import { LIGHT_VIEWS } from '@/core/nightLights';
import { CROWD_VIEWS } from '@/core/orbitCrowd';
import { OZONE_VIEWS } from '@/core/ozoneHole';
import { FOREST_VIEWS } from '@/core/forestLoss';
import { BELT_VIEWS } from '@/core/beltGaps';
import { RAIN_PLACES } from '@/core/rivers';
import { TRAVELLERS } from '@/core/travellers';
import { COMPASS_PLACES } from '@/core/magneticPole';
import { ICE_POLES } from '@/core/seaIce';
import { WARMING_PLACES } from '@/core/warming';
import { SEA_MAX_M, SEA_MIN_M, SEA_PLACE_IDS } from '@/core/seaLevel';
import { LIGHTNING_PLACE_IDS, LIGHTNING_WORLDS } from '@/core/lightning';
import { TSUNAMI_VIEWS } from '@/core/tsunamis';
import { z } from 'zod';
import { ASTRONOMICAL_EVENT_KINDS } from '@/core/astronomicalEvents';
import {
  MISSION_EVENT_KINDS,
  missionSelectorIssues,
} from '@/core/missionEvents';
import { PLATE_PLACE_IDS } from '@/core/ancientEarth';
import { ROUTE_NAMES } from '@/core/roverRoutes';
import { FRONTIER_VIEWS } from '@/core/frontierView';
import { SURFACE_CHOICES } from '@/ui/surfaceChoices';

/**
 * Un texte localisé : les QUATRE langues sont obligatoires, comme partout dans le registre depuis
 * le lot 20. Une visite « traduite » dont une légende sur deux parlerait anglais, sans que rien ne
 * le dise, est exactement ce que cette contrainte interdit.
 */
const localized = z
  .object({
    en: z.string().min(1),
    fr: z.string().min(1),
    es: z.string().min(1),
    'pt-BR': z.string().min(1),
  })
  .strict();

/** Nom de corps ou de cible navigable, tel que `PlanetNavigation.selectBody` l'attend. */
const targetName = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'nom de cible en kebab-case');

/**
 * Plafond de l'accélération du temps. Le propriétaire de cette valeur est
 * `MAX_SIMULATION_SCALE` dans `src/ui/speedSlider.ts` (un an simulé par seconde réelle) ; elle est
 * recopiée ici parce qu'un schéma de registre n'a pas à importer un module d'interface, et
 * `tour.schema.test.ts` confronte les deux. Sans plafond, une fiche pouvait demander une vitesse
 * que le curseur ne sait pas représenter.
 */
const MAX_TIME_SCALE = 31_557_600;

const timeScale = z
  .number()
  .refine(
    (value) => Math.abs(value) >= 1 && Math.abs(value) <= MAX_TIME_SCALE,
    `la magnitude doit tenir entre 1 et ${MAX_TIME_SCALE} : c'est ce que le curseur de vitesse sait représenter, et une vitesse nulle arrêterait le temps plutôt que la visite`
  );

/**
 * LES FORMES D'ÉTAPE, une par capacité du moteur.
 *
 * `jumpToEvent` est la seule qui n'existait pas avant le lot 21, et elle remplace l'exception qui
 * clochait sur un identifiant (`id === 'eclipse'` dans `ui/tourPlayer.ts`) : la date de l'éclipse
 * est DÉRIVÉE de `core/astronomicalEvents.ts` au moment où l'étape s'exécute. Une date écrite en
 * dur dans une fiche deviendrait fausse avec le temps ; celle-ci ne peut pas.
 */
const transitPlace = z.enum(['tahiti', 'vardo', 'hoole', 'paris']);

const step = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('flyTo'),
      body: targetName,
      /**
       * Regarder la cible DEPUIS ce corps, une fois le vol fini (lot 57) : la pose que les pages
       * d'éclipse de Lune emploient déjà (`CameraSystem.viewFromBody`). Un corps nommé et non
       * trois angles, parce qu'un cadrage écrit en angles fixes ne vaudrait que pour une date,
       * alors que celui-ci se recalcule sur les positions de la scène.
       */
      from: targetName.optional(),
      /**
       * La regarder de PROFIL par rapport à ce corps (lot 58) : à angle droit de sa direction,
       * élevée de 25° au-dessus de l'écliptique, ce corps à droite (`CameraSystem.viewBesideBody`). Ajouté AVEC
       * l'activité des saisons, qui demande de voir la limite du jour et de la nuit : la
       * caméra arrive côté Soleil et ne la montrait pas. Exclusif de `from`.
       */
      side: targetName.optional(),
      /**
       * La distance d'arrivée, en RAYONS de la cible, posée après le cadrage (2026-10-28). Un rayon
       * et non des km : la visite d'éclipse garde la Terre dans le champ à toute échelle, et le
       * même nombre sert en Éduc comme en Explo. Ajouté pour la visite « Naissance d'une
       * éclipse », dont l'ombre est discrète vue de loin et ne se lit qu'en s'approchant (le
       * gamma de l'ombre n'est pas le levier, mesuré). Borné : au-dessous de 1,5 rayon la caméra
       * toucherait la sphère, au-dessus de 60 elle ne cadrerait plus rien.
       */
      distanceRadii: z.number().min(1.5).max(60).optional(),
      /**
       * Pour une comète : reculer jusqu'à voir ses queues entières, au-dessus de son orbite (`whole`) ou depuis le côté de la
       * Terre (`earth`), les deux boutons de sa fiche. Une queue mesure des millions de rayons du noyau : aucun `distanceRadii`
       * ne la cadre. Exclusif des trois autres cadrages.
       */
      tails: z.enum(['whole', 'earth']).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('jumpToDate'),
      date: z
        .object({ $date: z.string().datetime({ offset: false }).regex(/Z$/) })
        .strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('jumpToEvent'),
      event: z.enum(ASTRONOMICAL_EVENT_KINDS),
      /** Requis pour `opposition` et `conjunction`, interdit ailleurs (cf. `superRefine`). */
      body: targetName.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('setTimeScale'), scale: timeScale }).strict(),
  /**
   * `setMode` est la seule forme ajoutée depuis le lot 21, et elle ferme la ligne 22.8 (d) : une
   * visite pouvait changer la date, la vitesse et la cible, mais PAS l'échelle, alors que c'est
   * elle qui décide de ce qu'on voit. « Aux confins : la ceinture de Kuiper » le montre — la
   * même ceinture est une file de points en Éduc et le vide qu'elle est vraiment en Explo.
   */
  z
    .object({ kind: z.literal('setMode'), mode: z.enum(['educ', 'explo']) })
    .strict(),
  /**
   * `diveTo` et `setSurface` : ajoutées avec « Le delta du Nil dans le temps », qui montre un MÊME
   * lieu à deux dates. La plongée existait (clic sur un nom, lot 63) sans commande ; le fond
   * d'imagerie existait sans que la visite puisse le choisir. Ni l'une ni l'autre ne porte de
   * contenu propre à un lieu : le nom est celui du gazetteer ou de Natural Earth, vérifié par
   * `tourPlaces.test.ts`.
   */
  z
    .object({
      kind: z.literal('diveTo'),
      place: z.string().min(1),
      /** Largeur du cadrage en km ; absent, la taille connue du nom (la Terre n'en a pas). */
      frameKm: z.number().positive().optional(),
    })
    .strict(),
  z
    .object({ kind: z.literal('setSurface'), base: z.enum(SURFACE_CHOICES) })
    .strict(),
  z
    .object({
      kind: z.literal('caption'),
      text: localized,
      /** Absent : la légende attend un geste. Présent : elle s'efface d'elle-même. */
      durationMs: z.number().int().positive().optional(),
    })
    .strict(),
  z
    .object({ kind: z.literal('wait'), ms: z.number().int().positive() })
    .strict(),
  /**
   * `inspectCraft` et `setEdition` : ajoutées avec les grandes expéditions (GAL-TOUR-EXCELLENCE-002),
   * parce que plusieurs visites en ont besoin et qu'aucune ne pouvait les atteindre.
   *
   * `inspectCraft` ouvre l'inspection 3D de l'engin (GAL-OBJECT-IMMERSION-001), la même vue que le
   * bouton de sa fiche ; la visite attend que le visiteur la referme. L'engin doit avoir un modèle
   * (`tourCapabilities.test.ts` le vérifie au registre des modèles) : aucune forme n'est inventée.
   *
   * `setEdition` montre une observation DATÉE de la surface d'un corps (les éditions OPAL de
   * GAL-ATMOSPHERES-001), choisie par la visite comme le visiteur la choisirait dans la fiche.
   * Elle existe pour ne PAS présenter la carte la plus récente comme contemporaine d'une mission
   * ancienne : la visite montre l'observation la plus proche et la légende dit sa date. L'hôte
   * rend l'édition par défaut à la fin.
   */
  z.object({ kind: z.literal('inspectCraft'), craft: targetName }).strict(),
  z
    .object({
      kind: z.literal('setEdition'),
      body: targetName,
      edition: z.string().regex(/^[a-z0-9]+(_[a-z0-9]+)*$/),
    })
    .strict(),
  /**
   * `jumpToMissionEvent` et `approachCraft` (GAL-MISSION-EXPLORATION-002).
   *
   * `jumpToMissionEvent` NOMME un événement de mission au lieu d'en recopier la date : survol, mise en
   * orbite, contact de surface, périhélie ou périjove, dérivés des trajectoires Horizons
   * (`core/missionEvents.ts`). `craft` est la sonde du registre des sondes ; `body` le corps survolé, orbité
   * ou touché (requis pour les trois premières natures, interdit pour les deux autres) ; `occurrence` le rang
   * chronologique quand plusieurs événements correspondent (trois survols de la Terre par Rosetta) ; `pj` le
   * numéro de périjove de la NASA. Un sélecteur qui ne désigne pas UN événement des relevés fait échouer
   * `missionTours.test.ts`, jamais un saut à côté.
   *
   * `approachCraft` rapproche la caméra d'un engin à modèle par la présence existante (« Approcher » de sa
   * fiche). Il exige l'échelle vraie : la présence est suspendue en Éducatif (cf. `superRefine`).
   */
  z
    .object({
      kind: z.literal('jumpToMissionEvent'),
      craft: targetName,
      event: z.enum(MISSION_EVENT_KINDS),
      body: targetName.optional(),
      occurrence: z.number().int().min(1).optional(),
      pj: z.number().int().min(1).optional(),
    })
    .strict(),
  z.object({ kind: z.literal('approachCraft'), craft: targetName }).strict(),
  /**
   * `showFrontiers` (lot 36) allume la couche des frontières du Système solaire et cadre une de ses vues, la même que celle du
   * bouton de la couche. L'hôte rend la couche éteinte à la fin si la visite l'a allumée.
   */
  z
    .object({
      kind: z.literal('showFrontiers'),
      view: z.enum(FRONTIER_VIEWS),
    })
    .strict(),
  /**
   * `showStoneOrbit` (lot 53) dessine le chemin qu'une pierre filmée suivait autour du Soleil avant de tomber (`all` : toutes), vu de haut.
   * Un test compare le nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showStoneOrbit'),
      stone: z.string().regex(/^[a-z]+(-[a-z]+)*$/),
    })
    .strict(),
  /**
   * `showQuakes` (lot 54) allume les séismes de la Lune ou de Mars et plonge sur celui de ce nom. Le monde est déjà la cible.
   * Un test compare le nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showQuakes'),
      world: z.enum(['moon', 'mars']),
      quake: z.string().regex(/^[A-Z0-9][A-Za-z0-9 -]+$/),
    })
    .strict(),
  /**
   * `showVolcanoes` (lot 56) allume les volcans actifs de Io et, si l'un est nommé, plonge dessus. Io est déjà la cible. Un test compare le
   * nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showVolcanoes'),
      volcano: z.string().min(2).optional(),
    })
    .strict(),
  /**
   * `showMoonFlashes` (lot 62) allume les éclairs d'impact sur la Lune et, si un lieu est nommé (un éclair ou un cratère neuf), plonge dessus.
   * La Lune est déjà la cible. Un test compare le nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showMoonFlashes'),
      place: z.string().min(2).optional(),
    })
    .strict(),
  /**
   * `showNewCraters` (lot 64) allume les cratères neufs de Mars et, si l'un d'eux est nommé, plonge dessus. Mars est déjà la cible. Un test
   * compare le nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showNewCraters'),
      crater: z.string().min(2).optional(),
    })
    .strict(),
  /**
   * `showIceJets` (lot 66) allume les jets d'un monde glacé et, si `place` est donné, plonge dessus : une rayure de tigre, un panache de Triton, un
   * endroit soupçonné d'Europe. Ce monde est déjà la cible. Un test compare le nom au relevé livré. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showIceJets'),
      world: z.enum(JET_WORLDS),
      place: z.string().min(2).optional(),
    })
    .strict(),
  /**
   * `showLightning` (lot 68) montre la foudre d'un monde, qui est déjà la cible. Sur la Terre, `month` (1 à 12) donne la carte d'un mois, sinon
   * celle de l'année, et `place` s'approche d'un endroit. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showLightning'),
      world: z.enum(LIGHTNING_WORLDS),
      month: z.number().int().min(1).max(12).optional(),
      place: z.enum(LIGHTNING_PLACE_IDS).optional(),
    })
    .strict(),
  /** `showBelt` (lot 89) montre la ceinture d'astéroïdes autour du Soleil : à sa place, rangée par distance moyenne, de côté, ou une de ses familles. */
  z
    .object({
      kind: z.literal('showBelt'),
      view: z.enum(BELT_VIEWS),
    })
    .strict(),
  /** `showForest` (lot 87) montre les arbres perdus depuis 2001, une couleur par cause, à un endroit raconté. */
  z
    .object({
      kind: z.literal('showForest'),
      view: z.enum(FOREST_VIEWS),
    })
    .strict(),
  /**
   * `showOzone` (lot 86) montre l'ozone au-dessus du pôle Sud à un moment raconté. `play` : les années défilent ensuite jusqu'à la
   * dernière.
   */
  z
    .object({
      kind: z.literal('showOzone'),
      view: z.enum(OZONE_VIEWS),
      play: z.boolean().optional(),
    })
    .strict(),
  /**
   * `showCrowd` (lot 85) montre tout ce qui tourne autour de la Terre à un moment raconté. `play` : les mois défilent ensuite jusqu'à
   * aujourd'hui.
   */
  z
    .object({
      kind: z.literal('showCrowd'),
      view: z.enum(CROWD_VIEWS),
      play: z.boolean().optional(),
    })
    .strict(),
  /**
   * `showLights` (lot 84) montre les lumières de la nuit devant ce lieu, de la période `from` à la période `to` (0 : 1992 à 1994, 10 : 2022 à
   * 2025). `change` : en couleurs, ce qui s'est allumé et ce qui s'est éteint entre les deux.
   */
  z
    .object({
      kind: z.literal('showLights'),
      view: z.enum(LIGHT_VIEWS),
      from: z.number().int().min(0).max(10),
      to: z.number().int().min(0).max(10),
      change: z.boolean().optional(),
    })
    .strict(),
  /**
   * `showRedSpot` (lot 83) pose sur Jupiter la largeur de la Grande Tache rouge à cette date, et les Terres qu'elle contient. La carte affichée est
   * celle de l'étape `setEdition` qui précède.
   */
  z
    .object({
      kind: z.literal('showRedSpot'),
      size: z.enum(RED_SPOT_IDS),
    })
    .strict(),
  /**
   * `drainOcean` (lot 82) montre le fond des mers devant `view` : la mer y passe de `from` à `to` mètres sous celle d'aujourd'hui.
   */
  z
    .object({
      kind: z.literal('drainOcean'),
      view: z.enum(OCEAN_VIEWS),
      from: z.number().int().min(0).max(11000),
      to: z.number().int().min(0).max(11000),
    })
    .strict(),
  /**
   * `showRain` (lot 81) colore chaque terre de l'océan où finit son eau ; avec `place`, des gouttes tombent là et coulent jusqu'à la mer.
   */
  z
    .object({
      kind: z.literal('showRain'),
      place: z.enum(RAIN_PLACES).optional(),
    })
    .strict(),
  /**
   * `showPeople` (lot 80) montre un point par million de personnes à l'année `year`, vu de `view` ; `until` : les étapes défilent jusqu'à
   * cette année-là. Les deux sont des étapes du fichier (un test le vérifie). `half` trace le cercle de la moitié de l'humanité.
   */
  z
    .object({
      kind: z.literal('showPeople'),
      view: z.enum(PEOPLE_VIEWS),
      year: z.number().int().min(-10000).max(2023),
      until: z.number().int().min(-10000).max(2023).optional(),
    })
    .strict(),
  /**
   * `showTravellers` (lot 79) montre le voyage de l'animal `traveller` (sans lui, les dix au fil de l'année) au jour `day` de son voyage ;
   * `play` : il avance à partir de là. La Terre est déjà la cible. L'hôte efface tout à la fin.
   */
  z
    .object({
      kind: z.literal('showTravellers'),
      traveller: z.enum(TRAVELLERS).optional(),
      day: z.number().int().min(0).max(500).optional(),
      play: z.literal(true).optional(),
    })
    .strict(),
  /**
   * `showGravity` (lot 78) montre la pesanteur de la Lune ou de Mars, qui est déjà la cible ; `place` s'en approche et lit la balance. L'hôte
   * efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showGravity'),
      world: z.enum(GRAVITY_WORLDS),
      place: z.enum(GRAVITY_PLACES).optional(),
    })
    .strict(),
  /**
   * `showDrift` (lot 77) lance deux cents bouteilles du lieu `place` et les montre `months` mois après (sans lui, au départ) ; `play` : elles
   * dérivent à partir de là. La Terre est déjà la cible. L'hôte efface tout à la fin.
   */
  z
    .object({
      kind: z.literal('showDrift'),
      place: z.enum(DRIFT_PLACES),
      months: z.number().int().min(0).max(119).optional(),
      play: z.literal(true).optional(),
    })
    .strict(),
  /**
   * `showMagneticPole` (lot 76) montre les boussoles de la Terre et le chemin du pôle magnétique jusqu'à l'année `year` ; `place` : la boussole de
   * ce lieu, de près ; `play` : les années défilent jusqu'à la dernière. La Terre est déjà la cible. L'hôte efface tout à la fin.
   */
  z
    .object({
      kind: z.literal('showMagneticPole'),
      year: z.number().int().min(1590).max(2100),
      place: z.enum(COMPASS_PLACES).optional(),
      play: z.literal(true).optional(),
    })
    .strict(),
  /**
   * `showSeaIce` (lot 75) montre la banquise du mois `month` (1 à 12) de l'année `year`, vue au-dessus du pôle `pole`. `play: 'years'` : le même
   * mois, d'année en année jusqu'à la dernière ; `'months'` : les mois suivants de cette année. La Terre est déjà la cible. L'hôte efface la
   * glace à la fin.
   */
  z
    .object({
      kind: z.literal('showSeaIce'),
      pole: z.enum(ICE_POLES),
      month: z.number().int().min(1).max(12),
      year: z.number().int().min(1979).max(2100),
      play: z.enum(['years', 'months']).optional(),
    })
    .strict(),
  /**
   * `showWarming` (lot 74) montre de combien chaque endroit de la Terre a été plus chaud ou plus froid que d'habitude l'année `year`. `place` :
   * l'un des lieux racontés ; sans lui, le globe entier. `play` : les années défilent de celle-là à la dernière. La Terre est déjà la cible.
   * L'hôte efface la carte à la fin.
   */
  z
    .object({
      kind: z.literal('showWarming'),
      year: z.number().int().min(1880).max(2100),
      place: z.enum(WARMING_PLACES).optional(),
      play: z.boolean().optional(),
    })
    .strict(),
  /**
   * `showMoonHeat` (lot 73) montre la température du sol de la Lune à l'heure de la scène, sur le globe entier (`world`) ou en un lieu. La
   * Lune est déjà la cible ; la date est une étape `jumpToDate`. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showMoonHeat'),
      view: z.enum(HEAT_VIEWS),
    })
    .strict(),
  /**
   * `showDustDevils` (lot 72) montre sur Mars un tourbillon de poussière (sa colonne de côté en Exploration, ou le chemin que le vent lui fait
   * faire), tous ceux de la carte (`all`) ou ceux d'une saison du nord. Mars est déjà la cible ; la date est une étape `jumpToDate`. L'hôte efface
   * la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showDustDevils'),
      view: z.enum(DEVIL_VIEWS),
    })
    .strict(),
  /**
   * `showLaunches` (lot 71) montre les bases de lancement de la Terre à la fin de l'année `year`. `site` : l'une d'elles, de près ; sans elle, le
   * globe entier. `play` : les années défilent de celle-là à la dernière. La Terre est déjà la cible. L'hôte efface les bases à la fin.
   */
  z
    .object({
      kind: z.literal('showLaunches'),
      year: z.number().int().min(1957).max(2100),
      site: z.enum(TOLD_SITES).optional(),
      play: z.boolean().optional(),
    })
    .strict(),
  /**
   * `showSeaLevel` (lot 70) pose sur la Terre la mer à un autre niveau, en mètres. `place` : l'un des lieux à voir ; sans lui, le globe entier.
   * `playFrom` : l'histoire du niveau se déroule de cette époque (en milliers d'années) à aujourd'hui. La Terre est déjà la cible. L'hôte rend la
   * mer d'aujourd'hui à la fin.
   */
  z
    .object({
      kind: z.literal('showSeaLevel'),
      metres: z.number().int().min(SEA_MIN_M).max(SEA_MAX_M),
      place: z.enum(SEA_PLACE_IDS).optional(),
      playFrom: z.number().int().min(1).max(798).optional(),
    })
    .strict(),
  /**
   * `showEruptions` (lot 69) montre sur la Terre une grande éruption, son panache vu de côté en Exploration, ou tous les volcans (`all`). La Terre
   * est déjà la cible ; la date est une étape `jumpToDate`. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showEruptions'),
      view: z.enum(ERUPTION_VIEWS),
    })
    .strict(),
  /**
   * `showTsunamis` (lot 67) montre sur la Terre un tsunami (sa vague est celle de la date de la scène, qu'une étape `jumpToDate` ou `setTimeScale`
   * fixe), un grand séisme, ou tous. La Terre est déjà la cible. L'hôte efface la couche à la fin.
   */
  z
    .object({
      kind: z.literal('showTsunamis'),
      view: z.enum(TSUNAMI_VIEWS),
    })
    .strict(),
  /**
   * `showTransit` (lot 65) montre le disque du Soleil et la planète qui le traverse, dans un cadre au-dessus de la scène, et rejoue le passage en
   * boucle jusqu'à l'étape suivante du même genre, un vol ou la fin. `transit` : la planète et son jour (`config/sunTransits`) ; `place` et
   * `compare` : deux lieux nommés. Un test vérifie que le passage existe.
   */
  z
    .object({
      kind: z.literal('showTransit'),
      transit: z.string().regex(/^(mercury|venus|earth)-\d{4}-\d\d-\d\d$/),
      place: transitPlace.optional(),
      compare: transitPlace.optional(),
    })
    .strict(),
  /**
   * `showAncientEarth` (lot 63) pose sur la Terre la carte d'un âge (en millions d'années, une carte tous les cinq) et met ce point du globe en
   * face. `city` : une ville d'aujourd'hui à suivre ; `playTo` : le temps se déroule ensuite jusqu'à cet âge. La Terre est déjà la cible.
   * L'hôte rend la Terre d'aujourd'hui à la fin.
   */
  z
    .object({
      kind: z.literal('showAncientEarth'),
      age: z.number().int().min(0).max(540).multipleOf(5),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      city: z.string().min(2).optional(),
      playTo: z.number().int().min(0).max(540).multipleOf(5).optional(),
    })
    .strict(),
  /**
   * `showPlates` (lot 63) dessine les bords des plaques d'aujourd'hui et plonge sur l'un d'eux. La Terre est déjà la cible. L'hôte efface la
   * couche à la fin.
   */
  z
    .object({
      kind: z.literal('showPlates'),
      place: z.enum(PLATE_PLACE_IDS),
    })
    .strict(),
  /**
   * `showFlares` (lot 60) marque sur le Soleil les éruptions fortes du jour de la scène, et entoure celle qui a lieu à cette heure. Le Soleil
   * est déjà la cible. L'hôte efface la couche à la fin.
   */
  z.object({ kind: z.literal('showFlares') }).strict(),
  /**
   * `showRoute` (lot 41) allume les routes des rovers sur Mars, cadre celle d'un rover à la date de la scène et la dessine depuis son
   * arrivée. Mars est déjà la cible. L'hôte rend la couche éteinte à la fin si la visite l'a allumée.
   */
  z
    .object({ kind: z.literal('showRoute'), route: z.enum(ROUTE_NAMES) })
    .strict(),
  /**
   * `showFireballs` (lot 42) allume les boules de feu de l'année qui précède la date de la scène. La Terre est déjà la cible. `dive` : la
   * caméra plonge sur celle dont l'instant est le plus proche de la scène ; sinon elle ne bouge pas. L'hôte rend la couche éteinte à la
   * fin si la visite l'a allumée.
   */
  z
    .object({
      kind: z.literal('showFireballs'),
      dive: z.literal(true).optional(),
    })
    .strict(),
  /**
   * `showMeteorites` (lot 50) allume les météorites connues à la date de la scène. La Terre est déjà la cible. `dive` : la caméra plonge
   * sur celle de ce nom, tel que le catalogue l'écrit (un test le confronte au relevé livré). Éteinte à la fin, comme les boules de feu.
   */
  z
    .object({
      kind: z.literal('showMeteorites'),
      dive: z.string().min(1).optional(),
      /** Largeur du cadrage en km, quand le sol montre quelque chose (le cratère de Canyon Diablo). */
      frameKm: z.number().positive().optional(),
    })
    .strict(),
  /**
   * `showCyclones` (lot 59) allume les cyclones du jour de la scène, leur route et les nuages photographiés ce jour-là. La Terre est déjà la
   * cible. `dive` : la caméra plonge sur celui de ce nom, « Katrina (2005) », où il est à cet instant ; il doit exister ce jour-là (un test).
   */
  z
    .object({
      kind: z.literal('showCyclones'),
      dive: z.string().min(1).optional(),
      frameKm: z.number().positive().optional(),
    })
    .strict(),
  /** `showCraters` (lot 51) allume les cratères d'impact. La Terre est déjà la cible. `dive` : la caméra plonge sur celui de ce nom. */
  z
    .object({
      kind: z.literal('showCraters'),
      dive: z.string().min(1).optional(),
      frameKm: z.number().positive().optional(),
    })
    .strict(),
]);

/** Les deux formes d'événement qui dépendent d'un corps, cf. `AstronomicalEvent.body`. */
const EVENT_NEEDS_BODY = ['opposition', 'conjunction'] as const;

export const tourSchema = z
  .object({
    $schema: z.literal('../schema/tour.schema.json'),
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    title: localized,
    /**
     * Au moins une légende, et pas seulement au moins une étape : une visite qui ne dirait rien
     * déplacerait la caméra sans expliquer quoi que ce soit, ce qui n'est pas une leçon.
     */
    steps: z.array(step).min(1),
  })
  .strict()
  .superRefine((record, ctx) => {
    if (!record.steps.some((s) => s.kind === 'caption'))
      ctx.addIssue({
        code: 'custom',
        path: ['steps'],
        message: 'une visite sans aucune légende n’explique rien',
      });
    // L'état que la visite a posé AVANT chaque étape : le mode (la visite le fixe, ou le visiteur est en Éducatif
    // par défaut, ce que la visite ne peut pas supposer) et la vitesse du temps.
    let mode: 'educ' | 'explo' | 'unknown' = 'unknown';
    let timeScale: number | null = null;
    record.steps.forEach((s, index) => {
      if (s.kind === 'setMode') mode = s.mode;
      if (s.kind === 'setTimeScale') timeScale = s.scale;
      if (s.kind === 'approachCraft' && mode !== 'explo')
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index],
          message:
            'la présence d’un engin est suspendue en Éducatif : poser `setMode` « explo » avant `approachCraft`',
        });
      if (s.kind === 'jumpToMissionEvent') {
        // L'hôte vérifie que la scène porte l'instant de l'événement à une tolérance qui suppose 1:1.
        if (timeScale !== 1)
          ctx.addIssue({
            code: 'custom',
            path: ['steps', index],
            message:
              'un saut à un événement de mission suppose le temps à 1:1 : poser `setTimeScale` 1 avant',
          });
        for (const message of missionSelectorIssues({
          craft: s.craft,
          event: s.event,
          ...(s.body !== undefined ? { body: s.body } : {}),
          ...(s.occurrence !== undefined ? { occurrence: s.occurrence } : {}),
          ...(s.pj !== undefined ? { pj: s.pj } : {}),
        }))
          ctx.addIssue({ code: 'custom', path: ['steps', index], message });
      }
      if (s.kind === 'flyTo' && s.from !== undefined && s.side !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'side'],
          message: '`from` et `side` posent deux cadrages : en choisir un',
        });
      if (
        s.kind === 'flyTo' &&
        s.tails &&
        (s.from ?? s.side ?? s.distanceRadii) !== undefined
      )
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'tails'],
          message:
            '`tails` pose son propre cadrage : ni `from`, ni `side`, ni `distanceRadii`',
        });
      if (s.kind === 'flyTo' && s.side === s.body)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'side'],
          message: `regarder « ${s.body} » de profil par rapport à lui-même n’a pas de sens`,
        });
      if (s.kind === 'flyTo' && s.from === s.body)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'from'],
          message: `regarder « ${s.body} » depuis lui-même n’a pas de sens`,
        });
      if (s.kind !== 'jumpToEvent') return;
      const needsBody = (EVENT_NEEDS_BODY as readonly string[]).includes(
        s.event
      );
      if (needsBody && s.body === undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'body'],
          message: `« ${s.event} » dépend d’un corps : le nommer`,
        });
      if (!needsBody && s.body !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['steps', index, 'body'],
          message: `« ${s.event} » ne dépend d’aucun corps : le nommer n’aurait aucun effet`,
        });
    });
  });

export type TourRecord = z.infer<typeof tourSchema>;
export type TourStepRecord = TourRecord['steps'][number];

export function tourJsonSchemaText(): string {
  return `${JSON.stringify(z.toJSONSchema(tourSchema, { io: 'input' }), null, 2)}\n`;
}

/** Ce que `tour.schema.test.ts` confronte à `MAX_SIMULATION_SCALE`. */
export const TOUR_MAX_TIME_SCALE = MAX_TIME_SCALE;
