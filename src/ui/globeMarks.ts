/**
 * DES POINTS SUR UN GLOBE, PEINTS À PLAT : ce que les séismes (`ui/quakeLayer`) et les volcans de Io (`ui/volcanoLayer`) dessinent de la même
 * façon. Seule la face tournée vers la caméra compte ; le nom choisi se pose sur un fond, devant les noms de lieux d'une autre couche.
 */
import * as THREE from 'three';
import type CelestialObject from '@/components/celestial/CelestialObject';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import {
  LabelSpace,
  overlayLabelBounds,
  standingLabels,
} from '@/core/labelSpace';
import { bodyCenter } from '@/core/surfacePick';
import {
  createInstrumentCanvas,
  type InstrumentCanvas,
} from './instrumentCanvas';
import type { DivePlace } from './placeDive';

export interface Spot {
  x: number;
  y: number;
}

/** Ce qu'une telle couche demande à la scène. */
export interface GlobeEnvironment {
  camera: THREE.PerspectiveCamera;
  target(): string | null;
  body(name: string): CelestialObject | undefined;
  onFrame(paint: () => void): void;
  /** La date de la scène, pour une couche qui la suit. */
  now?(): Date;
}

/** Ce qu'on met en face ; `over` : la fiche couvre le tiers droit d'un grand écran, la légende d'une visite le bas. */
export function freeDive(
  body: string,
  { lat, lon, frameKm }: { lat: number; lon: number; frameKm: number },
  over: 'card' | 'caption'
): DivePlace {
  const wide = window.innerWidth > 900;
  const turn = frameKm / 111;
  const shrink = Math.cos((lat * Math.PI) / 180);
  return {
    body,
    name: '',
    lat: lat - (over === 'caption' ? turn * 0.2 : wide ? 0 : -turn * 0.35),
    lon: lon + (over === 'card' && wide ? (turn * 0.45) / shrink : 0),
    diameterKm: frameKm,
    unmarked: true,
  };
}

/** Une couche qui cadre elle-même tout le globe. */
export interface FrameEnvironment extends GlobeEnvironment {
  cameraSystem: CameraSystem;
}
/**
 * TOUT LE GLOBE DANS LA PLACE LIBRE : ce que la fiche (`card`) ou la légende d'une visite (`caption`) ne recouvre pas. `reach` : ce qu'il faut
 * voir autour du centre, en rayons. À rendre ensuite par `viewWide(null)` et `setLensShift(0, 0)`.
 */
export async function frameGlobe(
  camera: CameraSystem,
  globe: CelestialObject,
  {
    over,
    direction,
    reach,
  }: { over: 'card' | 'caption'; direction: THREE.Vector3; reach: number }
): Promise<void> {
  const { innerWidth: width, innerHeight: height } = window;
  const wide = width > 900;
  const tour = document.querySelector('.stour-card');
  const right = over === 'card' && wide ? width * 0.32 : 0;
  const top = over === 'card' && !wide ? height * 0.35 : 56;
  const bottom =
    (over === 'caption' && tour?.getBoundingClientRect().top) || height - 60;
  camera.setLensShift(-right / 2, (top + bottom - height) / 2);
  // Le rayon AFFICHÉ : en Exploration, la Terre est bien plus petite.
  const radius =
    (globe.group.userData['radius'] as number | undefined) ?? globe.layerRadius;
  const free = Math.min(bottom - top, width - right) / 2;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.camera.fov) / 2);
  camera.viewWide({
    direction,
    distance: (((reach * radius) / half) * (height / 2)) / free,
  });
  await new Promise<void>((done) => camera.whenSettled(done));
}

export const HALO = 'rgba(8, 10, 18, 0.85)';

/** Posé sur le groupe d'un globe dont le sol est remplacé par celui d'un autre âge (`ui/ancientEarthLayer`) : ses lieux n'y sont plus. */
export const OTHER_AGE = 'otherAge';

/** Une carte qui couvre un globe. */
interface WholeMap {
  hide(): void;
}
let holder: WholeMap | null = null;
/** Deux cartes pleines ne se superposent pas : celle qui vient éteint l'autre, qui laissait sa légende sous une carte qui n'était plus la sienne. */
export function takeGlobe(map: WholeMap): void {
  if (holder !== map) holder?.hide();
  holder = map;
}

export interface GlobeMarks extends InstrumentCanvas {
  /** La place du dernier point demandé à `at`, dans la scène, et le centre du globe. */
  readonly ground: THREE.Vector3;
  readonly centre: THREE.Vector3;
  readonly room: LabelSpace;
  /** Commence une image autour de ce globe. */
  aim(object: CelestialObject): void;
  /** Le rayon du globe visé à l'écran, en pixels. */
  radiusPx(): number;
  /**
   * Le point du sol à l'écran ; `null` s'il est de l'autre côté du globe. De près, on voit moins loin autour d'un globe que de loin : un point
   * caché à moins de `rimDeg` du bord se pose sur le bord. `lift` : l'altitude du sol, en part du rayon
   * du globe ; sans elle, un lieu en creux disparaît quand la caméra descend sous la sphère moyenne.
   */
  at(lat: number, lon: number, rimDeg?: number, lift?: number): Spot | null;
  disc(spot: Spot, radius: number, ink: string, hollow?: boolean): void;
  plate(text: string, x: number, y: number): void;
}

export function createGlobeMarks(
  id: string,
  camera: THREE.PerspectiveCamera,
  /** Ces points appartiennent à l'autre âge, ils restent quand ceux d'aujourd'hui s'effacent. */
  ofOtherAge = false
): GlobeMarks {
  const sky = createInstrumentCanvas(id, camera);
  const { ctx } = sky;
  const room = new LabelSpace();
  standingLabels.push(room);
  const eye = new THREE.Vector3();
  const ground = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const out = new THREE.Vector3();
  const axis = new THREE.Vector3();
  let globe: CelestialObject | null = null;
  return {
    ...sky,
    begin() {
      room.reset();
      sky.begin();
    },
    ground,
    centre,
    room,
    aim(object) {
      globe = object;
      camera.getWorldPosition(eye);
      centre.copy(bodyCenter(object));
      eye.sub(centre);
    },
    radiusPx() {
      globe!.surfacePointToWorld(0, 0, ground);
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      return (
        (ground.distanceTo(centre) / eye.length() / half) *
        (window.innerHeight / 2)
      );
    },
    at(lat, lon, rimDeg = 0, lift = 0) {
      if (globe!.group.userData[OTHER_AGE] && !ofOtherAge) return null;
      globe!.surfacePointToWorld(lat, lon, ground);
      out
        .copy(ground)
        .sub(centre)
        .multiplyScalar(1 + lift);
      ground.copy(centre).add(out);
      if (out.dot(eye) > out.lengthSq()) return sky.project(ground);
      const horizon = Math.acos(Math.min(1, out.length() / eye.length()));
      if (out.angleTo(eye) > horizon + THREE.MathUtils.degToRad(rimDeg))
        return null;
      axis.crossVectors(eye, out).normalize();
      out
        .copy(eye)
        .setLength(ground.distanceTo(centre))
        .applyAxisAngle(axis, horizon);
      return sky.project(ground.copy(centre).add(out));
    },
    disc({ x, y }, radius, ink, hollow = false) {
      if (!ctx) return;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.lineWidth = hollow ? 3.5 : 1.5;
      ctx.strokeStyle = HALO;
      if (!hollow) {
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.stroke();
        return;
      }
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = ink;
      ctx.stroke();
    },
    plate(text, x, y) {
      if (!ctx) return;
      ctx.font = '600 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const half = ctx.measureText(text).width / 2 + 7;
      const { side } = overlayLabelBounds(
        window.innerWidth,
        window.innerHeight
      );
      const middle = Math.max(
        side + half,
        Math.min(window.innerWidth - side - half, x)
      );
      ctx.fillStyle = HALO;
      ctx.beginPath();
      ctx.roundRect(middle - half, y - 11, half * 2, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, middle, y);
      room.add({
        left: middle - half,
        right: middle + half,
        top: y - 11,
        bottom: y + 11,
      });
    },
  };
}
