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
 * RIEN N'EST DEMANDÉ AU DÉMARRAGE : le bloc part avec `cardBlocks`, les noms du corps ne sont lus
 * qu'à l'affichage de sa fiche.
 */
import notablePlaces from '@/config/notablePlaces.json';
import { loadFormations } from '@/config/placeObservations';
import type { NamedFeature } from '@/core/gazetteer';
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

  const renderDetail = (): void => {
    detail.replaceChildren();
    if (!chosen || !names) return;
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
    const links = [
      { label: t('bi.notable.iau'), url: iauUrl(feature.iauId) },
      ...place.sources,
    ];
    links.forEach((s, i) => {
      if (i > 0) sources.append(document.createTextNode(' · '));
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.label;
      sources.append(a);
    });
    detail.append(title, note, sources);
  };

  const render = (body: string): void => {
    const places = NOTABLE_PLACES[body] ?? [];
    label.textContent = `${t('bi.notable.label')} (${places.length})`;
    hint.textContent = t('bi.notable.hint');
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
        const started = requestPlaceDive({
          body,
          name: feature.name,
          lat: feature.lat,
          lon: feature.lon,
          diameterKm: place.frameKm ?? feature.diameterKm,
        });
        if (started)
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
    if (!current || !NOTABLE_PLACES[current]) {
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
  });
  onLocaleChange(() => {
    if (!rendered) return;
    render(rendered);
    renderDetail();
  });
}
