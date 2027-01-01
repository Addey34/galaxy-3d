/**
 * LES TACHES DU SOLEIL À LA DATE DE LA SCÈNE (lot 29, 2026-12-31), sur la fiche du Soleil : combien de groupes le relevé du jour
 * compte, le plus grand comparé à la Terre, quelques jours célèbres, et la case qui les efface. Le dessin est
 * `components/celestial/SunSpots.ts`, la lecture `core/sunSpots.ts`.
 *
 * Rien ne se charge avant la première ouverture de la fiche du Soleil ; ensuite un fichier par décennie visitée. Le relevé en ligne
 * n'est demandé que si la scène est plus récente que les fichiers livrés. Comme tout contenu de scène, la case n'est pas mémorisée.
 */
import { Vector3 } from 'three';
import { SunSpots } from '@/components/celestial/SunSpots';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { formatIsoDay } from '@/core/dateText';
import { iauLongitudeToSceneLongitude } from '@/core/gazetteer';
import { altitudeToFrame } from '@/core/placeDive';
import { createBackoff } from '@/core/retryBackoff';
import {
  LIVE_SPOTS_URL,
  decadeOf,
  earthDisks,
  largestGroup,
  parseLiveSpots,
  parseSpotFile,
  spotAngularRadius,
  spotDayAt,
  type SpotDay,
  type SpotGroup,
  type SpotManifest,
} from '@/core/sunSpots';
import { DAY_MS } from '@/core/temporal';
import { viewAnglesFromDirection } from '@/core/viewAngles';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import { getAnnouncer } from './announcer';
import type { BodyInfoPanel } from './bodyInfo';

const STAR = 'sun';
const DATA = '/assets/sun';
const NASA_PAGE = 'https://solarscience.msfc.nasa.gov/greenwch.shtml';
const NOAA_PAGE = 'https://www.swpc.noaa.gov/products/solar-region-summary';

/** Des jours à voir : la clé de leur phrase, et leur date. Un test les confronte aux fichiers livrés. */
export const SPOT_DAYS = [
  { id: 'largest', date: '1947-04-08T12:00:00Z' },
  { id: 'quebec', date: '1989-03-13T12:00:00Z' },
  { id: 'halloween', date: '2003-10-30T00:00:00Z' },
  { id: 'aurora2024', date: '2024-05-10T00:00:00Z' },
  { id: 'none', date: '2009-08-15T00:00:00Z' },
] as const;

/**
 * Distance (en rayons du Soleil) d'où la face relevée se voit entière, avec de l'air autour. En Éducatif, la Terre est dessinée à cinq
 * rayons du Soleil : la caméra s'y poserait DANS la Terre.
 */
const FACE_RADII = { explo: 5, educ: 4 } as const;

/** Le Soleil entier, du côté de la Terre : la seule face que les relevés décrivent. */
export function showSunFace({
  cameraSystem,
  orbitalMechanics,
}: PublicAPI): void {
  cameraSystem.viewFromBody('earth');
  cameraSystem.viewAtRadii(STAR, FACE_RADII[orbitalMechanics.scaleMode]);
}

export function setupSunSpotsBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  const sun = api.sceneSystem.getBody(STAR);
  const om = api.orbitalMechanics;
  const worlds = flattenBodies(CELESTIAL_CONFIG);
  const sunRadiusKm = worlds.get(STAR)?.realData?.radiusKm;
  const earthRadiusKm = worlds.get('earth')?.realData?.radiusKm;
  if (!anchor || !sun || !sunRadiusKm || !earthRadiusKm) return;

  const block = document.createElement('details');
  // Pas `bi-notable` : c'est le nom du bloc des lieux remarquables, que d'autres cherchent.
  block.className = 'bi-measured bi-sunspots';
  block.id = 'sun-spots';
  block.hidden = true;
  block.open = true;
  const summary = document.createElement('summary');
  const count = document.createElement('p');
  count.className = 'bi-sunspots-count';
  const largest = document.createElement('p');
  largest.className = 'bi-sunspots-largest';
  const look = document.createElement('button');
  look.type = 'button';
  look.className = 'bi-notable-place bi-sunspots-look';
  const face = document.createElement('button');
  face.type = 'button';
  face.className = 'bi-notable-place bi-sunspots-face';
  const daysTitle = document.createElement('p');
  daysTitle.className = 'bi-measured-title';
  const list = document.createElement('ul');
  list.className = 'bi-notable-list';
  const buttons = SPOT_DAYS.map((day) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bi-notable-place';
    button.dataset['day'] = day.id;
    button.addEventListener('click', () => {
      asked = day.date;
      getAnnouncer().announce(button.textContent ?? '');
      om.jumpToDate(new Date(day.date));
    });
    const item = document.createElement('li');
    item.append(button);
    list.append(item);
    return button;
  });
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'sun-spots-shown';
  box.checked = true;
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const note = document.createElement('p');
  note.className = 'bi-notable-hint';
  const sources = document.createElement('p');
  sources.className = 'bi-ring-sources';
  block.append(
    summary,
    count,
    face,
    largest,
    look,
    toggle,
    daysTitle,
    list,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let manifest: SpotManifest | null = null;
  let spots: SunSpots | null = null;
  const decades = new Map<number, SpotDay[]>();
  let live: SpotDay[] | null = null;
  let busy = false;
  const backoff = createBackoff();
  const liveBackoff = createBackoff();
  /** Un jour célèbre demandé : la caméra passe côté Terre une fois la scène arrivée et le relevé lu. */
  let asked: string | null = null;
  let day: SpotDay | null = null;
  /** `reading` : on ne sait pas encore ; `known` : `day` répond, `null` comprise. */
  let state: 'reading' | 'known' | 'failed' = 'reading';
  let written = '';

  const readFile = async (path: string): Promise<Response> => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${path}`);
    return response;
  };

  /** Lit ce qui manque pour cette date. Une lecture à la fois. */
  const load = async (date: Date): Promise<void> => {
    busy = true;
    try {
      manifest ??= (await (
        await readFile(`${DATA}/spots.json`)
      ).json()) as SpotManifest;
      const decade = decadeOf(date);
      if (
        !decades.has(decade) &&
        manifest.files.some((f) => f.decade === decade)
      )
        decades.set(
          decade,
          parseSpotFile(
            await (await readFile(`${DATA}/spots-${decade}.bin`)).arrayBuffer(),
            Date.parse(manifest.epoch)
          )
        );
      backoff.noteSuccess();
    } catch (error) {
      backoff.noteFailure(performance.now());
      Logger.warn('[SunSpots] relevé illisible', error);
    }
    busy = false;
  };

  const loadLive = async (): Promise<void> => {
    busy = true;
    try {
      live = parseLiveSpots(
        await (await readFile(LIVE_SPOTS_URL)).json(),
        Date.now()
      );
      liveBackoff.noteSuccess();
    } catch (error) {
      liveBackoff.noteFailure(performance.now());
      Logger.warn('[SunSpots] relevé du jour indisponible', error);
    }
    busy = false;
  };

  /** Le relevé de cette date, en demandant ce qui manque. `undefined` : pas encore su. */
  const resolve = (date: Date): SpotDay | null | undefined => {
    const now = performance.now();
    const decade = decadeOf(date);
    const due =
      !manifest ||
      (!decades.has(decade) && manifest.files.some((f) => f.decade === decade));
    if (due) {
      if (!busy && backoff.shouldRetry(now)) void load(date);
      return undefined;
    }
    const ms = date.getTime();
    // Autour d'un changement de décennie, le relevé le plus proche peut être dans l'autre fichier : minuit le 1er janvier.
    const kept = spotDayAt(decades.get(decade) ?? [], ms);
    if (kept || ms < Date.parse(manifest!.last)) return kept;
    if (ms > Date.now() + DAY_MS) return null;
    if (live) return spotDayAt(live, ms);
    if (!busy && liveBackoff.shouldRetry(now)) void loadLive();
    return undefined;
  };

  const dayText = (ms: number): string =>
    formatIsoDay(
      new Date(ms).toISOString().slice(0, 10),
      getLocale(),
      intlLocale()
    );
  const number = (value: number, digits: number): string =>
    new Intl.NumberFormat(intlLocale(), {
      maximumSignificantDigits: digits,
    }).format(value);
  const nameOf = (group: SpotGroup): string =>
    group.number === 0
      ? t('sun.spots.unnamed')
      : `${day!.ms < Date.UTC(1977, 0, 1) ? 'Greenwich' : 'NOAA'} ${group.number}`;

  /** Au-dessus de ce groupe, assez près pour que la tache tienne une bonne part du cadre. */
  const goTo = (group: SpotGroup): void => {
    const { camera } = api.cameraSystem;
    const above = sun
      .surfacePointToWorld(group.lat, iauLongitudeToSceneLongitude(group.lon))
      .clone()
      .sub(sun.group.getWorldPosition(new Vector3()));
    const angles = viewAnglesFromDirection(above);
    if (!angles) return;
    const altitude = altitudeToFrame(
      2 * spotAngularRadius(group.area),
      camera.fov,
      camera.aspect
    );
    // Le groupe au centre : si près du sol, la caméra se relèverait vers l'horizon.
    api.cameraSystem.holdLevelView();
    api.cameraSystem.applyViewAngles(
      angles.azimuthDeg,
      angles.polarDeg,
      above.length() * (1 + Math.min(altitude, FACE_RADII.educ - 1))
    );
  };
  const showFace = (): void => showSunFace(api);
  face.addEventListener('click', showFace);
  look.addEventListener('click', () => {
    const group = largestGroup(day);
    if (group) goTo(group);
  });
  box.addEventListener('change', () => {
    if (spots) spots.group.visible = box.checked;
    write();
  });

  const write = (): void => {
    const date = om.simulationDate;
    const key = `${getLocale()} ${state} ${day?.ms} ${box.checked} ${state === 'known' && !day ? dayText(date.getTime()) : ''}`;
    if (key === written) return;
    written = key;
    summary.textContent = t('sun.spots.label');
    face.textContent = t('sun.spots.face');
    look.textContent = t('sun.spots.look');
    toggleText.textContent = t('sun.spots.show');
    daysTitle.textContent = t('sun.spots.days');
    note.textContent = t('sun.spots.note');
    const colon = getLocale() === 'fr' ? ' : ' : ': ';
    SPOT_DAYS.forEach((d, i) => {
      buttons[i]!.textContent =
        dayText(Date.parse(d.date)) + colon + t(`sun.spots.day.${d.id}`);
    });
    sources.replaceChildren();
    for (const [i, [label, url]] of [
      ['NASA', NASA_PAGE] as const,
      ['NOAA', NOAA_PAGE] as const,
    ].entries()) {
      if (i > 0) sources.append(' · ');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      sources.append(a);
    }
    const group = largestGroup(day);
    largest.hidden = look.hidden = !group;
    if (state !== 'known')
      count.textContent = t(
        state === 'failed' ? 'sun.spots.failed' : 'sun.spots.reading'
      );
    else if (!day?.groups)
      count.textContent =
        date.getTime() < Date.parse(manifest!.first)
          ? t('sun.spots.before', {
              day: dayText(Date.parse(manifest!.first)),
            })
          : date.getTime() > Date.now()
            ? t('sun.spots.future')
            : t('sun.spots.noRecord', { day: dayText(date.getTime()) });
    else
      count.textContent = t(
        day.groups.length ? 'sun.spots.count' : 'sun.spots.none',
        { day: dayText(day.ms), count: String(day.groups.length) }
      );
    if (group)
      largest.textContent = t('sun.spots.largest', {
        name: nameOf(group),
        earths: number(earthDisks(group.area, sunRadiusKm, earthRadiusKm), 2),
      });
  };

  let opened = false;
  const sync = (): void => {
    const here = bodyInfo.currentBody() === STAR;
    block.hidden = !here;
    if (here) opened = true;
    if (!opened) return;
    const date = om.simulationDate;
    const next = resolve(date);
    const before = day;
    if (next === undefined) {
      state = busy ? 'reading' : 'failed';
      day = null;
    } else {
      state = 'known';
      day = next;
    }
    if (day !== before || !spots) {
      if (!spots && manifest) {
        spots = new SunSpots(sun.layerRadius, manifest.umbraShare);
        spots.group.visible = box.checked;
        sun.attachSpinningChild(spots.group);
      }
      spots?.setGroups(day?.groups ?? []);
    }
    const canvas = document.querySelector('canvas');
    if (canvas)
      canvas.dataset['sunSpots'] =
        state === 'known' ? String(day?.groups?.length ?? 'none') : state;
    if (
      asked &&
      state === 'known' &&
      Math.abs(date.getTime() - Date.parse(asked)) < DAY_MS
    ) {
      asked = null;
      showFace();
    }
    if (here) write();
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
