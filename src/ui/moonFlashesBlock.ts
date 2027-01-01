/**
 * LE BLOC « ÉCLAIRS D'IMPACT » DE LA FICHE DE LA LUNE (lot 62) : les cailloux vus frapper sa nuit depuis la Terre, et trois cratères neufs
 * photographiés. Le dessin est `ui/moonFlashLayer`, le calcul `core/moonFlashes`. Rien ne se charge avant l'ouverture du bloc.
 */
import {
  flashShowers,
  longestFlashes,
  missedByKm,
  moonMark,
  type MoonFlash,
  type MoonFlashFile,
  type MoonMark,
  type NewMoonCrater,
} from '@/core/moonFlashes';
import {
  convertHeightKm,
  convertMassKg,
  getUnitSystem,
  onUnitSystemChange,
} from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  craterName,
  FLASH_WORLD,
  flashDay,
  flashName,
  flashPlace,
  flashSeconds,
  moonFlashLayer,
} from './moonFlashLayer';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import { quakeKm } from './quakeLayer';
import './quakesBlock.css';

/** Combien des plus longs ont leur groupe en tête de liste. */
const LONGEST = 12;
const OUNCES_PER_KG = 35.274;
/** La marge qu'Athènes donne à ses lieux : un demi-degré. */
const ATHENS_MARGIN_KM = 15;

const number = (n: number, digits = 2): string =>
  n.toLocaleString(intlLocale(), { maximumSignificantDigits: digits });
const whole = (n: number): string => n.toLocaleString(intlLocale());

function weight(grams: number): string {
  if (getUnitSystem() === 'imperial') {
    const pounds = convertMassKg(grams / 1000);
    return pounds.value < 1
      ? `${number((grams / 1000) * OUNCES_PER_KG)}\u00a0oz`
      : `${number(pounds.value)}\u00a0${pounds.unit}`;
  }
  return grams < 1000
    ? `${number(grams)}\u00a0g`
    : `${number(grams / 1000)}\u00a0kg`;
}
const wide = (metres: number): string => {
  const { value, unit } = convertHeightKm(metres / 1000);
  return `${number(value, 3)}\u00a0${unit}`;
};

const showerName = (code: string): string =>
  t(`flashes.shower.${code}` as MessageKey);

/** En tête de groupe, une majuscule. */
const headed = (text: string): string =>
  text.charAt(0).toLocaleUpperCase(intlLocale()) + text.slice(1);

function flashStory(flash: MoonFlash): string {
  const { seconds, near, shower, unsure, grams, metres, by } = flash;
  const parts = [t('flashes.lasted', { seconds: flashSeconds(seconds), near })];
  if (shower)
    parts.push(
      t(unsure ? 'flashes.during.unsure' : 'flashes.during', {
        shower: showerName(shower),
      })
    );
  if (grams && metres)
    parts.push(
      t('flashes.stone', {
        least: weight(grams[0]),
        most: weight(grams[1]),
        small: wide(metres[0]),
        large: wide(metres[1]),
      })
    );
  parts.push(t(`flashes.by.${by}`));
  return parts.join(' ');
}

const craterStory = (
  crater: NewMoonCrater,
  flash: MoonFlash | undefined
): string =>
  t(
    `flashes.story.${crater.id as 'march-2013' | 'september-2013' | 'mcgetchin'}`,
    {
      width: wide(crater.metres),
      mass: crater.kilograms ? weight(crater.kilograms * 1000) : '',
      depth: crater.depthMetres ? wide(crater.depthMetres) : '',
      seconds: flash ? flashSeconds(flash.seconds) : '',
    }
  );

export function setupMoonFlashesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = moonFlashLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => api.orbitalMechanics.simulationDate,
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-flashes';
  block.id = 'moon-flashes';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'moon-flashes-shown';
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const legend = paragraph('bi-notable-hint');
  const field = document.createElement('label');
  field.className = 'bi-quakes-pick';
  const fieldText = document.createElement('span');
  const pick = document.createElement('select');
  field.append(fieldText, pick);
  const about = paragraph();
  about.setAttribute('role', 'status');
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'bi-notable-place';
  const margin = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    toggle,
    legend,
    field,
    about,
    jump,
    margin,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: MoonFlashFile | null = null;
  const chosen = (): MoonMark | null => file && moonMark(file, pick.value);
  const dive = (): void => {
    const mark = chosen();
    if (mark) requestPlaceDive(flashPlace(mark));
  };
  const morning = createMorningLine(
    api,
    () => {
      const mark = chosen();
      if (!mark) return null;
      const { lat, lon } = mark.kind === 'crater' ? mark.crater : mark.flash;
      return { body: FLASH_WORLD, lat, lon };
    },
    dive
  );
  jump.after(morning.night, morning.button);

  const describe = (): void => {
    const mark = chosen();
    about.hidden = !mark;
    about.textContent = !mark
      ? ''
      : mark.kind === 'crater'
        ? craterStory(mark.crater, mark.flash)
        : flashStory(mark.flash);
    jump.hidden = !mark?.flash;
    morning.refresh();
  };

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };
  const group = (
    label: string,
    entries: readonly { id: string; name: string }[]
  ): HTMLOptGroupElement => {
    const element = document.createElement('optgroup');
    element.label = label;
    for (const { id, name } of entries) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = name;
      element.append(option);
    }
    return element;
  };

  const write = (): void => {
    summary.textContent = t('flashes.label');
    toggleText.textContent = t('quakes.show');
    fieldText.textContent = t('flashes.pick');
    legend.textContent = t('flashes.legend');
    jump.textContent = t('flashes.jump');
    for (const part of [toggle, legend, field, margin, sources])
      part.hidden = !file;
    if (!file) {
      about.hidden = jump.hidden = true;
      morning.refresh();
      return;
    }
    const { counts, craters, flashes } = file;
    lead.textContent = t('flashes.lead', {
      nasa: whole(counts.nasa),
      athens: whole(counts.athens),
      rate: whole(Math.round(file.perHour)),
    });
    const first = craters.find(({ flash }) => flash?.startsWith('n'));
    const seen = flashes.find(({ id }) => id === first?.flash);
    margin.textContent = t('flashes.margin', {
      athens: quakeKm(ATHENS_MARGIN_KM),
      missed: first && seen ? quakeKm(missedByKm(seen, first)) : '',
    });
    const was = pick.value;
    const none = document.createElement('option');
    none.value = '';
    none.textContent = t('flashes.none');
    const dug = new Set(craters.map(({ flash }) => flash));
    const others = flashes.filter(({ id }) => !dug.has(id));
    const longest = longestFlashes({ ...file, flashes: others }, LONGEST);
    const taken = new Set(longest.map(({ id }) => id));
    const rest = others.filter(({ id }) => !taken.has(id));
    const named = (list: readonly MoonFlash[]) =>
      list.map((flash) => ({ id: flash.id, name: flashName(flash) }));
    pick.replaceChildren(
      none,
      group(
        t('flashes.group.craters'),
        craters.map((crater) => ({ id: crater.id, name: craterName(crater) }))
      ),
      group(t('flashes.group.longest'), named(longest)),
      ...flashShowers({ ...file, flashes: rest }).map(({ code, flashes }) =>
        group(headed(showerName(code)), named(flashes))
      ),
      group(
        t('flashes.group.others'),
        named(rest.filter(({ shower }) => !shower))
      )
    );
    pick.value = was;
    const { nasa, athens } = file.sources;
    sources.replaceChildren(
      link(nasa.url, nasa.title),
      ` · ${nasa.publisher} · `,
      link(athens.url, athens.title),
      ` · ${athens.publisher}, `,
      link(athens.licenceUrl!, athens.licence!),
      ...craters.flatMap(({ url }, i) => [
        i ? ', ' : ' · LROC: ',
        link(url, String(i + 1)),
      ]),
      ` · ${t('interior.read', { day: flashDay(file.retrieved) })}`
    );
    describe();
  };

  const draw = (): void => {
    if (file && box.checked) layer.show(file, chosen());
    else layer.hide();
  };
  block.addEventListener('toggle', () => {
    if (!block.open || file) return;
    lead.textContent = t('quakes.reading');
    layer.load().then(
      (next) => {
        file = next;
        write();
      },
      (error: unknown) => {
        Logger.warn('[moonFlashesBlock] relevé illisible', error);
        lead.textContent = t('quakes.failed');
      }
    );
  });
  box.addEventListener('change', draw);
  pick.addEventListener('change', () => {
    morning.forget();
    describe();
    if (chosen()) box.checked = true;
    draw();
    dive();
  });
  jump.addEventListener('click', () => {
    const at = chosen()?.flash?.at;
    if (at) api.orbitalMechanics.jumpToDate(new Date(at));
  });

  onLocaleChange(write);
  onUnitSystemChange(write);
  let shown: string | null = null;
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const now = performance.now();
    if (now - lastCheck < 250) return;
    lastCheck = now;
    // Une visite allume et éteint la même couche.
    box.checked = layer.isShown();
    if (block.open && file) morning.refresh();
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    // Quitter la Lune rend son globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null || block.hidden === (current !== FLASH_WORLD)) return;
    block.hidden = current !== FLASH_WORLD;
    block.open = false;
    pick.value = '';
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (block.hidden) layer.hide();
    write();
  });
}
