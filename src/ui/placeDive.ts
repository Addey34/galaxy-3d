/**
 * LA PLONGÉE SUR UN LIEU NOMMÉ (lot 63, pas A) : un clic sur un nom de la surface fait voler la
 * caméra jusqu'à la formation et la cadre à la taille qu'on lui connaît. Le calcul de distance
 * est pur (`core/placeDive.ts`) ; ici ne vivent que l'animation et le branchement.
 *
 * Rien ne se charge ici : les tuiles de surface s'approchent d'elles-mêmes à mesure que la
 * distance baisse, et la date de la scène les pilote déjà (imagerie annuelle, couches du jour).
 * La plongée ne choisit donc aucune donnée, elle ne fait que rapprocher.
 */
import * as THREE from 'three';
import { earthNameIn } from '@/core/earthNames';
import { iauLongitudeToSceneLongitude } from '@/core/gazetteer';
import { createMarkerIntent } from '@/core/markerIntent';
import { altitudeToFrame, diveDistance } from '@/core/placeDive';
import { viewAnglesFromDirection } from '@/core/viewAngles';
import { getLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import type { SceneSystem } from '@/components/systems/SceneSystem';
import { getAnnouncer } from './announcer';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { FORMATION_MARKER_ID } from './formationMarkerId';
import type { DrawnPlace } from './gazetteerOverlay';

/** Ce dont la plongée a besoin d'un lieu : un nom dessiné en porte plus, un nom cherché moins. */
export type DivePlace = Pick<
  DrawnPlace,
  'body' | 'name' | 'lat' | 'lon' | 'diameterKm'
> & {
  /**
   * Arriver comme un avion plutôt qu'à la verticale : une fois le lieu cadré d'en haut, descendre à cette
   * altitude (km au-dessus du sol), en retrait, le regard vers le lieu. Sans effet en Éducatif, où la
   * caméra ne regarde jamais l'horizon.
   */
  arriveKm?: number;
  /** Arriver de côté d'emblée, sans passer à la verticale du lieu : pour une arrivée haute, où la hauteur du sol ne compte guère. */
  sideways?: boolean;
  /** Sans repère : le point visé n'est pas un lieu, mais le centre de ce qu'on cadre (la route d'un rover). */
  unmarked?: boolean;
  /** Décalage du centre de l'image, px : ce qu'on cadre tient dans la partie libre de l'écran. Rendu à la plongée suivante. */
  lensShift?: readonly [number, number];
};

/** Durée du vol de la dernière approche, en ms (nulle sous `prefers-reduced-motion`). */
const DIVE_DURATION_MS = 1600;

/** Plus petit que cela, on descend sous l'altitude plancher des tuiles ordinaires : un module lunaire sur une photo à 50 cm, km. */
const CLOSE_FRAME_KM = 0.5;

/** À moins de cela du lieu (degrés), le relief mesuré sous la caméra est celui du lieu. */
const NEAR_DEG = 0.5;

/** Combien de temps (ms) une plongée persistante rejoue le vol avant d'y renoncer. */
const PERSIST_MS = 60_000;

/** Cadence (ms) à laquelle une plongée persistante vérifie qu'elle est arrivée. */
const PERSIST_INTERVAL_MS = 700;

/**
 * Écart toléré entre l'ALTITUDE voulue et l'altitude obtenue, avant de dire « arrivée ». Compté sur la
 * distance au centre (jusqu'au 2026-12-30), 5 % valaient 318 km sur la Terre : la plongée sur Boston se
 * croyait arrivée à 23 km du sol pour 7 demandés.
 */
const REACHED_TOLERANCE = 1.1;

/**
 * Retrait de la caméra à l'arrivée oblique, en altitudes : à 1 km du sol, le regard relevé vers l'horizon
 * (`core/horizonTilt.ts`) touche le sol à 2,8 altitudes devant ; un peu moins met le lieu sous le centre.
 */
const ARRIVE_BACK_ALTITUDES = 2.2;

/** Durée d'affichage du repère d'une plongée, ms : le temps d'une visite guidée, pas plus. */
const MARKER_MS = 90_000;

/** Plus court chemin entre deux azimuts, en degrés. */
/**
 * Le geste de plonger, offert aux blocs de la fiche (`ui/citiesBlock`) qui n'ont pas la caméra :
 * la racine de composition le branche une fois la plongée construite, un bloc le demande.
 */
let requested: ((place: DivePlace) => boolean) | null = null;

export function registerPlaceDive(dive: (place: DivePlace) => boolean): void {
  requested = dive;
}

export function requestPlaceDive(place: DivePlace): boolean {
  return requested ? requested(place) : false;
}

export function shortestAzimuthDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

const ease = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export function setupPlaceDive(
  cameraSystem: CameraSystem,
  sceneSystem: SceneSystem,
  radiusKm: (body: string) => number | undefined,
  onFrame?: (callback: () => void) => () => void
): {
  dive: (place: DivePlace) => boolean;
  /**
   * Plonge puis REJOUE la plongée à mesure que les carreaux arrivent, jusqu'à la distance voulue :
   * les bornes d'approche suivent la finesse de l'imagerie DÉJÀ servie (voir `reached`), donc un
   * seul vol s'arrête haut. Un geste de l'utilisateur sur la scène l'interrompt, et elle renonce
   * après `PERSIST_MS` plutôt que de lutter indéfiniment.
   */
  diveUntilReached: (place: DivePlace) => boolean;
  /**
   * Plonge sur un lieu NOMMÉ, sans l'avoir sous les yeux (une visite guidée). `frameKm` remplace
   * la taille qu'on lui connaît : la Terre n'en a pas (le niveau de zoom d'un nom de Natural
   * Earth n'est pas un diamètre), et un delta se cadre à l'échelle où l'on voit ce qui change.
   */
  diveToName: (
    body: string,
    name: string,
    frameKm?: number
  ) => Promise<boolean>;
  /** Vrai tant que l'animation d'approche court : le fait qu'une visite attend. */
  isDiving: () => boolean;
  /** Vrai tant qu'une plongée persistante n'est pas au bout de son approche. */
  isApproaching: () => boolean;
  /** Renonce à l'approche persistante en cours. */
  halt: () => void;
  /**
   * La caméra est-elle arrivée à la distance voulue ? Pas toujours : ses bornes d'approche suivent
   * la finesse de l'imagerie DÉJÀ servie, qui ne s'affine qu'en approchant. La première plongée
   * s'arrête donc à 470 km là où la cible en demandait 100 ; il faut la rejouer à mesure que les
   * carreaux arrivent.
   */
  reached: () => boolean;
} {
  let frame = 0;
  /** Distance (unités de scène) de la dernière plongée lancée, `0` avant la première. */
  let wanted = 0;
  /** Rayon du sol au lieu visé, dans la même unité : l'altitude se compte de là. */
  let wantedGround = 0;
  /** L'altitude voulue est comptée depuis le sol du lieu, pas depuis le globe moyen. */
  let grounded = false;
  /** La dernière plongée a décalé l'image : la suivante la remet au centre. */
  let shifted = false;
  /**
   * L'INTENTION du repère (`core/markerIntent.ts`) : un repère dont le chargement finit APRÈS un
   * abandon (geste, Échap, autre corps) ne se pose pas, et une plongée rejouée ne le repose que
   * si le chargement a ÉCHOUÉ, jamais après un abandon.
   */
  const markerIntent = createMarkerIntent();

  /**
   * Le REPÈRE du lieu visé (`ui/formationMarker`, une couche d'instrument, jamais un mesh) : sur un
   * terrain sans détail reconnaissable, rien d'autre ne dit à l'écran quel lieu la plongée vise.
   * Il suit la pose RENDUE du corps (`surfacePointToWorld`, donc la rotation datée de la Lune et
   * de Mars), se masque derrière le limbe, et disparaît au premier geste, sur Échap, au
   * changement de cible, au remplacement par un autre lieu ou après `MARKER_MS`.
   */
  // La pose du repère DEMANDÉ en dernier, résolue quoi qu'il arrive (posé, refusé, abandonné) : une étape de
  // visite qui plonge vers un lieu ne se termine qu'une fois son repère posé (voir `diveToName`).
  let markerSettled: Promise<void> = Promise.resolve();
  const markTarget = (place: DivePlace, replay: boolean): void => {
    if (place.unmarked) {
      if (!replay) {
        markerIntent.abandon();
        // Un repère posé vient de ce module : il est donc déjà chargé.
        if (document.getElementById(FORMATION_MARKER_ID))
          void import('./formationMarker').then((m) =>
            m.clearFormationMarker()
          );
      }
      return;
    }
    const key = `${place.body}|${place.name}`;
    const mine = markerIntent.request(
      key,
      replay,
      !!document.getElementById(FORMATION_MARKER_ID)
    );
    if (mine === null) return;
    const target = cameraSystem.currentTarget;
    markerSettled = Promise.all([
      import('./formationMarker'),
      loadDeferredMessages(),
    ]).then(
      ([marker]) => {
        // Une autre demande, un abandon ou un autre corps a pris la main pendant le chargement.
        if (cameraSystem.currentTarget !== target) {
          // Seule la tentative COURANTE peut abandonner : une réponse obsolète (autre cible, demande
          // déjà remplacée) ne doit pas annuler l'intention qui l'a remplacée.
          if (markerIntent.isCurrent(mine)) markerIntent.abandon();
          return;
        }
        if (!markerIntent.resolved(mine)) return;
        const lon = iauLongitudeToSceneLongitude(place.lon);
        marker.showFormationMarker({
          camera: cameraSystem,
          body: place.body,
          place: place.name,
          target,
          hint: null,
          onFrame,
          announce: false,
          lifetimeMs: MARKER_MS,
          point: (out) => {
            const live = sceneSystem.getBody(place.body);
            if (!live) return false;
            out.copy(live.surfacePointToWorld(place.lat, lon));
            return true;
          },
          centre: (out) => {
            const live = sceneSystem.getBody(place.body);
            if (!live) return false;
            live.group.getWorldPosition(out);
            return true;
          },
        });
      },
      () => markerIntent.rejected(mine)
    );
  };

  const cancel = (): void => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  // Un geste de l'utilisateur reprend la main : la plongée ne lutte pas contre lui.
  const canvas = cameraSystem.renderer.domElement;
  const abandon = (): void => {
    cancel();
    markerIntent.abandon();
  };
  canvas.addEventListener('pointerdown', abandon);
  canvas.addEventListener('wheel', abandon, { passive: true });
  // Échap abandonne le repère demandé, même si son module n'est pas encore arrivé (le gestionnaire
  // du repère n'existe qu'une fois posé). Ni la plongée ni sa persistance ne sont touchées, et
  // l'événement n'est ni retenu ni arrêté : les autres usages d'Échap (fiches, visites) restent.
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') markerIntent.abandon();
    },
    true
  );

  const dive = (place: DivePlace, replay = false, oblique = false): boolean => {
    const object = sceneSystem.getBody(place.body);
    const km = radiusKm(place.body);
    const sceneRadius =
      (object?.group.userData['radius'] as number | undefined) ?? 0;
    if (!object || !km || sceneRadius <= 0) return false;
    // Un vol de corps en cours (sélection) écraserait la pose : on n'ajoute rien par-dessus.
    if (cameraSystem.isFlying) return false;

    const view = cameraSystem.getViewAngles();
    if (!view) return false;
    // Relu à CHAQUE image du vol : le sol tourne pendant qu'on descend (240 m par seconde à l'équateur de Mars), et une cible figée au
    // départ laissait le lieu hors du cadre à l'arrivée d'une plongée serrée.
    const placePoint = () =>
      object
        .surfacePointToWorld(place.lat, iauLongitudeToSceneLongitude(place.lon))
        .clone();
    const camera = cameraSystem.camera;
    const altitude =
      oblique && place.arriveKm
        ? place.arriveKm
        : altitudeToFrame(place.diameterKm, camera.fov, camera.aspect);
    const aim = () => {
      const out = placePoint()
        .sub(object.group.getWorldPosition(new THREE.Vector3()))
        .normalize();
      if (oblique) {
        // Le haut de l'image sera le nord du monde (`CameraSystem._turnNorthUp`), projeté sur le sol : on recule à l'opposé.
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
          object.getSpinQuaternion(new THREE.Quaternion())
        );
        up.addScaledVector(out, -up.dot(out));
        out.addScaledVector(
          up.normalize(),
          (-ARRIVE_BACK_ALTITUDES * altitude) / km
        );
      }
      return viewAnglesFromDirection(out);
    };
    const target = aim();
    if (!target) return false;

    // L'altitude se compte depuis le SOL du lieu, pas depuis la sphère moyenne : l'ellipsoïde passe
    // 4,7 km plus bas à Vienne. Le relief mesuré n'est connu que sous la caméra, donc au rejeu.
    const figure = object.figureRatioToward(placePoint());
    // La caméra est-elle déjà au-dessus du lieu ? Alors le sol mesuré sous elle est le bon.
    const near =
      Math.abs(shortestAzimuthDelta(view.azimuthDeg, target.azimuthDeg)) <
        NEAR_DEG && Math.abs(view.polarDeg - target.polarDeg) < NEAR_DEG;
    const ground = near
      ? object.getClearanceRadius('explo', placePoint()) /
        object.getFrameRadius('explo')
      : figure;
    const distance = diveDistance(
      sceneRadius * ground,
      km * ground,
      altitude,
      oblique || place.diameterKm < CLOSE_FRAME_KM ? 0 : undefined
    );
    if (!(distance > 0)) return false;

    // Une plongée rejouée ne change pas d'intention : elle ne doit pas invalider le repère en attente.
    if (!replay) {
      cancel();
      if (shifted || place.lensShift)
        cameraSystem.setLensShift(...(place.lensShift ?? ([0, 0] as const)));
      shifted = place.lensShift !== undefined;
    }
    wanted = distance;
    wantedGround = sceneRadius * ground;
    grounded = near;
    // Le lieu visé reste au centre : sans cela le relevé vers l'horizon le rejette sous l'écran. À
    // l'arrivée oblique, c'est ce relevé qu'on veut.
    if (oblique) cameraSystem.releaseLevelView();
    else cameraSystem.holdLevelView();
    cameraSystem.readMap();
    // Les noms sont sur un canevas : sans cette annonce, la plongée serait muette pour un
    // lecteur d'écran, qui n'a de toute façon aucun moyen de cliquer un nom. Une seule fois : un rejeu
    // n'apprend rien.
    if (!replay)
      getAnnouncer().announce(
        t('a11y.placeDive', {
          place: place.name,
          body: bodyDisplayName(place.body),
        }),
        'place-dive'
      );
    const publish = (): void => {
      canvas.dataset['placeDive'] = `${place.name}|${distance.toFixed(4)}`;
    };
    if (prefersReducedMotion()) {
      cameraSystem.applyViewAngles(
        target.azimuthDeg,
        target.polarDeg,
        distance
      );
      publish();
      markTarget(place, replay);
      return true;
    }

    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / DIVE_DURATION_MS);
      const k = ease(t);
      const live = aim() ?? target;
      cameraSystem.applyViewAngles(
        view.azimuthDeg +
          shortestAzimuthDelta(view.azimuthDeg, live.azimuthDeg) * k,
        view.polarDeg + (live.polarDeg - view.polarDeg) * k,
        // Distance interpolée en LOG : l'approche garde la même vitesse apparente, un
        // interpolateur linéaire resterait lent puis plongerait d'un coup.
        view.distance * (distance / view.distance) ** k
      );
      if (t < 1) frame = requestAnimationFrame(step);
      else {
        frame = 0;
        publish();
      }
    };
    frame = requestAnimationFrame(step);
    markTarget(place, replay);
    return true;
  };

  const diveToName = async (
    body: string,
    name: string,
    frameKm?: number
  ): Promise<boolean> => {
    // À la demande : `placeObservations` n'entre pas dans le démarrage (`NON_BOOT_CHUNKS`), et
    // seule une visite guidée passe ici.
    const { loadFormations } = await import('@/config/placeObservations');
    const feature = (await loadFormations(body))?.find((f) => f.name === name);
    if (!feature) return false;
    const started = dive({
      body,
      // Le repère parle la langue de l'interface : une visite nomme « Luxor », un Français lit « Louxor ».
      name: earthNameIn(feature, getLocale()),
      lat: feature.lat,
      lon: feature.lon,
      diameterKm: frameKm ?? feature.diameterKm,
    });
    // Le repère se pose par un import asynchrone. Sans cette attente, une visite passait à la légende du
    // nouveau lieu pendant que le repère nommait ENCORE l'ancien : sous `prefers-reduced-motion` la plongée
    // est instantanée, et sur une machine chargée le repère arrivait 1,1 à 1,6 s plus tard (mesuré, e2e
    // `tourApollo.spec.ts:151` vert seulement au réessai ; GAL-ENGINE-CAPACITY-002).
    if (started) await markerSettled;
    return started;
  };

  const reached = (): boolean => {
    const view = cameraSystem.getViewAngles();
    // Visée de loin, l'altitude a été comptée depuis le globe moyen : le rejeu la compte depuis le sol.
    return (
      grounded &&
      wanted > 0 &&
      !!view &&
      view.distance - wantedGround <=
        (wanted - wantedGround) * REACHED_TOLERANCE
    );
  };

  let persistTimer: number | null = null;
  let halted = false;
  const halt = (): void => {
    halted = true;
    if (persistTimer !== null) window.clearInterval(persistTimer);
    persistTimer = null;
  };
  canvas.addEventListener('pointerdown', halt);
  canvas.addEventListener('wheel', halt, { passive: true });

  const diveUntilReached = (place: DivePlace): boolean => {
    if (persistTimer !== null) window.clearInterval(persistTimer);
    persistTimer = null;
    let oblique = !!place.sideways && cameraSystem.looksAtHorizon;
    if (!dive(place, false, oblique)) return false;
    halted = false;
    const startedAt = performance.now();
    const followed = cameraSystem.currentTarget;
    persistTimer = window.setInterval(() => {
      if (
        halted ||
        performance.now() - startedAt > PERSIST_MS ||
        cameraSystem.currentTarget !== followed
      ) {
        halt();
        return;
      }
      // Encore en vol : on laisse finir. Sinon on rejoue, la borne d'approche a pu descendre.
      if (frame !== 0) return;
      if (reached()) {
        if (oblique || !place.arriveKm || !cameraSystem.looksAtHorizon) {
          halt();
          return;
        }
        oblique = true;
      }
      dive(place, true, oblique);
    }, PERSIST_INTERVAL_MS);
    return true;
  };

  return {
    // Une nouvelle plongée remplace l'approche en cours, qui rejouerait sinon l'ancien lieu.
    dive: (place) => {
      halt();
      return dive(place);
    },
    diveUntilReached,
    diveToName,
    isDiving: () => frame !== 0,
    isApproaching: () => persistTimer !== null,
    halt,
    reached,
  };
}
