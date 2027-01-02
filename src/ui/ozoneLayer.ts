/**
 * L'OZONE SUR LE GLOBE (lot 86) : la carte d'une année ou d'un jour célèbre (`components/celestial/OzoneShell`), les années qui défilent, et
 * l'endroit touché.
 *
 * Partagée par la fiche (`ui/ozoneBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import * as THREE from 'three';
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { OzoneShell } from '@/components/celestial/OzoneShell';
import { formatIsoDay } from '@/core/dateText';
import {
  DOBSON_MM,
  ozoneArea,
  ozoneAt,
  ozoneDay,
  ozoneYear,
  type Ozone,
  type OzoneFile,
} from '@/core/ozoneHole';
import { getUnitSystem } from '@/core/units';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type FrameEnvironment,
  frameGlobe,
  type GlobeMarks,
  takeGlobe,
} from './globeMarks';
import { greyBytes } from './greyImage';
import { extentText } from './heightText';

export const OZONE_WORLD = 'earth';
const DATA = '/assets/ozone-hole';
/** Une année de l'histoire, en ms de lecture. */
const YEAR_MS = 320;
const BAR_PX = 112;

export interface OzoneSpot {
  lat: number;
  lon: number;
}
export interface OzoneLayer {
  /** Lit les cartes, une seule fois ; rejette si elles ne sont pas venues. */
  load(): Promise<Ozone>;
  /** `map` : le rang de la carte, une année ou un jour célèbre. */
  show(ozone: Ozone, map: number, spot?: OzoneSpot | null): void;
  /** Va voir le pôle Sud, dans la place que la fiche ou la légende d'une visite laisse libre. */
  frame(over: 'card' | 'caption'): Promise<void>;
  /** Fait défiler les années, de celle-ci à la dernière. */
  play(ozone: Ozone, from: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  map(): number | null;
  spot(): OzoneSpot | null;
}

/** « 2,9 mm » : l'épaisseur de l'ozone ramené au sol. */
export function thicknessText(dobson: number): string {
  const imperial = getUnitSystem() === 'imperial';
  return (dobson * DOBSON_MM * (imperial ? 1 / 25.4 : 1)).toLocaleString(
    intlLocale(),
    {
      style: 'unit',
      unit: imperial ? 'inch' : 'millimeter',
      maximumFractionDigits: imperial ? 2 : 1,
    }
  );
}
/** « 2006 », ou « 9 septembre 2000 » pour un jour célèbre. */
export function ozoneDate(file: OzoneFile, map: number): string {
  const day = ozoneDay(file, map);
  return day
    ? formatIsoDay(file.days[day].date, getLocale(), intlLocale())
    : String(ozoneYear(file, map));
}
/** « 2006 : 26,6 millions de km² ». */
export function holeText(file: OzoneFile, map: number): string {
  const area = ozoneArea(file, map);
  return t('ozone.now', {
    date: ozoneDate(file, map),
    area: area === null ? t('ozone.unknown') : extentText(area),
  });
}
export const spotText = (
  ozone: Ozone,
  { lat, lon }: OzoneSpot,
  map: number
): string => {
  const here = ozoneAt(ozone, lat, lon, map);
  return here === null
    ? t('ozone.here.unknown')
    : t('ozone.here', { thickness: thicknessText(here), dobson: String(here) });
};

/** D'où l'on regarde : un peu de côté, pour reconnaître l'Amérique du Sud et l'Antarctique. */
const VIEW = { lat: -82, lon: -45, reach: 0.84 };

let shared: OzoneLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function ozoneLayer(env: FrameEnvironment): OzoneLayer {
  return (shared ??= create(env));
}

function create(env: FrameEnvironment): OzoneLayer {
  let marks: GlobeMarks | null = null;
  let shell: OzoneShell | null = null;
  let reading: Promise<Ozone> | null = null;
  let ozone: Ozone | null = null;
  let view: { map: number; spot: OzoneSpot | null } | null = null;
  /** La lecture en cours : partie de cette année, à cet instant. */
  let playing: { from: number; at: number } | null = null;
  /** La couche tient la borne de recul et le décalage de l'objectif. */
  let framed = false;
  let inked = false;

  /** L'année mesurée la plus proche, dans ce sens : une année sans mesure se traverse. */
  const measured = (from: number, step: 1 | -1): number => {
    const { years } = ozone!.file;
    let map = from;
    while (years[map] === null) map += step;
    return map;
  };

  const paint = (): void => {
    const { aim, at, centre, radiusPx, project, disc, plate, canvas } = marks!;
    aim(env.body(OZONE_WORLD)!);
    const { map, spot } = view!;
    canvas.dataset['map'] = String(map);
    const place = spot && at(spot.lat, spot.lon);
    if (spot && place) {
      const here = ozoneAt(ozone!, spot.lat, spot.lon, map);
      disc(place, 9, '#ffffff', true);
      disc(place, 2.5, '#ffffff');
      plate(
        here === null ? t('ozone.unknown') : thicknessText(here),
        place.x,
        place.y - 28
      );
    }
    const middle = project(centre);
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    plate(
      holeText(ozone!.file, map),
      middle.x,
      card?.height
        ? card.top - 22
        : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
    );
  };

  env.onFrame(() => {
    const here =
      ozone && view && env.target() === OZONE_WORLD
        ? env.body(OZONE_WORLD)
        : undefined;
    if (shell) shell.mesh.visible = !!here;
    if (!marks) return;
    if (!here) {
      if (inked) marks.begin();
      inked = false;
      return;
    }
    shell!.setSea(here.oceanMap());
    if (playing) {
      const last = ozone!.file.years.length - 1;
      const exact = Math.min(
        last,
        playing.from + (performance.now() - playing.at) / YEAR_MS
      );
      view!.map = Math.floor(exact);
      const from = measured(view!.map, -1);
      const to = measured(Math.min(last, view!.map + 1), 1);
      shell!.setMaps(from, to, to > from ? (exact - from) / (to - from) : 0);
      if (exact === last) playing = null;
    } else shell!.setMaps(view!.map, view!.map, 0);
    marks.begin();
    inked = true;
    paint();
  });

  const layer: OzoneLayer = {
    load() {
      if (reading) return reading;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`ozone : ${answer.status}`);
        return answer;
      };
      reading = Promise.all([
        read('index.json').then(
          (answer) => answer.json() as Promise<OzoneFile>
        ),
        read('years.webp').then((answer) => answer.blob()),
        loadDeferredMessages(),
      ]).then(async ([file, image]) => ({
        file,
        maps: await greyBytes(image, file),
      }));
      // Une carte qui n'est pas venue se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, map, spot = view?.spot ?? null) {
      takeGlobe(layer);
      const globe = env.body(OZONE_WORLD);
      if (!globe) return;
      ozone = next;
      view = { map, spot };
      playing = null;
      shell ??= new OzoneShell(globe, next, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('ozone-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    async frame(over) {
      const globe = env.body(OZONE_WORLD);
      if (!globe || !view) return;
      framed = true;
      const centre = globe.group.getWorldPosition(new THREE.Vector3());
      await frameGlobe(env.cameraSystem, globe, {
        over,
        direction: globe
          .surfacePointToWorld(VIEW.lat, VIEW.lon)
          .sub(centre)
          .normalize(),
        reach: VIEW.reach,
      });
    },
    play(next, from) {
      layer.show(next, from);
      playing = { from, at: performance.now() };
    },
    pause() {
      playing = null;
    },
    hide() {
      if (framed) {
        env.cameraSystem.setLensShift(0, 0);
        env.cameraSystem.viewWide(null);
        framed = false;
      }
      view = null;
      playing = null;
      if (shell) shell.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => view !== null,
    isPlaying: () => playing !== null,
    map: () => view?.map ?? null,
    spot: () => view?.spot ?? null,
  };
  return layer;
}
