/**
 * LES CRATÈRES NEUFS SUR LE GLOBE DE MARS (lot 64). Couche d'instrument 2D : un point par cratère, un cercle vide autour de ceux qu'on peut voir
 * de près, pour que l'image se voie dedans ; seule la face tournée vers nous est dessinée.
 *
 * Partagée par la fiche (`ui/newCratersBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import {
  findNewCrater,
  isCloseUp,
  newCraterDotPx,
  type NewMarsCrater,
  type NewMarsCraterFile,
} from '@/core/marsNewCraters';
import { convertHeightKm } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const NEW_CRATER_WORLD = 'mars';
const INK = '#fff3dc';
const ICE_INK = '#6fc8ff';
const RING_INK = '#ffffff';
/** Un cratère sans image fine ne se voit pas sur la carte du globe : on montre sa région, km. */
const REGION_KM = 90;
/** Le rayon du globe à l'écran, pixels, à partir duquel les points ont leur taille entière. */
const FULL_SIZE_PX = 260;
const MARS_RADIUS_M = 3_389_500;
const MARS_M_PER_DEG = (MARS_RADIUS_M * Math.PI) / 180;

export interface NewCraterLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<NewMarsCraterFile>;
  /** Allume la couche, et entoure ce cratère s'il est donné. */
  show(file: NewMarsCraterFile, picked?: NewMarsCrater | null): void;
  hide(): void;
  isShown(): boolean;
}

export const craterWidth = (metres: number): string => {
  const { value, unit } = convertHeightKm(metres / 1000);
  return `${value.toLocaleString(intlLocale(), {
    maximumSignificantDigits: 2,
  })}\u00a0${unit}`;
};

export function newCraterName({ id, metres, near }: NewMarsCrater): string {
  if (id === 'december-2021') return t('newcraters.name.december-2021');
  if (id === 'ESP_036059_1835') return t('newcraters.name.march-2012');
  return t('newcraters.name', { width: craterWidth(metres), near });
}

/** Où plonger pour le voir : lui et ce qu'il a projeté, ou sa région. */
export const newCraterPlace = (crater: NewMarsCrater): DivePlace => ({
  body: NEW_CRATER_WORLD,
  name: newCraterName(crater),
  lat: crater.lat,
  lon: crater.lon,
  diameterKm: isCloseUp(crater)
    ? Math.max(0.04, crater.metres / 600)
    : REGION_KM,
  unmarked: true,
});

export { findNewCrater as pickNewCrater };

let shared: NewCraterLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function newCraterLayer(env: GlobeEnvironment): NewCraterLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): NewCraterLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<NewMarsCraterFile> | null = null;
  let file: NewMarsCraterFile | null = null;
  let picked: NewMarsCrater | null = null;
  let inked = false;

  env.onFrame(() => {
    if (!marks) return;
    const { begin, canvas, ctx, aim, at, disc, plate } = marks;
    const object =
      file && env.target() === NEW_CRATER_WORLD
        ? env.body(NEW_CRATER_WORLD)
        : undefined;
    if (!file || !object || !ctx) {
      if (inked) begin();
      inked = false;
      canvas.dataset['craters'] = '0';
      return;
    }
    begin();
    inked = true;
    aim(object);
    const scale = Math.max(0.4, Math.min(1, marks.radiusPx() / FULL_SIZE_PX));
    const ring = (crater: NewMarsCrater): { spot: Spot; r: number } | null => {
      const lift = (crater.groundMetres ?? 0) / MARS_RADIUS_M;
      const spot = at(crater.lat, crater.lon, 0, lift);
      if (!spot) return null;
      // De près, le cercle suit le bord du cratère, sans jamais le couvrir.
      const edge = isCloseUp(crater)
        ? at(crater.lat + crater.metres / MARS_M_PER_DEG, crater.lon, 0, lift)
        : null;
      const reach = edge ? Math.hypot(edge.x - spot.x, edge.y - spot.y) : 0;
      return { spot, r: Math.max(9 * scale, reach) };
    };
    let seen = 0;
    for (const crater of file.craters) {
      if (crater === picked || isCloseUp(crater)) continue;
      const spot = at(crater.lat, crater.lon);
      if (!spot) continue;
      seen++;
      disc(spot, newCraterDotPx(crater) * scale, crater.ice ? ICE_INK : INK);
    }
    for (const crater of file.craters) {
      if (crater !== picked && !isCloseUp(crater)) continue;
      const place = ring(crater);
      if (!place) continue;
      seen++;
      disc(place.spot, place.r, crater.ice ? ICE_INK : RING_INK, true);
      if (crater === picked)
        plate(newCraterName(crater), place.spot.x, place.spot.y - place.r - 18);
    }
    canvas.dataset['names'] = picked ? newCraterName(picked) : '';
    canvas.dataset['craters'] = String(seen);
  });

  return {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/mars-new-craters/craters.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`mars-new-craters : ${answer.status}`);
        return answer.json() as Promise<NewMarsCraterFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, pick = null) {
      file = next;
      picked = pick;
      marks ??= createGlobeMarks('new-craters-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    hide() {
      file = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => file !== null,
  };
}
