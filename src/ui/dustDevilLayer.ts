/**
 * LES TOURBILLONS DE POUSSIÈRE SUR LE GLOBE DE MARS (lot 72). Couche d'instrument 2D, jamais un objet de la scène :
 *  - un tourbillon vu de près : sa colonne à sa vraie hauteur au-dessus du sol, qui tourne, et une règle ;
 *  - un tourbillon dont on connaît le vent : sa place, et le chemin qu'il ferait en une heure ;
 *  - tous ceux qui se lisent sur la carte de l'article, par saison.
 *
 * Partagée par la fiche (`ui/dustDevilsBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import {
  alongGround,
  devilPuffs,
  MARS_SEASONS,
  THINNEST,
  type DevilFile,
  type DevilView,
  type MarsSeason,
  type ToldDevil,
} from '@/core/dustDevils';
import { convertHeightKm, convertSpeedKmh } from '@/core/units';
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
import { quakeDay } from './quakeLayer';

const WORLD = 'mars';
const MARS_KM = 3389.5;
/** Les encres des saisons du nord, dans l'ordre : elles se distinguent aussi sans voir toutes les couleurs. */
export const SEASON_INKS: Readonly<Record<MarsSeason, string>> = {
  spring: '#4a8df8',
  summer: '#f2c94c',
  autumn: '#ffffff',
  winter: '#e24a8f',
};
const WIND_INK = '#ffe08a';
/** La poussière, de l'ombre à la lumière. */
const DUST = [
  '120, 78, 52',
  '156, 104, 70',
  '190, 134, 94',
  '218, 166, 124',
  '240, 200, 160',
] as const;
/** Un tour à l'écran, ms : dessiné, la vitesse de rotation n'est pas mesurée. */
const TURN_MS = 5200;
/** Plus petit que cela à l'écran, on est au-dessus : un anneau dit mieux où c'est. */
const SIDE_ON_PX = 40;
/** Taille d'une colonne dessinée agrandie, px. */
const ENLARGED_PX = 210;
/**
 * L'altitude d'où l'on voit toute la colonne et l'horizon, en hauteurs de colonne. À 1,35, le géant demandait 27 km là où la mosaïque Viking
 * arrête la descente à 31 : l'approche n'arrivait jamais, et la visite attendait une minute.
 */
const VIEW_ALTITUDE = 1.6;
/** L'écart de la règle à l'axe, en hauteurs de colonne. */
const RULER_SIDE = 0.22;
/** Ce qu'on met à côté : la tour Eiffel (330 m) ou l'Everest (8 849 m), la plus haute qui tienne. */
const YARDSTICKS = [
  ['everest', 8.849],
  ['eiffel', 0.33],
] as const;
/** Là où les ronds de la carte s'empilent. */
const AMAZONIS = { lat: 35, lon: -157 } as const;

/** Une bouffée floue par teinte, peinte une fois. */
const dustSprites = (): HTMLCanvasElement[] =>
  DUST.map((tone) => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const ink = sprite.getContext('2d');
    if (ink) {
      const soft = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
      soft.addColorStop(0, `rgba(${tone}, 0.75)`);
      soft.addColorStop(0.5, `rgba(${tone}, 0.45)`);
      soft.addColorStop(1, `rgba(${tone}, 0)`);
      ink.fillStyle = soft;
      ink.fillRect(0, 0, 64, 64);
    }
    return sprite;
  });

const written = (value: number, unit: string, digits: number): string =>
  `${value.toLocaleString(intlLocale(), {
    maximumSignificantDigits: digits,
  })}\u00a0${unit}`;
/** Une hauteur ou une largeur, en mètres ou en kilomètres. */
export const devilSize = (metres: number): string => {
  const { value, unit } = convertHeightKm(metres / 1000);
  return written(value, unit, 3);
};
export const devilSpeed = (ms: number): string => {
  const { value, unit } = convertSpeedKmh(ms * 3.6);
  return written(Math.round(value), unit, 3);
};
export function devilName(
  file: DevilFile,
  view: DevilView,
  withSpeed = true
): string {
  const told = file.told.find(({ id }) => id === view);
  if (!told || told.tallM !== undefined)
    return t(`devils.view.${view as Exclude<DevilView, `wind-${string}`>}`);
  const day = quakeDay(told.at.slice(0, 10));
  return withSpeed
    ? t('devils.view.wind', { day, speed: devilSpeed(told.ms!) })
    : day;
}
/** « 20 km », ou « plus de 800 m ». */
export const devilTall = ({ tallM, sense }: ToldDevil): string => {
  const height = devilSize(tallM!);
  return sense === 'over' ? t('devils.over', { height }) : height;
};

export interface DevilEnvironment extends GlobeEnvironment {
  /** La caméra reste au-dessus du même endroit du sol pendant que la date change. */
  ride(on: boolean): void;
  /** Remet la cible au centre de l'image. */
  recentre(): void;
}

export interface DevilLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<DevilFile>;
  show(file: DevilFile, view: DevilView): void;
  /** D'où regarder. `raised` : un peu plus haut, pour que la légende d'une visite ne couvre rien. */
  dive(file: DevilFile, view: DevilView, raised?: boolean): DivePlace;
  hide(): void;
  /** Ce qui est montré. */
  shown(): DevilView | null;
}

let shared: DevilLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function dustDevilLayer(env: DevilEnvironment): DevilLayer {
  return (shared ??= create(env));
}

function create(env: DevilEnvironment): DevilLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<DevilFile> | null = null;
  let file: DevilFile | null = null;
  let view: DevilView | null = null;
  let chosen: ToldDevil | null = null;
  let inked = false;
  let moved = false;
  let dust: HTMLCanvasElement[] | null = null;
  const high = new THREE.Vector3();

  /** Un point à `km` au-dessus du sol moyen, à la verticale du lieu. */
  const aloft = ({ lat, lon }: ToldDevil, km: number): Spot | null => {
    env.body(WORLD)!.surfacePointToWorld(lat, lon, high);
    high
      .sub(marks!.centre)
      .multiplyScalar(1 + km / MARS_KM)
      .add(marks!.centre);
    return marks!.project(high);
  };

  const stroke = (trace: (ctx: CanvasRenderingContext2D) => void): void => {
    const { ctx } = marks!;
    ctx!.lineJoin = ctx!.lineCap = 'round';
    for (const [width, ink] of [
      [6, HALO],
      [2.6, WIND_INK],
    ] as const) {
      ctx!.lineWidth = width;
      ctx!.strokeStyle = ink;
      ctx!.beginPath();
      trace(ctx!);
      ctx!.stroke();
    }
  };

  /** Le chemin qu'il ferait en une heure, posé sur le sol, avec sa pointe. */
  const paintWind = (told: ToldDevil): void => {
    const { at, disc, plate, canvas } = marks!;
    const start = at(told.lat, told.lon);
    if (!start) return;
    const km = told.ms! * 3.6;
    const path: Spot[] = [start];
    for (let i = 1; i <= 8; i++) {
      const { lat, lon } = alongGround(
        told.lat,
        told.lon,
        told.toward!,
        (km * i) / 8,
        MARS_KM
      );
      const spot = at(lat, lon);
      if (spot) path.push(spot);
    }
    const [tip, before] = [path.at(-1)!, path.at(-2)!];
    const way = Math.atan2(tip.y - before.y, tip.x - before.x);
    stroke((ctx) => {
      ctx.moveTo(start.x, start.y);
      for (const { x, y } of path.slice(1)) ctx.lineTo(x, y);
      for (const side of [-1, 1]) {
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(
          tip.x - 13 * Math.cos(way + side * 0.5),
          tip.y - 13 * Math.sin(way + side * 0.5)
        );
      }
    });
    disc(start, 6, WIND_INK);
    canvas.dataset['path'] = String(
      Math.round(Math.hypot(tip.x - start.x, tip.y - start.y))
    );
    // Du côté où la flèche ne va pas.
    plate(
      t('devils.hour', { speed: devilSpeed(told.ms!) }),
      start.x,
      start.y + (tip.y > start.y + 12 ? -28 : 28)
    );
  };

  const paintColumn = (told: ToldDevil): void => {
    const { ctx, at, disc, plate, canvas } = marks!;
    canvas.dataset['column'] = '0';
    const groundKm = (told.groundM ?? 0) / 1000;
    const tallKm = told.tallM! / 1000;
    const ground = at(told.lat, told.lon, 0, groundKm / MARS_KM);
    if (!ground) return;
    /** Le point à `km` au-dessus du sol : à sa vraie place, ou sur le dessin agrandi. */
    const above = (km: number): Spot | null =>
      told.enlarged
        ? { x: ground.x, y: ground.y - (ENLARGED_PX * km) / tallKm }
        : aloft(told, groundKm + km);
    const top = above(tallKm);
    const [ux, uy] = top
      ? [top.x - ground.x, top.y - ground.y]
      : ([0, 0] as const);
    const tall = Math.hypot(ux, uy);
    const name = devilName(file!, told.id);
    if (!top || tall < SIDE_ON_PX) {
      disc(ground, 6, WIND_INK);
      disc(ground, 14, '#ffffff', true);
      plate(name, ground.x, ground.y - 32);
      return;
    }
    // À droite de l'image, quel que soit le sens de la perpendiculaire.
    const across = uy > 0 ? { x: uy, y: -ux } : { x: -uy, y: ux };
    const turn = prefersReducedMotion() ? 0 : performance.now() / TURN_MS;
    dust ??= dustSprites();
    const slender = (told.wideM ?? 0) / told.tallM!;
    for (const [up, aside, radius, light] of devilPuffs(slender, turn)) {
      const r = Math.max(radius * tall * 1.6, 2.5);
      const tone = Math.max(
        0,
        Math.min(DUST.length - 1, Math.floor(light * DUST.length))
      );
      ctx!.drawImage(
        dust[tone]!,
        ground.x + ux * up + across.x * aside - r,
        ground.y + uy * up + across.y * aside - r,
        r * 2,
        r * 2
      );
    }
    canvas.dataset['column'] = String(Math.round(tall));
    // La règle : du sol au sommet, et un repère connu s'il tient dedans.
    const side = Math.max(RULER_SIDE, 34 / tall, slender);
    const place = (spot: Spot): Spot => ({
      x: spot.x + across.x * side,
      y: spot.y + across.y * side,
    });
    const known = YARDSTICKS.find(([, km]) => km < tallKm);
    const peak = known && above(known[1]);
    const ticks = [ground, ...(peak ? [peak] : []), top].map(place);
    for (const [width, ink] of [
      [5, HALO],
      [2, '#ffffff'],
    ] as const) {
      ctx!.lineWidth = width;
      ctx!.strokeStyle = ink;
      ctx!.beginPath();
      ctx!.moveTo(ticks[0]!.x, ticks[0]!.y);
      ctx!.lineTo(ticks.at(-1)!.x, ticks.at(-1)!.y);
      for (const tick of ticks) {
        ctx!.moveTo(tick.x - 7, tick.y);
        ctx!.lineTo(tick.x + 7, tick.y);
      }
      ctx!.stroke();
    }
    if (known && peak) {
      const text = t(`devils.${known[0]}`);
      const mark = place(peak);
      ctx!.font = '600 13px sans-serif';
      plate(text, mark.x + ctx!.measureText(text).width / 2 + 18, mark.y);
    }
    if (told.enlarged) {
      disc(ground, 5, WIND_INK);
      plate(t('devils.enlarged'), ground.x, ground.y + 26);
    }
    plate(`${name}, ${devilTall(told)}`, top.x, top.y - 24);
  };

  const paintMap = ({ devils, amazonisShare }: DevilFile): void => {
    const { at, disc, plate, canvas } = marks!;
    const only = MARS_SEASONS.indexOf(view as MarsSeason);
    let seen = 0;
    for (const [lat, lon, season] of devils) {
      if (only >= 0 && season !== only) continue;
      const spot = at(lat, lon);
      if (!spot) continue;
      seen++;
      disc(spot, 4.5, SEASON_INKS[MARS_SEASONS[season]!]);
    }
    canvas.dataset['marks'] = String(seen);
    const heap = view === 'all' ? at(AMAZONIS.lat, AMAZONIS.lon) : null;
    if (heap)
      plate(
        t('devils.amazonis', {
          share: amazonisShare.toLocaleString(intlLocale(), {
            style: 'percent',
          }),
        }),
        heap.x,
        heap.y - 34
      );
  };

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim } = marks;
    const globe =
      file && view && env.target() === WORLD ? env.body(WORLD) : undefined;
    if (!file || !globe || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['marks'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(globe);
    canvas.dataset['view'] = view!;
    if (!chosen) {
      paintMap(file);
      return;
    }
    canvas.dataset['marks'] = '1';
    if (chosen.tallM === undefined) paintWind(chosen);
    else paintColumn(chosen);
  });

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/dust-devils/index.json').then((answer) => {
          if (!answer.ok) throw new Error(`tourbillons : ${answer.status}`);
          return answer.json() as Promise<DevilFile>;
        }),
        loadDeferredMessages(),
      ]).then(([list]) => list);
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(list, next) {
      file = list;
      view = next;
      chosen = list.told.find(({ id }) => id === next) ?? null;
      env.ride(!!chosen);
      marks ??= createGlobeMarks('dust-devils-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    dive(list, next, raised = false) {
      moved = raised;
      const told = list.told.find(({ id }) => id === next);
      const shift = raised
        ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
        : {};
      const place = (lat: number, lon: number, km: number): DivePlace => ({
        body: WORLD,
        name: '',
        lat,
        lon,
        diameterKm: km,
        unmarked: true,
        ...shift,
      });
      if (!told) {
        const { lat, lon } = list.views[next as keyof DevilFile['views']];
        return place(lat, lon, 6200);
      }
      if (told.tallM === undefined) return place(told.lat, told.lon, 620);
      const tallKm = told.tallM / 1000;
      if (told.enlarged) return place(told.lat, told.lon, 30);
      return {
        ...place(told.lat, told.lon, tallKm * 3),
        arriveKm: tallKm * VIEW_ALTITUDE,
        sideways: true,
        // La colonne part du milieu de l'image : remontée, son sommet passerait sous les boutons.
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

/** Vrai si sa largeur est dessinée plus grande que la vraie. */
export const drawnWider = ({ tallM, wideM }: ToldDevil): boolean =>
  tallM !== undefined && (wideM ?? 0) / tallM < THINNEST;
