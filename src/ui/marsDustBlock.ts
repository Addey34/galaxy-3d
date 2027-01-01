/**
 * LA POUSSIÈRE DE MARS À LA DATE DE LA SCÈNE (lot 52, 2027-01-01), sur la fiche de Mars : le voile au-dessus du sol, ce qu'il arrête
 * de lumière, l'année martienne en un trait, quelques jours à voir, et la case qui l'efface. Le dessin est
 * `components/celestial/MarsDust.ts`, la lecture `core/marsDust.ts`.
 *
 * Rien ne se charge avant la première ouverture de la fiche de Mars ; ensuite un fichier par soixante jours martiens visités. Comme
 * tout contenu de scène, la case n'est pas mémorisée.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import { MarsDust } from '@/components/celestial/MarsDust';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { formatIsoDay } from '@/core/dateText';
import {
  blendDust,
  coversSol,
  decodeMeans,
  directLightLost,
  dustNeighbours,
  dustSolAt,
  dustSolMs,
  fileSolOf,
  isObserved,
  marsYearAt,
  type DustFile,
} from '@/core/marsDust';
import { createBackoff } from '@/core/retryBackoff';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import { getAnnouncer } from './announcer';
import { landingSitesOf } from '@/config/landingSites';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';
import './marsDustBlock.css';

const WORLD = 'mars';
const DATA = '/assets/mars-dust';
const DATASET_PAGE = 'https://doi.org/10.21954/ou.rd.24573205';
const LICENCE_PAGE = 'https://creativecommons.org/licenses/by/4.0/';
const SVG = 'http://www.w3.org/2000/svg';

/** Des jours à voir, à midi au méridien origine de Mars. Un test confronte leurs phrases aux cartes livrées. */
export const DUST_DAYS = [
  { id: 'before', date: '2018-05-15T21:46:00Z' },
  { id: 'opportunity', date: '2018-06-10T14:16:00Z' },
  { id: 'peak', date: '2018-07-08T08:04:00Z' },
  { id: 'after', date: '2018-10-16T00:04:00Z' },
  { id: 'storm2007', date: '2007-07-16T00:55:00Z' },
] as const;

/** Épaisseur optique moyenne de la planète à partir de laquelle on change de mot. */
const LEVELS = [
  [2, 'hidden'],
  [1, 'storm'],
  [0.45, 'hazy'],
  [0, 'clear'],
] as const;

/** Distance d'où la face éclairée se voit entière, en rayons de Mars. */
const FACE_RADII = 4;
/** La carte n'est refaite que si la scène a avancé d'un centième de jour martien, environ un quart d'heure. */
const REDRAW_SOLS = 0.01;
/** Pendant qu'une carte se charge, la précédente reste à l'écran si elle est à moins de trois jours. */
const KEEP_SOLS = 3;
/** Le trait de l'année, et l'épaisseur optique qui en touche le haut. */
const CURVE = { width: 300, height: 56, top: 3.6 } as const;

export function setupMarsDustBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: Pick<ObservationActions, 'openLab'>
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  const mars = api.sceneSystem.getBody(WORLD);
  const om = api.orbitalMechanics;
  const radiusKm =
    flattenBodies(CELESTIAL_CONFIG).get(WORLD)?.realData?.radiusKm;
  if (!anchor || !mars || !radiusKm) return;

  const block = document.createElement('details');
  block.className = 'bi-measured bi-dust';
  block.id = 'mars-dust';
  block.hidden = true;
  block.open = true;
  const paragraph = (name: string): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.className = name;
    return p;
  };
  const button = (name: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bi-notable-place ${name}`;
    return b;
  };
  const summary = document.createElement('summary');
  const state = paragraph('bi-dust-state');
  const unseen = paragraph('bi-notable-hint bi-dust-unseen');
  const face = button('bi-dust-face');
  const below = button('bi-dust-below');
  const curve = document.createElementNS(SVG, 'svg');
  curve.setAttribute('class', 'bi-dust-curve');
  curve.setAttribute('viewBox', `0 0 ${CURVE.width} ${CURVE.height}`);
  curve.setAttribute('preserveAspectRatio', 'none');
  curve.setAttribute('aria-hidden', 'true');
  const area = document.createElementNS(SVG, 'path');
  area.setAttribute('class', 'bi-dust-area');
  const cursor = document.createElementNS(SVG, 'line');
  cursor.setAttribute('class', 'bi-dust-cursor');
  cursor.setAttribute('y1', '0');
  cursor.setAttribute('y2', String(CURVE.height));
  curve.append(area, cursor);
  const yearText = paragraph('bi-dust-year');
  const toggle = document.createElement('label');
  toggle.className = 'bi-ring-assisted';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'mars-dust-shown';
  box.checked = true;
  const toggleText = document.createElement('span');
  toggle.append(box, toggleText);
  const daysTitle = paragraph('bi-measured-title');
  const list = document.createElement('ul');
  list.className = 'bi-notable-list';
  const buttons = DUST_DAYS.map((day) => {
    const b = button('bi-dust-day');
    b.dataset['day'] = day.id;
    b.addEventListener('click', () => {
      asked = day.date;
      getAnnouncer().announce(b.textContent ?? '');
      om.jumpToDate(new Date(day.date));
    });
    const item = document.createElement('li');
    item.append(b);
    list.append(item);
    return b;
  });
  const note = paragraph('bi-notable-hint');
  const sources = paragraph('bi-ring-sources');
  block.append(
    summary,
    state,
    unseen,
    face,
    below,
    curve,
    yearText,
    toggle,
    daysTitle,
    list,
    note,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let file: DustFile | null = null;
  let means: Float32Array = new Float32Array();
  let veil: MarsDust | null = null;
  let scratch = new Uint8Array();
  const maps = new Map<number, Uint8Array>();
  const backoff = createBackoff();
  let busy = false;
  let opened = false;
  let drawnSol: number | null = null;
  let asked: string | null = null;
  let drawnYear = -1;
  let written = '';

  const read = async (path: string): Promise<Response> => {
    const response = await fetch(`${DATA}/${path}`);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${path}`);
    return response;
  };

  /** Une lecture à la fois : le relevé, puis le fichier demandé. */
  const load = async (first: number | null): Promise<void> => {
    busy = true;
    try {
      if (!file) {
        const next = (await (await read('dust.json')).json()) as DustFile;
        means = decodeMeans(next);
        scratch = new Uint8Array(next.columns * next.rows);
        file = next;
      } else if (first !== null) {
        const bytes = new Uint8Array(
          await (await read(`dust-${first}.bin`)).arrayBuffer()
        );
        const days = Math.min(
          file.solsPerFile,
          file.firstSol + file.sols - first
        );
        if (bytes.length !== days * scratch.length)
          throw new Error(`carte tronquée : dust-${first}.bin`);
        maps.set(first, bytes);
      }
      backoff.noteSuccess();
    } catch (error) {
      backoff.noteFailure(performance.now());
      Logger.warn('[MarsDust] relevé illisible', error);
    }
    busy = false;
  };
  const want = (first: number | null): void => {
    if (!busy && backoff.shouldRetry(performance.now())) void load(first);
  };

  const mapOf = (sol: number): Uint8Array | null => {
    const first = fileSolOf(file!, sol);
    const bytes = maps.get(first);
    if (!bytes) {
      want(first);
      return null;
    }
    const at = (sol - first) * scratch.length;
    return bytes.subarray(at, at + scratch.length);
  };

  /** Dessine l'air de cet instant. Rend `false` tant que sa carte n'est pas lue. */
  const draw = (sol: number): boolean => {
    if (drawnSol !== null && Math.abs(sol - drawnSol) < REDRAW_SOLS)
      return true;
    const { a, b, share } = dustNeighbours(file!, sol);
    const [before, after] = [mapOf(a), mapOf(b)];
    if (!before || !after) return false;
    // La suite, avant d'en avoir besoin : en lecture rapide, soixante jours passent en deux secondes.
    const ahead = a + file!.solsPerFile / 2;
    if (coversSol(file!, ahead)) mapOf(ahead);
    blendDust(before, after, share, scratch);
    veil ??= new MarsDust(mars, {
      radiusKm,
      columns: file!.columns,
      rows: file!.rows,
      maxTau: file!.maxTau,
      calm: file!.calm,
      renderOrder: DATA_OVERLAY_ORDER,
    });
    veil.setMap(scratch);
    drawnSol = sol;
    return true;
  };

  const dayText = (ms: number): string =>
    formatIsoDay(
      new Date(ms).toISOString().slice(0, 10),
      getLocale(),
      intlLocale()
    );

  const drawYear = (sol: number): void => {
    const { year, from, to } = marsYearAt(file!, sol);
    const x = (s: number): number =>
      ((s - from) / Math.max(to - from - 1, 1)) * CURVE.width;
    cursor.setAttribute('x1', x(sol).toPrecision(5));
    cursor.setAttribute('x2', x(sol).toPrecision(5));
    if (year === drawnYear) return;
    drawnYear = year;
    let path = `M0 ${CURVE.height}`;
    for (let s = from; s < to; s++) {
      const y =
        CURVE.height *
        (1 - Math.min(means[s - file!.firstSol]! / CURVE.top, 1));
      path += `L${x(s).toPrecision(5)} ${y.toPrecision(4)}`;
    }
    area.setAttribute('d', `${path}L${CURVE.width} ${CURVE.height}Z`);
  };

  const write = (sol: number | null, ready: boolean): void => {
    const date = om.simulationDate;
    const day = dayText(date.getTime());
    const covered = file && sol !== null && coversSol(file, sol);
    const key = `${getLocale()} ${day} ${ready} ${covered} ${busy}`;
    if (covered) drawYear(sol);
    if (key === written) return;
    written = key;
    summary.textContent = t('mars.dust.label');
    face.textContent = t('mars.dust.face');
    below.textContent = t('mars.dust.below');
    toggleText.textContent = t('mars.dust.show');
    daysTitle.textContent = t('mars.dust.days');
    note.textContent = t('mars.dust.note');
    const colon = getLocale() === 'fr' ? ' : ' : ': ';
    DUST_DAYS.forEach((d, i) => {
      buttons[i]!.textContent =
        dayText(Date.parse(d.date)) + colon + t(`mars.dust.day.${d.id}`);
    });
    sources.replaceChildren();
    for (const [i, [label, url]] of (
      [
        ['OpenMARS, The Open University', DATASET_PAGE],
        ['CC BY 4.0', LICENCE_PAGE],
      ] as const
    ).entries()) {
      if (i > 0) sources.append(' · ');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      sources.append(a);
    }
    curve.toggleAttribute('hidden', !covered);
    // Hors du relevé il n'y a ni voile à retirer, ni face à montrer.
    yearText.hidden = face.hidden = toggle.hidden = !covered;
    unseen.hidden = !covered || isObserved(file!, sol);
    unseen.textContent = t('mars.dust.unseen');
    if (!file) {
      state.textContent = t(busy ? 'mars.dust.reading' : 'mars.dust.failed');
      return;
    }
    if (!covered) {
      state.textContent = t('mars.dust.outside', {
        from: dayText(Date.parse(file.first)),
        to: dayText(Date.parse(file.last)),
      });
      return;
    }
    const { a } = dustNeighbours(file, sol + 0.5);
    const mean = means[a - file.firstSol]!;
    const level = LEVELS.find(([from]) => mean >= from)![1];
    state.textContent = t(`mars.dust.level.${level}`, {
      day,
      share: String(Math.round(100 * directLightLost(mean))),
    });
    const { year, from, to } = marsYearAt(file, sol);
    const days = means.subarray(from - file.firstSol, to - file.firstSol);
    const peak = from + days.indexOf(Math.max(...days));
    yearText.textContent = t('mars.dust.year', {
      year: String(year),
      from: dayText(dustSolMs(file, from)),
      to: dayText(dustSolMs(file, to - 1)),
      peak: dayText(dustSolMs(file, peak)),
    });
  };

  const showFace = (): void => {
    api.cameraSystem.viewFromBody('sun');
    api.cameraSystem.viewAtRadii(WORLD, FACE_RADII);
  };
  face.addEventListener('click', showFace);
  below.addEventListener('click', () => {
    const site = landingSitesOf(WORLD).find((s) => s.name === 'Opportunity');
    if (!site) return;
    const { name, lat, lon } = site;
    observation.openLab({
      experiment: 'sky',
      place: { body: WORLD, name, lat, lon, storm: true },
    });
  });

  /** À chaque image : le voile suit la scène. Rend le jour martien, et si sa carte est à l'écran. */
  const follow = (): { sol: number | null; ready: boolean } => {
    if (!file) {
      want(null);
      return { sol: null, ready: false };
    }
    const sol = dustSolAt(file, om.simulationDate.getTime());
    if (!coversSol(file, sol)) {
      if (veil) veil.mesh.visible = false;
      drawnSol = null;
      return { sol, ready: true };
    }
    const ready = draw(sol);
    if (veil)
      veil.mesh.visible =
        box.checked &&
        drawnSol !== null &&
        (ready || Math.abs(drawnSol - sol) < KEEP_SOLS);
    return { sol, ready };
  };

  let lastText = -Infinity;
  const sync = (now: number): void => {
    const here = bodyInfo.currentBody() === WORLD;
    if (here) opened = true;
    if (!opened) return;
    const { sol, ready } = follow();
    if (now - lastText < 250) return;
    lastText = now;
    block.hidden = !here;
    const canvas = document.querySelector('canvas');
    if (canvas)
      canvas.dataset['marsDust'] = !file
        ? 'reading'
        : !coversSol(file, sol!)
          ? 'none'
          : ready
            ? means[
                dustNeighbours(file, sol! + 0.5).a - file.firstSol
              ]!.toPrecision(3)
            : 'reading';
    if (
      asked &&
      ready &&
      Math.abs(om.simulationDate.getTime() - Date.parse(asked)) < 86_400_000
    ) {
      asked = null;
      showFace();
    }
    if (here) write(sol, ready);
  };
  box.addEventListener('change', () => sync(Infinity));
  onLocaleChange(() => {
    lastText = -Infinity;
  });
  api.animationSystem.onFrame(() => sync(performance.now()));
}
