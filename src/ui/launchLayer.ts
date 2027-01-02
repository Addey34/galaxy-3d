/**
 * LES BASES DE LANCEMENT SUR LA TERRE (lot 71) : un disque par base, dont l'aire est le nombre de ses lancements depuis 1957, et au milieu celui
 * de l'année montrée. De près, un simple anneau laisse voir les pas de tir.
 *
 * Partagée par la fiche (`ui/launchesBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import {
  lastLaunchYear,
  launchesIn,
  launchesUntil,
  launchRadiusPx,
  type LaunchFile,
  type LaunchSite,
} from '@/core/launchSites';
import { getLocale, intlLocale, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import {
  createGlobeMarks,
  type GlobeEnvironment,
  type GlobeMarks,
  type Spot,
} from './globeMarks';
import type { OverlayText } from './instrumentCanvas';
import type { DivePlace } from './placeDive';

export const LAUNCH_WORLD = 'earth';
export const TOTAL_INK = '#6ec1ff';
export const YEAR_INK = '#ffb24a';
const PICK_INK = '#ffffff';
/** Une année de l'histoire, en ms de lecture. */
const YEAR_MS = 450;
/** Ce qu'on cadre d'une base : ses pas de tir. */
const SITE_FRAME_KM = 9;
/** À moins de tant de rayons du centre : les disques cachent le sol, ils deviennent des anneaux. */
const CLOSE_RADII = 1.2;
/** Plus près que cela, chaque base dit son nom ; de plus loin, seules celles qui ont au moins cette part des lancements. */
const NAMED_RADII = 2.2;
const NAMED_SHARE = 0.01;
const BAR_PX = 112;

export interface LaunchView {
  readonly year: number;
  readonly site: LaunchSite | null;
}
export interface LaunchLayer {
  /** Lit le relevé, une seule fois ; rejette s'il n'est pas venu. */
  load(): Promise<LaunchFile>;
  show(file: LaunchFile, view: LaunchView): void;
  /** Fait défiler les années, de celle-ci à la dernière. */
  play(file: LaunchFile, from: number): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  isPlaying(): boolean;
  year(): number | null;
}

export function siteName({ name, names }: LaunchSite): string {
  const locale = getLocale();
  return (
    (locale === 'fr'
      ? names?.fr
      : locale === 'es'
        ? names?.es
        : locale === 'pt-BR'
          ? names?.pt
          : undefined) ?? name
  );
}
export const siteCountry = ({ country }: LaunchSite): string =>
  country === null
    ? t('launches.sea')
    : (new Intl.DisplayNames(intlLocale(), { type: 'region' }).of(country) ??
      country);

export const launchDive = (site: LaunchSite): DivePlace => ({
  body: LAUNCH_WORLD,
  name: siteName(site),
  lat: site.lat,
  lon: site.lon,
  diameterKm: SITE_FRAME_KM,
  unmarked: true,
});
/** Le globe vu du nord de l'Atlantique : la Floride et Baïkonour, Kourou et Jiuquan y tiennent ensemble. */
export const LAUNCH_GLOBE: DivePlace = {
  body: LAUNCH_WORLD,
  name: '',
  lat: 60,
  lon: -5,
  diameterKm: 11_500,
  unmarked: true,
};

let shared: LaunchLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function launchLayer(env: GlobeEnvironment): LaunchLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): LaunchLayer {
  let file: LaunchFile | null = null;
  let view: LaunchView | null = null;
  let playing: number | null = null;
  let marks: GlobeMarks | null = null;
  let inked = false;

  const advance = (now: number): void => {
    if (playing === null || !view || !file) return;
    if (now - playing < YEAR_MS) return;
    playing = now;
    view = { ...view, year: view.year + 1 };
    if (view.year >= lastLaunchYear(file)) playing = null;
  };

  const paint = ({ year, site: picked }: LaunchView): void => {
    const { begin, aim, at, centre, radiusPx, ctx, room, canvas } = marks!;
    begin();
    inked = true;
    if (!ctx || !file) return;
    aim(env.body(LAUNCH_WORLD)!);
    const radii =
      window.innerHeight /
      2 /
      Math.tan((env.camera.fov * Math.PI) / 360) /
      radiusPx();
    const close = radii < CLOSE_RADII;
    const few =
      radii < NAMED_RADII
        ? 0
        : NAMED_SHARE *
          file.sites.reduce(
            (sum, site) => sum + launchesUntil(file!, site, year),
            0
          );
    const names: OverlayText[] = [];
    let seen = 0;
    let chosen: Spot | null = null;
    for (const site of file.sites) {
      const total = launchesUntil(file, site, year);
      if (!total) continue;
      const spot = at(site.lat, site.lon);
      if (!spot) continue;
      seen++;
      if (site === picked) chosen = spot;
      if (close) {
        marks!.disc(spot, 16, TOTAL_INK, true);
      } else {
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, launchRadiusPx(total), 0, Math.PI * 2);
        ctx.fillStyle = `${TOTAL_INK}55`;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = TOTAL_INK;
        ctx.stroke();
        const now = launchesIn(file, year, site);
        if (now) marks!.disc(spot, launchRadiusPx(now), YEAR_INK);
      }
      if (site !== picked && total >= few)
        names.push([
          siteName(site),
          spot.x,
          spot.y + launchRadiusPx(total) + 10,
          TOTAL_INK,
        ]);
    }
    if (chosen) {
      if (!close) marks!.disc(chosen, 9, PICK_INK, true);
      marks!.plate(siteName(picked!), chosen.x, chosen.y - 30);
    } else {
      const middle = marks!.project(centre);
      if (middle && !close) {
        const card = document
          .querySelector('.stour-card')
          ?.getBoundingClientRect();
        marks!.plate(
          t('launches.plate', {
            year: String(year),
            count: launchesIn(file, year).toLocaleString(intlLocale()),
          }),
          middle.x,
          card?.height
            ? card.top - 22
            : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
        );
      }
    }
    canvas.dataset['names'] = marks!.write(names, room).join('|');
    canvas.dataset['seen'] = String(seen);
  };

  env.onFrame(() => {
    if (!marks) return;
    advance(performance.now());
    if (view && env.target() === LAUNCH_WORLD && env.body(LAUNCH_WORLD)) {
      paint(view);
      marks.canvas.dataset['year'] = String(view.year);
    } else if (inked) {
      marks.begin();
      inked = false;
      marks.canvas.dataset['seen'] = '0';
    }
  });

  let reading: Promise<LaunchFile> | null = null;
  return {
    load: () => {
      if (reading) return reading;
      reading = Promise.all([
        fetch('/assets/launches/sites.json'),
        loadDeferredMessages(),
      ]).then(([answer]) => {
        if (!answer.ok) throw new Error(`launches : ${answer.status}`);
        return answer.json() as Promise<LaunchFile>;
      });
      // Un relevé qui n'est pas venu se redemande à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show: (next, wanted) => {
      file = next;
      view = wanted;
      playing = null;
      marks ??= createGlobeMarks('launches-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    play: (next, from) => {
      file = next;
      view = { year: from, site: view?.site ?? null };
      playing = performance.now();
    },
    pause: () => {
      playing = null;
    },
    hide: () => {
      view = null;
      playing = null;
      if (marks) marks.canvas.hidden = true;
    },
    isShown: () => view !== null,
    isPlaying: () => playing !== null,
    year: () => view?.year ?? null,
  };
}
