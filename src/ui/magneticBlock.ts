/**
 * LE BLOC « LE PÔLE NORD QUI SE PROMÈNE » DE LA FICHE DE LA TERRE (lot 76) : le chemin du pôle magnétique, année par année, et la boussole de
 * l'endroit choisi ou touché. Le dessin du globe est `ui/magneticLayer`, le calcul `core/magneticPole`. Rien ne se charge avant l'ouverture du
 * bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  declinationHistory,
  fromTruePoleKm,
  lastPoleYear,
  missKm,
  poleAt,
  poleSpeedKm,
  TOLD_YEAR,
  type MagneticFile,
} from '@/core/magneticPole';
import { getUnitSystem, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import {
  compassDive,
  compassPlaceName,
  compassSpot,
  compassText,
  kmText,
  MAGNETIC_WORLD,
  magneticLayer,
  type CompassSpot,
} from './magneticLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './magneticBlock.css';

const SVG = 'http://www.w3.org/2000/svg';
const CHART_HEIGHT = 70;
/** Ce qu'on marche droit sur l'aiguille, pour dire l'écart : dix kilomètres, ou dix milles. */
const WALK = 10;
const KM_PER_MILE = 1.609344;
/** L'option d'un endroit touché, qui n'est pas dans la liste. */
const TOUCHED = 'touched';

export function setupMagneticBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = magneticLayer({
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
  const draw = <K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string>
  ): SVGElementTagNameMap[K] => {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes))
      element.setAttribute(name, value);
    return element;
  };
  const block = make('details', 'bi-measured bi-compass');
  block.id = 'magnetic';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'magnetic-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'magnetic-year';
  time.append(timeText, slider);
  const poleLine = make('p', 'bi-heat-now');
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'magnetic-play';
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'magnetic-place';
  field.append(fieldText, pick);
  const now = make('div', 'bi-compass-now');
  const dial = draw('svg', { viewBox: '-40 -40 80 80', 'aria-hidden': 'true' });
  const pointer = draw('g', {});
  pointer.append(
    draw('path', { d: 'M-5 0L0 30L5 0Z', fill: '#f4f6fb' }),
    draw('path', { d: 'M-5 0L0 -30L5 0Z', fill: '#ff5a4d' })
  );
  dial.append(
    draw('circle', { r: '37', fill: 'none', stroke: '#ffffff' }),
    draw('path', {
      d: 'M0 0V-37',
      stroke: '#ffffff',
      'stroke-dasharray': '4 4',
    }),
    pointer
  );
  const nowText = make('p');
  nowText.setAttribute('role', 'status');
  now.append(dial, nowText);
  const story = make('p');
  const chartTitle = make('p', 'bi-measured-title');
  const chart = draw('svg', {
    class: 'bi-compass-chart',
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  const curve = draw('path', { class: 'bi-heat-line' });
  const zero = draw('path', { class: 'bi-heat-freezing' });
  const cursor = draw('path', { class: 'bi-heat-cursor' });
  chart.append(zero, curve, cursor);
  const ends = make('div', 'bi-heat-hours');
  const cause = make('p');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    time,
    poleLine,
    play,
    field,
    now,
    story,
    chartTitle,
    chart,
    ends,
    cause,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: MagneticFile | null = null;
  let failed = false;
  /** L'endroit dont la fiche parle déjà, et les boussoles de son histoire. */
  let told: CompassSpot | null = null;
  let history: readonly number[] = [];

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

  /** Ce qui ne change qu'avec l'endroit : sa boussole, son histoire et sa courbe. */
  const tellSpot = (): void => {
    if (!file) return;
    const spot = layer.spot();
    told = spot;
    pick.value = spot ? (spot.id ?? TOUCHED) : '';
    for (const part of [now, chartTitle, chart, ends])
      part.toggleAttribute('hidden', !spot);
    story.hidden = !spot?.id;
    history = spot ? declinationHistory(file, spot.lat, spot.lon) : [];
    if (!spot) return;
    if (spot.id) story.textContent = t(`compass.story.${spot.id}`);
    chartTitle.textContent = t('compass.chart', {
      place: compassPlaceName(spot.id),
    });
    // L'ouest en bas, l'est en haut, le vrai nord au trait pointillé.
    const top = Math.max(5, ...history);
    const low = Math.min(-5, ...history);
    const y = (degrees: number): string =>
      (4 + ((CHART_HEIGHT - 8) * (top - degrees)) / (top - low)).toPrecision(4);
    const width = history.length - 1;
    chart.setAttribute('viewBox', `0 0 ${width} ${CHART_HEIGHT}`);
    zero.setAttribute('d', `M0 ${y(0)}H${width}`);
    // Une boussole qui passe par le sud saute d'un bord à l'autre : la courbe s'interrompt.
    curve.setAttribute(
      'd',
      history
        .map(
          (value, i) =>
            `${i && Math.abs(value - history[i - 1]!) < 180 ? 'L' : 'M'}${i} ${y(value)}`
        )
        .join('')
    );
  };

  /** Ce que disent le curseur et la lecture, à l'année du moment. */
  const tell = (): void => {
    if (!file) return;
    box.checked = layer.isShown();
    if (layer.spot() !== told) tellSpot();
    const year = layer.year() ?? Number(slider.value);
    slider.value = String(year);
    const speed = poleSpeedKm(file, 'north', year);
    const line = t(speed === null ? 'compass.pole.first' : 'compass.pole.now', {
      year: String(year),
      away: kmText(fromTruePoleKm(poleAt(file, 'north', year))),
      speed: kmText(speed ?? 0),
    });
    if (poleLine.textContent !== line) poleLine.textContent = line;
    slider.setAttribute('aria-valuetext', line);
    const label = t(layer.isPlaying() ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
    if (!told) return;
    const at = year - file.fieldFirst;
    const degrees = history[at];
    pointer.toggleAttribute('hidden', degrees === undefined);
    cursor.toggleAttribute('hidden', degrees === undefined);
    let text = t('compass.unknown', { first: String(file.fieldFirst) });
    if (degrees !== undefined) {
      pointer.setAttribute('transform', `rotate(${degrees.toPrecision(4)})`);
      cursor.setAttribute('d', `M${at} 0V${CHART_HEIGHT}`);
      const walked = getUnitSystem() === 'imperial' ? WALK * KM_PER_MILE : WALK;
      const where = t('compass.points', { where: compassText(degrees) });
      text =
        Math.abs(degrees) < 0.5
          ? where
          : `${where} ${t('compass.walk', {
              walk: kmText(walked),
              miss: kmText(missKm(degrees, walked)),
            })}`;
    }
    if (nowText.textContent !== text) nowText.textContent = text;
  };

  const write = (): void => {
    summary.textContent = t('compass.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('compass.lead');
    shownText.textContent = t('compass.show');
    timeText.textContent = t('launches.slider');
    fieldText.textContent = t('moonheat.pick');
    const touched = option(TOUCHED, compassPlaceName(null));
    touched.disabled = true;
    pick.replaceChildren(
      option('', t('compass.pick.none')),
      ...file.places.map(({ id }) => option(id, compassPlaceName(id))),
      touched
    );
    const last = lastPoleYear(file);
    ends.replaceChildren(
      ...[file.fieldFirst, last].map((year) => {
        const end = make('span');
        end.textContent = String(year);
        return end;
      })
    );
    cause.textContent = t('compass.cause', {
      away: kmText(fromTruePoleKm(poleAt(file, 'south', last))),
    });
    note.textContent = t('compass.note', { first: String(file.fieldFirst) });
    const { pages } = file;
    sources.replaceChildren(
      link(pages.source, 'NOAA NCEI'),
      ' · ',
      link(pages.igrf, 'IGRF-14, IAGA'),
      ' · ',
      link(pages.cause, 'ESA'),
      ' · ',
      link(pages.greenwich, 'British Geological Survey'),
      ' · ',
      link(pages.fairbanks, 'NOAA'),
      ' · ',
      link(pages.reversal, 'USGS'),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tellSpot();
    tell();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
      slider.min = String(file.first);
      slider.max = String(lastPoleYear(file));
      slider.step = '1';
      slider.value = slider.max;
    } catch (error) {
      failed = true;
      Logger.warn('[Magnetic] relevé illisible', error);
    }
    write();
  };
  const go = (spot = layer.spot(), year?: number | null): void => {
    if (!file) return;
    layer.show(file, { year: year ?? Number(slider.value), spot });
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) {
      go(null);
      requestPlaceDive(compassDive(null));
    } else {
      layer.hide();
      tell();
    }
  });
  slider.addEventListener('input', () => go());
  pick.addEventListener('change', () => {
    if (!file) return;
    const spot = compassSpot(file, pick.value);
    go(spot, spot?.id && TOLD_YEAR[spot.id]);
    requestPlaceDive(compassDive(spot));
  });
  play.addEventListener('click', () => {
    if (!file) return;
    if (layer.isPlaying()) layer.pause();
    else {
      const year = Number(slider.value);
      // Arrivé à la dernière année, on repart de la première ; une boussole, elle, ne se calcule pas si loin.
      layer.play(
        file,
        year < lastPoleYear(file)
          ? year
          : layer.spot()
            ? file.fieldFirst
            : file.first
      );
    }
    tell();
  });
  onGlobeTap(
    api,
    MAGNETIC_WORLD,
    () => file !== null && layer.isShown() && !block.hidden,
    (lat, lon) =>
      go(
        { lat, lon, id: null },
        Math.max(Number(slider.value), file!.fieldFirst)
      )
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === MAGNETIC_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
