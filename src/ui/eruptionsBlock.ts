/**
 * LE BLOC « LES GRANDES ÉRUPTIONS » DE LA FICHE DE LA TERRE (lot 69) : une éruption à la fois avec son panache à sa vraie hauteur, tous les volcans
 * de la base, et les panaches comparés entre eux et à l'Everest. Le dessin est `ui/eruptionLayer`, le calcul `core/eruptions`. Rien ne se charge
 * avant l'ouverture du bloc.
 */
import {
  DEADLY_ERUPTION,
  ERUPTION_IDS,
  eruptionNoon,
  isEruptionView,
  type EruptionIndex,
  type EruptionView,
  type ToldEruption,
} from '@/core/eruptions';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import { onUnitSystemChange } from '@/core/units';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  DEADLY_INK,
  EDGE_INK,
  eruptionLayer,
  eruptionName,
  plumeHeight,
  VOLCANO_INK,
} from './eruptionLayer';
import type { ObservationActions } from './observationAccess';
import { requestPlaceDive } from './placeDive';
import { quakeDay } from './quakeLayer';
import './eruptionsBlock.css';

const whole = (n: number): string => n.toLocaleString(intlLocale());

export function setupEruptionsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  modes: Pick<ObservationActions, 'setMode' | 'getMode'>
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = eruptionLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    recentre: () => api.cameraSystem.setLensShift(0, 0),
    ride: (on) => api.cameraSystem.rideGround(on),
  });
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = ''
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const block = make('details', 'bi-measured bi-eruptions');
  block.id = 'eruptions';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const field = make('label', 'bi-quakes-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'eruptions-pick';
  field.append(fieldText, pick);
  const about = make('p');
  about.setAttribute('role', 'status');
  const facts = make('p', 'bi-eruptions-facts');
  const side = make('button', 'bi-notable-place');
  side.type = 'button';
  side.id = 'eruptions-side';
  const legend = make('ul', 'bi-eruptions-legend');
  const note = make('p', 'bi-notable-hint');
  const heightsTitle = make('p', 'bi-measured-title');
  const heights = make('ul', 'bi-eruptions-heights');
  const sources = make('p', 'bi-ring-sources');
  block.append(
    summary,
    lead,
    field,
    about,
    facts,
    side,
    legend,
    note,
    heightsTitle,
    heights,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let index: EruptionIndex | null = null;
  /** La vue de côté attend la fin du passage en Exploration. */
  let turning = false;

  const chosen = (): EruptionView | null =>
    isEruptionView(pick.value) ? pick.value : null;
  const toldOf = (view: EruptionView | null): ToldEruption | undefined =>
    index?.told.find(({ id }) => id === view);

  const factsOf = ({ id, day, vei, deaths }: ToldEruption): string =>
    [
      day === null
        ? t(
            id === 'santorini'
              ? 'eruptions.when.santorini'
              : 'eruptions.when.vesuvius'
          )
        : quakeDay(day),
      vei === null ? '' : t('eruptions.fact.vei', { vei: whole(vei) }),
      deaths === null
        ? ''
        : t(
            deaths >= DEADLY_ERUPTION
              ? 'eruptions.fact.deathsAbout'
              : 'eruptions.fact.deaths',
            { count: whole(deaths) }
          ),
    ]
      .filter(Boolean)
      .join(' · ');

  const swatch = (ink: string, text: string, line = false): HTMLLIElement => {
    const item = make('li');
    const dot = make(
      'span',
      line ? 'bi-eruptions-dot is-line' : 'bi-eruptions-dot'
    );
    dot.style.background = ink;
    const words = make('span');
    words.textContent = text;
    item.append(dot, words);
    return item;
  };

  const turnable = (): boolean =>
    !!toldOf(chosen())?.plumeKm && modes.getMode() === 'educ';

  const describe = (): void => {
    const view = chosen();
    const told = toldOf(view);
    about.hidden = note.hidden = !view || !index;
    facts.hidden = !told;
    legend.hidden = view !== 'all';
    side.hidden = !turnable();
    if (!view || !index) return;
    about.textContent =
      view === 'all'
        ? t('eruptions.story.all', {
            volcanoes: whole(index.volcanoes.length),
            near: whole(index.nearEdge),
            km: whole(index.edgeKm),
          })
        : t(`eruptions.story.${view}`);
    if (told) facts.textContent = factsOf(told);
    side.textContent = t('eruptions.side');
    legend.replaceChildren(
      swatch(
        DEADLY_INK,
        t('eruptions.key.deadly', { count: whole(DEADLY_ERUPTION) })
      ),
      swatch(VOLCANO_INK, t('eruptions.key.other')),
      swatch(EDGE_INK, t('eruptions.key.edge'), true)
    );
    note.textContent = t(
      view === 'all'
        ? 'eruptions.note.all'
        : told?.plumeKm
          ? 'eruptions.note.plume'
          : 'eruptions.note.none'
    );
  };

  /** Les panaches mesurés, du plus haut au plus bas, l'Everest à sa place. */
  const compare = (): void => {
    if (!index) return;
    const rows = index.told
      .filter(({ plumeKm }) => plumeKm !== null)
      .map(({ id, plumeKm }) => ({
        name: eruptionName(id),
        km: plumeKm!,
        peak: false,
      }));
    rows.push({
      name: t('eruptions.everest'),
      km: index.everestKm,
      peak: true,
    });
    rows.sort((a, b) => b.km - a.km);
    const most = rows[0]!.km;
    heights.replaceChildren(
      ...rows.map(({ name, km, peak }) => {
        const item = make('li', peak ? 'is-peak' : '');
        const words = make('span');
        words.textContent = name;
        const bar = make('span', 'bi-eruptions-bar');
        bar.style.setProperty('--part', String(km / most));
        const value = make('span');
        value.textContent = plumeHeight(km);
        item.append(words, bar, value);
        return item;
      })
    );
  };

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

  const write = (): void => {
    summary.textContent = t('eruptions.label');
    for (const part of [field, sources, heightsTitle, heights])
      part.hidden = !index;
    if (!index) {
      describe();
      return;
    }
    lead.textContent = t('eruptions.lead');
    fieldText.textContent = t('eruptions.pick');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('eruptions.none')),
      option('all', eruptionName('all')),
      ...ERUPTION_IDS.map((id) => option(id, eruptionName(id)))
    );
    pick.value = was;
    heightsTitle.textContent = t('eruptions.heights');
    compare();
    const { source, pages } = index;
    sources.replaceChildren(
      link(source, 'NOAA, Significant Volcanic Eruptions Database'),
      ...(
        [
          ['deadliest', 'USGS'],
          ['tonga', 'NASA'],
          ['katmai', 'National Park Service'],
          ['santorini', 'Oregon State University'],
          ['tambora', 'Natural Hazards'],
          ['eyjafjallajokull', 'Bulletin of Volcanology'],
          ['summer', 'UCAR'],
        ] as const
      ).flatMap(([name, text]) => [' · ', link(pages[name]!, text)]),
      ` · ${t('interior.read', { day: quakeDay(index.retrieved) })}`
    );
    describe();
  };

  const plunge = (): void => {
    const view = chosen();
    if (index && view) requestPlaceDive(layer.dive(index, view));
  };
  pick.addEventListener('change', () => {
    turning = false;
    const view = chosen();
    if (!index || !view) {
      layer.hide();
      describe();
      return;
    }
    const told = toldOf(view);
    if (told) om.jumpToDate(eruptionNoon(told, om.simulationDate));
    layer.show(index, view);
    describe();
    plunge();
  });
  side.addEventListener('click', () => {
    modes.setMode('explo');
    turning = true;
    side.hidden = true;
  });
  block.addEventListener('toggle', () => {
    if (!block.open || index) return;
    lead.textContent = t('quakes.reading');
    layer.load().then(
      (next) => {
        index = next;
        write();
      },
      (error: unknown) => {
        Logger.warn('[eruptionsBlock] relevé illisible', error);
        lead.textContent = t('quakes.failed');
      }
    );
  });

  onLocaleChange(write);
  onUnitSystemChange(write);
  let shown: string | null = null;
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const now = performance.now();
    if (now - lastCheck < 250) return;
    lastCheck = now;
    // Une visite montre et efface la même couche.
    const seen = layer.shown();
    if (index && seen !== chosen()) {
      pick.value = seen ?? '';
      describe();
    } else if (index) side.hidden = turning || !turnable();
    if (turning && om.scaleMorph > 0.999) {
      turning = false;
      plunge();
    }
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    if (current === null) return;
    const here = current === 'earth';
    if (block.hidden === !here) return;
    block.hidden = !here;
    block.open = false;
    pick.value = '';
    turning = false;
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (block.hidden) layer.hide();
    write();
  });
}
