/**
 * LA CEINTURE D'ASTÉROÏDES, DANS LA SCÈNE (lot 89) : le nuage, ce qu'on met en avant, et la vue qui l'embrasse. Le calcul est `core/beltGaps`, le
 * dessin `components/celestial/BeltCloud`.
 *
 * Partagée par la fiche du Soleil (`ui/beltBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { BeltCloud } from '@/components/celestial/BeltCloud';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  BELT_KINDS,
  beltDays,
  beltHolds,
  beltYears,
  readBelt,
  type BeltFile,
  type BeltScene,
} from '@/core/beltGaps';
import { morphedSceneRadius, scaleToScene } from '@/core/overlayScale';
import { t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  type FrameEnvironment,
  frameGlobe,
  takeGlobe,
  type GlobeMarks,
} from './globeMarks';

/** Pour la fiche, qui montre les mêmes couleurs. */
export { BELT_INKS } from '@/components/celestial/BeltCloud';

export const BELT_WORLD = 'sun';
const DATA = '/assets/belt-gaps';
const SORT_MS = 2200;

export interface BeltEnvironment extends FrameEnvironment {
  now(): Date;
  /** 0 en Éducatif, 1 en Exploration. */
  morph(): number;
  positionAU(name: string, date: Date): THREE.Vector3 | null;
}

export interface BeltLayer {
  /** Lit les comptes et les orbites, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<BeltFile>;
  show(file: BeltFile, scene: BeltScene): void;
  /** Mène la caméra où l'on voit tout ; `over` : la fiche couvre la droite ou le haut de l'écran, la légende d'une visite le bas. */
  frame(over: 'card' | 'caption'): Promise<void>;
  hide(): void;
  isShown(): boolean;
  scene(): BeltScene | null;
}

let shared: BeltLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function beltLayer(env: BeltEnvironment): BeltLayer {
  return (shared ??= create(env));
}

function create(env: BeltEnvironment): BeltLayer {
  let marks: GlobeMarks | null = null;
  let cloud: BeltCloud | null = null;
  let file: BeltFile | null = null;
  let orbits: ReturnType<typeof readBelt> | null = null;
  let reading: Promise<BeltFile> | null = null;
  let scene: BeltScene | null = null;
  let sorted = 0;
  let last = 0;
  let framed = false;
  let inked = false;
  const spot = new THREE.Vector3();
  const right = new THREE.Vector3();

  /** Écrit un mot à cette distance du Soleil (UA), dans cette direction de la scène. */
  const name = (text: string, along: THREE.Vector3, au: number): void => {
    along.normalize().multiplyScalar(au);
    const at = marks!.project(
      scaleToScene(spot, along.x, along.y, along.z, env.morph())
    );
    if (at) marks!.plate(text, at.x, at.y);
  };

  const paint = (): void => {
    const { begin, canvas, aim } = marks!;
    begin();
    inked = true;
    const date = env.now();
    const now = performance.now();
    const passed = now - last;
    last = now;
    const goal = scene!.sorted ? 1 : 0;
    const step = prefersReducedMotion() ? 1 : passed / SORT_MS;
    sorted += THREE.MathUtils.clamp(goal - sorted, -step, step);
    const holds = beltHolds(file!, date);
    cloud!.points.visible = holds;
    canvas.dataset['view'] = scene!.id;
    canvas.dataset['holds'] = String(holds);
    const px =
      (innerWidth < 600 ? 1.1 : 1.5) * (canvas.width / innerWidth || 1);
    cloud!.set(
      beltDays(file!, date),
      THREE.MathUtils.smoothstep(sorted, 0, 1),
      env.morph(),
      scene!.only ? BELT_KINDS.indexOf(scene!.only) : -1,
      px
    );
    aim(env.body(BELT_WORLD)!);
    if (!holds) {
      const [from, to] = beltYears(file!);
      const sun = marks!.project(spot.set(0, 0, 0));
      if (sun) marks!.plate(t('belt.outside', { from, to }), sun.x, sun.y + 60);
      return;
    }
    if (scene!.sorted && sorted > 0.95) {
      // Un vide par hauteur d'écran, à gauche du Soleil, loin de la fiche.
      right.setFromMatrixColumn(env.camera.matrixWorld, 0).setY(0);
      file!.gaps.forEach(({ laps, of, au }, k) =>
        name(
          t('belt.gap', { laps, of }),
          right
            .clone()
            .applyAxisAngle(
              THREE.Object3D.DEFAULT_UP,
              Math.PI + (1.5 - k) * 0.42
            ),
          au
        )
      );
    }
    if (scene!.only === 'trojan') {
      const jupiter = env.positionAU('jupiter', date);
      if (!jupiter) return;
      for (const [side, text] of [
        [1, 'belt.ahead'],
        [-1, 'belt.behind'],
      ] as const)
        name(
          t(text),
          jupiter
            .clone()
            .applyAxisAngle(THREE.Object3D.DEFAULT_UP, (side * Math.PI) / 3),
          4.2
        );
    }
  };

  env.onFrame(() => {
    if (!marks || !cloud) return;
    if (scene !== null && env.target() === BELT_WORLD) {
      paint();
      return;
    }
    cloud.points.visible = false;
    if (inked) marks.begin();
    inked = false;
  });

  const layer: BeltLayer = {
    load() {
      if (reading) return reading;
      const answer = async (part: string): Promise<Response> => {
        const got = await fetch(`${DATA}/${part}`);
        if (!got.ok) throw new Error(`ceinture : ${part}, ${got.status}`);
        return got;
      };
      reading = Promise.all([
        answer('index.json').then((got) => got.json() as Promise<BeltFile>),
        answer('orbits.bin').then((got) => got.arrayBuffer()),
        loadDeferredMessages(),
      ]).then(([read, bytes]) => {
        orbits = readBelt(bytes, read);
        return read;
      });
      // Un fichier qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted) {
      takeGlobe(layer);
      const sky = env.body(BELT_WORLD)?.group.parent;
      if (!sky || !orbits) return;
      file = next;
      // Une ceinture qu'on vient d'allumer est déjà rangée ; sinon on la voit se ranger.
      if (!scene) sorted = wanted.sorted ? 1 : 0;
      scene = wanted;
      last = performance.now();
      cloud ??= new BeltCloud(sky, orbits, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('belt-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    async frame(over) {
      const sun = env.body(BELT_WORLD);
      if (!sun || !scene) return;
      framed = true;
      const direction = env.camera.position.clone().setY(0);
      if (direction.lengthSq() === 0) direction.set(0, 0, 1);
      direction
        .normalize()
        .setY(Math.tan((scene.lat * Math.PI) / 180))
        .normalize();
      const radius =
        (sun.group.userData['radius'] as number | undefined) ?? sun.layerRadius;
      await frameGlobe(env.cameraSystem, sun, {
        over,
        direction,
        reach: morphedSceneRadius(scene.reachAu, env.morph()) / radius,
      });
    },
    hide() {
      if (scene && framed) {
        env.cameraSystem.setLensShift(0, 0);
        env.cameraSystem.viewWide(null);
        framed = false;
      }
      scene = null;
      if (cloud) cloud.points.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => scene !== null,
    scene: () => scene,
  };
  return layer;
}
