/**
 * LE HUIT DU SOLEIL (lot 61), dans « Le ciel d'un lieu » : la même heure à la montre, chaque jour de l'année, sur la Terre et sur Mars côte à
 * côte, à la même échelle. Le calcul est dans `core/analemma` ; rien n'est publié ailleurs, tout se lit sur la place du Soleil.
 */
import {
  analemma,
  seasonStarts,
  sunAtClock,
  type AnalemmaDay,
  type SunOverhead,
} from '@/core/analemma';
import { formatIsoDay } from '@/core/dateText';
import { horizonCircle, projectSky, type SkyPoint } from '@/core/groundSky';
import { getLocale, intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { MessageKey } from '@/i18n/locales';
import { getAnnouncer } from './announcer';
import { createSlider, el, formatWhole } from './labShared';

const WORLDS = ['earth', 'mars'] as const;
const DOTS = 120;
/** Ce que montre chaque image, de haut en bas, en degrés : les deux boucles, de 47 et 50 degrés, y tiennent. */
const TALL_DEG = 72;
/** La marge autour de la boucle la plus large. */
const EDGE_PX = 12;
const RAD = Math.PI / 180;
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

export interface AnalemmaHost {
  /** Le point de ce monde qui a le Soleil au zénith à cet instant. */
  overhead(world: string, ms: number): SunOverhead | null;
  /** L'année et le jour solaire (signé) d'un monde, en ms. */
  spans(world: string): { yearMs: number; dayMs: number };
  readonly start: number;
}

export interface AnalemmaSection {
  readonly root: HTMLElement;
  /** La latitude du lieu choisi : le point de départ du curseur, tant que la personne ne l'a pas bougé. */
  placeAt(latDeg: number): void;
  paint(): void;
  refresh(): void;
}

export function createAnalemma(host: AnalemmaHost): AnalemmaSection {
  let hour = 12;
  let lat = 49;
  let moved = false;
  /** Le jour montré, en rang dans l'année de chaque monde. */
  let at = 0;
  const years = new Map<string, AnalemmaDay[]>();
  const yearOf = (world: string): AnalemmaDay[] => {
    let days = years.get(world);
    if (!days) {
      const { yearMs, dayMs } = host.spans(world);
      days = analemma(
        (ms) => host.overhead(world, ms),
        host.start,
        yearMs,
        dayMs,
        DOTS
      );
      years.set(world, days);
    }
    return days;
  };

  const root = el('details', 'lab-eight');
  root.id = 'lab-eight';
  const title = el('summary', 'lab-heading');
  const intro = el('p', 'lab-note');
  const pair = el('div', 'lab-mars-pair');
  const views = WORLDS.map((world) => {
    const box = el('figure', 'lab-mars-view');
    const canvas = el('canvas', 'lab-eight-canvas');
    canvas.id = `lab-eight-${world}`;
    canvas.setAttribute('role', 'img');
    const caption = el('figcaption');
    const name = el('strong');
    const today = el('p');
    const range = el('p');
    caption.append(name, today, range);
    box.append(canvas, caption);
    pair.append(box);
    return { world, canvas, name, today, range };
  });
  const said = (): void =>
    getAnnouncer().announce(
      views
        .map(({ name, today }) => `${name.textContent} ${today.textContent}`)
        .join(' '),
      'lab-eight'
    );
  const slider = (
    min: number,
    max: number,
    step: number,
    value: number,
    set: (value: number) => void
  ) =>
    createSlider({
      min,
      max,
      step,
      value,
      onInput: (next) => {
        set(next);
        write();
      },
      onChange: said,
    });
  const day = slider(0, DOTS - 1, 1, 0, (value) => (at = value));
  const clock = slider(0, 23.5, 0.5, 12, (value) => (hour = value));
  const latitude = slider(-90, 90, 1, lat, (value) => {
    lat = value;
    moved = true;
  });
  const controls = el('div', 'lab-controls');
  controls.append(day.root, clock.root, latitude.root);
  const why = el('p', 'lab-note');
  const limits = el('p', 'lab-note');
  root.append(title, intro, pair, controls, why, limits);

  const draw = (
    canvas: HTMLCanvasElement,
    days: readonly AnalemmaDay[],
    view: SkyPoint,
    k: number
  ): void => {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const [width, tall] = [Math.round(box.width), Math.round(box.height)];
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = tall * ratio;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.scale(ratio, ratio);
    const spots = days.map((d) => sunAtClock(d, lat, hour));
    const [cx, cy] = [width / 2, tall / 2];
    const toScreen = (spot: SkyPoint): [number, number] | null => {
      const p = projectSky(spot, view);
      return p ? [cx + p.x * k, cy - p.y * k] : null;
    };
    g.fillStyle = '#15171c';
    g.fillRect(0, 0, width, tall);
    const horizon = horizonCircle(view.altDeg);
    g.beginPath();
    g.arc(cx, cy - horizon.y * k, horizon.radius * k, 0, 2 * Math.PI);
    g.fillStyle = '#0b1526';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 1.2;
    g.stroke();

    spots.forEach((spot) => {
      const xy = toScreen(spot);
      if (!xy) return;
      g.fillStyle = spot.altDeg < 0 ? '#6b5f45' : '#ffd479';
      g.beginPath();
      g.arc(xy[0], xy[1], 2.2, 0, 2 * Math.PI);
      g.fill();
    });
    g.font = '600 12px system-ui, sans-serif';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(3,6,14,0.85)';
    const starts = seasonStarts(days);
    for (const season of SEASONS) {
      const spot = spots[starts[season]];
      const xy = spot && toScreen(spot);
      if (!xy || xy[1] < 8 || xy[1] > tall - 4) continue;
      // Au sud de l'équateur, l'été du nord est un hiver.
      const local =
        lat < 0 ? SEASONS[(SEASONS.indexOf(season) + 2) % 4]! : season;
      const text = t(`lab.sky.eight.${local}` as MessageKey);
      const wide = g.measureText(text).width;
      const onLeft = xy[0] < cx;
      const x = onLeft ? xy[0] - wide - 9 : xy[0] + 9;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(xy[0], xy[1], 3.4, 0, 2 * Math.PI);
      g.fill();
      // Sur un téléphone, un nom qui ne tient pas à côté de la boucle ne s'écrit pas dessus.
      if (x < 3 || x + wide > width - 3) continue;
      g.strokeText(text, x, xy[1] + 4);
      g.fillText(text, x, xy[1] + 4);
    }
    const sun = toScreen(spots[at]!);
    if (sun) {
      const glow = g.createRadialGradient(
        sun[0],
        sun[1],
        4,
        sun[0],
        sun[1],
        22
      );
      glow.addColorStop(0, 'rgba(255,240,200,0.9)');
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(sun[0], sun[1], 22, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = '#fff6da';
      g.beginPath();
      g.arc(sun[0], sun[1], 6, 0, 2 * Math.PI);
      g.fill();
    }
  };

  const minutes = (value: number): string =>
    formatWhole(Math.round(Math.abs(value)));
  /** Où l'on regarde, le milieu de la boucle ; et l'échelle, la même pour les deux mondes, qui fait tenir les deux. */
  const framing = (): { view: SkyPoint; k: number } => {
    const middle = sunAtClock({ aheadMin: 0, latDeg: 0 }, lat, hour);
    const view: SkyPoint = {
      azDeg: middle.azDeg,
      altDeg: Math.min(89, Math.max(12, middle.altDeg)),
    };
    const { width, height } = views[0]!.canvas.getBoundingClientRect();
    let k = height / (TALL_DEG * RAD);
    for (const world of WORLDS)
      for (const each of yearOf(world)) {
        const p = projectSky(sunAtClock(each, lat, hour), view);
        if (!p) continue;
        k = Math.min(
          k,
          (width / 2 - EDGE_PX) / Math.max(1e-6, Math.abs(p.x)),
          (height / 2 - EDGE_PX) / Math.max(1e-6, Math.abs(p.y))
        );
      }
    return { view, k: Math.max(1, k) };
  };

  const write = (): void => {
    if (!root.open) return;
    const { view, k } = framing();
    for (const { world, canvas, name, today, range } of views) {
      const days = yearOf(world);
      const shown = days[at];
      if (!shown) continue;
      draw(canvas, days, view, k);
      const date = formatIsoDay(
        new Date(shown.ms).toISOString().slice(0, 10),
        getLocale(),
        intlLocale()
      );
      const { altDeg } = sunAtClock(shown, lat, hour);
      const gap = Math.round(shown.aheadMin);
      name.textContent = bodyDisplayName(world);
      today.textContent = [
        t(altDeg < 0 ? 'lab.sky.eight.under' : 'lab.sky.eight.high', {
          day: date,
          deg: `${formatWhole(Math.round(altDeg))}°`,
        }),
        gap === 0
          ? t('lab.sky.eight.onTime')
          : t(gap > 0 ? 'lab.sky.eight.ahead' : 'lab.sky.eight.behind', {
              minutes: minutes(gap),
            }),
      ].join(' ');
      const ahead = days.map(({ aheadMin }) => aheadMin);
      const lats = days.map(({ latDeg }) => latDeg);
      range.textContent = t('lab.sky.eight.range', {
        ahead: minutes(Math.max(...ahead)),
        behind: minutes(Math.min(...ahead)),
        tall: `${formatWhole(Math.round(Math.max(...lats) - Math.min(...lats)))}°`,
      });
      canvas.setAttribute(
        'aria-label',
        t('lab.sky.eight.chart', { world: bodyDisplayName(world) })
      );
      canvas.dataset['ahead'] = String(Math.round(Math.max(...ahead)));
    }
    day.setText(
      t('lab.sky.eight.day'),
      `${formatWhole(Math.round((at / DOTS) * 100))} %`
    );
    const time = `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`;
    clock.setText(`${t('lab.sky.eight.hour')} : ${time}`, time);
    const where = `${formatWhole(Math.abs(lat))}° ${t(lat < 0 ? 'lab.sky.short.s' : 'lab.sky.short.n')}`;
    latitude.setText(`${t('lab.sky.lat')} : ${where}`, where);
  };
  root.addEventListener('toggle', write);

  return {
    root,
    placeAt(latDeg) {
      if (moved) return;
      lat = Math.round(latDeg);
      latitude.set(lat);
      write();
    },
    paint: write,
    refresh() {
      title.textContent = t('lab.sky.eight.title');
      intro.textContent = t('lab.sky.eight.intro');
      why.textContent = t('lab.sky.eight.why');
      limits.textContent = t('lab.sky.eight.limits');
      write();
    },
  };
}
