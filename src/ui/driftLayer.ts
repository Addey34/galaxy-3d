/**
 * UNE BOUTEILLE À LA MER, SUR LE GLOBE (lot 77) : deux cents bouteilles lancées du même endroit, qui s'écartent, tournent et s'échouent ; et le
 * voyage de la première arrivée loin. Le calcul est `core/drift`.
 *
 * Partagée par la fiche (`ui/driftBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { PlainMapShell } from '@/components/celestial/PlainMapShell';
import {
  arrivalsAt,
  bottleAt,
  castBottles,
  firstFar,
  monthsOf,
  stepsOf,
  type Bottle,
  type Drift,
  type DriftFile,
  type DriftPlaceId,
} from '@/core/drift';
import { intlLocale, t } from '@/i18n';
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

/** Pour `ui/tourGlobeSteps`, qui demande ce morceau sans emporter le calcul avec lui. */
export { stepAfter } from '@/core/drift';

export const DRIFT_WORLD = 'earth';
const DATA = '/assets/drift';
/** Un bond de dix jours, en ms de lecture : dix ans en une demi-minute. */
const HOP_MS = 85;
const FRAME_KM = 2700;
/** La queue d'une bouteille, en bonds. */
const TAIL = 7;
const BAR_PX = 112;
const AFLOAT_INK = '#7fe3ff';
const ASHORE_INK = '#ffb24a';
const CHOSEN_INK = '#ffffff';

/** Ce qu'on regarde de chaque départ raconté : lui, et là où il mène. */
const VIEW: Record<DriftPlaceId, readonly [number, number]> = {
  florida: [40, -45],
  ducks: [44, -165],
  paula: [-30, 108],
  patch: [28, -150],
};

export interface DriftSpot {
  lat: number;
  lon: number;
  /** Un départ raconté, ou un endroit touché. */
  id: DriftPlaceId | null;
}
/** Un lancer : ses bouteilles, et celle qu'on suit. */
export interface Cast {
  readonly spot: DriftSpot;
  /** `null` : une terre, ou une eau qu'aucune bouée n'a traversée. */
  readonly bottles: Bottle[] | null;
  readonly chosen: Bottle | null;
}
export interface DriftLayer {
  /** Lit les bonds, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<Drift>;
  /** Lance les bouteilles ; `step` : tant de bonds après, et `play` : elles partent de là. */
  cast(drift: Drift, spot: DriftSpot, step?: number, play?: boolean): Cast;
  seek(step: number): void;
  play(): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  step(): number;
  current(): Cast | null;
}

/** L'Europe de l'Atlantique : la traversée que raconte la Floride. */
const EUROPE = 'IE GB FR ES PT NO IS FO DK NL BE DE SE GG JE IM'.split(' ');
/** Ce que chaque histoire attend, et que suit le trait blanc. */
export const WANTED: Partial<Record<DriftPlaceId, readonly string[]>> = {
  florida: EUROPE,
  ducks: ['US', 'CA'],
  paula: ['AU'],
};

export const countryName = (country: string | null): string =>
  country === null
    ? t('drift.coast')
    : (new Intl.DisplayNames(intlLocale(), { type: 'region' }).of(country) ??
      country);

/** « 14 mois », puis « 3 ans et 2 mois ». */
export function spanText(file: DriftFile, step: number): string {
  const all = Math.round(monthsOf(file, step));
  const years = Math.floor(all / 12);
  const months = all % 12;
  const unit = (value: number, name: 'year' | 'month'): string =>
    new Intl.NumberFormat(intlLocale(), {
      style: 'unit',
      unit: name,
      unitDisplay: 'long',
    }).format(value);
  // Jusqu'à un an et demi, un voyage se compte en mois.
  if (all < 19) return unit(all, 'month');
  return new Intl.ListFormat(intlLocale(), { type: 'conjunction' }).format([
    unit(years, 'year'),
    ...(months ? [unit(months, 'month')] : []),
  ]);
}
export const driftSpotName = (id: DriftPlaceId | null): string =>
  t(id ? `drift.place.${id}` : 'moonheat.place.touched');

export const driftSpot = (
  { places }: DriftFile,
  id: string | undefined
): DriftSpot | null => places.find((place) => place.id === id) ?? null;

export const driftDive = ({ id, lat, lon }: DriftSpot): DivePlace => ({
  body: DRIFT_WORLD,
  name: '',
  lat: id ? VIEW[id][0] : lat,
  lon: id ? VIEW[id][1] : lon,
  diameterKm: FRAME_KM,
  unmarked: true,
});

let shared: DriftLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function driftLayer(env: GlobeEnvironment): DriftLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): DriftLayer {
  let marks: GlobeMarks | null = null;
  let ground: PlainMapShell | null = null;
  let reading: Promise<Drift> | null = null;
  let drift: Drift | null = null;
  let cast: Cast | null = null;
  let step = 0;
  /** La lecture en cours : partie de ce bond, à cet instant. */
  let playing: { from: number; at: number } | null = null;
  let inked = false;

  const advance = (): void => {
    if (!playing || !drift) return;
    step = playing.from + (performance.now() - playing.at) / HOP_MS;
    const last = stepsOf(drift.file);
    if (step >= last) {
      step = last;
      playing = null;
    }
  };

  /** Le chemin d'une bouteille, d'un bond à un autre. */
  const trail = (
    bottle: Bottle,
    from: number,
    ink: string,
    width: number
  ): void => {
    const { at, ctx } = marks!;
    const end = Math.min(step, bottle.lats.length - 1);
    if (end <= from) return;
    ctx!.beginPath();
    let before: Spot | null = null;
    for (let k = Math.max(0, from); k <= end + 1; k++) {
      const { lat, lon } = bottleAt(bottle, Math.min(k, end));
      const here = at(lat, lon);
      if (here && before) ctx!.lineTo(here.x, here.y);
      else if (here) ctx!.moveTo(here.x, here.y);
      before = here;
    }
    ctx!.lineWidth = width;
    ctx!.strokeStyle = ink;
    ctx!.stroke();
  };

  const paint = ({ spot, bottles, chosen }: Cast): void => {
    const { begin, aim, at, centre, radiusPx, project, ctx, canvas, plate } =
      marks!;
    begin();
    inked = true;
    if (!ctx) return;
    aim(env.body(DRIFT_WORLD)!);
    const start = at(spot.lat, spot.lon);
    if (!bottles) {
      if (start) {
        marks!.disc(start, 9, CHOSEN_INK, true);
        plate(t('drift.nowhere'), start.x, start.y - 26);
      }
      return;
    }
    for (const bottle of bottles) {
      const { lat, lon, ashore } = bottleAt(bottle, step);
      if (!ashore) trail(bottle, Math.ceil(step) - TAIL, '#7fe3ff66', 1.2);
      const here = at(lat, lon);
      if (here && bottle !== chosen)
        marks!.disc(here, ashore ? 3.6 : 2.6, ashore ? ASHORE_INK : AFLOAT_INK);
    }
    if (chosen) {
      trail(chosen, 0, '#080a12cc', 5);
      trail(chosen, 0, CHOSEN_INK, 2.2);
      const { lat, lon, ashore } = bottleAt(chosen, step);
      const here = at(lat, lon);
      if (here) {
        marks!.disc(here, 5.5, ashore ? ASHORE_INK : CHOSEN_INK);
        if (ashore)
          plate(
            t('drift.arrived', {
              country: countryName(chosen.landed ?? null),
              time: spanText(drift!.file, chosen.lats.length - 1),
            }),
            here.x,
            here.y - 26
          );
      }
    }
    if (start) marks!.disc(start, 7, CHOSEN_INK, true);
    const middle = project(centre);
    const { ashore } = arrivalsAt(bottles, step);
    canvas.dataset['ashore'] = String(ashore);
    canvas.dataset['step'] = String(Math.floor(step));
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    plate(
      t('drift.plate', {
        time: spanText(drift!.file, step),
        count: ashore.toLocaleString(intlLocale()),
        all: bottles.length.toLocaleString(intlLocale()),
      }),
      middle.x,
      card?.height
        ? card.top - 22
        : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
    );
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      cast && env.target() === DRIFT_WORLD ? env.body(DRIFT_WORLD) : undefined;
    if (ground) ground.mesh.visible = !!globe;
    if (globe) {
      ground?.setSea(globe.oceanMap());
      advance();
      paint(cast!);
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const layer: DriftLayer = {
    load() {
      if (reading) return reading;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`dérive : ${answer.status}`);
        return answer;
      };
      reading = Promise.all([
        read('index.json').then(
          (answer) => answer.json() as Promise<DriftFile>
        ),
        read('hops.webp').then((answer) => answer.blob()),
        read('lands.webp').then((answer) => answer.blob()),
        loadDeferredMessages(),
      ]).then(async ([file, hops, lands]) => ({
        file,
        hops: await greyBytes(hops, file.hops),
        lands: await greyBytes(lands, file.lands),
      }));
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    cast(next, spot, from = 0, play = true) {
      takeGlobe(layer);
      drift = next;
      const bottles = castBottles(next, spot.lat, spot.lon);
      cast = {
        spot,
        bottles,
        chosen:
          bottles && firstFar(bottles, spot.id ? WANTED[spot.id] : undefined),
      };
      step = from;
      playing = play && bottles ? { from, at: performance.now() } : null;
      const globe = env.body(DRIFT_WORLD);
      if (globe) {
        ground ??= new PlainMapShell(globe, DATA_OVERLAY_ORDER);
        marks ??= createGlobeMarks('drift-overlay', env.camera);
        marks.canvas.hidden = false;
      }
      return cast;
    },
    seek(to) {
      step = to;
      playing = null;
    },
    play() {
      if (!drift || !cast?.bottles) return;
      playing = {
        from: step >= stepsOf(drift.file) ? 0 : step,
        at: performance.now(),
      };
    },
    pause() {
      playing = null;
    },
    hide() {
      cast = null;
      playing = null;
      if (ground) ground.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => cast !== null,
    isPlaying: () => playing !== null,
    step: () => step,
    current: () => cast,
  };
  return layer;
}
