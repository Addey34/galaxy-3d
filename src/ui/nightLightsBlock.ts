/**
 * LE BLOC « LES LUMIÈRES DE LA NUIT » DE LA FICHE DE LA TERRE (lot 84) : onze périodes depuis 1992, ce qui a changé, et la lumière du pays touché.
 * Le dessin est `ui/nightLightsLayer`, le calcul `core/nightLights`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  growth,
  LIGHT_PLACES,
  lightPlace,
  lightsOf,
  type NightLightsFile,
} from '@/core/nightLights';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import {
  CHANGE_INKS,
  lightCountry,
  lightsDive,
  LIGHTS_WORLD,
  nightLightsLayer,
  periodText,
} from './nightLightsLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './nightLightsBlock.css';

export function setupNightLightsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = nightLightsLayer({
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
  const tick = (
    id: string
  ): [HTMLLabelElement, HTMLInputElement, HTMLElement] => {
    const label = make('label', 'bi-ring-assisted');
    const box = make('input');
    box.type = 'checkbox';
    box.id = id;
    const text = make('span');
    label.append(box, text);
    return [label, box, text];
  };
  const block = make('details', 'bi-measured');
  block.id = 'night-lights';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const [shown, box, shownText] = tick('lights-shown');
  const field = make('label', 'bi-launches-year');
  const fieldText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'lights-period';
  slider.min = '0';
  slider.step = '1';
  field.append(fieldText, slider);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'lights-play';
  const [changed, changeBox, changedText] = tick('lights-change');
  const legend = make('ul', 'bi-lights-legend');
  const places = make('label', 'bi-quakes-pick');
  const placesText = make('span');
  const pick = make('select');
  pick.id = 'lights-place';
  places.append(placesText, pick);
  const line = make('p', 'bi-heat-now');
  line.id = 'lights-now';
  const bars = make('div', 'bi-lights-bars');
  bars.id = 'lights-bars';
  bars.setAttribute('role', 'img');
  const ends = make('div', 'bi-lights-ends');
  const [oldest, newest] = [make('span'), make('span')];
  ends.append(oldest, newest);
  const touch = make('p');
  touch.id = 'lights-touch';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  const controls = [
    field,
    play,
    changed,
    legend,
    places,
    line,
    bars,
    ends,
    touch,
  ];
  block.append(summary, lead, shown, ...controls, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  let file: NightLightsFile | null = null;
  let failed = false;
  /** Le pays dont on lit la lumière ; `null` : le monde. */
  let country: string | null = null;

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
  /** « 2,6 fois la lumière de 1992 à 1994 », « 65 % de lumière en moins que… ». */
  const changeText = (from: number, to: number): string => {
    const ratio = growth(lightsOf(file!, country), from, to);
    const before = periodText(file!, from);
    if (ratio === null) return t('lights.few');
    if (ratio >= 1.95)
      return t('lights.times', {
        count: ratio.toLocaleString(intlLocale(), {
          maximumSignificantDigits: 2,
        }),
        before,
      });
    const percent = Math.round(Math.abs(ratio - 1) * 100);
    if (percent < 5) return t('lights.same', { before });
    return t(ratio > 1 ? 'lights.more' : 'lights.less', {
      percent: (percent / 100).toLocaleString(intlLocale(), {
        style: 'percent',
      }),
      before,
    });
  };

  const tell = (): void => {
    if (!file) return;
    const on = layer.isShown();
    box.checked = on;
    for (const part of controls) part.toggleAttribute('hidden', !on);
    if (!on) return;
    const since = layer.since();
    const period = layer.period();
    changeBox.checked = since !== null;
    legend.toggleAttribute('hidden', since === null);
    if (document.activeElement !== slider || layer.isPlaying())
      slider.value = String(period);
    slider.setAttribute('aria-valuetext', periodText(file, period));
    const label = t(layer.isPlaying() ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
    const from = since ?? 0;
    const text = t('lights.now', {
      who: country === null ? t('lights.world') : lightCountry(country),
      period: periodText(file, period),
      change: period === from ? t('lights.start') : changeText(from, period),
    });
    if (line.textContent === text) return;
    line.textContent = text;
    bars.setAttribute('aria-label', text);
    const lights = lightsOf(file, country);
    const top = Math.max(...lights, 1);
    bars.replaceChildren(
      ...lights.map((light, k) => {
        const bar = make('span', k === period ? 'bi-lights-now' : '');
        bar.style.height = `${(light / top) * 100}%`;
        return bar;
      })
    );
  };

  const write = (): void => {
    summary.textContent = t('lights.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { periods, pages } = file;
    lead.textContent = t('lights.lead');
    shownText.textContent = t('lights.show');
    fieldText.textContent = t('lights.slider');
    slider.max = String(periods.length - 1);
    changedText.textContent = t('lights.compare');
    legend.replaceChildren(
      ...(['lit', 'out', 'same'] as const).map((what) => {
        const item = make('li');
        const dot = make('i');
        dot.style.background = CHANGE_INKS[what];
        item.append(dot, t(`lights.change.${what}`));
        return item;
      })
    );
    placesText.textContent = t('lights.places');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('ocean.choose')),
      ...LIGHT_PLACES.map(({ id }) => option(id, t(`lights.place.${id}`)))
    );
    pick.value = was;
    oldest.textContent = String(periods[0]![0]);
    newest.textContent = String(periods.at(-1)![1]);
    touch.textContent = t('lights.touch');
    note.textContent = t('lights.note');
    sources.replaceChildren(
      link(file.source, 'Harmonized Nighttime Lights'),
      ' · ',
      link(file.paper, 'Chiovelli et al. 2026'),
      ...Object.values(pages).flatMap((page) => [
        ' · ',
        link(page, new URL(page).hostname.replace(/^www\./, '')),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    line.textContent = '';
    tell();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[Lights] lumières de la nuit illisibles', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!file) return;
    pick.value = '';
    country = null;
    if (box.checked) {
      layer.show(file, file.periods.length - 1);
      requestPlaceDive(lightsDive('world', 'card'));
    } else layer.hide();
    tell();
  });
  play.addEventListener('click', () => {
    if (layer.isPlaying()) layer.pause();
    else layer.play();
    tell();
  });
  slider.addEventListener('input', () => {
    layer.seek(Number(slider.value));
    tell();
  });
  changeBox.addEventListener('change', () => {
    layer.compare(changeBox.checked ? 0 : null);
    // Comparer la première période à elle-même ne montrerait rien.
    if (changeBox.checked && layer.period() === 0)
      layer.seek(file!.periods.length - 1);
    tell();
  });
  pick.addEventListener('change', () => {
    const place = lightPlace(pick.value);
    if (!place) return;
    country = place.country ?? null;
    layer.show(file!, place.to, {
      // Le monde et les deux Corées se regardent éclairés ; ailleurs, c'est le changement qui parle.
      since: place.plain ? null : place.from,
    });
    requestPlaceDive(lightsDive(place.id, 'card'));
    tell();
  });
  onGlobeTap(
    api,
    LIGHTS_WORLD,
    () => file !== null && layer.isShown() && !block.hidden,
    (lat, lon) => {
      country = layer.countryAt(lat, lon);
      layer.mark(
        country === null ? null : { lat, lon, name: lightCountry(country) }
      );
      tell();
    }
  );

  onLocaleChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === LIGHTS_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
