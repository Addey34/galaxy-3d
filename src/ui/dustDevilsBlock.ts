/**
 * LE BLOC « LES TOURBILLONS DE POUSSIÈRE » DE LA FICHE DE MARS (lot 72) : ceux qu'on a vus de près, à leur hauteur ; ceux dont on a mesuré le
 * vent, à leur jour et leur heure ; tous les autres par saison. Le dessin est `ui/dustDevilLayer`, le calcul `core/dustDevils`. Rien ne se charge
 * avant l'ouverture du bloc.
 */
import {
  CLOSE_DEVILS,
  devilMoment,
  isCloseDevil,
  isDevilView,
  MARS_SEASONS,
  sameOnEarth,
  WIND_DEVILS,
  type DevilFile,
  type DevilView,
  type MarsSeason,
  type ToldDevil,
} from '@/core/dustDevils';
import { onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  devilName,
  devilSize,
  devilSpeed,
  devilTall,
  drawnWider,
  dustDevilLayer,
  SEASON_INKS,
} from './dustDevilLayer';
import type { ObservationActions } from './observationAccess';
import { requestPlaceDive } from './placeDive';
import { quakeDay } from './quakeLayer';
import './dustDevilsBlock.css';

const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
const whole = (n: number): string => n.toLocaleString(intlLocale());
const isSeason = (view: string): view is MarsSeason =>
  (MARS_SEASONS as readonly string[]).includes(view);

export function setupDustDevilsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  modes: Pick<ObservationActions, 'setMode' | 'getMode'>
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = dustDevilLayer({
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
  const block = make('details', 'bi-measured bi-devils');
  block.id = 'dust-devils';
  block.hidden = true;
  const summary = make('summary');
  const lead = make('p');
  const field = make('label', 'bi-devils-pick');
  const fieldText = make('span');
  const pick = make('select');
  pick.id = 'dust-devils-pick';
  field.append(fieldText, pick);
  const about = make('p');
  about.setAttribute('role', 'status');
  const facts = make('p', 'bi-devils-facts');
  const side = make('button', 'bi-notable-place');
  side.type = 'button';
  side.id = 'dust-devils-side';
  const legend = make('ul', 'bi-devils-legend');
  const note = make('p', 'bi-notable-hint');
  const hours = make('p');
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
    hours,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: DevilFile | null = null;
  /** La vue de côté attend la fin du passage en Exploration. */
  let turning = false;

  const chosen = (): DevilView | null =>
    isDevilView(pick.value) ? pick.value : null;
  const toldOf = (view: DevilView | null): ToldDevil | undefined =>
    file?.told.find(({ id }) => id === view);

  /** L'heure au Soleil du lieu, « 14 h 36 ». */
  const localHour = (hour: number): string => {
    const minutes = Math.round(hour * 60);
    return t('devils.time', {
      hours: String(Math.floor(minutes / 60)),
      minutes: String(minutes % 60).padStart(2, '0'),
    });
  };
  const factsOf = (told: ToldDevil): string =>
    [
      quakeDay(told.at.slice(0, 10)),
      told.hour === null
        ? ''
        : t('devils.fact.hour', { time: localHour(told.hour) }),
      told.tallM === undefined
        ? ''
        : t('devils.fact.tall', { height: devilTall(told) }),
      told.wideM === undefined
        ? ''
        : t('devils.fact.wide', { width: devilSize(told.wideM) }),
      told.ms === undefined
        ? ''
        : t('devils.fact.wind', {
            speed: devilSpeed(told.ms),
            way: t(`devils.way.${COMPASS[Math.round(told.toward! / 45) % 8]!}`),
          }),
    ]
      .filter(Boolean)
      .join(' · ');

  const turnable = (): boolean => {
    const told = toldOf(chosen());
    return (
      told?.tallM !== undefined && !told.enlarged && modes.getMode() === 'educ'
    );
  };

  const storyOf = (view: DevilView, told: ToldDevil | undefined): string => {
    const { devils, seen, from, to, fastestMs, amazonisShare } = file!;
    if (isCloseDevil(view)) return t(`devils.story.${view}`);
    if (told)
      return told.ms === fastestMs
        ? t('devils.story.fastest', {
            speed: devilSpeed(told.ms),
            felt: devilSpeed(sameOnEarth(told.ms, file!)),
          })
        : t('devils.story.wind', { speed: devilSpeed(told.ms!) });
    if (isSeason(view)) return t(`devils.story.${view}`);
    return t('devils.story.all', {
      seen: whole(seen),
      from: String(from),
      to: String(to),
      read: whole(devils.length),
      share: amazonisShare.toLocaleString(intlLocale(), { style: 'percent' }),
    });
  };

  const describe = (): void => {
    const view = chosen();
    const told = toldOf(view);
    about.hidden = note.hidden = !view || !file;
    facts.hidden = !told;
    legend.hidden = view !== 'all';
    side.hidden = !turnable();
    if (!view || !file) return;
    about.textContent = storyOf(view, told);
    if (told) facts.textContent = factsOf(told);
    side.textContent = t('devils.side');
    legend.replaceChildren(
      ...MARS_SEASONS.map((season) => {
        const item = make('li');
        const dot = make('span', 'bi-devils-dot');
        dot.style.background = SEASON_INKS[season];
        const words = make('span');
        words.textContent = t(`devils.view.${season}`);
        item.append(dot, words);
        return item;
      })
    );
    const parts = told
      ? told.tallM === undefined
        ? [t('devils.note.wind')]
        : [
            t(
              told.enlarged
                ? 'devils.note.enlarged'
                : drawnWider(told)
                  ? 'devils.note.thin'
                  : 'devils.note.column'
            ),
            told.awayKm === undefined
              ? ''
              : t('devils.note.away', { away: devilSize(told.awayKm * 1000) }),
            told.hour === null ? t('devils.note.hour') : '',
          ]
      : [t('devils.note.map')];
    note.textContent = parts.filter(Boolean).join(' ');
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
  const group = (
    label: string,
    views: readonly DevilView[]
  ): HTMLOptGroupElement => {
    const g = make('optgroup');
    g.label = label;
    g.append(...views.map((view) => option(view, devilName(file!, view))));
    return g;
  };

  const write = (): void => {
    summary.textContent = t('devils.label');
    for (const part of [field, hours, sources]) part.hidden = !file;
    if (!file) {
      describe();
      return;
    }
    lead.textContent = t('devils.lead');
    fieldText.textContent = t('devils.pick');
    const was = pick.value;
    const winds = [...WIND_DEVILS].sort(
      (a, b) => toldOf(b)!.ms! - toldOf(a)!.ms!
    );
    pick.replaceChildren(
      option('', t('devils.none')),
      group(t('devils.group.close'), CLOSE_DEVILS),
      group(t('devils.group.wind'), winds),
      group(t('devils.group.map'), ['all', ...MARS_SEASONS])
    );
    pick.value = was;
    hours.textContent = t('devils.hours', {
      first: localHour(8),
      last: localHour(17),
      from: localHour(11),
      to: localHour(14),
    });
    sources.replaceChildren(
      link(file.source, 'Bickel et al. 2025, Science Advances (CC BY)'),
      ...file.told
        .filter(({ id }) => isCloseDevil(id))
        .flatMap(({ id, page }) => [
          ' · ',
          link(
            page,
            id === 'sound'
              ? 'Murdoch et al. 2022'
              : `NASA, ${devilName(file!, id)}`
          ),
        ]),
      ' · ',
      link(file.birth, 'NASA Scientific Visualization Studio'),
      ` · ${t('interior.read', { day: quakeDay(file.retrieved) })}`
    );
    describe();
  };

  const plunge = (): void => {
    const view = chosen();
    if (file && view) requestPlaceDive(layer.dive(file, view));
  };
  pick.addEventListener('change', () => {
    turning = false;
    const view = chosen();
    if (!file || !view) {
      layer.hide();
      describe();
      return;
    }
    om.jumpToDate(devilMoment(file, view));
    layer.show(file, view);
    describe();
    plunge();
  });
  side.addEventListener('click', () => {
    modes.setMode('explo');
    turning = true;
    side.hidden = true;
  });
  block.addEventListener('toggle', () => {
    if (!block.open || file) return;
    lead.textContent = t('quakes.reading');
    layer.load().then(
      (next) => {
        file = next;
        write();
      },
      (error: unknown) => {
        Logger.warn('[dustDevilsBlock] relevé illisible', error);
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
    if (file && seen !== chosen()) {
      pick.value = seen ?? '';
      describe();
    } else if (file) side.hidden = turning || !turnable();
    if (turning && om.scaleMorph > 0.999) {
      turning = false;
      plunge();
    }
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    if (current === null) return;
    const here = current === 'mars';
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
