/**
 * LA BANQUISE DEPUIS 1979, SUR LE GLOBE (lot 75) : la glace d'un mois aux deux pôles (`components/celestial/SeaIceShell`), son étendue au pôle
 * regardé, et le temps qui défile : le même mois année après année, ou les douze mois d'une année.
 *
 * Partagée par la fiche (`ui/seaIceBlock`) et les visites, chargée par l'une ou l'autre à la demande ; rien au démarrage.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { SeaIceShell } from '@/components/celestial/SeaIceShell';
import {
  extentAt,
  ICE_POLES,
  icePicture,
  lastIceYear,
  unfold,
  type IceMonth,
  type IcePole,
  type SeaIce,
  type SeaIceFile,
} from '@/core/seaIce';
import { getUnitSystem } from '@/core/units';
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

export const ICE_WORLD = 'earth';
const DATA = '/assets/sea-ice';
/** La durée d'une année qui passe, et d'un mois. */
const STEP_MS = { years: 320, months: 650 } as const;
export type IcePlay = keyof typeof STEP_MS;
const SQUARE_MILES = 0.386102;
const BAR_PX = 112;

export interface IceView extends IceMonth {
  readonly pole: IcePole;
}
export interface SeaIceLayer {
  /** Lit les cartes, une seule fois ; rejette si elles ne sont pas venues. */
  load(): Promise<SeaIce>;
  show(ice: SeaIce, view: IceView): void;
  /** `years` : ce mois, d'année en année jusqu'à la dernière ; `months` : les douze mois de cette année. */
  play(ice: SeaIce, view: IceView, kind: IcePlay): void;
  pause(): void;
  hide(): void;
  isShown(): boolean;
  playing(): IcePlay | null;
  view(): IceView | null;
}

/** « 7,1 millions de km² ». */
export function extentText(millions: number): string {
  const imperial = getUnitSystem() === 'imperial';
  return t(imperial ? 'seaice.extent.imperial' : 'seaice.extent.metric', {
    extent: (imperial ? millions * SQUARE_MILES : millions).toLocaleString(
      intlLocale(),
      {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }
    ),
  });
}
/** « Septembre 1979 ». */
export function monthText({ month, year }: IceMonth): string {
  const text = new Intl.DateTimeFormat(intlLocale(), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(year, month, 15));
  return text.charAt(0).toLocaleUpperCase(intlLocale()) + text.slice(1);
}
export function iceText(file: SeaIceFile, view: IceView): string {
  const extent = extentAt(file, view.pole, view);
  return t('seaice.plate', {
    month: monthText(view),
    extent: extent === null ? t('seaice.unknown') : extentText(extent),
  });
}

export const iceDive = (pole: IcePole): DivePlace => ({
  body: ICE_WORLD,
  name: '',
  // Un peu de côté : l'Europe en bas au nord, l'Amérique du Sud en haut au sud.
  lat: pole === 'north' ? 79 : -79,
  lon: pole === 'north' ? -10 : -60,
  diameterKm: pole === 'north' ? 2300 : 2900,
  unmarked: true,
});

let shared: SeaIceLayer | null = null;

/** La même couche pour la fiche et pour les visites. */
export function seaIceLayer(env: GlobeEnvironment): SeaIceLayer {
  return (shared ??= create(env));
}

function create(env: GlobeEnvironment): SeaIceLayer {
  let marks: GlobeMarks | null = null;
  let shell: SeaIceShell | null = null;
  let reading: Promise<SeaIce> | null = null;
  let ice: SeaIce | null = null;
  let view: IceView | null = null;
  let playing: { kind: IcePlay; from: IceView; at: number } | null = null;
  /** La carte posée en ce moment. */
  let drawn = '';
  let inked = false;

  const draw = (now: IceView): void => {
    const edge = playing?.kind !== 'months' && now.year > ice!.file.first;
    const key = `${now.year}-${now.month}-${edge}`;
    if (key === drawn) return;
    drawn = key;
    for (const pole of ICE_POLES)
      shell!.setPicture(
        pole,
        icePicture(ice!, pole, now),
        edge
          ? icePicture(ice!, pole, { month: now.month, year: ice!.file.first })
          : null
      );
  };

  const advance = (): void => {
    if (!playing) return;
    const { kind, from, at } = playing;
    const step = Math.floor((performance.now() - at) / STEP_MS[kind]);
    if (kind === 'years') {
      const last = lastIceYear(ice!.file, from.pole, from.month);
      const year = Math.min(last, from.year + step);
      view = { ...view!, year };
      if (year === last) playing = null;
    } else {
      const month = Math.min(11, from.month + step);
      view = { ...view!, month };
      if (step > 11 - from.month) playing = null;
    }
  };

  env.onFrame(() => {
    const here =
      ice && view && env.target() === ICE_WORLD
        ? env.body(ICE_WORLD)
        : undefined;
    if (shell) shell.mesh.visible = !!here;
    if (!marks) return;
    if (!here) {
      if (inked) marks.begin();
      inked = false;
      return;
    }
    advance();
    shell!.setSea(here.oceanMap());
    draw(view!);
    const { aim, centre, radiusPx, project, plate, canvas } = marks;
    marks.begin();
    inked = true;
    aim(here);
    canvas.dataset['month'] =
      `${view!.pole} ${view!.year}-${String(view!.month + 1).padStart(2, '0')}`;
    const middle = project(centre);
    if (!middle) return;
    const card = document.querySelector('.stour-card')?.getBoundingClientRect();
    plate(
      iceText(ice!.file, view!),
      middle.x,
      card?.height
        ? card.top - 22
        : Math.min(middle.y + radiusPx() + 24, window.innerHeight - BAR_PX)
    );
  });

  const layer: SeaIceLayer = {
    load() {
      if (reading) return reading;
      const read = async (name: string): Promise<Response> => {
        const answer = await fetch(`${DATA}/${name}`);
        if (!answer.ok) throw new Error(`banquise : ${answer.status}`);
        return answer;
      };
      const open = async (): Promise<SeaIce> => {
        const images = Promise.all(
          ICE_POLES.map((pole) =>
            read(`${pole}.webp`).then((answer) => answer.blob())
          )
        );
        const [file, [north, south]] = await Promise.all([
          read('index.json').then(
            (answer) => answer.json() as Promise<SeaIceFile>
          ),
          images,
          loadDeferredMessages(),
        ]);
        // L'un après l'autre : deux grandes images à la fois pèsent lourd sur un téléphone.
        const bitsOf = async (
          pole: IcePole,
          image: Blob
        ): Promise<Uint8Array> => {
          const grid = file.poles[pole];
          return unfold(
            await greyBytes(image, { ...file.image, ...pick(grid) }),
            grid,
            file.years
          );
        };
        const northBits = await bitsOf('north', north!);
        return {
          file,
          bits: { north: northBits, south: await bitsOf('south', south!) },
        };
      };
      reading = open();
      // Des cartes qui ne sont pas venues se redemandent à la fois suivante.
      reading.catch(() => (reading = null));
      return reading;
    },
    show(next, wanted) {
      takeGlobe(layer);
      const globe = env.body(ICE_WORLD);
      if (!globe) return;
      ice = next;
      view = wanted;
      playing = null;
      shell ??= new SeaIceShell(globe, next, DATA_OVERLAY_ORDER);
      marks ??= createGlobeMarks('sea-ice-overlay', env.camera);
      marks.canvas.hidden = false;
    },
    play(next, from, kind) {
      this.show(next, from);
      playing = { kind, from, at: performance.now() };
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
    playing: () => playing?.kind ?? null,
    view: () => view,
  };
  return layer;
}

const pick = ({
  count,
  mean,
}: {
  count: number;
  mean: number;
}): { count: number; mean: number } => ({ count, mean });
