import type { PlaybackControls } from './playback';
import type { FrontierView } from '@/core/frontierView';
import type { RouteName } from '@/core/roverRoutes';
import type { LabRequest } from './labPanel';
import type { RouteSummary } from './roverRoutesLayer';
import type { MissionJournalRequest } from './missionJournal';

/**
 * Ce que la racine de composition prête au bloc « Poursuivre l'observation » (GAL-OBSERVATION-001) : les
 * commandes que l'application possède DÉJÀ, jamais un chemin à lui. Seulement un type : rien au démarrage.
 */
export interface ObservationActions {
  /** La vitesse du temps, pour un bloc qui fait courir la scène (les tsunamis). */
  readonly playback: Pick<
    PlaybackControls,
    'askSpeed' | 'selectRealtime' | 'resume' | 'speed' | 'isPaused'
  >;
  /** La sélection partagée (`planetNav.selectBody`) : la seule façon de choisir un corps. */
  selectBody(name: string): void;
  setMode(mode: 'educ' | 'explo'): void;
  getMode(): 'educ' | 'explo';
  /** Réécrit l'adresse après un changement de date ou de mode. */
  sync(): void;
  /** Fige la lecture, comme le panneau des événements avant un saut vers un événement. */
  pause(): void;
  /** Lance une visite par le lecteur de visites (chargé à la demande). */
  startTour(id: string): Promise<boolean>;
  /** Allume les nuages photographiés par les satellites ; rend de quoi les remettre comme ils étaient. */
  showClouds(): () => void;
  /** Allume la couche des satellites en orbite, comme sa case. */
  showSatellites(): void;
  /** Montre une vue des frontières et sa carte : le bouclier magnétique de la planète ouverte. */
  showFrontier(view: FrontierView): void;
  /** Dessine une route sur son sol (rover, astronautes) et la cadre ; rend ce qu'on en sait à la date de la scène. */
  showRoute(route: RouteName): Promise<RouteSummary | null | undefined>;
  /** Dessine le chemin d'une pierre filmée autour du Soleil, ou de toutes (`all`), avec sa carte. */
  showStones(stone: string): void;
  /** Ouvre la vue du voisinage solaire. */
  openNeighbourhood(): void;
  /** Ouvre le laboratoire scientifique (GAL-SCIENCE-LAB-001), au besoin sur un monde ou une expérience. */
  openLab(request?: LabRequest): void;
  /** Ouvre la mesure du relief (GAL-SURFACE-SCIENCE-001) sur ce corps ; la caméra s'approche si son relief manque. */
  openMeasure(body: string): void;
  /** Ouvre le journal de mission (GAL-INSTRUMENTAL-EXPLORATION-001), sur une sonde ou un monde. */
  openJournal(request?: MissionJournalRequest): void;
  /** Le corps sélectionné (`overview` en vue globale), pour y revenir. */
  getSelectedBody(): string | null;
  isPaused(): boolean;
  resume(): void;
  /** Rallume l'imagerie de surface d'un corps (réglage par corps), en fausses couleurs si le relevé en est ; le choix global reste au visiteur. */
  showImagery(body: string, falseColour?: boolean): void;
}
