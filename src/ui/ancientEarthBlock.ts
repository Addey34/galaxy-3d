/**
 * LE BLOC « LA TERRE D'AUTREFOIS » DE LA FICHE DE LA TERRE (lot 63) : un curseur de 540 millions d'années, quelques moments à voir, une ville
 * d'aujourd'hui à suivre, et les bords des plaques avec leur vitesse. Le dessin est `ui/ancientEarthLayer`, le calcul `core/ancientEarth`.
 * Rien ne se charge avant l'ouverture du bloc ; comme tout contenu de scène, rien n'est mémorisé.
 */
import {
  ancientCity,
  GEOLOGIC_PERIODS,
  groundOf,
  nearestEdge,
  oldestAge,
  PLATE_PLACES,
  type AncientCity,
  type AncientEarthFile,
  type PlateFile,
  type PlateMove,
  type PlatePlace,
} from '@/core/ancientEarth';
import { getUnitSystem, onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import { getAnnouncer } from './announcer';
import {
  ageName,
  ANCIENT_WORLD,
  ancientEarthLayer,
  cityName,
  globeView,
  PLATE_INK,
  plateName,
  platePlace,
  sentence,
} from './ancientEarthLayer';
import type { BodyInfoPanel } from './bodyInfo';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './ancientEarthBlock.css';

/** Des moments à voir, et le point du globe qu'on met en face. */
export const ANCIENT_MOMENTS = [
  { age: 540, lat: -30, lon: -60 },
  { age: 375, lat: -15, lon: 10 },
  { age: 305, lat: -5, lon: 25 },
  { age: 255, lat: 0, lon: 30 },
  { age: 200, lat: 15, lon: 10 },
  { age: 150, lat: 20, lon: 0 },
  { age: 90, lat: 35, lon: -50 },
  { age: 65, lat: 22, lon: -60 },
  { age: 45, lat: 15, lon: 75 },
] as const;
const FIRST_AGE = 200;
const DEFAULT_CITY = 'Paris';

const degrees = (lat: number): string => {
  const deg = Math.round(Math.abs(lat));
  if (deg === 0) return t('ancient.equator');
  return t(lat > 0 ? 'ancient.north' : 'ancient.south', { deg: String(deg) });
};
const percent = (share: number): string =>
  Math.round(share).toLocaleString(intlLocale());
const periodName = (index: number): string =>
  t(`ancient.period.${GEOLOGIC_PERIODS[index]!}`);

/** La vitesse d'un bord, par an : des centimètres, ou des pouces. */
function perYear(mm: number): string {
  const [value, name] =
    getUnitSystem() === 'imperial' ? [mm / 25.4, 'in'] : [mm / 10, 'cm'];
  return `${value.toLocaleString(intlLocale(), { maximumFractionDigits: 1 })}\u00a0${name}`;
}

export function setupAncientEarthBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = ancientEarthLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-ancient';
  block.id = 'ancient-earth';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const button = (className = ''): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bi-notable-place ${className}`.trim();
    return b;
  };
  const check = (
    id: string
  ): { root: HTMLLabelElement; box: HTMLInputElement; text: HTMLElement } => {
    const root = document.createElement('label');
    root.className = 'bi-ring-assisted';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = id;
    const text = document.createElement('span');
    root.append(box, text);
    return { root, box, text };
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const shown = check('ancient-earth-shown');
  const field = document.createElement('label');
  field.className = 'bi-ancient-age';
  const fieldText = document.createElement('span');
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = 'ancient-earth-age';
  const ends = document.createElement('span');
  ends.className = 'bi-ancient-ends';
  const [oldest, newest] = [
    document.createElement('span'),
    document.createElement('span'),
  ];
  ends.append(oldest, newest);
  field.append(fieldText, slider, ends);
  const state = paragraph('bi-ancient-state');
  const play = button('bi-ancient-play');
  const cityField = document.createElement('label');
  cityField.className = 'bi-quakes-pick';
  const cityText = document.createElement('span');
  const cityPick = document.createElement('select');
  cityPick.id = 'ancient-earth-city';
  cityField.append(cityText, cityPick);
  const cityStory = paragraph('bi-ancient-city');
  cityStory.setAttribute('role', 'status');
  const momentsTitle = paragraph('bi-measured-title');
  const momentList = document.createElement('ul');
  momentList.className = 'bi-notable-list';
  const moments = ANCIENT_MOMENTS.map((moment) => {
    const b = button('bi-ancient-moment');
    b.dataset['age'] = String(moment.age);
    b.addEventListener('click', () => {
      go(moment.age);
      requestPlaceDive(globeView(moment.lat, moment.lon));
      getAnnouncer().announce(b.textContent ?? '');
    });
    const item = document.createElement('li');
    item.append(b);
    momentList.append(item);
    return b;
  });
  const note = paragraph('bi-notable-hint');
  const platesTitle = paragraph('bi-measured-title');
  const platesShown = check('plates-shown');
  const legend = document.createElement('ul');
  legend.className = 'bi-plates-legend';
  const keys = (['apart', 'slide', 'close'] as const).map((kind) => {
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'bi-plates-swatch';
    swatch.style.background = PLATE_INK[kind];
    const text = document.createElement('span');
    item.append(swatch, text);
    legend.append(item);
    return { kind, text };
  });
  const placeField = document.createElement('label');
  placeField.className = 'bi-quakes-pick';
  const placeText = document.createElement('span');
  const placePick = document.createElement('select');
  placePick.id = 'plates-place';
  placeField.append(placeText, placePick);
  const placeStory = paragraph();
  placeStory.setAttribute('role', 'status');
  const platesNote = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    shown.root,
    field,
    state,
    play,
    cityField,
    cityStory,
    momentsTitle,
    momentList,
    note,
    platesTitle,
    platesShown.root,
    legend,
    placeField,
    placeStory,
    platesNote,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: AncientEarthFile | null = null;
  let plates: PlateFile | null = null;
  let failed = false;

  const pickedPlace = (): PlatePlace | undefined =>
    PLATE_PLACES.find(({ id }) => id === placePick.value);
  const see = (): void => {
    const place = pickedPlace();
    if (place) requestPlaceDive(platePlace(place));
  };
  const morning = createMorningLine(
    api,
    () => {
      const place = layer.arePlatesShown() && pickedPlace();
      return place ? { body: ANCIENT_WORLD, ...place } : null;
    },
    see
  );
  placeStory.after(morning.night, morning.button);

  const pickedCity = (): AncientCity | null =>
    file?.cities.find(({ name }) => name === cityPick.value) ?? null;
  const ageNow = (): number =>
    layer.isShown() ? layer.age() : -Number(slider.value);

  /** Ce que disent le curseur et la ville, à l'âge du moment. */
  const tell = (): void => {
    if (!file) return;
    const age = ageNow();
    const i = age / file.step;
    const [first, second] = file.periods[i]!;
    const period =
      second === undefined
        ? periodName(first!)
        : t('ancient.between', {
            a: periodName(first!),
            b: periodName(second),
          });
    const line = t(age === 0 ? 'ancient.state.now' : 'ancient.state', {
      age: sentence(ageName(age)),
      period,
      land: percent(file.land[i]!),
      now: percent(file.land[0]!),
    });
    if (state.textContent !== line) state.textContent = line;
    if (-Number(slider.value) !== age) slider.value = String(-age);
    slider.setAttribute('aria-valuetext', ageName(age));
    shown.box.checked = layer.isShown();
    platesShown.box.checked = layer.arePlatesShown();
    const label = t(layer.isPlaying() ? 'ancient.pause' : 'ancient.play');
    if (play.textContent !== label) play.textContent = label;
    const city = pickedCity();
    cityStory.hidden = !city;
    if (!city) return;
    const at = ancientCity(file, city, age);
    const ground = groundOf(file, city, age);
    const told =
      age > city.born
        ? t('ancient.city.unborn', {
            city: cityName(city),
            born: city.born.toLocaleString(intlLocale()),
          })
        : !at || ground === '-'
          ? t('ancient.city.unknown', { city: cityName(city) })
          : t(age === 0 ? 'ancient.city.now' : 'ancient.city', {
              city: cityName(city),
              age: ageName(age),
              then: degrees(at.lat),
              ground: t(
                ground === 'm'
                  ? 'ancient.ground.mountain'
                  : ground === 'l'
                    ? 'ancient.ground.land'
                    : ground === 's'
                      ? 'ancient.ground.sea'
                      : 'ancient.ground.deep'
              ),
              today: degrees(city.lat),
            });
    if (cityStory.textContent !== told) cityStory.textContent = told;
  };

  const go = (age: number): void => {
    if (!file) return;
    layer.show(file, age, pickedCity());
    tell();
  };

  const tellPlace = (): void => {
    const place = pickedPlace();
    const edge = place && plates && nearestEdge(plates, place);
    placeStory.hidden = !edge;
    if (!place || !edge) return;
    placeStory.textContent = `${t(`plates.story.${place.id}`)} ${t(
      `plates.speed.${place.kind}`,
      { speed: perYear(edge.mm) }
    )}`;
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
    summary.textContent = t('ancient.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        (part as HTMLElement).hidden = !file;
    if (!file) {
      lead.textContent = t(failed ? 'ancient.failed' : 'ancient.reading');
      return;
    }
    lead.textContent = t('ancient.lead');
    shown.text.textContent = t('ancient.show');
    fieldText.textContent = t('ancient.slider');
    oldest.textContent = sentence(ageName(oldestAge(file)));
    newest.textContent = sentence(ageName(0));
    slider.min = String(-oldestAge(file));
    slider.max = '0';
    slider.step = String(file.step);
    cityText.textContent = t('ancient.city.pick');
    const was = cityPick.value || DEFAULT_CITY;
    const collator = new Intl.Collator(intlLocale());
    cityPick.replaceChildren(
      option('', t('ancient.city.none')),
      ...file.cities
        .map((city) => ({ value: city.name, text: cityName(city) }))
        .sort((a, b) => collator.compare(a.text, b.text))
        .map(({ value, text }) => option(value, text))
    );
    cityPick.value = was;
    momentsTitle.textContent = t('ancient.moments');
    ANCIENT_MOMENTS.forEach(({ age }, i) => {
      moments[i]!.textContent = t('ancient.moment', {
        age: sentence(ageName(age)),
        what: t(`ancient.moment.${age}` as MessageKey),
      });
    });
    note.textContent = t('ancient.note');
    platesTitle.textContent = t('plates.label');
    platesShown.text.textContent = t('plates.show');
    for (const { kind, text } of keys)
      text.textContent = t(`plates.kind.${kind satisfies PlateMove}`);
    placeText.textContent = t('plates.pick');
    const place = placePick.value;
    placePick.replaceChildren(
      option('', t('plates.none')),
      ...PLATE_PLACES.map(({ id }) => option(id, plateName(id)))
    );
    placePick.value = place;
    platesNote.textContent = t('plates.note');
    sources.replaceChildren(
      link('https://doi.org/10.5281/zenodo.5460860', 'Scotese & Wright 2018'),
      ' · ',
      link('https://doi.org/10.5281/zenodo.10596610', 'PALEOMAP'),
      ' (',
      link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
      ') · ',
      link('https://github.com/fraxen/tectonicplates', 'Bird 2003, Ahlenius'),
      ' (',
      link('https://opendatacommons.org/licenses/by/1-0/', 'ODC-BY'),
      ')'
    );
    tell();
    tellPlace();
  };

  const open = async (): Promise<void> => {
    if (file) return;
    try {
      file = await layer.load();
      failed = false;
      slider.min = String(-oldestAge(file));
      slider.value = String(-FIRST_AGE);
    } catch (error) {
      failed = true;
      Logger.warn('[AncientEarth] relevé illisible', error);
    }
    write();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  slider.addEventListener('input', () => go(-Number(slider.value)));
  shown.box.addEventListener('change', () => {
    if (shown.box.checked) go(-Number(slider.value));
    else {
      layer.hide();
      tell();
    }
  });
  play.addEventListener('click', () => {
    if (!file) return;
    if (layer.isPlaying()) layer.pause();
    else {
      // Arrivé à aujourd'hui, on repart du plus vieux.
      const from = ageNow() || oldestAge(file);
      layer.show(file, from, pickedCity());
      layer.play(file, from, 0);
    }
    tell();
  });
  cityPick.addEventListener('change', () => {
    const age = ageNow();
    go(age);
    const city = pickedCity();
    const at = file && city && ancientCity(file, city, age);
    if (at) requestPlaceDive(globeView(at.lat, at.lon));
  });
  const showPlates = async (): Promise<void> => {
    try {
      plates ??= await layer.loadPlates();
    } catch (error) {
      Logger.warn('[Plates] relevé illisible', error);
      platesShown.box.checked = false;
      return;
    }
    const place = pickedPlace();
    // Les bords des plaques sont ceux d'aujourd'hui : ils n'ont pas leur place sur la carte d'un autre âge.
    layer.hide();
    layer.showPlates(plates, place ?? null);
    tell();
    tellPlace();
    see();
  };
  platesShown.box.addEventListener('change', () => {
    if (platesShown.box.checked) void showPlates();
    else layer.hidePlates();
  });
  placePick.addEventListener('change', () => {
    if (placePick.value) void showPlates();
    else {
      placeStory.hidden = true;
      if (plates && layer.arePlatesShown()) layer.showPlates(plates);
    }
  });

  onLocaleChange(write);
  onUnitSystemChange(tellPlace);
  write();
  let lastText = -Infinity;
  api.animationSystem.onFrame(() => {
    block.hidden = bodyInfo.currentBody() !== ANCIENT_WORLD;
    const now = performance.now();
    if (block.hidden || !block.open || now - lastText < 200) return;
    lastText = now;
    tell();
    if (file) morning.refresh();
  });
}
