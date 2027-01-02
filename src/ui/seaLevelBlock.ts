/**
 * LE BLOC « LA MER QUI MONTE ET QUI DESCEND » DE LA FICHE DE LA TERRE (lot 70) : un curseur du niveau de la mer, neuf endroits à voir, et la courbe
 * des 800 000 dernières années à remonter. Le dessin est `ui/seaLevelLayer`, le calcul `core/seaLevel`. Rien ne se charge avant l'ouverture du
 * bloc ; comme tout contenu de scène, rien n'est mémorisé.
 */
import {
  historyPath,
  historyY,
  landChange,
  oldestKyr,
  SEA_MAX_M,
  SEA_MIN_M,
  SEA_PLACES,
  seaAt,
  seaPlace,
  type SeaLevelFile,
  type SeaState,
} from '@/core/seaLevel';
import { onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import {
  SEA_WORLD,
  seaDive,
  seaLevelLayer,
  seaName,
  seaPlaceName,
  yearsName,
} from './seaLevelLayer';
import { metresName } from './heightText';
import './quakesBlock.css';
import './seaLevelBlock.css';

const CHART = { width: 300, height: 64 } as const;
const SVG = 'http://www.w3.org/2000/svg';

export function setupSeaLevelBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = seaLevelLayer({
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
  const button = (): HTMLButtonElement => {
    const b = make('button', 'bi-notable-place');
    b.type = 'button';
    return b;
  };
  /** Un curseur, son nom et ce que valent ses deux bouts. */
  const slider = (
    id: string
  ): {
    root: HTMLLabelElement;
    text: HTMLElement;
    input: HTMLInputElement;
    left: HTMLElement;
    right: HTMLElement;
  } => {
    const root = make('label', 'bi-sea-slider');
    const text = make('span');
    const input = make('input');
    input.type = 'range';
    input.id = id;
    const ends = make('span', 'bi-sea-ends');
    const [left, right] = [make('span'), make('span')];
    ends.append(left, right);
    root.append(text, input, ends);
    return { root, text, input, left, right };
  };

  const block = make('details', 'bi-measured bi-sea');
  block.id = 'sea-level';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const height = slider('sea-level-height');
  const state = make('p', 'bi-sea-state');
  const buttons = make('div', 'bi-sea-buttons');
  const [low, now, high] = [button(), button(), button()];
  low.id = 'sea-level-low';
  high.id = 'sea-level-high';
  now.id = 'sea-level-now';
  buttons.append(low, now, high);
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'sea-level-place';
  field.append(fieldText, pick);
  const story = make('p');
  story.setAttribute('role', 'status');
  const historyTitle = make('p', 'bi-measured-title');
  const historyText = make('p');
  const chart = document.createElementNS(SVG, 'svg');
  chart.setAttribute('class', 'bi-sea-chart');
  chart.setAttribute('viewBox', `0 0 ${CHART.width} ${CHART.height}`);
  chart.setAttribute('preserveAspectRatio', 'none');
  chart.setAttribute('aria-hidden', 'true');
  const curve = document.createElementNS(SVG, 'path');
  curve.setAttribute('class', 'bi-sea-curve');
  const zero = document.createElementNS(SVG, 'line');
  zero.setAttribute('class', 'bi-sea-zero');
  const cursor = document.createElementNS(SVG, 'line');
  cursor.setAttribute('class', 'bi-sea-cursor');
  cursor.setAttribute('y1', '0');
  cursor.setAttribute('y2', String(CHART.height));
  chart.append(zero, curve, cursor);
  const time = slider('sea-level-time');
  const play = button();
  play.id = 'sea-level-play';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    height.root,
    state,
    buttons,
    field,
    story,
    historyTitle,
    historyText,
    chart,
    time.root,
    play,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: SeaLevelFile | null = null;
  let failed = false;
  const picked = () => seaPlace(pick.value);
  const see = (): void => {
    const place = picked();
    if (place) requestPlaceDive(seaDive(place));
  };
  const morning = createMorningLine(
    api,
    () => {
      const place = layer.isShown() && picked();
      return place ? { body: SEA_WORLD, ...place } : null;
    },
    see
  );
  story.after(morning.night, morning.button);

  const current = (): SeaState =>
    layer.isShown() ? layer.state() : { metres: 0, kyr: null };

  /** Ce que disent les curseurs, au niveau du moment. */
  const tell = (): void => {
    if (!file) return;
    const { metres, kyr } = current();
    const level = seaName(metres);
    const change = landChange(file, metres);
    const line =
      Math.round(metres) === 0
        ? t('sea.state.today')
        : t(metres < 0 ? 'sea.state.lower' : 'sea.state.higher', {
            level,
            land: Math.abs(change).toLocaleString(intlLocale(), {
              maximumFractionDigits: 1,
            }),
          });
    if (state.textContent !== line) state.textContent = line;
    height.input.value = String(Math.round(metres));
    height.input.setAttribute('aria-valuetext', level);
    const at = kyr ?? 0;
    time.input.value = String(-Math.round(at));
    time.input.setAttribute('aria-valuetext', `${yearsName(at)}, ${level}`);
    const x = String((1 - at / oldestKyr(file)) * CHART.width);
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    const label = t(layer.isPlaying() ? 'sea.pause' : 'sea.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const go = (wanted: SeaState, glide = false): void => {
    if (!file) return;
    layer.show(file, wanted, { glide });
    tell();
  };

  const tellPlace = (): void => {
    const place = picked();
    story.hidden = !place;
    if (place)
      story.textContent = t(`sea.story.${place.id}`, {
        entrance: metresName(37),
      });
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
    summary.textContent = t('sea.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        (part as HTMLElement).hidden = !file;
    if (!file) {
      lead.textContent = t(failed ? 'sea.failed' : 'sea.reading');
      return;
    }
    const whole = (n: number): string => n.toLocaleString(intlLocale());
    lead.textContent = t('sea.lead', {
      years: whole(file.iceAge.years),
      height: metresName(file.iceAge.metres),
    });
    height.text.textContent = t('sea.slider');
    height.input.min = String(SEA_MIN_M);
    height.input.max = String(SEA_MAX_M);
    height.input.step = '1';
    height.left.textContent = `−${metresName(SEA_MIN_M)}`;
    height.right.textContent = `+${metresName(SEA_MAX_M)}`;
    low.textContent = yearsName(file.iceAge.years / 1000);
    now.textContent = t('sea.now');
    high.textContent = t('sea.melted');
    fieldText.textContent = t('sea.pick');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('sea.pick.none')),
      ...SEA_PLACES.map(({ id }) => option(id, seaPlaceName(id)))
    );
    pick.value = was;
    historyTitle.textContent = t('sea.history');
    const old = oldestKyr(file);
    historyText.textContent = t('sea.history.text', {
      years: whole(Math.round(old / 100) * 100_000),
      height: metresName(Math.min(...file.history)),
    });
    curve.setAttribute('d', historyPath(file, CHART.width, CHART.height));
    const y = String(historyY(file, 0, CHART.height));
    zero.setAttribute('x1', '0');
    zero.setAttribute('x2', String(CHART.width));
    zero.setAttribute('y1', y);
    zero.setAttribute('y2', y);
    time.text.textContent = t('sea.time');
    time.input.min = String(-old);
    time.input.max = '0';
    time.input.step = '1';
    time.left.textContent = yearsName(old);
    time.right.textContent = t('sea.now');
    note.textContent = t('sea.note', {
      spread: metresName(file.spreadM),
      since: whole(file.since1880Cm[0]),
      until: whole(file.since1880Cm[1]),
    });
    sources.replaceChildren(
      link(file.sources.relief, 'NOAA ETOPO1'),
      ' · ',
      link(file.sources.history, 'Spratt & Lisiecki 2016'),
      ' · ',
      link(file.sources.ice, 'Batchelor et al. 2019'),
      ' (',
      link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
      ') · ',
      link(file.pages['iceAge']!, 'USGS 1'),
      ' · ',
      link(file.pages['future']!, 'USGS 2')
    );
    tell();
    tellPlace();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[SeaLevel] relevé illisible', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  height.input.addEventListener('input', () =>
    go({ metres: Number(height.input.value), kyr: null })
  );
  low.addEventListener('click', () =>
    go({ metres: file!.iceAge.metres, kyr: null }, true)
  );
  high.addEventListener('click', () =>
    go({ metres: SEA_MAX_M, kyr: null }, true)
  );
  now.addEventListener('click', () => {
    layer.hide();
    tell();
  });
  pick.addEventListener('change', () => {
    const place = picked();
    tellPlace();
    if (!file || !place) return;
    go(
      {
        metres: place.sea === 'low' ? file.iceAge.metres : SEA_MAX_M,
        kyr: null,
      },
      true
    );
    see();
  });
  time.input.addEventListener('input', () => {
    if (!file) return;
    const kyr = -Number(time.input.value);
    go({ metres: seaAt(file, kyr), kyr });
  });
  play.addEventListener('click', () => {
    if (!file) return;
    if (layer.isPlaying()) layer.pause();
    else {
      // Arrivé à aujourd'hui, on repart du plus vieux.
      const kyr = current().kyr || oldestKyr(file);
      go({ metres: seaAt(file, kyr), kyr });
      layer.play(file, kyr, 0);
    }
    tell();
  });

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  api.animationSystem.onFrame(() => {
    block.hidden = bodyInfo.currentBody() !== SEA_WORLD;
    const at = performance.now();
    if (block.hidden || !block.open || at - lastText < 200) return;
    lastText = at;
    tell();
    if (file) morning.refresh();
  });
}
