/**
 * LES GRANDES ÉRUPTIONS SUR LE GLOBE DE LA TERRE (lot 69). Couche d'instrument 2D, jamais un objet de la scène :
 *  - une éruption racontée : son panache de cendre, à sa vraie hauteur au-dessus du sol, l'Everest à côté ;
 *  - tous les volcans de la base, et les bords où deux plaques se rapprochent.
 *
 * Partagée par la fiche (`ui/eruptionsBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import {
  DEADLY_ERUPTION,
  plumePuffs,
  type EruptionIndex,
  type EruptionView,
  type ToldEruption,
} from '@/core/eruptions';
import { convertHeightKm } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  HALO,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const DEADLY_INK = '#f2542d';
export const VOLCANO_INK = '#ffd25e';
export const EDGE_INK = '#7cc7ff';
const EARTH_KM = 6371;
/** Le temps que met le panache à monter à l'écran, ms. */
const RISE_MS = 3500;
/** Plus petit que cela à l'écran, on est au-dessus : un anneau dit mieux où c'est. */
const SIDE_ON_PX = 45;
/** L'altitude d'où l'on voit tout le panache et l'horizon, en hauteurs de panache. */
const VIEW_ALTITUDE = 1.35;

/** L'écart de la règle à l'axe du panache, en hauteurs de panache. */
const RULER_SIDE = 0.45;
/** La cendre, de l'ombre à la lumière. */
const ASH = [
  '92, 84, 80',
  '118, 109, 103',
  '146, 136, 128',
  '176, 166, 157',
  '206, 197, 188',
] as const;

/** Une bouffée floue par teinte, peinte une fois : des centaines de dégradés par image coûteraient cher. */
const ashSprites = (): HTMLCanvasElement[] =>
  ASH.map((tone) => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const ink = sprite.getContext('2d');
    if (ink) {
      const soft = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
      soft.addColorStop(0, `rgba(${tone}, 0.95)`);
      soft.addColorStop(0.55, `rgba(${tone}, 0.7)`);
      soft.addColorStop(1, `rgba(${tone}, 0)`);
      ink.fillStyle = soft;
      ink.fillRect(0, 0, 64, 64);
    }
    return sprite;
  });

interface PlateEdge {
  kind: string;
  at: readonly number[];
}

export const eruptionName = (view: EruptionView): string =>
  t(`eruptions.view.${view}`);
export const plumeHeight = (km: number): string => {
  const { value, unit } = convertHeightKm(km);
  return `${value.toLocaleString(intlLocale(), { maximumFractionDigits: 0 })}\u00a0${unit}`;
};

export interface EruptionEnvironment extends GlobeEnvironment {
  /** La caméra reste au-dessus du même endroit du sol pendant que la date change. */
  ride(on: boolean): void;
  /** Remet la cible au centre de l'image. */
  recentre(): void;
}

export interface EruptionLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<EruptionIndex>;
  show(index: EruptionIndex, view: EruptionView): void;
  /** D'où regarder. `raised` : un peu plus haut, pour que la légende d'une visite ne couvre rien. */
  dive(index: EruptionIndex, view: EruptionView, raised?: boolean): DivePlace;
  hide(): void;
  /** Ce qui est montré. */
  shown(): EruptionView | null;
}

let shared: EruptionLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function eruptionLayer(env: EruptionEnvironment): EruptionLayer {
  return (shared ??= create(env));
}

function create(env: EruptionEnvironment): EruptionLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<EruptionIndex> | null = null;
  let edges: readonly PlateEdge[] = [];
  let index: EruptionIndex | null = null;
  let view: EruptionView | null = null;
  let chosen: ToldEruption | null = null;
  let shownAt = 0;
  let inked = false;
  let moved = false;
  let ash: HTMLCanvasElement[] | null = null;
  const high = new THREE.Vector3();

  /** Un point à `km` au-dessus de la mer, à la verticale du volcan : il dépasse l'horizon, `at` le croirait caché. */
  const aloft = (
    { lat, lon }: ToldEruption,
    km: number
  ): { x: number; y: number } | null => {
    env.body('earth')!.surfacePointToWorld(lat, lon, high);
    high
      .sub(marks!.centre)
      .multiplyScalar(1 + km / EARTH_KM)
      .add(marks!.centre);
    return marks!.project(high);
  };

  const paintPlume = (told: ToldEruption, everestKm: number): void => {
    const { ctx, at, disc, plate, canvas } = marks!;
    canvas.dataset['plume'] = '0';
    const ground = at(told.lat, told.lon, 0, told.elevationM / 1000 / EARTH_KM);
    if (!ground) return;
    const top = told.plumeKm === null ? null : aloft(told, told.plumeKm);
    const [ux, uy] = top
      ? [top.x - ground.x, top.y - ground.y]
      : ([0, 0] as const);
    const tall = Math.hypot(ux, uy);
    const name = eruptionName(told.id);
    if (!top || tall < SIDE_ON_PX) {
      disc(ground, 6, DEADLY_INK);
      disc(ground, 14, '#ffffff', true);
      plate(name, ground.x, ground.y - 32);
      return;
    }
    const grown = prefersReducedMotion()
      ? 1
      : Math.min(1, (performance.now() - shownAt) / RISE_MS);
    // À droite de l'image, quel que soit le sens de la perpendiculaire.
    const across = uy > 0 ? { x: uy, y: -ux } : { x: -uy, y: ux };
    ash ??= ashSprites();
    for (const [up, aside, radius, light] of plumePuffs(1 - (1 - grown) ** 2)) {
      const r = radius * tall * 1.35;
      const tone = Math.max(
        0,
        Math.min(ASH.length - 1, Math.floor(light * ASH.length))
      );
      ctx!.drawImage(
        ash[tone]!,
        ground.x + ux * up + across.x * aside - r,
        ground.y + uy * up + across.y * aside - r,
        r * 2,
        r * 2
      );
    }
    canvas.dataset['plume'] = String(Math.round(tall));
    // La règle : du niveau de la mer au sommet du panache, l'Everest marqué dessus.
    const sea = aloft(told, 0);
    const peak = aloft(told, everestKm);
    if (sea && peak) {
      const place = (spot: Spot): Spot => ({
        x: spot.x + across.x * RULER_SIDE,
        y: spot.y + across.y * RULER_SIDE,
      });
      const [low, mid, end] = [place(sea), place(peak), place(top)];
      for (const [width, ink] of [
        [5, HALO],
        [2, '#ffffff'],
      ] as const) {
        ctx!.lineWidth = width;
        ctx!.strokeStyle = ink;
        ctx!.beginPath();
        ctx!.moveTo(low.x, low.y);
        ctx!.lineTo(end.x, end.y);
        for (const tick of [low, mid, end]) {
          ctx!.moveTo(tick.x - 7, tick.y);
          ctx!.lineTo(tick.x + 7, tick.y);
        }
        ctx!.stroke();
      }
      // Entre le tronc et la règle : à droite, il sortirait d'un écran de téléphone.
      plate(
        t('eruptions.everest'),
        mid.x - across.x * (RULER_SIDE * 0.45),
        mid.y - across.y * (RULER_SIDE * 0.45)
      );
    }
    const height = plumeHeight(told.plumeKm!);
    plate(
      `${name}, ${told.sense === 'over' ? t('eruptions.plume.over', { height }) : height}`,
      top.x,
      top.y - 24
    );
  };

  const paintAll = ({ volcanoes }: EruptionIndex): void => {
    const { ctx, at, disc, canvas } = marks!;
    ctx!.beginPath();
    for (const { at: line } of edges) {
      let drawing = false;
      for (let i = 0; i < line.length; i += 2) {
        const spot = at(line[i]!, line[i + 1]!);
        if (spot && drawing) ctx!.lineTo(spot.x, spot.y);
        else if (spot) ctx!.moveTo(spot.x, spot.y);
        drawing = !!spot;
      }
    }
    ctx!.lineJoin = ctx!.lineCap = 'round';
    for (const [width, ink] of [
      [5, HALO],
      [2.4, EDGE_INK],
    ] as const) {
      ctx!.lineWidth = width;
      ctx!.strokeStyle = ink;
      ctx!.stroke();
    }
    let seen = 0;
    for (const [lat, lon, vei, deaths] of volcanoes) {
      const spot = at(lat, lon);
      if (!spot) continue;
      seen++;
      disc(
        spot,
        2.4 + (vei ?? 1) * 0.9,
        deaths >= DEADLY_ERUPTION ? DEADLY_INK : VOLCANO_INK
      );
    }
    canvas.dataset['marks'] = String(seen);
  };

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim } = marks;
    const globe =
      index && view && env.target() === 'earth' ? env.body('earth') : undefined;
    if (!index || !globe || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['marks'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(globe);
    if (chosen) {
      paintPlume(chosen, index.everestKm);
      canvas.dataset['marks'] = '1';
    } else paintAll(index);
    canvas.dataset['view'] = view!;
  });

  return {
    load() {
      if (reading) return reading;
      const json = async (path: string): Promise<unknown> => {
        const answer = await fetch(path);
        if (!answer.ok) throw new Error(`${path} : ${answer.status}`);
        return answer.json();
      };
      reading = Promise.all([
        json('/assets/eruptions/index.json'),
        json('/assets/ancient-earth/plates.json'),
        loadDeferredMessages(),
      ]).then(([list, plates]) => {
        edges = (plates as { edges: PlateEdge[] }).edges.filter(
          ({ kind }) => kind === 'close'
        );
        return list as EruptionIndex;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(list, next) {
      if (view !== next) shownAt = performance.now();
      index = list;
      view = next;
      chosen = list.told.find(({ id }) => id === next) ?? null;
      env.ride(!!chosen);
      marks ??= createGlobeMarks('eruptions-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    dive(list, next, raised = false) {
      moved = raised;
      const told = list.told.find(({ id }) => id === next);
      const shift = raised
        ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
        : {};
      const place = (lat: number, lon: number, km: number): DivePlace => ({
        body: 'earth',
        name: '',
        lat,
        lon,
        diameterKm: km,
        unmarked: true,
        ...shift,
      });
      // Le Pacifique et sa ceinture.
      if (!told) return place(8, 165, 11_000);
      if (told.plumeKm === null) return place(told.lat, told.lon, 160);
      return {
        ...place(told.lat, told.lon, told.plumeKm * 3),
        arriveKm: told.plumeKm * VIEW_ALTITUDE,
        sideways: true,
        // Le panache part du milieu de l'image : remonté, son sommet passerait sous les boutons.
        lensShift: [0, 0],
      };
    },
    hide() {
      if (chosen) env.ride(false);
      if (moved) env.recentre();
      moved = false;
      view = null;
      chosen = null;
      if (marks) marks.canvas.hidden = true;
    },
    shown: () => view,
  };
}
