/**
 * LE BLOC « VILLES EN 3D » DE LA FICHE DE LA TERRE : les villes dont les bâtiments sont livrés, et
 * un bouton par ville qui y plonge. Avant lui, une ville en 3D ne se découvrait qu'en y étant déjà
 * (recherche d'un nom, puis des dizaines de crans de molette) : rien ne disait qu'elle existait.
 *
 * LA LISTE EST LUE, JAMAIS RECOPIÉE : c'est l'index publié par le cuiseur
 * (`public/assets/buildings/index.json`, le même que lit la couche de bâtiments), donc une ville
 * ajoutée au cuiseur apparaît ici avec son nom de dictionnaire (`bi.cities.name.<id>`, gardé par
 * `citiesBlock.test.ts`). Rien n'est demandé au démarrage ni à l'ouverture d'une fiche autre que
 * celle de la Terre.
 */
import {
  parseBuildingSetIndex,
  type BuildingSetIndex,
  type BuildingSetIndexEntry,
} from '@/config/buildingSets';
import { cityZone } from '@/config/groundSky';
import { EARTH_NAMES_BODY } from '@/core/earthNames';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { getAnnouncer } from './announcer';
import { waitForMorning } from './placeDaylight';
import type { ObservationActions } from './observationAccess';
import { requestPlaceDive } from './placeDive';

/**
 * Diamètre (km) que la ville occupe à l'arrivée : une plongée à ce cadrage s'arrête vers 7 km
 * d'altitude, où la couche de bâtiments se pose (mesuré à Paris, Berlin et Nairobi).
 */
export const CITY_FRAME_KM = 3;

/** Altitude d'arrivée (km au-dessus du sol), le regard vers la ville : les tours et leurs ombres s'y voient de biais. */
export const CITY_ARRIVE_KM = 1.2;

/** Où plonger : le centre déclaré, sinon celui de l'emprise (longitude, latitude en degrés). */
export function centreOf({
  bboxLonLat: bbox,
  centreLonLat: centre,
}: Pick<BuildingSetIndexEntry, 'bboxLonLat' | 'centreLonLat'>): {
  lon: number;
  lat: number;
} {
  if (centre) return { lon: centre[0], lat: centre[1] };
  return { lon: (bbox[0] + bbox[2]) / 2, lat: (bbox[1] + bbox[3]) / 2 };
}

/** La clé de dictionnaire du nom d'une ville, d'après l'identifiant de son jeu. */
export const cityNameKey = (id: string): string => `bi.cities.name.${id}`;

export function setupCitiesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: Pick<ObservationActions, 'openLab'>
): void {
  const panel = document.getElementById('body-info');
  const block = panel?.querySelector<HTMLDetailsElement>('.bi-cities');
  const label = block?.querySelector<HTMLElement>('.bi-cities-label');
  const hint = block?.querySelector<HTMLElement>('.bi-cities-hint');
  const list = block?.querySelector<HTMLUListElement>('.bi-cities-list');
  if (!block || !label || !hint || !list) return;

  let index: BuildingSetIndex | null = null;
  let state: 'idle' | 'loading' | 'failed' = 'idle';
  let retryAt = 0;

  let chosen: { id: string; lat: number; lon: number } | null = null;
  const plunge = (): boolean =>
    !!chosen &&
    requestPlaceDive({
      body: EARTH_NAMES_BODY,
      name: t(cityNameKey(chosen.id)),
      lat: chosen.lat,
      lon: chosen.lon,
      diameterKm: CITY_FRAME_KM,
      arriveKm: CITY_ARRIVE_KM,
    });

  // Une ville choisie de nuit s'ouvre sur sa seule lueur (`NightGlow`) : la fiche le dit, et propose le matin.
  const nightNote = document.createElement('div');
  nightNote.className = 'bi-cities-night';
  nightNote.hidden = true;
  // « Le ciel d'ici » (lot 37) : la même ville, vue du sol, dans le laboratoire.
  const skyButton = document.createElement('button');
  skyButton.type = 'button';
  skyButton.className = 'bi-notable-place bi-cities-sky';
  skyButton.hidden = true;
  skyButton.addEventListener('click', () => {
    if (!chosen) return;
    observation.openLab({
      experiment: 'sky',
      place: {
        body: EARTH_NAMES_BODY,
        name: t(cityNameKey(chosen.id)),
        lat: chosen.lat,
        lon: chosen.lon,
        zone: cityZone(chosen.id),
      },
    });
  });
  hint.after(nightNote, skyButton);
  const cityWait = (): number | null =>
    chosen ? waitForMorning(api, EARTH_NAMES_BODY, chosen.lat, chosen.lon) : 0;
  let morningAsked = false;
  const renderNight = (): void => {
    const wait = cityWait();
    nightNote.hidden = wait === 0;
    skyButton.hidden = !chosen;
    if (chosen)
      skyButton.textContent = `${t(cityNameKey(chosen.id))}. ${t('lab.sky.here')}`;
    nightNote.replaceChildren();
    if (!chosen || wait === 0) return;
    const note = document.createElement('p');
    note.textContent = `${t(cityNameKey(chosen.id))}. ${t(wait === null ? 'bi.notable.polar' : 'bi.cities.night')}`;
    nightNote.append(note);
    if (wait === null) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-city bi-cities-morning';
    button.textContent = t('bi.notable.morning');
    button.addEventListener('click', () => {
      const days = cityWait();
      if (!days) return;
      morningAsked = true;
      const om = api.orbitalMechanics;
      om.jumpToDate(new Date(om.simulationDate.getTime() + days * 86_400_000));
    });
    nightNote.append(button);
  };
  /** Le jour s'est levé ou couché sur la ville. Un matin demandé ici replonge : la caméra a suivi le corps. */
  const followDaylight = (): void => {
    if (!chosen || (cityWait() === 0) === nightNote.hidden) return;
    const asked = morningAsked;
    morningAsked = false;
    renderNight();
    if (asked && nightNote.hidden) plunge();
  };

  const render = (): void => {
    if (!index) return;
    // Triées par NOM dans la langue active : l'ordre de l'index est celui de la priorité des jeux.
    const collator = new Intl.Collator(intlLocale());
    const earth = index.sets
      .filter((set) => set.body === EARTH_NAMES_BODY)
      .map((set) => ({ set, city: t(cityNameKey(set.id)) }))
      .sort((a, b) => collator.compare(a.city, b.city));
    label.textContent = `${t('bi.cities.label')} (${earth.length})`;
    hint.textContent = t('bi.cities.hint');
    list.replaceChildren();
    for (const { set, city } of earth) {
      const { lon, lat } = centreOf(set);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bi-city';
      button.dataset['set'] = set.id;
      button.textContent = city;
      button.setAttribute('aria-label', t('bi.cities.go', { city }));
      button.addEventListener('click', () => {
        chosen = { id: set.id, lat, lon };
        renderNight();
        if (plunge()) getAnnouncer().announce(t('bi.cities.diving', { city }));
      });
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
    }
    block.hidden = earth.length === 0;
    renderNight();
  };

  const load = (): void => {
    state = 'loading';
    fetch(`${location.origin}/assets/buildings/index.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((json) => {
        index = parseBuildingSetIndex(json);
        state = 'idle';
        if (bodyInfo.currentBody() === EARTH_NAMES_BODY) render();
      })
      .catch(() => {
        // Pas de liste : le bloc reste masqué, et on retente plus tard plutôt qu'à chaque image.
        state = 'failed';
        retryAt = performance.now() + 30_000;
      });
  };

  const sync = (): void => {
    if (bodyInfo.currentBody() !== EARTH_NAMES_BODY) {
      block.hidden = true;
      return;
    }
    if (index) {
      if (block.hidden && list.childElementCount === 0) render();
      else block.hidden = false;
      return;
    }
    if (state === 'loading') return;
    if (state === 'failed' && performance.now() < retryAt) return;
    load();
  };

  let lastCheck = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < 500) return;
    lastCheck = at;
    sync();
    followDaylight();
  });
  onLocaleChange(() => {
    if (index && bodyInfo.currentBody() === EARTH_NAMES_BODY) render();
  });
}
