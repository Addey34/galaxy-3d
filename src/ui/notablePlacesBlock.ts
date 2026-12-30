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
 * LA LUNE ET MARS y listent leurs SITES D'ATTERRISSAGE (`config/landingSites`), dans l'ordre des dates : l'UAI n'en nomme presque aucun,
 * et c'est là que l'imagerie est la plus fine. La note dit la finesse de l'image à cet endroit, ou qu'il n'y en a pas. Le bloc y est
 * replié : la liste est longue.
 *
 * LA NUIT : un lieu choisi peut être dans l'ombre à la date de la scène, et l'écran reste noir. La note le dit et propose d'avancer
 * l'horloge jusqu'au prochain matin de ce lieu (`core/localDaylight`), sauf si le Soleil n'y monte pas en cette saison.
 *
 * RIEN N'EST DEMANDÉ AU DÉMARRAGE : le bloc part avec `cardBlocks`, les noms du corps ne sont lus
 * qu'à l'affichage de sa fiche.
 */
import * as THREE from 'three';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import { landingSitesOf, type LandingSite } from '@/config/landingSites';
import notablePlaces from '@/config/notablePlaces.json';
import { loadFormations } from '@/config/placeObservations';
import { perCatalogue } from '@/config/worldsOnDemand';
import { formatIsoDay } from '@/core/dateText';
import {
  iauLongitudeToSceneLongitude,
  type NamedFeature,
} from '@/core/gazetteer';
import {
  DAYLIGHT_MIN_DEG,
  daysUntilMorning,
  solarDayDays,
  sunAltitudeDeg,
} from '@/core/localDaylight';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { getAnnouncer } from './announcer';
import { requestPlaceDive } from './placeDive';

export interface NotablePlace {
  name: string;
  frameKm?: number;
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

/** Le jour solaire d'un monde, en jours : sa rotation, et l'année de la planète qui le porte. */
const solarDays = perCatalogue(() => {
  const days = new Map<string, number>();
  forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
    const carrier = parentName ? CELESTIAL_CONFIG.bodies[parentName] : config;
    const year = carrier?.realData?.orbitPeriodDays;
    if (!config.rotationSpeed || !year) return;
    const rotation = (2 * Math.PI) / config.rotationSpeed / 86_400;
    days.set(name, solarDayDays(rotation, year));
  });
  return days;
});

export function setupNotablePlacesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const panel = document.getElementById('body-info');
  const block = panel?.querySelector<HTMLDetailsElement>('.bi-notable');
  const label = block?.querySelector<HTMLElement>('.bi-notable-label');
  const hint = block?.querySelector<HTMLElement>('.bi-notable-hint');
  const list = block?.querySelector<HTMLUListElement>('.bi-notable-list');
  const detail = block?.querySelector<HTMLElement>('.bi-notable-detail');
  if (!block || !label || !hint || !list || !detail) return;

  let rendered: string | null = null;
  let names: NamedFeature[] | null = null;
  let loading: string | null = null;
  let chosen: { body: string; name: string } | null = null;

  /** L'attente jusqu'au matin du lieu choisi : `0` s'il y fait jour, `null` si le Soleil n'y monte pas. */
  const nightWait = (): number | null => {
    const feature = names?.find((f) => f.name === chosen?.name);
    const object = chosen && api.sceneSystem.getBody(chosen.body);
    const sun = api.sceneSystem.getBody('sun');
    const day = chosen && solarDays().get(chosen.body);
    if (!feature || !object || !sun || !day) return 0;
    const place = {
      latitudeDeg: feature.lat,
      longitudeDeg: iauLongitudeToSceneLongitude(feature.lon),
    };
    const subsolar = object.worldPointToGeographic(
      sun.group.getWorldPosition(new THREE.Vector3())
    );
    return sunAltitudeDeg(place, subsolar) >= DAYLIGHT_MIN_DEG
      ? 0
      : daysUntilMorning(place, subsolar, day);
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

  const plunge = (): boolean => {
    const feature = names?.find((f) => f.name === chosen?.name);
    if (!feature || !chosen) return false;
    const place = NOTABLE_PLACES[chosen.body]?.find(
      (p) => p.name === feature.name
    );
    return requestPlaceDive({
      body: chosen.body,
      name: feature.name,
      lat: feature.lat,
      lon: feature.lon,
      diameterKm: place?.frameKm ?? feature.diameterKm,
    });
  };

  const renderChosen = (): void => {
    if (!chosen || !names) return;
    const site = landingSitesOf(chosen.body).find(
      (s) => s.name === chosen!.name
    );
    if (site) return renderLanding(site);
    const place = NOTABLE_PLACES[chosen.body]?.find(
      (p) => p.name === chosen!.name
    );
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

  /** Un site d'atterrissage : le jour, la finesse de l'image à cet endroit, et la source de la position. */
  const renderLanding = (site: LandingSite): void => {
    const title = document.createElement('p');
    title.className = 'bi-notable-title';
    title.textContent = `${site.name} · ${formatIsoDay(site.date, getLocale(), intlLocale())}`;
    const note = document.createElement('p');
    note.className = 'bi-notable-note';
    note.textContent =
      site.imageM === null
        ? t('bi.landing.noImage')
        : t('bi.landing.image', { metres: site.imageM });
    const sources = document.createElement('p');
    sources.className = 'bi-notable-sources';
    sources.append(document.createTextNode(`${t('bi.landing.position')} : `));
    appendLinks(sources, [site.source]);
    detail.append(title, note, sources);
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

  const render = (body: string): void => {
    const landings = landingSitesOf(body);
    const places: readonly { name: string }[] =
      landings.length > 0 ? landings : (NOTABLE_PLACES[body] ?? []);
    const kind = landings.length > 0 ? 'bi.landing' : 'bi.notable';
    label.textContent = `${t(`${kind}.label`)} (${places.length})`;
    hint.textContent = t(`${kind}.hint`);
    list.replaceChildren();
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
      list.append(item);
    }
    block.hidden = places.length === 0;
  };

  const sync = (): void => {
    const current = bodyInfo.currentBody();
    const landings = current ? landingSitesOf(current).length : 0;
    if (!current || (!NOTABLE_PLACES[current] && landings === 0)) {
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
        block.open = landings === 0;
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
