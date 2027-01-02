/**
 * LE BLOC « LES FORÊTS QUI DISPARAISSENT » DE LA FICHE DE LA TERRE (lot 87) : la carte des causes, sept endroits racontés, et ce que le monde ou le
 * pays touché a perdu chaque année. Le dessin est `ui/forestLayer`, le calcul `core/forestLoss`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  FOREST_GROUPS,
  FOREST_INKS,
  FOREST_PLACES,
  forestPlace,
  historyOf,
  lossOf,
  type ForestFile,
  type ForestGroup,
} from '@/core/forestLoss';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  countryName,
  FOREST_WORLD,
  forestDive,
  forestLayer,
  type ForestSpot,
} from './forestLayer';
import { onGlobeTap } from './globeTap';
import { areaText } from './heightText';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './forestBlock.css';

export function setupForestBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = forestLayer({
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
  const choice = (
    id: string
  ): [HTMLLabelElement, HTMLElement, HTMLSelectElement] => {
    const label = make('label', 'bi-quakes-pick');
    const text = make('span');
    const select = make('select');
    select.id = id;
    label.append(text, select);
    return [label, text, select];
  };
  const block = make('details', 'bi-measured');
  block.id = 'forest-loss';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'forest-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const [places, placesText, pick] = choice('forest-place');
  const story = make('p');
  story.id = 'forest-story';
  story.setAttribute('role', 'status');
  const [filter, filterText, onlyPick] = choice('forest-only');
  const now = make('p', 'bi-heat-now');
  now.id = 'forest-now';
  const causes = make('ul', 'bi-forest-causes');
  const chart = make('div', 'bi-forest-years');
  chart.setAttribute('aria-hidden', 'true');
  const ends = make('div', 'bi-forest-ends');
  ends.setAttribute('aria-hidden', 'true');
  const here = make('p');
  here.id = 'forest-here';
  here.setAttribute('role', 'status');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    places,
    story,
    filter,
    now,
    causes,
    chart,
    ends,
    here,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: ForestFile | null = null;
  let failed = false;
  /** Le pays dont on lit les pertes ; `null` : le monde. */
  let country: string | null = null;
  let spot: ForestSpot | null = null;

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
  const percent = (share: number): string =>
    share > 0 && share < 0.01
      ? t('forest.few', {
          percent: (0.01).toLocaleString(intlLocale(), { style: 'percent' }),
        })
      : share.toLocaleString(intlLocale(), {
          style: 'percent',
          maximumFractionDigits: 0,
        });
  const tell = (): void => {
    if (!file) return;
    box.checked = layer.isShown();
    onlyPick.value = layer.only() ?? '';
    const place = forestPlace(pick.value);
    story.hidden = !place;
    if (place) story.textContent = t(`forest.story.${place.id}`);
    const history = historyOf(file, country);
    const who = country === null ? t('lights.world') : countryName(country);
    for (const part of [causes, chart, ends])
      part.toggleAttribute('hidden', !history);
    if (history) {
      const { total, shares } = lossOf(history);
      now.textContent = t('forest.now', {
        who,
        first: String(file.first),
        last: String(file.last),
        area: areaText(total),
      });
      causes.replaceChildren(
        ...FOREST_GROUPS.map((group, k) => {
          const item = make('li');
          const dot = make('i');
          dot.style.background = FOREST_INKS[group];
          const name = make('span');
          name.textContent = t(`forest.group.${group}`);
          const part = make('b');
          part.textContent = percent(shares[k]!);
          item.append(dot, name, part);
          return item;
        })
      );
      const years = history[0]!.map((_, y) =>
        history.reduce((sum, group) => sum + group[y]!, 0)
      );
      const top = Math.max(...years, 1);
      chart.replaceChildren(
        ...years.map((year, y) => {
          const column = make('span');
          column.style.height = `${(100 * year) / top}%`;
          column.append(
            ...FOREST_GROUPS.map((group, k) => {
              const part = make('i');
              part.style.background = FOREST_INKS[group];
              part.style.height = `${(100 * history[k]![y]!) / (year || 1)}%`;
              return part;
            })
          );
          return column;
        })
      );
    } else now.textContent = t('forest.none', { who });
    here.textContent = !spot
      ? t('forest.touch')
      : spot.cause
        ? t('forest.here', { cause: t(`forest.cause.${spot.cause}`) })
        : t('forest.here.none');
  };

  const write = (): void => {
    summary.textContent = t('forest.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('forest.lead', { year: String(file.first) });
    shownText.textContent = t('forest.show');
    placesText.textContent = t('lights.places');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('ocean.choose')),
      ...FOREST_PLACES.map(({ id }) => option(id, t(`forest.place.${id}`)))
    );
    pick.value = was;
    filterText.textContent = t('forest.only');
    onlyPick.replaceChildren(
      option('', t('forest.all')),
      ...FOREST_GROUPS.map((group) => option(group, t(`forest.group.${group}`)))
    );
    ends.replaceChildren(
      ...[file.first, file.last].map((year) => {
        const end = make('span');
        end.textContent = String(year);
        return end;
      })
    );
    note.textContent = t('forest.note', {
      first: String(file.first),
      last: String(file.mapLast),
    });
    sources.replaceChildren(
      link(file.source, 'World Resources Institute, Google DeepMind'),
      ' · ',
      link(file.table, 'Our World in Data, Global Forest Watch'),
      ...Object.values(file.pages).flatMap((page) => [
        ' · ',
        link(page, 'WRI'),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tell();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[Forest] carte illisible', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!file) return;
    spot = null;
    country = null;
    pick.value = '';
    if (box.checked) {
      layer.show(file);
      requestPlaceDive(forestDive('world', 'card'));
    } else layer.hide();
    tell();
  });
  pick.addEventListener('change', () => {
    const place = forestPlace(pick.value);
    if (!file || !place) return;
    spot = null;
    country = place.country ?? null;
    layer.show(file, null, place.id);
    requestPlaceDive(forestDive(place.id, 'card'));
    tell();
  });
  onlyPick.addEventListener('change', () => {
    if (!file) return;
    const arriving = !layer.isShown();
    spot = null;
    layer.show(file, (onlyPick.value || null) as ForestGroup | null);
    if (arriving) requestPlaceDive(forestDive('world', 'card'));
    tell();
  });
  onGlobeTap(
    api,
    FOREST_WORLD,
    () => file !== null && layer.isShown() && !block.hidden,
    (lat, lon) => {
      spot = layer.touch(lat, lon);
      country = spot.country;
      pick.value = '';
      tell();
    }
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let mine = false;
  let was = false;
  api.animationSystem.onFrame(() => {
    const before = mine;
    mine = bodyInfo.currentBody() === FOREST_WORLD;
    block.hidden = !mine;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (before && !mine && layer.isShown()) layer.hide();
    // Une visite, ou une autre carte, a pu l'allumer ou l'éteindre.
    if (mine && block.open && was !== layer.isShown()) {
      was = layer.isShown();
      tell();
    }
  });
}
