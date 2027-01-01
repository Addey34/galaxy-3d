/**
 * LES TREMBLEMENTS SUR LE GLOBE DE LA LUNE ET DE MARS (lot 54). Couche d'instrument 2D : des points, jamais un objet de la scène.
 *
 * Un foyer profond est dessiné À SA PROFONDEUR, vu à travers le sol : un trait descend de la surface jusqu'à lui, et tourner autour du
 * globe montre où il est. Seule la face tournée vers nous est dessinée. Un lieu corrigé par une photo garde son ancienne place en rond
 * vide : c'est l'erreur de l'instrument, à l'échelle.
 *
 * Partagée par la fiche (`ui/quakesBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { landingSitesOf } from '@/config/landingSites';
import {
  placedQuakes,
  quakeDotPx,
  type PlacedQuake,
  type QuakeFile,
  type QuakeKind,
} from '@/core/quakes';
import { bodyCenter } from '@/core/surfacePick';
import { LabelSpace, overlayLabelBounds } from '@/core/labelSpace';
import type CelestialObject from '@/components/celestial/CelestialObject';
import { formatIsoDay } from '@/core/dateText';
import { convertDistanceKm } from '@/core/units';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import Logger from '@/utils/Logger';
import type { DivePlace } from './placeDive';
import {
  createInstrumentCanvas,
  type InstrumentCanvas,
  type OverlayText,
} from './instrumentCanvas';

export type QuakeWorld = 'moon' | 'mars';
export const isQuakeWorld = (name: string | null): name is QuakeWorld =>
  name === 'moon' || name === 'mars';

export interface QuakeEnvironment {
  camera: THREE.PerspectiveCamera;
  target(): string | null;
  body(name: string): CelestialObject | undefined;
  onFrame(paint: () => void): void;
}

export interface QuakeLayer {
  /** Lit le relevé d'un monde, une seule fois ; rejette s'il n'est pas venu. */
  load(world: QuakeWorld): Promise<QuakeFile>;
  /** Où plonger pour voir cette secousse ; rien si le relevé ne la porte pas. */
  locate(world: QuakeWorld, id: string): Promise<DivePlace | null>;
  /** Allume la couche sur cette secousse et dit où plonger ; rien si l'appelant est parti entre-temps ou si le relevé n'est pas venu. */
  open(
    world: QuakeWorld,
    id: string,
    wanted: () => boolean
  ): Promise<DivePlace | null>;
  /** Allume la couche, et entoure cette secousse si elle est nommée. */
  show(world: QuakeWorld, picked?: string | null): void;
  hide(): void;
  isShown(): boolean;
}

const INK: Record<QuakeKind, string> = {
  nest: '#c9a6ff',
  shallow: '#ffb65c',
  quake: '#ffb65c',
  impact: '#8fe6ff',
  crash: '#ffffff',
};
const STATION = '#a6f08c';
const HALO = 'rgba(8, 10, 18, 0.85)';
/** Les instruments qui ont écouté : ceux d'Apollo 11 à 16, et InSight. */
const STATIONS: Record<QuakeWorld, readonly string[]> = {
  moon: ['Apollo 11', 'Apollo 12', 'Apollo 14', 'Apollo 15', 'Apollo 16'],
  mars: ['InSight'],
};
const RADIUS_KM: Record<QuakeWorld, number> = { moon: 1737.4, mars: 3389.5 };

/** Ce qu'on cadre autour d'une secousse, km : assez large pour garder le bord du globe, et la profondeur des foyers. */
const FRAME_KM: Record<QuakeWorld, number> = {
  moon: 2200,
  mars: 4200,
};

export const quakeDay = (iso: string): string =>
  formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());
export const quakeKm = (km: number): string => {
  const { value, unit } = convertDistanceKm(km);
  return `${Math.round(value).toLocaleString(intlLocale())}\u00a0${unit}`;
};
export const quakeSize = (magnitude: number): string =>
  magnitude.toLocaleString(intlLocale(), { minimumFractionDigits: 1 });

/** Le nom d'une secousse, sur le globe et dans la liste de la fiche. */
export function quakeName(quake: PlacedQuake): string {
  if (quake.kind === 'nest')
    return t('quakes.name.nest', {
      id: quake.id,
      depth: quakeKm(quake.depthKm!),
    });
  const day = quakeDay(quake.at!);
  if (quake.kind === 'crash') return `${quake.id}, ${day}`;
  return quake.magnitude === undefined
    ? day
    : t('quakes.name.sized', { day, magnitude: quakeSize(quake.magnitude) });
}

let shared: QuakeLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function quakeLayer(env: QuakeEnvironment): QuakeLayer {
  return (shared ??= create(env));
}

function create(env: QuakeEnvironment): QuakeLayer {
  // La toile naît à la première secousse montrée : lire une fiche, ou celle d'un monde sans séisme, n'en pose aucune.
  let sky: InstrumentCanvas | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  const files = new Map<QuakeWorld, Promise<QuakeFile>>();
  const placed = new Map<QuakeWorld, readonly PlacedQuake[]>();
  let world: QuakeWorld | null = null;
  let picked: string | null = null;
  let inked = false;

  const load = (of: QuakeWorld): Promise<QuakeFile> => {
    let reading = files.get(of);
    if (!reading) {
      reading = Promise.all([
        fetch(`/assets/quakes/${of}.json`),
        loadDeferredMessages(),
      ]).then(async ([answer]) => {
        if (!answer.ok) throw new Error(`quakes/${of}.json : ${answer.status}`);
        const file = (await answer.json()) as QuakeFile;
        placed.set(of, placedQuakes(file));
        return file;
      });
      files.set(of, reading);
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => files.delete(of));
    }
    return reading;
  };

  const room = new LabelSpace();
  /** Le nom de la secousse choisie, sur un fond : il passe devant les noms de lieux, peints par une autre couche. */
  const plate = (text: string, x: number, y: number): void => {
    if (!ctx) return;
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2 + 7;
    const { side } = overlayLabelBounds(window.innerWidth, window.innerHeight);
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
  };

  const eye = new THREE.Vector3();
  const ground = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const out = new THREE.Vector3();

  const disc = (
    { x, y }: { x: number; y: number },
    radius: number,
    ink: string,
    hollow = false
  ): void => {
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
  };
  const line = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    ink: string,
    width: number,
    dash: number[] = []
  ): void => {
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const cross = ({ x, y }: { x: number; y: number }, ink: string): void => {
    for (const [colour, width] of [
      [HALO, 4.5],
      [ink, 2],
    ] as const) {
      line({ x: x - 4, y: y - 4 }, { x: x + 4, y: y + 4 }, colour, width);
      line({ x: x - 4, y: y + 4 }, { x: x + 4, y: y - 4 }, colour, width);
    }
  };
  const station = ({ x, y }: { x: number; y: number }): void => {
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x + 5.5, y + 4);
    ctx.lineTo(x - 5.5, y + 4);
    ctx.closePath();
    ctx.fillStyle = STATION;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = HALO;
    ctx.stroke();
  };

  const paint = (): void => {
    if (!sky) return;
    const { begin, canvas, project, write } = sky;
    const object =
      world && env.target() === world ? env.body(world) : undefined;
    if (!world || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['quakes'] = '';
      return;
    }
    begin();
    inked = true;
    env.camera.getWorldPosition(eye);
    const centre = bodyCenter(object);
    eye.sub(centre);
    /** Le point du sol à l'écran ; `null` s'il est de l'autre côté du globe. `ground` garde sa place dans la scène. */
    const at = (lat: number, lon: number): { x: number; y: number } | null => {
      object.surfacePointToWorld(lat, lon, ground);
      out.copy(ground).sub(centre);
      return out.dot(eye) > out.lengthSq() ? project(ground) : null;
    };
    const texts: OverlayText[] = [];
    const shown: string[] = [];
    let chosen: {
      x: number;
      y: number;
      radius: number;
      below: boolean;
      name: string;
    } | null = null;
    for (const quake of placed.get(world) ?? []) {
      let spot = at(quake.lat, quake.lon);
      if (!spot) continue;
      const mine = quake.id === picked;
      const ink = INK[quake.kind];
      let radius = quakeDotPx(quake);
      let below = false;
      if (quake.depthKm) {
        focus.copy(ground).lerp(centre, quake.depthKm / RADIUS_KM[world]);
        const below = project(focus);
        if (!below) continue;
        line(spot, below, ink, mine ? 2 : 0.8);
        spot = below;
      }
      if (quake.estimate) {
        const first = at(quake.estimate.lat, quake.estimate.lon);
        if (first) {
          line(spot, first, ink, 1.5, [4, 4]);
          disc(first, 5, ink, true);
          // Le nom laisse voir le rond vide dont parle la fiche.
          below = first.y < spot.y;
        }
      }
      if (quake.kind === 'crash') {
        cross(spot, ink);
        radius = 6;
      } else disc(spot, radius, ink);
      shown.push(quake.id);
      if (mine) chosen = { ...spot, radius, below, name: quakeName(quake) };
    }
    for (const site of landingSitesOf(world)) {
      if (!STATIONS[world].includes(site.name)) continue;
      const spot = at(site.lat, site.lon);
      if (!spot) continue;
      station(spot);
      texts.push([site.name, spot.x, spot.y, STATION]);
    }
    room.reset();
    if (chosen) {
      disc(chosen, chosen.radius + 5, '#ffffff', true);
      const aside = chosen.radius + 20;
      plate(chosen.name, chosen.x, chosen.y + (chosen.below ? aside : -aside));
    }
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    canvas.dataset['names'] = [
      ...(chosen ? [chosen.name] : []),
      ...write(texts, room),
    ].join(' | ');
    ctx.shadowBlur = 0;
    canvas.dataset['quakes'] = shown.join(' ');
  };
  env.onFrame(paint);

  const show: QuakeLayer['show'] = (of, pick = null) => {
    world = of;
    picked = pick;
    if (!sky) {
      sky = createInstrumentCanvas('quakes-overlay', env.camera);
      ({ ctx } = sky);
    }
    sky.canvas.hidden = false;
  };
  const locate: QuakeLayer['locate'] = async (of, id) => {
    await load(of);
    const quake = placed.get(of)?.find((candidate) => candidate.id === id);
    return quake
      ? {
          body: of,
          name: quakeName(quake),
          lat: quake.lat,
          lon: quake.lon,
          diameterKm: FRAME_KM[of],
          unmarked: true,
        }
      : null;
  };
  return {
    load,
    locate,
    async open(of, id, wanted) {
      const place = await locate(of, id).catch((error: unknown) => {
        Logger.warn('[quakeLayer] relevé illisible', error);
        return null;
      });
      if (!place || !wanted()) return null;
      show(of, id);
      return place;
    },
    show,
    hide() {
      world = null;
      if (sky) sky.canvas.hidden = true;
    },
    isShown: () => world !== null,
  };
}
