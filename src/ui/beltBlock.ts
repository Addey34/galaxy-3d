/**
 * LE BLOC « LA CEINTURE D'ASTÉROÏDES ET SES TROUS » DE LA FICHE DU SOLEIL (lot 89) : la ceinture à sa place, la même rangée, les deux familles que
 * Jupiter garde, et douze ans qui passent. Le dessin est `ui/beltLayer`, le calcul `core/beltGaps`. Rien ne se charge avant l'ouverture du bloc.
 */
import {
  BELT_KINDS,
  BELT_SCENES,
  beltHolds,
  beltScene,
  beltYears,
  type BeltFile,
} from '@/core/beltGaps';
import { formatIsoDay } from '@/core/dateText';
import { DAY_MS } from '@/core/temporal';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import { BELT_INKS, BELT_WORLD, beltLayer } from './beltLayer';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';
import './quakesBlock.css';
import './beltBlock.css';

/** Un tour de Jupiter. */
const YEAR_A_SECOND = 31_557_600;
const LAP_MS = 11.86 * 365.25 * DAY_MS;

export function setupBeltBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  playback: ObservationActions['playback']
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = beltLayer({
    camera: api.cameraSystem.camera,
    cameraSystem: api.cameraSystem,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => om.simulationDate,
    morph: () => om.scaleMorph,
    positionAU: (name, date) => om.heliocentricAU(name, date),
  });
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = ''
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const block = make('details', 'bi-measured');
  block.id = 'belt-gaps';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'belt-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const places = make('label', 'bi-quakes-pick');
  const placesText = make('span');
  const pick = make('select');
  pick.id = 'belt-scene';
  places.append(placesText, pick);
  const story = make('p');
  story.id = 'belt-story';
  const run = make('button', 'bi-notable-place');
  run.type = 'button';
  run.id = 'belt-run';
  const legend = make('ul', 'bi-belt-legend');
  const counts = BELT_KINDS.map((_, k) => {
    const item = make('li');
    const dot = make('i');
    dot.style.background = BELT_INKS[k]!;
    const text = make('span');
    item.append(dot, text);
    legend.append(item);
    return text;
  });
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  const controls = [places, story, run, legend];
  block.append(summary, lead, shown, ...controls, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  let file: BeltFile | null = null;
  let failed = false;
  /** Les années qui passent : d'où elles sont parties, et la vitesse demandée. */
  let lap: { from: number; speed: number } | null = null;

  const number = (count: number): string => count.toLocaleString(intlLocale());
  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = make('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  const tell = (): void => {
    if (!file) return;
    const scene = layer.scene();
    box.checked = scene !== null;
    for (const part of controls) part.toggleAttribute('hidden', !scene);
    if (!scene) return;
    pick.value = scene.id;
    const [, hildas, ahead, behind] = file.groups.map(number);
    const told = t(`belt.story.${scene.id}`, {
      count: number(file.objects),
      hildas: hildas!,
      ahead: ahead!,
      behind: behind!,
    });
    if (story.textContent !== told) story.textContent = told;
    const label = t(lap ? 'launches.pause' : 'belt.run');
    if (run.textContent !== label) run.textContent = label;
  };

  const write = (): void => {
    summary.textContent = t('belt.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('belt.lead');
    shownText.textContent = t('belt.show');
    placesText.textContent = t('belt.scenes');
    pick.replaceChildren(
      ...BELT_SCENES.map(({ id }) => {
        const o = make('option');
        o.value = id;
        o.textContent = t(`belt.scene.${id}`);
        return o;
      })
    );
    const [belt, hildas, ahead, behind] = file.groups;
    [belt!, hildas!, ahead! + behind!].forEach((count, k) => {
      counts[k]!.textContent = t(`belt.kind.${BELT_KINDS[k]!}`, {
        count: number(count),
      });
    });
    const [from, to] = beltYears(file);
    note.textContent = t('belt.note', {
      count: number(file.objects),
      known: number(file.known),
      from,
      to,
      drift: file.driftDeg,
    });
    sources.replaceChildren(
      link(file.source, 'JPL SBDB'),
      ' · ',
      link(file.pages['gaps']!, 'JPL'),
      ' · ',
      link(file.pages['empty']!, 'NASA'),
      ' · ',
      link(file.pages['kirkwood']!, 'Wikipedia'),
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
      Logger.warn('[Belt] orbites illisibles', error);
    }
    write();
  };
  const look = (id: string): void => {
    const scene = beltScene(id);
    if (!scene || !file) return;
    layer.show(file, scene);
    void layer.frame('card');
    tell();
  };
  /** La scène reprend son cours ; si la vitesse a changé entre-temps, quelqu'un d'autre la tient. */
  const stop = (): void => {
    if (lap && playback.speed() === lap.speed) playback.selectRealtime();
    lap = null;
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) look('cloud');
    else {
      stop();
      layer.hide();
    }
    tell();
  });
  pick.addEventListener('change', () => look(pick.value));
  run.addEventListener('click', () => {
    if (lap) stop();
    else {
      if (!beltHolds(file!, om.simulationDate)) om.jumpToDate(new Date());
      playback.askSpeed(YEAR_A_SECOND);
      if (playback.isPaused()) playback.resume();
      lap = { from: om.simulationDate.getTime(), speed: playback.speed() };
    }
    tell();
  });

  onLocaleChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === BELT_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) {
      stop();
      layer.hide();
    }
    if (
      lap &&
      (playback.speed() !== lap.speed ||
        om.simulationDate.getTime() - lap.from > LAP_MS ||
        !beltHolds(file!, om.simulationDate))
    )
      stop();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
