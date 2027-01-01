/**
 * LE BLOC « VOLCANS ACTIFS » DE LA FICHE DE IO (lot 56) : combien de chaleur en sort, comparée à quelque chose que chacun connaît, et un volcan
 * à la fois, avec sa puissance et sa température. Le dessin est `ui/volcanoLayer`, le calcul `core/ioVolcanoes`. Rien ne se charge avant
 * l'ouverture du bloc.
 */
import {
  timesWorldElectricity,
  totalGigawatts,
  weakestWithin,
  type IoVolcano,
  type IoVolcanoFile,
} from '@/core/ioVolcanoes';
import {
  convertDistanceKm,
  convertTemperatureC,
  onUnitSystemChange,
} from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { requestPlaceDive } from './placeDive';
import { waitForMorning } from './placeDaylight';
import { quakeDay } from './quakeLayer';
import {
  VOLCANO_WORLD,
  volcanoLayer,
  volcanoName,
  volcanoPlace,
} from './volcanoLayer';
import './quakesBlock.css';

/** Le sol de Io la nuit, 80 à 85 K selon la NASA : la raison écrite dans sa fiche (`registry/entities/io.json`, `meanTempC`). */
const NIGHT_C = -190;
/** Combien des plus puissants ont leur groupe en tête de liste. */
const STRONGEST = 25;
/** En dessous, comparer aux plus faibles n'apprend rien. */
const COMPARE_FROM_GW = 1000;

const number = (n: number, digits = 3): string =>
  n.toLocaleString(intlLocale(), { maximumSignificantDigits: digits });
const warmth = (celsius: number): string => {
  const { value, unit } = convertTemperatureC(celsius);
  return `${Math.round(value).toLocaleString(intlLocale())} ${unit}`;
};
const wide = (km: number): string => {
  const { value, unit } = convertDistanceKm(km);
  return `${number(value, 2)} ${unit}`;
};

/** Ce qu'on sait de ce volcan. */
function story(volcano: IoVolcano, file: IoVolcanoFile): string {
  const { gigawatts, kelvin, areaKm2, seenBy } = volcano;
  const parts = [t('volcanoes.power', { power: number(gigawatts, 4) })];
  const times = timesWorldElectricity(gigawatts, file.electricity);
  if (volcano === file.sources[0])
    parts.push(
      t('volcanoes.loki', {
        from: number(file.loki.from),
        to: number(file.loki.to),
      })
    );
  if (times >= 1)
    parts.push(
      t('volcanoes.world', {
        times: number(times, 2),
        year: String(file.electricity.year),
      })
    );
  if (gigawatts >= COMPARE_FROM_GW)
    parts.push(
      t('volcanoes.weakest', { count: number(weakestWithin(volcano, file)) })
    );
  parts.push(
    kelvin === undefined || areaKm2 === undefined
      ? t('volcanoes.cold')
      : t('volcanoes.heat', {
          temperature: warmth(kelvin - 273.15),
          width: wide(2 * Math.sqrt(areaKm2 / Math.PI)),
          night: warmth(NIGHT_C),
        })
  );
  if (seenBy) parts.push(t(`volcanoes.seen.${seenBy}`));
  return parts.join(' ');
}

export function setupVolcanoesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = volcanoLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-volcanoes';
  block.id = 'volcanoes';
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
  box.id = 'volcanoes-shown';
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
  const night = paragraph('bi-notable-night');
  const morning = document.createElement('button');
  morning.type = 'button';
  morning.className = 'bi-notable-place bi-notable-morning';
  const margin = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    toggle,
    legend,
    field,
    about,
    night,
    morning,
    margin,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: IoVolcanoFile | null = null;
  const chosen = (): IoVolcano | null =>
    (pick.value && file?.sources[Number(pick.value)]) || null;

  /** L'attente jusqu'au matin du volcan choisi, en jours : `0` s'il y fait jour, `null` si le Soleil n'y monte pas. */
  const wait = (): number | null => {
    const volcano = chosen();
    return volcano
      ? waitForMorning(api, VOLCANO_WORLD, volcano.lat, volcano.lon)
      : 0;
  };
  let morningAsked = false;
  const light = (): void => {
    const days = wait();
    const lit = days === 0;
    if (morningAsked && lit) {
      morningAsked = false;
      requestPlaceDive(volcanoPlace(chosen()!));
    }
    night.hidden = lit;
    morning.hidden = !days;
    const text = t(days === null ? 'bi.notable.polar' : 'bi.notable.night');
    if (!lit && night.textContent !== text) night.textContent = text;
  };
  morning.addEventListener('click', () => {
    const days = wait();
    if (!days) return;
    morningAsked = true;
    const om = api.orbitalMechanics;
    om.jumpToDate(new Date(om.simulationDate.getTime() + days * 86_400_000));
  });

  const describe = (): void => {
    const volcano = chosen();
    about.hidden = !volcano;
    about.textContent = volcano ? story(volcano, file!) : '';
    light();
  };

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  const write = (): void => {
    summary.textContent = t('volcanoes.label');
    toggleText.textContent = t('quakes.show');
    fieldText.textContent = t('volcanoes.pick');
    legend.textContent = t('volcanoes.legend');
    margin.textContent = t('volcanoes.margin');
    morning.textContent = t('bi.notable.morning');
    for (const part of [toggle, legend, field, margin, sources])
      part.hidden = !file;
    if (!file) {
      about.hidden = night.hidden = morning.hidden = true;
      return;
    }
    const all = file.sources;
    const total = totalGigawatts(file);
    lead.textContent = t('volcanoes.lead', {
      count: number(all.length),
      total: number(total),
      times: number(timesWorldElectricity(total, file.electricity), 2),
      year: String(file.electricity.year),
    });
    const was = pick.value;
    const none = document.createElement('option');
    none.value = '';
    none.textContent = t('quakes.none');
    const group = (
      label: string,
      wanted: (volcano: IoVolcano, rank: number) => boolean
    ): HTMLOptGroupElement => {
      const element = document.createElement('optgroup');
      element.label = label;
      all.forEach((volcano, rank) => {
        if (!wanted(volcano, rank)) return;
        const option = document.createElement('option');
        option.value = String(rank);
        option.textContent = volcanoName(volcano);
        element.append(option);
      });
      return element;
    };
    pick.replaceChildren(
      none,
      group(t('volcanoes.strongest'), (_, rank) => rank < STRONGEST),
      group(
        t('volcanoes.named'),
        ({ name }, rank) => rank >= STRONGEST && !!name
      ),
      group(
        t('volcanoes.unnamed'),
        ({ name }, rank) => rank >= STRONGEST && !name
      )
    );
    pick.value = was;
    const { source, electricity } = file;
    sources.replaceChildren(
      link(source.url, source.title),
      ` (${source.authors}), `,
      link(source.licenceUrl, source.licence),
      ' · ',
      link(electricity.url, electricity.publisher),
      `, CC BY 4.0 · ${t('interior.read', { day: quakeDay(file.retrieved) })}`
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
        Logger.warn('[volcanoesBlock] relevé illisible', error);
        lead.textContent = t('quakes.failed');
      }
    );
  });
  box.addEventListener('change', draw);
  pick.addEventListener('change', () => {
    morningAsked = false;
    describe();
    const volcano = chosen();
    if (volcano) box.checked = true;
    draw();
    if (volcano) requestPlaceDive(volcanoPlace(volcano));
  });

  onLocaleChange(write);
  onUnitSystemChange(describe);
  let shown: string | null = null;
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const now = performance.now();
    if (now - lastCheck < 250) return;
    lastCheck = now;
    // Une visite allume et éteint la même couche.
    box.checked = layer.isShown();
    if (block.open && file) light();
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    // Quitter Io rend son globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null || block.hidden === (current !== VOLCANO_WORLD))
      return;
    block.hidden = current !== VOLCANO_WORLD;
    block.open = false;
    pick.value = '';
    layer.hide();
    write();
  });
}
