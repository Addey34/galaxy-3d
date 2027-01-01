/**
 * LE BLOC « LIEUX REMARQUABLES » DE LA FICHE D'UNE LUNE (GAL-MOONS-DEPTH-001) : quelques lieux du
 * gazetteer UAI qui valent le détour, un bouton par lieu qui y plonge, et la phrase sourcée qui dit
 * pourquoi. Accessible sans visite guidée, depuis la fiche de la lune.
 *
 * AUCUN SYSTÈME PARALLÈLE : un lieu est un NOM du gazetteer. Ses coordonnées, son type et sa taille
 * sont lus dans les noms publiés (`loadFormations`, ceux de la recherche et de la plongée), jamais
 * recopiés ; seule la phrase (quatre langues) et ses sources vivent dans `config/notablePlaces.json`,
 * confronté au gazetteer par `notablePlaces.test.ts`. La plongée est celle de la recherche
 * universelle et des visites (`ui/placeDive`), donc le repère, le cadrage et l'abandon au geste y sont déjà.
 *
 * UN MONDE OÙ UN ENGIN S'EST POSÉ OU ÉCRASÉ liste d'abord ses SITES (`config/landingSites`), dans l'ordre des dates : l'UAI n'en nomme
 * presque aucun. La note dit la finesse de l'image à cet endroit, ou qu'il n'y en a pas, et pour Vénus à combien de km près la position
 * est connue. Le bloc est replié quand sa première liste est longue.
 *
 * LA NUIT : un lieu choisi peut être dans l'ombre à la date de la scène, et l'écran reste noir. La note le dit et propose d'avancer
 * l'horloge jusqu'au prochain matin de ce lieu (`core/localDaylight`), sauf si le Soleil n'y monte pas en cette saison.
 *
 * RIEN N'EST DEMANDÉ AU DÉMARRAGE : le bloc part avec `cardBlocks`, les noms du corps ne sont lus
 * qu'à l'affichage de sa fiche.
 */
import {
  impactPointsOf,
  landingSitesOf,
  type LandingSite,
} from '@/config/landingSites';
import notablePlaces from '@/config/notablePlaces.json';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { hasGroundSky } from '@/config/groundSky';
import { loadFormations } from '@/config/placeObservations';
import { formatIsoDay } from '@/core/dateText';
import type { NamedFeature } from '@/core/gazetteer';
import { isRouteName, routeBody } from '@/core/roverRoutes';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { getAnnouncer } from './announcer';
import { waitForMorning } from './placeDaylight';
import type { ObservationActions } from './observationAccess';
import { requestPlaceDive } from './placeDive';

export interface NotablePlace {
  name: string;
  frameKm?: number;
  /** Le point regardé, quand le nom couvre bien plus que ce qu'on montre (un puits dans une mer) : la phrase le dit. */
  view?: { lat: number; lon: number };
  note: Record<string, string>;
  sources: { label: string; url: string }[];
}

export const NOTABLE_PLACES = notablePlaces.bodies as Record<
  string,
  NotablePlace[]
>;

/** Le lieu du gazetteer UAI : la fiche officielle d'un nom, par son identifiant. */
export const iauUrl = (iauId: number): string =>
  `https://planetarynames.wr.usgs.gov/Feature/${iauId}`;

/** Au-delà, le bloc s'affiche replié. */
const OPEN_UP_TO = 8;

export function setupNotablePlacesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: Pick<ObservationActions, 'openLab' | 'showRoute'>
): void {
  const panel = document.getElementById('body-info');
  const block = panel?.querySelector<HTMLDetailsElement>('.bi-notable');
  const label = block?.querySelector<HTMLElement>('.bi-notable-label');
  const hint = block?.querySelector<HTMLElement>('.bi-notable-hint');
  const list = block?.querySelector<HTMLUListElement>('.bi-notable-list');
  const detail = block?.querySelector<HTMLElement>('.bi-notable-detail');
  if (!block || !label || !hint || !list || !detail) return;

  /** Les listes qui suivent la première : points d'impact, lieux remarquables d'un monde où un engin s'est aussi posé. */
  let more: HTMLElement[] = [];
  let rendered: string | null = null;
  let names: NamedFeature[] | null = null;
  let loading: string | null = null;
  let chosen: { body: string; name: string } | null = null;

  const placeOf = (body: string, name: string): NotablePlace | undefined =>
    NOTABLE_PLACES[body]?.find((p) => p.name === name);
  const pointOf = (
    body: string,
    feature: NamedFeature
  ): { lat: number; lon: number } =>
    placeOf(body, feature.name)?.view ?? feature;

  /** L'attente jusqu'au matin du lieu choisi : `0` s'il y fait jour, `null` si le Soleil n'y monte pas. */
  const nightWait = (): number | null => {
    const feature = names?.find((f) => f.name === chosen?.name);
    if (!feature || !chosen) return 0;
    const { lat, lon } = pointOf(chosen.body, feature);
    return waitForMorning(api, chosen.body, lat, lon);
  };

  const nightState = (): string => {
    if (!chosen) return '';
    const wait = nightWait();
    return wait === 0 ? 'day' : wait === null ? 'polar' : 'night';
  };

  let night = '';
  // Le lieu dont on a demandé le matin. Une demande explicite, pas le focus : Safari ne le donne pas à un bouton que l'on touche.
  let morningAsked: string | null = null;
  const renderDetail = (): void => {
    detail.replaceChildren();
    if (!chosen || !names) return;
    night = nightState();
    renderChosen();
    renderSky();
    if (night === 'day') return;
    const note = document.createElement('p');
    note.className = 'bi-notable-night';
    note.textContent = t(
      night === 'polar' ? 'bi.notable.polar' : 'bi.notable.night'
    );
    detail.prepend(note);
    if (night === 'polar') return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-notable-place bi-notable-morning';
    button.textContent = t('bi.notable.morning');
    button.addEventListener('click', () => {
      const wait = nightWait();
      if (!wait) return;
      morningAsked = chosen?.name ?? null;
      const om = api.orbitalMechanics;
      om.jumpToDate(new Date(om.simulationDate.getTime() + wait * 86_400_000));
    });
    note.after(button);
  };

  /** « Le ciel d'ici » : le même lieu dans l'expérience du laboratoire (lot 37). */
  const renderSky = (): void => {
    const feature = names?.find((f) => f.name === chosen?.name);
    const config = flattenBodies(CELESTIAL_CONFIG).get(chosen?.body ?? '');
    if (!feature || !chosen || !config) return;
    const { body } = chosen;
    if (!hasGroundSky(body, config)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-notable-place bi-notable-sky';
    button.textContent = t('lab.sky.here');
    button.addEventListener('click', () =>
      observation.openLab({
        experiment: 'sky',
        place: { body, name: feature.name, ...pointOf(body, feature) },
      })
    );
    detail.append(button);
  };

  const plunge = (): boolean => {
    const feature = names?.find((f) => f.name === chosen?.name);
    if (!feature || !chosen) return false;
    const { lat, lon } = pointOf(chosen.body, feature);
    return requestPlaceDive({
      body: chosen.body,
      name: feature.name,
      lat,
      lon,
      diameterKm:
        placeOf(chosen.body, feature.name)?.frameKm ?? feature.diameterKm,
    });
  };

  const renderChosen = (): void => {
    if (!chosen || !names) return;
    const { body, name } = chosen;
    const site = landingSitesOf(body).find((s) => s.name === name);
    if (site) return renderLanding(site, false);
    const impact = impactPointsOf(body).find((s) => s.name === name);
    if (impact) return renderLanding(impact, true);
    const place = placeOf(body, name);
    const feature = names.find((f) => f.name === chosen!.name);
    if (!place || !feature) return;
    const title = document.createElement('p');
    title.className = 'bi-notable-title';
    const size =
      feature.diameterKm > 0
        ? ` · ${new Intl.NumberFormat(intlLocale()).format(feature.diameterKm)} km`
        : '';
    title.textContent = `${feature.name} · ${feature.type}${size}`;
    const note = document.createElement('p');
    note.className = 'bi-notable-note';
    note.textContent = place.note[getLocale()] ?? place.note['en'] ?? '';
    const sources = document.createElement('p');
    sources.className = 'bi-notable-sources';
    sources.append(document.createTextNode(`${t('bi.notable.sources')} : `));
    appendLinks(sources, [
      { label: t('bi.notable.iau'), url: iauUrl(feature.iauId) },
      ...place.sources,
    ]);
    detail.append(title, note, sources);
  };

  /** Un site d'atterrissage ou un point d'impact : le jour, la finesse de l'image à cet endroit, et la source de la position. */
  const renderLanding = (site: LandingSite, impact: boolean): void => {
    const title = document.createElement('p');
    title.className = 'bi-notable-title';
    title.textContent = `${site.name} · ${formatIsoDay(site.date, getLocale(), intlLocale())}`;
    const note = document.createElement('p');
    note.className = 'bi-notable-note';
    note.textContent =
      site.imageM === null
        ? t('bi.landing.noImage')
        : t(impact ? 'bi.impact.image' : 'bi.landing.image', {
            metres: new Intl.NumberFormat(intlLocale()).format(site.imageM),
          });
    const sources = document.createElement('p');
    sources.className = 'bi-notable-sources';
    sources.append(document.createTextNode(`${t('bi.landing.position')} : `));
    appendLinks(sources, [site.source]);
    if (site.withinKm !== undefined)
      note.textContent += ` ${
        site.withinKm === null
          ? t('bi.landing.noMargin')
          : t('bi.landing.within', { km: site.withinKm })
      }`;
    detail.append(title, note, sources);
    if (!impact) renderRoute(site.name);
  };

  /** « Voir sa route » : un site dont l'engin a roulé (lot 41), ou dont les pas sont relevés (lot 44). */
  const renderRoute = (name: string): void => {
    if (!isRouteName(name) || chosen?.body !== routeBody(name)) return;
    const walked = chosen.body === 'moon';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-notable-place bi-notable-route';
    button.textContent = t(walked ? 'bi.walk.show' : 'bi.route.show');
    const about = document.createElement('p');
    about.className = 'bi-notable-note bi-notable-route-note';
    about.hidden = true;
    button.addEventListener('click', () => {
      void observation.showRoute(name).then((route) => {
        if (route === undefined || !about.isConnected) return;
        about.hidden = false;
        about.textContent = !route
          ? walked
            ? t('bi.walk.before')
            : t('bi.route.before', { rover: name })
          : 'people' in route
            ? [
                t('bi.walk.state', { people: route.people, day: route.day }),
                ...(route.drove ? [t('bi.walk.drove')] : []),
                ...(route.untimed
                  ? [t('bi.walk.untimed', { people: route.untimed })]
                  : []),
              ].join(' ')
            : [
                ...(route.partial ? [t('bi.route.partial')] : []),
                t('bi.route.state', {
                  day: route.day,
                  distance: route.distance,
                  sols: new Intl.NumberFormat(intlLocale()).format(route.sols),
                }),
              ].join(' ');
        getAnnouncer().announce(about.textContent);
        if (!route) return;
        about.append(' ');
        appendLinks(about, [route.source]);
      });
    });
    detail.append(button, about);
  };

  const appendLinks = (
    sources: HTMLElement,
    links: readonly { label: string; url: string }[]
  ): void => {
    links.forEach((s, i) => {
      if (i > 0) sources.append(document.createTextNode(' · '));
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.label;
      sources.append(a);
    });
  };

  /** Les listes d'un monde, dans l'ordre affiché : atterrissages, impacts, lieux nommés par l'UAI. */
  const listsOf = (
    body: string
  ): { kind: string; hint: string; places: readonly { name: string }[] }[] =>
    [
      {
        kind: 'landing',
        hint: t('bi.landing.hint'),
        places: landingSitesOf(body),
      },
      {
        kind: 'impact',
        // La Lune a sa phrase : ses impacts ont été retrouvés en photo, sauf un.
        hint: t(body === 'moon' ? 'bi.impact.hint' : 'bi.impact.hintOther'),
        places: impactPointsOf(body),
      },
      {
        kind: 'notable',
        hint: t('bi.notable.hint'),
        places: NOTABLE_PLACES[body] ?? [],
      },
    ].filter(({ places }) => places.length > 0);

  const titleOf = (kind: string, count: number): string =>
    `${t(`bi.${kind}.label` as 'bi.landing.label')} (${count})`;

  const render = (body: string): void => {
    const [first, ...others] = listsOf(body);
    more.forEach((element) => element.remove());
    more = [];
    list.replaceChildren();
    block.hidden = !first;
    if (!first) return;
    label.textContent = titleOf(first.kind, first.places.length);
    hint.textContent = first.hint;
    addButtons(list, body, first.places);
    more = others.map(({ kind, hint: about, places }) => {
      const section = document.createElement('div');
      const title = document.createElement('p');
      title.className = 'bi-impact-title';
      title.textContent = titleOf(kind, places.length);
      const text = document.createElement('p');
      text.className = 'bi-notable-hint';
      text.textContent = about;
      const items = document.createElement('ul');
      items.className = `bi-notable-list bi-${kind}-list`;
      addButtons(items, body, places);
      section.append(title, text, items);
      return section;
    });
    list.after(...more);
  };

  const addButtons = (
    into: HTMLElement,
    body: string,
    places: readonly { name: string }[]
  ): void => {
    for (const place of places) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bi-notable-place';
      button.dataset['place'] = place.name;
      button.textContent = place.name;
      button.setAttribute(
        'aria-label',
        t('bi.notable.go', { place: place.name })
      );
      button.addEventListener('click', () => {
        const feature = names?.find((f) => f.name === place.name);
        if (!feature) return;
        chosen = { body, name: place.name };
        renderDetail();
        if (plunge())
          getAnnouncer().announce(
            t('bi.notable.diving', { place: place.name })
          );
      });
      const item = document.createElement('li');
      item.append(button);
      into.append(item);
    }
  };

  const sync = (): void => {
    const current = bodyInfo.currentBody();
    const listed = current ? listsOf(current) : [];
    if (!current || listed.length === 0) {
      block.hidden = true;
      rendered = null;
      return;
    }
    if (rendered === current) return;
    if (loading === current) return;
    loading = current;
    block.hidden = true;
    void loadFormations(current)
      .then((loaded) => {
        if (!loaded || bodyInfo.currentBody() !== current) return;
        names = loaded;
        rendered = current;
        chosen = null;
        detail.replaceChildren();
        // Une longue liste reste repliée.
        block.open = listed[0]!.places.length <= OPEN_UP_TO;
        render(current);
      })
      .finally(() => {
        if (loading === current) loading = null;
      });
  };

  let lastCheck = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < 500) return;
    lastCheck = at;
    sync();
    // La date a changé : le jour s'est levé ou couché sur le lieu choisi. Un matin demandé ici replonge, la caméra ayant suivi le corps
    // et non le sol.
    if (!chosen || !names || night === nightState()) return;
    const asked = morningAsked === chosen.name;
    morningAsked = null;
    renderDetail();
    if (asked && night === 'day') plunge();
  });
  onLocaleChange(() => {
    if (!rendered) return;
    render(rendered);
    renderDetail();
  });
}
