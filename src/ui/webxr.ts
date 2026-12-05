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
import { createDestinationMenu } from './webxrMenu';
import { xrTourBridge, type TourXRView } from './xrTourBridge';
import { TeleportHistory, planTeleport, samePlace } from '@/core/xrTeleport';
import { wrapLines } from '@/core/xrPanelText';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { hasDebugFlag } from '@/utils/debugFlags';
import { CAMERA_SETTINGS } from '@/config/engine';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { bodyDisplayName } from '@/i18n/bodyText';
import { t } from '@/i18n';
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
  getMode: () => 'educ' | 'explo'
): void {
  const catalog = flattenBodies(CELESTIAL_CONFIG);
  {
    const infoPanel: XRInfoPanel = createInfoPanel();
    scene.scene.add(infoPanel.mesh);

    const captionPanel: XRInfoPanel = createInfoPanel(CAPTION_PANEL);
    scene.scene.add(captionPanel.mesh);
    // Les destinations : étoile, planètes, Lune (liste du catalogue, jamais recopiée à la main).
    const menu = createDestinationMenu(
      [...catalog.entries()]
        .filter(
          ([name, c]) =>
            c.kind === 'star' || c.kind === 'planet' || name === 'moon'
        )
        .map(([name]) => ({ name, label: bodyDisplayName(name) }))
    );
    scene.scene.add(menu.mesh);
    let placeMenu = false;
    const fade = createComfortFade();
    scene.scene.add(fade.mesh);
    const history = new TeleportHistory();
    const locomotion = new PlayerLocomotionController();
    let pendingFocus: string | null = null;
    let tourView: TourXRView | null = null;
    let unsubTour: (() => void) | null = null;
    let placeCaption = false;
    let captionKey = '';
    let captionLines: string[] = [];
    let controllers: THREE.XRTargetRaySpace[] = [];
    let reticles: WebXRReticle[] = [];
    let selectionHandles: WebXRSelectionHandle[] = [];
    let unsubFrame: (() => void) | null = null;
    let lastTime: number | null = null;

    /** Place le joueur devant le corps (position lue maintenant) ; `record` garde la place quittée pour le retour. */
    const moveNear = (name: string, record: boolean): void => {
      const body = scene.getBody(name);
      if (!body) return;
      body.group.updateWorldMatrix(true, false);
      const pos = body.group.getWorldPosition(new THREE.Vector3());
      const mode = getMode();
      const viewDistance =
        body.cameraDistance?.[mode] ?? CAMERA_SETTINGS.defaultBodyDistance;
      const from = locomotion.state.offset;
      const to = planTeleport(
        [pos.x, pos.y, pos.z],
        viewDistance,
        body.getFrameRadius(mode),
        [from.x, from.y, from.z]
      );
      if (samePlace(to, [from.x, from.y, from.z])) return;
      if (record) history.push([from.x, from.y, from.z]);
      locomotion.state.offset.set(to[0], to[1], to[2]);
      locomotion.applyOffset(camera.renderer);
    };

    /**
     * Saut discret du joueur devant un corps : fondu court, arrivée à la distance de cadrage du corps (jamais
     * sous `MIN_APPROACH_RADII` rayons), position quittée gardée pour le retour. La position du corps est lue
     * AU PLUS NOIR, pas au départ : à grande vitesse du temps elle a bougé pendant le fondu.
     */
    const teleportTo = (name: string): boolean => {
      if (!scene.getBody(name)) return false;
      const started = fade.start(() => moveNear(name, true));
      if (!started) pendingFocus = name; // un fondu court est en cours : le dernier ordre passe ensuite
      return true;
    };

    const goBack = (): void => {
      const place = history.pop();
      if (!place) return;
      fade.start(() => {
        locomotion.state.offset.set(place[0], place[1], place[2]);
        locomotion.applyOffset(camera.renderer);
      });
    };

    const renderCaption = (): void => {
      const view = tourView;
      if (!view) {
        captionPanel.hide();
        captionKey = '';
        return;
      }
      const body = wrapLines(view.caption, 50).slice(0, 8);
      const foot = [
        view.craftSkipped ? t('webxr.tour.craftSkipped') : '',
        view.canAdvance ? t('webxr.tour.next') : '',
      ].filter(Boolean);
      const key = `${view.title}|${view.caption}`;
      if (key !== captionKey) {
        captionKey = key;
        placeCaption = true; // posée devant le visiteur à la prochaine image : ancrée au monde, pas à la tête
        captionPanel.hide();
        return;
      }
      captionLines = foot.length ? [...body, ...foot] : body;
      captionPanel.showAt(
        `${view.title}  ${view.progress}`,
        foot.length
          ? [...body, '', ...foot.flatMap((f) => wrapLines(f, 50))]
          : body,
        captionPanel.mesh.position
      );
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
          captionKey,
          captionLines,
          presenting: camera.renderer.xr.isPresenting,
        }),
        bodyWorld: (name: string) => {
          const body = scene.getBody(name);
          if (!body) return null;
          body.group.updateWorldMatrix(true, false);
          return body.group.getWorldPosition(new THREE.Vector3()).toArray();
        },
        menuRow: (name: string) => menu.rowPosition(name)?.toArray() ?? null,
        radius: (name: string) =>
          scene.getBody(name)?.getFrameRadius(getMode()),
      };

    camera.renderer.xr.addEventListener('sessionstart', () => {
      void loadDeferredMessages(); // le menu et les légendes lisent des phrases hors démarrage
      xrTourBridge.setPresenting(true);
      xrTourBridge.onFocusRequest((body) => void teleportTo(body));
      void loadDeferredMessages().then(() => {
        unsubTour = xrTourBridge.subscribe((view) => {
          tourView = view;
          renderCaption();
        });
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
        teleportTo(name);
      };
      for (const controller of controllers) {
        // Prise (grip) : de la main gauche, ferme la visite ; sinon revient d'un cran en arrière.
        controller.addEventListener('squeezestart', (event) => {
          const hand = (event as unknown as { data?: XRInputSource }).data
            ?.handedness;
          if (hand === 'left') {
            if (xrTourBridge.close()) return;
            if (menu.visible) menu.hide();
            else placeMenu = true;
            return;
          }
          goBack();
        });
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
                menu.hide();
                nav.selectBody(name);
                teleportTo(name);
                return true;
              }
            }
            return hand === 'left' && xrTourBridge.next();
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
        if (!fade.active && pendingFocus) {
          const next = pendingFocus;
          pendingFocus = null;
          teleportTo(next);
        }
        if (placeCaption && tourView) {
          placeCaption = false;
          const dir = head.getWorldDirection(new THREE.Vector3());
          captionPanel.mesh.position.copy(headPos).addScaledVector(dir, 1.3);
          renderCaption();
        }
        if (placeMenu) {
          placeMenu = false;
          const dir = head.getWorldDirection(new THREE.Vector3());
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
      camera.controls.enabled = true;
      unsubFrame?.();
      unsubFrame = null;
      for (const h of selectionHandles) h.dispose();
      selectionHandles = [];
      for (const controller of controllers) scene.scene.remove(controller);
      for (const reticle of reticles) scene.scene.remove(reticle.mesh);
      controllers = [];
      reticles = [];
      infoPanel.hide();
      captionPanel.hide();
      menu.hide();
      fade.cancel();
      history.clear();
      pendingFocus = null;
      tourView = null;
      captionKey = '';
      unsubTour?.();
      unsubTour = null;
      xrTourBridge.onFocusRequest(null);
      xrTourBridge.setPresenting(false);
      resetSnapTurnArming();
      locomotion.reset();
    });
  }
}
