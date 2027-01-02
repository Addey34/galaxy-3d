/**
 * LA GRANDE TACHE ROUGE QUI RÉTRÉCIT, SUR JUPITER (lot 83) : au-dessus de la Tache, une mesure aussi large qu'elle l'était cette année-là ; en
 * dessous, autant de Terres qu'il en tenait, à la même échelle. Le calcul est `core/redSpot`.
 *
 * Partagée par la fiche (`ui/redSpotBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { texturePath } from '@/config/catalog';
import {
  jupiterKmPerDegree,
  RED_SPOT,
  redSpotPlace,
  type RedSpotSize,
} from '@/core/redSpot';
import { bodyCenter } from '@/core/surfacePick';
import { convertDistanceKm } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  createGlobeMarks,
  takeGlobe,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const SPOT_WORLD = 'jupiter';
const LAYER = 'surface';
/** La mesure, au-dessus de la Tache, et les Terres, au-dessous, en degrés de latitude. */
const ABOVE_DEG = 9;
const BELOW_DEG = 13;
const FRAME_KM = 36_000;
/** D'une largeur à la suivante, ms. */
const CHANGE_MS = 900;

export interface RedSpotLayer {
  show(size: RedSpotSize): void;
  /** Montre la carte de Hubble de cette année-là. Le bloc des éditions rend celle d'aujourd'hui quand on quitte Jupiter. */
  wear(edition: string): Promise<boolean>;
  /** La Tache de la carte affichée. */
  place(): { lat: number; lon: number };
  /** Tourne la Tache vers le Soleil, et dit d'où la regarder. */
  dive(over: 'card' | 'caption'): DivePlace;
  hide(): void;
  isShown(): boolean;
  size(): RedSpotSize | null;
}

export const redSpotYear = ({ id, year }: RedSpotSize): string =>
  year === null ? t('redspot.late1800s') : id;

export function redSpotWidth(km: number): string {
  const { value, unit } = convertDistanceKm(km);
  return `${Number(value.toPrecision(3)).toLocaleString(intlLocale())} ${unit}`;
}

let shared: RedSpotLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function redSpotLayer(env: GlobeEnvironment): RedSpotLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): RedSpotLayer {
  let marks: GlobeMarks | null = null;
  let size: RedSpotSize | null = null;
  let from = 0;
  let since = 0;
  let inked = false;

  const place = (): { lat: number; lon: number } =>
    redSpotPlace(
      env.body(SPOT_WORLD)?.appliedTextureBase(LAYER)?.split('__')[1]
    );
  /** La largeur dessinée, qui glisse d'une date à l'autre. */
  const width = (): number => {
    const share = Math.min(1, (performance.now() - since) / CHANGE_MS);
    return from + (size!.km - from) * (1 - (1 - share) ** 3);
  };

  const paint = (): void => {
    const { begin, aim, at, plate, ctx, canvas } = marks!;
    begin();
    inked = true;
    canvas.dataset['size'] = size!.id;
    const globe = env.body(SPOT_WORLD);
    if (!ctx || !globe) return;
    aim(globe);
    const { lat, lon } = place();
    const perDeg = jupiterKmPerDegree(lat);
    const km = width();
    const half = km / 2 / perDeg;
    const line = (points: (Spot | null)[]): void => {
      ctx.beginPath();
      let open = false;
      for (const point of points) {
        if (point) ctx[open ? 'lineTo' : 'moveTo'](point.x, point.y);
        open = !!point;
      }
      ctx.stroke();
    };
    const ruler = Array.from({ length: 25 }, (_, k) =>
      at(lat + ABOVE_DEG, lon + half * (k / 12 - 1))
    );
    const ends = [-half, half].map((side) =>
      [ABOVE_DEG + 1.5, 4, 0, -4, -6].map((up) => at(lat + up, lon + side))
    );
    for (const [thick, ink] of [
      [5, 'rgba(8, 10, 18, 0.7)'],
      [2, '#ffffff'],
    ] as const) {
      ctx.lineWidth = thick;
      ctx.strokeStyle = ink;
      for (const points of [ruler, ...ends]) line(points);
    }
    const middle = ruler[12];
    if (middle)
      plate(
        `${redSpotYear(size!)} · ${redSpotWidth(size!.km)}`,
        middle.x,
        middle.y - 20
      );

    // Les Terres, à l'échelle de l'image à cet endroit.
    const [left, right] = [
      at(lat - BELOW_DEG, lon - 1),
      at(lat - BELOW_DEG, lon + 1),
    ];
    if (!left || !right) return;
    const pxPerKm =
      Math.hypot(right.x - left.x, right.y - left.y) /
      (2 * jupiterKmPerDegree(lat - BELOW_DEG));
    const radius = (RED_SPOT.earthKm / 2) * pxPerKm;
    const count = Math.max(1, Math.floor(km / RED_SPOT.earthKm));
    const centre = {
      x: (left.x + right.x) / 2,
      y: (left.y + right.y) / 2,
    };
    for (let k = 0; k < count; k++) {
      const x = centre.x + (k - (count - 1) / 2) * 2 * radius;
      const light = ctx.createRadialGradient(
        x - radius * 0.35,
        centre.y - radius * 0.35,
        radius * 0.1,
        x,
        centre.y,
        radius
      );
      light.addColorStop(0, '#9fd0ff');
      light.addColorStop(0.6, '#3b7fd4');
      light.addColorStop(1, '#1c3f7a');
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(x, centre.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.8)';
      ctx.stroke();
    }
    canvas.dataset['earths'] = String(count);
    plate(bodyDisplayName('earth'), centre.x, centre.y + radius + 16);
  };

  env.onFrame(() => {
    if (!marks) return;
    if (size && env.target() === SPOT_WORLD) paint();
    else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const layer: RedSpotLayer = {
    show(next) {
      takeGlobe(layer);
      from = size && !prefersReducedMotion() ? width() : next.km;
      since = performance.now();
      size = next;
      marks ??= createGlobeMarks('red-spot-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    async wear(edition) {
      const globe = env.body(SPOT_WORLD);
      if (!globe) return false;
      if (
        globe.appliedTextureBase(LAYER) ===
        texturePath(SPOT_WORLD, LAYER, edition)
      )
        return true;
      return globe.setLayerEdition(
        LAYER,
        texturePath(SPOT_WORLD, LAYER, edition),
        ['2k', '1k']
      );
    },
    place,
    dive(over) {
      const { lat, lon } = place();
      const sun = env.body('sun');
      if (sun) env.body(SPOT_WORLD)?.turnToSun(lon, bodyCenter(sun));
      const wide = window.innerWidth > 900;
      return {
        body: SPOT_WORLD,
        name: '',
        // La fiche couvre le tiers droit d'un grand écran et le haut d'un téléphone ; la légende d'une visite, le bas.
        lat: lat - (over === 'caption' ? 9 : wide ? 2 : -13),
        lon: lon + (over === 'card' && wide ? 18 : 0),
        diameterKm: FRAME_KM,
        unmarked: true,
      };
    },
    hide() {
      size = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => size !== null,
    size: () => size,
  };
  return layer;
}
