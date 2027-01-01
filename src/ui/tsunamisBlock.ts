/**
 * LE BLOC « TSUNAMIS ET GRANDS SÉISMES » DE LA FICHE DE LA TERRE (lot 67) : onze tsunamis qu'on peut rejouer heure par heure, huit grands séismes, et
 * tous ceux qu'on connaît. Le dessin est `ui/tsunamiLayer`, le calcul `core/tsunamis`. Rien ne se charge avant l'ouverture du bloc.
 */
import {
  GREAT_QUAKE_IDS,
  HEIGHT_STEPS,
  hoursToTell,
  isTsunamiView,
  reached,
  TSUNAMI_IDS,
  type CoastHour,
  type ToldQuake,
  type ToldTsunami,
  type TsunamiId,
  type TsunamiIndex,
  type TsunamiView,
} from '@/core/tsunamis';
import { convertHeightKm, onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';
import { requestPlaceDive } from './placeDive';
import { quakeDay, quakeSize } from './quakeLayer';
import {
  CAUSE_INKS,
  DEADLY,
  DEADLY_INK,
  HEIGHT_INKS,
  isToldTsunami,
  STRONG_INK,
  tsunamiLayer,
  tsunamiViewName,
  type TsunamiStory,
} from './tsunamiLayer';
import './quakesBlock.css';
import './tsunamisBlock.css';

/** Une heure de la scène par seconde : la traversée du Pacifique tient en vingt-quatre secondes. */
const RUN_SPEED = 3600;
const HOURS_TOLD = 8;
const TO_DAYLIGHT_H = 14;

const whole = (n: number): string =>
  n.toLocaleString(intlLocale(), { maximumFractionDigits: 0 });
export const waterHeight = (metres: number): string => {
  const { value, unit } = convertHeightKm(metres / 1000);
  return `${value.toLocaleString(intlLocale(), { maximumFractionDigits: value < 10 ? 1 : 0 })}\u00a0${unit}`;
};
/** « 2 h 05 », « 45 min ». */
export function waveDelay(minutes: number): string {
  const all = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(all / 60);
  return hours
    ? `${whole(hours)}\u00a0h\u00a0${String(all % 60).padStart(2, '0')}`
    : `${whole(all)}\u00a0min`;
}

export function setupTsunamisBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  playback: ObservationActions['playback']
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = tsunamiLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => om.simulationDate,
    recentre: () => api.cameraSystem.setLensShift(0, 0),
    ride: (on) => api.cameraSystem.rideGround(on),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-tsunamis';
  block.id = 'tsunamis';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const list = (className: string): HTMLUListElement => {
    const ul = document.createElement('ul');
    ul.className = className;
    return ul;
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const field = document.createElement('label');
  field.className = 'bi-quakes-pick';
  const fieldText = document.createElement('span');
  const pick = document.createElement('select');
  pick.id = 'tsunamis-pick';
  field.append(fieldText, pick);
  const about = paragraph();
  about.setAttribute('role', 'status');
  const facts = paragraph('bi-tsunamis-facts');
  const clock = document.createElement('label');
  clock.className = 'bi-tsunamis-clock';
  const clockText = document.createElement('span');
  clockText.id = 'tsunamis-state';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = 'tsunamis-hours';
  slider.min = '0';
  slider.step = '0.25';
  clock.append(clockText, slider);
  const run = document.createElement('button');
  run.type = 'button';
  run.id = 'tsunamis-run';
  run.className = 'bi-notable-place';
  const hoursTitle = paragraph('bi-measured-title');
  const hours = list('bi-tsunamis-hours');
  const legend = list('bi-tsunamis-legend');
  const note = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    field,
    about,
    facts,
    clock,
    run,
    hoursTitle,
    hours,
    legend,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let index: TsunamiIndex | null = null;
  let story: TsunamiStory | null = null;
  let told: CoastHour[] = [];
  /** La vague court parce qu'on l'a demandé ici : on rend alors la vitesse normale à la fin. */
  let running = false;
  /** Un relevé est en route : ce que montre le globe n'est pas encore ce qu'on a choisi. */
  let waiting = false;

  const chosen = (): TsunamiView | null =>
    isTsunamiView(pick.value) ? pick.value : null;
  const placeOf = (view: TsunamiView | null) =>
    index?.told.find(({ id }) => id === view) ??
    index?.toldQuakes.find(({ id }) => id === view);

  const stop = (): void => {
    if (running) playback.selectRealtime();
    running = false;
  };

  const factsOf = (place: ToldTsunami | ToldQuake): string => {
    const parts: string[] = [];
    const day = 'at' in place ? place.at : place.day;
    // L'heure universelle peut tomber la veille ou le lendemain de la date locale. Lisbonne n'a que son heure locale.
    if (day)
      parts.push(
        quakeDay(day) + (Number(day.slice(0, 4)) > 1800 ? ' (UTC)' : '')
      );
    if (place.magnitude !== null)
      parts.push(
        t('tsunamis.fact.magnitude', { size: quakeSize(place.magnitude) })
      );
    if ('highest' in place)
      parts.push(
        t('tsunamis.fact.highest', { height: waterHeight(place.highest) })
      );
    if (place.deaths !== null)
      parts.push(t('tsunamis.fact.deaths', { count: whole(place.deaths) }));
    return parts.join(' · ');
  };

  const swatch = (ink: string, text: string): HTMLLIElement => {
    const item = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'bi-tsunamis-dot';
    dot.style.background = ink;
    const words = document.createElement('span');
    words.textContent = text;
    item.append(dot, words);
    return item;
  };
  const keys = (view: TsunamiView): HTMLLIElement[] => {
    if (isToldTsunami(view))
      return HEIGHT_INKS.map((ink, i) =>
        swatch(
          ink,
          i === 0
            ? t('tsunamis.height.under', {
                height: waterHeight(HEIGHT_STEPS[0]),
              })
            : t('tsunamis.height.over', {
                height: waterHeight(HEIGHT_STEPS[i - 1]!),
              })
        )
      );
    if (view === 'tsunamis')
      return (['quake', 'volcano', 'slide', 'other'] as const).map((cause, i) =>
        swatch(CAUSE_INKS[i]!, t(`tsunamis.cause.${cause}`))
      );
    return [
      swatch(DEADLY_INK, t('tsunamis.key.deadly', { count: whole(DEADLY) })),
      swatch(STRONG_INK, t('tsunamis.key.strong')),
    ];
  };

  /** Où en est la vague à la date de la scène. */
  const follow = (): void => {
    const now = layer.current();
    const mine = now && story === now.story ? now : null;
    const inside =
      !!mine && mine.minutes >= 0 && mine.minutes <= mine.story.hours * 60;
    clock.hidden = run.hidden = !mine || !mine.story.told.front;
    if (!mine) return;
    const { done, all } = reached(mine.story.coasts, mine.minutes);
    const line =
      mine.minutes < 0
        ? t('tsunamis.state.before')
        : t('tsunamis.state', {
            delay: waveDelay(Math.min(mine.minutes, mine.story.hours * 60)),
            done: whole(done),
            all: whole(all),
          });
    if (clockText.textContent !== line) clockText.textContent = line;
    if (document.activeElement !== slider || running)
      slider.value = String(mine.minutes / 60);
    slider.setAttribute('aria-valuetext', waveDelay(Number(slider.value) * 60));
    // Arrivée au bout, ou partie ailleurs dans le temps : la scène retrouve sa vitesse.
    if (running && (!inside || playback.speed() !== speedAsked)) {
      if (playback.speed() === speedAsked) stop();
      running = false;
    }
    const word = t(running ? 'tsunamis.stop' : 'tsunamis.run');
    if (run.textContent !== word) run.textContent = word;
    [...hours.children].forEach((item, i) =>
      item.classList.toggle('is-next', told[i]!.minutes > mine.minutes)
    );
  };
  let speedAsked = 0;

  const describe = (): void => {
    const view = chosen();
    const place = placeOf(view);
    for (const part of [about, legend, note]) part.hidden = !view || !index;
    facts.hidden = !place;
    hours.hidden = hoursTitle.hidden = !story || told.length === 0;
    if (!view || !index) {
      follow();
      return;
    }
    about.textContent =
      view === 'tsunamis'
        ? t('tsunamis.story.tsunamis', { count: whole(index.tsunamis.length) })
        : view === 'quakes'
          ? t('tsunamis.story.quakes', { count: whole(index.quakes.length) })
          : isToldTsunami(view)
            ? t(`tsunamis.story.${view as TsunamiId}`)
            : t('tsunamis.story.old');
    // Les séismes récents n'ont pas de mise en garde à faire.
    if (place && 'year' in place) about.hidden = place.year > 1900;
    if (place) facts.textContent = factsOf(place);
    legend.replaceChildren(...keys(view));
    if (story) {
      const { fit, front } = story.told;
      note.textContent = [
        t(front ? 'tsunamis.note.front' : 'tsunamis.note.bay'),
        fit
          ? t('tsunamis.note.fit', {
              gauges: whole(fit.gauges),
              minutes: whole(fit.medianMinutes),
            })
          : '',
        t('tsunamis.note.names'),
      ]
        .filter(Boolean)
        .join(' ');
      hoursTitle.textContent = t('tsunamis.hours');
      hours.replaceChildren(
        ...told.map(({ name, minutes, height }) => {
          const item = document.createElement('li');
          item.append(
            ...[waveDelay(minutes), name, waterHeight(height)].map((text) => {
              const span = document.createElement('span');
              span.textContent = text;
              return span;
            })
          );
          return item;
        })
      );
      slider.max = String(story.hours);
    } else
      note.textContent = t(
        view === 'tsunamis' ? 'tsunamis.note.all' : 'tsunamis.note.quakes'
      );
    follow();
  };

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const option = (value: string, text: string): HTMLOptionElement => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    return o;
  };
  const group = (
    label: string,
    views: readonly TsunamiView[]
  ): HTMLOptGroupElement => {
    const g = document.createElement('optgroup');
    g.label = label;
    g.append(...views.map((view) => option(view, tsunamiViewName(view))));
    return g;
  };

  const write = (): void => {
    summary.textContent = t('tsunamis.label');
    for (const part of [field, sources]) part.hidden = !index;
    if (!index) {
      describe();
      return;
    }
    lead.textContent = t('tsunamis.lead');
    fieldText.textContent = t('tsunamis.pick');
    const was = pick.value;
    pick.replaceChildren(
      option('', t('tsunamis.none')),
      group(t('tsunamis.group.tsunami'), TSUNAMI_IDS),
      group(t('tsunamis.group.quake'), GREAT_QUAKE_IDS),
      group(t('tsunamis.group.all'), ['tsunamis', 'quakes'])
    );
    pick.value = was;
    const { source, pages } = index;
    sources.replaceChildren(
      link(source.tsunamis, 'NOAA, Global Historical Tsunami Database'),
      ' · ',
      link(source.quakes, 'NOAA, Significant Earthquake Database'),
      ' · ',
      link(source.depths, 'ETOPO1'),
      ' · ',
      link(pages.speed, 'tsunami.gov'),
      ' · ',
      link(pages.tonga, 'USGS'),
      ` · ${t('interior.read', { day: quakeDay(index.retrieved) })}`
    );
    describe();
  };

  const choose = async (): Promise<void> => {
    stop();
    const view = chosen();
    if (!index || !view) {
      story = null;
      layer.hide();
      describe();
      return;
    }
    waiting = true;
    try {
      if (!(await layer.show(index, view))) return;
    } catch (error) {
      waiting = false;
      layer.hide();
      pick.value = '';
      describe();
      Logger.warn('[tsunamisBlock] relevé illisible', error);
      about.hidden = false;
      about.textContent = t('quakes.failed');
      return;
    }
    waiting = false;
    story = layer.current()?.story ?? null;
    told = story ? hoursToTell(story.coasts, HOURS_TOLD) : [];
    // Une baie se regarde de jour : celle de Lituya a été frappée à dix heures du soir.
    if (story)
      om.jumpToDate(
        new Date(
          Date.parse(story.told.at) +
            (story.front ? 0 : TO_DAYLIGHT_H * 3_600_000)
        )
      );
    describe();
    const place = layer.dive(index, view);
    if (place) requestPlaceDive(place);
  };
  pick.addEventListener('change', () => void choose());
  slider.addEventListener('input', () => {
    if (!story) return;
    stop();
    om.jumpToDate(
      new Date(Date.parse(story.told.at) + Number(slider.value) * 3_600_000)
    );
  });
  run.addEventListener('click', () => {
    const now = layer.current();
    if (running || !now) {
      stop();
      follow();
      return;
    }
    // Avant le départ ou déjà au bout : on reprend du début.
    if (now.minutes < 0 || now.minutes >= now.story.hours * 60 - 1)
      om.jumpToDate(new Date(now.story.told.at));
    playback.askSpeed(RUN_SPEED);
    speedAsked = playback.speed();
    if (playback.isPaused()) playback.resume();
    running = true;
    follow();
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
        Logger.warn('[tsunamisBlock] relevé illisible', error);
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
    if (waiting) return;
    if (index && seen !== chosen()) {
      pick.value = seen ?? '';
      story = layer.current()?.story ?? null;
      told = story ? hoursToTell(story.coasts, HOURS_TOLD) : [];
      if (!seen) stop();
      describe();
    } else if (story) follow();
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    if (current === null) return;
    const here = current === 'earth';
    if (block.hidden === !here) return;
    block.hidden = !here;
    block.open = false;
    pick.value = '';
    story = null;
    stop();
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (block.hidden) layer.hide();
    write();
  });
}
