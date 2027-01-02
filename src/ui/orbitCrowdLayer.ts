/**
 * LA FOULE AUTOUR DE LA TERRE, DANS LA SCÈNE (lot 85) : le nuage de points, le mois montré, et la vue qui l'embrasse. Le calcul est
 * `core/orbitCrowd`, le dessin `components/celestial/OrbitCrowd`.
 *
 * Partagée par la fiche (`ui/orbitCrowdBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { OrbitCrowd } from '@/components/celestial/OrbitCrowd';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import {
  crowdAt,
  FIRST_OBJECT,
  groupAt,
  sceneMonth,
  yearOf,
  type CrowdScene,
  type OrbitCrowdFile,
} from '@/core/orbitCrowd';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  takeGlobe,
  type GlobeEnvironment,
  type GlobeMarks,
} from './globeMarks';

/** Pour la fiche, qui montre les mêmes couleurs. */
export { CROWD_INKS } from '@/components/celestial/OrbitCrowd';

export const CROWD_WORLD = 'earth';
const DATA = '/assets/orbit-crowd';
/** Les objets tournent ce nombre de fois plus vite que nature : un tour de la Terre en moins d'une minute. */
export const CROWD_HASTE = 120;
/** La durée d'un défilement, selon le nombre de mois. */
const PLAY_MS = { month: 27, least: 11_000 };

export interface CrowdEnvironment extends GlobeEnvironment {
  cameraSystem: CameraSystem;
}

export interface OrbitCrowdLayer {
  /** Lit les comptes et les objets, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<OrbitCrowdFile>;
  show(file: OrbitCrowdFile, scene: CrowdScene): void;
  /** Mène la caméra où l'on voit tout ; `over` : la fiche couvre la droite ou le haut de l'écran, la légende d'une visite le bas. */
  frame(over: 'card' | 'caption'): Promise<void>;
  seek(month: number): void;
  /** Fait défiler les mois, de celui-ci jusqu'au dernier. */
  play(): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  scene(): CrowdScene | null;
  month(): number;
  /** Combien d'objets du groupe mis en avant sont là ce mois-là. */
  chosen(): number;
}

/** « janvier 2007 ». */
export function crowdMonth(file: OrbitCrowdFile, month: number): string {
  return new Date(Date.UTC(yearOf(file, month), month % 12, 1)).toLocaleString(
    intlLocale(),
    { month: 'long', year: 'numeric', timeZone: 'UTC' }
  );
}
export const crowdTotal = (file: OrbitCrowdFile, month: number): number =>
  crowdAt(file, month).reduce((sum, count) => sum + count, 0);

let shared: OrbitCrowdLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function orbitCrowdLayer(env: CrowdEnvironment): OrbitCrowdLayer {
  return (shared ??= create(env));
}

function create(env: CrowdEnvironment): OrbitCrowdLayer {
  let marks: GlobeMarks | null = null;
  let cloud: OrbitCrowd | null = null;
  let file: OrbitCrowdFile | null = null;
  let objects: Uint16Array | null = null;
  let reading: Promise<OrbitCrowdFile> | null = null;
  let scene: CrowdScene | null = null;
  let at = 0;
  let speed = 0;
  let last = 0;
  let clock = 0;
  let framed = false;
  let inked = false;
  let counted = { key: '', count: 0 };

  const chosen = (): number => {
    if (!scene?.group || !objects) return 0;
    const month = Math.round(at);
    const key = `${scene.group}|${month}`;
    if (counted.key !== key)
      counted = { key, count: groupAt(objects, scene.group, month) };
    return counted.count;
  };

  const advance = (): void => {
    const now = performance.now();
    const passed = Math.min(100, now - last);
    last = now;
    if (!prefersReducedMotion()) clock += (passed / 1000) * CROWD_HASTE;
    if (!speed) return;
    at = Math.min(file!.months - 1, at + passed * speed);
    if (at >= file!.months - 1) speed = 0;
  };

  const paint = (): void => {
    const { begin, aim, plate, ctx, canvas } = marks!;
    begin();
    inked = true;
    const month = Math.round(at);
    const total = crowdTotal(file!, month);
    canvas.dataset['month'] = String(month);
    canvas.dataset['objects'] = String(total);
    // Deux points seuls dans le ciel se perdraient : ils sont plus gros tant qu'il y en a peu. Plus fins sur un téléphone, où le globe est petit. En pixels de la carte graphique.
    const px =
      ((innerWidth < 600 ? 1.3 : 1.9) + 7 / (1 + total / 150)) *
      (canvas.width / innerWidth || 1);
    cloud!.set(at, clock, scene!.group, px);
    if (!ctx) return;
    aim(env.body(CROWD_WORLD)!);
    // En visite, juste au-dessus de la légende ; dans la fiche, le bloc le dit déjà.
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    if (card?.height)
      plate(
        t('crowd.now', {
          date: crowdMonth(file!, month),
          count: total.toLocaleString(intlLocale()),
        }),
        window.innerWidth / 2,
        card.top - 22
      );
  };

  env.onFrame(() => {
    if (!marks || !cloud) return;
    const on = scene !== null && env.target() === CROWD_WORLD;
    cloud.points.visible = on;
    if (on) {
      advance();
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const layer: OrbitCrowdLayer = {
    load() {
      if (reading) return reading;
      const answer = async (name: string): Promise<Response> => {
        const got = await fetch(`${DATA}/${name}`);
        if (!got.ok) throw new Error(`foule : ${name}, ${got.status}`);
        return got;
      };
      reading = Promise.all([
        answer('index.json').then(
          (got) => got.json() as Promise<OrbitCrowdFile>
        ),
        answer('objects.bin').then((got) => got.arrayBuffer()),
        loadDeferredMessages(),
      ]).then(([read, bytes]) => {
        objects = new Uint16Array(bytes);
        return read;
      });
      // Un fichier qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted) {
      takeGlobe(layer);
      const globe = env.body(CROWD_WORLD);
      if (!globe || !objects) return;
      file = next;
      scene = wanted;
      at = sceneMonth(next, wanted);
      speed = 0;
      last = performance.now();
      cloud ??= new OrbitCrowd(globe, objects, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('orbit-crowd-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    async frame(over) {
      const globe = env.body(CROWD_WORLD);
      if (!globe || !scene) return;
      const { innerWidth: width, innerHeight: height } = window;
      const wide = width > 900;
      const tour = document.querySelector('.stour-card');
      const right = over === 'card' && wide ? width * 0.32 : 0;
      const top = over === 'card' && !wide ? height * 0.35 : 56;
      const bottom =
        (over === 'caption' && tour?.getBoundingClientRect().top) ||
        height - 60;
      env.cameraSystem.setLensShift(-right / 2, (top + bottom - height) / 2);
      framed = true;
      // Le rayon AFFICHÉ : en Exploration, la Terre est bien plus petite.
      const radius =
        (globe.group.userData['radius'] as number | undefined) ??
        globe.layerRadius;
      const centre = globe.group.getWorldPosition(new THREE.Vector3());
      const direction = env.camera.position.clone().sub(centre).setY(0);
      if (direction.lengthSq() === 0) direction.set(0, 0, 1);
      direction
        .normalize()
        .setY(Math.tan((scene.lat * Math.PI) / 180))
        .normalize();
      const free = Math.min(bottom - top, width - right) / 2;
      const half = Math.tan(THREE.MathUtils.degToRad(env.camera.fov) / 2);
      env.cameraSystem.viewWide({
        direction,
        distance: (((scene.reach * radius) / half) * (height / 2)) / free,
      });
      await new Promise<void>((done) => env.cameraSystem.whenSettled(done));
    },
    seek(month) {
      at = month;
      speed = 0;
    },
    play() {
      if (!file || !scene) return;
      const end = file.months - 1;
      if (Math.round(at) >= end)
        at = scene.month ? sceneMonth(file, scene) : FIRST_OBJECT;
      speed = (end - at) / Math.max(PLAY_MS.least, (end - at) * PLAY_MS.month);
      last = performance.now();
    },
    pause() {
      speed = 0;
      at = Math.round(at);
    },
    hide() {
      if (scene && framed) {
        env.cameraSystem.setLensShift(0, 0);
        env.cameraSystem.viewWide(null);
        framed = false;
      }
      scene = null;
      speed = 0;
      if (cloud) cloud.points.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => scene !== null,
    isPlaying: () => speed > 0,
    scene: () => scene,
    month: () => Math.round(at),
    chosen,
  };
  return layer;
}
