/**
 * LA TERRE QUI SE RÉCHAUFFE, SUR LE GLOBE (lot 74) : la carte d'une année (`components/celestial/WarmingShell`), l'endroit choisi et son écart,
 * et les années qui défilent.
 *
 * Partagée par la fiche (`ui/warmingBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { WarmingShell } from '@/components/celestial/WarmingShell';
import { getUnitSystem } from '@/core/units';
import {
  lastYear,
  warmthAt,
  type Warming,
  type WarmingFile,
  type WarmingPlaceId,
} from '@/core/warming';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  takeGlobe,
} from './globeMarks';
import { greyBytes } from './greyImage';
import type { DivePlace } from './placeDive';

export const WARMING_WORLD = 'earth';
const DATA = '/assets/warming';
/** Une année de l'histoire, en ms de lecture. */
const YEAR_MS = 200;
const WORLD_FRAME_KM = 11_500;
const PLACE_FRAME_KM = 1600;
const BAR_PX = 112;

export interface WarmingSpot {
  lat: number;
  lon: number;
  /** Un lieu raconté, ou un endroit touché. */
  id: WarmingPlaceId | null;
}
export interface WarmingView {
  readonly year: number;
  readonly spot: WarmingSpot | null;
}
export interface WarmingLayer {
  /** Lit la carte, une seule fois ; rejette si elle n'est pas venue. */
  load(): Promise<Warming>;
  show(warming: Warming, view: WarmingView): void;
  /** Fait défiler les années, de celle-ci à la dernière. */
  play(warming: Warming, from: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  year(): number | null;
  spot(): WarmingSpot | null;
}

/** « +1,3 °C » : un écart, avec son signe. */
export function warmthText(degrees: number, signed = true): string {
  const imperial = getUnitSystem() === 'imperial';
  const value = (imperial ? degrees * 1.8 : degrees).toLocaleString(
    intlLocale(),
    {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      signDisplay: signed ? 'exceptZero' : 'never',
    }
  );
  return `${value.replace('-', '−')}\u00a0${imperial ? '°F' : '°C'}`;
}
export const warmingSpotName = (id: WarmingPlaceId | null): string =>
  t(id ? `warming.place.${id}` : 'moonheat.place.touched');

export const warmingSpot = (
  { places }: WarmingFile,
  view: string | undefined
): WarmingSpot | null => {
  const place = places.find(({ id }) => id === view);
  return place ? { lat: place.lat, lon: place.lon, id: place.id } : null;
};

export const warmingDive = (spot: WarmingSpot | null): DivePlace => ({
  body: WARMING_WORLD,
  name: '',
  // De loin, l'Atlantique et l'Arctique ensemble.
  lat: spot?.lat ?? 45,
  lon: spot?.lon ?? -20,
  diameterKm: spot ? PLACE_FRAME_KM : WORLD_FRAME_KM,
  unmarked: true,
});

let shared: WarmingLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function warmingLayer(env: GlobeEnvironment): WarmingLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): WarmingLayer {
  let marks: GlobeMarks | null = null;
  let shell: WarmingShell | null = null;
  let reading: Promise<Warming> | null = null;
  let warming: Warming | null = null;
  let view: WarmingView | null = null;
  /** La lecture en cours : partie de cette année, à cet instant. */
  let playing: { from: number; at: number } | null = null;
  let inked = false;

  const paint = (year: number, spot: WarmingSpot | null): void => {
    const { aim, at, centre, radiusPx, project, disc, plate, canvas } = marks!;
    aim(env.body(WARMING_WORLD)!);
    const globe = warming!.file.globe[year - warming!.file.first]!;
    canvas.dataset['year'] = String(year);
    const place = spot && at(spot.lat, spot.lon);
    if (spot && place) {
      const here = warmthAt(warming!, spot.lat, spot.lon, year);
      disc(place, 9, '#ffffff', true);
      disc(place, 2.5, '#ffffff');
      plate(
        t('warming.plate', {
          year: String(year),
          heat: here === null ? t('warming.unknown') : warmthText(here),
        }),
        place.x,
        place.y - 28
      );
      return;
    }
    const middle = project(centre);
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    plate(
      t('warming.plate', { year: String(year), heat: warmthText(globe) }),
      middle.x,
      card?.height
        ? card.top - 22
        : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
    );
  };

  env.onFrame(() => {
    const here =
      warming && view && env.target() === WARMING_WORLD
        ? env.body(WARMING_WORLD)
        : undefined;
    if (shell) shell.mesh.visible = !!here;
    if (!marks) return;
    if (!here) {
      if (inked) marks.begin();
      inked = false;
      return;
    }
    const { first } = warming!.file;
    let exact = view!.year;
    if (playing) {
      exact = playing.from + (performance.now() - playing.at) / YEAR_MS;
      const last = lastYear(warming!.file);
      if (exact >= last) {
        exact = last;
        playing = null;
      }
      view = { ...view!, year: Math.floor(exact) };
    }
    shell!.setSea(here.oceanMap());
    shell!.setYear(exact - first);
    marks.begin();
    inked = true;
    paint(view!.year, view!.spot);
  });

  const layer: WarmingLayer = {
    load() {
      if (reading) return reading;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`réchauffement : ${answer.status}`);
        return answer;
      };
      reading = Promise.all([
        read('index.json').then(
          (answer) => answer.json() as Promise<WarmingFile>
        ),
        read('years.webp').then((answer) => answer.blob()),
        loadDeferredMessages(),
      ]).then(async ([file, image]) => ({
        file,
        years: await greyBytes(image, { ...file, count: file.globe.length }),
      }));
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted) {
      takeGlobe(layer);
      const globe = env.body(WARMING_WORLD);
      if (!globe) return;
      warming = next;
      view = wanted;
      playing = null;
      shell ??= new WarmingShell(globe, next, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('warming-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    play(next, from) {
      this.show(next, { year: from, spot: view?.spot ?? null });
      playing = { from, at: performance.now() };
    },
    pause() {
      playing = null;
    },
    hide() {
      view = null;
      playing = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => view !== null,
    isPlaying: () => playing !== null,
    year: () => view?.year ?? null,
    spot: () => view?.spot ?? null,
  };
  return layer;
}
