/**
 * Point d'entrée de l'application — racine de composition de la couche UI.
 *
 * Démarre `SolarSystemApp` puis câble chaque module d'interface (`ui/`) sur la `PublicAPI`.
 * Chaque module possède ses propres références DOM ; ce fichier ne fait qu'orchestrer :
 *   - `ui/loader`       — progression et écran d'erreur ;
 *   - `ui/fullscreen`   — bouton plein écran ;
 *   - `ui/planetNav`    — boutons de navigation entre corps ;
 *   - `ui/playback`     — lecture/pause et vitesse ;
 *   - `ui/timePanel`    — panneau date-heure (voyage temporel) ;
 *   - `ui/modeSwitcher` — bascule Éducatif ↔ Exploration.
 */
import { Vector3 } from 'three';
import { ScreenOcclusion, type SceneOccluder } from './core/screenOcclusion';
import Logger from '@/utils/Logger';
import { SolarSystemApp } from './SolarSystemApp';
import { LabelSpace, standingLabels } from '@/core/labelSpace';
import { createStaleGuard } from '@/core/staleGuard';
import { initLocale, onLocaleLoading, t } from './i18n';
import { loadDeferredMessages } from './i18n/deferredMessages';
import { bodyDisplayName } from './i18n/bodyText';
import { initStaticI18n } from './i18n/dom';
import { updateProgress, hideLoader, showError } from './ui/loader';
import { announceLoadFailure } from './ui/loadFailure';
import { setupFullscreen } from './ui/fullscreen';
import {
  setupSceneMotionState,
  setupTextureLoadState,
} from './ui/textureLoadState';
import { setupShare } from './ui/share';
import { setupCaptureButton } from './ui/captureButton';
import { setupWebXR } from './ui/webxrLauncher';
import { setupHelp } from './ui/help';
import { setupKeyboardShortcuts } from './ui/keyboardShortcuts';
import {
  setupGuidedTourOnDemand,
  setupTourPlayerOnDemand,
  type GuidedTourLauncher,
} from './ui/tourLaunchers';
import { setupLangSwitch } from './ui/langSwitch';
import { setupPlanetControls } from './ui/planetNav';
import { setupBodyInfo } from './ui/bodyInfo';
import { setupDocumentTitle } from './ui/documentTitle';
import { setupDocumentChrome } from './ui/documentChrome';
import { getAnnouncer } from './ui/announcer';
import { setupPlayback } from './ui/playback';
import { MAX_SIMULATION_SCALE } from './ui/speedSlider';
import { setupQualitySection } from './ui/qualitySection';
import { setupTimePanel } from './ui/timePanel';
import { setupModeSwitcher } from './ui/modeSwitcher';
import { setupExploTourNudge } from './ui/exploTourNudge';
import { setupExploScaleBadge } from './ui/exploScaleBadge';
import { setupPermalinks } from './ui/permalink';
import {
  parsePermalink,
  requestedAbsentBodies,
  requestedSceneDate,
} from './core/permalink';
import { LANDING_PAGE_BODIES } from './config/navigable';
import { setupAstronomicalEventsOnDemand } from './ui/astronomicalEventsLauncher';
import { setupEarthEventsOnDemand } from './ui/earthEventsLauncher';
import { setupLabOnDemand, type LabLauncher } from './ui/labLauncher';
import type { LabRequest } from './ui/labPanel';
import type { OpticalZoomControl } from './ui/opticalZoom';
import { ExploHud } from './ui/exploHud';
import { SmallBodyOverlay } from './ui/smallBodyOverlay';
import { createLazyInterstellarOverlay } from './ui/lazyInterstellarOverlay';
import { setupSmallBodyFilters } from './ui/smallBodyFilters';
import { setupGazetteerOnDemand } from './ui/gazetteerOnDemand';
import { setupGazetteerToggle } from './ui/gazetteerToggle';
import { setupSkyLayerToggles } from './ui/skyLayerToggles';
import { setupSatelliteToggle } from './ui/satelliteToggle';
import { setupFrontierToggle, type FrontierToggle } from './ui/frontierToggle';
import type {
  CraftApproach,
  CraftInspector,
  CraftOpener,
  CraftPresence,
} from './ui/craftAccess';
import type { CraftApproachStart } from './core/tourEngine';
import type { ObservationActions } from './ui/observationAccess';
import { setupKeepAppearanceToggle } from './ui/keepAppearanceToggle';
import gazetteerIndex from './config/gazetteerIndex.json';
import { UNNAMED_LANDING_BODIES } from './config/unnamedLandingBodies';
import { EARTH_NAMES_BODY } from './core/earthNames';
import { SpacecraftOverlay } from './ui/spacecraftOverlay';
import { createNavigableAnchors } from './ui/navigableAnchors';
import { spacecraftPlacer } from './core/instrumentPlacement';
import { activeSatelliteBody } from './core/satellitePhases';
import { NAVIGABLE_TARGETS } from './config/navigable';
import { SPACECRAFT_MISSIONS } from './config/spacecraft';
import { setupBodyPicker } from './ui/bodyPicker';
import {
  registerPlaceDive,
  requestPlaceDive,
  setupPlaceDive,
} from './ui/placeDive';
import { setupRoverRoutesToggle } from './ui/roverRoutesToggle';
import { setupStoneOrbits } from './ui/stoneOrbits';
import { setupOrbitOptions } from './ui/orbitOptions';
import { setupRenderExposure } from './ui/renderExposure';
import { setupColorblindToggle } from './ui/colorblindToggle';
import { setupReadingLightToggle } from './ui/readingLightToggle';
import { setupSettingsTabs } from './ui/settingsTabs';
import { setupSurfacePanelOnDemand } from './ui/surfacePanelOnDemand';
import { setupSurfaceMeasureOnDemand } from './ui/surfaceMeasureOnDemand';
import { setupMissionJournalOnDemand } from './ui/missionJournalOnDemand';
import { setupUnitsToggle } from './ui/unitsToggle';
import { setupOfflineDataOnDemand } from './ui/offlineDataLauncher';
import { setupRealtimeClouds } from './ui/realtimeClouds';
import {
  lazyModelWeatherLayer,
  lazyObservedWeatherLayer,
} from './ui/lazyWeatherLayer';
import { setupWeatherLayers } from './ui/weatherLayers';
import type { WeatherInspector } from './ui/weatherInspector';
import type { WeatherLayerHandle } from './ui/earthLayer';
import {
  setupOverlayCoordinator,
  type SecondaryOverlayId,
} from './ui/overlayCoordinator';
import { setupContextRecovery } from './ui/contextRecovery';
import { setupEphemerisNotice } from './ui/ephemerisNotice';
import {
  bytesPerSimulatedDay,
  sustainableTimeScale,
} from '@/core/playbackBudget';
import { hasAnyDebugFlag, hasDebugFlag } from '@/utils/debugFlags';
import { loadSmallBodies } from './core/sbdb';
import { CELESTIAL_CONFIG } from './config/bodies';
import { hydrateCatalogueText } from './config/catalogueText';
import { flattenBodies } from './config/catalog';
import {
  ensureWorlds,
  lateWorldsModule,
  onWorldsJoined,
} from './config/worldsOnDemand';
import { clearRetiredStorage } from './config/storageKeys';

const CONTEXTUAL_SURFACE_ANCHORS: Partial<
  Record<SecondaryOverlayId, { trigger: string; panel: string }>
> = {
  'body-info': { trigger: '#info-trigger', panel: '#body-info' },
  'orbit-options': { trigger: '#settings-trigger', panel: '#orbit-options' },
  'weather-layers': { trigger: '#weather-trigger', panel: '#weather-layers' },
  'earth-events': {
    trigger: '#earth-events-trigger',
    panel: '#earth-events',
  },
  events: { trigger: '#events-trigger', panel: '#astronomical-events' },
  help: { trigger: '#help-btn', panel: '#help-popover' },
  // La fiche d'un système se pose là où se pose celle d'un corps : même gabarit, même feuille mobile.
  'exoplanet-card': { trigger: '#info-trigger', panel: '#exoplanet-card' },
  'deepsky-card': { trigger: '#info-trigger', panel: '#deepsky-card' },
  'neighbour-card': { trigger: '#info-trigger', panel: '#neighbour-card' },
  'satellite-card': { trigger: '#info-trigger', panel: '#satellite-card' },
};

function positionContextualSurface(id: SecondaryOverlayId): void {
  const anchor = CONTEXTUAL_SURFACE_ANCHORS[id];
  if (!anchor) return;

  const trigger = document.querySelector<HTMLElement>(anchor.trigger);
  const panel = document.querySelector<HTMLElement>(anchor.panel);
  if (!trigger || !panel) return;

  const triggerRect = trigger.getBoundingClientRect();
  const gap = 8;
  // L'aide porte la liste des visites, longue de 45 lignes, et son bouton est au bas de la colonne : ancrée à lui, elle
  // n'avait que 193 px de haut à 360 x 640. Elle part donc du haut de l'écran, sous la première rangée.
  const anchorTop = id === 'help' ? 0 : triggerRect.top;
  panel.style.setProperty('--surface-anchor-top', `${Math.round(anchorTop)}px`);
  panel.style.setProperty(
    '--surface-anchor-right',
    `${Math.max(8, Math.round(window.innerWidth - triggerRect.left + gap))}px`
  );
  // Hauteur réellement disponible entre le haut de la surface et le dock du bas. Sur un
  // téléphone étroit, l'aide (ancrée bas dans la colonne) descendait jusqu'au sélecteur
  // Éduc/Explo. Le haut reprend la borne de la feuille de style (sous la rangée « Vue globale /
  // recherche », à l'écart de la colonne d'outils) : 4 px, soit `--sp-1`.
  const topRow = document.querySelector<HTMLElement>('.dock--top-left');
  const bottomDock = document.querySelector<HTMLElement>('.dock--bottom');
  const top = Math.max(
    anchorTop,
    topRow ? topRow.getBoundingClientRect().bottom + 4 : 0
  );
  let floor = bottomDock
    ? bottomDock.getBoundingClientRect().top - gap
    : window.innerHeight - gap;
  // La fiche décrit le corps SUIVI, que la caméra centre à l'écran : elle ne descend pas sous
  // le milieu, sinon elle cache ce qu'elle décrit et prend pour elle les gestes du centre de
  // la scène (défaut attrapé par `touch.spec.ts` et `surfaceImagery.spec.ts`).
  if (id === 'body-info')
    floor = Math.min(floor, Math.round(window.innerHeight / 2) - gap);
  panel.style.setProperty(
    '--surface-anchor-max-height',
    `${Math.max(160, Math.round(floor - top))}px`
  );
}

/**
 * LE CHROME DE L'INTERFACE : tout ce qui s'affiche avant que la scène existe, donc tout ce qui
 * porte du TEXTE au démarrage.
 *
 * Regroupé dans une fonction, et non laissé au corps du module, pour une raison mesurée au lot
 * 20 : le dictionnaire de la langue active arrive désormais par le réseau, et il doit être là
 * avant le premier libellé. Attendre au corps du module demanderait un `await` de premier
 * niveau, que la cible de build de ce projet REFUSE (« Top-level await is not available in the
 * configured target environment ("chrome87", "edge88", "es2020", "firefox78", "safari14") »).
 * Relever cette cible reviendrait à cesser de servir des navigateurs de 2020 — un iPad d'école
 * sous Safari 14 — pour une commodité d'écriture : c'est exactement l'échange que ce dépôt
 * refuse. L'attente vit donc dans `loadApp`, qui est asynchrone depuis toujours.
 */
function wireChrome(): {
  overlayCoordinator: ReturnType<typeof setupOverlayCoordinator>;
  guidedTour: GuidedTourLauncher;
} {
  // Traduit les chaînes statiques du HTML avant tout et synchronise <html lang> ; les modules
  // dynamiques (loader, bodyInfo…) se retraduisent ensuite via leurs propres abonnements.
  initStaticI18n();
  setupLangSwitch();
  clearRetiredStorage();
  setupFullscreen();
  setupKeyboardShortcuts();
  const overlayCoordinator = setupOverlayCoordinator();
  setupHelp(overlayCoordinator);
  const guidedTour = setupGuidedTourOnDemand();
  // Une surface contextuelle ne se ferme PAS au clic sur la scène (desktop) : seulement par son
  // déclencheur, par l'ouverture d'une autre surface (le coordinateur ferme la précédente) ou
  // Échap, mobile compris : le scrim n'est qu'un voile (pointer-events: none), il ne capte ni
  // tap ni glisser, pour que la caméra reste libre sous une feuille ouverte.
  const surfaceScrim = document.getElementById('surface-scrim');
  if (surfaceScrim) {
    let activeSurfaceId: SecondaryOverlayId | null = null;
    // Le voile suit ce qui est À L'ÉCRAN : un panneau se referme aussi tout seul (son bouton, une plongée),
    // sans que le coordinateur l'apprenne, et la fiche repliée d'un téléphone ne couvre presque rien. Sans
    // cela la scène restait assombrie de 35 % sur téléphone, dès l'ouverture (vu en ligne le 2026-12-30).
    const syncScrim = (): void => {
      const spec = activeSurfaceId
        ? CONTEXTUAL_SURFACE_ANCHORS[activeSurfaceId]
        : null;
      const panel = spec && document.querySelector<HTMLElement>(spec.panel);
      surfaceScrim.hidden =
        activeSurfaceId === null ||
        (!!panel && (panel.hidden || panel.classList.contains('is-compact')));
    };
    const watcher = new MutationObserver(syncScrim);
    for (const { panel } of Object.values(CONTEXTUAL_SURFACE_ANCHORS)) {
      const element = document.querySelector(panel);
      if (element)
        watcher.observe(element, { attributeFilter: ['hidden', 'class'] });
    }
    overlayCoordinator.onOpen((id) => {
      activeSurfaceId = id;
      if (id) positionContextualSurface(id);
      syncScrim();
    });
    window.addEventListener('resize', () => {
      if (activeSurfaceId) positionContextualSurface(activeSurfaceId);
    });
  }

  return { overlayCoordinator, guidedTour };
}

(async function loadApp(): Promise<void> {
  try {
    // LE DICTIONNAIRE DE LA LANGUE DÉTECTÉE, AVANT TOUT LE RESTE (lot 20). Le premier texte
    // qu'un visiteur voit est celui du chargeur, et le chargeur ne se retraduit pas : il
    // disparaît. Traduire après coup laisserait donc un démarrage anglais chez un
    // hispanophone, définitivement. Mesuré par `e2e/i18n-locales.spec.ts`, qui relève la
    // séquence complète des libellés du chargeur.
    // Le texte du catalogue suit la langue, et il est chargé AVEC son dictionnaire (lot 20) :
    // le bundle ne porte que l'anglais des fiches, les trois autres langues sont dérivées au
    // build. Enregistré ici, avant l'attente, parce que c'est la racine de composition qui a le
    // droit de connaître à la fois `i18n` et `config`.
    onLocaleLoading(async (locale) => {
      await hydrateCatalogueText(locale);
    });
    await initLocale();
    const { overlayCoordinator, guidedTour } = wireChrome();

    updateProgress(0, t('loader.init'));

    // Sondes de débogage (`?debug-solar`, `-geo`, `-earth`, `-terminator`, `-surface`,
    // `-meteo`, `-perf`) : un seul morceau, chargé seulement si un drapeau `debug-…` est présent.
    // Sous `?debug-perf`, le registre des allocations du pilote doit précéder le PREMIER appel
    // WebGL (lot 56) : on attend alors le morceau avant de construire l'application.
    const debugProbes = hasAnyDebugFlag() ? import('./ui/debugProbes') : null;
    if (debugProbes && hasDebugFlag('debug-perf'))
      (await debugProbes).installGpuLedger();

    // Un lien direct vers un monde que le démarrage ne porte pas : il entre au catalogue AVANT la
    // scène, qui le construit alors comme les autres.
    const absent = requestedAbsentBodies(
      window.location.pathname,
      window.location.search,
      LANDING_PAGE_BODIES
    );
    if (absent.length > 0) await ensureWorlds(absent);

    const app = new SolarSystemApp();
    // La date que l'adresse demande est connue AVANT le démarrage, et elle décide quelle
    // fenêtre d'éphéméride charger (lot 17C). Démarrer à aujourd'hui pour sauter ensuite en
    // chargeait deux, la seconde pendant la première image : 8,4 s mesurées sur une page
    // d'éclipse avant correction.
    const api = await app.init(
      updateProgress,
      requestedSceneDate(window.location.pathname, window.location.search)
    );
    const {
      cameraSystem,
      animationSystem,
      sceneSystem,
      orbitalMechanics,
      horizonsEphemeris,
      textureSystem,
    } = api;
    setupTextureLoadState(cameraSystem.renderer.domElement, textureSystem);
    // Même patron que `isMorphing` des visites guidées : le morph a atteint l'échelle du mode.
    setupSceneMotionState(
      cameraSystem.renderer.domElement,
      () =>
        cameraSystem.isFlying ||
        Math.abs(
          orbitalMechanics.scaleMorph -
            (orbitalMechanics.scaleMode === 'explo' ? 1 : 0)
        ) > 0.001,
      (cb) => animationSystem.onFrame(cb)
    );
    void debugProbes?.then((m) => {
      m.setupSolarDebug(api);
      m.setupGeoDebug(api);
      m.setupLightProbe(api);
      m.setupEarthDebug(api);
      m.setupTerminatorProbe(api);
      m.setupSurfaceProbe(api);
      m.setupPerfProbe(api);
    });
    // Sonde d'éclipse (ligne 45.2) : chargée À LA DEMANDE, seulement sous `?debug-eclipse`, pour
    // ne rien ajouter au démarrage ordinaire.
    if (hasDebugFlag('debug-eclipse'))
      void import('./ui/eclipseProbe').then((m) => m.setupEclipseProbe(api));
    setupContextRecovery(sceneSystem);
    // Dit à l’écran, sans ouvrir de fiche, quand des éphémérides ne sont pas arrivées, et
    // depuis la phase 17D quand la date ATTEND ses octets, ce qui n'est pas la même chose.
    const ephemerisNotice = setupEphemerisNotice(api);

    // Registre des COUCHES MÉTÉO de la Terre. Chaque `setup*` monte sa couche (données
    // GIBS/Open-Meteo synchronisées sur la date de simulation, repli statique hors-ligne)
    // et renvoie un `WeatherLayerHandle` uniforme. On les collecte dans l'ordre d'affichage :
    // - nuages réels (NASA GIBS), affichés par défaut ;
    // - pluie mondiale (NASA IMERG), affichée par défaut ;
    // - vent (particules Open-Meteo) : null si désactivé (WIND_SETTINGS) ou Terre absente ;
    // - température de surface (MERRA-2) : chargée en fond, masquée par défaut.
    // Le panneau météo construit ses toggles par simple itération sur ce tableau.
    const weatherLayers = [
      setupRealtimeClouds(api),
      lazyModelWeatherLayer(api, 'clouds-model'),
      lazyObservedWeatherLayer(api, 'precip'),
      lazyModelWeatherLayer(api, 'precip-model'),
      lazyModelWeatherLayer(api, 'wind'),
      lazyObservedWeatherLayer(api, 'thermal'),
      lazyObservedWeatherLayer(api, 'sea-temperature'),
      lazyModelWeatherLayer(api, 'thermal-model'),
      lazyModelWeatherLayer(api, 'pressure-model'),
      lazyModelWeatherLayer(api, 'humidity-model'),
      lazyObservedWeatherLayer(api, 'vegetation'),
      lazyObservedWeatherLayer(api, 'snow'),
      lazyObservedWeatherLayer(api, 'sea-ice'),
      lazyObservedWeatherLayer(api, 'tides'),
      lazyObservedWeatherLayer(api, 'fires'),
      lazyObservedWeatherLayer(api, 'aurora'),
    ].filter((layer): layer is WeatherLayerHandle => layer !== null);

    // Chaque couche satellite/GIBS et son équivalent MODÈLE sont mutuellement exclusifs (ils
    // partagent le même mesh Terre) : nuages, pluie. Les couches modèle COLORÉES (température,
    // pression, humidité) partagent TOUTES le mesh `thermal` → un seul groupe les rend exclusives
    // entre elles ET avec la couche satellite température (activer l'une masque les autres).
    const weatherPanel = setupWeatherLayers(
      api,
      {
        layers: weatherLayers,
        exclusiveGroups: [
          ['clouds', 'clouds-model'],
          ['precip', 'precip-model'],
          [
            'thermal',
            'sea-temperature',
            'thermal-model',
            'pressure-model',
            'humidity-model',
            'tides',
          ],
          // Deux cartes de couleurs pleines superposées ne se lisent plus. La température de la mer
          // n'en est pas : elle ne peint que l'eau, la végétation que la terre.
          ...['vegetation', 'snow', 'sea-ice'].map((id) => [
            id,
            'thermal',
            'thermal-model',
            'pressure-model',
            'humidity-model',
          ]),
        ],
      },
      overlayCoordinator
    );

    void debugProbes?.then((m) => m.setupMeteoDebug(api, weatherLayers));

    // L'inspection 3D d'un engin (GAL-OBJECT-IMMERSION-001) : chargée au premier bouton, jamais au démarrage.
    let craft: Promise<CraftInspector> | null = null;
    const openCraft: CraftOpener = (id, opener) =>
      (craft ??= import('./ui/craftInspector')
        .then((m) =>
          m.setupCraftInspector({
            animation: api.animationSystem,
            renderer: api.cameraSystem.renderer,
            coordinator: overlayCoordinator,
          })
        )
        .catch((error: unknown) => {
          craft = null;
          throw error;
        })).then((view) => {
        view.open(id, opener);
        return view.isOpen;
      });

    // La présence d'un engin dans la scène (GAL-SPACECRAFT-EXPLORATION-001) : le morceau se charge au premier
    // engin ciblé ; la commande « Approcher » de la fiche l'appelle (branchée plus bas, une fois les ancres faites).
    let craftPresence: (() => Promise<CraftPresence>) | null = null;
    // Une commande qui attend le morceau ne reprend JAMAIS la caméra après une nouvelle sélection : jeton émis
    // au clic, invalidé à chaque changement de cible (`presenceSeen`, plus bas), et la cible doit encore être celle
    // de la commande à l'arrivée.
    const approachGuard = createStaleGuard();
    // La session de présence une fois chargée : les visites en lisent l'état (`TourCraftHost.state`).
    let presenceReady: CraftPresence | null = null;
    // La commande « Approcher », partagée par la fiche et par les visites (GAL-MISSION-EXPLORATION-002) : une seule
    // route vers le contrôleur de présence. `isCurrent` dit si celui qui demande l'est encore à l'arrivée du morceau ;
    // la cible doit aussi être toujours celle de la commande, jamais une autre sélection entre-temps.
    const startApproach = async (
      name: string,
      isCurrent: () => boolean
    ): Promise<CraftApproachStart> => {
      // En Éducatif la présence est suspendue (le contrôleur ne ferait rien) : le dire plutôt que se taire.
      if (orbitalMechanics.scaleMorph < 1) return 'suspended';
      let presence: CraftPresence;
      try {
        presence = await (craftPresence?.() ??
          Promise.reject(new Error('presence')));
      } catch {
        return 'load-failed';
      }
      if (!isCurrent() || cameraSystem.targetName !== name) return 'cancelled';
      if (!presence.hasModel(name)) return 'no-model';
      presence.approach(name);
      return 'started';
    };
    const approachCraft: CraftApproach = (name) => {
      const token = approachGuard.issue();
      void startApproach(name, () => approachGuard.isCurrent(token));
    };

    // Fiche d'info par corps : s'ouvre pour toute sélection (barre, clic 3D, label Explo),
    // se ferme sur retour Vue Globale. Toutes les sources passent par planetNav.selectBody.
    let syncPermalink = (): void => undefined;
    const bodyInfo = setupBodyInfo(overlayCoordinator);
    // Les blocs Découverte, Missions, Instruments et Formations observées (lots 40 à 44), en un
    // morceau chargé à la PREMIÈRE ouverture d'une fiche : aucun n'agit avant, et le budget du
    // démarrage n'avait plus la marge de les payer (cf. ui/cardBlocks). Un échec de chargement se
    // retente, espacé : une panne réseau passagère ne doit pas éteindre ces blocs pour la visite.
    // « Poursuivre l'observation » (GAL-OBSERVATION-001) : les commandes existantes, lues AU CLIC (le bloc
    // ne se charge qu'à la première fiche, après le démarrage complet).
    // Le laboratoire scientifique (GAL-SCIENCE-LAB-001) : son lanceur est créé plus bas, la fiche l'ouvre AU CLIC.
    let lab: LabLauncher | null = null;
    let frontiers: FrontierToggle | null = null;
    // Le journal de mission (GAL-INSTRUMENTAL-EXPLORATION-001) : créé à la première demande.
    let journal: ReturnType<typeof setupMissionJournalOnDemand> | null = null;
    const observation: ObservationActions = {
      // Lu au clic : la lecture est montée plus bas.
      get playback() {
        return playback;
      },
      selectBody: (name) => planetNav.selectBody(name),
      setMode: (mode) => modeSwitcher.setMode(mode),
      getMode: () => modeSwitcher.getMode(),
      sync: () => syncPermalink(),
      pause: () => playback.pause(),
      startTour: (id) => tourPlayer.start(id),
      showClouds: () => {
        const before = weatherPanel
          .states()
          .filter(({ id }) => id.startsWith('clouds'));
        weatherPanel.apply([{ id: 'clouds', on: true }]);
        return () => weatherPanel.apply(before);
      },
      showSatellites: () => satellites?.show(),
      showFrontier: (view) => void frontiers?.open(view),
      showRoute: (route) => roverRoutes.open(route),
      showStones: (stone) => void stones.show(stone, true),
      openNeighbourhood: () => stellarAddress.openNeighbourhood(),
      openLab: (request) => lab?.open(request),
      openMeasure: (body) => surfaceMeasure.open(body),
      openJournal: (request) =>
        (journal ??= setupMissionJournalOnDemand({
          api,
          actions: observation,
          coordinator: overlayCoordinator,
        })).open(request),
      getSelectedBody: () => planetNav.getSelectedBody(),
      isPaused: () => playback.isPaused(),
      resume: () => playback.resume(),
      showImagery: (body, falseColour) =>
        surfacePanel.showBodyImagery(body, falseColour),
    };
    let cardBlocks: 'idle' | 'loading' | 'ready' = 'idle';
    let cardBlocksRetryAt = 0;
    api.animationSystem.onFrame(() => {
      if (cardBlocks !== 'idle' || !bodyInfo.currentBody()) return;
      if (performance.now() < cardBlocksRetryAt) return;
      cardBlocks = 'loading';
      // Leurs phrases arrivent avec eux (`i18n/deferredMessages`, lot 52) : rendre avant
      // afficherait des clés brutes.
      void Promise.all([import('./ui/cardBlocks'), loadDeferredMessages()])
        .then(([module]) => {
          module.setupCardBlocks(
            api,
            bodyInfo,
            openCraft,
            observation,
            approachCraft
          );
          cardBlocks = 'ready';
        })
        .catch((error: unknown) => {
          Logger.warn(`[Fiche] blocs indisponibles : ${String(error)}`);
          cardBlocks = 'idle';
          cardBlocksRetryAt = performance.now() + 5000;
        });
    });
    const exploScaleBadge = setupExploScaleBadge();
    // Le titre de l'onglet suit la sélection, comme le chemin de l'URL : depuis que celui-ci
    // change sans rechargement, un titre figé ferait dire deux choses différentes à l'adresse
    // et à l'onglet (cf. ui/documentTitle).
    const documentTitle = setupDocumentTitle();
    // Le titre de niveau 1 traduit et le repère principal de la page (lot 19, D2 et D3).
    setupDocumentChrome();
    // Ce que l'application DIT quand elle change d'état (lot 19, D4, D6 et D11).
    const announcer = getAnnouncer();
    let readingLight: { setTarget: (body: string) => void } | null = null;
    // L'engin que le visiteur vient de choisir : la caméra ira au modèle (voir `focusPendingCraft`, plus bas).
    let focusedCraft: string | null = null;
    /** Les sondes que la liste nomme sans les avoir chargées, connues à sa première ouverture. */
    let lateCraft: ReadonlySet<string> = new Set();
    let announceLateCraft: (() => void) | null = null;
    const planetNav = setupPlanetControls(
      cameraSystem,
      (name) => {
        focusedCraft =
          NAVIGABLE_TARGETS.get(name)?.kind === 'spacecraft' ? name : null;
        readingLight?.setTarget(name);
        if (name === 'overview') bodyInfo.hide();
        else bodyInfo.show(name);
        exploScaleBadge.setHasTarget(name !== 'overview');
        documentTitle.setBody(name);
        syncPermalink();
        // Choisir un corps ouvre sa fiche, change l'onglet et change l'adresse, et jusqu'au
        // lot 19 tout cela se faisait EN SILENCE : la passe NVDA a mesuré 2 500 ms sans un mot
        // après la sélection (défaut D4). La fiche prend le focus de son côté ; ici on dit ce
        // qui vient de se passer, ce que le seul déplacement du focus ne suffirait pas à
        // expliquer.
        if (name !== 'overview') {
          announcer.announce(
            t('a11y.bodySelected', { name: bodyDisplayName(name) })
          );
        }
      },
      overlayCoordinator,
      // Un engin survolé dans la palette : le morceau de la présence part avant le clic, la caméra ne fait pas un
      // premier vol vers le point avant de repartir vers le modèle.
      (name) => {
        if (name === null) announceLateCraft?.();
        else if (
          lateCraft.has(name) ||
          NAVIGABLE_TARGETS.get(name)?.kind === 'spacecraft'
        )
          void craftPresence?.().catch(() => undefined);
      }
    );
    /**
     * Ce que la connexion soutient comme vitesse de lecture (§ 9b du plan du lot 17, option (c)
     * tranchée le 2026-09-24). La composition est le seul endroit qui connaisse À LA FOIS le
     * service d'éphémérides et le curseur : le calcul, lui, est pur (`core/playbackBudget`).
     *
     * Appelée à chaque image, donc gardée : la somme sur les corps couverts ne se refait que si
     * le débit mesuré ou le JOUR affiché a changé. Le débit ne bouge qu'à la fin d'une requête.
     */
    let lastRate: number | null = null;
    let lastDay = Number.NaN;
    let lastCeiling: number | null = null;
    const playbackCeiling = (): number | null => {
      const rate = horizonsEphemeris.observedBytesPerSecond;
      const date = orbitalMechanics.simulationDate;
      const day = Math.floor(date.getTime() / 86_400_000);
      if (rate === lastRate && day === lastDay) return lastCeiling;
      lastRate = rate;
      lastDay = day;
      const grids = horizonsEphemeris.budgetGrids(date);
      lastCeiling = sustainableTimeScale({
        bytesPerSecond: rate,
        perSimulatedDay: bytesPerSimulatedDay(grids),
        bodyCount: grids.length,
        maxTimeScale: MAX_SIMULATION_SCALE,
      });
      return lastCeiling;
    };
    const playback = setupPlayback(
      animationSystem,
      orbitalMechanics,
      playbackCeiling
    );
    setupTimePanel(
      orbitalMechanics,
      playback,
      () => {
        syncPermalink();
      },
      overlayCoordinator
    );

    // Clic 3D : sélectionner un corps en cliquant son mesh (surtout en Éducatif), via la
    // même commande de navigation partagée que la barre et les labels.
    const bodyNames = new Set(
      [...flattenBodies(CELESTIAL_CONFIG).entries()]
        .filter(([, cfg]) => cfg.kind !== 'skybox')
        .map(([name]) => name)
    );
    // Le clic 3D est câblé plus bas, après les couches instrument : le picker consulte leurs
    // marqueurs avant de lancer un rayon (cf. `ui/bodyPicker.ts`).

    // HUD de labels projetés — actif en Éducatif ET Exploration.
    // En Éducatif : labels texte au-dessus de chaque corps avec mesh.
    // En Exploration : point + texte pour tous les corps (corps invisible à l'œil nu).
    const exploHud = new ExploHud(planetNav, cameraSystem.renderer.domElement);
    exploHud.mount();
    // Filtre éduc : corps avec mesh uniquement (planètes, naines texturées — pas astéroïdes/comètes).
    exploHud.setEducFilter(bodyNames);
    exploHud.setMode('educ');
    exploHud.setActive(true);
    setupRenderExposure(sceneSystem);
    readingLight = setupReadingLightToggle(
      (name) => sceneSystem.getBody(name)?.carriesReadingLight() ?? false
    );
    readingLight.setTarget(planetNav.getSelectedBody() ?? 'overview');
    setupSettingsTabs();
    setupColorblindToggle(sceneSystem);
    setupUnitsToggle();
    setupQualitySection(sceneSystem);
    // « Préparer le hors-ligne » (lot 17E) : depuis 17C les fenêtres sont servies en 206, que
    // ni le cache du navigateur ni le service worker ne gardent. Cette section rend le
    // hors-ligne, à la DEMANDE, et dit ce que l'appareil tient déjà.
    setupOfflineDataOnDemand(api.horizonsEphemeris);

    // Champ de masse des petits corps — couche instrument 2D, chargée en tâche de fond depuis
    // l'INSTANTANÉ livré (`/assets/small-bodies/dataset.json`, relevé au build). L'application
    // ne contacte plus JPL : son API répond sans en-tête CORS, et la couche était donc vide en
    // production (cf. `core/sbdb.ts`). Dégradation propre : si le chargement échoue, l'overlay
    // reste vide et le panneau n'annonce aucune date.
    const smallBodyOverlay = new SmallBodyOverlay();
    smallBodyOverlay.mount();
    const smallBodyFilters = setupSmallBodyFilters(smallBodyOverlay);
    void loadSmallBodies().then((dataset) => {
      smallBodyOverlay.setBodies(dataset.bodies);
      smallBodyFilters.setDataset(dataset.retrieved, dataset.bodies.length);
    });

    // Événements terrestres (séismes USGS, événements rapportés NASA EONET) : LANCEUR seul au
    // démarrage (GAL-PERF-001B-02). Le module (couches, canvas 2D posé sur la surface RENDUE de la
    // Terre, panneau, étiquettes) vient au premier survol, focus ou clic sur le déclencheur ; les
    // couches restent éteintes et ne demandent RIEN avant qu'on les allume (cf. `ui/earthEvents.ts`).
    const earthEvents = setupEarthEventsOnDemand(
      api,
      overlayCoordinator,
      observation
    );

    /**
     * Les corps qui portent des formations nommées, et leur rayon publié.
     *
     * Le manifeste DIT lesquels ; le catalogue donne le rayon. Un corps présent dans l'un et
     * pas dans l'autre ne s'affiche simplement pas, ce que `config/gazetteer.test.ts` interdit
     * par ailleurs — on ne fabrique pas ici une seconde liste qui pourrait diverger.
     */
    const gazetteerRadii = new Map<string, number>();
    const fillGazetteerRadii = (): void => {
      const named = new Set(Object.keys(gazetteerIndex.bodies));
      for (const [name, cfg] of flattenBodies(CELESTIAL_CONFIG)) {
        const km = cfg.realData?.radiusKm;
        if (km && (named.has(name) || UNNAMED_LANDING_BODIES.has(name)))
          gazetteerRadii.set(name, km);
      }
    };
    fillGazetteerRadii();
    // Un monde arrivé après le démarrage se choisit dans la scène, porte son nom et ses lieux.
    onWorldsJoined((names) => {
      for (const name of names) bodyNames.add(name);
      fillGazetteerRadii();
    });
    // La Terre, que l'UAI ne nomme pas, porte les noms de Natural Earth (lot 53).
    const earthRadiusKm =
      flattenBodies(CELESTIAL_CONFIG).get(EARTH_NAMES_BODY)?.realData?.radiusKm;
    const gazetteerOverlay = setupGazetteerOnDemand(
      gazetteerRadii,
      earthRadiusKm ? { name: EARTH_NAMES_BODY, radiusKm: earthRadiusKm } : null
    );
    setupGazetteerToggle(gazetteerOverlay);
    const stellarAddress = setupSkyLayerToggles(sceneSystem.starfield, {
      camera: cameraSystem.camera,
      canvas: cameraSystem.renderer.domElement,
      coordinator: overlayCoordinator,
      simulationDate: () => orbitalMechanics.simulationDate,
      centering: cameraSystem,
      optics: {
        fov: () => cameraSystem.opticalFov,
        setFov: (deg) => cameraSystem.setOpticalFov(deg),
      },
      stellar: {
        animation: animationSystem,
        renderer: cameraSystem.renderer,
        // Le regard de la caméra solaire, pour arriver en regardant le même côté du ciel.
        gaze: () => {
          const g = cameraSystem.controls.target
            .clone()
            .sub(cameraSystem.camera.position);
          return g.lengthSq() > 0 ? [g.x, g.y, g.z] : null;
        },
      },
    });
    // Les satellites d'après le service de données : `earth` et la règle de position sont ceux des
    // sondes en orbite (`placeInstrument`), la couche elle-même n'est chargée qu'à l'activation.
    const earthConfig = CELESTIAL_CONFIG.bodies['earth'];
    const satellites = earthConfig
      ? setupSatelliteToggle({
          earth: earthConfig,
          earthHelioAU: (date) =>
            orbitalMechanics.heliocentricAU('earth', date),
          openCraft,
          craftPresence: () =>
            craftPresence?.() ?? Promise.reject(new Error('presence')),
          isExplo: () => orbitalMechanics.scaleMorph >= 1,
          requestExplo: () => modeSwitcher.setMode('explo'),
          coordinator: overlayCoordinator,
          scene: sceneSystem.scene,
          camera: cameraSystem,
        })
      : null;
    const sky = {
      camera: cameraSystem,
      select: (name: string) => planetNav.selectBody(name),
      morph: () => orbitalMechanics.scaleMorph,
      foldCard: () => bodyInfo.fold(),
      selected: () => planetNav.getSelectedBody(),
    };
    const stones = setupStoneOrbits({
      ...sky,
      goTo: (date) => {
        playback.pause();
        orbitalMechanics.jumpToDate(date);
      },
    });
    frontiers = setupFrontierToggle({
      ...sky,
      helioAU: (name, date) => orbitalMechanics.heliocentricAU(name, date),
      simulationDate: () => orbitalMechanics.simulationDate,
      requestExplo: () => modeSwitcher.setMode('explo'),
      spin: (name, out) =>
        sceneSystem.getBody(name)?.getSpinQuaternion(out) ?? null,
    });
    setupKeepAppearanceToggle();

    // Couche instrument 2D des sondes spatiales — positions réelles Horizons (mêmes binaires
    // que planètes/lunes), jamais avant leur lancement (getHeliocentricAU renvoie null hors
    // couverture, cf. spacecraftOverlay.ts).
    const spacecraftOverlay = new SpacecraftOverlay(SPACECRAFT_MISSIONS);
    spacecraftOverlay.mount();
    // Actives dans les DEUX modes depuis que les sondes sont ciblables : sélectionner une sonde
    // en Éducatif ouvrait sinon une vue sur un point que rien ne dessinait. Les objets
    // interstellaires suivaient déjà cette règle, pour une raison voisine.
    spacecraftOverlay.setActive(true);

    // Objets interstellaires — couche instrument 2D active dans les DEUX modes : leur
    // trajectoire ouverte se lit justement dans la vue compressée (cf. interstellarOverlay.ts).
    const interstellarOverlay = createLazyInterstellarOverlay();
    interstellarOverlay.setPositionSource(horizonsEphemeris);
    interstellarOverlay.mount();
    interstellarOverlay.setActive(true);

    // Imagerie de surface streamée (lot 9, phase 9C) : une bascule de réglage, un bandeau de
    // provenance, et un `import()` dynamique du moteur à l'approche. Rien n'est demandé au
    // démarrage, ni tant qu'aucun corps n'est approché de près : le panneau lui-même n'est monté
    // qu'à l'approche d'un corps, à l'ouverture des réglages ou au choix d'un fond par une visite.
    const surfacePanel = setupSurfacePanelOnDemand(api);
    const roverRoutes = setupRoverRoutesToggle({
      camera: () => cameraSystem.camera,
      body: (name) => sceneSystem.getBody(name) ?? null,
      targetName: () => cameraSystem.targetName,
      simulationDate: () => orbitalMechanics.simulationDate,
      surface: () => surfacePanel.heightSource(),
      dive: requestPlaceDive,
      recentre: () => cameraSystem.setLensShift(0, 0),
    });

    // Ancres invisibles des sondes et des interstellaires : ce qui les rend CIBLABLES par la
    // commande de navigation partagée, sans leur donner le moindre pixel (cf.
    // `ui/navigableAnchors.ts`). Elles se placent par la même fonction que les marqueurs.
    // Une sonde en orbite autour d'un corps s'y pose comme une lune en Éducatif ; la position du
    // corps vient de la règle même qui le dessine (cf. `core/instrumentPlacement.ts`).
    const placeInstrument = spacecraftPlacer(
      SPACECRAFT_MISSIONS,
      CELESTIAL_CONFIG.bodies,
      (name, date) => orbitalMechanics.heliocentricAU(name, date)
    );
    const navigableAnchors = createNavigableAnchors(
      sceneSystem.scene,
      horizonsEphemeris,
      placeInstrument,
      () => orbitalMechanics.simulationDate,
      (name, date) => {
        const body = activeSatelliteBody(
          SPACECRAFT_MISSIONS.find((m) => m.name === name)?.satelliteOf ?? [],
          date
        );
        const target = body && sceneSystem.getBody(body);
        const helioAU = body && orbitalMechanics.heliocentricAU(body, date);
        return target && helioAU ? { target, helioAU } : null;
      }
    );
    cameraSystem.registerTargets(navigableAnchors.targets);
    // Un engin à modèle reçoit ce modèle en enfant de son ancre quand la caméra s'en approche (morceau chargé à la
    // demande, jamais au démarrage ; `ui/craftPresence`). Le point du repère se retire quand le modèle le remplace.
    let presenceLoading: Promise<CraftPresence> | null = null;
    /** Fait connaître à la présence les sondes qu'elle n'a pas encore. */
    let registerProbes: (() => void) | null = null;
    craftPresence = () =>
      (presenceLoading ??= import('./ui/craftPresence')
        .then(async (module) => {
          const presence = await module.setupCraftPresence(
            {
              camera: cameraSystem.camera,
              targetName: () => cameraSystem.targetName,
              setTarget: (name) => cameraSystem.setTarget(name),
              leave: () => planetNav.selectBody('overview'),
              setMarkerSuppressed: (key) =>
                spacecraftOverlay.setSuppressedMarker(key),
              bodies: () => sceneSystem.bodyEntries(),
              onFrame: (callback) => animationSystem.onFrame(callback),
              viewportHeight: () => window.innerHeight,
              isExplo: () => orbitalMechanics.scaleMorph >= 1,
              resync: () => cameraSystem.resyncTarget(),
              setLensShift: (x, y) => cameraSystem.setLensShift(x, y),
              setViewDirection: (d) => cameraSystem.setViewDirection(d),
              // Le seul changement de mode que la présence demande : celui du visiteur, par le bouton du bandeau.
              requestExplo: () => modeSwitcher.setMode('explo'),
            },
            cameraSystem.renderer
          );
          let known = 0;
          registerProbes = () => {
            module.registerProbeSubjects(
              presence,
              navigableAnchors,
              SPACECRAFT_MISSIONS.slice(known)
            );
            known = SPACECRAFT_MISSIONS.length;
          };
          registerProbes();
          presenceReady = presence;
          return presence;
        })
        .catch((error: unknown) => {
          presenceLoading = null;
          throw error;
        }));
    let presenceSeen: string | null = null;
    // Une sonde n'existe pas à toute date. La palette grise ce qui n'a pas de position à la
    // date courante plutôt que d'emmener la caméra sur la dernière position connue.
    navigableAnchors.onAvailabilityChange((unavailable) =>
      planetNav.setUnavailable(unavailable)
    );
    announceLateCraft = () =>
      void lateWorldsModule().then(
        ({ lateCoverage }) => {
          const coverage = lateCoverage();
          lateCraft = new Set(
            coverage.flatMap(({ name, craft }) => (craft ? [name] : []))
          );
          navigableAnchors.announce(coverage);
        },
        () => {} // la palette réessaie d'elle-même à sa prochaine ouverture
      );
    // Une sonde arrivée après le démarrage reçoit son ancre et sa place AVANT que celui qui l'a demandée ne la vise.
    onWorldsJoined((names) => {
      if (!names.some((name) => NAVIGABLE_TARGETS.has(name))) return;
      navigableAnchors.addSpacecraft();
      cameraSystem.registerTargets(navigableAnchors.targets);
      navigableAnchors.update(
        orbitalMechanics.simulationDate,
        orbitalMechanics.scaleMorph
      );
      registerProbes?.();
    });

    const placeDive = setupPlaceDive(
      cameraSystem,
      sceneSystem,
      // Tout monde de rayon connu, pas seulement ceux qui portent des noms : Jupiter n'en a aucun, et sa foudre se regarde de près.
      (body) => flattenBodies(CELESTIAL_CONFIG).get(body)?.realData?.radiusKm,
      (cb) => animationSystem.onFrame(cb)
    );
    registerPlaceDive(placeDive.diveUntilReached);
    // Inspecteur météo (GAL-METEO-INSPECT-003) : un morceau chargé au premier clic sur le bouton du
    // panneau météo. Il ne lit que les grilles déjà chargées par les couches actives.
    const inspectToggle = document.getElementById('weather-inspect-toggle');
    // L'intention de l'utilisateur, pas l'état : tant que le morceau se charge, des clics répétés
    // ne font que la basculer, et l'import appliquera la dernière.
    let inspectWanted = false;
    let inspector: WeatherInspector | null = null;
    let inspectorLoading: Promise<WeatherInspector> | null = null;
    const loadInspector = (): Promise<WeatherInspector> =>
      (inspectorLoading ??= import('./ui/weatherInspector')
        .then((m) =>
          m.setupWeatherInspector({
            api,
            layers: weatherLayers,
            panel: weatherPanel,
            camera: cameraSystem.camera,
            canvas: cameraSystem.renderer.domElement,
            getSelectedBody: () => planetNav.getSelectedBody(),
            coordinator: overlayCoordinator,
          })
        )
        .then((loaded) => {
          loaded.onArmedChange((on) => {
            inspectToggle?.setAttribute('aria-pressed', String(on));
            inspectWanted = on;
            // Sur téléphone, le panneau météo recouvre le globe : on le replie pour pouvoir viser
            // (les couches restent actives ; l'icône du panneau le rouvre).
            if (on && window.matchMedia('(max-width: 768px)').matches)
              document
                .querySelector<HTMLButtonElement>(
                  '#weather-layers .surface-close'
                )
                ?.click();
          });
          inspector = loaded;
          return loaded;
        })
        .catch((error) => {
          inspectorLoading = null;
          throw error;
        }));
    inspectToggle?.addEventListener('click', () => {
      inspectWanted = !inspectWanted;
      const apply = (loaded: WeatherInspector): void => {
        loaded.setArmed(inspectWanted);
        // Refusé (autre corps que la Terre) : l'intention suit l'état réel.
        inspectWanted = loaded.isArmed();
      };
      if (inspector) apply(inspector);
      else
        void loadInspector().then(apply, (error: unknown) => {
          // Import refusé (réseau, morceau absent) : l'intention retombe, le visiteur est prévenu
          // par le mécanisme commun, et le prochain clic réessaie (`inspectorLoading` est vidé).
          // WebKit garde l'échec en mémoire : le second message le dit (`ui/loadFailure`).
          inspectWanted = false;
          Logger.warn(`[Météo] inspecteur indisponible : ${String(error)}`);
          announceLoadFailure('weather-inspector');
        });
    });
    // Mesure du relief (GAL-SURFACE-SCIENCE-001) : lit le relief que le moteur de surface a déjà attaché.
    const surfaceMeasure = setupSurfaceMeasureOnDemand({
      api,
      camera: cameraSystem.camera,
      canvas: cameraSystem.renderer.domElement,
      surface: () => surfacePanel.heightSource(),
      getSelectedBody: () => planetNav.getSelectedBody(),
      approach: (name) => planetNav.selectBody(name),
      coordinator: overlayCoordinator,
    });
    setupBodyPicker(
      sceneSystem.scene,
      cameraSystem.camera,
      cameraSystem.renderer.domElement,
      planetNav,
      bodyNames,
      [
        (x, y) => spacecraftOverlay.markerAt(x, y),
        (x, y) => interstellarOverlay.markerAt(x, y),
      ],
      (x, y) => {
        // Un satellite peint par-dessus la Terre prend le clic avant elle ; puis le mode d'inspection,
        // qui prend le clic qui touche la Terre ; sinon le lieu nommé, puis le corps.
        if (satellites?.claim(x, y)) return true;
        // La mesure du relief, quand sa carte est ouverte, prend le clic qui touche le corps mesuré.
        if (surfaceMeasure.claim(x, y)) return true;
        if (inspector?.claim(x, y)) return true;
        const place = gazetteerOverlay.placeAt(x, y);
        return place ? placeDive.dive(place) : false;
      }
    );

    const requested = parsePermalink(
      window.location.search,
      LANDING_PAGE_BODIES
    );
    const requestedPreset = requested.preset;
    // Réglages : appelé ICI, après les couches instrument, parce que son tableau pilote
    // désormais leurs marqueurs et leurs noms autant que les corps de la scène.
    const sceneTable = setupOrbitOptions(
      sceneSystem,
      exploHud,
      [spacecraftOverlay, interstellarOverlay],
      overlayCoordinator,
      // `?preset=` (lot 59) : lu ici, avant que `setupPermalinks` réécrive l'adresse et l'efface.
      requestedPreset,
      { weather: weatherPanel, field: smallBodyFilters }
    );
    // Un lien partagé (lot 60) porte aussi ce que le tableau et les couches montraient : posé APRÈS
    // le préréglage, qui est une base, et avant la première image.
    if (requested.scene) sceneTable.apply(requested.scene);
    if (requested.layers) weatherPanel.apply(requested.layers);
    if (requested.field) smallBodyFilters.apply(requested.field);

    // Le bloc live de la fiche (distance réelle + temps-lumière) n'a de sens qu'en Explo,
    // pour la cible suivie ; en Éducatif ou en vue libre on passe `null` → bloc masqué.
    let currentMode: 'educ' | 'explo' = 'educ';
    // Les couches d'instrument Explo suivent le MORPH, pas le mode : elles apparaissent dès que
    // la transition démarre et glissent avec les corps jusqu'à leur position finale. Pilotées
    // par le mode seul, leurs marqueurs sautaient à l'échelle Explo pendant que les planètes
    // bougeaient encore, et disparaissaient d'un coup au retour vers l'Éducatif.
    let exploOverlaysVisible = false;
    // Place occupée COMMUNE à toutes les couches de libellés, remise à zéro à chaque image :
    // les libellés DOM du HUD et ceux dessinés au canvas s'ignoraient et se recouvraient.
    const labelSpace = new LabelSpace();
    exploHud.setLabelSpace(labelSpace);
    // LES CORPS MASQUENT CE QUI EST DERRIÈRE EUX (ligne 45.8, 2026-10-09). Recomposé à chaque
    // image et partagé par les couches 2D, qui se peignaient par-dessus une planète vue de près
    // (1 064 pixels de marqueurs d'astéroïdes mesurés sur le sol de Mars). L'ellipsoïde du globe
    // rendu, et sa sphère INSCRITE (rayon rendu × plus petit demi-axe) pour savoir s'il compte à
    // l'écran ; un corps masqué par le tableau ne cache rien.
    const occlusion = new ScreenOcclusion();
    const occluders: SceneOccluder[] = [];
    const cameraWorld = new Vector3();
    const bodyWorld = new Vector3();
    exploHud.setOcclusion(occlusion);
    smallBodyOverlay.setOcclusion(occlusion);
    spacecraftOverlay.setOcclusion(occlusion);
    interstellarOverlay.setOcclusion(occlusion);
    const refreshOcclusion = (): void => {
      occluders.length = 0;
      for (const [name, body] of sceneSystem.bodyEntries()) {
        if (!body.group.visible) continue;
        const radius =
          (body.group.userData['radius'] as number | undefined) ?? 0;
        if (!(radius > 0)) continue;
        const figure = body.figure;
        const inscribed = figure
          ? Math.min(1, figure.a, figure.b, figure.c)
          : 1;
        body.group.getWorldPosition(bodyWorld);
        occluders.push({
          name,
          x: bodyWorld.x,
          y: bodyWorld.y,
          z: bodyWorld.z,
          radius: radius * inscribed,
          toUnitSphere: () => body.figureToUnitSphere(),
          groundRadius: () => {
            const ratio = body.measuredGroundRatio;
            return ratio === null ? null : radius * ratio;
          },
        });
      }
      cameraSystem.camera.getWorldPosition(cameraWorld);
      occlusion.set(cameraWorld, occluders);
    };
    animationSystem.onFrame(() => {
      const morph = orbitalMechanics.scaleMorph;
      // Phase 17D : le curseur se plafonne à ce que le lien soutient, et la date qui attend le
      // DIT. Les deux sont relus par image mais ne recalculent que sur changement.
      playback.syncCeiling();
      ephemerisNotice.setWaiting(orbitalMechanics.waitingForDataSeconds);
      labelSpace.reset(standingLabels.flatMap((space) => space.taken()));
      const wantOverlays = morph > 0;
      if (wantOverlays !== exploOverlaysVisible) {
        exploOverlaysVisible = wantOverlays;
        smallBodyOverlay.setActive(wantOverlays);
      }
      // AVANT les couches 2D et la caméra : les ancres et les marqueurs doivent décrire la
      // même position à la même frame.
      navigableAnchors.update(orbitalMechanics.simulationDate, morph);
      const targeted = cameraSystem.targetName;
      // La caméra rejoint l'ancre qui vient d'être posée AVANT que les étiquettes et les marqueurs ne la projettent :
      // elles lisent la caméra de cette image, et un engin à 14 km/s avance de 230 m par image (le nom de la sonde
      // clignotait d'un pixel à l'autre, mesuré). Même geste que celui de la présence (`CameraSystem.resyncTarget`).
      if (targeted && NAVIGABLE_TARGETS.has(targeted))
        cameraSystem.resyncTarget();
      if (targeted !== presenceSeen) {
        presenceSeen = targeted;
        approachGuard.invalidate();
        if (targeted && NAVIGABLE_TARGETS.get(targeted)?.kind === 'spacecraft')
          void craftPresence?.().catch(() => undefined);
      }
      // CHOISIR UN ENGIN, C'EST VOULOIR LE VOIR (GAL-SPACECRAFT-TARGET-EXCELLENCE-001). Depuis la palette, une
      // recherche, un clic dans la scène, une fiche ou un lien, la caméra qui arrivait à 8 unités laissait un point
      // dans le vide, modèle non chargé, sans un mot. Si l'engin a un modèle et que l'échelle vraie est établie, la
      // caméra continue jusqu'à lui (la même commande que le bouton « Approcher »). En Éducatif rien ne bouge : le
      // bandeau dit pourquoi et propose le passage en Exploration, jamais fait en silence. Une visite guidée garde
      // son cadrage : elle a ses propres étapes `flyTo` et `approachCraft`.
      if (focusedCraft) {
        const craft = focusedCraft;
        if (
          craft !== targeted ||
          document.documentElement.dataset['tour'] === 'on'
        )
          focusedCraft = null;
        else if (orbitalMechanics.scaleMorph >= 1) {
          focusedCraft = null;
          approachCraft(craft);
        } else if (orbitalMechanics.scaleMode !== 'explo')
          // Éducatif : le bandeau dit pourquoi le modèle ne se voit pas, la sélection ne bouge pas.
          focusedCraft = null;
        // Sinon l'échelle vraie est demandée mais pas encore établie (adresse `?body=…&mode=explo` au démarrage,
        // bascule en cours) : la demande attend la fin de la transition, au lieu de se perdre.
      }
      refreshOcclusion();
      exploHud.update(cameraSystem.camera, cameraSystem, sceneSystem);
      // L'objet sélectionné est toujours peint et nommé, même quand le tableau le masque
      // (cf. `ui/defaultDisplay.ts`) : le HUD applique déjà cette exception aux corps.
      spacecraftOverlay.setTarget(cameraSystem.targetName);
      interstellarOverlay.setTarget(cameraSystem.targetName);
      smallBodyOverlay.update(
        cameraSystem.camera,
        orbitalMechanics.simulationDate,
        morph
      );
      spacecraftOverlay.update(
        cameraSystem.camera,
        orbitalMechanics.simulationDate,
        horizonsEphemeris,
        placeInstrument,
        morph,
        labelSpace
      );
      interstellarOverlay.update(
        cameraSystem.camera,
        orbitalMechanics.simulationDate,
        morph,
        labelSpace
      );
      // Après les sondes : un satellite est un point, ses noms prennent la place qui reste.
      satellites?.update(
        cameraSystem.camera,
        orbitalMechanics.simulationDate,
        morph,
        occlusion,
        labelSpace
      );
      frontiers.update(orbitalMechanics.simulationDate, morph, labelSpace);
      stones.update(morph, labelSpace);
      // APRÈS les couches globales : leurs libellés sont prioritaires dans la place commune,
      // et les événements terrestres ne se peignent de toute façon qu'une fois la Terre assez
      // grande à l'écran (zoom sémantique, cf. `EarthEventLayer.minEarthRadiusPx`).
      earthEvents.update(
        cameraSystem.camera,
        sceneSystem.getBody('earth') ?? null,
        labelSpace
      );
      roverRoutes.update(labelSpace);
      // EN DERNIER : les noms de surface sont l'information la moins urgente de l'écran, donc
      // ils prennent la place qui RESTE. Un nom de cratère ne doit jamais chasser le libellé
      // d'un corps ni celui d'une sonde.
      gazetteerOverlay.draw(
        cameraSystem.camera,
        cameraSystem.targetName
          ? (sceneSystem.getBody(cameraSystem.targetName) ?? undefined)
          : undefined,
        cameraSystem.targetName,
        labelSpace,
        occlusion
      );
      // Une sonde sans position à cette date n'est à aucune distance : la caméra regarde le système, pas elle.
      const absent =
        targeted !== null &&
        (NAVIGABLE_TARGETS.has(targeted)
          ? !navigableAnchors.isAvailable(targeted)
          : (sceneSystem.getBody(targeted)?.isNowhere() ?? false));
      bodyInfo.updateLive(
        currentMode === 'explo' && !absent
          ? cameraSystem.getDistanceToTargetSceneUnits()
          : null
      );
    });
    // Le curseur de zoom optique ne sert qu'en Explo : son morceau (`opticalZoom`) se charge à la
    // première entrée dans ce mode, jamais au démarrage (budget `core/startupBudget`).
    let opticalZoom: OpticalZoomControl | null = null;
    let opticalZoomLoading = false;
    const syncOpticalZoom = (mode: 'educ' | 'explo'): void => {
      if (opticalZoom) {
        opticalZoom.setMode(mode);
        return;
      }
      if (mode !== 'explo' || opticalZoomLoading) return;
      opticalZoomLoading = true;
      void import('./ui/opticalZoom').then(({ setupOpticalZoom }) => {
        opticalZoom = setupOpticalZoom(cameraSystem);
        opticalZoom.setMode(currentMode);
      });
    };
    const webxr = setupWebXR(
      cameraSystem,
      sceneSystem,
      animationSystem,
      planetNav,
      bodyNames,
      // Le lecteur est créé plus bas ; l'appel n'a lieu qu'à un geste dans un casque, bien après.
      (id) => tourPlayer.start(id),
      { controls: playback, date: () => orbitalMechanics.simulationDate }
    );
    const exploTourNudge = setupExploTourNudge();
    const modeSwitcher = setupModeSwitcher(
      orbitalMechanics,
      cameraSystem,
      (mode) => {
        currentMode = mode;
        syncOpticalZoom(mode);
        exploHud.setMode(mode); // change le style des labels (éduc ↔ explo), reste actif
        // La VISIBILITÉ des couches d'instrument suit le morph (voir la boucle de frame).
        webxr.setMode(mode);
        exploScaleBadge.setMode(mode);
        if (mode === 'explo') exploTourNudge.notifyExploEntered();
        syncPermalink();
      }
    );

    // `?tour=` (lot 58) : l'adresse qu'imprime une fiche d'activité. Lue AVANT
    // `applyInitialState`, qui réécrit l'adresse et l'efface (c'est une ouverture, pas un état).
    const requestedTour = parsePermalink(
      window.location.search,
      LANDING_PAGE_BODIES
    ).tour;
    const permalink = setupPermalinks(
      orbitalMechanics,
      planetNav,
      modeSwitcher,
      // Depuis le 2026-10-03 tout ce qui se sélectionne a sa page, sondes et interstellaires
      // compris : la liste des adresses gardées et celle des cibles sélectionnables sont la même.
      LANDING_PAGE_BODIES,
      cameraSystem,
      {
        playback,
        onEclipseAddress: (event) => documentTitle.setEclipse(event),
        lookAtPlace: (body, place) =>
          void import('./ui/lookAtFormation').then((m) =>
            m.lookAtFormation(api, body, place, () => permalink.sync())
          ),
      },
      LANDING_PAGE_BODIES
    );
    syncPermalink = permalink.sync;
    permalink.applyInitialState();
    // La recherche typée de la palette AGIT par les commandes qui existent déjà : la sélection
    // partagée, le mode, le permalien (lot 47). Son code et son index ne se chargent qu'à la
    // première frappe utile (cf. ui/paletteSearch).
    planetNav.setSearchContext({
      api,
      selectBody: (name) => planetNav.selectBody(name),
      setMode: (mode) => modeSwitcher.setMode(mode),
      sync: () => syncPermalink(),
      // Les couches météo vivent sur la Terre : c'est le corps qu'un tel résultat montre.
      datasets: () =>
        weatherPanel.list().map(({ id, labelKey }) => ({
          id,
          label: t(labelKey),
          body: 'earth',
        })),
      showDataset: (id) => weatherPanel.show(id),
      // Visites, expériences et voisinage : les MÊMES commandes que l'aide, la fiche et la vue.
      startTour: (id) => void tourPlayer.start(id),
      // L'identifiant vient du registre des expériences (`buildGuides`) : valide par construction.
      openLab: (experiment) =>
        lab?.open({ experiment: experiment as LabRequest['experiment'] }),
      openNeighbourhood: () => stellarAddress.openNeighbourhood(),
    });
    setupShare(cameraSystem, permalink, () => ({
      scene: sceneTable.changes(),
      layers: weatherPanel.states(),
      field: smallBodyFilters.states().filter((c) => !c.on),
    }));
    setupCaptureButton(cameraSystem, orbitalMechanics, planetNav);
    setupAstronomicalEventsOnDemand(orbitalMechanics, {
      onDateChange: () => syncPermalink(),
      coordinator: overlayCoordinator,
      navigation: planetNav,
      playback,
    });
    lab = setupLabOnDemand({
      om: orbitalMechanics,
      coordinator: overlayCoordinator,
      showBody: (name) => planetNav.selectBody(name),
      startTour: (id) => void tourPlayer.start(id),
    });
    const tourPlayer = setupTourPlayerOnDemand(
      cameraSystem,
      orbitalMechanics,
      planetNav,
      permalink,
      modeSwitcher,
      surfacePanel,
      placeDive,
      overlayCoordinator,
      playback,
      {
        openCraft,
        frontiers,
        roverRoutes,
        stones,
        earthEvents,
        scene: sceneSystem,
        onFrame: (paint) => animationSystem.onFrame(paint),
        craft: {
          approach: startApproach,
          state: (name) => presenceReady?.state(name) ?? 'idle',
        },
      }
    );
    hideLoader();
    // La visite demandée remplace la découverte de premier passage, qui se superposerait à elle.
    // L'adresse est réécrite AVANT : la visite suspend le permalien, et `tour` y resterait pour
    // toute sa durée, si bien qu'un rechargement la relancerait.
    if (requestedTour !== undefined) permalink.sync();
    // Le préréglage est une ouverture lui aussi : l'adresse qui suit ne doit plus le porter.
    else if (requestedPreset !== undefined) permalink.sync();
    // Un lien d'observation du voisinage solaire (`?view=neighbourhood`) ouvre la vue (GAL-UNIVERSE-004).
    // Elle lit la date de la scène à l'ouverture : un saut de date qui attend ses octets (lot 17C) doit
    // être appliqué avant, sinon le curseur de temps compterait depuis une autre date.
    // Même chose pour un système choisi dans le ciel (`?view=system`, GAL-UNIVERSE-007).
    const requestedView = new URLSearchParams(window.location.search).get(
      'view'
    );
    const requestedStellar =
      requestedView === 'neighbourhood' ||
      requestedView === 'system' ||
      requestedView === 'deepspace';
    if (requestedStellar) {
      if (orbitalMechanics.pendingJumpDate === null)
        stellarAddress.openFromAddress();
      else {
        let opened = false;
        orbitalMechanics.onDateSettled(() => {
          if (opened) return;
          opened = true;
          stellarAddress.openFromAddress();
        });
      }
    }
    // La découverte de premier passage se superposerait à la vue que le lien demande.
    if (
      !(
        requestedTour !== undefined && (await tourPlayer.start(requestedTour))
      ) &&
      !requestedStellar
    )
      guidedTour.startIfFirstVisit();
  } catch (err) {
    showError(err instanceof Error ? err : new Error(String(err)));
  }
})();
