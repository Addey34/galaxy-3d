/**
 * LE BLOC « LA GRANDE TACHE ROUGE RÉTRÉCIT » DE LA FICHE DE JUPITER (lot 83) : une largeur par date, en barres ; choisir une date la montre sur la
 * planète, et la carte de Hubble de cette année-là quand il y en a une. Le dessin est `ui/redSpotLayer`, le calcul `core/redSpot`.
 */
import { formatIsoDay } from '@/core/dateText';
import { earthsAcross, RED_SPOT, type RedSpotSize } from '@/core/redSpot';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { requestPlaceDive } from './placeDive';
import {
  redSpotLayer,
  redSpotWidth,
  redSpotYear,
  SPOT_WORLD,
} from './redSpotLayer';
import './quakesBlock.css';
import './moonHeatBlock.css';
import './redSpotBlock.css';

/** Le temps de lire chaque date, ms. */
const STEP_MS = 2600;

export function setupRedSpotBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = redSpotLayer({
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
  const block = make('details', 'bi-measured bi-spot');
  block.id = 'red-spot';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'red-spot-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'red-spot-play';
  const now = make('p', 'bi-heat-now');
  now.id = 'red-spot-now';
  const list = make('ul', 'bi-spot-sizes');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');

  const widest = Math.max(...RED_SPOT.sizes.map(({ km }) => km));
  const rows = RED_SPOT.sizes.map((size) => {
    const item = make('li');
    const button = make('button');
    button.type = 'button';
    button.dataset['size'] = size.id;
    const [year, width, bar] = [make('b'), make('span'), make('i')];
    bar.style.setProperty('--share', String(size.km / widest));
    bar.setAttribute('aria-hidden', 'true');
    button.append(year, width, bar);
    item.append(button);
    list.append(item);
    button.addEventListener('click', () => {
      playing = 0;
      void go(size);
    });
    return { size, button, year, width };
  });
  let playing = 0;
  block.append(summary, lead, shown, play, now, list, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  const tell = (): void => {
    const size = layer.size();
    box.checked = size !== null;
    for (const { size: own, button } of rows)
      button.setAttribute('aria-pressed', String(own === size));
    now.hidden = play.hidden = !size;
    if (!size) return;
    const text = t('redspot.now', {
      year: redSpotYear(size),
      width: redSpotWidth(size.km),
      count: earthsAcross(size.km).toLocaleString(intlLocale()),
    });
    if (now.textContent !== text) now.textContent = text;
    const label = t(playing ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
  };

  async function go(size: RedSpotSize, dive = true): Promise<void> {
    layer.show(size);
    tell();
    // Sans photo de cette année-là, la mesure se pose sur la carte la plus récente : on voit ce qui manque.
    const before = layer.place().lon;
    await layer
      .wear(size.edition ?? RED_SPOT.sizes.at(-1)!.edition!)
      .catch(() => false);
    if (layer.size() !== size) return;
    if (dive || layer.place().lon !== before)
      requestPlaceDive(layer.dive('card'));
    tell();
  }

  const write = (): void => {
    summary.textContent = t('redspot.label');
    lead.textContent = t('redspot.lead');
    shownText.textContent = t('redspot.show');
    for (const { size, year, width } of rows) {
      year.textContent = redSpotYear(size);
      width.textContent = redSpotWidth(size.km);
    }
    note.textContent = t('redspot.note');
    const link = (href: string, text: string): HTMLAnchorElement => {
      const a = make('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = text;
      return a;
    };
    const { pages, retrieved } = RED_SPOT;
    sources.replaceChildren(
      link(pages.sizes, 'NASA (2014)'),
      ' · ',
      link(pages.story, 'NASA (2018)'),
      ' · ',
      link(pages.maps, 'Hubble OPAL'),
      ` · ${t('interior.read', {
        day: formatIsoDay(retrieved, getLocale(), intlLocale()),
      })}`
    );
    tell();
  };

  box.addEventListener('change', () => {
    playing = 0;
    if (box.checked) void go(RED_SPOT.sizes[0]!);
    else layer.hide();
    tell();
  });
  play.addEventListener('click', () => {
    const last = layer.size() === RED_SPOT.sizes.at(-1);
    playing = playing ? 0 : performance.now();
    if (playing && last) void go(RED_SPOT.sizes[0]!, false);
    tell();
  });
  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === SPOT_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here) {
      playing = 0;
      if (layer.isShown()) layer.hide();
    }
    const at = performance.now();
    if (!here || !block.open || at - lastText < 200) return;
    lastText = at;
    const size = layer.size();
    if (!size) playing = 0;
    if (playing && at - playing > STEP_MS) {
      const next = RED_SPOT.sizes[RED_SPOT.sizes.indexOf(size!) + 1];
      playing = next ? at : 0;
      if (next) void go(next, false);
    }
    tell();
  });
}
