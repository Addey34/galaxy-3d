/**
 * LES ROUTES DES ROVERS, DESSINÉES SUR LE SOL DE MARS (lot 41). Chargée à la première demande (`ui/roverRoutesToggle`).
 *
 * UNE COUCHE D'INSTRUMENT : un canevas 2D, jamais un objet de la scène, comme les noms de la surface. Chaque point est posé au RAYON DU
 * SOL affiché, lu dans les tuiles de relief que le moteur de surface a déjà (`peekValueM`, aucun octet de plus) : le fond de Gale est
 * 4,5 km sous le niveau moyen, et une route posée à ce niveau glisserait de plus d'un kilomètre dès que la caméra n'est plus à la verticale.
 *
 * LA DATE de la scène décide de ce qui est dessiné : rien avant l'atterrissage, puis la route jusqu'au jour martien en cours. Demandée par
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
  decodeRoute,
  ROVER_BODY,
  routeFrame,
  solAt,
  stateAtSol,
  timeOfSol,
  type RoverName,
  type RoverRoute,
  type RoverRouteFile,
  type RouteState,
} from '@/core/roverRoutes';
import { referenceRadiusKm } from '@/core/surfaceGeodesy';
import { bodyCenter } from '@/core/surfacePick';
import { getLocale, intlLocale } from '@/i18n';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import type { DivePlace } from './placeDive';

export interface RoverRoutesEnvironment {
  camera: () => THREE.PerspectiveCamera;
  body: () => CelestialObject | null;
  targetName: () => string | null;
  simulationDate: () => Date;
  /** Le relief attaché par le moteur de surface, avec son corps. */
  surface: () => { body: string; source: HeightMeasureSource } | null;
  dive: (place: DivePlace) => boolean;
  /** Remet l'image au centre quand la route n'est plus ce qu'on regarde. */
  recentre: () => void;
}

/** Ce que la fiche écrit d'une route à la date de la scène ; `null` : le rover n'est pas encore arrivé. */
export interface RouteSummary {
  day: string;
  distance: string;
  sols: number;
  source: { label: string; url: string };
}

export interface RoverRoutesLayer {
  setActive(on: boolean): void;
  update(space: LabelSpace | null): void;
  /** Cadre la route d'un rover et la redessine depuis l'arrivée ; faux si la caméra ne peut pas partir. */
  show(
    name: RoverName,
    replay: boolean,
    frame?: (p: DivePlace) => boolean
  ): boolean;
  summary(name: RoverName): RouteSummary | null;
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

const dayText = (route: RoverRoute, sol: number): string =>
  formatIsoDay(
    new Date(timeOfSol(route, sol)).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );

function distanceText(km: number): string {
  const { value, unit } = convertDistanceKm(km);
  return `${new Intl.NumberFormat(intlLocale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)} ${unit}`;
}

export async function setupRoverRoutesLayer(
  env: RoverRoutesEnvironment
): Promise<RoverRoutesLayer> {
  const response = await fetch('/assets/routes/mars.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const file = (await response.json()) as RoverRouteFile;
  const routes = file.routes.map((record) => {
    const route = decodeRoute(record, file.solMs);
    const count = route.latitudes.length;
    // Une fois pour toutes : les trois composantes de la direction de chaque point, dans le repère du sol.
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    const z = new Float64Array(count);
    for (let i = 0; i < count; i += 1) {
      const [lat, lon] = [route.latitudes[i]!, route.longitudes[i]!];
      x[i] = Math.cos(lat * DEG) * Math.cos(lon * DEG);
      y[i] = Math.cos(lat * DEG) * Math.sin(lon * DEG);
      z[i] = Math.sin(lat * DEG);
    }
    return {
      route,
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
  });
  type Entry = (typeof routes)[number];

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

  const stateNow = (route: RoverRoute): RouteState | null =>
    stateAtSol(route, solAt(route, env.simulationDate().getTime()));

  /** Où en est le dessin : la date de la scène, ou un sol intermédiaire pendant que la route se trace. */
  const drawnState = (entry: Entry): RouteState | null => {
    const now = stateNow(entry.route);
    if (!now || entry.drawnFrom === null) return now;
    const share = (performance.now() - entry.drawnFrom) / DRAW_MS;
    if (share >= 1) {
      entry.drawnFrom = null;
      return now;
    }
    // En DISTANCE, pas en jours : un hiver immobile ne fige pas le dessin.
    const km = now.km * Math.max(0, share);
    const day = entry.route.days.find((d) => d.km >= km);
    return day ? { points: day.end, km: day.km, sol: day.sol } : now;
  };

  const readGround = (
    entry: Entry,
    source: HeightMeasureSource | null
  ): void => {
    const signal = source?.attachment ?? null;
    const at = performance.now();
    if (entry.groundOf === signal && at - entry.groundAt < GROUND_MS) return;
    const { latitudes, longitudes } = entry.route;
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
    const object = env.targetName() === ROVER_BODY ? env.body() : null;
    if (!ctx || !object) return clear();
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
    const source = surface?.body === ROVER_BODY ? surface.source : null;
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

    for (const entry of routes) {
      const state = drawnState(entry);
      if (!state) continue;
      const { route, x, y, z, ground } = entry;
      const place = (i: number): void => {
        const r =
          unitsPerKm && Number.isFinite(ground[i])
            ? ground[i]! * unitsPerKm
            : equator;
        point
          .copy(prime)
          .multiplyScalar(x[i]!)
          .addScaledVector(east, y[i]!)
          .addScaledVector(north, z[i]!)
          .multiplyScalar(r)
          .add(centre);
      };
      place(0);
      // Tout le tracé tient dans un degré : le départ dit si ce côté de Mars est tourné vers nous.
      const facing = point.clone().sub(centre).dot(eye.clone().sub(point)) > 0;
      if (!facing) continue;
      readGround(entry, source);

      ctx.beginPath();
      let [px, py] = [NaN, NaN];
      let [startX, startY] = [NaN, NaN];
      let length = 0;
      let visible = false;
      for (let i = 0; i < state.points; i += 1) {
        place(i);
        point.applyMatrix4(matrix);
        if (point.z >= 1 || point.z <= -1) {
          px = NaN;
          continue;
        }
        const sx = (point.x * 0.5 + 0.5) * width;
        const sy = (-point.y * 0.5 + 0.5) * height;
        if (i === 0) [startX, startY] = [sx, sy];
        visible ||= sx > 0 && sx < width && sy > 0 && sy < height;
        if (Number.isNaN(px)) ctx.moveTo(sx, sy);
        else {
          const step = Math.hypot(sx - px, sy - py);
          // Sous un demi-pixel, le trait ne change pas : le dernier point, lui, est toujours atteint.
          if (step < 0.5 && i < state.points - 1) continue;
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
      ctx.stroke();
      ctx.strokeStyle = '#7fe3ff';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (!Number.isNaN(startX)) dot(startX, startY, 3, '#ffffff');
      if (!Number.isNaN(px)) dot(px, py, 5, '#7fe3ff');
      drawn.push(
        `${route.name}@${Math.round(px)},${Math.round(py)}:${state.points}`
      );
      if (length > LABEL_FROM_PX && !Number.isNaN(px))
        label(
          `${route.name} · ${distanceText(state.km)} · ${dayText(route, state.sol)}`,
          px,
          py,
          space
        );
    }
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
      if (moved && env.targetName() !== ROVER_BODY) recentre();
      if (active) draw(space);
    },
    show(name, replay, frame = env.dive) {
      const entry = routes.find((r) => r.route.name === name)!;
      const state = stateNow(entry.route);
      if (replay && state && !prefersReducedMotion())
        entry.drawnFrom = performance.now();
      const { lat, lon, km } = routeFrame(entry.route, state?.points ?? 1);
      const lensShift = freeCentre();
      moved = lensShift !== undefined;
      return frame({
        body: ROVER_BODY,
        name,
        lat,
        lon,
        diameterKm: km,
        unmarked: true,
        ...(lensShift ? { lensShift } : {}),
      });
    },
    summary(name) {
      const { route } = routes.find((r) => r.route.name === name)!;
      const state = stateNow(route);
      if (!state) return null;
      return {
        day: dayText(route, state.sol),
        distance: distanceText(state.km),
        sols: state.sol - route.landingSol,
        source: route.source,
      };
    },
  };
}
