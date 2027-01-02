/**
 * UNE GOUTTE DE PLUIE JUSQU'À LA MER, SUR LE GLOBE (lot 81) : la carte des bassins, et le voyage des gouttes qu'on laisse tomber. Le calcul est
 * `core/rivers`.
 *
 * Partagée par la fiche (`ui/rainBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  RIVER_MAP_LIFT,
  RiverMapShell,
} from '@/components/celestial/RiverMapShell';
import {
  RiverGrid,
  type RainPath,
  type RainPlaceId,
  type RiverFile,
} from '@/core/rivers';
import { getLocale } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
  takeGlobe,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

/** Pour la fiche, qui montre les mêmes couleurs sans emporter la coque avec elle. */
export { OCEAN_INKS } from '@/components/celestial/RiverMapShell';

export const RAIN_WORLD = 'earth';
const DATA = '/assets/rivers';
/** Une couleur par goutte : quatre au plus tombent ensemble. */
export const DROP_INKS = ['#ffffff', '#ffd24a', '#ff9d7a', '#a6f2b4'] as const;
/** Les images se relisent par bandes : un téléphone refuse un canevas trop grand. */
const BANDS = 4;
/** Le plus long voyage tient entre ces deux durées, en ms. */
const [SHORTEST_MS, LONGEST_MS] = [5000, 10_000];
/** Un fleuve plus court que cela ne porte pas son nom sur le globe. */
const NAMED_KM = 250;
const WORLD_KM = 3600;

export interface RainLayer {
  /** Lit la grille, une seule fois ; rejette si elle n'est pas venue. */
  load(): Promise<RiverGrid>;
  /** La carte des bassins, et ces gouttes qui partent ; une goutte tombée en mer n'a pas de chemin. */
  show(rivers: RiverGrid, drops?: readonly (readonly [number, number])[]): void;
  /** Refait partir les mêmes gouttes. */
  replay(): void;
  hide(): void;
  isShown(): boolean;
  paths(): readonly RainPath[];
}

/** Un nom du fichier dans la langue de l'interface. */
export function nameIn(
  { languages }: RiverFile,
  names: readonly (string | number)[]
): string {
  const all = names.slice(-languages.length);
  return String(all[languages.indexOf(getLocale())] ?? all[0]);
}
export const rainDrops = (
  { file }: RiverGrid,
  id: RainPlaceId
): readonly (readonly [number, number])[] =>
  file.places.find((place) => place.id === id)!.drops;

const place = (lat: number, lon: number, diameterKm: number): DivePlace => ({
  body: RAIN_WORLD,
  name: '',
  lat,
  lon,
  diameterKm,
  unmarked: true,
});
/**
 * La vue qui contient tous les chemins ; sans chemin, le globe, du côté où les cinq couleurs se voient. `over` : ce qui couvre une part de
 * l'écran, la légende d'une visite (le bas) ou la fiche (à droite sur un ordinateur, en haut sur un téléphone).
 */
export function rainDive(
  paths: readonly RainPath[],
  over: 'caption' | 'card'
): DivePlace {
  const wide = window.innerWidth > 900;
  const points = paths.flatMap((path) => path.points);
  if (!points.length) return place(28, wide ? 80 : 68, WORLD_KM);
  const [, first] = points[0]!;
  const lats = points.map(([lat]) => lat);
  const lons = points.map(([, lon]) => ((lon - first + 540) % 360) - 180);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  const shrink = Math.cos(THREE.MathUtils.degToRad((south + north) / 2));
  const size = Math.max(
    (north - south) * 111 * (wide ? 0.95 : 0.72),
    (east - west) * 111 * shrink * (wide ? 0.62 : 0.85)
  );
  const down = over === 'caption' ? -0.28 : wide ? 0 : 0.45;
  const aside = over === 'card' && wide ? 0.5 : 0;
  const diameterKm = Math.min(WORLD_KM, Math.max(260, size));
  return place(
    (south + north) / 2 + (diameterKm / 111) * down,
    first + (west + east) / 2 + ((diameterKm / 111) * aside) / shrink,
    diameterKm
  );
}

let shared: RainLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function rainLayer(env: GlobeEnvironment): RainLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): RainLayer {
  let marks: GlobeMarks | null = null;
  let map: RiverMapShell | null = null;
  let reading: Promise<RiverGrid> | null = null;
  let rivers: RiverGrid | null = null;
  let paths: RainPath[] = [];
  let shown = false;
  let since = 0;
  let inked = false;
  const eye = new THREE.Vector3();

  /** Les kilomètres que chaque goutte a déjà faits. */
  const travelled = (): number => {
    const longest = Math.max(...paths.map(({ km }) => km.at(-1)!), 1);
    const pace =
      Math.min(LONGEST_MS, Math.max(SHORTEST_MS, longest * 2)) / longest;
    return (performance.now() - since) / pace;
  };

  const paintPath = (path: RainPath, ink: string, done: number): void => {
    const { at, ctx, disc } = marks!;
    const { points, km } = path;
    const here: Spot[] = [];
    let last: Spot | null = null;
    for (const [k, [lat, lon]] of points.entries()) {
      if (km[k]! > done) {
        // Entre deux carrés, la goutte glisse au lieu de sauter.
        const part = (done - km[k - 1]!) / (km[k]! - km[k - 1]!);
        const [a, b] = points[k - 1]!;
        const turn = ((lon - b + 540) % 360) - 180;
        last = at(a + part * (lat - a), b + part * turn, 0, RIVER_MAP_LIFT);
        if (last) here.push(last);
        break;
      }
      last = at(lat, lon, 0, RIVER_MAP_LIFT);
      if (last) here.push(last);
    }
    for (const [colour, width] of [
      ['#080a12cc', 6],
      [ink, 3],
    ] as const) {
      ctx!.beginPath();
      // Par le milieu de chaque trait : la grille a des angles, une rivière n'en a pas.
      here.forEach(({ x, y }, k) => {
        const after = here[k + 1];
        if (!k) ctx!.moveTo(x, y);
        else if (after)
          ctx!.quadraticCurveTo(x, y, (x + after.x) / 2, (y + after.y) / 2);
        else ctx!.lineTo(x, y);
      });
      ctx!.lineJoin = ctx!.lineCap = 'round';
      ctx!.lineWidth = width;
      ctx!.strokeStyle = colour;
      ctx!.stroke();
    }
    const start = at(...points[0]!, 0, RIVER_MAP_LIFT);
    if (start) disc(start, 5, ink, true);
    if (last) disc(last, 5.5, ink);
  };

  /** Le nom d'un fleuve, au milieu de ce qui en est parcouru ; celui de la mer, à l'arrivée. */
  const nameAll = (done: number): void => {
    const { at, ctx, plate, room } = marks!;
    const { file } = rivers!;
    const write = (
      text: string,
      [lat, lon]: readonly [number, number],
      under: number
    ): void => {
      const spot = at(lat, lon, 0, RIVER_MAP_LIFT);
      if (!spot) return;
      ctx!.font = '600 13px sans-serif';
      const half = ctx!.measureText(text).width / 2 + 7;
      const y = spot.y + under;
      if (
        room.collides({
          left: spot.x - half,
          right: spot.x + half,
          top: y - 11,
          bottom: y + 11,
        })
      )
        return;
      plate(text, spot.x, y);
    };
    for (const { points, km, sea } of paths)
      if (km.at(-1)! <= done && sea !== null)
        write(nameIn(file, file.seas[sea]!), points.at(-1)!, 20);
    const written = new Set<number>();
    for (const { points, km, rivers: way } of paths)
      way.forEach(({ river, from }, k) => {
        const to = (way[k + 1]?.from ?? points.length) - 1;
        const end = Math.min(done, km[to]!);
        if (end - km[from]! < NAMED_KM && paths.length > 1) return;
        if (end <= km[from]! || written.has(river)) return;
        if (km[to]! - km[from]! < NAMED_KM / 4) return;
        written.add(river);
        const half = (km[from]! + km[to]!) / 2;
        if (half > done) return;
        const middle = km.findIndex((one) => one >= half);
        write(nameIn(file, file.rivers[river]!), points[middle]!, -18);
      });
  };

  const paint = (): void => {
    const globe = env.body(RAIN_WORLD)!;
    marks!.begin();
    inked = true;
    if (!marks!.ctx) return;
    marks!.aim(globe);
    // De loin, seuls les plus grands fleuves ; de près, ceux d'une région.
    env.camera.getWorldPosition(eye).sub(marks!.centre);
    globe.surfacePointToWorld(0, 0, marks!.ground).sub(marks!.centre);
    const height = eye.length() / marks!.ground.length() - 1;
    map?.setLeast(
      Math.min(60_000, Math.max(rivers!.file.bigKm2, 30_000 * height))
    );
    const done = travelled();
    const canvas = marks!.canvas;
    canvas.dataset['drops'] = String(paths.length);
    canvas.dataset['arrived'] = String(
      paths.filter(({ km }) => km.at(-1)! <= done).length
    );
    paths.forEach((path, k) =>
      paintPath(path, DROP_INKS[k % DROP_INKS.length]!, done)
    );
    nameAll(done);
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      shown && env.target() === RAIN_WORLD ? env.body(RAIN_WORLD) : undefined;
    if (map) map.mesh.visible = !!globe;
    if (globe) {
      map?.setSea(globe.oceanMap());
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const answer = async (name: string): Promise<Response> => {
    const got = await fetch(`${DATA}/${name}`);
    if (!got.ok) throw new Error(`fleuves : ${name}, ${got.status}`);
    return got;
  };
  const load = (): Promise<RiverGrid> => {
    if (reading) return reading;
    const image = (name: string): Promise<Blob> =>
      answer(name).then((got) => got.blob());
    reading = Promise.all([
      answer('index.json').then((got) => got.json() as Promise<RiverFile>),
      image('flow.webp'),
      image('bed.webp'),
      loadDeferredMessages(),
    ]).then(async ([file, flow, bed]) => {
      const { columns, rows, means } = file.grid;
      const read = (blob: Blob, mean: number): Promise<Uint8Array> =>
        greyBytes(blob, { columns, rows: rows / BANDS, count: BANDS, mean });
      return (rivers = new RiverGrid(
        file,
        await read(flow, means[0]),
        await read(bed, means[1])
      ));
    });
    // Un fichier qui n'est pas venu se redemande à la fois suivante.
    reading.catch(() => (reading = null));
    return reading;
  };

  const layer: RainLayer = {
    load,
    show(grid, drops = []) {
      takeGlobe(layer);
      shown = true;
      paths = drops.flatMap(([lat, lon]) => grid.follow(lat, lon) ?? []);
      since = performance.now();
      const globe = env.body(RAIN_WORLD);
      if (!globe) return;
      map ??= new RiverMapShell(globe, grid, DATA_OVERLAY_ORDER);
      map.light(paths.map(({ end }) => end));
      marks ??= createGlobeMarks('rain-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    replay() {
      since = performance.now();
    },
    hide() {
      shown = false;
      paths = [];
      if (map) map.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    paths: () => paths,
  };
  return layer;
}
