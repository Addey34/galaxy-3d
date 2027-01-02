/**
 * LES GRANDS VOYAGEURS, SUR LE GLOBE (lot 79) : le chemin d'un animal suivi par une balise, ou les dix à la fois au fil d'une même année. Le
 * calcul est `core/travellers`.
 *
 * Partagée par la fiche (`ui/travellersBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { PlainMapShell } from '@/components/celestial/PlainMapShell';
import { formatDateText } from '@/core/dateText';
import {
  lastDay,
  PAIRED,
  placeAt,
  seasonDay,
  travelDate,
  YEAR_DAYS,
  type Traveller,
  type TravellerId,
  type TravellersFile,
} from '@/core/travellers';
import { convertDistanceKm } from '@/core/units';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
  takeGlobe,
} from './globeMarks';
import type { DivePlace } from './placeDive';

export const TRAVEL_WORLD = 'earth';
const DATA = '/assets/travellers/tracks.json';
/** Un voyage entier, ou l'année des dix, en ms de lecture. */
const PLAY_MS = 22_000;
/** La trace laissée quand les dix voyagent ensemble, en jours. */
const TAIL_DAYS = 30;
const BAR_PX = 112;
const INK = '#ffd24a';
const PAIR_INK = '#7fe3ff';
const PALE = '#ffffff73';

/** D'où regarder chaque voyage : latitude, longitude, et la largeur de la vue ; un peu à l'est, la fiche couvre la droite de l'écran. */
const VIEW: Record<TravellerId, readonly [number, number, number]> = {
  'gull-atlantic': [15, -6, 3600],
  'gull-pacific': [18, -40, 3600],
  godwit: [10, -178, 3600],
  whale: [-48, 165, 2300],
  turtle: [-12, 60, 2200],
  penguin: [-58, 8, 2000],
  stork: [30, 36, 2200],
  osprey: [14, -55, 2500],
  cuckoo: [28, 46, 2400],
  zebra: [-20.75, 24.75, 170],
};
const ALL_VIEW = [2, 42, 3800] as const;

export interface TravellerLayer {
  /** Lit les voyages, une seule fois ; rejette s'ils ne sont pas venus. */
  load(): Promise<TravellersFile>;
  /** Un voyage, ou les dix (`null`), à partir de ce jour. */
  show(
    file: TravellersFile,
    id: TravellerId | null,
    day?: number,
    play?: boolean
  ): void;
  seek(day: number): void;
  play(): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  day(): number;
  /** Le voyage suivi ; `null` : les dix. */
  current(): Traveller | null;
}

export const travellerName = (id: TravellerId): string =>
  t(`travellers.name.${id}`);

export function kmText(km: number): string {
  const { value, unit } = convertDistanceKm(km);
  const step = value >= 1000 ? 100 : 10;
  return `${(Math.round(value / step) * step).toLocaleString(intlLocale())} ${unit}`;
}

/** Le dernier jour de la lecture : celui du voyage, ou de l'année. */
export const endOf = (traveller: Traveller | null): number =>
  traveller ? lastDay(traveller) : YEAR_DAYS - 1;

/** « 2 octobre 2013 » ; sans année quand dix années se superposent. */
export function dayText(traveller: Traveller | null, day: number): string {
  const date = traveller
    ? travelDate(traveller, day)
    : new Date(Date.UTC(2001, 0, 1 + Math.floor(day)));
  return formatDateText(
    date,
    {
      day: 'numeric',
      month: 'long',
      ...(traveller ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    },
    getLocale(),
    intlLocale()
  );
}

export function travellerDive(id: TravellerId | null): DivePlace {
  const [lat, lon, diameterKm] = id ? VIEW[id] : ALL_VIEW;
  return {
    body: TRAVEL_WORLD,
    name: '',
    lat,
    lon,
    diameterKm,
    unmarked: true,
  };
}

let shared: TravellerLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function travellerLayer(env: GlobeEnvironment): TravellerLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): TravellerLayer {
  let marks: GlobeMarks | null = null;
  let ground: PlainMapShell | null = null;
  let reading: Promise<TravellersFile> | null = null;
  let file: TravellersFile | null = null;
  let chosen: Traveller | null = null;
  let shown = false;
  let day = 0;
  /** La lecture en cours : partie de ce jour, à cet instant. */
  let playing: { from: number; at: number } | null = null;
  let inked = false;

  const advance = (): void => {
    if (!playing) return;
    const end = endOf(chosen);
    day =
      playing.from + ((performance.now() - playing.at) / PLAY_MS) * (end + 1);
    if (day >= end) {
      day = end;
      playing = null;
    }
  };

  const trail = (
    traveller: Traveller,
    from: number,
    to: number,
    ink: string,
    width: number
  ): void => {
    const { at, ctx } = marks!;
    if (to <= from) return;
    ctx!.beginPath();
    let before: Spot | null = null;
    for (let k = from; ; k = Math.min(to, k + 0.5)) {
      const { lat, lon } = placeAt(traveller, k);
      const here = at(lat, lon);
      if (here && before) ctx!.lineTo(here.x, here.y);
      else if (here) ctx!.moveTo(here.x, here.y);
      before = here;
      if (k >= to) break;
    }
    ctx!.lineWidth = width;
    ctx!.strokeStyle = ink;
    ctx!.lineJoin = 'round';
    ctx!.stroke();
  };

  /** Un voyage suivi : tout son chemin en pâle, ce qui est fait en couleur, et l'animal. */
  const paintOne = (
    traveller: Traveller,
    ink: string,
    dated: boolean
  ): void => {
    const { at, disc, plate } = marks!;
    const now = Math.min(day, lastDay(traveller));
    trail(traveller, 0, lastDay(traveller), PALE, 1.4);
    trail(traveller, 0, now, '#080a12cc', 5.5);
    trail(traveller, 0, now, ink, 2.6);
    const home = at(traveller.lats[0]!, traveller.lons[0]!);
    if (home) disc(home, 7, '#ffffff', true);
    const { lat, lon } = placeAt(traveller, now);
    const here = at(lat, lon);
    if (!here) return;
    disc(here, 6, ink);
    plate(travellerName(traveller.id), here.x, here.y - 24);
    if (dated) plate(dayText(traveller, day), here.x, here.y + 24);
  };

  const paint = (): void => {
    const { begin, aim, at, disc, plate, centre, radiusPx, project } = marks!;
    begin();
    inked = true;
    if (!marks!.ctx) return;
    aim(env.body(TRAVEL_WORLD)!);
    marks!.canvas.dataset['day'] = String(Math.floor(day));
    marks!.canvas.dataset['traveller'] = chosen?.id ?? '';
    if (chosen) {
      const mate = PAIRED[chosen.id];
      const other = file!.travellers.find(({ id }) => id === mate);
      if (other) paintOne(other, PAIR_INK, false);
      paintOne(chosen, INK, true);
      return;
    }
    const named: Spot[] = [];
    for (const traveller of file!.travellers) {
      const now = seasonDay(traveller, Math.floor(day));
      if (now === null) continue;
      const exact = Math.min(lastDay(traveller), now + (day % 1));
      trail(traveller, Math.max(0, exact - TAIL_DAYS), exact, INK, 2.2);
      const { lat, lon } = placeAt(traveller, exact);
      const here = at(lat, lon);
      if (!here) continue;
      disc(here, 5.5, INK);
      // Deux voisins : le nom du second passe dessous.
      const tight = named.some(
        ({ x, y }) => Math.abs(x - here.x) < 190 && Math.abs(y - here.y) < 26
      );
      named.push(here);
      plate(travellerName(traveller.id), here.x, here.y + (tight ? 22 : -22));
    }
    const middle = project(centre);
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    plate(
      dayText(chosen, day),
      middle.x,
      card?.height
        ? card.top - 22
        : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
    );
  };

  env.onFrame(() => {
    if (!marks) return;
    const globe =
      shown && env.target() === TRAVEL_WORLD
        ? env.body(TRAVEL_WORLD)
        : undefined;
    if (ground) ground.mesh.visible = !!globe;
    if (globe) {
      ground?.setSea(globe.oceanMap());
      advance();
      paint();
    } else if (inked) {
      marks.begin();
      inked = false;
    }
  });

  const layer: TravellerLayer = {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch(DATA).then((answer) => {
          if (!answer.ok) throw new Error(`voyages : ${answer.status}`);
          return answer.json() as Promise<TravellersFile>;
        }),
        loadDeferredMessages(),
      ]).then(([read]) => read);
      // Un fichier qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, id, from = 0, play = true) {
      takeGlobe(layer);
      file = next;
      chosen = next.travellers.find((one) => one.id === id) ?? null;
      shown = true;
      day = Math.min(from, endOf(chosen));
      playing = play ? { from: day, at: performance.now() } : null;
      const globe = env.body(TRAVEL_WORLD);
      if (globe) {
        ground ??= new PlainMapShell(globe, DATA_OVERLAY_ORDER);
        marks ??= createGlobeMarks('travellers-overlay', env.camera);
        marks.canvas.hidden = false;
      }
    },
    seek(to) {
      day = to;
      playing = null;
    },
    play() {
      if (!shown) return;
      playing = {
        from: day >= endOf(chosen) ? 0 : day,
        at: performance.now(),
      };
    },
    pause() {
      playing = null;
    },
    hide() {
      shown = false;
      playing = null;
      if (ground) ground.mesh.visible = false;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => shown,
    isPlaying: () => playing !== null,
    day: () => day,
    current: () => chosen,
  };
  return layer;
}
