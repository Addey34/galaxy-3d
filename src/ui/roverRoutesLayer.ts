/**
 * CE QUI A ROULÉ, VOLÉ OU MARCHÉ AILLEURS, DESSINÉ AU SOL : les routes des rovers sur Mars (lot 41), les vols d'Ingenuity et les pas des
 * astronautes sur la Lune (lot 44). Chargée à la première demande (`ui/roverRoutesToggle`), et le fichier d'un monde à sa première visite.
 *
 * UNE COUCHE D'INSTRUMENT : un canevas 2D, jamais un objet de la scène, comme les noms de la surface. Chaque point est posé au RAYON DU
 * SOL affiché, lu dans les tuiles de relief que le moteur de surface a déjà (`peekValueM`, aucun octet de plus) : le fond de Gale est
 * 4,5 km sous le niveau moyen, et une route posée à ce niveau glisserait de plus d'un kilomètre dès que la caméra n'est plus à la verticale.
 *
 * LA DATE de la scène décide de ce qui est dessiné : rien avant l'arrivée, puis la route jusqu'au jour martien en cours, ou les pas jusqu'à
 * la seconde : accélérer l'horloge fait marcher les deux hommes. Demandée par
 * la fiche ou une visite, la route se dessine d'abord en quelques secondes, de l'arrivée jusqu'à cette date ; l'horloge de la scène ne
 * bouge pas (accélérée, elle ferait tourner Mars des milliers de fois sous la caméra).
 */
import './roverRoutesLayer.css';
import * as THREE from 'three';
import type CelestialObject from '@/components/celestial/CelestialObject';
import type { HeightMeasureSource } from '@/components/surface/PlanetarySurfaceEngine';
import { convertDistanceKm } from '@/core/units';
import { formatIsoDay } from '@/core/dateText';
import {
  groundRadiusKm,
  peekValueM,
  verticalReferenceOf,
} from '@/core/heightSample';
import {
  MARKER_LABEL_HEIGHT,
  markerLabelCandidates,
  overlayLabelBounds,
  type LabelSpace,
} from '@/core/labelSpace';
import {
  decodeWalk,
  metresBetween,
  outingAt,
  walkAt,
  type MoonWalk,
  type MoonWalkFile,
} from '@/core/moonWalks';
import {
  decodeRoute,
  routeBody,
  routeFrame,
  solAt,
  stateAtSol,
  timeOfSol,
  type RouteName,
  type RoverRoute,
  type RoverRouteFile,
} from '@/core/roverRoutes';
import { referenceRadiusKm } from '@/core/surfaceGeodesy';
import { bodyCenter } from '@/core/surfacePick';
import { getLocale, intlLocale } from '@/i18n';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import type { DivePlace } from './placeDive';

export interface RoverRoutesEnvironment {
  camera: () => THREE.PerspectiveCamera;
  body: (name: string) => CelestialObject | null;
  targetName: () => string | null;
  simulationDate: () => Date;
  /** Le relief attaché par le moteur de surface, avec son corps. */
  surface: () => { body: string; source: HeightMeasureSource } | null;
  dive: (place: DivePlace) => boolean;
  /** Remet l'image au centre quand la route n'est plus ce qu'on regarde. */
  recentre: () => void;
}

/** Ce que la fiche écrit d'une route à la date de la scène ; `null` : personne n'est encore arrivé. */
export type RouteSummary = {
  day: string;
  source: { label: string; url: string };
} &
  /** `partial` : on est à la dernière position publiée, mais l'engin est allé plus loin. */
  (
    | { distance: string; sols: number; partial: boolean }
    /** `drove` : ils avaient une voiture ; `untimed` : qui n'a pas d'heures publiées pour cette sortie. */
    | { people: string; drove: boolean; untimed: string | null }
  );

export interface RoverRoutesLayer {
  setActive(on: boolean): void;
  update(space: LabelSpace | null): void;
  /** Lit le fichier du monde de cette route ; rejette s'il n'est pas venu. */
  /** Le fichier du monde où passe cette route. */
  load(name: RouteName): Promise<void>;
  /** Cadre une route et la redessine depuis l'arrivée ; faux si la caméra ne peut pas partir. */
  show(
    name: RouteName,
    replay: boolean,
    frame?: (p: DivePlace, replay: boolean) => boolean
  ): boolean;
  summary(name: RouteName): RouteSummary | null;
}

/** Le temps que met une route entière à se dessiner, ms. */
const DRAW_MS = 6000;
/** Le relief sous les points est relu à cette cadence : les tuiles s'affinent à mesure qu'on approche. */
const GROUND_MS = 700;
/** Au-delà de cette distance au centre, en rayons, une route ne fait plus que quelques pixels. */
const FAR_RADII = 1.6;
/** Sous cette longueur à l'écran, px, la route n'a pas de nom : le site d'atterrissage porte déjà le sien. */
const LABEL_FROM_PX = 24;
const DEG = Math.PI / 180;

/**
 * Le décalage qui met la route au milieu de la partie LIBRE de l'écran : sur un écran large, la fiche en couvre la droite, et la
 * provenance de l'image (ou la carte d'une visite) le bas. Sur un téléphone, la fiche repliée et la provenance laissent déjà le milieu.
 */
function freeCentre(): readonly [number, number] | undefined {
  const { innerWidth: width, innerHeight: height } = window;
  if (width <= 640) return undefined;
  const rect = (selector: string): DOMRect | null => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box && box.width > 0 && box.height > 0 ? box : null;
  };
  const right = rect('#body-info')?.left ?? width;
  let [top, bottom] = [56, height];
  // Pendant une visite, la provenance passe en haut et la carte de la visite prend le bas.
  for (const selector of ['.surface-imagery-badge', '.stour-card']) {
    const box = rect(selector);
    if (!box) continue;
    if (box.top < height / 2) top = Math.max(top, box.bottom);
    else bottom = Math.min(bottom, box.top);
  }
  // Un écran très bas : ce qui reste au-dessus est trop mince pour y tenir une route.
  if (bottom - top < height * 0.4) return [(right - width) / 2, 0];
  return [
    (right - width) / 2,
    top > 56 || bottom < height ? (top + bottom - height) / 2 : 0,
  ];
}

const dayText = (time: number): string =>
  formatIsoDay(
    new Date(time).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );

const metresText = (metres: number): string =>
  new Intl.NumberFormat(intlLocale(), {
    style: 'unit',
    unit: 'meter',
    maximumFractionDigits: 0,
  }).format(metres);

function distanceText(km: number): string {
  // Les premiers jours d'un rover se comptent en mètres.
  if (km < 1) return metresText(km * 1000);
  const { value, unit } = convertDistanceKm(km);
  return `${new Intl.NumberFormat(intlLocale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)} ${unit}`;
}

/** Où en est un tracé : ses points atteints, la position courante si elle est entre deux, et son nom. */
interface TrackState {
  points: number;
  head?: { lat: number; lon: number };
  label: string;
  /** À bord de la voiture : son trait reste, son point et son nom s'effacent. */
  aboard?: boolean;
}

/** Un tracé au sol, rover ou astronaute : ce qui change de l'un à l'autre tient dans `at`. */
interface Track {
  readonly body: string;
  readonly name: string;
  readonly latitudes: Float64Array;
  readonly longitudes: Float64Array;
  readonly colour: string;
  /** Un vol n'a pas laissé de trace au sol : trait interrompu. */
  readonly dashed?: boolean;
  /** Les points d'où aucun trait ne part : l'homme y monte en voiture. */
  readonly breaks?: ReadonlySet<number>;
  /** À la date de la scène ; `share` : pendant que le tracé se dessine, la part déjà faite. `null` : rien encore. */
  at(time: number, share: number): TrackState | null;
}

const BLUE = '#7fe3ff';
const AMBER = '#ffc06b';
const VIOLET = '#d3b0ff';
const GREEN = '#a6f08c';
/** Largeur minimale à cadrer autour d'un module lunaire, km. */
const MIN_WALK_KM = 0.1;
const MOON_RADIUS_KM = 1737.4;

function rover(route: RoverRoute): Track {
  const flies = route.name === 'Ingenuity';
  return {
    body: 'mars',
    name: route.name,
    latitudes: route.latitudes,
    longitudes: route.longitudes,
    colour: flies ? VIOLET : BLUE,
    dashed: flies,
    at(time, share) {
      let state = stateAtSol(route, solAt(route, time));
      if (!state) return null;
      if (share < 1) {
        // En DISTANCE, pas en jours : un hiver immobile ne fige pas le dessin.
        const km = state.km * share;
        const day = route.days.find((d) => d.km >= km);
        if (day) state = { points: day.end, km: day.km, sol: day.sol };
      }
      return {
        points: state.points,
        label: `${route.name} · ${distanceText(state.km)} · ${dayText(timeOfSol(route, state.sol))}`,
      };
    },
  };
}

function walker(walk: MoonWalk, mission: readonly MoonWalk[]): Track {
  const surname = walk.name.split(' ').at(-1)!;
  const first = mission.find((other) => !other.vehicle);
  return {
    body: 'moon',
    name: walk.mission,
    latitudes: walk.latitudes,
    longitudes: walk.longitudes,
    colour: walk.vehicle ? GREEN : walk.name === first!.name ? BLUE : AMBER,
    breaks: new Set(walk.aboard),
    at(time, share) {
      // Une sortie à la fois : les pas de la veille brouilleraient ceux du jour.
      if (outingAt(mission, time) !== walk.outing) return null;
      const state = walkAt(walk, time);
      if (!state) return null;
      const points = Math.max(1, Math.round(state.points * share));
      // Rentré, ou pendant le dessin : le nom et le jour. Dehors : sa distance au pied de l'échelle.
      if (state.over || share < 1)
        return { points, label: `${surname} · ${dayText(walk.times[0]!)}` };
      return {
        points,
        head: state,
        aboard: state.aboard,
        label: `${surname} · ${metresText(metresBetween(walk, state))}`,
      };
    },
  };
}

export function setupRoverRoutesLayer(
  env: RoverRoutesEnvironment
): RoverRoutesLayer {
  const rovers: RoverRoute[] = [];
  const walks: MoonWalk[] = [];
  const entries: Entry[] = [];
  const files = new Map<string, Promise<void>>();

  /** Une fois pour toutes : les trois composantes de la direction de chaque point, dans le repère du sol. */
  const prepare = (track: Track) => {
    const count = track.latitudes.length;
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    const z = new Float64Array(count);
    for (let i = 0; i < count; i += 1) {
      const [lat, lon] = [track.latitudes[i]!, track.longitudes[i]!];
      x[i] = Math.cos(lat * DEG) * Math.cos(lon * DEG);
      y[i] = Math.cos(lat * DEG) * Math.sin(lon * DEG);
      z[i] = Math.sin(lat * DEG);
    }
    return {
      track,
      x,
      y,
      z,
      /** Rayon du sol à chaque point, km ; `NaN` tant qu’il n’est pas lu. */
      ground: new Float64Array(count).fill(NaN),
      groundAt: -Infinity,
      groundOf: null as AbortSignal | null,
      /** Début du dessin animé, ou `null`. */
      drawnFrom: null as number | null,
    };
  };
  type Entry = ReturnType<typeof prepare>;

  const read = async (body: string): Promise<void> => {
    const response = await fetch(`/assets/routes/${body}.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (body === 'moon') {
      const file = (await response.json()) as MoonWalkFile;
      walks.push(...file.walks.map(decodeWalk));
      // La voiture d'abord : ceux qui marchent se dessinent par-dessus.
      for (const walk of [...walks].sort(
        (a, b) => Number(b.vehicle ?? false) - Number(a.vehicle ?? false)
      ))
        entries.push(
          prepare(
            walker(
              walk,
              walks.filter((other) => other.mission === walk.mission)
            )
          )
        );
      return;
    }
    const file = (await response.json()) as RoverRouteFile;
    rovers.push(
      ...file.routes.map((record) => decodeRoute(record, file.solMs))
    );
    entries.push(...rovers.map((route) => prepare(rover(route))));
  };
  const load = (body: string): Promise<void> => {
    let reading = files.get(body);
    if (!reading) {
      reading = read(body);
      files.set(body, reading);
      // Un fichier qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => files.delete(body));
    }
    return reading;
  };

  const canvas = document.createElement('canvas');
  canvas.id = 'rover-routes-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  let active = false;
  let inked = false;
  let moved = false;
  const recentre = (): void => {
    if (moved) env.recentre();
    moved = false;
  };

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const clear = (): void => {
    canvas.dataset['routes'] = '';
    if (!inked) return;
    inked = false;
    ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
  };

  /** Où en est le dessin : la date de la scène, ou une part du tracé pendant qu'il se fait. */
  const drawnState = (entry: Entry): TrackState | null => {
    let share = 1;
    if (entry.drawnFrom !== null) {
      share = Math.max(0, (performance.now() - entry.drawnFrom) / DRAW_MS);
      if (share >= 1) entry.drawnFrom = null;
    }
    return entry.track.at(env.simulationDate().getTime(), Math.min(1, share));
  };

  const readGround = (
    entry: Entry,
    source: HeightMeasureSource | null
  ): void => {
    const signal = source?.attachment ?? null;
    const at = performance.now();
    if (entry.groundOf === signal && at - entry.groundAt < GROUND_MS) return;
    const { latitudes, longitudes } = entry.track;
    const reference = source ? verticalReferenceOf(source.model) : null;
    for (let i = 0; i < latitudes.length; i += 1) {
      const point = {
        latitudeDeg: latitudes[i]!,
        longitudeDeg: longitudes[i]!,
      };
      const value = source
        ? peekValueM(point, source.model, source.peek)
        : null;
      entry.ground[i] =
        source && reference
          ? value === null
            ? referenceRadiusKm(
                point,
                source.model.figure.radiiKm,
                source.model.figure.renderRadiusKm
              )
            : groundRadiusKm(reference, value)
          : NaN;
    }
    entry.groundAt = at;
    entry.groundOf = signal;
  };

  const east = new THREE.Vector3();
  const north = new THREE.Vector3();
  const prime = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const point = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  function draw(space: LabelSpace | null): void {
    const body = env.targetName();
    if (!ctx || (body !== 'mars' && body !== 'moon')) return clear();
    if (!files.has(body)) void load(body).catch(() => undefined);
    const object = env.body(body);
    if (!object) return clear();
    const camera = env.camera();
    camera.updateMatrixWorld();
    const centre = bodyCenter(object);
    camera.getWorldPosition(eye);
    const equator = object.surfacePointToWorld(0, 0).distanceTo(centre);
    if (!(equator > 0) || eye.distanceTo(centre) > FAR_RADII * equator)
      return clear();
    clear();
    prime.copy(object.surfacePointToWorld(0, 0)).sub(centre).normalize();
    east.copy(object.surfacePointToWorld(0, 90)).sub(centre).normalize();
    north.copy(object.surfacePointToWorld(90, 0)).sub(centre).normalize();
    const surface = env.surface();
    const source = surface?.body === body ? surface.source : null;
    const unitsPerKm = source
      ? equator /
        referenceRadiusKm(
          { latitudeDeg: 0, longitudeDeg: 0 },
          source.model.figure.radiiKm,
          source.model.figure.renderRadiusKm
        )
      : 0;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const [width, height] = [window.innerWidth, window.innerHeight];
    const drawn: string[] = [];
    /** Les points et les noms, posés une fois tous les traits tracés : aucun trait ne barre un nom. */
    const onTop: (() => void)[] = [];
    const names: (() => void)[] = [];

    for (const entry of entries) {
      if (entry.track.body !== body) continue;
      const state = drawnState(entry);
      if (!state) continue;
      const { track, x, y, z, ground } = entry;
      const at = (i: number, dx: number, dy: number, dz: number): void => {
        const r =
          unitsPerKm && Number.isFinite(ground[i])
            ? ground[i]! * unitsPerKm
            : equator;
        point
          .copy(prime)
          .multiplyScalar(dx)
          .addScaledVector(east, dy)
          .addScaledVector(north, dz)
          .multiplyScalar(r)
          .add(centre);
      };
      const place = (i: number): void => at(i, x[i]!, y[i]!, z[i]!);
      // Tout le tracé tient dans un degré : le départ dit si ce côté est tourné vers nous. Au fond d'un creux, la caméra est sous le
      // globe moyen : on compare alors à sa propre hauteur, le sol n'est pas encore lu.
      point
        .copy(prime)
        .multiplyScalar(x[0]!)
        .addScaledVector(east, y[0]!)
        .addScaledVector(north, z[0]!);
      const eyeRadius = eye.distanceTo(centre);
      const facing =
        point.dot(eye.clone().sub(centre)) >
        Math.min(equator, eyeRadius * 0.999);
      if (!facing) continue;
      readGround(entry, source);

      ctx.beginPath();
      let [px, py] = [NaN, NaN];
      let [startX, startY] = [NaN, NaN];
      let length = 0;
      let visible = false;
      const last = state.points - 1 + (state.head ? 1 : 0);
      for (let i = 0; i <= last; i += 1) {
        if (i < state.points) place(i);
        else {
          const { lat, lon } = state.head!;
          const flat = Math.cos(lat * DEG);
          at(
            i - 1,
            flat * Math.cos(lon * DEG),
            flat * Math.sin(lon * DEG),
            Math.sin(lat * DEG)
          );
        }
        point.applyMatrix4(matrix);
        if (point.z >= 1 || point.z <= -1) {
          px = NaN;
          continue;
        }
        const sx = (point.x * 0.5 + 0.5) * width;
        const sy = (-point.y * 0.5 + 0.5) * height;
        if (i === 0) [startX, startY] = [sx, sy];
        visible ||= sx > 0 && sx < width && sy > 0 && sy < height;
        if (Number.isNaN(px) || track.breaks?.has(i - 1)) ctx.moveTo(sx, sy);
        else {
          const step = Math.hypot(sx - px, sy - py);
          // Sous un demi-pixel, le trait ne change pas : le dernier point, lui, est toujours atteint.
          if (step < 0.5 && i < last) continue;
          ctx.lineTo(sx, sy);
          length += step;
        }
        [px, py] = [sx, sy];
      }
      if (!visible) continue;
      inked = true;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.75)';
      ctx.lineWidth = 4.5;
      ctx.setLineDash(track.dashed ? [7, 6] : []);
      ctx.stroke();
      ctx.strokeStyle = track.colour;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      const [endX, endY] = [px, py];
      onTop.push(() => {
        if (!Number.isNaN(startX)) dot(startX, startY, 3, '#ffffff');
        if (!Number.isNaN(endX) && !state.aboard)
          dot(endX, endY, 5, track.colour);
      });
      drawn.push(
        `${track.name}@${Math.round(px)},${Math.round(py)}:${state.points}`
      );
      // Un homme encore au pied de l'échelle a déjà son nom : il va bouger.
      if (
        (length > LABEL_FROM_PX || state.head) &&
        !state.aboard &&
        !Number.isNaN(px)
      )
        names.push(() => label(state.label, endX, endY, space));
    }
    for (const put of [...onTop, ...names]) put();
    canvas.dataset['routes'] = drawn.join('|');
  }

  function dot(x: number, y: number, radius: number, colour: string): void {
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 10, 18, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function label(
    text: string,
    x: number,
    y: number,
    space: LabelSpace | null
  ): void {
    if (!ctx) return;
    ctx.font = '600 12px sans-serif';
    const textWidth = ctx.measureText(text).width;
    // La provenance de l'image n'est pas dans l'espace des noms : sans elle, le nom passerait dessous.
    const badge = document
      .querySelector('.surface-imagery-badge')
      ?.getBoundingClientRect();
    if (badge?.width) space?.add(badge);
    // Un nom plus large que la place à gauche ou à droite du point (téléphone) : au-dessus ou au-dessous, ramené dans l'écran.
    const half = textWidth / 2 + 12;
    const inside =
      Math.min(Math.max(x, half), window.innerWidth - half - 48) - x;
    const placed = space
      ? space.placeText(
          x,
          y,
          textWidth,
          MARKER_LABEL_HEIGHT,
          [
            ...markerLabelCandidates(textWidth),
            ...[-20, 20, -34, 34].map((dy) => [inside, dy] as const),
          ],
          overlayLabelBounds(window.innerWidth, window.innerHeight)
        )
      : null;
    if (space && !placed) return;
    if (placed?.rect) space?.add(placed.rect);
    const left = x + (placed?.dx ?? 10 + textWidth / 2) - textWidth / 2;
    const base = y + (placed?.dy ?? 0) + 4;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8, 10, 18, 0.85)';
    ctx.strokeText(text, left, base);
    ctx.fillStyle = '#e9fbff';
    ctx.fillText(text, left, base);
  }

  return {
    setActive(on) {
      active = on;
      canvas.hidden = !on;
      if (on) return;
      clear();
      recentre();
    },
    update(space) {
      if (moved && !['mars', 'moon'].includes(env.targetName() ?? ''))
        recentre();
      if (active) draw(space);
    },
    load: (name) => load(routeBody(name)),
    show(name, replay, frame = env.dive) {
      // Une visite interrompue, un autre monde choisi : rien à cadrer.
      if (env.targetName() !== routeBody(name)) return false;
      const time = env.simulationDate().getTime();
      if (replay && !prefersReducedMotion())
        for (const entry of entries)
          if (entry.track.name === name && entry.track.at(time, 1))
            entry.drawnFrom = performance.now();
      const lensShift = freeCentre();
      moved = lensShift !== undefined;
      return frame(
        {
          body: routeBody(name),
          name,
          ...frameOf(name, time),
          unmarked: true,
          ...(lensShift ? { lensShift } : {}),
        },
        !replay
      );
    },
    summary(name) {
      const time = env.simulationDate().getTime();
      const mission = walks.filter((walk) => walk.mission === name);
      if (mission.length) {
        const outing = outingAt(mission, time);
        const out = mission.filter((walk) => walk.outing === outing);
        if (!out.length) return null;
        const list = new Intl.ListFormat(intlLocale());
        const people = (of: readonly MoonWalk[]): string[] => [
          ...new Set(of.filter((w) => !w.vehicle).map((w) => w.name)),
        ];
        const here = people(out);
        const absent = people(mission).filter((who) => !here.includes(who));
        return {
          day: dayText(out[0]!.times[0]!),
          people: list.format(here),
          drove: out.some((walk) => walk.vehicle),
          untimed: absent.length ? list.format(absent) : null,
          source: out[0]!.source,
        };
      }
      const route = rovers.find((r) => r.name === name)!;
      const state = stateAtSol(route, solAt(route, time));
      if (!state) return null;
      return {
        day: dayText(timeOfSol(route, state.sol)),
        distance: distanceText(state.km),
        sols: state.sol - route.landingSol,
        partial: route.partial === true && state.sol === route.days.at(-1)!.sol,
        source: route.source,
      };
    },
  };

  /** Ce qu'il faut cadrer : la partie parcourue d'une route ; la sortie ENTIÈRE des deux hommes, la caméra n'a pas à les suivre. */
  function frameOf(
    name: RouteName,
    time: number
  ): { lat: number; lon: number; diameterKm: number } {
    const mission = walks.filter((walk) => walk.mission === name);
    if (mission.length) {
      const outing = outingAt(mission, time) ?? 1;
      const out = mission.filter((walk) => walk.outing === outing);
      const latitudes = out.flatMap((walk) => [...walk.latitudes]);
      const { lat, lon, km } = routeFrame(
        { latitudes, longitudes: out.flatMap((w) => [...w.longitudes]) },
        latitudes.length,
        MOON_RADIUS_KM,
        MIN_WALK_KM
      );
      return { lat, lon, diameterKm: km };
    }
    const route = rovers.find((r) => r.name === name)!;
    const state = stateAtSol(route, solAt(route, time));
    const { lat, lon, km } = routeFrame(route, state?.points ?? 1);
    return { lat, lon, diameterKm: km };
  }
}
