/**
 * LE PÔLE NORD QUI SE PROMÈNE, SUR LE GLOBE (lot 76) : des aiguilles de boussole semées partout, le chemin du pôle magnétique depuis 1590, et la
 * boussole de l'endroit choisi, qui ne montre pas le vrai nord. Le calcul est `core/magneticPole`.
 *
 * Partagée par la fiche (`ui/magneticBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { PlainMapShell } from '@/components/celestial/PlainMapShell';
import {
  declinationDeg,
  lastPoleYear,
  magneticFieldAt,
  needleSpots,
  poleAt,
  poleSpeedKm,
  stepFrom,
  type CompassPlaceId,
  type MagneticFile,
} from '@/core/magneticPole';
import { convertDistanceKm } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  HALO,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
  takeGlobe,
} from './globeMarks';
import type { OverlayText } from './instrumentCanvas';
import type { DivePlace } from './placeDive';

export const MAGNETIC_WORLD = 'earth';
/** Une année de l'histoire, en ms de lecture : vite tant que le pôle traîne, plus lentement depuis que les boussoles se calculent. */
const OLD_YEAR_MS = 30;
const YEAR_MS = 170;
const WORLD_FRAME_KM = 2100;
const PLACE_FRAME_KM = 900;
/** Entre deux aiguilles, en degrés, de loin puis de près ; et la place qu'il leur faut à l'écran. */
const NEEDLE_STEPS = [6, 9, 14] as const;
const NEEDLE_ROOM_PX = 44;
/** La moitié d'une aiguille, au plus : de près, elles ne barrent pas l'écran. */
const NEEDLE_PX = 24;
const COMPASS_PX = 40;
const BAR_PX = 112;
const NORTH_INK = '#ff5a4d';
const TAIL_INK = '#f4f6fb';
const OLD_INK = '#bcd4ff';
const PATH_INK = '#ffb24a';
/** Les années écrites le long du chemin. */
const DATED = [1600, 1700, 1800, 1900, 1950, 2000];

export interface CompassSpot {
  lat: number;
  lon: number;
  /** Un lieu raconté, ou un endroit touché. */
  id: CompassPlaceId | null;
}
export interface MagneticView {
  readonly year: number;
  readonly spot: CompassSpot | null;
}
export interface MagneticLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<MagneticFile>;
  show(file: MagneticFile, view: MagneticView): void;
  /** Fait défiler les années, de celle-ci à la dernière. */
  play(file: MagneticFile, from: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  year(): number | null;
  spot(): CompassSpot | null;
}

/** « 16° à l'est du vrai nord » : où pointe la boussole. */
export function compassText(degrees: number): string {
  const angle = Math.round(Math.abs(degrees));
  return angle
    ? t(degrees < 0 ? 'compass.west' : 'compass.east', {
        angle: angle.toLocaleString(intlLocale()),
      })
    : t('compass.true');
}
export function kmText(km: number): string {
  const { value, unit } = convertDistanceKm(km);
  return `${value.toLocaleString(intlLocale(), {
    maximumFractionDigits: value < 10 ? 1 : 0,
  })}\u00a0${unit}`;
}
export const compassPlaceName = (id: CompassPlaceId | null): string =>
  t(id ? `compass.place.${id}` : 'moonheat.place.touched');

export const compassSpot = (
  { places }: MagneticFile,
  id: string | undefined
): CompassSpot | null => places.find((place) => place.id === id) ?? null;

export const compassDive = (spot: CompassSpot | null): DivePlace => ({
  body: MAGNETIC_WORLD,
  name: '',
  // De loin : le Canada, le pôle et la Sibérie ensemble.
  lat: spot?.lat ?? 79,
  lon: spot?.lon ?? -100,
  diameterKm: spot ? PLACE_FRAME_KM : WORLD_FRAME_KM,
  unmarked: true,
});

let shared: MagneticLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function magneticLayer(env: GlobeEnvironment): MagneticLayer {
  return (shared ??= create(env));
}

interface Needle {
  lat: number;
  lon: number;
  bearing: number;
}

function create(env: GlobeEnvironment): MagneticLayer {
  let file: MagneticFile | null = null;
  let view: MagneticView | null = null;
  let marks: GlobeMarks | null = null;
  let ground: PlainMapShell | null = null;
  let reading: Promise<MagneticFile> | null = null;
  /** La lecture en cours : partie de cette année, à cet instant. */
  let playing: { from: number; at: number } | null = null;
  let inked = false;
  /** Les aiguilles de cette année et de cet écart : elles ne se calculent qu'une fois. */
  let needles: { key: string; list: Needle[] } = { key: '', list: [] };

  const needlesAt = (year: number, step: number): Needle[] => {
    const key = `${year} ${step}`;
    if (needles.key !== key) {
      const field = magneticFieldAt(file!, year);
      needles = {
        key,
        list: needleSpots(step).map(({ lat, lon }) => ({
          lat,
          lon,
          bearing: declinationDeg(field(lat, lon)),
        })),
      };
    }
    return needles.list;
  };

  /** Une aiguille : la moitié rouge vers le nord de la boussole, la blanche à l'opposé. */
  const needle = (middle: Spot, tip: Spot, wide: number): void => {
    const ctx = marks!.ctx!;
    const dx = tip.x - middle.x;
    const dy = tip.y - middle.y;
    const long = Math.hypot(dx, dy) || 1;
    const sx = (-dy / long) * wide;
    const sy = (dx / long) * wide;
    for (const [way, ink] of [
      [-1, TAIL_INK],
      [1, NORTH_INK],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(middle.x + sx, middle.y + sy);
      ctx.lineTo(middle.x + dx * way, middle.y + dy * way);
      ctx.lineTo(middle.x - sx, middle.y - sy);
      ctx.closePath();
      ctx.lineWidth = 1;
      ctx.strokeStyle = HALO;
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fill();
    }
  };

  const path = (pole: 'north' | 'south', year: number): OverlayText[] => {
    const { at, ctx } = marks!;
    const { first } = file!;
    const names: OverlayText[] = [];
    let before: Spot | null = null;
    for (let y = first; y <= year; y++) {
      const { lat, lon } = poleAt(file!, pole, y);
      const here = at(lat, lon);
      if (here && before) {
        ctx!.beginPath();
        ctx!.moveTo(before.x, before.y);
        ctx!.lineTo(here.x, here.y);
        ctx!.lineWidth = 3;
        ctx!.strokeStyle = y > file!.fieldFirst ? PATH_INK : OLD_INK;
        ctx!.stroke();
      }
      before = here;
      if (here && y !== year && DATED.includes(y)) {
        const ink = y >= file!.fieldFirst ? PATH_INK : OLD_INK;
        marks!.disc(here, 3.5, ink);
        names.push([String(y), here.x, here.y + 13, ink]);
      }
    }
    const turn = at(pole === 'north' ? 90 : -90, 0);
    if (turn) {
      marks!.disc(turn, 6, '#ffffff', true);
      names.push([t(`compass.pole.${pole}`), turn.x, turn.y + 17, '#ffffff']);
    }
    if (before) marks!.disc(before, 7, NORTH_INK);
    return names;
  };

  const compass = (spot: CompassSpot, year: number): boolean => {
    const { at, ctx, plate } = marks!;
    const place = at(spot.lat, spot.lon);
    if (!place) return false;
    const known = year >= file!.fieldFirst;
    /** Cette direction du sol, à l'écran, à cette distance de l'endroit. */
    const toward = (bearing: number, px: number): Spot => {
      const next = stepFrom(spot.lat, spot.lon, bearing, 0.5);
      const seen = at(next.lat, next.lon) ?? place;
      const long = Math.hypot(seen.x - place.x, seen.y - place.y) || 1;
      return {
        x: place.x + ((seen.x - place.x) / long) * px,
        y: place.y + ((seen.y - place.y) / long) * px,
      };
    };
    ctx!.beginPath();
    ctx!.arc(place.x, place.y, COMPASS_PX + 6, 0, Math.PI * 2);
    ctx!.fillStyle = 'rgba(8, 10, 18, 0.72)';
    ctx!.fill();
    ctx!.lineWidth = 2;
    ctx!.strokeStyle = '#ffffff';
    ctx!.stroke();
    const up = toward(0, COMPASS_PX + 6);
    ctx!.beginPath();
    ctx!.setLineDash([4, 4]);
    ctx!.moveTo(place.x, place.y);
    ctx!.lineTo(up.x, up.y);
    ctx!.stroke();
    ctx!.setLineDash([]);
    const letter = toward(0, COMPASS_PX + 18);
    ctx!.font = '700 13px sans-serif';
    ctx!.textAlign = 'center';
    ctx!.textBaseline = 'middle';
    ctx!.lineWidth = 3;
    ctx!.strokeStyle = HALO;
    ctx!.strokeText('N', letter.x, letter.y);
    ctx!.fillStyle = '#ffffff';
    ctx!.fillText('N', letter.x, letter.y);
    let text = t('compass.unknown', { first: String(file!.fieldFirst) });
    if (known) {
      const degrees = declinationDeg(
        magneticFieldAt(file!, year)(spot.lat, spot.lon)
      );
      needle(place, toward(degrees, COMPASS_PX), 6);
      text = compassText(degrees);
    }
    plate(
      t('compass.plate', { year: String(year), text }),
      place.x,
      place.y - COMPASS_PX - 42
    );
    return true;
  };

  const paint = ({ year, spot }: MagneticView): void => {
    const { begin, aim, at, centre, radiusPx, project, ctx, room, canvas } =
      marks!;
    begin();
    inked = true;
    if (!ctx) return;
    aim(env.body(MAGNETIC_WORLD)!);
    const perDegree = (radiusPx() * Math.PI) / 180;
    const step =
      NEEDLE_STEPS.find((degrees) => degrees * perDegree > NEEDLE_ROOM_PX) ??
      NEEDLE_STEPS.at(-1)!;
    const half = Math.min(step * 0.3, NEEDLE_PX / perDegree);
    let seen = 0;
    if (year >= file!.fieldFirst)
      for (const { lat, lon, bearing } of needlesAt(year, step)) {
        const middle = at(lat, lon);
        const next = middle && stepFrom(lat, lon, bearing, half);
        const tip = next && at(next.lat, next.lon);
        if (!tip) continue;
        needle(middle, tip, 2.4);
        seen++;
      }
    const names = [...path('north', year), ...path('south', year)];
    const told = spot && compass(spot, year);
    const middle = project(centre);
    if (!told && middle) {
      const card = document
        .querySelector('.stour-card')
        ?.getBoundingClientRect();
      const speed = poleSpeedKm(file!, 'north', year);
      marks!.plate(
        speed === null
          ? String(year)
          : t('compass.speed', { year: String(year), km: kmText(speed) }),
        middle.x,
        card?.height
          ? card.top - 22
          : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
      );
    }
    marks!.write(names, room);
    canvas.dataset['year'] = String(year);
    canvas.dataset['needles'] = String(seen);
  };

  const advance = (): void => {
    if (!playing || !file || !view) return;
    const passed = performance.now() - playing.at;
    const slow = Math.max(0, file.fieldFirst - playing.from);
    const fast = Math.min(slow, passed / OLD_YEAR_MS);
    const last = lastPoleYear(file);
    let year = Math.floor(
      playing.from + fast + Math.max(0, passed - slow * OLD_YEAR_MS) / YEAR_MS
    );
    if (year >= last) {
      year = last;
      playing = null;
    }
    view = { ...view, year };
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      file && view && env.target() === MAGNETIC_WORLD
        ? env.body(MAGNETIC_WORLD)
        : undefined;
    if (ground) ground.mesh.visible = !!globe;
    if (globe) {
      ground?.setSea(globe.oceanMap());
      advance();
      paint(view!);
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const layer: MagneticLayer = {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/magnetic/field.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`pôle magnétique : ${answer.status}`);
        return answer.json() as Promise<MagneticFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted) {
      takeGlobe(layer);
      const globe = env.body(MAGNETIC_WORLD);
      if (!globe) return;
      file = next;
      view = wanted;
      playing = null;
      ground ??= new PlainMapShell(globe, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('magnetic-overlay', env.camera);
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
      if (ground) ground.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => view !== null,
    isPlaying: () => playing !== null,
    year: () => view?.year ?? null,
    spot: () => view?.spot ?? null,
  };
  return layer;
}
