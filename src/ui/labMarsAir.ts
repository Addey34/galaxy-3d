/**
 * UNE TEMPÊTE DE POUSSIÈRE VUE DU SOL DE MARS (lot 55), dans « Le ciel d'un lieu » : le même endroit, à la même heure, un jour clair et un
 * jour choisi, avec ce que le rover a mesuré en photographiant le Soleil. Le calcul est dans `core/marsSky`, le dessin est celui de
 * l'expérience (`labSkyView`), auquel on donne l'épaisseur de l'air.
 */
import { landingSitesOf } from '@/config/landingSites';
import { formatIsoDay } from '@/core/dateText';
import {
  directSun,
  skyDayNear,
  skyDays,
  type MarsSkyFile,
  type SkyDay,
} from '@/core/marsSky';
import { getLocale, intlLocale, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import { getAnnouncer } from './announcer';
import {
  createSlider,
  el,
  formatDecimals,
  formatWhole,
  svgEl,
} from './labShared';
import type { SkyPlace } from './labSkyView';

const DATA = '/assets/mars-sky/rovers.json';
/** Quatre heures et demie, heure du Soleil : il est assez bas pour tenir dans la même image que l'horizon. */
const HOUR = 16.5;
/** Sous cette épaisseur, le ciel d'un jour ordinaire. */
const CLEAR = 0.8;
const CURVE = { width: 300, height: 60 } as const;

export interface MarsAirHost {
  /** Peint le ciel de ce lieu face au Soleil, et rend la hauteur du Soleil. */
  paint(
    canvas: HTMLCanvasElement,
    place: SkyPlace,
    ms: number,
    tau: number
  ): number;
  /** L'heure solaire de ce lieu, de 0 à 24. */
  hourAt(place: SkyPlace, ms: number): number;
  /** Les mesures sont arrivées : la grande vue peut s'en servir. */
  ready(): void;
}

export interface MarsAir {
  readonly root: HTMLElement;
  show(shown: boolean): void;
  /** Ce que le rover de ce lieu a mesuré à cet instant ; rien ailleurs, ou un autre jour. */
  measuredAt(place: SkyPlace, ms: number): SkyDay | null;
  paint(): void;
  refresh(): void;
}

export const dayOf = (day: SkyDay, solMs: number): string =>
  formatIsoDay(
    new Date(day.startMs + solMs / 2).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );

/** La part du Soleil direct, en pour cent : elle va de la moitié à moins d'un dix-millième. */
export function sharePercent(share: number): string {
  const write = (value: number): string =>
    value.toLocaleString(intlLocale(), {
      style: 'percent',
      maximumSignificantDigits: value < 0.01 ? 1 : 2,
    });
  return share < 1e-4
    ? t('lab.sky.mars.under', { v: write(1e-4) })
    : write(share);
}

export function createMarsAir(host: MarsAirHost): MarsAir {
  let file: MarsSkyFile | null = null;
  let loading: Promise<void> | null = null;
  let failed = false;
  const known = new Map<string, readonly SkyDay[]>();
  let rover = 'Opportunity';
  let at = 0;

  const root = el('section', 'lab-mars');
  root.id = 'lab-mars';
  root.hidden = true;
  const title = el('h3', 'lab-heading');
  const intro = el('p', 'lab-note');
  const roverLabel = el('label', 'lab-control');
  const roverText = el('span', 'lab-control-label');
  const roverSelect = el('select', 'lab-select');
  roverSelect.id = 'lab-mars-rover';
  roverLabel.append(roverText, roverSelect);
  const pair = el('div', 'lab-mars-pair');
  const frame = (id: string) => {
    const box = el('figure', 'lab-mars-view');
    const canvas = el('canvas', 'lab-mars-canvas');
    canvas.id = id;
    canvas.setAttribute('role', 'img');
    const caption = el('figcaption');
    box.append(canvas, caption);
    pair.append(box);
    return { canvas, caption };
  };
  const clear = frame('lab-mars-clear');
  const dusty = frame('lab-mars-dusty');
  const curve = svgEl('svg', {
    class: 'lab-mars-curve',
    viewBox: `0 0 ${CURVE.width} ${CURVE.height}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  const bars = svgEl('path', { class: 'lab-mars-bars' });
  const cursor = svgEl('line', {
    class: 'lab-mars-cursor',
    y1: '0',
    y2: String(CURVE.height),
  });
  curve.append(bars, cursor);
  const slider = createSlider({
    min: 0,
    max: 1,
    step: 1,
    value: 0,
    onInput: (value) => {
      at = value;
      write();
    },
    onChange: () =>
      getAnnouncer().announce(dusty.caption.textContent ?? '', 'lab-mars'),
  });
  const jumps = el('div', 'lab-buttons');
  const jump = (key: MessageKey, go: () => number): HTMLButtonElement => {
    const button = el('button', 'lab-button');
    button.type = 'button';
    button.dataset['key'] = key;
    button.addEventListener('click', () => {
      at = go();
      slider.set(at);
      write();
      getAnnouncer().announce(dusty.caption.textContent ?? '', 'lab-mars');
    });
    jumps.append(button);
    return button;
  };
  jump('lab.sky.mars.worst', () => worst());
  const lastButton = jump('lab.sky.mars.last', () => days().length - 1);
  const energyTitle = el('h4', 'lab-mars-energy-title');
  const energy = el('ul', 'lab-sky-list');
  energy.id = 'lab-mars-energy';
  const panels = el('p', 'lab-note');
  const limits = el('p', 'lab-note');
  const sources = el('p', 'lab-note lab-mars-sources');
  const status = el('p', 'lab-note');
  status.setAttribute('role', 'status');
  const body = el('div');
  body.append(
    roverLabel,
    pair,
    slider.root,
    curve,
    jumps,
    energyTitle,
    energy,
    panels,
    limits,
    sources
  );
  root.append(title, intro, status, body);

  const days = (): readonly SkyDay[] => {
    if (!file) return [];
    let list = known.get(rover);
    if (!list) known.set(rover, (list = skyDays(file, rover)));
    return list;
  };
  /** Le pire jour que l'archive porte. */
  const worst = (): number =>
    days().reduce(
      (best, day, i, all) =>
        !day.announced && day.tau > all[best]!.tau ? i : best,
      0
    );
  const siteOf = (id: string): SkyPlace | null => {
    const site = landingSitesOf('mars').find((s) => s.name === id);
    return site
      ? { body: 'mars', name: id, lat: site.lat, lon: site.lon }
      : null;
  };
  /** Le dernier jour clair avant celui-ci ; à défaut, le premier qui vient. */
  const clearBefore = (index: number): SkyDay => {
    const all = days();
    for (let i = index - 1; i >= 0; i--)
      if (all[i]!.tau <= CLEAR) return all[i]!;
    return all.find((d) => d.tau <= CLEAR) ?? all[0]!;
  };

  const paintDay = (
    view: { canvas: HTMLCanvasElement; caption: HTMLElement },
    place: SkyPlace,
    day: SkyDay
  ): void => {
    const solMs = file!.solMs;
    let ms = day.startMs + (HOUR / 24) * solMs;
    // L'heure du Soleil s'écarte de l'heure moyenne, jusqu'à cinquante minutes.
    ms += ((HOUR - host.hourAt(place, ms)) / 24) * solMs;
    const altitude = host.paint(view.canvas, place, ms, day.tau);
    const share = directSun(day.tau, altitude);
    view.caption.textContent = [
      day.sol === null
        ? `${dayOf(day, solMs)}.`
        : t('lab.sky.mars.day', {
            day: dayOf(day, solMs),
            sol: String(day.sol),
          }),
      t(day.announced ? 'lab.sky.mars.said' : 'lab.sky.mars.thick', {
        tau: formatDecimals(day.tau, day.announced ? 1 : 2),
      }),
      t('lab.sky.mars.share', { share: sharePercent(share) }),
    ].join(' ');
    view.canvas.setAttribute('aria-label', view.caption.textContent);
    view.canvas.dataset['tau'] = String(day.tau);
  };

  const write = (): void => {
    const all = days();
    const day = all[at];
    const place = siteOf(rover);
    if (root.hidden || !file || !day || !place) return;
    paintDay(clear, place, clearBefore(at));
    paintDay(dusty, place, day);
    slider.setText(
      t('lab.sky.mars.slider'),
      `${dayOf(day, file.solMs)}, ${formatDecimals(day.tau, 2)}`
    );
    const x = (at / (all.length - 1)) * (CURVE.width - 2) + 1;
    cursor.setAttribute('x1', String(x));
    cursor.setAttribute('x2', String(x));
  };

  /** Rangés par jour MESURÉ, comme le curseur : les deux se lisent l'un sous l'autre. Un trait par colonne, le pire jour de la colonne : une tempête d'une semaine reste visible sur quatorze ans. */
  const drawCurve = (): void => {
    const all = days();
    const top = Math.max(...all.map((d) => d.tau));
    const columns = new Map<number, number>();
    for (const [i, { tau }] of all.entries()) {
      const column = Math.round(
        (i / (all.length - 1)) * (CURVE.width - 2) * 2 + 2
      );
      columns.set(column, Math.max(columns.get(column) ?? 0, tau));
    }
    bars.setAttribute(
      'd',
      [...columns]
        .map(
          ([c, tau]) =>
            `M${c / 2} ${CURVE.height}V${Math.round(CURVE.height * 10 * (1 - tau / top)) / 10}`
        )
        .join('')
    );
  };

  const choose = (id: string): void => {
    rover = id;
    const all = days();
    at = all.at(-1)!.announced ? all.length - 1 : worst();
    slider.input.max = String(all.length - 1);
    slider.set(at);
    lastButton.hidden =
      energyTitle.hidden =
      energy.hidden =
      panels.hidden =
        !all.at(-1)!.announced;
    drawCurve();
    write();
  };
  roverSelect.addEventListener('change', () => choose(roverSelect.value));

  const refresh = (): void => {
    title.textContent = t('lab.sky.mars.title');
    intro.textContent = t('lab.sky.mars.intro');
    status.textContent = failed ? t('lab.sky.mars.failed') : '';
    body.hidden = !file;
    if (!file) return;
    roverText.textContent = t('lab.sky.mars.rover');
    roverSelect.replaceChildren(
      ...file.rovers.map(({ id }) => {
        const option = el('option', undefined, id);
        option.value = id;
        return option;
      })
    );
    roverSelect.value = rover;
    for (const button of jumps.querySelectorAll('button'))
      button.textContent = t(button.dataset['key'] as MessageKey);
    energyTitle.textContent = t('lab.sky.mars.energy');
    energy.replaceChildren(
      ...file.energy.map(({ date, tau, wattHours }) =>
        el(
          'li',
          undefined,
          t('lab.sky.mars.power', {
            day: formatIsoDay(date, getLocale(), intlLocale()),
            tau: formatDecimals(tau, 1),
            v: formatWhole(wattHours),
          })
        )
      )
    );
    panels.textContent = t('lab.sky.mars.panels');
    limits.textContent = t('lab.sky.mars.limits');
    const link = (href: string, text: string): HTMLAnchorElement => {
      const a = el('a', undefined, text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    };
    sources.replaceChildren(
      `${t('lab.sky.mars.sources')} `,
      link(file.sources.mer, 'Spirit, Opportunity (NASA PDS)'),
      ', ',
      link(file.sources.msl, 'Curiosity (Lemmon 2024, Mendeley Data)'),
      ', ',
      link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
      ', ',
      link(file.sources.energy, 'The Planetary Society'),
      `. ${t('lab.sky.mars.read', { date: formatIsoDay(file.asOf, getLocale(), intlLocale()) })}`
    );
    write();
  };

  const load = (): void => {
    loading ??= fetch(DATA)
      .then(async (answer) => {
        if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
        file = (await answer.json()) as MarsSkyFile;
        failed = false;
        refresh();
        choose(rover);
        host.ready();
      })
      .catch(() => {
        // Redemandé à la prochaine ouverture de Mars.
        loading = null;
        failed = true;
        refresh();
      });
  };

  return {
    root,
    show(shown) {
      root.hidden = !shown;
      if (shown && !file) load();
    },
    measuredAt(place, ms) {
      if (!file?.rovers.some((r) => r.id === place.name)) return null;
      return skyDayNear(skyDays(file, place.name), ms, file.solMs);
    },
    paint: write,
    refresh,
  };
}
