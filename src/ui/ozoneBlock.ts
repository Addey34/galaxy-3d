/**
 * LE BLOC « LE TROU DANS LA COUCHE D'OZONE » DE LA FICHE DE LA TERRE (lot 86) : la carte d'une année au-dessus du pôle Sud, six moments racontés,
 * les années qui défilent, et la taille du trou, une barre par an. Le dessin est `ui/ozoneLayer`, le calcul `core/ozoneHole`. Rien ne se
 * charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  HOLE_DOBSON,
  OZONE_INKS,
  OZONE_VIEWS,
  ozoneMap,
  ozoneYear,
  lastOzoneYear,
  type Ozone,
  type OzoneView,
} from '@/core/ozoneHole';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import {
  holeText,
  OZONE_WORLD,
  ozoneLayer,
  spotText,
  thicknessText,
  type OzoneSpot,
} from './ozoneLayer';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './ozoneBlock.css';

/** L'option d'une année choisie au curseur, qui n'est pas un moment raconté. */
const OTHER = 'other';
const TICKS = [100, HOLE_DOBSON, 300, 400];

export function setupOzoneBlock(api: PublicAPI, bodyInfo: BodyInfoPanel): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = ozoneLayer({
    camera: api.cameraSystem.camera,
    cameraSystem: api.cameraSystem,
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
  const block = make('details', 'bi-measured bi-ozone');
  block.id = 'ozone-hole';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'ozone-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const scale = make('div', 'bi-ozone-scale');
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'ozone-view';
  field.append(fieldText, pick);
  const story = make('p');
  story.id = 'ozone-story';
  story.setAttribute('role', 'status');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'ozone-year';
  time.append(timeText, slider);
  const now = make('p', 'bi-heat-now');
  now.id = 'ozone-now';
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'ozone-play';
  const chartTitle = make('p', 'bi-measured-title');
  const chart = make('div', 'bi-ozone-years');
  chart.setAttribute('aria-hidden', 'true');
  const ends = make('div', 'bi-ozone-ends');
  ends.setAttribute('aria-hidden', 'true');
  const spotLine = make('p');
  spotLine.id = 'ozone-here';
  spotLine.setAttribute('role', 'status');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    scale,
    field,
    story,
    time,
    now,
    play,
    chartTitle,
    chart,
    ends,
    spotLine,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let ozone: Ozone | null = null;
  let failed = false;
  /** La carte que la fiche décrit, allumée ou non. */
  let map = 0;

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
  const set = (element: HTMLElement, text: string): void => {
    if (element.textContent !== text) element.textContent = text;
  };

  /** Ce que disent la liste, le curseur et la lecture, à la carte du moment. */
  const tell = (): void => {
    if (!ozone) return;
    const { file } = ozone;
    map = layer.map() ?? map;
    box.checked = layer.isShown();
    const view = layer.isPlaying()
      ? undefined
      : OZONE_VIEWS.find((id) => ozoneMap(file, id) === map);
    pick.value = view ?? OTHER;
    story.hidden = !view;
    if (view) set(story, t(`ozone.story.${view}`));
    const year = ozoneYear(file, map);
    slider.value = String(year);
    const line = holeText(file, map);
    set(now, line);
    slider.setAttribute('aria-valuetext', line);
    [...chart.children].forEach((bar, i) =>
      bar.classList.toggle('bi-ozone-now', i === year - file.first)
    );
    const spot = layer.spot();
    set(spotLine, spot ? spotText(ozone, spot, map) : t('ozone.touch'));
    set(play, t(layer.isPlaying() ? 'launches.pause' : 'launches.play'));
  };

  const write = (): void => {
    summary.textContent = t('ozone.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !ozone);
    if (!ozone) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = ozone;
    lead.textContent = t('ozone.lead', { thickness: thicknessText(300) });
    shownText.textContent = t('ozone.show');
    fieldText.textContent = t('ozone.views');
    timeText.textContent = t('launches.slider');
    const other = option(OTHER, t('ozone.view.other'));
    other.disabled = true;
    pick.replaceChildren(
      ...OZONE_VIEWS.map((id) =>
        option(
          id,
          t(`ozone.view.${id}`, {
            year: String(ozoneYear(file, ozoneMap(file, id))),
          })
        )
      ),
      other
    );
    const bar = make('div', 'bi-ozone-bar');
    const [first, last] = [OZONE_INKS[0][0], OZONE_INKS.at(-1)![0]];
    const part = (dobson: number): string =>
      `${((100 * (dobson - first)) / (last - first)).toPrecision(3)}%`;
    bar.style.background = `linear-gradient(to right, ${OZONE_INKS.map(
      ([dobson, ink]) => `${ink} ${part(dobson)}`
    ).join(', ')})`;
    const ticks = make('div', 'bi-ozone-ticks');
    ticks.append(
      ...TICKS.map((dobson) => {
        const tick = make('span');
        tick.style.left = part(dobson);
        tick.textContent = thicknessText(dobson);
        return tick;
      })
    );
    const legend = make('div');
    legend.textContent = t('ozone.legend', {
      thickness: thicknessText(HOLE_DOBSON),
    });
    scale.replaceChildren(bar, ticks, legend);
    chartTitle.textContent = t('ozone.chart');
    const most = Math.max(...file.years.map((year) => year?.mean ?? 0));
    chart.replaceChildren(
      ...file.years.map((year) => {
        const column = make('span');
        column.style.height = `${(100 * (year?.mean ?? 0)) / most}%`;
        return column;
      })
    );
    ends.replaceChildren(
      ...[file.first, lastOzoneYear(file)].map((year) => {
        const end = make('span');
        end.textContent = String(year);
        return end;
      })
    );
    note.textContent = t('ozone.note');
    sources.replaceChildren(
      link(file.source, 'NASA Ozone Watch'),
      ' · ',
      link(file.pages['history']!, 'NASA'),
      ' · ',
      link(file.pages['everyone']!, 'EPA'),
      ' · ',
      link(file.pages['recovery']!, t('ozone.wmo')),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tell();
  };

  const open = async (): Promise<void> => {
    if (ozone) return;
    try {
      ozone = await layer.load();
      failed = false;
      slider.min = String(ozone.file.first);
      slider.max = String(lastOzoneYear(ozone.file));
      slider.step = '1';
      map = ozoneMap(ozone.file, 'now');
    } catch (error) {
      failed = true;
      Logger.warn('[Ozone] carte illisible', error);
    }
    write();
  };
  /** Montre cette carte ; au premier allumage, on va la voir au pôle Sud. */
  const go = (next: number, spot?: OzoneSpot): void => {
    if (!ozone) return;
    const arriving = !layer.isShown();
    layer.show(ozone, next, spot);
    if (arriving) void layer.frame('card');
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) go(map);
    else {
      layer.hide();
      tell();
    }
  });
  pick.addEventListener('change', () => {
    if (ozone) go(ozoneMap(ozone.file, pick.value as OzoneView));
  });
  slider.addEventListener('input', () => {
    if (ozone) go(Number(slider.value) - ozone.file.first);
  });
  play.addEventListener('click', () => {
    if (!ozone) return;
    if (layer.isPlaying()) layer.pause();
    else {
      const year = ozoneYear(ozone.file, map) - ozone.file.first;
      // Arrivé à la dernière année, on repart de la première.
      const from = year >= ozone.file.years.length - 1 ? 0 : year;
      go(from);
      layer.play(ozone, from);
    }
    tell();
  });
  onGlobeTap(
    api,
    OZONE_WORLD,
    () => ozone !== null && layer.isShown() && !block.hidden,
    (lat, lon) => go(map, { lat, lon })
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === OZONE_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
