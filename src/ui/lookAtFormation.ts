/**
 * TOURNER LA CAMÉRA VERS UNE FORMATION NOMMÉE : partagé par la recherche (`paletteSearch.ts`) et,
 * depuis le lot 55, par l'adresse `?place=` qu'ouvrent les pages des grands lieux. Chargé À LA
 * DEMANDE dans les deux cas : rien de ce module n'entre dans le démarrage.
 */
import * as THREE from 'three';
import {
  iauLongitudeToSceneLongitude,
  unplacedFeatures,
} from '@/core/gazetteer';
import { viewAnglesFromDirection } from '@/core/viewAngles';
import { loadFormations, matchFormation } from '@/config/placeObservations';
import { ensureWorlds, worldReady } from '@/config/worldsOnDemand';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import type { PublicAPI } from '@/SolarSystemApp';
import { clearFormationMarker, showFormationMarker } from './formationMarker';

/**
 * Numéro de la dernière demande : une réponse asynchrone (`loadFormations`, fin du vol) qui
 * n'est plus la courante ne doit ni tourner la caméra ni afficher un repère périmé.
 */
let latest = 0;

/**
 * La caméra face à une formation : la direction va du centre du corps RENDU au point de surface
 * que `surfacePointToWorld` donne (la chaîne qui oriente la texture et les noms du gazetteer),
 * appliquée une fois le vol fini, sinon le vol l'écraserait à son arrivée.
 */
export async function lookAtFormation(
  api: PublicAPI,
  body: string,
  name: string,
  onDone: () => void
): Promise<void> {
  const camera = api.cameraSystem;
  const mine = ++latest;
  clearFormationMarker();
  // Un monde qui n'est pas encore dans la scène : sa sélection aboutit d'abord (`ui/planetNav`).
  if (!worldReady(body)) {
    if (!(await ensureWorlds([body])) || mine !== latest) return;
  }
  // Identité de la cible, pas son nom : un autre corps, la vue globale ou la même cible
  // re-sélectionnée en font une autre, et la demande n'a plus lieu d'être.
  const target = camera.currentTarget;
  const [features] = await Promise.all([
    loadFormations(body),
    loadDeferredMessages(),
  ]);
  // Exact d'abord ; une adresse partagée avant 2027 porte le nom sans ses signes.
  const feature = features && matchFormation(features, name);
  const current = (): boolean =>
    mine === latest && camera.currentTarget === target && target !== null;
  if (!features || !feature || !current()) return;
  // Position non publiée : le corps est déjà la cible, on n'en désigne aucun point.
  if (unplacedFeatures(features).has(feature)) return onDone();
  camera.whenSettled(() => {
    if (!current()) return;
    const object = api.sceneSystem.getBody(body);
    const view = camera.getViewAngles();
    if (!object || !view) return;
    const centre = object.group.getWorldPosition(new THREE.Vector3());
    const point = object.surfacePointToWorld(
      feature.lat,
      iauLongitudeToSceneLongitude(feature.lon)
    );
    const angles = viewAnglesFromDirection(point.clone().sub(centre));
    if (!angles) return;
    camera.applyViewAngles(angles.azimuthDeg, angles.polarDeg, view.distance);
    publishFocus(feature.name, point, centre, camera.camera);
    showFormationMarker({
      camera,
      body,
      place: feature.name,
      target,
      onFrame: (cb) => api.animationSystem.onFrame(cb),
      point: (out) => {
        const live = api.sceneSystem.getBody(body);
        if (!live) return false;
        out.copy(
          live.surfacePointToWorld(
            feature.lat,
            iauLongitudeToSceneLongitude(feature.lon)
          )
        );
        return true;
      },
      centre: (out) => {
        const live = api.sceneSystem.getBody(body);
        if (!live) return false;
        live.group.getWorldPosition(out);
        return true;
      },
    });
    onDone();
  });
}

/**
 * OÙ TOMBE LA FORMATION À L'ÉCRAN une fois cadrée, publié sur le canvas comme les autres couches
 * d'instrument publient leurs comptes : son nom, sa distance au centre de l'image (coordonnées
 * normalisées, 0 au centre, 1 au bord) et sa face (`front` si la caméra voit sa surface).
 * `e2e/search.spec.ts` le lit : sans lui, rien ne distinguerait « la Lune » de « Tycho ».
 */
function publishFocus(
  name: string,
  point: THREE.Vector3,
  centre: THREE.Vector3,
  camera: THREE.PerspectiveCamera
): void {
  const canvas = document.querySelector('canvas');
  if (!canvas) return;
  camera.updateMatrixWorld();
  const normal = point.clone().sub(centre).normalize();
  const toCamera = camera.position.clone().sub(point).normalize();
  const projected = point.clone().project(camera);
  const offset = Math.hypot(projected.x, projected.y);
  canvas.dataset['searchFocus'] =
    `${name}|${offset.toFixed(3)}|${normal.dot(toCamera) > 0 ? 'front' : 'back'}`;
}
