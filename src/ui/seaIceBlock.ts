/**
 * LE BLOC « LA BANQUISE » DE LA FICHE DE LA TERRE (lot 75) : la glace d'un mois sur le globe, le même mois d'année en année, et les douze mois d'une
 * année. Le dessin est `ui/seaIceLayer`, le calcul `core/seaIce`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  iceChange,
  ICE_POLES,
  lastIceYear,
  type IcePole,
  type SeaIce,
} from '@/core/seaIce';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { requestPlaceDive } from './placeDive';
import {
  ICE_WORLD,
  iceDive,
  iceText,
  seaIceLayer,
  type IcePlay,
  type IceView,
} from './seaIceLayer';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './seaIceBlock.css';

const SVG = 'http://www.w3.org/2000/svg';
const CHART_HEIGHT = 80;
/** Septembre : au nord, le mois où il reste le moins de glace. Au sud, février. */
const LOW_MONTH: Record<IcePole, number> = { north: 8, south: 1 };

export function setupSeaIceBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = seaIceLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = ''
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const block = make('details', 'bi-measured bi-sea-ice');
  block.id = 'sea-ice';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'sea-ice-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const choice = (id: string) => {
    const field = make('label', 'bi-quakes-pick');
    const text = make('span');
    const select = make('select');
    select.id = id;
    field.append(text, select);
    return { field, text, select };
  };
  const pole = choice('sea-ice-pole');
  const month = choice('sea-ice-month');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'sea-ice-year';
  time.append(timeText, slider);
  const now = make('p', 'bi-heat-now');
  const plays = make('div', 'bi-sea-ice-plays');
  const button = (id: string): HTMLButtonElement => {
    const element = make('button', 'bi-notable-place');
    element.type = 'button';
    element.id = id;
    return element;
  };
  const buttons: Record<IcePlay, HTMLButtonElement> = {
    years: button('sea-ice-years'),
    months: button('sea-ice-months'),
  };
  plays.append(buttons.years, buttons.months);
  const chartTitle = make('p', 'bi-measured-title');
  const chart = document.createElementNS(SVG, 'svg');
  chart.setAttribute('class', 'bi-sea-ice-chart');
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  const change = make('p');
  const story = make('p');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    pole.field,
    month.field,
    time,
    now,
    plays,
    chartTitle,
    chart,
    change,
    story,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let ice: SeaIce | null = null;
  let failed = false;
  /** Le pôle et le mois dont la fiche parle déjà. */
  let told = '';
  let bars: (SVGRectElement | null)[] = [];

  const option = (value: string, text: string): HTMLOptionElement => {
    const o = make('option');
    o.value = value;
    o.textContent = text;
    return o;
  };
  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = make('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const monthName = (at: number): string =>
    new Intl.DateTimeFormat(intlLocale(), {
      month: 'long',
      timeZone: 'UTC',
    }).format(Date.UTC(2000, at, 15));
  const wanted = (): IceView => ({
    pole: pole.select.value as IcePole,
    month: Number(month.select.value),
    year: Number(slider.value),
  });

  /** Ce qui ne change qu'avec le pôle et le mois : les barres, et de combien la glace a reculé. */
  const tellMonth = (view: IceView): void => {
    const { file } = ice!;
    const extents = file.poles[view.pole].extent[view.month]!;
    slider.max = String(lastIceYear(file, view.pole, view.month));
    chartTitle.textContent = t('seaice.chart', {
      pole: t(`seaice.pole.${view.pole}`),
      month: monthName(view.month),
    });
    const top = Math.max(...extents.map((value) => value ?? 0));
    chart.setAttribute('viewBox', `0 0 ${extents.length} ${CHART_HEIGHT}`);
    bars = extents.map((value, i) => {
      if (value === null) return null;
      const bar = document.createElementNS(SVG, 'rect');
      const height = (value / top) * CHART_HEIGHT;
      bar.setAttribute('x', String(i + 0.08));
      bar.setAttribute('width', '0.84');
      bar.setAttribute('y', String(CHART_HEIGHT - height));
      bar.setAttribute('height', String(height));
      return bar;
    });
    chart.replaceChildren(...bars.filter((bar) => bar !== null));
    const { by, from, to } = iceChange(file, view.pole, view.month);
    const share = Math.round(Math.abs(by) * 100);
    change.textContent = t(
      share === 0
        ? 'seaice.change.same'
        : by < 0
          ? 'seaice.change.less'
          : 'seaice.change.more',
      {
        from: String(from),
        to: String(to),
        share: (share / 100).toLocaleString(intlLocale(), {
          style: 'percent',
        }),
        first: String(file.first),
        last: String(file.first + 9),
      }
    );
    story.textContent = t(`seaice.story.${view.pole}`);
  };

  const tell = (): void => {
    if (!ice) return;
    box.checked = layer.isShown();
    const view = layer.view() ?? wanted();
    pole.select.value = view.pole;
    month.select.value = String(view.month);
    const key = `${view.pole}-${view.month}`;
    if (key !== told) {
      told = key;
      tellMonth(view);
    }
    slider.value = String(view.year);
    const line = iceText(ice.file, view);
    if (now.textContent !== line) now.textContent = line;
    slider.setAttribute('aria-valuetext', line);
    bars.forEach((bar, i) =>
      bar?.classList.toggle('is-now', i === view.year - ice!.file.first)
    );
    for (const kind of ['years', 'months'] as const) {
      const label =
        layer.playing() === kind
          ? t('launches.pause')
          : t(`seaice.play.${kind}`, {
              month: monthName(view.month),
              year: String(view.year),
            });
      if (buttons[kind].textContent !== label)
        buttons[kind].textContent = label;
    }
  };

  const write = (): void => {
    summary.textContent = t('seaice.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !ice);
    if (!ice) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = ice;
    lead.textContent = t('seaice.lead', { first: String(file.first) });
    shownText.textContent = t('seaice.show');
    pole.text.textContent = t('seaice.pole');
    month.text.textContent = t('seaice.month');
    timeText.textContent = t('launches.slider');
    const view = layer.view() ?? {
      ...wanted(),
      ...(pole.select.value
        ? {}
        : { pole: 'north' as const, month: LOW_MONTH.north }),
    };
    pole.select.replaceChildren(
      ...ICE_POLES.map((id) => option(id, t(`seaice.pole.${id}`)))
    );
    month.select.replaceChildren(
      ...Array.from({ length: 12 }, (_, at) =>
        option(String(at), monthName(at))
      )
    );
    pole.select.value = view.pole;
    month.select.value = String(view.month);
    note.textContent = t('seaice.note', { first: String(file.first) });
    sources.replaceChildren(
      link(file.source, 'NSIDC, Sea Ice Index v4'),
      ' · ',
      link(file.pages.threshold, 'NSIDC'),
      ' · ',
      link(file.pages.poles, 'NOAA Climate.gov'),
      ' · ',
      link(file.pages.level, 'NASA Earth Observatory'),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    told = '';
    tell();
  };

  const open = async (): Promise<void> => {
    if (ice) return;
    try {
      ice = await layer.load();
      failed = false;
      slider.min = String(ice.file.first);
      slider.max = String(lastIceYear(ice.file, 'north', LOW_MONTH.north));
      slider.step = '1';
      slider.value = slider.max;
    } catch (error) {
      failed = true;
      Logger.warn('[SeaIce] cartes illisibles', error);
    }
    write();
  };
  const go = (view = wanted()): void => {
    if (!ice) return;
    const last = lastIceYear(ice.file, view.pole, view.month);
    layer.show(ice, { ...view, year: Math.min(view.year, last) });
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) {
      go();
      requestPlaceDive(iceDive(wanted().pole));
    } else {
      layer.hide();
      tell();
    }
  });
  pole.select.addEventListener('change', () => {
    const view = wanted();
    go({ ...view, month: LOW_MONTH[view.pole] });
    requestPlaceDive(iceDive(view.pole));
  });
  month.select.addEventListener('change', () => go());
  slider.addEventListener('input', () => go());
  for (const kind of ['years', 'months'] as const)
    buttons[kind].addEventListener('click', () => {
      if (!ice) return;
      if (layer.playing() === kind) layer.pause();
      else {
        const view = wanted();
        const last = lastIceYear(ice.file, view.pole, view.month);
        // L'année en cours n'a pas ses douze mois : on déroule la dernière complète.
        const whole = Math.min(view.year, lastIceYear(ice.file, view.pole, 11));
        layer.play(
          ice,
          kind === 'months'
            ? { ...view, month: 0, year: whole }
            : { ...view, year: view.year >= last ? ice.file.first : view.year },
          kind
        );
      }
      tell();
    });

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === ICE_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
