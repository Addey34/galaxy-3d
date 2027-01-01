/**
 * LES TSUNAMIS SUR LE GLOBE DE LA TERRE (lot 67). Couche d'instrument 2D, jamais un objet de la scène :
 *  - un tsunami raconté : le front de la vague à la date de la scène (calculé d'après la profondeur de l'eau), un cercle toutes les trois heures
 *    derrière lui, et chaque côte touchée, grise avant la vague, colorée par la hauteur de l'eau après ;
 *  - tous les tsunamis connus, ou les grands séismes, chacun à sa place.
 *
 * Partagée par la fiche (`ui/tsunamisBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import {
  arrivalOf,
  frontLegs,
  GREAT_QUAKE_IDS,
  heightRank,
  lastHour,
  TSUNAMI_IDS,
  type CoastRow,
  type FrontLeg,
  type ToldQuake,
  type ToldTsunami,
  type TsunamiId,
  type TsunamiIndex,
  type TsunamiView,
} from '@/core/tsunamis';
import { intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  HALO,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { DivePlace } from './placeDive';

/** Du jaune pâle au rouge sombre : la hauteur de l'eau, par rang (`heightRank`). */
export const HEIGHT_INKS = [
  '#fff6c2',
  '#ffd25e',
  '#ff9a3d',
  '#f2542d',
  '#c2185b',
] as const;
/** Séisme, volcan, glissement de terrain, autre ou inconnue. */
export const CAUSE_INKS = ['#7cc7ff', '#ff8a3d', '#c9f27b', '#c9ced6'] as const;
export const DEADLY_INK = '#f2542d';
export const STRONG_INK = '#ffd25e';
/** Un séisme « très meurtrier », morts. */
export const DEADLY = 10_000;
const RING_MINUTES = 180;
/** Le milieu de la mer que traverse chaque vague : latitude, longitude. La baie de Lituya se regarde de près. */
const OCEANS: Record<
  Exclude<TsunamiId, 'lituya-1958'>,
  readonly [number, number]
> = {
  'lisbon-1755': [32, -32],
  'krakatoa-1883': [-12, 88],
  'sanriku-1896': [22, 172],
  'aleutians-1946': [22, -165],
  'chile-1960': [-12, -118],
  'alaska-1964': [28, -152],
  'sumatra-2004': [0, 82],
  'japan-2011': [22, 170],
  'tonga-2022': [-5, -178],
  'kamchatka-2025': [25, 178],
};

/** Un tsunami raconté, avec ses relevés. */
export interface TsunamiStory {
  told: ToldTsunami;
  coasts: readonly CoastRow[];
  front: Uint16Array | null;
  hours: number;
}

export const isToldTsunami = (view: string): boolean =>
  (TSUNAMI_IDS as readonly string[]).includes(view);
export const isToldQuake = (view: string): boolean =>
  (GREAT_QUAKE_IDS as readonly string[]).includes(view);

export const tsunamiViewName = (view: TsunamiView): string =>
  t(`tsunamis.view.${view}`);

export interface TsunamiEnvironment extends GlobeEnvironment {
  now(): Date;
  /** La caméra reste au-dessus du même endroit du sol pendant que le temps court. */
  ride(on: boolean): void;
  /** Remet la cible au centre de l'image. */
  recentre(): void;
}

export interface TsunamiLayer {
  /** Lit la liste, une seule fois ; rejette si elle n'est pas venue. */
  load(): Promise<TsunamiIndex>;
  /** Lit les côtes et la route d'un tsunami. */
  story(told: ToldTsunami): Promise<TsunamiStory>;
  /** Montre cette vue, une fois ses relevés lus. `false` si une autre a été demandée entre-temps. */
  show(index: TsunamiIndex, view: TsunamiView): Promise<boolean>;
  /** D'où regarder. `raised` : le globe un peu plus haut, pour que la légende d'une visite ne le couvre pas. */
  dive(
    index: TsunamiIndex,
    view: TsunamiView,
    raised?: boolean
  ): DivePlace | null;
  hide(): void;
  /** Ce qui est montré. */
  shown(): TsunamiView | null;
  /** Le tsunami montré, et les minutes écoulées depuis son départ à la date de la scène. */
  current(): { story: TsunamiStory; minutes: number } | null;
}

let shared: TsunamiLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function tsunamiLayer(env: TsunamiEnvironment): TsunamiLayer {
  return (shared ??= create(env));
}

function create(env: TsunamiEnvironment): TsunamiLayer {
  let marks: GlobeMarks | null = null;
  let reading: Promise<TsunamiIndex> | null = null;
  const stories = new Map<string, Promise<TsunamiStory>>();
  let index: TsunamiIndex | null = null;
  let view: TsunamiView | null = null;
  let story: TsunamiStory | null = null;
  let inked = false;
  let asked = 0;
  let moved = false;
  /** Le front de la minute montrée, et les cercles déjà dessinés (ils ne bougent plus). */
  let front: { minute: number; legs: FrontLeg[] } | null = null;
  const rings = new Map<number, FrontLeg[]>();

  const minutesNow = (told: ToldTsunami): number =>
    (env.now().getTime() - Date.parse(told.at)) / 60_000;

  const trace = (legs: readonly FrontLeg[]): Spot | null => {
    const { ctx, at } = marks!;
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    let best: Spot | null = null;
    let least = Infinity;
    ctx!.beginPath();
    for (const [lat1, lon1, lat2, lon2] of legs) {
      const a = at(lat1, lon1);
      const b = at(lat2, lon2);
      if (!a || !b) continue;
      ctx!.moveTo(a.x, a.y);
      ctx!.lineTo(b.x, b.y);
      const far = Math.hypot(a.x - middle.x, a.y - middle.y);
      if (far < least) {
        least = far;
        best = a;
      }
    }
    return best;
  };
  const stroke = (width: number, ink: string): void => {
    marks!.ctx!.lineWidth = width;
    marks!.ctx!.strokeStyle = ink;
    marks!.ctx!.stroke();
  };

  /** Le trait des côtes : sous les nuages ou du côté de la nuit, on sait encore où sont les terres. */
  const paintCoasts = ({ coasts }: TsunamiIndex): void => {
    const { ctx, at } = marks!;
    ctx!.beginPath();
    for (const line of coasts) {
      let drawing = false;
      for (let i = 0; i < line.length; i += 2) {
        const spot = at(line[i]!, line[i + 1]!);
        if (spot && drawing) ctx!.lineTo(spot.x, spot.y);
        else if (spot) ctx!.moveTo(spot.x, spot.y);
        drawing = !!spot;
      }
    }
    ctx!.lineJoin = 'round';
    stroke(1, 'rgba(214, 226, 240, 0.5)');
  };

  const paintStory = ({ told, coasts, front: times }: TsunamiStory): void => {
    const { ctx, at, disc, canvas } = marks!;
    const minutes = minutesNow(told);
    const running = minutes >= 0;
    let seen = 0;
    let hit = 0;
    for (const row of coasts) {
      const spot = at(row[1], row[2]);
      if (!spot) continue;
      seen++;
      const when = arrivalOf(row);
      // Sans heure, ni relevée ni calculée (une baie fermée) : la côte est montrée touchée dès le départ.
      const wet = running && (when === null || when <= minutes);
      const rank = row[3] === null ? 0 : heightRank(row[3]);
      if (wet) {
        hit++;
        disc(spot, 3 + rank * 1.3, HEIGHT_INKS[rank]!);
      } else disc(spot, 2.2, 'rgba(200, 206, 216, 0.75)');
    }
    if (times && running) {
      ctx!.lineCap = 'round';
      ctx!.font = '600 12px sans-serif';
      ctx!.textAlign = 'center';
      ctx!.textBaseline = 'middle';
      for (let at3 = RING_MINUTES; at3 < minutes; at3 += RING_MINUTES) {
        if (at3 > story!.hours * 60) break;
        let legs = rings.get(at3);
        if (!legs) rings.set(at3, (legs = frontLegs(times, at3)));
        const label = trace(legs);
        stroke(1.2, 'rgba(190, 235, 255, 0.5)');
        if (!label) continue;
        const text = `${(at3 / 60).toLocaleString(intlLocale())}\u00a0h`;
        ctx!.lineWidth = 4;
        ctx!.strokeStyle = HALO;
        ctx!.strokeText(text, label.x, label.y);
        ctx!.fillStyle = '#d6f2ff';
        ctx!.fillText(text, label.x, label.y);
      }
      const minute = Math.round(minutes);
      if (front?.minute !== minute)
        front = { minute, legs: frontLegs(times, minute) };
      if (front.legs.length) {
        trace(front.legs);
        stroke(7, 'rgba(90, 200, 255, 0.35)');
        stroke(2.6, '#ffffff');
      }
      canvas.dataset['front'] = String(front.legs.length);
    } else canvas.dataset['front'] = '0';
    const from = at(told.lat, told.lon);
    if (from) {
      disc(from, 9, '#ffffff', true);
      disc(from, 3, '#ffffff');
    }
    canvas.dataset['marks'] = String(seen);
    canvas.dataset['wet'] = String(hit);
  };

  const paintAll = (list: TsunamiIndex): void => {
    const { at, disc, canvas } = marks!;
    let seen = 0;
    if (view === 'tsunamis') {
      // Les plus hauts par-dessus les autres.
      for (const [, lat, lon, height, cause] of list.tsunamis) {
        const spot = at(lat, lon);
        if (!spot) continue;
        seen++;
        disc(
          spot,
          2.4 + (height === null ? 0 : heightRank(height)) * 1.5,
          CAUSE_INKS[cause]
        );
      }
    } else {
      const only = list.toldQuakes.find(({ id }) => id === view);
      for (const [year, lat, lon, magnitude, deaths] of list.quakes) {
        const spot = at(lat, lon);
        if (!spot) continue;
        seen++;
        const chosen = only?.year === year;
        if (only && !chosen) disc(spot, 2.2, 'rgba(200, 206, 216, 0.75)');
        else
          disc(
            spot,
            3 + Math.max(0, (magnitude ?? 7) - 7) * 2.6,
            (deaths ?? 0) >= DEADLY ? DEADLY_INK : STRONG_INK
          );
      }
      const spot = only && at(only.lat, only.lon);
      if (spot) {
        disc(spot, 7, DEADLY_INK);
        disc(spot, 15, '#ffffff', true);
        marks!.plate(tsunamiViewName(only.id), spot.x, spot.y - 32);
      }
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
    // De près, ce trait au demi-degré serait faux.
    if (!story || story.front) paintCoasts(index);
    if (story) paintStory(story);
    else paintAll(index);
    canvas.dataset['view'] = view!;
  });

  const read = async (told: ToldTsunami): Promise<TsunamiStory> => {
    const [coasts, front] = await Promise.all(
      [`${told.id}.json`, ...(told.front ? [`${told.id}.bin`] : [])].map(
        async (name) => {
          const answer = await fetch(`/assets/tsunamis/${name}`);
          if (!answer.ok) throw new Error(`${name} : ${answer.status}`);
          return name.endsWith('.bin') ? answer.arrayBuffer() : answer.json();
        }
      )
    );
    const { places } = coasts as { places: readonly CoastRow[] };
    return {
      told,
      coasts: [...places].reverse(),
      front: front ? new Uint16Array(front as ArrayBuffer) : null,
      hours: lastHour(places),
    };
  };
  const toldOf = (list: TsunamiIndex, which: string) =>
    list.told.find(({ id }) => id === which);

  const layer: TsunamiLayer = {
    load() {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/tsunamis/index.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`tsunamis : ${answer.status}`);
        return answer.json() as Promise<TsunamiIndex>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    story(told) {
      let known = stories.get(told.id);
      if (!known) {
        known = read(told);
        stories.set(told.id, known);
        known.catch(() => stories.delete(told.id));
      }
      return known;
    },
    async show(list, next) {
      const mine = ++asked;
      const told = toldOf(list, next);
      const read = told ? await layer.story(told) : null;
      if (mine !== asked) return false;
      index = list;
      view = next;
      story = read;
      front = null;
      rings.clear();
      env.ride(!!read);
      marks ??= createGlobeMarks('tsunamis-overlay', env.camera);
      marks.canvas.hidden = false;
      return true;
    },
    dive(list, next, raised = false) {
      moved = raised;
      const place: ToldTsunami | ToldQuake | undefined =
        toldOf(list, next) ?? list.toldQuakes.find(({ id }) => id === next);
      const frame = (lat: number, lon: number, km: number): DivePlace => ({
        body: 'earth',
        name: '',
        lat,
        lon,
        diameterKm: km,
        unmarked: true,
        ...(raised
          ? { lensShift: [0, -Math.round(window.innerHeight * 0.13)] as const }
          : {}),
      });
      // La ceinture de feu du Pacifique, où se trouvent la plupart d'entre eux.
      if (!place) return frame(10, next === 'quakes' ? 110 : 165, 11_000);
      if (next === 'lituya-1958') return frame(place.lat, place.lon, 900);
      return isToldQuake(next)
        ? frame(place.lat, place.lon, 5000)
        : frame(...OCEANS[next as Exclude<TsunamiId, 'lituya-1958'>], 9000);
    },
    hide() {
      asked++;
      if (story) env.ride(false);
      if (moved) env.recentre();
      moved = false;
      view = null;
      story = null;
      if (marks) marks.canvas.hidden = true;
    },
    shown: () => view,
    current: () => story && { story, minutes: minutesNow(story.told) },
  };
  return layer;
}
