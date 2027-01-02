import type { JetWorld } from './iceJets';
import type { EruptionView } from './eruptions';
import type { SeaPlaceId } from './seaLevel';
import type { ToldSite } from './launchSites';
import type { DevilView } from './dustDevils';
import type { HeatView } from './moonHeat';
import type { DriftPlaceId } from './drift';
import type { GravityPlaceId, GravityWorld } from './gravityMap';
import type { TravellerId } from './travellers';
import type { PeopleView } from './population';
import type { RainPlaceId } from './rivers';
import type { OceanView } from './oceanFloor';
import type { RedSpotId } from './redSpot';
import type { LightView } from './nightLights';
import type { CrowdView } from './orbitCrowd';
import type { OzoneView } from './ozoneHole';
import type { ForestView } from './forestLoss';
import type { BeltView } from './beltGaps';
import type { CompassPlaceId } from './magneticPole';
import type { IcePole } from './seaIce';
import type { WarmingPlaceId } from './warming';
import type { LightningPlaceId, LightningWorld } from './lightning';
import type { TsunamiView } from './tsunamis';
import type { PlatePlaceId } from './ancientEarth';
import type { TransitPlaceId } from '@/config/sunTransits';
import type { LocalizedText } from '@/types';
import type { AstronomicalEventKind } from './astronomicalEvents';
import type { MissionEventKind, MissionEventSelector } from './missionEvents';

/**
 * Une étape d'un tour scénarisé. Pur (aucun DOM, aucun Three.js) — orchestrée par un
 * `TourRuntimeHost` fourni par la couche UI (`src/ui/tourPlayer.ts`).
 *
 * Ce vocabulaire est FERMÉ, et c'est ce qui permet à une visite d'être une fiche JSON
 * (`src/registry/tours/`, lot 21) plutôt que du TypeScript : le schéma
 * `src/registry/schema/tour.ts` ne décrit rien d'autre que ces formes.
 */
import { routeBody, type RouteName } from './roverRoutes';
import type { FrontierView } from './frontierView';
import type { ScaleMode } from './ScaleService';

/** Les couches de ce qui tombe du ciel, qu'une visite sait allumer. */
export type GroundLayer = 'cyclones' | 'fireballs' | 'meteorites' | 'craters';

export interface TransitStepView {
  readonly transit: string;
  readonly place?: TransitPlaceId | undefined;
  readonly compare?: TransitPlaceId | undefined;
}

export type TourStep =
  /**
   * `from` : une fois arrivé, regarder la cible depuis ce corps (cf. `TourRuntimeHost.viewFrom`).
   * `side` : la regarder de profil par rapport à ce corps (`TourRuntimeHost.viewBeside`, lot 58).
   * Les deux s'excluent, et le schéma le refuse.
   */
  | {
      kind: 'flyTo';
      body: string;
      from?: string;
      side?: string;
      /** Distance d'arrivée en rayons de la cible, posée APRÈS le cadrage (`TourRuntimeHost.viewDistance`). */
      distanceRadii?: number;
      /** Une comète : cadrer ses queues entières, au-dessus de son orbite ou du côté de la Terre. */
      tails?: 'whole' | 'earth';
    }
  | { kind: 'jumpToDate'; date: Date }
  /**
   * La prochaine occurrence RÉELLE d'un événement, depuis la date courante de la scène. Le moteur
   * ne la calcule pas lui-même — il reste sans astronomie — c'est l'hôte qui résout. `body` n'a de
   * sens que pour une opposition ou une conjonction, où l'événement dépend d'une planète.
   */
  | { kind: 'jumpToEvent'; event: AstronomicalEventKind; body?: string }
  | { kind: 'setTimeScale'; scale: number }
  /**
   * Le MODE d'échelle, `'educ'` ou `'explo'`.
   *
   * Une visite pouvait tout changer sauf cela, alors que le permalien le porte depuis toujours
   * et que c'est le réglage qui décide de ce qu'on VOIT : la ceinture de Kuiper racontée en
   * Éduc est une file de points bien rangés, et la même en Explo est le vide qu'elle est
   * vraiment. Une visite qui parle de distances devait donc demander à l'utilisateur de changer
   * de mode lui-même, au milieu de son récit.
   */
  | { kind: 'setMode'; mode: ScaleMode }
  /**
   * Plonger sur un lieu NOMMÉ du corps suivi (lot 63, pas A, rendu commandable). `frameKm` est la
   * taille que le cadrage doit embrasser : absent, celle qu'on connaît au nom (la Terre n'en a pas
   * et la visite doit donc la dire). Le moteur attend la fin du vol, puis que les carreaux
   * demandés par l'approche soient posés (cf. `TourRuntimeHost.isSurfaceBusy`).
   */
  | { kind: 'diveTo'; place: string; frameKm?: number }
  /**
   * Choisit le fond d'imagerie du sol (Sentinel-2, mosaïque…). Une visite emprunte ce réglage
   * comme elle emprunte le mode : l'hôte rend le fond de DÉPART à la fin.
   */
  | { kind: 'setSurface'; base: string }
  // Sans `durationMs` : la légende attend un geste utilisateur (host.waitForAdvance()).
  | { kind: 'caption'; text: LocalizedText; durationMs?: number }
  | { kind: 'wait'; ms: number }
  /**
   * Ouvre l'inspection 3D d'un engin et attend que le visiteur la referme (GAL-TOUR-EXCELLENCE-002).
   * Une inspection qui ne s'ouvre pas (modèle absent, chargement refusé) est sautée : une visite ne
   * reste jamais bloquée.
   */
  | { kind: 'inspectCraft'; craft: string }
  /** Montre une observation datée de la surface d'un corps ; l'hôte rend l'édition par défaut à la fin. */
  | { kind: 'setEdition'; body: string; edition: string }
  | { kind: 'showFrontiers'; view: FrontierView }
  /** Une couche de ce qui tombe du ciel ; `dive` : plonger sur l'événement de la date, ou sur la météorite ou le cratère de ce nom. */
  | {
      kind: 'showEvents';
      layer: GroundLayer;
      dive?: true | string;
      frameKm?: number;
    }
  | { kind: 'showRoute'; route: RouteName }
  /** Un séisme de la Lune ou de Mars, nommé comme dans le relevé livré. */
  | { kind: 'showQuakes'; world: 'moon' | 'mars'; quake: string }
  | { kind: 'showVolcanoes'; volcano?: string | undefined }
  /** La ceinture d'astéroïdes autour du Soleil, à sa place ou rangée par distance moyenne. */
  | { kind: 'showBelt'; view: BeltView }
  /** Les arbres perdus depuis 2001, par cause, à cet endroit. */
  | { kind: 'showForest'; view: ForestView }
  /** L'ozone au-dessus du pôle Sud à ce moment ; `play` : les années défilent ensuite jusqu'à la dernière. */
  | { kind: 'showOzone'; view: OzoneView; play?: boolean }
  /** Tout ce qui tourne autour de la Terre à ce moment ; `play` : les mois défilent ensuite jusqu'à aujourd'hui. */
  | { kind: 'showCrowd'; view: CrowdView; play?: boolean }
  /** Les lumières de la nuit, d'une période à une autre ; `change` : seulement ce qui s'est allumé ou éteint. */
  | {
      kind: 'showLights';
      view: LightView;
      from: number;
      to: number;
      change?: boolean;
    }
  /** La largeur de la Grande Tache rouge cette année-là, posée sur Jupiter. */
  | { kind: 'showRedSpot'; size: RedSpotId }
  /** La mer qui descend (ou remonte) de `from` à `to`, en mètres sous celle d'aujourd'hui, vue d'ici. */
  | { kind: 'drainOcean'; view: OceanView; from: number; to: number }
  /** Les gouttes de pluie tombées là, et leur chemin jusqu'à la mer ; sans lieu, la carte des bassins. */
  | { kind: 'showRain'; place?: RainPlaceId }
  /** Les humains sur le globe à cette année, vus d'ici ; `until` : les étapes défilent jusqu'à celle-là. */
  | { kind: 'showPeople'; view: PeopleView; year: number; until?: number }
  /** Le voyage d'un animal suivi par une balise, ou les dix au fil de l'année ; `play` : il part de ce jour. */
  | {
      kind: 'showTravellers';
      traveller?: TravellerId;
      day?: number;
      play?: true;
    }
  /** La pesanteur de la Lune ou de Mars : le monde entier, ou ce que marque la balance en un lieu. */
  | { kind: 'showGravity'; world: GravityWorld; place?: GravityPlaceId }
  /** Deux cents bouteilles lancées de là, tant de mois après ; `play` : elles dérivent depuis le départ. */
  | { kind: 'showDrift'; place: DriftPlaceId; months?: number; play?: true }
  /** Le chemin du pôle magnétique cette année-là, ou la boussole d'un lieu ; `play` : les années défilent jusqu'à la dernière. */
  | {
      kind: 'showMagneticPole';
      year: number;
      place?: CompassPlaceId;
      play?: true;
    }
  /** La banquise de ce mois ; `play` : d'année en année, ou les douze mois de l'année. */
  | {
      kind: 'showSeaIce';
      pole: IcePole;
      month: number;
      year: number;
      play?: 'years' | 'months';
    }
  /** La Terre plus chaude ou plus froide que d'habitude, cette année-là ; `play` : jusqu'à la dernière. */
  | {
      kind: 'showWarming';
      year: number;
      place?: WarmingPlaceId;
      play?: boolean;
    }
  /** La température du sol de la Lune, entière ou en un lieu. */
  | { kind: 'showMoonHeat'; view: HeatView }
  /** Un tourbillon de Mars, ou tous par saison. */
  | { kind: 'showDustDevils'; view: DevilView }
  /** Les bases de lancement ; `site` : l'une d'elles de près ; `play` : les années défilent depuis `year`. */
  | {
      kind: 'showLaunches';
      year: number;
      site?: ToldSite | undefined;
      play?: boolean | undefined;
    }
  /** La mer à un autre niveau ; `playFrom` : l'histoire se déroule depuis cette époque, en milliers d'années. */
  | {
      kind: 'showSeaLevel';
      metres: number;
      place?: SeaPlaceId | undefined;
      playFrom?: number | undefined;
    }
  /** Une grande éruption de la Terre, ou tous ses volcans. */
  | { kind: 'showEruptions'; view: EruptionView }
  /** Les éclairs d'impact sur la Lune ; `place` : un éclair ou un cratère neuf, nommé comme dans le relevé livré. */
  | { kind: 'showMoonFlashes'; place?: string | undefined }
  /** Les cratères neufs de Mars ; `crater` : l'un d'eux, nommé comme dans le relevé livré. */
  | { kind: 'showNewCraters'; crater?: string | undefined }
  /** Une planète devant le Soleil, rejouée dans un cadre ; `compare` : un second lieu. */
  | ({ kind: 'showTransit' } & TransitStepView)
  /** Les jets d'un monde glacé ; `place` : une rayure, un panache ou un endroit soupçonné, nommé comme dans le relevé livré. */
  | { kind: 'showIceJets'; world: JetWorld; place?: string | undefined }
  /** La foudre : la Terre sur l'année ou un mois (1 à 12), un endroit entouré ; ou ce que Juno a entendu de Jupiter. */
  | {
      kind: 'showLightning';
      world: LightningWorld;
      month?: number;
      place?: LightningPlaceId;
    }
  /** Un tsunami et sa vague à la date de la scène, un grand séisme, ou tous ceux qu'on connaît. */
  | { kind: 'showTsunamis'; view: TsunamiView }
  /** La Terre d'un autre âge, ce point du globe en face ; `playTo` : le temps se déroule jusqu'à cet âge. */
  | ({ kind: 'showAncientEarth' } & AncientEarthView)
  /** Les bords des plaques d'aujourd'hui, et l'un d'eux de près. */
  | { kind: 'showPlates'; place: PlatePlaceId }
  /** Les éruptions du Soleil du jour de la scène ; celle de cette heure est entourée. */
  | { kind: 'showFlares' }
  /** Le chemin autour du Soleil d'une pierre filmée pendant sa chute, ou de toutes (`all`). */
  | { kind: 'showStoneOrbit'; stone: string }
  /**
   * Saute à un événement de mission NOMMÉ par un sélecteur (GAL-MISSION-EXPLORATION-002) : survol, mise en
   * orbite, contact de surface, périhélie ou périjove. La date n'est jamais écrite dans la visite : l'hôte la
   * résout sur les relevés dérivés des trajectoires. Un événement absent, ambigu, non chargé ou une date non
   * appliquée ARRÊTE la visite (`TourRuntimeHost.missionEventFailed`) : une légende qui décrirait une scène
   * que l'écran ne montre pas serait pire qu'une visite courte.
   */
  | ({ kind: 'jumpToMissionEvent' } & MissionStepSelector)
  /**
   * Rapproche la caméra d'un engin à modèle et le montre dans la scène, par la présence existante (la commande
   * « Approcher » de sa fiche), jamais par un second moteur. Exige l'échelle vraie (Explo) : en Éducatif la
   * présence est suspendue. Un modèle qui ne vient pas n'arrête PAS la visite : la position reste la vraie, la
   * carte de la visite le dit (`TourRuntimeHost.craftApproachEnded`).
   */
  | { kind: 'approachCraft'; craft: string };

/** Ce que montre une étape `showAncientEarth`. */
export interface AncientEarthView {
  age: number;
  lat: number;
  lon: number;
  city?: string | undefined;
  playTo?: number | undefined;
}

/** Le sélecteur d'une étape `jumpToMissionEvent`, sans l'étiquette de l'étape. */
export type MissionStepSelector = Omit<MissionEventSelector, 'event'> & {
  event: MissionEventKind;
};

export interface TourScript {
  id: string;
  /** Le titre affiché dans le sélecteur — un texte, pas une clé de dictionnaire. */
  title: LocalizedText;
  steps: TourStep[];
}

/** Les corps qu'une visite approche ou regarde : ils doivent être dans la scène quand elle commence. */
export function tourBodies({ steps }: Pick<TourScript, 'steps'>): string[] {
  const names = new Set<string>();
  for (const step of steps) {
    if ('body' in step && step.body) names.add(step.body);
    if ('craft' in step) names.add(step.craft);
    if (step.kind === 'flyTo')
      for (const name of [step.from, step.side]) if (name) names.add(name);
    if (step.kind === 'showFrontiers')
      for (const name of ['earth', 'jupiter'])
        if (step.view.startsWith(name)) names.add(name);
    if (step.kind === 'showQuakes') names.add(step.world);
    if (step.kind === 'showVolcanoes') names.add('io');
    if (step.kind === 'showMoonFlashes') names.add('moon');
    if (step.kind === 'showNewCraters') names.add('mars');
    if (step.kind === 'showIceJets') names.add(step.world);
    if (
      step.kind === 'showTsunamis' ||
      step.kind === 'showEruptions' ||
      step.kind === 'showSeaLevel' ||
      step.kind === 'showLaunches' ||
      step.kind === 'showDustDevils' ||
      step.kind === 'showMoonHeat' ||
      step.kind === 'showWarming' ||
      step.kind === 'showSeaIce' ||
      step.kind === 'showMagneticPole' ||
      step.kind === 'showDrift' ||
      step.kind === 'showTravellers' ||
      step.kind === 'showPeople' ||
      step.kind === 'showRain' ||
      step.kind === 'drainOcean' ||
      step.kind === 'showRedSpot' ||
      step.kind === 'showLights' ||
      step.kind === 'showCrowd' ||
      step.kind === 'showOzone' ||
      step.kind === 'showForest' ||
      step.kind === 'showBelt'
    )
      names.add('earth');
    if (step.kind === 'showLightning' || step.kind === 'showGravity')
      names.add(step.world);
    // Le passage raconte aussi la planète qui traverse.
    if (step.kind === 'showTransit')
      names.add('sun').add(step.transit.split('-')[0]!);
    if (step.kind === 'showAncientEarth' || step.kind === 'showPlates')
      names.add('earth');
    if (step.kind === 'showFlares') names.add('sun');
    if (step.kind === 'showRoute') names.add(routeBody(step.route));
    if (step.kind === 'showEvents') names.add('earth');
  }
  names.delete('overview');
  return [...names];
}

/** Adapte le moteur pur aux vrais systèmes (caméra, horloge, sélection partagée). */
export interface TourRuntimeHost {
  flyTo(body: string): void;
  isFlying(): boolean;
  /**
   * Résout quand la scène a été redessinée : les corps et les ancres des sondes sont alors à la date
   * courante. Avec « mouvement réduit » le vol est instantané, et une vue prise aussitôt après un saut de
   * date regardait la sonde à son ANCIENNE place (Mathilde vue depuis le Soleil, mesuré le 2026-12-24).
   */
  sceneRedrawn(): Promise<void>;
  /**
   * Replace la caméra, sans l'animer, du côté de `body` en gardant la cible. Appelé seulement
   * APRÈS le vol : plus tôt, l'arrivée du vol écraserait la pose.
   */
  viewFrom(body: string): void;
  /** Même moment que `viewFrom`, mais de profil : la cible à angle droit de la direction de `body`. */
  viewBeside(body: string): void;
  /**
   * Rapproche (ou éloigne) la caméra de `body` à `radii` rayons, en gardant la direction. Appelé
   * après `viewFrom`/`viewBeside`, jamais avant : ils posent la direction, celui-ci la distance.
   */
  viewDistance(body: string, radii: number): void;
  /** Demande le cadrage des queues de la comète suivie ; il se fait dès qu'elles sont calculées. */
  viewTails(view: 'whole' | 'earth'): void;
  /** Vrai tant que ce cadrage est attendu. Même patron que `isFlying`. */
  isTailsPending(): boolean;
  jumpToDate(date: Date): void;
  /** Résout l'événement à cet instant, puis saute : cf. l'étape `jumpToEvent`. */
  jumpToEvent(event: AstronomicalEventKind, body?: string): void;
  setTimeScale(scale: number): void;
  setMode(mode: ScaleMode): void;
  /**
   * Vrai tant que les corps glissent d'une échelle à l'autre. Même patron que `isFlying` : le
   * moteur ne connaît AUCUNE durée, il attend un fait. Une légende enchaînée sans cette attente
   * s'afficherait sur une scène en plein morphing, c'est-à-dire sur aucune des deux échelles.
   */
  isMorphing(): boolean;
  /**
   * Lance la plongée sur ce lieu du corps suivi ; résout `true` une fois l'animation partie,
   * `false` si le lieu est introuvable ou si la caméra ne peut pas plonger (l'étape est alors
   * sautée, une visite ne reste jamais bloquée sur un nom).
   */
  diveTo(place: string, frameKm?: number): Promise<boolean>;
  /** Vrai tant que l'animation d'approche court. Même patron que `isFlying`. */
  isDiving(): boolean;
  /** La caméra a-t-elle atteint la distance de la dernière plongée (ses bornes suivent l'imagerie) ? */
  diveReached(): boolean;
  /** Vrai tant que des carreaux de surface sont en vol, en file ou en fondu (`data-surface-busy`). */
  isSurfaceBusy(): boolean;
  /**
   * Une date demandée attend-elle encore ses octets d'éphémérides ? Un saut ne s'applique que
   * sur des données arrivées : tant qu'il est en attente, la scène (rotation de la Terre comprise)
   * montre l'ANCIENNE date, et une plongée visée dessus tombe, à l'arrivée des octets, côté nuit.
   */
  isDatePending(): boolean;
  /** Choisit le fond d'imagerie ; `false` si le panneau ne le propose pas. */
  setSurface(base: string): boolean;
  /** Résout quand l'utilisateur avance manuellement une légende sans durée, ou ferme le tour. */
  waitForAdvance(): Promise<void>;
  /** Ouvre l'inspection ; résout `true` une fois la vue ouverte, `false` si elle ne s'ouvre pas. */
  inspectCraft(craft: string): Promise<boolean>;
  /** Vrai tant que l'inspection est ouverte. Même patron que `isFlying`. */
  isInspecting(): boolean;
  /** Pose l'édition ; résout quand la carte est posée (`false` si elle ne l'a pas été). */
  setEdition(body: string, edition: string): Promise<boolean>;
  /** Allume les frontières et cadre cette vue ; résout une fois la caméra arrivée, ou la couche non chargée. */
  showFrontiers(view: FrontierView): Promise<void>;
  /** Dessine le chemin d'une pierre (lot 53) et le cadre ; résout une fois la caméra arrivée. */
  showStoneOrbit(stone: string): Promise<void>;
  /** Allume la couche (lots 42 et 50) ; `dive` : plonge sur l'événement de la date ou de ce nom. Faux si aucune plongée n'est partie. */
  showEvents(
    layer: GroundLayer,
    dive?: true | string,
    frameKm?: number
  ): Promise<boolean>;
  /**
   * Allume la route de ce rover et plonge dessus ; résout comme `diveTo`. `again` : la caméra n'était pas arrivée, on la relance sans
   * redessiner la route depuis le début.
   */
  showRoute(route: RouteName, again: boolean): Promise<boolean>;
  /** Allume les séismes de ce monde et plonge sur celui-là ; résout comme `diveTo`. */
  showQuakes(world: 'moon' | 'mars', quake: string): Promise<boolean>;
  /** Allume les volcans actifs de Io, et plonge sur celui-là s'il est nommé ; résout alors comme `diveTo`. */
  showVolcanoes(volcano?: string): Promise<boolean>;
  /** Marque les éruptions du jour sur le Soleil, sans bouger la caméra. */
  showMoonFlashes(place?: string): Promise<boolean>;
  showNewCraters(crater?: string): Promise<boolean>;
  /** Allume les jets de ce monde, et plonge sur l'endroit nommé s'il y en a un. */
  showIceJets(world: JetWorld, place?: string): Promise<boolean>;
  /** Montre la foudre de ce monde, et s'en approche. */
  showLightning(
    view: Omit<Extract<TourStep, { kind: 'showLightning' }>, 'kind'>
  ): Promise<boolean>;
  /** Montre la ceinture d'astéroïdes autour du Soleil. */
  showBelt(view: { view: BeltView }, again: boolean): Promise<boolean>;
  /** Montre les arbres perdus, par cause, à cet endroit. */
  showForest(view: { view: ForestView }, again: boolean): Promise<boolean>;
  /** Montre l'ozone au-dessus du pôle Sud à ce moment. */
  showOzone(
    view: { view: OzoneView; play?: boolean },
    again: boolean
  ): Promise<boolean>;
  /** Montre tout ce qui tourne autour de la Terre à ce moment. */
  showCrowd(
    view: { view: CrowdView; play?: boolean },
    again: boolean
  ): Promise<boolean>;
  /** Montre les lumières de la nuit, d'une période à une autre. */
  showLights(
    view: { view: LightView; from: number; to: number; change?: boolean },
    again: boolean
  ): Promise<boolean>;
  /** Montre la Grande Tache rouge à sa taille de cette année-là. */
  showRedSpot(view: { size: RedSpotId }): Promise<boolean>;
  /** Baisse ou remonte la mer devant ce lieu. */
  drainOcean(
    view: { view: OceanView; from: number; to: number },
    again: boolean
  ): Promise<boolean>;
  /** Montre où va la pluie, et le voyage des gouttes de ce lieu. */
  showRain(view: { place?: RainPlaceId }, again: boolean): Promise<boolean>;
  /** Montre les humains du globe à cette année. */
  showPeople(
    view: { view: PeopleView; year: number; until?: number },
    again: boolean
  ): Promise<boolean>;
  /** Montre le voyage d'un animal, ou les dix ensemble. */
  showTravellers(
    view: { traveller?: TravellerId; day?: number; play?: true },
    again: boolean
  ): Promise<boolean>;
  /** Montre la pesanteur de ce monde, ou ce que marque la balance en un lieu. */
  showGravity(view: {
    world: GravityWorld;
    place?: GravityPlaceId;
  }): Promise<boolean>;
  /** Lance deux cents bouteilles de ce lieu, et les montre tant de mois après. */
  showDrift(
    view: { place: DriftPlaceId; months?: number; play?: true },
    again: boolean
  ): Promise<boolean>;
  /** Montre le chemin du pôle magnétique, ou la boussole d'un lieu, cette année-là. */
  showMagneticPole(
    view: { year: number; place?: CompassPlaceId; play?: true },
    again: boolean
  ): Promise<boolean>;
  /** Montre la banquise d'un mois (de 1 à 12), au pôle dit. */
  showSeaIce(
    view: {
      pole: IcePole;
      month: number;
      year: number;
      play?: 'years' | 'months';
    },
    again: boolean
  ): Promise<boolean>;
  /** Montre l'écart de température de la Terre cette année-là, et ce lieu. */
  showWarming(
    view: { year: number; place?: WarmingPlaceId; play?: boolean },
    again: boolean
  ): Promise<boolean>;
  /** Montre la température du sol de la Lune à l'heure de la scène, et ce lieu. */
  showMoonHeat(view: HeatView): Promise<boolean>;
  /** Montre ce tourbillon de Mars, de côté en Exploration, ou les lieux où l'on en a vu. */
  showDustDevils(view: DevilView): Promise<boolean>;
  /** Montre les bases de lancement cette année-là, et va à celle qu'on nomme ; sans elle, le globe entier. */
  showLaunches(
    view: Omit<Extract<TourStep, { kind: 'showLaunches' }>, 'kind'>,
    again: boolean
  ): Promise<boolean>;
  /** Pose la mer à ce niveau sur la Terre, et va au lieu nommé ; sans lieu, le globe entier. */
  showSeaLevel(
    view: Omit<Extract<TourStep, { kind: 'showSeaLevel' }>, 'kind'>,
    again: boolean
  ): Promise<boolean>;
  /** Montre cette éruption, et la regarde de côté ; la date est une étape à part. */
  showEruptions(view: EruptionView): Promise<boolean>;
  /** Montre cette vue sur la Terre, et s'en approche. La date et la vitesse sont des étapes à part. */
  showTsunamis(view: TsunamiView): Promise<boolean>;
  /** Ouvre le cadre et le fait jouer ; rend la main dès qu'il est dessiné. */
  showTransit(view: TransitStepView): Promise<void>;
  /** `again` : la même étape rejoue son vol, la carte est déjà posée. */
  showAncientEarth(view: AncientEarthView, again: boolean): Promise<boolean>;
  showPlates(place: PlatePlaceId): Promise<boolean>;
  showFlares(): Promise<void>;
  /**
   * Résout l'événement de mission sur les relevés (chargés à la demande) et, s'il est UNIQUE, demande le saut à
   * cette date. Ne saute JAMAIS une visite fermée entre-temps (`cancelled`). Les autres issues ne touchent pas
   * à l'horloge.
   */
  jumpToMissionEvent(
    selector: MissionEventSelector
  ): Promise<MissionEventRequest>;
  /** La scène porte-t-elle cet instant (à la tolérance près, cf. `sceneMatchesEvent`) ? */
  sceneAt(date: Date): boolean;
  /**
   * L'événement n'a pas pu être montré : l'hôte DIT pourquoi dans la carte de la visite et résout quand le
   * visiteur la ferme. Le moteur s'arrête ensuite : il ne raconte pas ce qu'il n'a pas montré.
   */
  missionEventFailed(failure: MissionEventFailure): Promise<void>;
  /**
   * Demande l'approche de l'engin par la présence existante. `started` : la caméra part ; `suspended` :
   * l'échelle n'est pas la vraie ; `no-model` : aucun modèle au registre ; `unavailable` : l'engin n'a pas de
   * position calculée à cette date, donc pas de cible ; `load-failed` : le morceau de la présence n'est pas
   * arrivé ; `cancelled` : la visite a été fermée ou la cible remplacée pendant le chargement du morceau, rien
   * n'a bougé. Ne reprend jamais la caméra d'une visite terminée.
   */
  approachCraft(craft: string): Promise<CraftApproachStart>;
  /** L'état de la présence de cet engin : `idle` tant qu'il n'est pas la cible de la session. */
  craftPresenceState(craft: string): CraftPresenceState;
  /**
   * L'approche est finie : l'hôte DIT dans la carte ce qui s'est passé quand le modèle n'est pas affiché
   * (la légende suivante le décrit, la carte précise que l'écran ne le montre pas).
   */
  craftApproachEnded(craft: string, outcome: CraftApproachOutcome): void;
}

/** L'issue du saut demandé à l'hôte. `requested` : la date est celle de l'événement, le saut est lancé. */
export type MissionEventRequest =
  | { status: 'requested'; date: Date }
  | { status: 'absent' | 'ambiguous' | 'load-failed' | 'cancelled' };

/** Pourquoi une visite s'arrête sur un événement de mission. */
export type MissionEventFailure =
  'absent' | 'ambiguous' | 'load-failed' | 'not-applied';

export type CraftApproachStart =
  | 'started'
  | 'suspended'
  | 'no-model'
  | 'unavailable'
  | 'load-failed'
  | 'cancelled';

/** Les états de la session de présence d'un engin (miroir de `core/craftPresence.PresenceState`). */
export type CraftPresenceState =
  | 'idle'
  | 'pending'
  | 'loading'
  | 'shown'
  | 'failed'
  | 'unavailable'
  | 'suspended'
  | 'no-model';

/** Comment s'est terminée l'approche d'un engin, du point de vue de la visite. */
export type CraftApproachOutcome =
  | 'shown'
  | 'failed'
  | 'unavailable'
  | 'suspended'
  | 'no-model'
  | 'load-failed'
  | 'timeout';

export interface TourSignal {
  cancelled: boolean;
  paused: boolean;
}

const POLL_MS = 50;

/**
 * Plafond de l'attente d'une surface calme. Une visite ne doit JAMAIS rester suspendue au réseau :
 * sans imagerie (hors ligne, service lent) la légende paraît quand même, et le bandeau de
 * provenance dit ce qui est réellement affiché.
 */
export const SURFACE_SETTLE_TIMEOUT_MS = 25_000;

/**
 * Plafond de l'attente d'une date appliquée : même règle qu'ailleurs, une visite ne reste jamais
 * suspendue au réseau (les octets d'un saut en coûtent moins d'une seconde à 10 Mbit/s).
 */
export const DATE_SETTLE_TIMEOUT_MS = 25_000;

/** Plafond de l'attente des queues d'une comète : hors de portée du Soleil elle n'en a pas, et la visite continue. */
export const TAILS_TIMEOUT_MS = 10_000;

/**
 * Plafond de l'attente du modèle d'un engin approché : le téléchargement et le décodage sont bornés par
 * `craftLoader` (filet de 20 s sur le décodage des textures), et la visite ne reste jamais suspendue au
 * réseau. Passé ce délai le modèle peut encore arriver (il apparaîtra dans la scène), mais la visite
 * continue et le dit.
 */
export const CRAFT_PRESENCE_TIMEOUT_MS = 30_000;

/** Les états où la session de présence a fini de décider : montré, refusé ou hors couverture. */
export const CRAFT_PRESENCE_TERMINAL: readonly CraftPresenceState[] = [
  'shown',
  'failed',
  'unavailable',
];

/**
 * Délai laissé à la surface pour NOTICER un changement (date, fond, cible) avant qu'on lise son
 * compte de carreaux en vol : elle ne réévalue son jeu de carreaux qu'à l'image suivante, et un
 * compte lu avant vaut zéro sans que rien soit arrivé.
 */
export const SURFACE_NOTICE_MS = 500;

/**
 * Plongées successives pour atteindre le cadrage voulu. La caméra ne descend que jusqu'où
 * l'imagerie déjà servie le permet, et celle-ci ne s'affine qu'en approchant : chaque essai gagne
 * un niveau : il en faut neuf de la mosaïque mondiale de la Lune à une photo à 50 cm (lot 44). Borné, pour qu'une imagerie qui n'arrive
 * pas ne bloque pas la visite.
 */
export const DIVE_ATTEMPTS = 9;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Temps ACTIF écoulé, lu sur l'horloge monotone : le temps réel passé hors pause. Compter les tours
 * de polling (50 ms chacun) faisait durer une légende de 9 s autant de fois que le fil principal
 * mettait de temps à réveiller le minuteur (mesuré : 2,4 fois sur un poste libre, bien plus sur un
 * processeur chargé). Un intervalle ne compte que si la visite n'était en pause à aucune de ses
 * deux extrémités. Limite assumée : une pause posée ET levée entre deux réveils d'un même
 * minuteur n'est pas observable (le signal est un simple objet muté par l'interface) ; elle compte
 * alors comme du temps de visite, au plus la durée d'un réveil.
 */
function activeClock(signal: TourSignal): () => number {
  let last = performance.now();
  let wasPaused = signal.paused;
  let active = 0;
  return () => {
    const now = performance.now();
    if (!wasPaused && !signal.paused) active += now - last;
    last = now;
    wasPaused = signal.paused;
    return active;
  };
}

async function waitUntil(
  predicate: () => boolean,
  signal: TourSignal,
  timeoutMs = Infinity
): Promise<void> {
  const active = activeClock(signal);
  while (!predicate() && !signal.cancelled && active() < timeoutMs) {
    await sleep(POLL_MS);
  }
}

/**
 * Attend une promesse de l'hôte OU l'annulation de la visite, la première des deux (GAL-TOUR-EXCELLENCE-002).
 * Une fermeture pendant le chargement d'une observation ou l'ouverture d'une inspection rend la main tout
 * de suite au lieu d'attendre le réseau. La promesse abandonnée reste abonnée par `Promise.race` : un rejet
 * tardif est traité, jamais signalé comme non traité (testé ; un `.catch` de plus ne changeait rien, mesuré).
 * L'hôte, qui sait que la demande est caduque, n'en applique rien.
 */
async function untilSettledOrCancelled<T>(
  promise: Promise<T>,
  signal: TourSignal,
  cancelledValue: T
): Promise<T> {
  let stop = false;
  const cancelled = (async (): Promise<T> => {
    while (!signal.cancelled && !stop) await sleep(POLL_MS);
    return cancelledValue;
  })();
  try {
    return await Promise.race([promise, cancelled]);
  } finally {
    stop = true;
  }
}

/** Délai interruptible par annulation, et suspendu (pas annulé) pendant une pause. */
async function delay(ms: number, signal: TourSignal): Promise<void> {
  const active = activeClock(signal);
  while (active() < ms && !signal.cancelled) {
    await sleep(POLL_MS);
  }
}

/**
 * Exécute un script de tour étape par étape. `onStepChange` est appelé au début de chaque étape
 * (pour que la couche UI affiche la légende/progression). Coopératif : `signal.cancelled` arrête
 * la séquence à la prochaine étape ou à la prochaine boucle d'attente ; `signal.paused` suspend
 * l'avancement (n'annule jamais un vol caméra déjà lancé).
 */
export async function runTour(
  script: TourScript,
  host: TourRuntimeHost,
  onStepChange: (index: number, step: TourStep) => void,
  signal: TourSignal
): Promise<void> {
  /** Vrai dès que la visite a touché à la surface : ses sauts de date en attendent alors l'imagerie. */
  let surfaceInUse = false;
  const settleSurface = async (): Promise<void> => {
    await delay(SURFACE_NOTICE_MS, signal);
    await waitUntil(
      () => !host.isSurfaceBusy(),
      signal,
      SURFACE_SETTLE_TIMEOUT_MS
    );
  };

  for (let i = 0; i < script.steps.length; i++) {
    if (signal.cancelled) return;
    while (signal.paused && !signal.cancelled) {
      await sleep(POLL_MS);
    }
    if (signal.cancelled) return;

    const step = script.steps[i];
    onStepChange(i, step);

    switch (step.kind) {
      case 'flyTo':
        host.flyTo(step.body);
        await waitUntil(() => !host.isFlying(), signal);
        if (signal.cancelled) break;
        if (step.from !== undefined || step.side !== undefined) {
          await untilSettledOrCancelled(host.sceneRedrawn(), signal, undefined);
          if (signal.cancelled) break;
        }
        if (step.from !== undefined) host.viewFrom(step.from);
        else if (step.side !== undefined) host.viewBeside(step.side);
        if (step.distanceRadii !== undefined)
          host.viewDistance(step.body, step.distanceRadii);
        if (step.tails !== undefined) {
          host.viewTails(step.tails);
          await waitUntil(
            () => !host.isTailsPending(),
            signal,
            TAILS_TIMEOUT_MS
          );
        }
        break;
      case 'jumpToDate':
        host.jumpToDate(step.date);
        await waitUntil(
          () => !host.isDatePending(),
          signal,
          DATE_SETTLE_TIMEOUT_MS
        );
        if (surfaceInUse) await settleSurface();
        break;
      case 'jumpToEvent':
        host.jumpToEvent(step.event, step.body);
        await waitUntil(
          () => !host.isDatePending(),
          signal,
          DATE_SETTLE_TIMEOUT_MS
        );
        break;
      case 'setTimeScale':
        host.setTimeScale(step.scale);
        break;
      case 'setMode':
        host.setMode(step.mode);
        await waitUntil(() => !host.isMorphing(), signal);
        break;
      case 'showFlares':
        await untilSettledOrCancelled(host.showFlares(), signal, undefined);
        break;
      case 'showTransit':
        await untilSettledOrCancelled(
          host.showTransit(step),
          signal,
          undefined
        );
        break;
      case 'diveTo':
      case 'showRoute':
      case 'showQuakes':
      case 'showVolcanoes':
      case 'showMoonFlashes':
      case 'showNewCraters':
      case 'showIceJets':
      case 'showTsunamis':
      case 'showEruptions':
      case 'showSeaLevel':
      case 'showLaunches':
      case 'showDustDevils':
      case 'showMoonHeat':
      case 'showWarming':
      case 'showSeaIce':
      case 'showMagneticPole':
      case 'showDrift':
      case 'showGravity':
      case 'showTravellers':
      case 'showPeople':
      case 'showRain':
      case 'drainOcean':
      case 'showRedSpot':
      case 'showLights':
      case 'showCrowd':
      case 'showOzone':
      case 'showForest':
      case 'showBelt':
      case 'showLightning':
      case 'showAncientEarth':
      case 'showPlates':
      case 'showEvents':
        if (
          (step.kind === 'showEvents' && !step.dive) ||
          (step.kind === 'showVolcanoes' && !step.volcano) ||
          (step.kind === 'showMoonFlashes' && !step.place) ||
          (step.kind === 'showNewCraters' && !step.crater) ||
          (step.kind === 'showIceJets' && !step.place)
        ) {
          await untilSettledOrCancelled(
            step.kind === 'showEvents'
              ? host.showEvents(step.layer)
              : step.kind === 'showMoonFlashes'
                ? host.showMoonFlashes()
                : step.kind === 'showNewCraters'
                  ? host.showNewCraters()
                  : step.kind === 'showIceJets'
                    ? host.showIceJets(step.world)
                    : host.showVolcanoes(),
            signal,
            false
          );
          break;
        }
        surfaceInUse = true;
        for (let attempt = 0; attempt < DIVE_ATTEMPTS; attempt++) {
          if (
            signal.cancelled ||
            !(await (step.kind === 'diveTo'
              ? host.diveTo(step.place, step.frameKm)
              : step.kind === 'showRoute'
                ? host.showRoute(step.route, attempt > 0)
                : step.kind === 'showQuakes'
                  ? host.showQuakes(step.world, step.quake)
                  : step.kind === 'showVolcanoes'
                    ? host.showVolcanoes(step.volcano)
                    : step.kind === 'showMoonFlashes'
                      ? host.showMoonFlashes(step.place)
                      : step.kind === 'showNewCraters'
                        ? host.showNewCraters(step.crater)
                        : step.kind === 'showIceJets'
                          ? host.showIceJets(step.world, step.place)
                          : step.kind === 'showTsunamis'
                            ? host.showTsunamis(step.view)
                            : step.kind === 'showEruptions'
                              ? host.showEruptions(step.view)
                              : step.kind === 'showWarming'
                                ? host.showWarming(step, attempt > 0)
                                : step.kind === 'showSeaIce'
                                  ? host.showSeaIce(step, attempt > 0)
                                  : step.kind === 'showMagneticPole'
                                    ? host.showMagneticPole(step, attempt > 0)
                                    : step.kind === 'showDrift'
                                      ? host.showDrift(step, attempt > 0)
                                      : step.kind === 'showGravity'
                                        ? host.showGravity(step)
                                        : step.kind === 'showTravellers'
                                          ? host.showTravellers(
                                              step,
                                              attempt > 0
                                            )
                                          : step.kind === 'showPeople'
                                            ? host.showPeople(step, attempt > 0)
                                            : step.kind === 'showRain'
                                              ? host.showRain(step, attempt > 0)
                                              : step.kind === 'drainOcean'
                                                ? host.drainOcean(
                                                    step,
                                                    attempt > 0
                                                  )
                                                : step.kind === 'showRedSpot'
                                                  ? host.showRedSpot(step)
                                                  : step.kind === 'showLights'
                                                    ? host.showLights(
                                                        step,
                                                        attempt > 0
                                                      )
                                                    : step.kind === 'showCrowd'
                                                      ? host.showCrowd(
                                                          step,
                                                          attempt > 0
                                                        )
                                                      : step.kind ===
                                                          'showOzone'
                                                        ? host.showOzone(
                                                            step,
                                                            attempt > 0
                                                          )
                                                        : step.kind ===
                                                            'showForest'
                                                          ? host.showForest(
                                                              step,
                                                              attempt > 0
                                                            )
                                                          : step.kind ===
                                                              'showBelt'
                                                            ? host.showBelt(
                                                                step,
                                                                attempt > 0
                                                              )
                                                            : step.kind ===
                                                                'showMoonHeat'
                                                              ? host.showMoonHeat(
                                                                  step.view
                                                                )
                                                              : step.kind ===
                                                                  'showDustDevils'
                                                                ? host.showDustDevils(
                                                                    step.view
                                                                  )
                                                                : step.kind ===
                                                                    'showLaunches'
                                                                  ? host.showLaunches(
                                                                      step,
                                                                      attempt >
                                                                        0
                                                                    )
                                                                  : step.kind ===
                                                                      'showSeaLevel'
                                                                    ? host.showSeaLevel(
                                                                        step,
                                                                        attempt >
                                                                          0
                                                                      )
                                                                    : step.kind ===
                                                                        'showLightning'
                                                                      ? host.showLightning(
                                                                          step
                                                                        )
                                                                      : step.kind ===
                                                                          'showAncientEarth'
                                                                        ? host.showAncientEarth(
                                                                            step,
                                                                            attempt >
                                                                              0
                                                                          )
                                                                        : step.kind ===
                                                                            'showPlates'
                                                                          ? host.showPlates(
                                                                              step.place
                                                                            )
                                                                          : host.showEvents(
                                                                              step.layer,
                                                                              step.dive,
                                                                              step.frameKm
                                                                            )))
          )
            break;
          await waitUntil(() => !host.isDiving(), signal);
          await settleSurface();
          if (host.diveReached()) break;
        }
        break;
      case 'setSurface':
        surfaceInUse = true;
        if (host.setSurface(step.base)) await settleSurface();
        break;
      case 'wait':
        await delay(step.ms, signal);
        break;
      case 'inspectCraft':
        if (
          await untilSettledOrCancelled(
            host.inspectCraft(step.craft),
            signal,
            false
          )
        )
          await waitUntil(() => !host.isInspecting(), signal);
        break;
      case 'setEdition':
        await untilSettledOrCancelled(
          host.setEdition(step.body, step.edition),
          signal,
          false
        );
        break;
      case 'showFrontiers':
        await untilSettledOrCancelled(
          host.showFrontiers(step.view),
          signal,
          undefined
        );
        break;
      case 'showStoneOrbit':
        await untilSettledOrCancelled(
          host.showStoneOrbit(step.stone),
          signal,
          undefined
        );
        break;
      case 'jumpToMissionEvent': {
        const { kind: _kind, ...selector } = step;
        const requested = await untilSettledOrCancelled<MissionEventRequest>(
          host.jumpToMissionEvent(selector),
          signal,
          { status: 'cancelled' }
        );
        if (requested.status === 'cancelled' || signal.cancelled) return;
        if (requested.status !== 'requested') {
          await host.missionEventFailed(requested.status);
          return;
        }
        await waitUntil(
          () => !host.isDatePending(),
          signal,
          DATE_SETTLE_TIMEOUT_MS
        );
        if (signal.cancelled) return;
        // La date appliquée DOIT être celle de l'événement choisi : un saut resté en attente (octets
        // d'éphémérides absents) ou une scène sur une autre date arrête la visite.
        if (host.isDatePending() || !host.sceneAt(requested.date)) {
          await host.missionEventFailed('not-applied');
          return;
        }
        if (surfaceInUse) await settleSurface();
        break;
      }
      case 'approachCraft': {
        const started = await untilSettledOrCancelled<CraftApproachStart>(
          host.approachCraft(step.craft),
          signal,
          'cancelled'
        );
        if (started === 'cancelled' || signal.cancelled) break;
        let outcome: CraftApproachOutcome;
        if (started === 'started') {
          // La caméra d'abord (elle part vers l'engin), puis le verdict de la présence, dans les deux cas borné.
          await waitUntil(() => !host.isFlying(), signal);
          await waitUntil(
            () =>
              CRAFT_PRESENCE_TERMINAL.includes(
                host.craftPresenceState(step.craft)
              ),
            signal,
            CRAFT_PRESENCE_TIMEOUT_MS
          );
          if (signal.cancelled) break;
          const state = host.craftPresenceState(step.craft);
          outcome =
            state === 'shown' || state === 'failed' || state === 'unavailable'
              ? state
              : 'timeout';
        } else outcome = started;
        host.craftApproachEnded(step.craft, outcome);
        break;
      }
      case 'caption':
        if (step.durationMs != null) {
          await delay(step.durationMs, signal);
        } else {
          await host.waitForAdvance();
        }
        break;
    }
  }
}
