/**
 * LE BLOC « LES GRANDS VOYAGEURS » DE LA FICHE DE LA TERRE (lot 79) : dix animaux suivis par une balise, ensemble au fil d'une année ou un par
 * un, et l'histoire de chacun. Le dessin est `ui/travellerLayer`, le calcul `core/travellers`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  dayOfYear,
  nearestTraveller,
  type TravellerId,
  type TravellersFile,
} from '@/core/travellers';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import { requestPlaceDive } from './placeDive';
import {
  dayText,
  endOf,
  kmText,
  TRAVEL_WORLD,
  travellerDive,
  travellerLayer,
  travellerName,
} from './travellerLayer';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './travellersBlock.css';

/** L'année de tous : l'option qui n'est pas un animal. */
const ALL = 'all';
/** Un doigt posé à moins de tant de km d'un animal le choisit. */
const TAP_KM = 900;

export function setupTravellersBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = travellerLayer({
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
  const block = make('details', 'bi-measured bi-travellers');
  block.id = 'travellers';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'travellers-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'travellers-pick';
  field.append(fieldText, pick);
  const story = make('p');
  const time = make('label', 'bi-launches-year');
  const timeText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'travellers-time';
  slider.min = '0';
  slider.step = '1';
  time.append(timeText, slider);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'travellers-play';
  const line = make('p', 'bi-heat-now');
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
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: TravellersFile | null = null;
  let failed = false;
  /** Ce que la fiche raconte en ce moment ; `undefined` : rien encore. */
  let told: TravellerId | typeof ALL | '' | undefined;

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

  /** Ce qui ne change qu'avec le voyage choisi : son histoire, sa longueur, ses sources. */
  const tellChoice = (): void => {
    if (!file) return;
    const one = layer.current();
    pick.value = told || ALL;
    for (const part of [story, time, play, line])
      part.toggleAttribute('hidden', !told);
    story.textContent = one
      ? t(`travellers.story.${one.id}`, {
          far: kmText(one.farKm),
          path: kmText(one.pathKm),
        })
      : t('travellers.story.all');
    slider.max = String(endOf(one));
    sources.replaceChildren(
      link(
        one ? `https://doi.org/${one.doi}` : file.source,
        one ? `Movebank (${one.credit})` : 'Movebank (CC0, CC BY 4.0)'
      ),
      ...(one
        ? [one.page, ...(one.also ? [one.also] : [])].flatMap((page) => [
            ' · ',
            link(page, new URL(page).hostname.replace(/^www\./, '')),
          ])
        : []),
      ` · ${t('interior.read', {
        day: formatIsoDay(file.retrieved, getLocale(), intlLocale()),
      })}`
    );
  };

  /** Ce que disent le curseur et la lecture, au jour montré. */
  const tell = (): void => {
    if (!file) return;
    box.checked = layer.isShown();
    const choice = layer.isShown() ? (layer.current()?.id ?? ALL) : '';
    if (choice !== told) {
      told = choice;
      tellChoice();
    }
    if (!choice) return;
    const day = Math.floor(layer.day());
    slider.value = String(day);
    const text = dayText(layer.current(), day);
    if (line.textContent !== text) {
      line.textContent = text;
      slider.setAttribute('aria-valuetext', text);
    }
    const label = t(layer.isPlaying() ? 'launches.pause' : 'travellers.play');
    if (play.textContent !== label) play.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('travellers.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('travellers.lead');
    shownText.textContent = t('travellers.show');
    fieldText.textContent = t('travellers.pick');
    timeText.textContent = t('travellers.time');
    pick.replaceChildren(
      option(ALL, t('travellers.all')),
      ...file.travellers.map(({ id }) => option(id, travellerName(id)))
    );
    note.textContent = t('travellers.note');
    told = undefined;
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
      Logger.warn('[Travellers] voyages illisibles', error);
    }
    write();
  };
  const go = (id: TravellerId | null): void => {
    if (!file) return;
    layer.show(
      file,
      id,
      id ? 0 : dayOfYear(api.orbitalMechanics.simulationDate)
    );
    tell();
    requestPlaceDive(travellerDive(id));
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) go(null);
    else {
      layer.hide();
      tell();
    }
  });
  pick.addEventListener('change', () =>
    go(file?.travellers.find(({ id }) => id === pick.value)?.id ?? null)
  );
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
    TRAVEL_WORLD,
    () => file !== null && layer.isShown() && !layer.current() && !block.hidden,
    (lat, lon) => {
      const near = nearestTraveller(
        file!.travellers,
        Math.floor(layer.day()),
        { lat, lon },
        TAP_KM
      );
      if (near) go(near.id);
    }
  );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === TRAVEL_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
