/**
 * LE BLOC « PLUS LOURD ICI, PLUS LÉGER LÀ » DES FICHES DE LA LUNE ET DE MARS (lot 78) : une balance, une personne de 70 kg, et ce qu'elle marque
 * à l'endroit touché. Le dessin est `ui/gravityLayer`, le calcul `core/gravityMap`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  GRAVITY_INKS,
  GRAVITY_WORLDS,
  gramsAt,
  type GravityMap,
  type GravityWorld,
} from '@/core/gravityMap';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { onGlobeTap } from './globeTap';
import {
  gramsText,
  gravityDive,
  gravityLayer,
  gravitySpot,
  gravitySpotName,
  isGravityWorld,
  scaleText,
  type GravitySpot,
} from './gravityLayer';
import { requestPlaceDive } from './placeDive';
import './quakesBlock.css';
import './moonHeatBlock.css';

/** L'option d'un endroit touché, qui n'est pas dans la liste. */
const TOUCHED = 'touched';

export function setupGravityBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = gravityLayer({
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
  const block = make('details', 'bi-measured bi-gravity');
  block.id = 'gravity';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'gravity-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const scale = make('div', 'bi-heat-scale');
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'gravity-place';
  field.append(fieldText, pick);
  const now = make('p', 'bi-heat-now');
  now.setAttribute('role', 'status');
  const story = make('p');
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  block.append(summary, lead, shown, scale, field, now, story, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  const maps: Partial<Record<GravityWorld, GravityMap>> = {};
  let failed = false;
  /** Le monde de la fiche ouverte, s'il a une carte. */
  let here: GravityWorld | null = null;
  /** Le lieu dont la fiche parle déjà. */
  let told: GravitySpot | null = null;

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = make('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const option = (value: string, text: string): HTMLOptionElement => {
    const o = make('option');
    o.value = value;
    o.textContent = text;
    return o;
  };

  const tell = (): void => {
    const map = here && maps[here];
    if (!map) return;
    box.checked = layer.shown() === here;
    const spot = box.checked ? layer.spot() : null;
    told = spot;
    pick.value = spot ? (spot.id ?? TOUCHED) : '';
    now.hidden = !spot;
    story.hidden = !spot?.id;
    if (!spot) return;
    const grams = gramsAt(map, spot.lat, spot.lon);
    now.textContent = t(grams < 0 ? 'gravity.less' : 'gravity.more', {
      weight: scaleText(grams),
      gap: gramsText(grams),
    });
    if (spot.id) story.textContent = t(`gravity.story.${spot.id}`);
  };

  const write = (): void => {
    summary.textContent = t('gravity.label');
    const map = here && maps[here];
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !map);
    if (!map) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    const { world, file, retrieved } = map;
    lead.textContent = t(`gravity.lead.${world}`, { weight: scaleText(0) });
    shownText.textContent = t('gravity.show');
    fieldText.textContent = t('moonheat.pick');
    const touched = option(TOUCHED, gravitySpotName(null));
    touched.disabled = true;
    pick.replaceChildren(
      option(
        '',
        t(world === 'moon' ? 'moonheat.pick.none' : 'gravity.whole.mars')
      ),
      ...file.places.map(({ id }) => option(id, gravitySpotName(id))),
      touched
    );
    const inks = GRAVITY_INKS[world];
    const [first, last] = [inks[0]![0], inks.at(-1)![0]];
    const part = (grams: number): string =>
      `${((100 * (grams - first)) / (last - first)).toPrecision(3)}%`;
    const bar = make('div', 'bi-heat-bar');
    bar.style.background = `linear-gradient(to right, ${inks
      .map(([grams, ink]) => `${ink} ${part(grams)}`)
      .join(', ')})`;
    const ticks = make('div', 'bi-heat-ticks');
    ticks.append(
      ...[first, 0, last].map((grams) => {
        const tick = make('span');
        tick.style.left = part(grams);
        tick.textContent = gramsText(grams, true);
        return tick;
      })
    );
    scale.replaceChildren(bar, ticks);
    note.textContent = t(`gravity.note.${world}`, {
      first: String(file.first),
      last: String(file.last),
    });
    const names: Record<string, string> = {
      'webarchive.library.unt.edu': 'NASA',
      'news.mit.edu': 'MIT',
      'svs.gsfc.nasa.gov': 'NASA, Mars',
      'www.purdue.edu': 'Purdue University',
    };
    sources.replaceChildren(
      link(
        file.source,
        world === 'moon'
          ? 'NASA PDS, GRAIL (GRGM660PRIM)'
          : 'NASA Goddard, GMM-3 (PDS)'
      ),
      ...[...new Set(file.places.map(({ page }) => page))].flatMap((page) => [
        ' · ',
        link(page, names[new URL(page).hostname] ?? page),
      ]),
      ` · ${t('interior.read', {
        day: formatIsoDay(retrieved, getLocale(), intlLocale()),
      })}`
    );
    tell();
  };

  const open = async (): Promise<void> => {
    const world = here;
    if (!world || maps[world]) return;
    try {
      maps[world] = await layer.load(world);
      failed = false;
    } catch (error) {
      failed = true;
      Logger.warn('[Gravity] carte illisible', error);
    }
    write();
  };
  const go = (spot: GravitySpot | null): void => {
    const map = here && maps[here];
    if (!map) return;
    layer.show(map, spot);
    requestPlaceDive(gravityDive(map.world, spot));
    tell();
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
  pick.addEventListener('change', () => {
    const map = here && maps[here];
    if (map) go(gravitySpot(map, pick.value));
  });
  for (const world of GRAVITY_WORLDS)
    onGlobeTap(
      api,
      world,
      () => here === world && layer.shown() === world && !!maps[world],
      (lat, lon) => {
        layer.show(maps[world]!, { lat, lon, id: null });
        tell();
      }
    );

  onLocaleChange(write);
  onUnitSystemChange(write);
  write();
  api.animationSystem.onFrame(() => {
    const was = here;
    const body = bodyInfo.currentBody();
    here = isGravityWorld(body) ? body : null;
    if (was !== here) {
      block.hidden = !here;
      // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
      if (was && layer.shown() === was) layer.hide();
      failed = false;
      write();
      if (block.open) void open();
    }
    if (!here || !block.open) return;
    // Une visite ou une autre carte l'éteint sans passer par la case.
    if (layer.spot() !== told || box.checked !== (layer.shown() === here))
      tell();
  });
}
