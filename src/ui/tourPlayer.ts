/**
 * Tours guidés scénarisés — séquences caméra + temps + narration (« Naissance d'une éclipse »,
 * « La danse des Galiléennes », « Voyage aux confins »). Distinct du tour d'accueil
 * (`ui/guidedTour.ts`, tooltips DOM statiques sans caméra ni temps) : ce module pilote de
 * vraies étapes async via `core/tourEngine.ts`.
 *
 * Auto-attaché dans `#help-popover` comme `guidedTour.ts`, mais relançable en permanence
 * (pas de gate première-visite) et jamais un remplacement de la palette de sélection : tout vol
 * caméra passe par `PlanetNavigation.selectBody`, jamais par `CameraSystem` en direct, pour que
 * fiche d'info et permalien restent cohérents.
 */
import { TOUR_CLEARANCE_CHANGED } from './tourClearance';
import { cometView } from './cometView';
import './tourPlayer.css';
import type { ModeSwitcher } from './modeSwitcher';
import { onLocaleChange, t, getLocale, intlLocale } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { keepNumbersWhole } from '@/core/numberText';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import type { PlanetNavigation } from './planetNav';
import type { LocalizedText } from '@/types';
import {
  tourBodies,
  runTour,
  type CraftApproachOutcome,
  type CraftApproachStart,
  type CraftPresenceState,
  type MissionEventFailure,
  type TourRuntimeHost,
  type TourScript,
  type TourSignal,
  type TourStep,
} from '@/core/tourEngine';
import {
  resolveMissionEvent,
  sceneMatchesEvent,
  type MissionEventIndex,
} from '@/core/missionEvents';
import { resolveEventDate } from '@/config/tourEvents';
import type { TourCatalogueEntry } from '@/registry/tours/catalogue';
import { loadTourScript } from '@/registry/tours/lazy';
import { ensureWorlds } from '@/config/worldsOnDemand';
import { createIntentLoader } from '@/core/intentLoader';
import { announceLoadFailure } from './loadFailure';
import { getAnnouncer } from './announcer';
import { trapFocus } from './surfaceFocus';
import type { SurfaceChoiceId } from './surfaceChoices';
import type { SurfacePanelHandle } from './surfacePanel';
import type { EarthEventsLauncher } from './earthEventsLauncher';
import type { RoverRoutesToggle } from './roverRoutesToggle';
import type { StoneOrbits } from './stoneOrbits';
import type { QuakeLayer } from './quakeLayer';
import type { FlareLayer } from './sunFlareLayer';
import type { AncientEarthLayer } from './ancientEarthLayer';
import type { MoonFlashLayer } from './moonFlashLayer';
import type { NewCraterLayer } from './newCraterLayer';
import type { IceJetLayer } from './iceJetLayer';
import type { EruptionLayer } from './eruptionLayer';
import type { SeaLevelLayer } from './seaLevelLayer';
import type { LaunchLayer } from './launchLayer';
import type { DevilLayer } from './dustDevilLayer';
import type { MoonHeatLayer } from './moonHeatLayer';
import type { WarmingLayer } from './warmingLayer';
import type { LightningLayer } from './lightningLayer';
import type { TsunamiLayer } from './tsunamiLayer';
import type { TransitStage } from './transitStage';
import type { VolcanoLayer } from './volcanoLayer';
import type { setupPlaceDive } from './placeDive';
import type { OverlayCoordinator } from './overlayCoordinator';
import type { PlaybackControls } from './playback';
import type { CraftOpener } from './craftAccess';
import type { FrontierToggle } from './frontierToggle';
import type CelestialObject from '@/components/celestial/CelestialObject';
import { texturePath } from '@/config/catalog';
import { xrTourBridge, type XRLimit } from './xrTourBridge';
import type { TextureQuality } from '@/types';
import type { BodySurfaceEditions } from '@/core/surfaceEditions';
import { formatIsoDay } from '@/core/dateText';
import Logger from '@/utils/Logger';

/**
 * Ce que les grandes expéditions empruntent (GAL-TOUR-EXCELLENCE-002) : l'inspection 3D d'un engin,
 * ouverte comme par le bouton de sa fiche, et le moteur des textures du corps, pour poser une
 * observation datée comme le ferait la fiche. Ni l'une ni l'autre n'est dupliquée ici.
 */
export interface TourExpeditionHost {
  openCraft: CraftOpener;
  /** Les frontières du Système solaire (lot 36) : la couche et ses vues, celles de sa case. */
  frontiers: Pick<FrontierToggle, 'show' | 'endTour'>;
  /** Les routes des rovers sur Mars (lot 41), celles de leur case. */
  roverRoutes: Pick<RoverRoutesToggle, 'show' | 'endTour'>;
  /** Les chemins des pierres filmées (lot 53), ceux de la fiche de la Terre. */
  stones: StoneOrbits;
  /** Les boules de feu et les météorites : montrées par une visite, rendues à la fin. */
  earthEvents: Pick<EarthEventsLauncher, 'showEvents' | 'endTour'>;
  scene: { getBody(name: string): CelestialObject | undefined };
  onFrame(paint: () => void): void;
  /** La présence d'un engin dans la scène (GAL-MISSION-EXPLORATION-002) : la même que le bouton « Approcher » de sa fiche. */
  craft: TourCraftHost;
}

/**
 * Ce que la visite emprunte de la présence existante (`ui/craftPresence`, `components/craft/CraftPresenceController`) :
 * demander l'approche et lire l'état de la session. Aucun second moteur : le contrôleur reste seul à charger le
 * modèle, le poser sur l'ancre, cadrer la caméra et le rendre à la fin.
 */
export interface TourCraftHost {
  /**
   * Demande l'approche de l'engin ; `isCurrent` dit si la visite qui demande est encore la visite en cours,
   * relu à l'arrivée du morceau de la présence (une demande tardive ne reprend jamais la caméra).
   */
  approach(name: string, isCurrent: () => boolean): Promise<CraftApproachStart>;
  /** L'état de la session de présence de cet engin (`idle` tant qu'il n'est pas la cible de la session). */
  state(name: string): CraftPresenceState;
}

export interface TourPlayer {
  /**
   * Lance une visite par son identifiant ; `false` si aucune ne le porte (`?tour=`, lot 58), si son
   * téléchargement échoue (dit au visiteur) ou si une autre intention l'a remplacée entre-temps.
   * La fiche est téléchargée à la demande (GAL-TOUR-SCALE-001) : la promesse se résout quand la
   * visite a démarré, jamais avant.
   */
  start(id: string): Promise<boolean>;
  dispose(): void;
}

/** Permalien : seules les méthodes réellement utilisées ici, pour un couplage minimal. */
export interface TourPlayerPermalink {
  setSuspended(suspended: boolean): void;
  sync(): void;
}

function localizedText(text: LocalizedText): string {
  return text[getLocale()] ?? text.en;
}

/** Même seuil que le repli de la fiche (`ui/bodyInfo`). */
const NARROW_QUERY = '(max-width: 640px)';

export function setupTourPlayer(
  camera: CameraSystem,
  om: OrbitalMechanics,
  navigation: PlanetNavigation,
  permalink: TourPlayerPermalink,
  /**
   * Le sélecteur de mode, et NON `OrbitalMechanics` directement : lui seul met à jour les
   * boutons, `aria-pressed`, la classe du `<body>`, la caméra et le HUD « Voyage ». Une visite
   * qui appellerait `om.setMode` laisserait tout cela dire le contraire de la scène.
   */
  modeSwitcher: ModeSwitcher,
  /**
   * Le fond d'imagerie et la plongée sur un nom : les deux réglages qu'une visite emprunte pour
   * montrer un même lieu à deux dates (`diveTo`, `setSurface`). Le panneau de surface reste leur
   * propriétaire, la visite ne touche à aucun de ses éléments.
   */
  surface: Pick<SurfacePanelHandle, 'base' | 'setBase'>,
  placeDive: ReturnType<typeof setupPlaceDive>,
  /**
   * Plonger sur un lieu, c'est le REGARDER : la fiche du corps, ouverte par le vol, couvrait le
   * centre d'un écran de téléphone et cachait l'imagerie que la visite montre (mesuré à 390 px).
   */
  overlays: Pick<OverlayCoordinator, 'closeAll'>,
  /**
   * La vitesse, et NON `om.setSimulationSpeed` : `ui/playback` possède le curseur, le libellé,
   * l'ARIA et le plafond du lien. Une visite qui écrivait l'horloge en direct les laissait dire
   * une autre vitesse que celle qui s'appliquait, et remettait 1:1 en dur à la fin (GAL-PRODUCT-013).
   */
  speed: Pick<PlaybackControls, 'borrowSpeed' | 'releaseSpeed'>,
  expedition: TourExpeditionHost
): TourPlayer {
  const helpPopover = document.getElementById('help-popover');
  const slot = document.getElementById('help-tours');
  if (!helpPopover || !slot)
    return { start: () => Promise.resolve(false), dispose: () => {} };

  const startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.className = 'stour-start';
  startButton.setAttribute('aria-expanded', 'false');
  slot.append(startButton);

  const picker = document.createElement('div');
  picker.className = 'stour-picker';
  picker.hidden = true;
  // Le sélecteur lit le catalogue LÉGER (identifiant, titre dans les quatre langues), dérivé des
  // fiches au build : aucune visite n'est téléchargée avant d'être choisie.
  // Un titre ouvre chaque groupe de visites (`sections` de `order.json`).
  // Il ne vient qu'avec l'aide : un lien `?tour=` démarre sa visite sans le payer (lot 57).
  let pickerButtons: readonly {
    entry: TourCatalogueEntry;
    btn: HTMLButtonElement;
    heading: HTMLElement | null;
  }[] = [];
  let filling: Promise<void> | null = null;
  const fillPicker = (): void => {
    filling ??= import('virtual:tour-catalogue').then(
      ({ default: catalogue }) => {
        pickerButtons = catalogue.map((entry) => {
          let heading: HTMLElement | null = null;
          if (entry.section) {
            heading = document.createElement('h3');
            heading.className = 'stour-picker-section';
            picker.append(heading);
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'stour-picker-item';
          btn.addEventListener('click', () => void request(entry.id, true));
          picker.append(btn);
          return { entry, btn, heading };
        });
        localizePicker();
      },
      () => {
        filling = null;
        announceLoadFailure('tour-content');
      }
    );
  };
  slot.append(picker);

  const backdrop = document.createElement('div');
  backdrop.className = 'stour-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('aria-hidden', 'true');

  const card = document.createElement('section');
  card.className = 'stour-card';
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-live', 'polite');
  // Sans nom, la carte était annoncée « dialogue » et rien de plus (défaut D7 du lot 19).
  // Elle n'a pas de titre fixe à désigner — sa légende change à chaque étape — donc un libellé
  // propre plutôt qu'un `aria-labelledby` sur un texte mouvant.
  card.setAttribute('aria-label', t('a11y.tourPlayer'));

  const progress = document.createElement('p');
  progress.className = 'stour-progress';
  const caption = document.createElement('p');
  caption.className = 'stour-caption';
  /**
   * L'observation datée demandée n'a pas pu être posée (GAL-TOUR-EXCELLENCE-002) : la carte de la visite le
   * DIT à côté de la légende qui suit, qui décrit l'observation demandée et non celle qui reste affichée.
   */
  const notice = document.createElement('p');
  notice.className = 'stour-notice';
  notice.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'stour-actions';
  const pauseButton = document.createElement('button');
  pauseButton.type = 'button';
  pauseButton.className = 'stour-pause';
  const nextButton = document.createElement('button');
  nextButton.type = 'button';
  nextButton.className = 'stour-next';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'stour-close';
  actions.append(pauseButton, nextButton, closeButton);

  /**
   * LE SOMMAIRE DE LA VISITE, pour qui ne voit pas la carte.
   *
   * La carte annonçait « Étape 3 sur 8 » : une POSITION, sans rien dire de ce que la visite
   * contient ni d'où elle va. Un visiteur voyant a la scène sous les yeux pour le deviner ;
   * un lecteur d'écran n'a que ce dialogue. Le sommaire liste les légendes — les temps du
   * RÉCIT, et non les `flyTo` ou les `wait`, qui sont de la mécanique — et il est rattaché au
   * dialogue par `aria-describedby`, donc énoncé à l'ouverture, après son nom, et une seule
   * fois. Visuellement absent : la carte est déjà étroite et l'information est redondante avec
   * la scène.
   */
  const outline = document.createElement('p');
  outline.className = 'sr-only';
  outline.id = 'stour-outline';
  card.setAttribute('aria-describedby', outline.id);

  card.append(outline, progress, notice, caption, actions);
  document.body.append(backdrop, card);

  let active = false;
  let signal: TourSignal = { cancelled: false, paused: false };
  /**
   * Le mode dans lequel l'utilisateur était AVANT la visite, ou `null` si elle n'y a pas
   * touché. Symétrique de la vitesse (`speed`) : une visite emprunte l'application, elle ne la
   * reconfigure pas. Et on restaure le mode de DÉPART, jamais « éduc » en dur — l'utilisateur
   * pouvait déjà être en Explo, et le ramener de force serait un autre réglage volé.
   */
  let modeBeforeTour: 'educ' | 'explo' | null = null;
  /** Le fond d'imagerie d'AVANT la visite, rendu à la fin : même raison que le mode. */
  let baseBeforeTour: SurfaceChoiceId | null = null;
  let advanceResolve: (() => void) | null = null;
  let currentScript: TourScript | null = null;
  /**
   * Vrai pendant une inspection 3D ouverte par la visite. La carte de la visite porte `aria-live` :
   * l'inspection ne la masque pas (elle épargne les régions vivantes), donc la visite la retire
   * elle-même, et lui laisse le clavier (Échap ferme l'INSPECTION, les flèches la font tourner).
   */
  let inspecting = false;
  /** Les éditions de surface posées par la visite, rendues à leur défaut à la fin. */
  const editionBodies = new Set<string>();
  /** Les corps dont une édition demandée est encore EN VOL : la fin de visite la rend caduque. */
  const editionsInFlight = new Set<string>();
  /** L'échec d'une observation datée, dit dans la carte ; `null` quand rien n'est à signaler. */
  let editionFailure: { date: string; shown: string } | 'generic' | null = null;
  /** Ce que les couches peintes sur un globe (séismes, volcans) demandent à la scène. */
  const globeEnvironment = {
    camera: camera.camera,
    target: () => camera.targetName,
    body: (name: string) => expedition.scene.getBody(name),
    onFrame: expedition.onFrame,
    now: () => om.simulationDate,
    positionAU: (name: string, date: Date) => om.heliocentricAU(name, date),
    recentre: () => camera.setLensShift(0, 0),
    ride: (on: boolean) => camera.rideGround(on),
  };
  let quakes: QuakeLayer | undefined;
  let volcanoes: VolcanoLayer | undefined;
  let moonFlashes: MoonFlashLayer | undefined;
  let newCraters: NewCraterLayer | undefined;
  let iceJets: IceJetLayer | undefined;
  let tsunamis: TsunamiLayer | undefined;
  let lightning: LightningLayer | undefined;
  let eruptions: EruptionLayer | undefined;
  let seaLevel: SeaLevelLayer | undefined;
  let launches: LaunchLayer | undefined;
  let devils: DevilLayer | undefined;
  let moonHeat: MoonHeatLayer | undefined;
  let warming: WarmingLayer | undefined;
  let transitStage: TransitStage | undefined;
  let ancientEarth: AncientEarthLayer | undefined;
  let flares: FlareLayer | undefined;
  let editionCatalogue: Record<string, BodySurfaceEditions> | null = null;
  /**
   * L'index des événements de mission, chargé à la première étape `jumpToMissionEvent` (jamais au démarrage ni
   * pour une visite qui n'en a pas). Un échec n'est pas retenu : la visite suivante réessaie.
   */
  let missionIndex: MissionEventIndex | null = null;
  /** Pourquoi la visite s'est ARRÊTÉE sur un événement de mission : la carte le dit jusqu'à sa fermeture. */
  let stopFailure: MissionEventFailure | null = null;
  /** L'engin approché dont le modèle n'est pas affiché : la carte le dit à côté de la légende qui le décrit. */
  let craftNotShown: string | null = null;

  const waitForAdvance = (): Promise<void> =>
    new Promise((resolve) => {
      advanceResolve = resolve;
    });
  const triggerAdvance = (): void => {
    advanceResolve?.();
    advanceResolve = null;
  };

  /** Les légendes de la visite, dans l'ordre : ce sont elles qui la racontent. */
  const renderOutline = (): void => {
    if (!currentScript) {
      outline.textContent = '';
      return;
    }
    const beats = currentScript.steps
      .filter((step) => step.kind === 'caption')
      .map((step) => localizedText(step.text));
    outline.textContent = beats.length
      ? t('tours.outline', {
          title: localizedText(currentScript.title),
          count: beats.length,
          beats: beats.join(' · '),
        })
      : '';
  };

  const localizePicker = (): void => {
    for (const { entry, btn, heading } of pickerButtons) {
      btn.textContent = localizedText(entry.title);
      if (heading && entry.section)
        heading.textContent = localizedText(entry.section);
    }
  };
  const localize = (): void => {
    // Le nom du dialogue suit la langue comme le reste : posé une fois à la création, il
    // serait resté dans la langue du démarrage.
    card.setAttribute('aria-label', t('a11y.tourPlayer'));
    startButton.textContent = t('tours.start');
    startButton.setAttribute('aria-label', t('tours.start'));
    pauseButton.textContent = t(signal.paused ? 'tours.resume' : 'tours.pause');
    nextButton.textContent = t('tours.next');
    closeButton.textContent = t('tours.close');
    localizePicker();
    renderOutline();
    if (active && currentScript && currentStep) render(stepIndex, currentStep);
  };

  let stepIndex = 0;
  let currentStep: TourStep | null = null;
  let lastCaptionText = '';
  /** Ce que la visite a demandé et que l'immersion ne reproduit pas (dit par la session, jamais caché). */
  const xrLimits = new Set<XRLimit>();
  const limit = (kind: XRLimit): void => {
    xrLimits.add(kind);
    publishToXR();
  };

  /**
   * Ce que la session immersive montre de la visite (GAL-IMMERSIVE-EXPLORATION-003) : la carte DOM est
   * invisible dans un casque. Même texte que la carte, mêmes commandes ; aucune étape nouvelle.
   */
  const publishToXR = (): void => {
    if (!active || !currentScript) {
      xrTourBridge.publish(null, null);
      return;
    }
    xrTourBridge.publish(
      {
        title: localizedText(currentScript.title),
        progress: progress.textContent ?? '',
        caption: caption.textContent ?? '',
        canAdvance: !nextButton.disabled,
        limits: [...xrLimits],
      },
      {
        next: () => {
          if (!nextButton.disabled) triggerAdvance();
        },
        close: () => close(),
      }
    );
  };

  const editionDay = (iso: string): string =>
    formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());
  const renderNotice = (): void => {
    const lines: string[] = [];
    if (editionFailure !== null)
      lines.push(
        editionFailure === 'generic'
          ? t('tours.edition.unavailableGeneric')
          : t('tours.edition.unavailable', {
              date: editionDay(editionFailure.date),
              shown: editionDay(editionFailure.shown),
            })
      );
    if (craftNotShown !== null)
      lines.push(
        t('tours.craft.notShown', { name: bodyDisplayName(craftNotShown) })
      );
    notice.hidden = lines.length === 0;
    notice.textContent = lines.join(' ');
  };
  /** La phrase qui explique l'arrêt de la visite sur un événement de mission, dans la langue courante. */
  const stopText = (failure: MissionEventFailure): string =>
    t(
      failure === 'load-failed'
        ? 'tours.event.loadFailed'
        : failure === 'not-applied'
          ? 'tours.event.notApplied'
          : 'tours.event.unavailable'
    );

  const renderCard = (index: number, step: TourStep): void => {
    if (!currentScript) return;
    renderNotice();
    progress.textContent = t('tours.progress', {
      current: index + 1,
      total: currentScript.steps.length,
    });
    // La visite s'est arrêtée sur un événement qu'elle n'a pas pu montrer : la carte le DIT, sans légende de scène.
    if (stopFailure !== null) {
      caption.textContent = stopText(stopFailure);
      nextButton.disabled = true;
      return;
    }
    switch (step.kind) {
      case 'caption':
        lastCaptionText = keepNumbersWhole(localizedText(step.text));
        caption.textContent = lastCaptionText;
        nextButton.disabled = step.durationMs != null;
        break;
      case 'flyTo':
        caption.textContent = t('tours.status.flyingTo', {
          body: bodyDisplayName(step.body),
        });
        nextButton.disabled = true;
        break;
      case 'jumpToDate':
      case 'jumpToEvent':
      case 'jumpToMissionEvent':
        caption.textContent = t('tours.status.jumping');
        nextButton.disabled = true;
        break;
      case 'setTimeScale':
        caption.textContent = t('tours.status.speeding');
        nextButton.disabled = true;
        break;
      case 'setMode':
      case 'diveTo':
      case 'setSurface':
      case 'setEdition':
      case 'showFrontiers':
      case 'showRoute':
      case 'showStoneOrbit':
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
      case 'showLightning':
      case 'showTransit':
      case 'showAncientEarth':
      case 'showPlates':
      case 'showFlares':
      case 'showEvents':
      case 'inspectCraft':
      case 'approachCraft':
      case 'wait':
        caption.textContent = lastCaptionText;
        nextButton.disabled = true;
        break;
    }
  };

  /** Une légende plus longue que la carte défile : au clavier aussi, il lui faut alors le focus. */
  const syncCaptionScroll = (): void => {
    if (caption.scrollHeight > caption.clientHeight + 1) caption.tabIndex = 0;
    else caption.removeAttribute('tabindex');
  };

  const render = (index: number, step: TourStep): void => {
    const shown = caption.textContent;
    renderCard(index, step);
    if (caption.textContent !== shown) caption.scrollTop = 0;
    syncCaptionScroll();
    publishToXR();
  };

  /** Libère le piège à focus du dialogue modal ; `null` quand la carte est fermée. */
  let releaseTrap: (() => void) | null = null;

  /**
   * Ce que la carte occupe, publié pour les autres bandeaux (2026-10-20). Le bandeau de provenance
   * de l'imagerie est posé en bas à droite et la carte, au-dessus de lui dans la pile, en cachait
   * les lignes de crédit à 390 px : l'attribution exigée par la licence disparaissait pendant la
   * visite. Il se place désormais AU-DESSUS de la carte (`styles.css`, `[data-tour]`).
   */
  const root = document.documentElement;
  const publishClearance = (): void => {
    const box = card.getBoundingClientRect();
    root.style.setProperty(
      '--stour-clear',
      `${Math.max(0, window.innerHeight - box.top)}px`
    );
    // Couché, la carte est une colonne à gauche : les bandeaux se placent à sa droite (`tourPlayer.css`).
    root.style.setProperty('--stour-right', `${Math.max(0, box.right)}px`);
    syncCaptionScroll();
    window.dispatchEvent(new Event(TOUR_CLEARANCE_CHANGED));
  };
  const clearanceObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(publishClearance);
  const releaseClearance = (): void => {
    clearanceObserver?.disconnect();
    window.removeEventListener('resize', publishClearance);
    root.style.removeProperty('--stour-clear');
    root.style.removeProperty('--stour-right');
    delete root.dataset['tour'];
    window.dispatchEvent(new Event(TOUR_CLEARANCE_CHANGED));
  };

  const showOverlay = (): void => {
    backdrop.hidden = false;
    card.hidden = false;
    root.dataset['tour'] = 'on';
    publishClearance();
    clearanceObserver?.observe(card);
    // La carte est posée à 6 vh du bas : un changement de fenêtre déplace son bord sans changer sa taille.
    window.addEventListener('resize', publishClearance);
    pauseButton.focus();
    // `aria-modal="true"` déclare le reste de la page inerte : il faut le tenir (défaut D9).
    releaseTrap?.();
    releaseTrap = trapFocus(card);
  };
  const hideOverlay = (): void => {
    releaseTrap?.();
    releaseTrap = null;
    backdrop.hidden = true;
    card.hidden = true;
    releaseClearance();
    startButton.focus();
  };
  const closePicker = (): void => {
    picker.hidden = true;
  };
  // Le sélecteur disparaît par le bouton, la croix, Échap ou une autre surface (`help.ts` masque
  // alors le popover entier) : on observe le FAIT « plus visible » plutôt que chaque chemin.
  const pickerWatch =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          startButton.setAttribute('aria-expanded', String(!picker.hidden));
          if (picker.hidden || helpPopover.hidden) abandonPickerRequest();
          if (!helpPopover.hidden) fillPicker();
        });
  pickerWatch?.observe(picker, {
    attributes: true,
    attributeFilter: ['hidden'],
  });
  pickerWatch?.observe(helpPopover, {
    attributes: true,
    attributeFilter: ['hidden'],
  });
  if (!helpPopover.hidden) fillPicker();

  /**
   * Rend l'édition par défaut de chaque corps dont la visite a changé la surface. Le bloc des éditions
   * de la fiche le fait déjà quand la fiche quitte ce corps (mesuré au bureau et à 390 px : retirer cet
   * appel ne change pas l'état final) ; celui-ci couvre une édition posée sur un corps que la fiche
   * n'a jamais montré, ce que le schéma permet.
   */
  const restoreEditions = (): void => {
    expedition.frontiers.endTour();
    expedition.roverRoutes.endTour();
    quakes?.hide();
    volcanoes?.hide();
    moonFlashes?.hide();
    newCraters?.hide();
    iceJets?.hide();
    tsunamis?.hide();
    lightning?.hide();
    eruptions?.hide();
    seaLevel?.hide();
    launches?.hide();
    devils?.hide();
    moonHeat?.hide();
    warming?.hide();
    placeDive.halt();
    transitStage?.hide();
    ancientEarth?.hide();
    ancientEarth?.hidePlates();
    flares?.hide();
    expedition.stones.endTour();
    expedition.earthEvents.endTour();
    for (const body of editionBodies) {
      const cat = editionCatalogue?.[body];
      const object = expedition.scene.getBody(body);
      if (!cat || !object) continue;
      // Une demande encore EN VOL arriverait visite fermée : la demande du défaut, plus récente, la rend
      // caduque (le moteur ne pose que la dernière, `CelestialObject.setLayerEdition`).
      if (
        !editionsInFlight.has(body) &&
        object.appliedTextureBase(cat.layer)?.split('__')[1] ===
          cat.defaultEdition
      )
        continue;
      const e = cat.editions.find((x) => x.edition === cat.defaultEdition);
      if (!e) continue;
      void object.setLayerEdition(
        cat.layer,
        texturePath(body, cat.layer, cat.defaultEdition),
        e.tiers as TextureQuality[]
      );
    }
    editionBodies.clear();
    editionsInFlight.clear();
    editionFailure = null;
    renderNotice();
  };

  const finish = (): void => {
    active = false;
    inspecting = false;
    stopFailure = null;
    craftNotShown = null;
    xrLimits.clear();
    publishToXR();
    hideOverlay();
    restoreEditions();
    // La vitesse que le visiteur avait DEMANDÉE avant la visite, signe compris, plafond du lien
    // compris. Sans effet quand la visite n'a pas emprunté la vitesse : elle ne la touche pas.
    speed.releaseSpeed();
    if (modeBeforeTour !== null) modeSwitcher.setMode(modeBeforeTour);
    if (baseBeforeTour !== null) surface.setBase(baseBeforeTour);
    navigation.selectBody('overview');
    permalink.setSuspended(false);
    permalink.sync();
  };

  /**
   * Le téléchargement d'une fiche, avec la règle « le dernier geste gagne » (`core/intentLoader`) :
   * une résolution tardive ne démarre jamais une visite que le visiteur a remplacée ou que la
   * fermeture de l'interface a annulée. Un refus n'est pas mis en cache : le clic suivant réessaie.
   */
  const loader = createIntentLoader(async (id: string) => {
    const script = await loadTourScript(id);
    // Les mondes de la visite d'abord : une étape vole et mesure aussitôt, sans attendre personne.
    if (script && !(await ensureWorlds(tourBodies(script))))
      throw new Error(`visite « ${id} » : un de ses mondes n'est pas arrivé`);
    return script;
  });
  const setLoading = (loading: boolean): void => {
    picker.setAttribute('aria-busy', String(loading));
    for (const { btn } of pickerButtons) btn.disabled = loading;
  };

  /**
   * La demande en vol vient-elle du SÉLECTEUR ? Seule celle-là se retire quand le visiteur ferme
   * le sélecteur : un lien direct (`?tour=`) n'a jamais été demandé par un clic dans l'aide, la
   * fermeture du popover ne doit pas l'annuler.
   */
  let pendingFromPicker = false;

  const request = async (id: string, fromPicker: boolean): Promise<boolean> => {
    // Une visite en cours possède l'écran (carte modale) : un second clic n'a rien à démarrer.
    if (active) return false;
    pendingFromPicker = fromPicker;
    setLoading(true);
    const result = await loader.request(id);
    // Remplacée ou annulée : la demande qui a la main (ou l'annulation) règle l'état du sélecteur.
    if (result.status === 'stale') return false;
    pendingFromPicker = false;
    setLoading(false);
    if (result.status === 'failed') {
      announceLoadFailure('tour-content');
      return false;
    }
    if (result.status === 'unknown') return false;
    begin(result.value);
    return true;
  };
  const start = (id: string): Promise<boolean> => request(id, false);

  /** Le visiteur a fermé le sélecteur : sa demande en vol ne démarrera rien, la réouverture est libre. */
  const abandonPickerRequest = (): void => {
    if (!pendingFromPicker) return;
    pendingFromPicker = false;
    loader.cancel();
    setLoading(false);
  };

  const begin = (script: TourScript): void => {
    closePicker();

    currentScript = script;
    signal = { cancelled: false, paused: false };
    modeBeforeTour = null;
    baseBeforeTour = null;
    stopFailure = null;
    craftNotShown = null;
    active = true;
    stepIndex = 0;
    currentStep = null;
    lastCaptionText = '';
    permalink.setSuspended(true);
    // Le sommaire AVANT l'ouverture : `aria-describedby` est lu quand le dialogue prend le
    // focus, et un élément encore vide à cet instant n'est jamais rattrapé.
    localize();
    showOverlay();

    const host: TourRuntimeHost = {
      flyTo: (body) => {
        transitStage?.hide();
        // Le signalement d'une observation manquante vaut pour la légende qui la suivait, pas pour la suite.
        editionFailure = null;
        craftNotShown = null;
        xrLimits.clear(); // un nouveau lieu : les limites de la scène précédente ne s'y appliquent plus
        navigation.selectBody(body);
        // En immersion le vol de caméra n'existe pas : la session place le joueur devant le corps.
        // Un objet sans corps dans la scène (une sonde) n'est pas atteignable : le joueur reste où il est, et la légende le dit.
        if (xrTourBridge.isPresenting() && !xrTourBridge.requestFocus(body))
          limit('place');
        // Sur téléphone la fiche que la sélection ouvre réduit la scène à une bande sous la carte
        // de visite (mesuré le 2026-11-19, 390 px : fiche y 52 à 224). La visite l'a ouverte
        // elle-même : la replier rend l'état d'avant ; le corps reste sélectionné et le
        // bouton ⓘ la rouvre. Hors téléphone, la fiche reste (la place ne manque pas).
        if (window.matchMedia(NARROW_QUERY).matches) overlays.closeAll();
      },
      // En immersion le vol n'existe pas : la visite attend que le saut demandé soit APPLIQUÉ.
      isFlying: () =>
        xrTourBridge.isPresenting()
          ? xrTourBridge.isSettling()
          : camera.isFlying,
      // Deux images : la première replace les corps, la seconde est sûrement venue après elle. En immersion
      // la fenêtre n'en dessine aucune, et aucun point de vue n'y est posé : rien à attendre.
      sceneRedrawn: () =>
        xrTourBridge.isPresenting()
          ? Promise.resolve()
          : new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve())
              )
            ),
      // Le point de vue `from`/`side` oriente la caméra de bureau : sans objet en stéréo, la tête commande. DIT.
      viewFrom: (body) =>
        xrTourBridge.isPresenting() ? limit('view') : camera.viewFromBody(body),
      viewBeside: (body) =>
        xrTourBridge.isPresenting()
          ? limit('view')
          : camera.viewBesideBody(body),
      // La distance d'arrivée, elle, se reproduit : la session replace le joueur à ce nombre de rayons.
      viewDistance: (body, radii) => {
        if (xrTourBridge.isPresenting()) xrTourBridge.requestFocus(body, radii);
        else camera.viewAtRadii(body, radii);
      },
      viewTails: (view) => {
        if (xrTourBridge.isPresenting()) limit('view');
        else cometView.asked = view;
      },
      isTailsPending: () => cometView.asked !== null,
      jumpToDate: (date) => om.jumpToDate(date),
      // La date est résolue ICI, au moment où l'étape s'exécute, depuis la date courante de la
      // scène : c'est ce qui remplace l'exception `id === 'eclipse'` que ce module portait.
      // `null` (aucune occurrence dans la fenêtre) ne saute pas plutôt que de sauter à côté.
      jumpToEvent: (event, body) => {
        const date = resolveEventDate(event, om.simulationDate, body);
        if (date) om.jumpToDate(date);
      },
      setTimeScale: (scale) => speed.borrowSpeed(scale),
      setMode: (mode) => {
        modeBeforeTour ??= modeSwitcher.getMode();
        modeSwitcher.setMode(mode);
      },
      // Le morph glisse de 0 (Éduc) à 1 (Explo) ; l'attente se fait sur ce FAIT, jamais sur une
      // durée recopiée de `MORPH_DURATION_S`, qui deviendrait fausse le jour où elle change.
      isMorphing: () =>
        Math.abs(om.scaleMorph - (modeSwitcher.getMode() === 'explo' ? 1 : 0)) >
        0.001,
      diveTo: (place, frameKm) => {
        // La plongée pilote la caméra et le moteur d'imagerie de bureau : non reproduite en immersion. DIT.
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return Promise.resolve(false);
        }
        overlays.closeAll();
        const body = camera.targetName;
        return body
          ? placeDive.diveToName(body, place, frameKm)
          : Promise.resolve(false);
      },
      showRoute: (route, again) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return Promise.resolve(false);
        }
        overlays.closeAll();
        return expedition.roverRoutes.show(route, again, placeDive.dive);
      },
      showQuakes: async (world, quake) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./quakeLayer').catch(() => null);
        quakes ??= chunk?.quakeLayer(globeEnvironment);
        const place = await quakes?.open(world, quake, () => !run.cancelled);
        return !!place && placeDive.dive(place);
      },
      showVolcanoes: async (name) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./volcanoLayer').catch(() => null);
        volcanoes ??= chunk?.volcanoLayer(globeEnvironment);
        const file = await volcanoes?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        const volcano = volcanoes!.named(file, name);
        volcanoes!.show(file, volcano);
        return !!volcano && placeDive.dive(chunk.volcanoPlace(volcano));
      },
      showMoonFlashes: async (id) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./moonFlashLayer').catch(() => null);
        moonFlashes ??= chunk?.moonFlashLayer(globeEnvironment);
        const file = await moonFlashes?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        const mark = chunk.pickMark(file, id);
        moonFlashes!.show(file, mark);
        return !!mark && placeDive.dive(chunk.flashPlace(mark));
      },
      showTransit: async (view) => {
        // Un cadre plat n'a pas de place dans un casque.
        if (xrTourBridge.isPresenting()) {
          limit('view');
          return;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./transitStage').catch(() => null);
        if (!chunk || run.cancelled) return;
        transitStage ??= chunk.createTransitStage();
        transitStage.show(view);
      },
      showLightning: async ({ world, month = 0, place }) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./lightningLayer').catch(() => null);
        lightning ??= chunk?.lightningLayer(globeEnvironment);
        if (!lightning) return false;
        if (world === 'jupiter') {
          const file = await lightning.load(world).catch(() => null);
          if (!file || run.cancelled) return false;
          lightning.showJupiter(file);
          return placeDive.dive(lightning.dive(world, null, true));
        }
        const file = await lightning.load(world).catch(() => null);
        if (!file || run.cancelled) return false;
        const picked = file.places.find(({ id }) => id === place) ?? null;
        const shown = await lightning
          .showEarth(file, month, picked)
          .catch(() => false);
        if (!shown || run.cancelled) return false;
        return placeDive.dive(lightning.dive(world, picked, true));
      },
      showWarming: async ({ year, place, play }, again) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./warmingLayer').catch(() => null);
        warming ??= chunk?.warmingLayer(globeEnvironment);
        const map = await warming?.load().catch(() => null);
        if (!chunk || !map || run.cancelled) return false;
        const spot = chunk.warmingSpot(map.file, place);
        if (!again) {
          warming!.show(map, { year, spot });
          if (play) warming!.play(map, year);
        }
        return placeDive.dive(chunk.warmingDive(spot));
      },
      showMoonHeat: async (view) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./moonHeatLayer').catch(() => null);
        moonHeat ??= chunk?.moonHeatLayer(globeEnvironment);
        const heat = await moonHeat?.load().catch(() => null);
        if (!chunk || !heat || run.cancelled) return false;
        const spot = chunk.spotOf(heat.file, view);
        moonHeat!.show(heat, spot);
        return placeDive.diveUntilReached(moonHeat!.dive(heat, spot, true));
      },
      showDustDevils: async (view) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./dustDevilLayer').catch(() => null);
        devils ??= chunk?.dustDevilLayer(globeEnvironment);
        const file = await devils?.load().catch(() => null);
        if (!file || run.cancelled) return false;
        devils!.show(file, view);
        return placeDive.diveUntilReached(devils!.dive(file, view, true));
      },
      showLaunches: async ({ year, site: id, play }, again) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./launchLayer').catch(() => null);
        launches ??= chunk?.launchLayer(globeEnvironment);
        const file = await launches?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        const site = file.sites.find((known) => known.id === id) ?? null;
        if (!again) {
          launches!.show(file, { year, site });
          if (play) launches!.play(file, year);
        }
        return placeDive.dive(
          site ? chunk.launchDive(site) : chunk.LAUNCH_GLOBE
        );
      },
      showSeaLevel: async ({ metres, place: id, playFrom }, again) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./seaLevelLayer').catch(() => null);
        seaLevel ??= chunk?.seaLevelLayer(globeEnvironment);
        const file = await seaLevel?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        if (!again) {
          seaLevel!.show(
            file,
            { metres, kyr: playFrom ?? null },
            { glide: playFrom === undefined, above: true }
          );
          if (playFrom !== undefined) seaLevel!.play(file, playFrom, 0);
        }
        return placeDive.dive(chunk.seaView(id));
      },
      showEruptions: async (view) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./eruptionLayer').catch(() => null);
        eruptions ??= chunk?.eruptionLayer(globeEnvironment);
        const index = await eruptions?.load().catch(() => null);
        if (!index || run.cancelled) return false;
        eruptions!.show(index, view);
        return placeDive.diveUntilReached(eruptions!.dive(index, view, true));
      },
      showTsunamis: async (view) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./tsunamiLayer').catch(() => null);
        tsunamis ??= chunk?.tsunamiLayer(globeEnvironment);
        const index = await tsunamis?.load().catch(() => null);
        if (!index || run.cancelled) return false;
        const shown = await tsunamis!.show(index, view).catch(() => false);
        if (!shown || run.cancelled) return false;
        const place = tsunamis!.dive(index, view, true);
        return !!place && placeDive.dive(place);
      },
      showIceJets: async (world, id) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./iceJetLayer').catch(() => null);
        iceJets ??= chunk?.iceJetLayer(globeEnvironment);
        const file = await iceJets?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        iceJets!.show(file, world, chunk.jetPlaceNamed(file, world, id));
        const view = id && iceJets!.view(file, world, id, true);
        return !!view && placeDive.dive(view);
      },
      showNewCraters: async (id) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./newCraterLayer').catch(() => null);
        newCraters ??= chunk?.newCraterLayer(globeEnvironment);
        const file = await newCraters?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        const crater = chunk.pickNewCrater(file, id);
        newCraters!.show(file, crater);
        return !!crater && placeDive.dive(chunk.newCraterPlace(crater));
      },
      showAncientEarth: async (view, again) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./ancientEarthLayer').catch(() => null);
        ancientEarth ??= chunk?.ancientEarthLayer(globeEnvironment);
        const file = await ancientEarth?.load().catch(() => null);
        if (!chunk || !file || run.cancelled) return false;
        if (!again) {
          const city = file.cities.find(({ name }) => name === view.city);
          ancientEarth!.show(file, view.age, city ?? null, true);
          if (view.playTo !== undefined)
            ancientEarth!.play(file, view.age, view.playTo);
        }
        return placeDive.dive(chunk.globeView(view.lat, view.lon));
      },
      showPlates: async (id) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return false;
        }
        overlays.closeAll();
        const run = signal;
        const chunk = await import('./ancientEarthLayer').catch(() => null);
        ancientEarth ??= chunk?.ancientEarthLayer(globeEnvironment);
        const file = await ancientEarth?.loadPlates().catch(() => null);
        const place = chunk?.pickPlate(id);
        if (!chunk || !file || !place || run.cancelled) return false;
        ancientEarth!.hide();
        ancientEarth!.showPlates(file, place);
        return placeDive.dive(chunk.platePlace(place));
      },
      showFlares: async () => {
        // Un repère plat n'a pas de place dans un casque.
        if (xrTourBridge.isPresenting()) {
          limit('view');
          return;
        }
        const run = signal;
        const chunk = await import('./sunFlareLayer').catch(() => null);
        flares ??= chunk?.flareLayer({
          ...globeEnvironment,
          now: () => om.simulationDate,
        });
        const record = await flares?.load().catch(() => null);
        if (!record || run.cancelled) return;
        flares!.show(record, chunk!.flareNow(record, om.simulationDate));
      },
      isDiving: () => placeDive.isDiving() || placeDive.isApproaching(),
      diveReached: () => placeDive.reached(),
      isDatePending: () => om.pendingJumpDate !== null,
      isSurfaceBusy: () =>
        (camera.renderer.domElement.dataset['surfaceBusy'] ?? '0') !== '0',
      setSurface: (base) => {
        baseBeforeTour ??= surface.base();
        return surface.setBase(base as SurfaceChoiceId);
      },
      waitForAdvance,
      inspectCraft: async (craft) => {
        // La vue d'inspection est du DOM : invisible et sans fin possible dans un casque. Non proposée en immersion.
        if (xrTourBridge.isPresenting()) {
          limit('craft');
          return false;
        }
        // La carte se retire : l'inspection est une autre vue, plein écran, qui a son propre Échap.
        // La fiche nomme la SONDE ; l'inspection ouvre un MODÈLE (un modèle peut servir deux sondes).
        // Le registre des modèles (57 Ko) ne vient qu'avec cette étape : aucune autre ne le lit.
        const run = signal;
        const model = await import('@/config/craftModels').then(
          (m) => m.craftModelFor(craft),
          () => null
        );
        if (!model || run.cancelled) return false;
        releaseTrap?.();
        releaseTrap = null;
        backdrop.hidden = true;
        card.hidden = true;
        inspecting = true;
        const opened = await expedition
          .openCraft(model.id, null)
          .catch(() => false);
        if (!opened) returnFromInspection();
        return opened;
      },
      isInspecting: () => {
        const open = craftViewOpen();
        if (!open && inspecting) returnFromInspection();
        return open;
      },
      showFrontiers: async (view) => {
        // Une vue peinte à plat sur l'écran : un casque ne la montre pas, la visite le dit.
        if (xrTourBridge.isPresenting()) limit('view');
        else await expedition.frontiers.show(view);
      },
      showStoneOrbit: async (stone) => {
        if (xrTourBridge.isPresenting()) limit('view');
        else await expedition.stones.show(stone);
      },
      showEvents: (layer, dive, frameKm) => {
        if (xrTourBridge.isPresenting()) {
          limit('dive');
          return Promise.resolve(false);
        }
        overlays.closeAll();
        return expedition.earthEvents.showEvents(
          layer,
          dive && camera.targetName === 'earth'
            ? (place) =>
                placeDive.dive({
                  ...place,
                  diameterKm: frameKm ?? place.diameterKm,
                })
            : undefined,
          typeof dive === 'string' ? dive : undefined
        );
      },
      setEdition: async (body, edition) => {
        // La visite qui demande : une réponse tardive n'agit jamais sur une visite fermée ou remplacée.
        const run = signal;
        let catalogue: Record<string, BodySurfaceEditions> | null;
        try {
          catalogue = editionCatalogue ??= (
            await import('virtual:surface-edition-catalogue')
          ).default;
        } catch (error: unknown) {
          // Le morceau du catalogue n'est pas arrivé : la visite continue et le dit.
          Logger.warn('[tourPlayer] catalogue des éditions illisible', error);
          catalogue = null;
        }
        if (run.cancelled) return false;
        const cat = catalogue?.[body];
        const wanted = cat?.editions.find((e) => e.edition === edition);
        const object = expedition.scene.getBody(body);
        if (!cat || !wanted || !object) {
          editionFailure = 'generic';
          renderNotice();
          return false;
        }
        editionBodies.add(body);
        editionsInFlight.add(body);
        let ok = false;
        try {
          ok = await object.setLayerEdition(
            cat.layer,
            texturePath(body, cat.layer, edition),
            wanted.tiers as TextureQuality[]
          );
        } catch (error: unknown) {
          Logger.warn('[tourPlayer] édition non posée', error);
        }
        editionsInFlight.delete(body);
        if (run.cancelled) return false;
        if (ok) editionFailure = null;
        else {
          // La carte qui RESTE affichée, lue sur le moteur comme le fait la fiche.
          const shownEdition =
            object.appliedTextureBase(cat.layer)?.split('__')[1] ??
            cat.defaultEdition;
          const shown =
            cat.editions.find((e) => e.edition === shownEdition) ??
            cat.editions.find((e) => e.edition === cat.defaultEdition);
          editionFailure = shown
            ? { date: wanted.from, shown: shown.from }
            : 'generic';
        }
        renderNotice();
        return ok;
      },
      jumpToMissionEvent: async (selector) => {
        // La visite qui demande : un chargement tardif n'agit jamais sur une visite fermée ou remplacée.
        const run = signal;
        let index = missionIndex;
        if (index === null) {
          try {
            index = missionIndex = (await import('virtual:mission-events'))
              .default;
          } catch (error: unknown) {
            Logger.warn('[tourPlayer] relevés de mission illisibles', error);
            return { status: 'load-failed' };
          }
        }
        if (run.cancelled) return { status: 'cancelled' };
        const found = resolveMissionEvent(index, selector);
        if (found.status !== 'ok') return { status: found.status };
        om.jumpToDate(found.date);
        return { status: 'requested', date: found.date };
      },
      sceneAt: (date) => sceneMatchesEvent(om.simulationDate, date),
      missionEventFailed: (failure) => {
        stopFailure = failure;
        craftNotShown = null;
        // La carte reste ouverte et DIT pourquoi : fermée d'elle-même, la visite aurait l'air de planter.
        if (currentStep) render(stepIndex, currentStep);
        getAnnouncer().announce(stopText(failure));
        return waitForAdvance();
      },
      approachCraft: async (craft) => {
        // L'approche pilote la caméra de bureau, sans effet en stéréo : non qualifiée en immersion, donc non proposée.
        if (xrTourBridge.isPresenting()) {
          limit('craft');
          return 'unavailable';
        }
        const run = signal;
        // La même sélection que le reste de la visite : la fiche, le permalien et la caméra restent d'accord.
        if (camera.targetName !== craft) {
          editionFailure = null;
          navigation.selectBody(craft);
          if (window.matchMedia(NARROW_QUERY).matches) overlays.closeAll();
        }
        // Une sonde sans position à cette date n'est pas ciblable : pas de cible, pas d'approche.
        if (camera.targetName !== craft) return 'unavailable';
        return expedition.craft.approach(craft, () => !run.cancelled);
      },
      craftPresenceState: (craft) => expedition.craft.state(craft),
      craftApproachEnded: (craft, outcome: CraftApproachOutcome) => {
        craftNotShown = outcome === 'shown' ? null : craft;
        renderNotice();
      },
    };

    void runTour(
      currentScript,
      host,
      (index, step) => {
        stepIndex = index;
        currentStep = step;
        render(index, step);
      },
      signal
    ).then(finish, (error: unknown) => {
      // Une étape qui lève ne doit jamais laisser la visite ouverte, ni le mode, la vitesse ou une édition
      // empruntés : la sortie est la même que la fin normale.
      Logger.warn('[tourPlayer] visite interrompue par une erreur', error);
      finish();
    });
  };

  /** La vue d'inspection est dans le document (`ui/craftInspector`, racine `#craft-view`). */
  const craftViewOpen = (): boolean =>
    document.getElementById('craft-view') !== null;
  /** L'inspection est refermée : la carte revient, avec son piège à focus, sur « Pause ». */
  const returnFromInspection = (): void => {
    inspecting = false;
    if (!active) return;
    showOverlay();
  };

  const close = (): void => {
    if (!active) return;
    signal.cancelled = true;
    triggerAdvance();
  };

  startButton.addEventListener('click', () => {
    picker.hidden = !picker.hidden;
  });
  pauseButton.addEventListener('click', () => {
    if (!active) return;
    signal.paused = !signal.paused;
    pauseButton.textContent = t(signal.paused ? 'tours.resume' : 'tours.pause');
  });
  nextButton.addEventListener('click', () => triggerAdvance());
  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    // Pendant l'inspection, le clavier lui appartient (Échap la ferme, les flèches la font tourner).
    if (!active || inspecting) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === ' ') {
      event.preventDefault();
      pauseButton.click();
    } else if (event.key === 'ArrowRight' && !nextButton.disabled) {
      triggerAdvance();
    }
  });
  onLocaleChange(localize);
  localize();

  return {
    start,
    dispose: () => {
      // Une fiche encore en vol ne démarrera rien une fois l'interface retirée.
      pickerWatch?.disconnect();
      loader.cancel();
      close();
      releaseClearance();
      startButton.remove();
      picker.remove();
      backdrop.remove();
      card.remove();
    },
  };
}
