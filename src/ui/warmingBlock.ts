/**
 * LE BLOC « LA TERRE SE RÉCHAUFFE » DE LA FICHE DE LA TERRE (lot 74) : la carte d'une année sur le globe, les années qui défilent, et l'histoire
 * du globe ou de l'endroit touché, une barre par an. Le dessin est `ui/warmingLayer`, le calcul `core/warming`. Rien ne se charge avant
 * l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import { onUnitSystemChange } from '@/core/units';
import {
  EARLY,
  lastYear,
  TOLD_YEAR,
  warmedBy,
  WARMTH_INKS,
  warmthHistory,
  warmthInk,
  type Warming,
} from '@/core/warming';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import { requestPlaceDive } from './placeDive';
import {
  WARMING_WORLD,
  warmingDive,
  warmingLayer,
  warmingSpot,
  warmingSpotName,
  warmthText,
  type WarmingSpot,
} from './warmingLayer';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './warmingBlock.css';

const SVG = 'http://www.w3.org/2000/svg';
const CHART_HEIGHT = 80;
/** L'option d'un endroit touché, qui n'est pas dans la liste. */
const TOUCHED = 'touched';

export function setupWarmingBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = warmingLayer({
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
  const block = make('details', 'bi-measured bi-warming');
  block.id = 'warming';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'warming-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const scale = make('div', 'bi-heat-scale');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'warming-year';
  time.append(timeText, slider);
  const yearLine = make('p', 'bi-heat-now');
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'warming-play';
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'warming-place';
  field.append(fieldText, pick);
  const story = make('p');
  story.setAttribute('role', 'status');
  const chartTitle = make('p', 'bi-measured-title');
  const chart = document.createElementNS(SVG, 'svg');
  chart.setAttribute('class', 'bi-warming-chart');
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  const change = make('p');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    scale,
    time,
    yearLine,
    play,
    field,
    story,
    chartTitle,
    chart,
    change,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let warming: Warming | null = null;
  let failed = false;
  /** L'endroit dont la fiche parle déjà, et son histoire. */
  let told: WarmingSpot | null = null;
  let history: readonly (number | null)[] = [];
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

  /** Ce qui ne change qu'avec l'endroit : son histoire, ses barres, de combien il a changé. */
  const tellSpot = (): void => {
    if (!warming) return;
    const { file } = warming;
    const spot = layer.spot();
    told = spot;
    pick.value = spot ? (spot.id ?? TOUCHED) : '';
    story.hidden = !spot?.id;
    if (spot?.id) story.textContent = t(`warming.story.${spot.id}`);
    history = warmthHistory(warming, spot);
    chartTitle.textContent = spot
      ? warmingSpotName(spot.id)
      : t('warming.pick.none');
    const reach = Math.max(1, ...history.map((value) => Math.abs(value ?? 0)));
    const half = CHART_HEIGHT / 2;
    chart.setAttribute('viewBox', `0 0 ${history.length} ${CHART_HEIGHT}`);
    bars = history.map((value, i) => {
      if (value === null) return null;
      const bar = document.createElementNS(SVG, 'rect');
      const height = Math.max(0.6, (Math.abs(value) / reach) * half);
      bar.setAttribute('x', String(i + 0.08));
      bar.setAttribute('width', '0.84');
      bar.setAttribute('y', String(value > 0 ? half - height : half));
      bar.setAttribute('height', String(height));
      bar.style.fill = warmthInk(value);
      return bar;
    });
    chart.replaceChildren(...bars.filter((bar) => bar !== null));
    const by = warmedBy(warming, history);
    change.textContent =
      by === null
        ? t('warming.change.unknown', { from: String(EARLY[0]) })
        : t(by < 0 ? 'warming.change.colder' : 'warming.change.warmer', {
            heat: warmthText(Math.abs(by), false),
            from: String(file.lastFull - 9),
            to: String(file.lastFull),
            first: String(EARLY[0]),
            last: String(EARLY[1]),
          });
  };

  /** Ce que disent le curseur et la lecture, à l'année du moment. */
  const tell = (): void => {
    if (!warming) return;
    const { file } = warming;
    box.checked = layer.isShown();
    if (layer.spot() !== told) tellSpot();
    const year = layer.year() ?? Number(slider.value);
    slider.value = String(year);
    const value = history[year - file.first] ?? null;
    const name =
      year === lastYear(file) && file.lastMonths < 12
        ? t('warming.year.part', {
            year: String(year),
            month: new Intl.DateTimeFormat(intlLocale(), {
              month: 'long',
              timeZone: 'UTC',
            }).format(Date.UTC(year, file.lastMonths - 1, 15)),
          })
        : String(year);
    const line = t('warming.plate', {
      year: name,
      heat: value === null ? t('warming.unknown') : warmthText(value),
    });
    if (yearLine.textContent !== line) yearLine.textContent = line;
    slider.setAttribute('aria-valuetext', line);
    bars.forEach((bar, i) =>
      bar?.classList.toggle('is-now', i === year - file.first)
    );
    const label = t(layer.isPlaying() ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('warming.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !warming);
    if (!warming) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = warming;
    lead.textContent = t('warming.lead', { from: '1951', to: '1980' });
    shownText.textContent = t('warming.show');
    timeText.textContent = t('launches.slider');
    fieldText.textContent = t('moonheat.pick');
    const touched = option(TOUCHED, warmingSpotName(null));
    touched.disabled = true;
    pick.replaceChildren(
      option('', t('warming.pick.none')),
      ...file.places.map(({ id }) => option(id, warmingSpotName(id))),
      touched
    );
    const bar = make('div', 'bi-heat-bar');
    const [first, last] = [WARMTH_INKS[0][0], WARMTH_INKS.at(-1)![0]];
    const part = (degrees: number): string =>
      `${((100 * (degrees - first)) / (last - first)).toPrecision(3)}%`;
    bar.style.background = `linear-gradient(to right, ${WARMTH_INKS.map(
      ([degrees, ink]) => `${ink} ${part(degrees)}`
    ).join(', ')})`;
    const ticks = make('div', 'bi-heat-ticks');
    ticks.append(
      ...[first, 0, 2, last].map((degrees) => {
        const tick = make('span');
        tick.style.left = part(degrees);
        tick.textContent = warmthText(degrees);
        return tick;
      })
    );
    scale.replaceChildren(bar, ticks);
    note.textContent = t('warming.note');
    sources.replaceChildren(
      link(file.source, 'NASA GISS, GISTEMP v4'),
      ...file.places.flatMap(({ id, page }) => [
        ' · ',
        link(
          page,
          {
            arctic: 'NASA Earth Observatory',
            'cold-spot': 'Penn State',
            'el-nino': 'NOAA',
          }[id]
        ),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tellSpot();
    tell();
  };

  const open = async (): Promise<void> => {
    if (warming) return;
    try {
      warming = await layer.load();
      failed = false;
      slider.min = String(warming.file.first);
      slider.max = String(lastYear(warming.file));
      slider.step = '1';
      slider.value = slider.max;
    } catch (error) {
      failed = true;
      Logger.warn('[Warming] carte illisible', error);
    }
    write();
  };
  const go = (spot = layer.spot(), year?: number | null): void => {
    if (!warming) return;
    layer.show(warming, { year: year ?? Number(slider.value), spot });
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) go(null);
    else {
      layer.hide();
      tell();
    }
  });
  slider.addEventListener('input', () => go());
  pick.addEventListener('change', () => {
    if (!warming) return;
    const spot = warmingSpot(warming.file, pick.value);
    go(spot, spot?.id && TOLD_YEAR[spot.id]);
    requestPlaceDive(warmingDive(spot));
  });
  play.addEventListener('click', () => {
    if (!warming) return;
    if (layer.isPlaying()) layer.pause();
    else {
      const year = Number(slider.value);
      // Arrivé à la dernière année, on repart de la première.
      layer.play(
        warming,
        year >= lastYear(warming.file) ? warming.file.first : year
      );
    }
    tell();
  });
  onGlobeTap(
    api,
    WARMING_WORLD,
    () => warming !== null && layer.isShown() && !block.hidden,
    (lat, lon) => go({ lat, lon, id: null })
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === WARMING_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
