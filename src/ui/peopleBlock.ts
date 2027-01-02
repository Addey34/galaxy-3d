/**
 * LE BLOC « LA TERRE SE REMPLIT » DE LA FICHE DE LA TERRE (lot 80) : un point par million de personnes depuis 12 000 ans, la moitié de
 * l'humanité dans un cercle, et combien vivaient autour de l'endroit touché. Le dessin est `ui/peopleLayer`, le calcul `core/population`. Rien ne
 * se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import { AROUND_KM, roundPeople, type PopulationFile } from '@/core/population';
import { convertDistanceKm, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import {
  PEOPLE_WORLD,
  peopleDive,
  peopleLayer,
  peopleText,
  spotDive,
  yearText,
} from './peopleLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './peopleBlock.css';

const TOUCHED = 'touched';

export function setupPeopleBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = peopleLayer({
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
  const block = make('details', 'bi-measured bi-people');
  block.id = 'people';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'people-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'people-time';
  slider.min = '0';
  slider.step = '1';
  time.append(timeText, slider);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'people-play';
  const line = make('p', 'bi-heat-now');
  const half = make('button', 'bi-notable-place');
  half.type = 'button';
  half.id = 'people-half';
  const halfText = make('p');
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'people-place';
  field.append(fieldText, pick);
  const around = make('ol', 'bi-people-around');
  around.id = 'people-around';
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    shown,
    time,
    play,
    line,
    half,
    halfText,
    field,
    around,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: PopulationFile | null = null;
  let failed = false;
  /** L'endroit choisi, et combien y vivaient aux années de la grille. */
  let spot: { id: string; lat: number; lon: number } | null = null;
  let counts: number[] | null = null;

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
  const km = (length: number): string => {
    const { value, unit } = convertDistanceKm(length);
    return `${Number(value.toPrecision(2)).toLocaleString(intlLocale())} ${unit}`;
  };

  /** Une ligne par année : sa barre se compare à la plus longue. */
  const tellAround = (): void => {
    pick.replaceChildren(
      option('', t('people.choose')),
      ...(spot?.id === TOUCHED
        ? [option(TOUCHED, t('moonheat.place.touched'))]
        : []),
      ...(file?.places ?? []).map(({ id }) =>
        option(id, t(`people.place.${id as 'paris'}`))
      )
    );
    pick.value = spot?.id ?? '';
    around.toggleAttribute('hidden', !counts);
    if (!file || !counts) return;
    const most = Math.max(...counts.map(roundPeople), 1);
    around.replaceChildren(
      ...file.grid.years.map((year, k) => {
        const row = make('li');
        const when = make('span');
        when.textContent = yearText(year);
        const people = make('span', 'bi-people-bar');
        people.textContent = peopleText(counts![k]!);
        people.style.setProperty(
          '--share',
          String(roundPeople(counts![k]!) / most)
        );
        row.append(when, people);
        return row;
      })
    );
  };

  /** Ce que disent le curseur et la lecture, à l'étape montrée. */
  const tell = (): void => {
    if (!file) return;
    const on = layer.isShown();
    box.checked = on;
    for (const part of [time, play, line, half, halfText, field])
      part.toggleAttribute('hidden', !on);
    around.toggleAttribute('hidden', !on || !counts);
    if (!on) return;
    const stage = layer.stage();
    slider.value = String(stage);
    const text = t('people.now', {
      when: yearText(file.years[stage]!),
      people: peopleText(file.totals[stage]!),
    });
    if (line.textContent !== text) {
      line.textContent = text;
      slider.setAttribute('aria-valuetext', text);
    }
    const label = t(layer.isPlaying() ? 'launches.pause' : 'people.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('people.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('people.lead');
    shownText.textContent = t('people.show');
    timeText.textContent = t('people.time');
    slider.max = String(file.years.length - 1);
    half.textContent = t('people.half');
    halfText.textContent = t('people.half.text', { km: km(file.circle.km) });
    fieldText.textContent = t('people.around', { km: km(AROUND_KM) });
    note.textContent = t('people.note');
    sources.replaceChildren(
      link(file.source, 'HYDE 3.3 (CC BY)'),
      ' · ',
      link(file.mirror, 'Zenodo'),
      ...Object.values(file.pages).flatMap((page) => [
        ' · ',
        link(page, new URL(page).hostname.replace(/^www\./, '')),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
    line.textContent = '';
    tellAround();
    tell();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[People] population illisible', error);
    }
    write();
  };
  const last = (): number => file!.years.length - 1;
  const choose = async (next: typeof spot): Promise<void> => {
    spot = next;
    counts = null;
    layer.mark(next);
    tellAround();
    if (!next) return;
    try {
      const found = await layer.around(next.lat, next.lon);
      if (spot === next) counts = found;
    } catch (error) {
      Logger.warn('[People] grille illisible', error);
    }
    tellAround();
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (!file) return;
    if (box.checked) {
      layer.show(file, 0);
      layer.play();
      layer.mark(spot);
      requestPlaceDive(peopleDive('world'));
    } else layer.hide();
    tell();
  });
  slider.addEventListener('input', () => {
    layer.seek(Number(slider.value));
    tell();
  });
  play.addEventListener('click', () => {
    if (layer.isPlaying()) layer.pause();
    else layer.play();
    tell();
  });
  half.addEventListener('click', () => {
    layer.show(file!, last(), { half: true });
    void choose(null);
    tell();
    requestPlaceDive(peopleDive('half'));
  });
  pick.addEventListener('change', () => {
    const place = file?.places.find(({ id }) => id === pick.value) ?? null;
    void choose(place);
    if (place) requestPlaceDive(spotDive(place.lat, place.lon));
  });
  onGlobeTap(
    api,
    PEOPLE_WORLD,
    () => file !== null && layer.isShown() && !block.hidden,
    (lat, lon) => void choose({ id: TOUCHED, lat, lon })
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === PEOPLE_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
