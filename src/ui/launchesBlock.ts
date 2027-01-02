/**
 * LE BLOC « D'OÙ PARTENT LES FUSÉES » DE LA FICHE DE LA TERRE (lot 71) : toutes les bases sur le globe, une année à la fois ou à la suite, et une
 * base choisie avec son premier lancement, ses années et l'élan que son sol lui donne. Le dessin est `ui/launchLayer`, le calcul
 * `core/launchSites`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  busiestYear,
  groundSpeedKmh,
  isTold,
  lastLaunchYear,
  launchesIn,
  type LaunchFile,
  type LaunchSite,
} from '@/core/launchSites';
import { convertSpeedKmh, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  LAUNCH_GLOBE,
  LAUNCH_WORLD,
  launchDive,
  launchLayer,
  siteCountry,
  siteName,
  TOTAL_INK,
  YEAR_INK,
} from './launchLayer';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';

const CHART_HEIGHT = 60;
const SVG = 'http://www.w3.org/2000/svg';
const whole = (n: number): string => n.toLocaleString(intlLocale());

export function setupLaunchesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = launchLayer({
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
  const block = make('details', 'bi-measured bi-launches');
  block.id = 'launches';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'launches-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const legend = make('ul', 'bi-launches-legend');
  const [totalKey, yearKey] = [TOTAL_INK, YEAR_INK].map((ink) => {
    const item = make('li');
    const dot = make('span', 'bi-launches-dot');
    dot.style.background = ink;
    const text = make('span');
    item.append(dot, text);
    legend.append(item);
    return text;
  }) as [HTMLElement, HTMLElement];
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'launches-site';
  field.append(fieldText, pick);
  const story = make('p');
  story.setAttribute('role', 'status');
  const facts = make('p', 'bi-launches-facts');
  const chartTitle = make('p', 'bi-measured-title');
  const chart = document.createElementNS(SVG, 'svg');
  chart.setAttribute('class', 'bi-launches-chart');
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'launches-year';
  time.append(timeText, slider);
  const yearLine = make('p', 'bi-launches-state');
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'launches-play';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    legend,
    field,
    story,
    facts,
    chartTitle,
    chart,
    time,
    yearLine,
    play,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: LaunchFile | null = null;
  let failed = false;
  let bars: SVGRectElement[] = [];
  const picked = (): LaunchSite | null =>
    file?.sites.find(({ id }) => id === pick.value) ?? null;
  const see = (): void => {
    const site = picked();
    requestPlaceDive(site ? launchDive(site) : LAUNCH_GLOBE);
  };
  const morning = createMorningLine(
    api,
    () => {
      const site = layer.isShown() && picked();
      return site ? { body: LAUNCH_WORLD, lat: site.lat, lon: site.lon } : null;
    },
    see
  );
  story.after(morning.night, morning.button);

  const day = (iso: string): string =>
    formatIsoDay(iso, getLocale(), intlLocale());

  /** Ce que disent le curseur et la lecture, à l'année du moment. */
  const tell = (): void => {
    if (!file) return;
    const year = layer.year() ?? Number(slider.value);
    const site = picked();
    slider.value = String(year);
    const line = t('launches.year', {
      year: String(year),
      count: whole(launchesIn(file, year, site ?? undefined)),
    });
    if (yearLine.textContent !== line) yearLine.textContent = line;
    slider.setAttribute('aria-valuetext', line);
    bars.forEach((bar, i) =>
      bar.classList.toggle('bi-launches-bar-now', i === year - file!.firstYear)
    );
    box.checked = layer.isShown();
    const label = t(layer.isPlaying() ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const drawBars = (): void => {
    if (!file) return;
    const site = picked();
    const counts = file.sites[0]!.years.map((_, i) =>
      launchesIn(file!, file!.firstYear + i, site ?? undefined)
    );
    const most = Math.max(...counts);
    chart.setAttribute('viewBox', `0 0 ${counts.length} ${CHART_HEIGHT}`);
    bars = counts.map((count, i) => {
      const bar = document.createElementNS(SVG, 'rect');
      const height = (count / most) * CHART_HEIGHT;
      bar.setAttribute('x', String(i + 0.12));
      bar.setAttribute('width', '0.76');
      bar.setAttribute('y', String(CHART_HEIGHT - height));
      bar.setAttribute('height', String(height));
      return bar;
    });
    chart.replaceChildren(...bars);
    chartTitle.textContent = t(
      site ? 'launches.chart.site' : 'launches.chart',
      site
        ? {
            site: siteName(site),
            year: String(busiestYear(file, site).year),
            count: whole(most),
          }
        : { count: whole(most), year: yearOf(counts.indexOf(most)) }
    );
  };
  const yearOf = (i: number): string => String(file!.firstYear + i);

  const tellSite = (): void => {
    const site = picked();
    facts.hidden = !site;
    story.hidden = !site || !isTold(site.id);
    if (!site || !file) return;
    const speed = convertSpeedKmh(
      Math.round(groundSpeedKmh(site.lat) / 10) * 10
    );
    story.textContent = isTold(site.id)
      ? t(`launches.story.${site.id}`, {
          count: whole(busiestYear(file, site).count),
          total: whole(site.total),
        })
      : '';
    facts.textContent = [
      `${siteCountry(site)}.`,
      t('launches.fact.count', {
        total: whole(site.total),
        failed: whole(site.failed),
      }),
      site.first
        ? t('launches.fact.first', {
            day: day(site.first.day),
            rocket: site.first.rocket,
          })
        : t('launches.fact.none'),
      t('launches.fact.speed', {
        speed: `${speed.value.toLocaleString(intlLocale(), { maximumFractionDigits: 0 })}\u00a0${speed.unit}`,
      }),
    ].join(' ');
  };

  const go = (year = layer.year() ?? Number(slider.value)): void => {
    if (!file) return;
    layer.show(file, { year, site: picked() });
    tell();
  };

  const option = (value: string, text: string): HTMLOptionElement => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    return o;
  };
  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  const write = (): void => {
    summary.textContent = t('launches.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        (part as HTMLElement).hidden = !file;
    if (!file) {
      lead.textContent = t(failed ? 'launches.failed' : 'launches.reading');
      return;
    }
    lead.textContent = t('launches.lead', {
      total: whole(file.total),
      sites: whole(file.sites.length),
      year: String(file.firstYear),
    });
    shownText.textContent = t('launches.show');
    totalKey.textContent = t('launches.key.total', {
      year: String(file.firstYear),
    });
    yearKey.textContent = t('launches.key.year');
    fieldText.textContent = t('launches.pick');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('launches.pick.none')),
      ...file.sites.map((site) =>
        option(
          site.id,
          t('launches.option', {
            site: siteName(site),
            country: siteCountry(site),
            total: whole(site.total),
          })
        )
      )
    );
    pick.value = was;
    timeText.textContent = t('launches.slider');
    note.textContent = t('launches.note', { last: day(file.last) });
    sources.replaceChildren(
      link(file.source, 'GCAT (J. McDowell, planet4589.org/space/gcat)'),
      ', CC BY · ',
      link(file.pages.south, 'The Planetary Society'),
      ' · ',
      link(file.pages.platform, 'ASI')
    );
    drawBars();
    tell();
    tellSite();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
      slider.min = String(file.firstYear);
      slider.max = String(lastLaunchYear(file));
      slider.step = '1';
      slider.value = slider.max;
    } catch (error) {
      failed = true;
      Logger.warn('[Launches] relevé illisible', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  slider.addEventListener('input', () => go(Number(slider.value)));
  box.addEventListener('change', () => {
    if (box.checked) go();
    else {
      layer.hide();
      tell();
    }
  });
  pick.addEventListener('change', () => {
    drawBars();
    tellSite();
    go();
    see();
  });
  play.addEventListener('click', () => {
    if (!file) return;
    if (layer.isPlaying()) layer.pause();
    else {
      const year = Number(slider.value);
      // Arrivé à la dernière année, on repart de la première.
      const from = year >= lastLaunchYear(file) ? file.firstYear : year;
      go(from);
      layer.play(file, from);
      if (!picked()) see();
    }
    tell();
  });

  onLocaleChange(write);
  onUnitSystemChange(tellSite);
  write();
  let lastText = -Infinity;
  api.animationSystem.onFrame(() => {
    block.hidden = bodyInfo.currentBody() !== LAUNCH_WORLD;
    const at = performance.now();
    if (block.hidden || !block.open || at - lastText < 200) return;
    lastText = at;
    tell();
    if (file) morning.refresh();
  });
}
