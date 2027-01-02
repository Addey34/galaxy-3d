/**
 * LA TERRE SE REMPLIT, SUR LE GLOBE (lot 80) : un point lumineux par million de personnes, étape par étape. Le calcul est `core/population`.
 *
 * Partagée par la fiche (`ui/peopleBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { PlainMapShell } from '@/components/celestial/PlainMapShell';
import {
  AROUND_KM,
  peopleAround,
  roundPeople,
  towards,
  type PeopleView,
  type PopulationFile,
} from '@/core/population';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  OTHER_AGE,
  type GlobeEnvironment,
  type GlobeMarks,
  takeGlobe,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

export const PEOPLE_WORLD = 'earth';
const DATA = '/assets/population';
const STEP_MS = 330;
/** Peu d'étapes se regardent plus lentement. */
const LEAST_MS = 6000;
const BAR_PX = 112;
const INK = '#ffd24a';
const NEW_INK = '#ffffff';
const RING_INK = '#7fe3ff';
/** Plus bas que cela, en rayons, les crédits de l'image sont à l'écran. */
const CLOSE = 0.5;

/** D'où regarder : latitude, longitude, et la largeur de la vue. */
const VIEW: Record<PeopleView, readonly [number, number, number]> = {
  world: [24, 50, 3800],
  asia: [26, 95, 3000],
  americas: [8, -84, 3600],
  nile: [27, 32, 420],
  half: [24, 104, 3600],
};

export interface PeopleLayer {
  /** Lit les points, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<PopulationFile>;
  /** Combien de gens vivaient autour d'ici, à chaque année de la grille ; lit la grille la première fois. */
  around(lat: number, lon: number): Promise<number[]>;
  /** La Terre à cette étape ; `half` : avec le cercle de la moitié de l'humanité ; `americas` : le compte dit est celui des Amériques. */
  show(
    file: PopulationFile,
    stage: number,
    options?: { half?: boolean; americas?: boolean }
  ): void;
  /** Le cercle autour d'un endroit touché. */
  mark(spot: { lat: number; lon: number } | null): void;
  seek(stage: number): void;
  /** Fait défiler les étapes, jusqu'à la dernière ou jusqu'à celle-là. */
  play(until?: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  stage(): number;
}

/** « il y a 12 000 ans », « l'an 800 », « 1950 ». */
export function yearText(year: number): string {
  if (year <= 0)
    return t('people.ago', {
      years: (2000 - year).toLocaleString(intlLocale()),
    });
  return year <= 1000 ? t('people.year', { year: String(year) }) : String(year);
}

/** « 4,5 millions », « 7,9 milliards », « 12 000 ». */
export function peopleText(people: number): string {
  const count = roundPeople(people);
  if (!count) return t('people.nobody');
  return new Intl.NumberFormat(
    intlLocale(),
    count < 1e6
      ? {}
      : {
          notation: 'compact',
          compactDisplay: 'long',
          maximumSignificantDigits: 2,
        }
  ).format(count);
}

const place = (lat: number, lon: number, diameterKm: number): DivePlace => ({
  body: PEOPLE_WORLD,
  name: '',
  lat,
  lon,
  diameterKm,
  unmarked: true,
});
export const peopleDive = (view: PeopleView): DivePlace => place(...VIEW[view]);
export const spotDive = (lat: number, lon: number): DivePlace =>
  place(lat, lon, 420);

let shared: PeopleLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function peopleLayer(env: GlobeEnvironment): PeopleLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): PeopleLayer {
  let marks: GlobeMarks | null = null;
  let ground: PlainMapShell | null = null;
  let reading: Promise<PopulationFile> | null = null;
  let counting: Promise<Uint8Array> | null = null;
  let file: PopulationFile | null = null;
  /** La direction de chaque point depuis le centre du globe. */
  let rays = new Float32Array(0);
  let shown = false;
  let half = false;
  let spot: { lat: number; lon: number } | null = null;
  let stage = 0;
  /** La lecture en cours : partie de cette étape, à cet instant, jusqu'à celle-là. */
  let playing: { from: number; at: number; until: number } | null = null;
  let region: 'world' | 'americas' = 'world';
  let inked = false;

  const advance = (): void => {
    if (!playing) return;
    const pace = Math.max(STEP_MS, LEAST_MS / (playing.until - playing.from));
    const now = playing.from + (performance.now() - playing.at) / pace;
    stage = Math.min(playing.until, Math.floor(now));
    if (stage >= playing.until) playing = null;
  };

  const origin = new THREE.Vector3();
  const axes = [0, 1, 2].map(() => new THREE.Vector3());
  const eye = new THREE.Vector3();
  const clip = new THREE.Matrix4();

  /** Huit mille points par image : le repère du globe se calcule une fois, chaque point n'est plus qu'une somme. */
  /** Rend la hauteur de l'œil au-dessus du sol, en rayons du globe. */
  const paintDots = (): number => {
    const globe = env.body(PEOPLE_WORLD)!;
    if (globe.group.userData[OTHER_AGE]) return Infinity;
    const { ctx, centre } = marks!;
    origin.copy(centre);
    for (const [k, [lat, lon]] of [
      [0, 0],
      [0, 90],
      [90, 0],
    ].entries())
      globe.surfacePointToWorld(lat!, lon!, axes[k]!).sub(origin);
    env.camera.getWorldPosition(eye).sub(origin);
    clip.multiplyMatrices(
      env.camera.projectionMatrix,
      env.camera.matrixWorldInverse
    );
    const m = clip.elements;
    const [x, y, z] = axes as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const limit = x.lengthSq();
    const radius = Math.sqrt(limit);
    const [wide, high] = [window.innerWidth / 2, window.innerHeight / 2];
    const height = eye.length() / radius - 1;
    // Cinq points doivent se voir autant que huit mille.
    const size =
      14 *
      Math.max(1, file!.totals[stage]! / 1e6) ** -0.2 *
      Math.max(1, Math.min(2.6, Math.sqrt(1.5 / height)));
    const { dots } = file!;
    for (const fresh of [false, true]) {
      ctx!.fillStyle = fresh ? NEW_INK : INK;
      for (let i = 0; i < dots.length; i += 4) {
        const [born, gone] = [dots[i + 2]!, dots[i + 3]!];
        if (born > stage || (gone >= 0 && gone <= stage)) continue;
        if ((playing !== null && born === stage && stage > 0) !== fresh)
          continue;
        const k = (i / 4) * 3;
        const [a, b, c] = [rays[k]!, rays[k + 1]!, rays[k + 2]!];
        const px = a * x.x + b * y.x + c * z.x;
        const py = a * x.y + b * y.y + c * z.y;
        const pz = a * x.z + b * y.z + c * z.z;
        if (px * eye.x + py * eye.y + pz * eye.z <= limit) continue;
        const [wx, wy, wz] = [px + origin.x, py + origin.y, pz + origin.z];
        const w = m[3]! * wx + m[7]! * wy + m[11]! * wz + m[15]!;
        if (w <= 0) continue;
        const sx =
          ((m[0]! * wx + m[4]! * wy + m[8]! * wz + m[12]!) / w + 1) * wide;
        const sy =
          (1 - (m[1]! * wx + m[5]! * wy + m[9]! * wz + m[13]!) / w) * high;
        if (size < 3.4) {
          ctx!.fillRect(sx - size / 2, sy - size / 2, size, size);
          continue;
        }
        ctx!.beginPath();
        ctx!.arc(sx, sy, size / 2, 0, Math.PI * 2);
        ctx!.fill();
      }
    }
    return height;
  };

  const ring = (
    from: { lat: number; lon: number },
    km: number,
    width: number
  ): void => {
    const { at, ctx } = marks!;
    for (const [ink, wide] of [
      ['#080a12cc', width + 3],
      [RING_INK, width],
    ] as const) {
      ctx!.beginPath();
      let before = false;
      for (let bearing = 0; bearing <= 360; bearing += 4) {
        const edge = towards(from, km, bearing);
        const here = at(edge.lat, edge.lon);
        if (here && before) ctx!.lineTo(here.x, here.y);
        else if (here) ctx!.moveTo(here.x, here.y);
        before = !!here;
      }
      ctx!.lineWidth = wide;
      ctx!.strokeStyle = ink;
      ctx!.stroke();
    }
  };

  const paint = (): void => {
    const { begin, aim, plate, centre, radiusPx, project, canvas } = marks!;
    begin();
    inked = true;
    if (!marks!.ctx) return;
    aim(env.body(PEOPLE_WORLD)!);
    const { years, totals, americas, circle } = file!;
    const year = years[stage]!;
    canvas.dataset['year'] = String(year);
    canvas.dataset['half'] = String(half);
    const height = paintDots();
    if (half && stage === years.length - 1) ring(circle, circle.km, 2.4);
    if (spot) ring(spot, AROUND_KM, 2);
    const middle = project(centre);
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    const foot = middle.y + radiusPx() + 24;
    // De tout près, l'étiquette couvrirait les crédits de l'image : la fiche dit déjà ce nombre.
    if (!card?.height && height < CLOSE) return;
    plate(
      t(region === 'americas' ? 'people.now.americas' : 'people.now', {
        when: yearText(year),
        people: peopleText((region === 'americas' ? americas : totals)[stage]!),
      }),
      middle.x,
      card?.height ? card.top - 22 : Math.min(foot, window.innerHeight - BAR_PX)
    );
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      shown && env.target() === PEOPLE_WORLD
        ? env.body(PEOPLE_WORLD)
        : undefined;
    if (ground) ground.mesh.visible = !!globe;
    if (globe) {
      ground?.setSea(globe.oceanMap());
      advance();
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const answer = async (name: string): Promise<Response> => {
    const got = await fetch(`${DATA}/${name}`);
    if (!got.ok) throw new Error(`population : ${name}, ${got.status}`);
    return got;
  };
  const load = (): Promise<PopulationFile> => {
    if (reading) return reading;
    reading = Promise.all([
      answer('index.json').then((got) => got.json() as Promise<PopulationFile>),
      loadDeferredMessages(),
    ]).then(([read]) => {
      const { dots } = read;
      rays = new Float32Array((dots.length / 4) * 3);
      for (let i = 0, k = 0; i < dots.length; i += 4, k += 3) {
        const lat = THREE.MathUtils.degToRad(dots[i]!);
        const lon = THREE.MathUtils.degToRad(dots[i + 1]!);
        rays[k] = Math.cos(lat) * Math.cos(lon);
        rays[k + 1] = Math.cos(lat) * Math.sin(lon);
        rays[k + 2] = Math.sin(lat);
      }
      return read;
    });
    // Un fichier qui n'est pas venu se redemande à la fois suivante.
    reading.catch(() => (reading = null));
    return reading;
  };

  const layer: PeopleLayer = {
    load,
    async around(lat, lon) {
      const read = await load();
      counting ??= answer('people.webp')
        .then((got) => got.blob())
        .then((blob) => greyBytes(blob, read.grid));
      counting.catch(() => (counting = null));
      const cells = await counting;
      return read.grid.years.map((_, k) =>
        peopleAround(read, cells, k, lat, lon)
      );
    },
    show(next, from, { half: circled = false, americas = false } = {}) {
      takeGlobe(layer);
      file = next;
      shown = true;
      half = circled;
      stage = from;
      region = americas ? 'americas' : 'world';
      playing = null;
      const globe = env.body(PEOPLE_WORLD);
      if (globe) {
        ground ??= new PlainMapShell(globe, DATA_OVERLAY_ORDER);
        marks ??= createGlobeMarks('people-overlay', env.camera);
        marks.canvas.hidden = false;
      }
    },
    mark(next) {
      spot = next;
    },
    seek(to) {
      stage = to;
      playing = null;
    },
    play(until = (file?.years.length ?? 1) - 1) {
      if (!file || !shown) return;
      playing = {
        from: stage >= until ? 0 : stage,
        at: performance.now(),
        until,
      };
    },
    pause() {
      playing = null;
    },
    hide() {
      shown = false;
      half = false;
      spot = null;
      playing = null;
      if (ground) ground.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    isPlaying: () => playing !== null,
    stage: () => stage,
  };
  return layer;
}
