/**
 * LE BLOC « UNE BOUTEILLE À LA MER » DE LA FICHE DE LA TERRE (lot 77) : on touche la mer, deux cents bouteilles partent de là, et la fiche dit où
 * elles s'échouent et au bout de combien de temps. Le dessin est `ui/driftLayer`, le calcul `core/drift`. Rien ne se charge avant l'ouverture du
 * bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import { arrivalsAt, stepsOf, type Drift } from '@/core/drift';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  countryName,
  DRIFT_WORLD,
  driftDive,
  driftLayer,
  driftSpot,
  driftSpotName,
  spanText,
  type Cast,
  type DriftSpot,
} from './driftLayer';
import { onGlobeTap } from './globeTap';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './driftBlock.css';

/** Les pays nommés, au plus. */
const NAMED = 6;
/** L'option d'un endroit touché, qui n'est pas dans la liste. */
const TOUCHED = 'touched';

export function setupDriftBlock(api: PublicAPI, bodyInfo: BodyInfoPanel): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = driftLayer({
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
  const block = make('details', 'bi-measured bi-drift');
  block.id = 'drift';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'drift-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'drift-place';
  field.append(fieldText, pick);
  const story = make('p');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'drift-time';
  time.append(timeText, slider);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'drift-play';
  const line = make('p', 'bi-heat-now');
  const list = make('ul', 'bi-drift-list');
  const far = make('p');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    field,
    story,
    time,
    play,
    line,
    list,
    far,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let drift: Drift | null = null;
  let failed = false;
  let told: Cast | null = null;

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
  const number = (value: number): string => value.toLocaleString(intlLocale());

  /** Ce qui ne change qu'avec le lancer : d'où il part, et la première arrivée loin. */
  const tellCast = (): void => {
    if (!drift) return;
    const cast = layer.current();
    told = cast;
    const id = cast?.spot.id;
    pick.value = cast ? (id ?? TOUCHED) : '';
    story.hidden = !id;
    if (id) story.textContent = t(`drift.story.${id}`);
    for (const part of [time, play, list, far])
      part.toggleAttribute('hidden', !cast?.bottles);
    line.hidden = !cast;
    if (!cast) return;
    if (!cast.bottles) {
      line.textContent = t('drift.nowhere');
      return;
    }
    const { chosen } = cast;
    far.textContent = chosen
      ? t('drift.far', {
          country: countryName(chosen.landed ?? null),
          time: spanText(drift.file, chosen.lats.length - 1),
        })
      : t('drift.none');
  };

  /** Ce que disent le curseur et la lecture, au moment du voyage. */
  const tell = (): void => {
    if (!drift) return;
    const cast = layer.current();
    box.checked = layer.isShown();
    if (cast !== told) tellCast();
    if (!cast?.bottles) return;
    const step = Math.floor(layer.step());
    slider.value = String(step);
    const { ashore, countries } = arrivalsAt(cast.bottles, step);
    const text = t('drift.now', {
      time: spanText(drift.file, step),
      count: number(ashore),
      all: number(cast.bottles.length),
    });
    if (line.textContent !== text) {
      line.textContent = text;
      slider.setAttribute('aria-valuetext', text);
      list.replaceChildren(
        ...countries.slice(0, NAMED).map(({ country, count }) => {
          const item = make('li');
          item.textContent = t('drift.country', {
            country: countryName(country),
            count: number(count),
          });
          return item;
        })
      );
    }
    const label = t(layer.isPlaying() ? 'launches.pause' : 'drift.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('drift.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !drift);
    if (!drift) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { file } = drift;
    lead.textContent = t('drift.lead');
    shownText.textContent = t('drift.show');
    fieldText.textContent = t('drift.pick');
    timeText.textContent = t('drift.time');
    const none = option('', t('drift.pick.none'));
    none.disabled = true;
    const touched = option(TOUCHED, driftSpotName(null));
    touched.disabled = true;
    pick.replaceChildren(
      none,
      ...file.places.map(({ id }) => option(id, driftSpotName(id))),
      touched
    );
    note.textContent = t('drift.note', {
      buoys: number(file.buoys),
      first: String(file.first),
    });
    sources.replaceChildren(
      link(file.source, 'NOAA Global Drifter Program (CC BY 4.0)'),
      ' · ',
      link('https://www.naturalearthdata.com/', 'Natural Earth'),
      ...file.places.flatMap(({ id, page }) => [
        ' · ',
        link(
          page,
          {
            florida: 'WSVN',
            ducks: 'Wikipedia',
            paula: 'Western Australian Museum',
            patch: 'NOAA Marine Debris Program',
          }[id]
        ),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    tellCast();
    line.textContent = '';
    tell();
  };

  const open = async (): Promise<void> => {
    if (drift) return;
    try {
      drift = await layer.load();
      failed = false;
      slider.min = '0';
      slider.max = String(stepsOf(drift.file));
      slider.step = '1';
    } catch (error) {
      failed = true;
      Logger.warn('[Drift] bonds illisibles', error);
    }
    write();
  };
  const cast = (spot: DriftSpot): void => {
    if (!drift) return;
    layer.cast(drift, spot);
    tell();
  };
  const go = (id: string): void => {
    const spot = drift && driftSpot(drift.file, id);
    if (!spot) return;
    cast(spot);
    requestPlaceDive(driftDive(spot));
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) go('florida');
    else {
      layer.hide();
      tell();
    }
  });
  pick.addEventListener('change', () => go(pick.value));
  slider.addEventListener('input', () => {
    layer.seek(Number(slider.value));
    tell();
  });
  play.addEventListener('click', () => {
    if (layer.isPlaying()) layer.pause();
    else layer.play();
    tell();
  });
  onGlobeTap(
    api,
    DRIFT_WORLD,
    () => drift !== null && layer.isShown() && !block.hidden,
    (lat, lon) => cast({ lat, lon, id: null })
  );

  onLocaleChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === DRIFT_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
