/**
 * LE BLOC « GEYSERS » DES FICHES D'ENCELADE, DE TRITON ET D'EUROPE (lot 66) : cent jets relevés, deux panaches vus une fois, et deux endroits où
 * l'on ne sait pas. Le dessin est `ui/iceJetLayer`, le calcul `core/iceJets`. Rien ne se charge avant l'ouverture du bloc.
 */
import {
  isJetWorld,
  jetsOf,
  type IceJetFile,
  type JetWorld,
  type TigerStripe,
} from '@/core/iceJets';
import { convertHeightKm, onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';
import {
  DRAWN_JET_KM,
  iceJetLayer,
  jetDive,
  jetPlaceName,
  jetPlaceNamed,
  jetPlaces,
  type JetPlace,
} from './iceJetLayer';
import { createMorningLine } from './morningLine';
import { requestPlaceDive } from './placeDive';
import { quakeDay, quakeKm } from './quakeLayer';
import './quakesBlock.css';

const whole = (n: number): string =>
  n.toLocaleString(intlLocale(), { maximumFractionDigits: 0 });
const high = (km: number): string => {
  const { value, unit } = convertHeightKm(km);
  return `${value.toLocaleString(intlLocale(), { maximumSignificantDigits: 2 })}\u00a0${unit}`;
};

function story({ id, world }: JetPlace, file: IceJetFile): string {
  if (world === 'enceladus')
    return t('icejets.story.stripe', {
      count: whole(file.enceladus.stripes[id as TigerStripe].length),
      all: whole(jetsOf(file).length),
    });
  if (world === 'triton') {
    const trail = file.triton.plumes.find((one) => one.id === id)?.cloudKm;
    return trail
      ? t('icejets.story.mahilani', { trail: quakeKm(trail) })
      : t('icejets.story.hili');
  }
  const heights = file.europa.find((one) => one.id === id)?.heightKm;
  return heights
    ? t('icejets.story.hubble-2014', {
        low: high(heights[0]),
        high: high(heights[1]),
      })
    : t('icejets.story.hubble-2012');
}

/** Les pages lues pour chaque monde, dans l'ordre où la fiche les cite. */
const links = (
  { pages, papers }: IceJetFile,
  world: JetWorld
): [href: string, text: string][] =>
  world === 'enceladus'
    ? [
        [pages.map, 'NASA/JPL-Caltech/SSI, PIA17188'],
        [pages.tides, 'PIA17187'],
        [papers.brightness, 'Sharma et al., 2023'],
      ]
    : world === 'triton'
      ? [
          [pages.triton, 'NASA/JPL, Voyager 2'],
          [papers.triton, 'Hofgartner et al., 2022'],
        ]
      : [
          [pages.hubble, 'NASA/ESA, Hubble'],
          [papers.europa, 'McGrath & Sparks, 2017'],
          [pages.galileo, 'NASA, Galileo'],
          [pages.webb, 'NASA, Webb'],
          [pages.doubt, 'SwRI, 2026'],
        ];

export function setupIceJetsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document.getElementById('quakes');
  if (!anchor) return;
  const om = api.orbitalMechanics;
  const layer = iceJetLayer({
    camera: api.cameraSystem.camera,
    target: () => api.cameraSystem.targetName,
    body: (name) => api.sceneSystem.getBody(name),
    onFrame: (cb) => api.animationSystem.onFrame(cb),
    now: () => om.simulationDate,
    positionAU: (name, date) => om.heliocentricAU(name, date),
    recentre: () => api.cameraSystem.setLensShift(0, 0),
  });
  const block = document.createElement('details');
  block.className = 'bi-measured bi-ice-jets';
  block.id = 'ice-jets';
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
  box.id = 'ice-jets-shown';
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const legend = paragraph('bi-notable-hint');
  const orbit = paragraph();
  orbit.id = 'ice-jets-orbit';
  const peak = document.createElement('button');
  peak.type = 'button';
  peak.className = 'bi-notable-place bi-morning-line';
  peak.id = 'ice-jets-peak';
  const field = document.createElement('label');
  field.className = 'bi-quakes-pick';
  const fieldText = document.createElement('span');
  const pick = document.createElement('select');
  field.append(fieldText, pick);
  const about = paragraph();
  about.setAttribute('role', 'status');
  const margin = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    lead,
    toggle,
    legend,
    orbit,
    peak,
    field,
    about,
    margin,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: IceJetFile | null = null;
  let world: JetWorld | null = null;
  const chosen = (): JetPlace | null =>
    file && world && jetPlaceNamed(file, world, pick.value);
  const dive = (): void => {
    const place = chosen();
    if (place) requestPlaceDive(jetDive(place));
  };
  const morning = createMorningLine(
    api,
    () => {
      const place = chosen();
      return place && { body: place.world, lat: place.lat, lon: place.lon };
    },
    dive
  );
  about.after(morning.night, morning.button);

  const describe = (): void => {
    const place = chosen();
    about.hidden = !place;
    about.textContent = place && file ? story(place, file) : '';
    morning.refresh();
  };

  /** Où en est Encelade sur son orbite, à la date affichée. */
  const follow = (): void => {
    const moment = file && world === 'enceladus' ? layer.moment() : null;
    orbit.hidden = !moment;
    const soon = !!moment && moment.hoursToFar < 1;
    peak.hidden = !moment || soon;
    if (!moment) return;
    const text = `${t('icejets.orbit', {
      now: quakeKm(moment.km),
      near: quakeKm(moment.nearKm),
      far: quakeKm(moment.farKm),
    })} ${soon ? t('icejets.orbit.now') : t('icejets.orbit.wait', { hours: whole(moment.hoursToFar) })}`;
    if (orbit.textContent !== text) orbit.textContent = text;
  };
  peak.addEventListener('click', () => {
    const moment = layer.moment();
    if (moment)
      om.jumpToDate(
        new Date(om.simulationDate.getTime() + moment.hoursToFar * 3_600_000)
      );
  });

  const link = (href: string, text: string): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  };

  const write = (): void => {
    if (!world) return;
    summary.textContent = t(`icejets.label.${world}`);
    toggleText.textContent = t('quakes.show');
    fieldText.textContent = t('icejets.pick');
    peak.textContent = t('icejets.peak');
    for (const part of [toggle, legend, field, margin, sources])
      part.hidden = !file;
    if (!file) {
      describe();
      follow();
      return;
    }
    lead.textContent =
      world === 'enceladus'
        ? t('icejets.lead.enceladus', { count: whole(jetsOf(file).length) })
        : world === 'triton'
          ? t('icejets.lead.triton', { height: high(file.triton.heightKm) })
          : t('icejets.lead.europa');
    legend.textContent =
      world === 'enceladus'
        ? t('icejets.legend.enceladus', { height: quakeKm(DRAWN_JET_KM) })
        : t(`icejets.legend.${world}`);
    margin.textContent =
      world === 'enceladus'
        ? t('icejets.margin.enceladus', {
            width: high(file.enceladus.alignmentKm),
          })
        : t(`icejets.margin.${world}`);
    const was = pick.value;
    const none = document.createElement('option');
    none.value = '';
    none.textContent = t('icejets.none');
    pick.replaceChildren(
      none,
      ...jetPlaces(file, world).map((place) => {
        const option = document.createElement('option');
        option.value = place.id;
        option.textContent = jetPlaceName(place);
        return option;
      })
    );
    pick.value = was;
    sources.replaceChildren(
      ...links(file, world).flatMap(([href, text], i) =>
        i ? [' · ', link(href, text)] : [link(href, text)]
      ),
      ` · ${t('interior.read', { day: quakeDay(file.retrieved) })}`
    );
    describe();
    follow();
  };

  const draw = (): void => {
    if (file && world && box.checked) layer.show(file, world, chosen());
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
        Logger.warn('[iceJetsBlock] relevé illisible', error);
        lead.textContent = t('quakes.failed');
      }
    );
  });
  box.addEventListener('change', () => {
    draw();
    // Les jets sont au pôle sud, souvent de l'autre côté : les allumer les met en vue.
    const view =
      file && world && box.checked && !chosen() && layer.view(file, world);
    if (view) requestPlaceDive(view);
  });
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
    if (block.open && file) {
      follow();
      morning.refresh();
    }
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    // Partir voir un autre monde rend le globe nu ; fermer la fiche, non : le dessin se regarde sans elle.
    if (current === null) return;
    const next = isJetWorld(current) ? current : null;
    if (next === world) return;
    // En arrivant, non : une visite a pu l'allumer avant que ce bloc soit chargé.
    if (world) layer.hide();
    world = next;
    block.hidden = !world;
    block.open = false;
    pick.value = '';
    write();
  });
}
