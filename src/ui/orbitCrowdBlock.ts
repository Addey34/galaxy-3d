/**
 * LE BLOC « LA FOULE AUTOUR DE LA TERRE » DE LA FICHE DE LA TERRE (lot 85) : tout objet en orbite depuis Spoutnik, mois par mois, et six moments
 * racontés. Le dessin est `ui/orbitCrowdLayer`, le calcul `core/orbitCrowd`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  crowdAt,
  crowdScene,
  CROWD_KINDS,
  CROWD_SCENES,
  FIRST_OBJECT,
  yearOf,
  type OrbitCrowdFile,
} from '@/core/orbitCrowd';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  CROWD_HASTE,
  CROWD_INKS,
  crowdMonth,
  crowdTotal,
  CROWD_WORLD,
  orbitCrowdLayer,
} from './orbitCrowdLayer';
import './quakesBlock.css';
import './launchesBlock.css';
import './moonHeatBlock.css';
import './orbitCrowdBlock.css';

export function setupOrbitCrowdBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = orbitCrowdLayer({
    camera: api.cameraSystem.camera,
    cameraSystem: api.cameraSystem,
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
  const block = make('details', 'bi-measured');
  block.id = 'orbit-crowd';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const shown = make('label', 'bi-ring-assisted');
  const box = make('input');
  box.type = 'checkbox';
  box.id = 'crowd-shown';
  const shownText = make('span');
  shown.append(box, shownText);
  const places = make('label', 'bi-quakes-pick');
  const placesText = make('span');
  const pick = make('select');
  pick.id = 'crowd-scene';
  places.append(placesText, pick);
  const story = make('p');
  story.id = 'crowd-story';
  const field = make('label', 'bi-launches-year');
  const fieldText = make('span');
  const slider = make('input');
  slider.type = 'range';
  slider.id = 'crowd-month';
  slider.min = String(FIRST_OBJECT);
  slider.step = '1';
  field.append(fieldText, slider);
  const play = make('button', 'bi-notable-place');
  play.type = 'button';
  play.id = 'crowd-play';
  const line = make('p', 'bi-heat-now');
  line.id = 'crowd-now';
  const legend = make('ul', 'bi-crowd-legend');
  const counts = CROWD_KINDS.map((_, k) => {
    const item = make('li');
    const dot = make('i');
    dot.style.background = CROWD_INKS[k]!;
    const text = make('span');
    item.append(dot, text);
    legend.append(item);
    return text;
  });
  const years = make('div', 'bi-crowd-years');
  years.id = 'crowd-years';
  years.setAttribute('aria-hidden', 'true');
  const ends = make('div', 'bi-crowd-ends');
  const [oldest, newest] = [make('span'), make('span')];
  ends.append(oldest, newest);
  const note = make('p', 'bi-notable-hint');
  const sources = make('p', 'bi-ring-sources');
  const controls = [places, story, field, play, line, legend, years, ends];
  block.append(summary, lead, shown, ...controls, note, sources);
  anchor.insertAdjacentElement('afterend', block);

  let file: OrbitCrowdFile | null = null;
  let failed = false;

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
    const month = layer.month();
    if (document.activeElement !== slider || layer.isPlaying())
      slider.value = String(month);
    const label = t(layer.isPlaying() ? 'launches.pause' : 'launches.play');
    if (play.textContent !== label) play.textContent = label;
    const told =
      t(`crowd.story.${scene.id}`, { count: number(layer.chosen()) }) +
      (scene.id === 'ring' && api.orbitalMechanics.scaleMode === 'educ'
        ? ` ${t('crowd.moon')}`
        : '');
    if (story.textContent !== told) story.textContent = told;
    const date = crowdMonth(file, month);
    const text = t('crowd.now', {
      date,
      count: number(crowdTotal(file, month)),
    });
    if (line.textContent === text) return;
    line.textContent = text;
    slider.setAttribute('aria-valuetext', date);
    crowdAt(file, month).forEach((count, k) => {
      counts[k]!.textContent = t(`crowd.kind.${CROWD_KINDS[k]!}`, {
        count: number(count),
      });
    });
    const now = yearOf(file, month) - file.firstYear;
    [...years.children].forEach((bar, k) =>
      bar.classList.toggle('bi-crowd-now', k === now)
    );
  };

  /** Une barre par année, à sa fin : satellites, étages et pièces, débris, l'un sur l'autre. */
  const drawYears = (read: OrbitCrowdFile): void => {
    const ofYear = Array.from({ length: Math.ceil(read.months / 12) }, (_, k) =>
      crowdAt(read, Math.min(read.months, (k + 1) * 12) - 1)
    );
    const top = Math.max(
      ...ofYear.map((all) => all.reduce((a, b) => a + b, 0))
    );
    years.replaceChildren(
      ...ofYear.map((all) => {
        const bar = make('span');
        bar.append(
          ...all.map((count, k) => {
            const part = make('i');
            part.style.height = `${(count / top) * 100}%`;
            part.style.background = CROWD_INKS[k]!;
            return part;
          })
        );
        return bar;
      })
    );
    oldest.textContent = String(read.firstYear);
    newest.textContent = String(yearOf(read, read.months - 1));
  };

  const write = (): void => {
    summary.textContent = t('crowd.label');
    for (const part of [...block.children])
      if (part !== summary && part !== lead)
        part.toggleAttribute('hidden', !file);
    if (!file) {
      lead.textContent = t(failed ? 'quakes.failed' : 'quakes.reading');
      return;
    }
    lead.textContent = t('crowd.lead');
    shownText.textContent = t('crowd.show');
    placesText.textContent = t('crowd.scenes');
    pick.replaceChildren(
      ...CROWD_SCENES.map(({ id }) => {
        const o = make('option');
        o.value = id;
        o.textContent = t(`crowd.scene.${id}`);
        return o;
      })
    );
    fieldText.textContent = t('crowd.slider');
    slider.max = String(file.months - 1);
    note.textContent = t('crowd.note', { haste: number(CROWD_HASTE) });
    sources.replaceChildren(
      link(file.source, 'GCAT (J. McDowell)'),
      ' · ',
      link(file.pages.breakups, 'NASA'),
      ' · ',
      link(file.pages.small, 'ESA'),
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
      drawYears(file);
    } catch (error) {
      failed = true;
      Logger.warn('[Crowd] objets en orbite illisibles', error);
    }
    write();
  };
  const look = (id: string): void => {
    const scene = crowdScene(id);
    if (!scene || !file) return;
    layer.show(file, scene);
    void layer.frame('card');
    tell();
  };
  block.addEventListener('toggle', () => {
    if (block.open) void open();
  });
  box.addEventListener('change', () => {
    if (box.checked) look('today');
    else layer.hide();
    tell();
  });
  pick.addEventListener('change', () => look(pick.value));
  play.addEventListener('click', () => {
    if (layer.isPlaying()) layer.pause();
    else layer.play();
    tell();
  });
  slider.addEventListener('input', () => {
    layer.seek(Number(slider.value));
    tell();
  });

  onLocaleChange(write);
  write();
  let lastText = -Infinity;
  let here = false;
  api.animationSystem.onFrame(() => {
    const was = here;
    here = bodyInfo.currentBody() === CROWD_WORLD;
    block.hidden = !here;
    // En partant, pas en arrivant : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (was && !here && layer.isShown()) layer.hide();
    const at = performance.now();
    if (!here || !block.open || at - lastText < 100) return;
    lastText = at;
    tell();
  });
}
