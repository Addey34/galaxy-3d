/**
 * LE BLOC « OÙ TOMBE LA FOUDRE » DE LA FICHE DE LA TERRE, et « La foudre de Jupiter » (lot 68). Terre : la carte de l'année ou d'un mois, un
 * endroit à la fois avec ses douze mois. Jupiter : ce que Juno a entendu. Le dessin est `ui/lightningLayer`, le calcul `core/lightning`. Rien ne se
 * charge avant l'ouverture du bloc.
 */
import {
  busiestMonth,
  isLightningWorld,
  stepsOf,
  TOLD_KM2,
  type EarthLightning,
  type JupiterLightning,
  type LightningPlace,
  type LightningWorld,
} from '@/core/lightning';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  LIGHTNING_INKS,
  lightningLayer,
  lightningPlaceName,
  SFERIC_INK,
  WHISTLER_INK,
} from './lightningLayer';
import { requestPlaceDive } from './placeDive';
import { quakeDay } from './quakeLayer';
import './lightningBlock.css';

/** Le choix « le mois de la scène ». */
const SCENE = 'scene';
/** D'un mois au suivant quand on les fait défiler, ms. */
const MONTH_MS = 1300;
/** En dessous, dire combien de fois moins qu'au premier n'apprend rien. */
const COMPARE_FROM = 1.5;

const number = (n: number, digits = 2): string =>
  n.toLocaleString(intlLocale(), { maximumSignificantDigits: digits });
/** Combien d'éclairs sur un carré de dix kilomètres de côté. */
const told = (perKm2: number, digits = 2): string =>
  number(perKm2 * TOLD_KM2, digits);
const monthText = (month: number, width: 'long' | 'narrow' = 'long'): string =>
  new Intl.DateTimeFormat(intlLocale(), {
    month: width,
    timeZone: 'UTC',
  }).format(Date.UTC(2023, month - 1, 15));

export function setupLightningBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = lightningLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    recentre: () => api.cameraSystem.setLensShift(0, 0),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-lightning';
  block.id = 'lightning';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const choice = (
    id: string
  ): { field: HTMLElement; text: HTMLElement; list: HTMLSelectElement } => {
    const field = document.createElement('label');
    field.className = 'bi-quakes-pick';
    const text = document.createElement('span');
    const list = document.createElement('select');
    list.id = id;
    field.append(text, list);
    return { field, text, list };
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'lightning-shown';
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const legendTitle = paragraph('bi-measured-title');
  const legend = document.createElement('ul');
  legend.className = 'bi-lightning-legend';
  const when = choice('lightning-month');
  const run = document.createElement('button');
  run.type = 'button';
  run.id = 'lightning-run';
  run.className = 'bi-notable-place';
  const season = paragraph();
  season.id = 'lightning-season';
  const where = choice('lightning-place');
  const about = paragraph();
  about.setAttribute('role', 'status');
  const year = document.createElement('div');
  year.className = 'bi-lightning-year';
  year.setAttribute('role', 'img');
  const note = paragraph('bi-notable-hint');
  const safety = paragraph();
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    toggle,
    legendTitle,
    legend,
    when.field,
    run,
    season,
    where.field,
    about,
    year,
    note,
    safety,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let world: LightningWorld | null = null;
  let earth: EarthLightning | null = null;
  let jupiter: JupiterLightning | null = null;
  /** Le mois montré pendant le défilé ; `null` quand il est arrêté. */
  let rolling: { month: number; since: number } | null = null;
  let sceneMonth = 0;

  const chosen = (): LightningPlace | null =>
    earth?.places.find(({ id }) => id === where.list.value) ?? null;
  const monthNow = (): number =>
    rolling?.month ??
    (when.list.value === SCENE
      ? om.simulationDate.getUTCMonth() + 1
      : Number(when.list.value));

  const swatch = (ink: string, text: string): HTMLLIElement => {
    const item = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'bi-lightning-dot';
    dot.style.background = ink;
    const words = document.createElement('span');
    words.textContent = text;
    item.append(dot, words);
    return item;
  };
  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  /** Ce qu'on sait de cet endroit. */
  const story = (place: LightningPlace, file: EarthLightning): string => {
    const first = file.places[0]!;
    const times = first.year / place.year;
    const parts = [
      t('lightning.place', {
        place: lightningPlaceName(place),
        count: told(place.year),
      }),
    ];
    if (place === first) parts.push(t('lightning.place.first'));
    else if (times >= COMPARE_FROM)
      parts.push(
        t('lightning.place.times', {
          first: lightningPlaceName(first),
          times: number(times),
        })
      );
    parts.push(
      t('lightning.place.month', { month: monthText(busiestMonth(place)) })
    );
    return parts.join(' ');
  };

  /** Ce qui change avec le mois et l'endroit. */
  const describe = (): void => {
    const file = world === 'earth' ? earth : null;
    for (const part of [when.field, run, where.field, safety])
      part.hidden = !file;
    const place = file && chosen();
    about.hidden = year.hidden = !place;
    season.hidden = true;
    if (!file) return;
    const month = monthNow();
    season.hidden = month === 0;
    if (month > 0)
      season.textContent = t('lightning.season', {
        month: monthText(month),
        share: number(file.north[month - 1]! * 100),
      });
    run.textContent = t(rolling ? 'lightning.stop' : 'lightning.run');
    legendTitle.textContent = t(
      month === 0 ? 'lightning.legend.year' : 'lightning.legend.month'
    );
    legend.replaceChildren(
      ...stepsOf(month).map((step, i) =>
        swatch(
          LIGHTNING_INKS[i]!,
          t('lightning.legend.from', { count: told(step) })
        )
      )
    );
    if (!place) {
      about.textContent = '';
      return;
    }
    const words = story(place, file);
    // La phrase est annoncée quand elle change, pas à chaque mois du défilé.
    if (about.textContent !== words) about.textContent = words;
    const top = Math.max(...place.months);
    year.setAttribute(
      'aria-label',
      t('lightning.year', {
        list: place.months
          .map((count, i) => `${monthText(i + 1)} ${told(count)}`)
          .join(', '),
      })
    );
    year.replaceChildren(
      ...place.months.map((count, i) => {
        const bar = document.createElement('span');
        bar.className = 'bi-lightning-bar';
        bar.classList.toggle('is-shown', i + 1 === month);
        const fill = document.createElement('i');
        fill.style.height = `${Math.round((100 * count) / top)}%`;
        bar.append(fill, monthText(i + 1, 'narrow'));
        return bar;
      })
    );
  };

  const write = (): void => {
    if (!world) return;
    const file = world === 'earth' ? earth : jupiter;
    summary.textContent = t(`lightning.label.${world}`);
    toggleText.textContent = t('quakes.show');
    for (const part of [toggle, legendTitle, legend, note, sources])
      part.hidden = !file;
    if (!file) {
      describe();
      return;
    }
    const { source, retrieved } = file;
    const read = ` · ${t('interior.read', { day: quakeDay(retrieved) })}`;
    sources.replaceChildren(
      link(source.url, source.title),
      ` (${source.authors}), `,
      link(source.licenceUrl, source.licence)
    );
    if (world === 'jupiter') {
      const { heard, from, to, flybys, page } = jupiter!;
      lead.textContent = t('lightning.lead.jupiter', {
        whistlers: heard.whistlers.toLocaleString(intlLocale()),
        sferics: number(heard.sferics, 3),
        flybys: String(flybys),
        from: quakeDay(from),
        to: quakeDay(to),
      });
      legendTitle.hidden = true;
      legend.replaceChildren(
        swatch(SFERIC_INK, t('lightning.sferic')),
        swatch(WHISTLER_INK, t('lightning.whistler'))
      );
      note.textContent = t('lightning.note.jupiter');
      sources.append(' · ', link(page, 'NASA'), read);
      describe();
      return;
    }
    const { satellites, perSecond, first, last, pages, places } = earth!;
    lead.textContent = t('lightning.lead.earth', { count: String(satellites) });
    note.textContent = t('lightning.note.earth', {
      first: String(first),
      last: String(last),
      heard: number(perSecond),
      seen: String(satellites),
    });
    safety.textContent = t('lightning.safety');
    sources.append(
      ' · ',
      link(pages.maracaibo, 'NASA 1'),
      ' · ',
      link(pages.land, 'NASA 2'),
      ' · ',
      link(pages.satellites, 'UAH'),
      ' · ',
      link(pages.safety, 'NOAA'),
      read
    );
    const option = (value: string, text: string): HTMLOptionElement => {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = text;
      return o;
    };
    when.text.textContent = t('lightning.when');
    const month = when.list.value || '0';
    when.list.replaceChildren(
      option('0', t('lightning.when.year')),
      option(SCENE, t('lightning.when.scene')),
      ...Array.from({ length: 12 }, (_, i) => {
        const name = monthText(i + 1);
        return option(
          String(i + 1),
          name.charAt(0).toLocaleUpperCase(intlLocale()) + name.slice(1)
        );
      })
    );
    when.list.value = month;
    where.text.textContent = t('lightning.where');
    const place = where.list.value;
    const group = (label: string, city: boolean): HTMLOptGroupElement => {
      const g = document.createElement('optgroup');
      g.label = label;
      g.append(
        ...places
          .filter((one) => one.city === city)
          .map((one) => option(one.id, lightningPlaceName(one)))
      );
      return g;
    };
    where.list.replaceChildren(
      option('', t('quakes.none')),
      group(t('lightning.where.most'), false),
      group(t('lightning.where.city'), true)
    );
    where.list.value = place;
    describe();
  };

  const failed = (error: unknown): void => {
    Logger.warn('[lightningBlock] relevé illisible', error);
    rolling = null;
    layer.hide();
    lead.textContent = t('quakes.failed');
  };
  const draw = (): void => {
    if (!box.checked) layer.hide();
    else if (world === 'jupiter' && jupiter) layer.showJupiter(jupiter);
    else if (world === 'earth' && earth)
      layer.showEarth(earth, monthNow(), chosen()).catch(failed);
  };
  const stop = (): void => {
    rolling = null;
  };

  block.addEventListener('toggle', () => {
    const wanted = world;
    if (!block.open || !wanted || (wanted === 'earth' ? earth : jupiter))
      return;
    lead.textContent = t('quakes.reading');
    layer.load(wanted).then((file) => {
      if (wanted === 'earth') earth = file as EarthLightning;
      else jupiter = file as JupiterLightning;
      if (world === wanted) write();
    }, failed);
  });
  box.addEventListener('change', () => {
    stop();
    draw();
    describe();
    if (box.checked && world) requestPlaceDive(layer.dive(world, chosen()));
  });
  when.list.addEventListener('change', () => {
    stop();
    box.checked = true;
    draw();
    describe();
  });
  run.addEventListener('click', () => {
    rolling = rolling ? null : { month: 1, since: performance.now() };
    box.checked = true;
    draw();
    describe();
  });
  where.list.addEventListener('change', () => {
    const place = chosen();
    if (place) box.checked = true;
    draw();
    describe();
    if (place) requestPlaceDive(layer.dive('earth', place));
  });

  onLocaleChange(write);
  let shown: string | null = null;
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const now = performance.now();
    // Le mois suivant n'est demandé qu'une fois le précédent à l'écran.
    if (
      rolling &&
      now - rolling.since > MONTH_MS &&
      layer.month() === rolling.month
    ) {
      if (rolling.month === 12) {
        stop();
        when.list.value = '12';
      } else rolling = { month: rolling.month + 1, since: now };
      draw();
      describe();
    }
    if (now - lastCheck < 250) return;
    lastCheck = now;
    // Une visite allume et éteint la même couche ; une carte en route n'est pas encore à l'écran.
    if (layer.shown() === world) box.checked = true;
    else if (!rolling && layer.shown() === null && !layer.isComing())
      box.checked = false;
    if (when.list.value === SCENE && !rolling) {
      const month = monthNow();
      if (month !== sceneMonth) {
        sceneMonth = month;
        if (box.checked) draw();
        describe();
      }
    }
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    // Quitter un monde rend son globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null) return;
    const next = isLightningWorld(current) ? current : null;
    block.hidden = !next;
    if (next === world) return;
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (world) layer.hide();
    stop();
    world = next;
    block.open = false;
    where.list.value = '';
    write();
  });
}
