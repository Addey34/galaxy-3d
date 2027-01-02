/**
 * LE BLOC « UNE GOUTTE DE PLUIE JUSQU'À LA MER » DE LA FICHE DE LA TERRE (lot 81) : la carte des bassins, et le voyage de l'eau depuis l'endroit
 * touché. Le dessin est `ui/rainLayer`, le calcul `core/rivers`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  RIVER_OCEANS,
  type RainPath,
  type RainPlaceId,
  type RiverGrid,
} from '@/core/rivers';
import { convertDistanceKm, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import { requestPlaceDive } from './placeDive';
import {
  DROP_INKS,
  nameIn,
  OCEAN_INKS,
  rainDive,
  rainDrops,
  rainLayer,
  RAIN_WORLD,
} from './rainLayer';
import './quakesBlock.css';
import './rainBlock.css';

const TOUCHED = 'touched';

export function setupRainBlock(api: PublicAPI, bodyInfo: BodyInfoPanel): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = rainLayer({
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
  const block = make('details', 'bi-measured bi-rain');
  block.id = 'rain';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'rain-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const legend = make('ul', 'bi-rain-list');
  legend.id = 'rain-legend';
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'rain-place';
  field.append(fieldText, pick);
  const ways = make('ol', 'bi-rain-list');
  ways.id = 'rain-ways';
  const replay = make('button', 'bi-notable-place');
  replay.type = 'button';
  replay.id = 'rain-replay';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    legend,
    field,
    ways,
    replay,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let rivers: RiverGrid | null = null;
  let failed = false;
  /** L'endroit raconté, `TOUCHED`, ou rien. */
  let chosen = '';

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
  const row = (ink: string, text: string, drop = false): HTMLLIElement => {
    const li = make('li');
    const swatch = make(
      'span',
      `bi-rain-swatch${drop ? ' bi-rain-swatch-drop' : ''}`
    );
    swatch.style.background = ink;
    swatch.setAttribute('aria-hidden', 'true');
    const words = make('span');
    words.textContent = text;
    li.append(swatch, words);
    return li;
  };
  /** « Rhône. Arrivée : mer Méditerranée, après 800 km. » */
  const wayText = ({ km, rivers: way, sea }: RainPath): string => {
    const { file } = rivers!;
    const { value, unit } = convertDistanceKm(km.at(-1)!);
    const length = `${Number(value.toPrecision(2)).toLocaleString(intlLocale())} ${unit}`;
    const names = way
      .map(({ river }) => nameIn(file, file.rivers[river]!))
      .join(', ');
    return [
      ...(names ? [t('rain.by', { rivers: names })] : []),
      sea === null
        ? t('rain.stays', { length })
        : t('rain.ends', { sea: nameIn(file, file.seas[sea]!), length }),
    ].join(' ');
  };

  const tell = (): void => {
    if (!rivers) return;
    const on = layer.isShown();
    box.checked = on;
    const paths = on ? layer.paths() : [];
    for (const part of [legend, field]) part.toggleAttribute('hidden', !on);
    for (const part of [ways, replay])
      part.toggleAttribute('hidden', !paths.length);
    pick.value = chosen;
    ways.replaceChildren(
      ...paths.map((path, k) =>
        row(DROP_INKS[k % DROP_INKS.length]!, wayText(path), true)
      )
    );
  };

  const write = (): void => {
    summary.textContent = t('rain.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !rivers);
    if (!rivers) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = rivers;
    lead.textContent = t('rain.lead');
    shownText.textContent = t('rain.show');
    legend.replaceChildren(
      ...RIVER_OCEANS.map((ocean) =>
        row(OCEAN_INKS[ocean], t(`rain.ocean.${ocean}`))
      )
    );
    fieldText.textContent = t('rain.place');
    pick.replaceChildren(
      option('', t('rain.choose')),
      ...file.places.map(({ id }) => option(id, t(`rain.place.${id}`))),
      option(TOUCHED, t('moonheat.place.touched'))
    );
    replay.textContent = t('rain.replay');
    note.textContent = t('rain.note');
    sources.replaceChildren(
      link(file.source, 'MERIT Hydro IHU'),
      ' (',
      link(file.licence, 'ODbL'),
      ') · ',
      link(file.names, 'Natural Earth'),
      ...Object.values(file.pages).flatMap((page) => [
        ' · ',
        link(page, new URL(page).hostname.replace(/^www\./, '')),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tell();
  };

  const open = async (): Promise<void> => {
    if (rivers) return;
    try {
      rivers = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[Rain] fleuves illisibles', error);
    }
    write();
  };
  const drop = (
    id: string,
    drops: readonly (readonly [number, number])[]
  ): void => {
    layer.show(rivers!, drops);
    chosen = drops.length ? id : '';
    tell();
    requestPlaceDive(rainDive(layer.paths(), 'card'));
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!rivers) return;
    if (box.checked) drop('', []);
    else {
      layer.hide();
      tell();
    }
  });
  pick.addEventListener('change', () => {
    const id = pick.value as RainPlaceId | typeof TOUCHED | '';
    // « L'endroit touché » n'en désigne un qu'une fois le globe touché.
    if (id === TOUCHED) tell();
    else drop(id, id ? rainDrops(rivers!, id) : []);
  });
  replay.addEventListener('click', () => layer.replay());
  onGlobeTap(
    api,
    RAIN_WORLD,
    () => rivers !== null && layer.isShown() && !block.hidden,
    (lat, lon) => {
      // En mer, la goutte est déjà arrivée.
      if (rivers!.cellAt(lat, lon) !== null) drop(TOUCHED, [[lat, lon]]);
    }
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let here = false;
  let on = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === RAIN_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    // Une visite l'allume ou l'éteint sans passer par la case.
    if (on === layer.isShown()) return;
    on = layer.isShown();
    tell();
  });
}
