/**
 * LE BLOC « ÉRUPTIONS FORTES » DE LA FICHE DU SOLEIL (lot 60) : celles du jour de la scène, à leur heure, et les plus fortes depuis 1995. Une
 * ligne mène à l'instant de son maximum, la face tournée vers la Terre devant nous. Le dessin est `ui/sunFlareLayer`, la lecture
 * `core/sunFlares`. Rien ne se charge avant l'ouverture du bloc.
 */
import { formatIsoDay } from '@/core/dateText';
import {
  flareClass,
  flaresOn,
  strongestFlares,
  type SunFlare,
} from '@/core/sunFlares';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import { getAnnouncer } from './announcer';
import type { BodyInfoPanel } from './bodyInfo';
import { FLARE_STAR, flareLayer, type FlareRecord } from './sunFlareLayer';
import { showSunFace } from './sunSpotsBlock';

/** Au-delà, les plus faibles du jour se taisent, et la fiche dit combien. */
const LISTED = 8;
const STRONGEST = 6;

const dayText = (ms: number): string =>
  formatIsoDay(
    new Date(ms).toISOString().slice(0, 10),
    getLocale(),
    intlLocale()
  );
const clock = (ms: number): string => new Date(ms).toISOString().slice(11, 16);
const number = (n: number): string => n.toLocaleString(intlLocale());

/** « 06:54 UTC, X3.9, groupe NOAA 13664 ». */
function line(flare: SunFlare, withDay: boolean): string {
  return [
    withDay ? dayText(flare.peakMs) : `${clock(flare.peakMs)} UTC`,
    flare.saturated
      ? t('sun.flares.atLeast', { size: flareClass(flare) })
      : flareClass(flare),
    flare.region > 0 && `NOAA ${flare.region}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Ce qu'on sait de celle-ci. */
function story(flare: SunFlare): string {
  const minutes = flare.endMs
    ? Math.round((flare.endMs - flare.startMs) / 60_000)
    : 0;
  return [
    t('sun.flares.at', {
      size: flareClass(flare),
      time: clock(flare.peakMs),
      day: dayText(flare.peakMs),
    }),
    flare.saturated && t('sun.flares.saturated'),
    minutes > 0 && t('sun.flares.lasted', { minutes: number(minutes) }),
    t(`sun.flares.place.${flare.placedBy}`, { region: String(flare.region) }),
  ]
    .filter(Boolean)
    .join(' ');
}

export function setupSunFlaresBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('sun-spots');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = flareLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => om.simulationDate,
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-flares';
  block.id = 'sun-flares';
  block.hidden = true;
  const paragraph = (className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = className;
    return p;
  };
  const list = (): HTMLUListElement => {
    const ul = document.createElement('ul');
    ul.className = 'bi-notable-list';
    return ul;
  };
  const summary = document.createElement('summary');
  const lead = paragraph();
  const days = list();
  const about = paragraph();
  about.setAttribute('role', 'status');
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'sun-flares-shown';
  box.checked = true;
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const bestTitle = paragraph('bi-measured-title');
  const best = list();
  const note = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    days,
    about,
    toggle,
    bestTitle,
    best,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let record: FlareRecord | null = null;
  let picked: SunFlare | null = null;
  /** L'éruption demandée : la caméra passe côté Terre une fois la scène arrivée à son heure. */
  let asked: SunFlare | null = null;
  let written = '';
  let day = Number.NaN;

  const choose = (flare: SunFlare): void => {
    picked = asked = flare;
    getAnnouncer().announce(story(flare));
    om.jumpToDate(new Date(flare.peakMs));
  };
  const entry = (flare: SunFlare, withDay: boolean): HTMLLIElement => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-notable-place';
    button.textContent = line(flare, withDay);
    button.addEventListener('click', () => choose(flare));
    item.append(button);
    return item;
  };

  const write = (): void => {
    const date = om.simulationDate;
    const number0 = Math.floor(date.getTime() / 86_400_000);
    if (number0 !== day) {
      day = number0;
      // Un autre jour : l'éruption choisie n'est plus là.
      if (picked && Math.floor(picked.peakMs / 86_400_000) !== day)
        picked = null;
    }
    const key = `${getLocale()} ${!!record} ${day} ${picked?.peakMs}`;
    if (key === written) return;
    written = key;
    summary.textContent = t('sun.flares.label');
    toggleText.textContent = t('sun.flares.show');
    bestTitle.textContent = t('sun.flares.best');
    note.textContent = t('sun.flares.note');
    for (const part of [days, toggle, bestTitle, best, note, sources])
      part.hidden = !record;
    about.hidden = !picked;
    about.textContent = picked ? story(picked) : '';
    if (!record) {
      lead.textContent = t('sun.flares.reading');
      return;
    }
    const { file, flares } = record;
    const today = flaresOn(flares, date);
    const shown = strongestFlares(today, LISTED).sort(
      (a, b) => a.peakMs - b.peakMs
    );
    const when = dayText(date.getTime());
    if (date.getTime() < Date.parse(file.epoch))
      lead.textContent = t('sun.flares.before', {
        day: dayText(Date.parse(file.epoch)),
      });
    else if (date.getTime() > Date.parse(file.last) + 86_400_000)
      lead.textContent = t('sun.flares.after', {
        day: dayText(Date.parse(file.last)),
      });
    else if (!today.length)
      lead.textContent = t('sun.flares.none', { day: when });
    else
      lead.textContent = t(
        today.length > LISTED ? 'sun.flares.many' : 'sun.flares.count',
        {
          day: when,
          count: number(today.length),
          listed: String(LISTED),
          best: flareClass(strongestFlares(today, 1)[0]!),
        }
      );
    days.replaceChildren(...shown.map((flare) => entry(flare, false)));
    best.replaceChildren(
      ...strongestFlares(flares, STRONGEST).map((flare) => entry(flare, true))
    );
    const a = document.createElement('a');
    a.href = file.source.readme;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${file.source.title}, ${file.source.publisher}`;
    sources.replaceChildren(
      a,
      ` · ${t('interior.read', { day: dayText(Date.parse(file.retrieved)) })}`
    );
  };

  const draw = (): void => {
    if (record && box.checked && block.open && !block.hidden)
      layer.show(record, picked);
    else layer.hide();
  };
  let busy = false;
  const open = async (): Promise<void> => {
    if (record || busy || !block.open) return;
    busy = true;
    record = await layer.load().catch((error: unknown) => {
      Logger.warn('[SunFlares] relevé illisible', error);
      return null;
    });
    busy = false;
    if (!record) {
      lead.textContent = t('sun.flares.failed');
      return;
    }
    write();
    draw();
  };
  block.addEventListener('toggle', () => {
    void open();
    draw();
  });
  box.addEventListener('change', draw);

  const sync = (): void => {
    const here = bodyInfo.currentBody() === FLARE_STAR;
    if (block.hidden === here) {
      block.hidden = !here;
      draw();
    }
    if (!here) return;
    const before = picked;
    write();
    if (picked !== before) draw();
    if (
      asked &&
      Math.abs(om.simulationDate.getTime() - asked.peakMs) < 60_000
    ) {
      asked = null;
      draw();
      showSunFace(api);
    }
  };
  onLocaleChange(sync);
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < 250) return;
    lastCheck = at;
    sync();
  });
}
