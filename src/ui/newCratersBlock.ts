/**
 * LE BLOC « CRATÈRES NEUFS » DE LA FICHE DE MARS (lot 64) : les trous nés entre deux photos prises depuis l'orbite, dont cinq se voient de près.
 * Le dessin est `ui/newCraterLayer`, le calcul `core/marsNewCraters`. Rien ne se charge avant l'ouverture du bloc.
 */
import {
  findNewCrater,
  isCloseUp,
  newCraterGroups,
  type NewMarsCrater,
  type NewMarsCraterFile,
} from '@/core/marsNewCraters';
import { onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import { createMorningLine } from './morningLine';
import {
  craterWidth,
  NEW_CRATER_WORLD,
  newCraterLayer,
  newCraterName,
  newCraterPlace,
} from './newCraterLayer';
import { requestPlaceDive } from './placeDive';
import { quakeDay, quakeKm } from './quakeLayer';
import './quakesBlock.css';

/** Combien des plus larges et des mieux datés ont leur nom dans la liste. */
const LISTED = 12;
/** La taille à partir de laquelle la source compte les trous creusés par an, mètres. */
const COUNTED_METRES = 8;
/** Ce que disent les pages de la NASA sur les deux cratères célèbres. */
const DECEMBER = { stoneMetres: [5, 12], thrownKm: 37 } as const;
const MARCH = { stainKm: 8, widestMetres: 48.5 } as const;

const whole = (n: number): string => n.toLocaleString(intlLocale());

function craterStory(crater: NewMarsCrater): string {
  const { id, metres, depthMetres, from, to, cluster, ice } = crater;
  if (id === 'december-2021')
    return t('newcraters.story.december-2021', {
      small: craterWidth(DECEMBER.stoneMetres[0]),
      big: craterWidth(DECEMBER.stoneMetres[1]),
      width: craterWidth(metres),
      depth: craterWidth(depthMetres ?? 0),
      far: quakeKm(DECEMBER.thrownKm),
    });
  if (id === 'ESP_036059_1835')
    return t('newcraters.story.march-2012', {
      stain: quakeKm(MARCH.stainKm),
      width: craterWidth(MARCH.widestMetres),
    });
  const parts = [
    t(cluster ? 'newcraters.cluster' : 'newcraters.width', {
      width: craterWidth(metres),
    }),
    from && to
      ? t('newcraters.between', { from: quakeDay(from), to: quakeDay(to) })
      : t('newcraters.undated'),
  ];
  if (ice) parts.push(t(`newcraters.ice.${ice}`));
  if (!isCloseUp(crater)) parts.push(t('newcraters.small'));
  return parts.join(' ');
}

export function setupNewCratersBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const layer = newCraterLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-new-craters';
  block.id = 'new-craters';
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
  box.id = 'new-craters-shown';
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
  const margin = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(summary, lead, toggle, legend, field, about, margin, sources);
  anchor.insertAdjacentElement('afterend', block);

  let file: NewMarsCraterFile | null = null;
  const chosen = (): NewMarsCrater | null =>
    file && findNewCrater(file, pick.value);
  const dive = (): void => {
    const crater = chosen();
    if (crater) requestPlaceDive(newCraterPlace(crater));
  };
  const morning = createMorningLine(
    api,
    () => {
      const crater = chosen();
      return (
        crater && { body: NEW_CRATER_WORLD, lat: crater.lat, lon: crater.lon }
      );
    },
    dive
  );
  about.after(morning.night, morning.button);

  const describe = (): void => {
    const crater = chosen();
    about.hidden = !crater;
    about.textContent = crater ? craterStory(crater) : '';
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

  const write = (): void => {
    summary.textContent = t('newcraters.label');
    toggleText.textContent = t('quakes.show');
    fieldText.textContent = t('newcraters.pick');
    legend.textContent = t('newcraters.legend');
    for (const part of [toggle, legend, field, margin, sources])
      part.hidden = !file;
    if (!file) {
      about.hidden = true;
      morning.refresh();
      return;
    }
    const { craters, perYear, source, pages } = file;
    lead.textContent = t('newcraters.lead', {
      count: whole(craters.length),
      least: whole(perYear[0]),
      most: whole(perYear[1]),
      width: craterWidth(COUNTED_METRES),
    });
    margin.textContent = t('newcraters.margin', {
      count: whole(craters.filter(isCloseUp).length),
    });
    const was = pick.value;
    const none = document.createElement('option');
    none.value = '';
    none.textContent = t('newcraters.none');
    pick.replaceChildren(
      none,
      ...newCraterGroups(file, LISTED).map((group) => {
        const element = document.createElement('optgroup');
        element.label = t(`newcraters.group.${group.key}`);
        for (const crater of group.craters) {
          const option = document.createElement('option');
          option.value = crater.id;
          option.textContent = newCraterName(crater);
          element.append(option);
        }
        return element;
      })
    );
    pick.value = was;
    sources.replaceChildren(
      link(source.url, source.title),
      ` · ${source.publisher}, `,
      link(source.licenceUrl, source.licence),
      ' · NASA: ',
      link(pages.december, '1'),
      ', ',
      link(pages.weather, '2'),
      ' · ',
      link(pages.rate, 'Zenhäusern et al., 2024'),
      ` · ${t('interior.read', { day: quakeDay(file.retrieved) })}`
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
        Logger.warn('[newCratersBlock] relevé illisible', error);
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
    // Quitter Mars rend son globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null || block.hidden === (current !== NEW_CRATER_WORLD))
      return;
    block.hidden = current !== NEW_CRATER_WORLD;
    block.open = false;
    pick.value = '';
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (block.hidden) layer.hide();
    write();
  });
}
