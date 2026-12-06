/**
 * Entrée VR (WebXR) — point de composition : détection de capacité, cycle de vie de session,
 * contrôleurs, locomotion et sélection. Réutilise Éduc/Explo tels quels — aucun changement
 * d'échelle pour la VR, conformément à l'invariant de réalisme Explo (voir CLAUDE.md).
 *
 * Même philosophie que `share.ts` : détection de capacité au démarrage, repli silencieux plutôt
 * qu'un bouton mort — Safari/iOS n'expose pas `navigator.xr` du tout. Le bouton d'entrée est un
 * `.tool` du dock (`#webxr-btn`), pas le `VRButton` flottant par défaut de Three.js, pour rester
 * visuellement cohérent avec le reste de la barre d'outils (capture/partage/aide).
 */
import type { CameraSystem } from '@/components/systems/CameraSystem';
import type { SceneSystem } from '@/components/systems/SceneSystem';
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import type { PlanetNavigation } from './planetNav';
import { PlayerLocomotionController } from './webxrReferenceSpace';
import {
  pollMovement,
  pollSnapTurn,
  resetSnapTurnArming,
} from './webxrLocomotion';
import {
  aimController,
  controllerRaycaster,
  createReticle,
  setupControllerSelection,
  type WebXRReticle,
  type WebXRSelectionHandle,
} from './webxrSelection';
import {
  CAPTION_PANEL,
  createInfoPanel,
  type XRInfoPanel,
} from './webxrInfoPanel';
import { createComfortFade } from './webxrComfort';
import { createDestinationMenu, type MenuEntry } from './webxrMenu';
import {
  xrTourBridge,
  type FocusRequest,
  type TourXRView,
  type XRLimit,
} from './xrTourBridge';
import { TeleportHistory, planTeleport, samePlace } from '@/core/xrTeleport';
import { footerLines, paginateCaption } from '@/core/xrPanelText';
import Logger from '@/utils/Logger';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { hasDebugFlag } from '@/utils/debugFlags';
import { CAMERA_SETTINGS } from '@/config/engine';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { bodyDisplayName } from '@/i18n/bodyText';
import { getLocale, t } from '@/i18n';
import tourCatalogue from 'virtual:tour-catalogue';
import {
  BACK_ROW,
  NEXT_ROW,
  PREV_ROW,
  TOURS_ROW,
  clampPage,
  tourIdOfRow,
  tourMenuRows,
} from '@/core/xrTourMenu';
import * as THREE from 'three';
import { formatFixed } from './localNumber';

/**
 * Cycle de vie d'une session VR : contrôleurs, locomotion, sélection, panneau d'information.
 * Chargé PAR `webxrLauncher.ts`, et seulement sur un appareil qui sait faire de la VR : le bouton,
 * la détection et la demande de session (qui exige un geste de l'utilisateur) restent dans le
 * lanceur, au démarrage. À appeler une fois ; les écouteurs doivent être posés AVANT `setSession`.
 */
export function attachWebXR(
  camera: CameraSystem,
  scene: SceneSystem,
  animationSystem: AnimationSystem,
  nav: PlanetNavigation,
  bodyNames: ReadonlySet<string>,
  getMode: () => 'educ' | 'explo',
  /** Lance une visite guidée (GAL-XR-TOUR-ENTRY-001) ; absent : le menu ne propose pas les visites. */
  startTour?: (id: string) => Promise<boolean>
): void {
  const catalog = flattenBodies(CELESTIAL_CONFIG);
  {
    const infoPanel: XRInfoPanel = createInfoPanel();
    scene.scene.add(infoPanel.mesh);

    const captionPanel: XRInfoPanel = createInfoPanel(CAPTION_PANEL);
    scene.scene.add(captionPanel.mesh);
    // Les destinations : étoile, planètes, Lune (liste du catalogue, jamais recopiée à la main).
    const menuEntries: MenuEntry[] = [...catalog.entries()]
      .filter(
        ([name, c]) =>
          c.kind === 'star' || c.kind === 'planet' || name === 'moon'
      )
      .map(([name]) => ({ name, label: bodyDisplayName(name) }));
    const menu = createDestinationMenu(menuEntries);
    scene.scene.add(menu.mesh);
    const fade = createComfortFade();
    scene.scene.add(fade.mesh);
    const history = new TeleportHistory();
    const locomotion = new PlayerLocomotionController();
    let pending: FocusRequest | null = null;
    let inFlight = false;
    let tourView: TourXRView | null = null;
    let unsubTour: (() => void) | null = null;
    let placeCaption = false;
    let captionKey = '';
    let captionLines: string[] = [];
    let captionPage = 0;
    let captionPages = 1;
    let messagesReady = false;
    /** Identité de la session : un rappel tardif d'une session close ne fait plus rien (voir `sessionstart`). */
    let sessionId = 0;
    /** Ce que chaque geste a réellement produit (bancs : un geste, exactement une action). */
    /** Ordre des événements, SOUS `?debug-xr` seulement : saut demandé, appliqué, légende montrée. */
    const trace: string[] = [];
    const debugXr = hasDebugFlag('debug-xr');
    const note = (event: string): void => {
      if (debugXr && trace.length < 500) trace.push(event);
    };
    const counters = {
      teleports: 0,
      backs: 0,
      menuToggles: 0,
      nexts: 0,
      pages: 0,
    };
    let controllers: THREE.XRTargetRaySpace[] = [];
    let reticles: WebXRReticle[] = [];
    let selectionHandles: WebXRSelectionHandle[] = [];
    let squeezeHandles: (() => void)[] = [];
    let unsubFrame: (() => void) | null = null;
    let lastTime: number | null = null;
    let placeMenu = false;
    /** Page du menu : les destinations, ou une page de visites guidées. */
    let menuPage: 'destinations' | number = 'destinations';
    /** Désabonnement d'une visite à lancer dès que la précédente est refermée (« changer de visite »). */
    let cancelPendingStart: (() => void) | null = null;

    const baseDestinations = menuEntries;
    const showsTours = (): boolean =>
      startTour !== undefined && tourCatalogue.length > 0;
    const destinationRows = (): MenuEntry[] =>
      showsTours()
        ? [
            ...baseDestinations,
            { name: TOURS_ROW, label: t('webxr.menu.tours') },
          ]
        : [...baseDestinations];
    const tourSources = (): {
      id: string;
      title: string;
      xrLimits: readonly string[];
    }[] =>
      tourCatalogue.map((entry) => ({
        id: entry.id,
        title: entry.title[getLocale()] ?? entry.title.en,
        xrLimits: entry.xrLimits,
      }));
    /** Affiche les destinations (page 0 du menu) ou une page de visites ; la place du panneau ne change pas. */
    const showMenuPage = (page: 'destinations' | number): void => {
      if (page === 'destinations') {
        menuPage = 'destinations';
        menu.setEntries(destinationRows());
        menu.setTexts(t('webxr.menu.title'), t('webxr.menu.hint'));
        return;
      }
      const sources = tourSources();
      menuPage = clampPage(page, sources.length);
      menu.setEntries(
        tourMenuRows(sources, menuPage, {
          next: t('webxr.menu.next'),
          prev: t('webxr.menu.prev'),
          back: t('webxr.menu.back'),
          partial: t('webxr.menu.partial'),
        })
      );
      menu.setTexts(t('webxr.menu.toursTitle'), t('webxr.menu.toursHint'));
    };
    /**
     * Démarre la visite choisie. Une visite déjà en cours est d'abord refermée (même commande que la prise
     * gauche) et la nouvelle part quand le pont dit qu'elle est close : le lecteur refuse un second départ.
     */
    const launchTour = (id: string): void => {
      if (!startTour) return;
      cancelPendingStart?.();
      cancelPendingStart = null;
      const mine = sessionId;
      const go = (): void => {
        if (mine !== sessionId) return;
        void startTour(id).catch((error: unknown) =>
          Logger.warn('[webxr] visite non démarrée', error)
        );
      };
      if (!xrTourBridge.current()) return go();
      let unsub: (() => void) | null = null;
      let done = false;
      const stop = (): void => {
        done = true;
        unsub?.();
      };
      cancelPendingStart = stop;
      unsub = xrTourBridge.subscribe((view) => {
        if (view !== null || done) return;
        stop();
        cancelPendingStart = null;
        go();
      });
      if (!done) xrTourBridge.close();
    };
    const onMenuPick = (name: string): void => {
      if (name === TOURS_ROW) return showMenuPage(0);
      if (name === BACK_ROW) return showMenuPage('destinations');
      if (name === NEXT_ROW && typeof menuPage === 'number')
        return showMenuPage(menuPage + 1);
      if (name === PREV_ROW && typeof menuPage === 'number')
        return showMenuPage(menuPage - 1);
      const tourId = tourIdOfRow(name);
      if (tourId) {
        menu.hide();
        launchTour(tourId);
        return;
      }
      menu.hide();
      nav.selectBody(name);
      requestTeleport({ body: name });
    };

    /** Un saut demandé et pas encore appliqué : la légende attend, la visite aussi (`isFlying`). */
    const syncSettling = (): void => {
      const next = pending !== null || inFlight;
      if (next !== xrTourBridge.isSettling())
        note(next ? 'settle-start' : 'settle-end');
      xrTourBridge.setSettling(next);
    };

    /**
     * Place le joueur devant le corps (position lue maintenant) ; `record` garde la place quittée pour le retour.
     * `radii` : distance d'arrivée en rayons du corps (étape de visite `distanceRadii`), sinon le cadrage du corps.
     */
    const moveNear = (name: string, record: boolean, radii?: number): void => {
      const body = scene.getBody(name);
      if (!body) return;
      body.group.updateWorldMatrix(true, false);
      const pos = body.group.getWorldPosition(new THREE.Vector3());
      const mode = getMode();
      const radius = body.getFrameRadius(mode);
      const viewDistance =
        radii !== undefined && radii > 0
          ? radii * radius
          : (body.cameraDistance?.[mode] ??
            CAMERA_SETTINGS.defaultBodyDistance);
      const from = locomotion.state.offset;
      const to = planTeleport([pos.x, pos.y, pos.z], viewDistance, radius, [
        from.x,
        from.y,
        from.z,
      ]);
      if (samePlace(to, [from.x, from.y, from.z])) return;
      if (record) history.push([from.x, from.y, from.z]);
      locomotion.state.offset.set(to[0], to[1], to[2]);
      locomotion.applyOffset(camera.renderer);
      counters.teleports++;
      note('applied');
    };

    /** Une demande de visite est périmée si la visite qui la fit est close ou remplacée. */
    const stale = (request: FocusRequest): boolean =>
      request.epoch !== undefined && request.epoch !== xrTourBridge.epoch();

    /**
     * Saut discret du joueur devant un corps : fondu court, arrivée à la distance de cadrage du corps (jamais
     * sous `MIN_APPROACH_RADII` rayons), position quittée gardée pour le retour. La position du corps est lue
     * AU PLUS NOIR, pas au départ : à grande vitesse du temps elle a bougé pendant le fondu. Un ordre reçu
     * pendant un fondu passe ensuite (le dernier gagne) ; un ordre de visite périmé est jeté.
     */
    const requestTeleport = (
      request:
        FocusRequest | { body: string; radii?: number; epoch?: undefined }
    ): boolean => {
      if (!scene.getBody(request.body)) return false;
      const req = request as FocusRequest;
      const started = fade.start(() => {
        inFlight = false;
        if (!stale(req)) moveNear(req.body, true, req.radii);
        syncSettling();
      });
      if (started) inFlight = true;
      else pending = req; // un fondu court est en cours : le dernier ordre passe ensuite
      syncSettling();
      return true;
    };

    const goBack = (): void => {
      // Un retour n'est accepté que s'il y a une place à rejoindre ET qu'aucun fondu n'est en cours : l'historique
      // n'est jamais dépilé pour un geste que le fondu refuse. Le dépilage a lieu AU PLUS NOIR, comme l'empilage.
      if (!history.peek() || fade.active) return;
      fade.start(() => {
        const place = history.pop();
        if (!place) return;
        locomotion.state.offset.set(place[0], place[1], place[2]);
        locomotion.applyOffset(camera.renderer);
        counters.backs++;
      });
    };

    /** Page de légende affichée, ou `null` si aucune visite n'est montrée. */
    const renderCaption = (): void => {
      const view = tourView;
      // Pas de légende tant que le saut qui la précède n'est pas appliqué : elle décrirait un autre endroit.
      if (!view || !messagesReady || xrTourBridge.isSettling()) {
        captionPanel.hide();
        if (view && messagesReady) placeCaption = true;
        if (!view) captionKey = '';
        return;
      }
      const limitKey: Record<XRLimit, string> = {
        craft: 'webxr.tour.craftSkipped',
        view: 'webxr.tour.viewSkipped',
        dive: 'webxr.tour.diveSkipped',
        place: 'webxr.tour.placeSkipped',
      };
      const notes = (view.limits ?? []).map((l) => t(limitKey[l]));
      const key = `${view.title}|${view.caption}`;
      if (key !== captionKey) {
        captionKey = key;
        captionPage = 0;
        placeCaption = true; // posée devant le visiteur à la prochaine image : ancrée au monde, pas à la tête
        captionPanel.hide();
        return;
      }
      // Le pied : limites puis geste. Le geste dit « la suite » tant qu'il reste des pages.
      const gesture = (more: boolean): string[] =>
        more
          ? [t('webxr.tour.more')]
          : view.canAdvance
            ? [t('webxr.tour.next')]
            : [];
      let pages = paginateCaption(
        view.caption,
        footerLines([...notes, ...gesture(false)])
      );
      if (pages.length > 1)
        pages = paginateCaption(
          view.caption,
          footerLines([...notes, ...gesture(true)])
        );
      captionPages = pages.length;
      captionPage = Math.min(captionPage, pages.length - 1);
      const foot = footerLines([
        ...notes,
        ...gesture(captionPage < pages.length - 1),
      ]);
      const body = pages[captionPage] ?? [];
      captionLines = foot.length ? [...body, '', ...foot] : body;
      const pageTag =
        pages.length > 1 ? `  ${captionPage + 1}/${pages.length}` : '';
      note(`shown:${view.title}|${captionPage}`);
      captionPanel.showAt(
        `${view.title}  ${view.progress}${pageTag}`,
        captionLines,
        captionPanel.mesh.position
      );
    };

    /** Tout ce qui est PROPRE à une session : remis à zéro à son début ET à sa fin. */
    const resetSessionState = (): void => {
      for (const dispose of squeezeHandles) dispose();
      squeezeHandles = [];
      for (const h of selectionHandles) h.dispose();
      selectionHandles = [];
      unsubFrame?.();
      unsubFrame = null;
      unsubTour?.();
      unsubTour = null;
      for (const controller of controllers) scene.scene.remove(controller);
      for (const reticle of reticles) scene.scene.remove(reticle.mesh);
      controllers = [];
      reticles = [];
      infoPanel.hide();
      captionPanel.hide();
      menu.hide();
      fade.cancel();
      history.clear();
      pending = null;
      inFlight = false;
      tourView = null;
      captionKey = '';
      captionLines = [];
      captionPage = 0;
      captionPages = 1;
      placeCaption = false;
      placeMenu = false;
      menuPage = 'destinations';
      cancelPendingStart?.();
      cancelPendingStart = null;
      messagesReady = false;
      xrTourBridge.onFocusRequest(null);
      xrTourBridge.setSettling(false);
      xrTourBridge.setPresenting(false);
      resetSnapTurnArming();
      locomotion.reset();
    };

    // Instantané pour les bancs de qualification, avec le paramètre seulement (jamais en usage normal).
    if (hasDebugFlag('debug-xr'))
      (window as unknown as Record<string, unknown>)['__xr'] = {
        snapshot: () => ({
          offset: locomotion.state.offset.toArray(),
          history: history.size,
          fading: fade.active,
          captionVisible: captionPanel.mesh.visible,
          menuVisible: menu.visible,
          menuPage,
          menuRows: menu.rowNames(),
          captionKey,
          captionLines,
          trace: [...trace],
          captionPage,
          settling: xrTourBridge.isSettling(),
          captionPages,
          counters: { ...counters },
          listeners: xrTourBridge.listenerCount(),
          squeezeHandles: squeezeHandles.length,
          sessionId,
          presenting: camera.renderer.xr.isPresenting,
        }),
        bodyWorld: (name: string) => {
          const body = scene.getBody(name);
          if (!body) return null;
          body.group.updateWorldMatrix(true, false);
          return body.group.getWorldPosition(new THREE.Vector3()).toArray();
        },
        /** Simule une demande de visite d'un âge donné (`epochDelta` -1 : visite close ou remplacée). */
        focus: (name: string, epochDelta: number) =>
          requestTeleport({
            body: name,
            epoch: xrTourBridge.epoch() + epochDelta,
          }),
        menuRow: (name: string) => menu.rowPosition(name)?.toArray() ?? null,
        radius: (name: string) =>
          scene.getBody(name)?.getFrameRadius(getMode()),
      };

    camera.renderer.xr.addEventListener('sessionstart', () => {
      // Une session neuve repart de zéro : rien de la précédente (écouteurs, intentions, abonnements) ne survit.
      resetSessionState();
      const mine = ++sessionId;
      xrTourBridge.setPresenting(true);
      xrTourBridge.onFocusRequest((request) => requestTeleport(request));
      // Les phrases du menu et des légendes sont hors démarrage : UN chargement, et l'abonnement à la visite
      // n'a lieu que si CETTE session est encore la courante (sinon la session close en laisserait un).
      const ready = (): void => {
        if (mine !== sessionId) return;
        messagesReady = true;
        unsubTour = xrTourBridge.subscribe((view) => {
          tourView = view;
          renderCaption();
        });
      };
      loadDeferredMessages().then(ready, (error: unknown) => {
        // Sans les phrases hors démarrage, les légendes de visite gardent leur texte propre (celui de la
        // visite) mais les pieds du panneau et le menu afficheraient des clés : dit, puis poursuivi.
        Logger.warn('[webxr] phrases hors démarrage indisponibles', error);
        ready();
      });

      // Pendant la session, renderer.xr pilote seul la pose caméra (cf. CameraSystem.update) —
      // désactiver OrbitControls évite en plus que ses écouteurs pointeur/molette interfèrent.
      camera.controls.enabled = false;

      // En tout premier : avant tout setReferenceSpace, sinon on capturerait un espace déjà décalé.
      locomotion.captureBaseSpace(camera.renderer);
      // L'entrée en VR est une coupure : le joueur arrive devant le corps que le bureau suivait (sinon, à
      // l'origine de la scène, c'est-à-dire dans le Soleil en Explo), sans fondu et sans historique.
      const startName = camera.targetName;
      if (startName) moveNear(startName, false);

      controllers = [
        camera.renderer.xr.getController(0),
        camera.renderer.xr.getController(1),
      ];
      reticles = controllers.map(() => createReticle());
      for (const controller of controllers) scene.scene.add(controller);
      for (const reticle of reticles) scene.scene.add(reticle.mesh);

      const onSelect = (name: string): void => {
        const config = catalog.get(name);
        const body = scene.getBody(name);
        if (config && body) {
          body.group.updateWorldMatrix(true, false);
          const worldPos = body.group.getWorldPosition(new THREE.Vector3());
          const radius = body.getFrameRadius(getMode());
          const lines = [
            config.realData?.radiusKm
              ? `${Math.round(config.realData.radiusKm).toLocaleString()} km`
              : '',
            config.realData?.distanceAU
              ? `${formatFixed(config.realData.distanceAU, 2)} ${t('unit.au')}`
              : '',
          ].filter(Boolean);
          infoPanel.show(bodyDisplayName(name), lines, worldPos, radius);
        }

        // Téléportation uniquement en Explo (vraie échelle = distances impraticables en vol
        // libre) ; en Éduc la gâchette ne fait que sélectionner, le vol libre suffit à se déplacer.
        if (getMode() !== 'explo' || !body) return;
        requestTeleport({ body: name });
      };
      for (const controller of controllers) {
        // Prise (grip) : de la main gauche, ferme la visite ou ouvre/ferme le menu ; sinon revient d'un cran.
        const onSqueeze = (event: unknown): void => {
          const hand = (event as { data?: XRInputSource }).data?.handedness;
          if (hand === 'left') {
            if (xrTourBridge.close()) return;
            counters.menuToggles++;
            if (menu.visible) menu.hide();
            else placeMenu = true;
            return;
          }
          goBack();
        };
        controller.addEventListener('squeezestart', onSqueeze);
        // Retiré à la fin de la session (les contrôleurs de three sont les MÊMES objets d'une session à l'autre).
        squeezeHandles.push(() =>
          controller.removeEventListener('squeezestart', onSqueeze)
        );
      }
      selectionHandles = controllers.map((controller) =>
        setupControllerSelection(
          controller,
          scene.scene,
          bodyNames,
          nav,
          onSelect,
          // Visite en attente d'un geste : la gâchette gauche est « suivant », pas une sélection.
          (c, hand) => {
            if (menu.visible) {
              const name = menu.pick(controllerRaycaster(c));
              if (name) {
                onMenuPick(name);
                return true;
              }
            }
            if (hand !== 'left' || !tourView) return false;
            // Une légende de plusieurs pages : la gâchette gauche tourne la page avant de passer à l'étape.
            if (captionPage < captionPages - 1) {
              captionPage++;
              counters.pages++;
              renderCaption();
              return true;
            }
            const advanced = xrTourBridge.next();
            if (advanced) counters.nexts++;
            return advanced;
          }
        )
      );

      lastTime = null;
      unsubFrame = animationSystem.onFrame(() => {
        if (!camera.renderer.xr.isPresenting) return;
        const session = camera.renderer.xr.getSession();
        if (!session) return;

        const now = performance.now();
        const dt =
          lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        let changed = pollSnapTurn(session, locomotion.state);
        if (getMode() === 'educ') {
          changed =
            pollMovement(session, camera.camera, locomotion.state, dt) ||
            changed;
        }
        if (changed) locomotion.applyOffset(camera.renderer);

        controllers.forEach((controller, i) => {
          reticles[i]?.update(
            aimController(controller, scene.scene, bodyNames),
            controller
          );
        });
        const head = camera.renderer.xr.getCamera();
        const headPos = head.getWorldPosition(new THREE.Vector3());
        fade.update(headPos);
        if (!fade.active && pending) {
          const next = pending;
          pending = null;
          if (stale(next)) syncSettling();
          else requestTeleport(next);
        }
        if (placeCaption && tourView && !xrTourBridge.isSettling()) {
          placeCaption = false;
          const dir = head.getWorldDirection(new THREE.Vector3());
          captionPanel.mesh.position.copy(headPos).addScaledVector(dir, 1.3);
          renderCaption();
        }
        if (placeMenu && messagesReady) {
          placeMenu = false;
          const dir = head.getWorldDirection(new THREE.Vector3());
          showMenuPage('destinations');
          menu.show(
            headPos.clone().addScaledVector(dir, 1.1),
            t('webxr.menu.title'),
            t('webxr.menu.hint')
          );
        }
        if (menu.visible) {
          let aimed: string | null = null;
          for (const c of controllers) {
            aimed = menu.pick(controllerRaycaster(c));
            if (aimed) break;
          }
          menu.highlight(aimed);
          menu.updateBillboard(camera.camera);
        }
        infoPanel.updateBillboard(camera.camera);
        captionPanel.updateBillboard(camera.camera);
      });
    });

    camera.renderer.xr.addEventListener('sessionend', () => {
      sessionId++; // les rappels tardifs de cette session (chargement des phrases) ne feront plus rien
      camera.controls.enabled = true;
      resetSessionState();
    });
  }
}
