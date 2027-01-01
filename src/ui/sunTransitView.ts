/**
 * LE DISQUE DU SOLEIL ET LA PLANÈTE QUI LE TRAVERSE (lot 65) : une image seule, sans commandes, que le laboratoire et une visite montrent tous
 * les deux. Tout y est à sa vraie place et à sa vraie taille, Mercure comprise, qui n'y fait qu'un point : un cercle aide à la trouver. Les
 * taches sont celles relevées ce jour-là, quand quelqu'un les a comptées.
 */
import {
  sunPoint,
  TRANSIT_PLACES,
  transitSky,
  type SunTransit,
  type TransitPlaceId,
  type TransitPlanet,
} from '@/config/sunTransits';
import { formatIsoDay } from '@/core/dateText';
import {
  contactsOf,
  diskAxes,
  diskView,
  sunFrom,
  type Contacts,
  type GroundPoint,
  type TransitSky,
} from '@/core/sunTransits';
import { spotAngularRadius, type SpotDay } from '@/core/sunSpots';
import { getLocale, intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import Logger from '@/utils/Logger';
import { spotsAt } from './sunSpotRecord';
import './sunTransit.css';

const MINUTE = 60_000;
/** La part de l'image que le rayon du Soleil occupe : il reste la place d'un nom et d'une flèche autour. */
const SUN_SHARE = 0.4;
/** Ce qu'on montre avant le premier contact et après le dernier. */
const MARGIN_MS = 12 * MINUTE;
/** Sous cette taille, en pixels, un cercle aide à trouver la planète. */
const TINY_PX = 3.5;
/** Le Soleil est levé quand son bord haut dépasse l'horizon, l'air compris. */
const SUNRISE_DEG = -50 / 60;
const NIGHT = '#05070d';

export interface TransitPlace extends GroundPoint {
  readonly id: string;
  readonly name: string;
  /** Le fuseau d'une ville : l'heure qu'on y lit à sa montre, depuis qu'il y a des fuseaux. */
  readonly zone?: string | null;
}

export const namedPlace = (id: TransitPlaceId): TransitPlace => ({
  id,
  name: t(`transit.place.${id}`),
  ...TRANSIT_PLACES[id],
});

/** Le nom de la planète tel qu'il ouvre une phrase : « Vénus », « La Terre ». */
export const transitPlanetName = (planet: TransitPlanet): string =>
  planet === 'earth' ? t('transit.theEarth') : bodyDisplayName(planet);

export const dayText = (ms: number): string =>
  formatIsoDay(
    new Date(ms).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );
const hourMinute = (ms: number, timeZone = 'UTC'): string =>
  new Date(ms).toLocaleTimeString(intlLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });

/** Les fuseaux horaires datent de la fin du XIXe siècle : avant, chaque lieu vivait à l'heure de son Soleil. */
const ZONES_SINCE = Date.UTC(1925, 0, 1);
/** L'heure d'un lieu, ou l'heure universelle sans lieu. */
export function clockText(place: TransitPlace | null, ms: number): string {
  if (!place) return `${hourMinute(ms)} UTC`;
  if (place.zone && ms > ZONES_SINCE) return hourMinute(ms, place.zone);
  return hourMinute(ms + (place.lon / 15) * 60 * MINUTE);
}

export interface TransitScene {
  readonly transit: SunTransit;
  readonly place: TransitPlace | null;
  /** Un second lieu, dessiné en pointillé. */
  readonly other: TransitPlace | null;
}

export interface TransitView {
  readonly canvas: HTMLCanvasElement;
  show(scene: TransitScene): void;
  /** De 0 à 1, du début à la fin de ce qu'on montre. */
  seek(share: number): void;
  shareOf(ms: number): number;
  /** La part du passage où le Soleil est levé là-bas ; tout le passage s'il ne l'est jamais. */
  daylight(): readonly [number, number];
  readonly atMs: number;
  /** Les contacts du lieu montré, et ceux du second. */
  contacts(): readonly [Contacts, Contacts | null];
  isUp(ms: number): boolean;
  /** Ce qu'on voit à cet instant, en une phrase. */
  story(): string;
  draw(): void;
  dispose(): void;
}

interface Track {
  readonly place: TransitPlace | null;
  readonly contacts: Contacts;
  readonly path: readonly { x: number; y: number }[];
}

export function createTransitView(): TransitView {
  const canvas = document.createElement('canvas');
  canvas.className = 'transit-canvas';
  canvas.setAttribute('role', 'img');
  let scene: TransitScene | null = null;
  let sky: TransitSky | null = null;
  let moon: TransitSky | null = null;
  let tracks: Track[] = [];
  let [from, to, now] = [0, 1, 0];
  let spots: SpotDay | null = null;
  let token = 0;

  const follow = (place: TransitPlace | null): Track => {
    const contacts = contactsOf(sky!, scene!.transit.middleMs, place);
    const start = contacts.first ?? contacts.middle - 30 * MINUTE;
    const end = contacts.fourth ?? contacts.middle + 30 * MINUTE;
    const path = Array.from({ length: 25 }, (_, i) =>
      diskView(sky!, start + ((end - start) * i) / 24, place)
    );
    return { place, contacts, path };
  };

  const altitude = (ms: number): number | null =>
    scene?.place && sky ? sunFrom(sky, ms, scene.place).altDeg : null;
  const isUp = (ms: number): boolean => (altitude(ms) ?? 90) > SUNRISE_DEG;

  const planetName = (): string => transitPlanetName(scene!.transit.planet);

  /** Le milieu du passage, ou l'instant le plus proche où le Soleil est levé. */
  const bestMoment = (middle: number): number => {
    let best = middle;
    let gap = isUp(middle) ? 0 : Infinity;
    for (
      let ms = from + MARGIN_MS;
      gap && ms <= to - MARGIN_MS;
      ms += 5 * MINUTE
    )
      if (Math.abs(ms - middle) < gap && isUp(ms)) {
        best = ms;
        gap = Math.abs(ms - middle);
      }
    return best;
  };

  function story(): string {
    if (!scene || !sky) return '';
    const { place } = scene;
    const view = diskView(sky, now, place);
    const height = altitude(now);
    const where =
      view.gap > 1 + view.size
        ? 'off'
        : view.gap > 1 - view.size
          ? 'edge'
          : 'on';
    return [
      place
        ? t('transit.nowAt', {
            day: dayText(now + (place.lon / 15) * 60 * MINUTE),
            time: clockText(place, now),
            place: place.name,
          })
        : t(
            scene.transit.from === 'mars'
              ? 'transit.nowMars'
              : 'transit.nowCentre',
            { day: dayText(now), time: clockText(null, now) }
          ),
      height !== null &&
        (height >= 0.5
          ? t('transit.sunUp', {
              deg: Math.round(height).toLocaleString(intlLocale()),
            })
          : t(isUp(now) ? 'transit.sunLow' : 'transit.sunDown')),
      t(`transit.where.${where}`, { planet: planetName() }),
    ]
      .filter(Boolean)
      .join(' ');
  }

  function draw(): void {
    const box = canvas.getBoundingClientRect();
    if (!scene || !sky || box.width < 2) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = [
      Math.round(box.width * scale),
      Math.round(box.height * scale),
    ];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    const [cx, cy] = [box.width / 2, box.height / 2];
    const r = Math.min(box.width, box.height) * SUN_SHARE;
    const X = (x: number): number => cx + x * r;
    const Y = (y: number): number => cy - y * r;
    pen.fillStyle = NIGHT;
    pen.fillRect(0, 0, box.width, box.height);

    // Le bord du Soleil est plus sombre que son centre : on y voit moins profond dans un gaz plus froid.
    const glow = pen.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (let i = 0; i <= 10; i++) {
      const q = i / 10;
      const light = 1 - 0.6 * (1 - Math.sqrt(1 - q * q));
      glow.addColorStop(
        q,
        `rgb(${Math.round(255 * light ** 0.45)},${Math.round(222 * light ** 0.8)},${Math.round(140 * light ** 1.3)})`
      );
    }
    pen.fillStyle = glow;
    pen.beginPath();
    pen.arc(cx, cy, r, 0, 2 * Math.PI);
    pen.fill();

    const eye = sky.viewer(now);
    const toSun = { x: -eye.x, y: -eye.y, z: -eye.z };
    const far = Math.hypot(eye.x, eye.y, eye.z);
    const { right, top } = diskAxes(toSun, sky.axes(now).pole);
    for (const group of spots?.groups ?? []) {
      const p = sunPoint(now, group.lon, group.lat);
      const facing = (p.x * eye.x + p.y * eye.y + p.z * eye.z) / far;
      if (facing <= 0.03) continue;
      const x = p.x * right.x + p.y * right.y + p.z * right.z;
      const y = p.x * top.x + p.y * top.y + p.z * top.z;
      const size = Math.max(0.8, spotAngularRadius(group.area) * r);
      pen.save();
      pen.translate(X(x), Y(y));
      // Près du bord, une tache se voit de biais : elle s'aplatit vers le centre du disque.
      pen.rotate(Math.atan2(-y, x));
      pen.scale(facing, 1);
      pen.fillStyle = 'rgba(112,62,20,0.75)';
      pen.beginPath();
      pen.arc(0, 0, size, 0, 2 * Math.PI);
      pen.fill();
      pen.restore();
    }

    tracks.forEach(({ path }, i) => {
      pen.strokeStyle = i ? 'rgba(20,52,120,0.9)' : 'rgba(70,24,0,0.75)';
      pen.lineWidth = 1.5;
      pen.setLineDash(i ? [5, 5] : []);
      pen.beginPath();
      path.forEach((p, k) =>
        k ? pen.lineTo(X(p.x), Y(p.y)) : pen.moveTo(X(p.x), Y(p.y))
      );
      pen.stroke();
    });
    pen.setLineDash([]);

    const disk = (
      view: { x: number; y: number; size: number; gap: number },
      second: boolean
    ): void => {
      const size = view.size * r;
      if (view.gap < 1 + view.size) {
        pen.save();
        pen.beginPath();
        pen.arc(cx, cy, r, 0, 2 * Math.PI);
        pen.clip();
        pen.fillStyle = second ? '#14315f' : '#000';
        pen.beginPath();
        pen.arc(X(view.x), Y(view.y), Math.max(size, 0.5), 0, 2 * Math.PI);
        pen.fill();
        pen.restore();
      }
      // Hors du disque, la planète est noire sur le ciel : seul un trait dit où elle est.
      if (size < TINY_PX || view.gap > 1 - view.size) {
        pen.strokeStyle =
          view.gap > 1 ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.65)';
        pen.lineWidth = 1;
        pen.beginPath();
        pen.arc(
          X(view.x),
          Y(view.y),
          size < TINY_PX ? 9 : size + 1,
          0,
          2 * Math.PI
        );
        pen.stroke();
      }
    };
    if (moon) {
      const view = diskView(moon, now, null);
      if (view.gap < 1.15) disk(view, false);
    }
    // Le second d'abord : le lieu choisi passe devant.
    for (let i = tracks.length - 1; i >= 0; i--)
      disk(diskView(sky, now, tracks[i]!.place), i === 1);

    pen.font = '600 12px system-ui, sans-serif';
    pen.textBaseline = 'middle';
    const edge = r + 14;
    pen.fillStyle = 'rgba(224,236,255,0.85)';
    pen.textAlign = 'center';
    pen.fillText(t('transit.north'), cx, cy - edge);
    if (scene.place) {
      const up = sunFrom(sky, now, scene.place);
      // Deux mots au même endroit se cacheraient : le nord cède la place quand il est aussi le haut du ciel.
      if (up.y < 0.94) {
        const [ax, ay] = [cx + up.x * (r + 5), cy - up.y * (r + 5)];
        pen.save();
        pen.translate(ax, ay);
        pen.rotate(Math.atan2(up.x, up.y));
        pen.beginPath();
        pen.moveTo(0, -7);
        pen.lineTo(5, 2);
        pen.lineTo(-5, 2);
        pen.fill();
        pen.restore();
        pen.textAlign = up.x > 0.3 ? 'left' : up.x < -0.3 ? 'right' : 'center';
        pen.fillText(
          t('transit.skyTop'),
          cx + up.x * (r + 18),
          cy - up.y * (r + 20)
        );
      }
    }
    if (!isUp(now)) {
      pen.fillStyle = 'rgba(5,7,13,0.78)';
      pen.fillRect(0, 0, box.width, box.height);
      pen.fillStyle = '#e0ecff';
      pen.textAlign = 'center';
      pen.font = '600 14px system-ui, sans-serif';
      pen.fillText(t('transit.sunDown'), cx, cy);
    }
    canvas.setAttribute('aria-label', story());
  }

  const resize = new ResizeObserver(() => draw());
  resize.observe(canvas);

  return {
    canvas,
    show(next) {
      scene = next;
      sky = transitSky(next.transit);
      moon =
        next.transit.from === 'mars' ? transitSky(next.transit, 'moon') : null;
      tracks = [
        follow(next.place),
        ...(next.other ? [follow(next.other)] : []),
      ];
      const starts = tracks.map(
        ({ contacts: c }) => c.first ?? c.middle - 30 * MINUTE
      );
      const ends = tracks.map(
        ({ contacts: c }) => c.fourth ?? c.middle + 30 * MINUTE
      );
      from = Math.min(...starts) - MARGIN_MS;
      to = Math.max(...ends) + MARGIN_MS;
      now = bestMoment(tracks[0]!.contacts.middle);
      spots = null;
      const mine = ++token;
      // Les taches ne sont relevées que du côté de la Terre.
      if (next.transit.from === 'earth')
        void spotsAt(now)
          .then((day) => {
            if (mine !== token || !day) return;
            spots = day;
            draw();
          })
          .catch((error: unknown) =>
            Logger.warn('[SunTransit] relevé des taches illisible', error)
          );
      draw();
    },
    seek(share) {
      now = from + (to - from) * Math.min(1, Math.max(0, share));
      draw();
    },
    shareOf: (ms) => (ms - from) / (to - from),
    daylight() {
      const up = Array.from({ length: 101 }, (_, i) => i / 100).filter((s) =>
        isUp(from + (to - from) * s)
      );
      return up.length ? [up[0]!, up.at(-1)!] : [0, 1];
    },
    get atMs() {
      return now;
    },
    contacts: () => [tracks[0]!.contacts, tracks[1]?.contacts ?? null],
    isUp,
    story,
    draw,
    dispose() {
      token++;
      resize.disconnect();
    },
  };
}
