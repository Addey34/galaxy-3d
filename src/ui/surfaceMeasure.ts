/**
 * MESURER LE RELIEF D'UNE SURFACE : deux points, un profil, des grandeurs (GAL-SURFACE-SCIENCE-001).
 *
 * Chargé à la demande, au premier clic sur « Mesurer le relief » de la fiche d'un corps qui a un relief livré :
 * il n'existe pas au démarrage. La carte lit le relief que le moteur de surface a DÉJÀ attaché
 * (`PlanetarySurfaceEngine.heightSource`) : mêmes tuiles, même cache borné, même annulation que le rendu. Aucune
 * lecture à chaque image : une mesure lit ses tuiles UNE fois (au plus 16, par quatre), à chaque nouveau point.
 *
 * PROPRIÉTAIRES, un par ressource :
 *  - le calcul : `core/surfaceMeasure` (profil, grandeurs), `core/measureChart` (géométrie), `core/measureDisplay`
 *    (texte) ; aucun n'a de DOM ;
 *  - cette carte : le DOM, l'état des deux points, la mesure en vol (jeton + `AbortController`) ;
 *  - le repère dans la scène : UN `<svg>` 2D posé par transformation, jamais un objet de la scène (même choix que
 *    le repère de l'inspecteur météo) ; il suit la rotation du corps à chaque image, sur au plus 200 points.
 *
 * LA SÉLECTION n'a pas de second système de raycasting : le clic arrive par le crochet `placeHit` du picker de
 * corps (qui sait faire la différence entre un clic et un glisser), le rayon est coupé avec l'ellipsoïde par
 * `core/surfacePick`, PUIS ramené sur le sol affiché : le relief dépasse la sphère de référence jusqu'à
 * 20 km, et à une visée oblique le point cliqué serait sinon décalé de plusieurs kilomètres (parallaxe).
 *
 * ABANDON : changer de corps, fermer la carte, effacer, ou placer un nouveau point invalide la mesure en vol ; son
 * résultat n'est jamais rendu (`MeasureAborted`), et les références aux tuiles tombent avec elle.
 */
import './surfaceMeasure.css';
import * as THREE from 'three';
import type { PublicAPI } from '@/SolarSystemApp';
import type { HeightMeasureSource } from '@/components/surface/PlanetarySurfaceEngine';
import {
  groundRadiusKm,
  peekValueM,
  verticalReferenceOf,
} from '@/core/heightSample';
import {
  buildChart,
  nearestSample,
  type ChartModel,
} from '@/core/measureChart';
import {
  coordinateText,
  describeMeasure,
  exaggerationText,
  heightText,
  lengthText,
  type DisplayContext,
} from '@/core/measureDisplay';
import { createMeasureLifecycle } from '@/core/measureLifecycle';
import type { MeasureOk } from '@/core/surfaceMeasure';
import { referenceRadiusKm, type GeoPoint } from '@/core/surfaceGeodesy';
import {
  bodyCenter,
  isFacingCamera,
  pickGeographic,
  raySphereHit,
} from '@/core/surfacePick';
import { getUnitSystem, onUnitSystemChange } from '@/core/units';
import { intlLocale, onLocaleChange, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { getAnnouncer } from './announcer';
import type { OverlayCoordinator } from './overlayCoordinator';
import { syncSurfaceFocus } from './surfaceFocus';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Le cadre du profil, en unités du `viewBox` (la carte le met à l'échelle de sa largeur). */
const CHART_FRAME = {
  width: 320,
  height: 128,
  pad: { left: 44, right: 8, top: 8, bottom: 16 },
} as const;
const POLL_MS = 400;
/** Où « Se rapprocher » pose la caméra, en rayons du corps : sous le seuil d'imagerie, assez près pour des tuiles. */
const APPROACH_RADII = 2.2;
/** Lignes du tableau de valeurs : réparties sur le profil, extrémités comprises. */
const TABLE_ROWS = 12;

export interface SurfaceMeasureDeps {
  api: PublicAPI;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLElement;
  /** Le relief que le moteur de surface a attaché, et son corps ; `null` si aucun. */
  surface: () => { body: string; source: HeightMeasureSource } | null;
  getSelectedBody: () => string | null;
  /** Emmène la caméra près du corps (la sélection partagée), pour charger son relief. */
  approach: (body: string) => void;
  /**
   * Le coordinateur des surfaces contextuelles. La carte n'a pas de place exclusive (elle s'ouvre à côté de la fiche
   * dont elle est l'enfant), mais elle cède quand une AUTRE s'ouvre : la palette de recherche, de 34 rem, passait
   * dessous (même couche, la carte est plus récente dans le document) et ses derniers résultats n'étaient plus
   * cliquables à 1280 x 720.
   */
  coordinator?: OverlayCoordinator;
}

export interface SurfaceMeasure {
  /** Ouvre la carte sur ce corps. */
  open(body: string): void;
  close(): void;
  isOpen(): boolean;
  /** Un clic en coordonnées fenêtre : vrai s'il a placé un point (le picker ne fait alors rien d'autre). */
  claim(clientX: number, clientY: number): boolean;
  /** Place un point par ses coordonnées (le chemin du clavier, et des tests). */
  setPoint(latitudeDeg: number, longitudeDeg: number): void;
  /** Un instantané de l'état, pour les tests et `?debug`. */
  snapshot(): {
    open: boolean;
    body: string | null;
    points: GeoPoint[];
    busy: boolean;
    result: MeasureOk | null;
    cursor: number | null;
  };
  /** Se prévient de l'ouverture et de la fermeture (le bouton de la fiche suit). */
  onOpenChange(listener: (open: boolean) => void): void;
  dispose(): void;
}

/** Une coordonnée d'écran au dixième de pixel, pour un attribut SVG : jamais un nombre affiché au visiteur. */
const px = (value: number): string => String(Math.round(value * 10) / 10);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, String(value));
  return node;
}

export async function setupSurfaceMeasure(
  deps: SurfaceMeasureDeps
): Promise<SurfaceMeasure> {
  const { api, camera, canvas } = deps;
  // Les phrases sont hors démarrage : `t()` rendrait les clés brutes sans elles.
  await loadDeferredMessages();

  let isOpen = false;
  let body: string | null = null;
  let points: GeoPoint[] = [];
  let result: MeasureOk | null = null;
  let chart: ChartModel | null = null;
  let errorText: string | null = null;
  let cursor: number | null = null;
  // Mesure en vol, identité du relief auquel elle appartient : `core/measureLifecycle` (testé) en est propriétaire.
  const life = createMeasureLifecycle();
  // Le titre et le crédit du relief qui a PRODUIT le résultat affiché, jamais ceux du relief courant.
  let provenance: { title: string; credit: string } | null = null;
  // L'attachement dont on écoute l'abandon : le moteur l'abandonne à chaque changement de relief.
  let watched: AbortSignal | null = null;
  let opener: HTMLElement | null = null;
  let lastPoll = 0;
  let sourceSeen = false;
  let disposed = false;
  const openListeners: Array<(open: boolean) => void> = [];
  const phoneQuery = window.matchMedia('(max-width: 768px)');

  const context = (): DisplayContext => ({
    t,
    locale: intlLocale(),
    units: getUnitSystem(),
  });

  // ---- la carte
  const card = el(
    'aside',
    'surface surface--info surface--inspector surface--measure'
  );
  card.id = 'surface-measure';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-labelledby', 'surface-measure-title');
  card.hidden = true;

  const header = el('header', 'bi-header');
  const heading = el('div', 'bi-heading');
  const title = el('h2', 'bi-name');
  title.id = 'surface-measure-title';
  const subtitle = el('p', 'bi-subtitle');
  heading.append(title, subtitle);
  const closeButton = el('button', 'bi-close surface-close');
  closeButton.type = 'button';
  closeButton.innerHTML =
    '<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  header.append(heading, closeButton);

  const content = el('div', 'surface-body sm-body');
  content.tabIndex = 0;
  content.setAttribute('role', 'group');
  content.setAttribute('aria-labelledby', 'surface-measure-title');

  const hint = el('p', 'wi-hint sm-hint');
  hint.setAttribute('role', 'status');
  const problem = el('p', 'wi-problem sm-problem');
  problem.setAttribute('role', 'status');
  problem.hidden = true;
  const approachButton = el(
    'button',
    'wi-button wi-button--primary sm-approach'
  );
  approachButton.type = 'button';
  approachButton.hidden = true;

  const pointsList = el('ul', 'sm-points');
  const pointA = el('li', 'sm-point');
  pointA.dataset['point'] = 'A';
  const pointB = el('li', 'sm-point');
  pointB.dataset['point'] = 'B';
  pointsList.append(pointA, pointB);

  const actions = el('div', 'sm-actions');
  const undoButton = el('button', 'wi-button');
  undoButton.type = 'button';
  const clearButton = el('button', 'wi-button');
  clearButton.type = 'button';
  const centerButton = el('button', 'wi-button');
  centerButton.type = 'button';
  actions.append(centerButton, undoButton, clearButton);

  const coords = el('details', 'sm-coords');
  const coordsSummary = el('summary');
  const form = el('form', 'wi-coords sm-form');
  form.noValidate = true;
  const inputs = (['A', 'B'] as const).flatMap((which) =>
    (['lat', 'lon'] as const).map((axis) => {
      const label = el('label', 'wi-field');
      const text = el('span');
      const input = el('input');
      input.type = 'number';
      input.inputMode = 'decimal';
      input.step = 'any';
      input.min = axis === 'lat' ? '-90' : '-180';
      input.max = axis === 'lat' ? '90' : '180';
      input.id = `surface-measure-${which}-${axis}`;
      label.append(text, input);
      form.append(label);
      return { which, axis, text, input };
    })
  );
  const applyButton = el('button', 'wi-button wi-button--primary sm-apply');
  applyButton.type = 'submit';
  form.append(applyButton);
  coords.append(coordsSummary, form);

  const busyLine = el('p', 'sm-busy');
  busyLine.setAttribute('role', 'status');
  busyLine.hidden = true;

  const results = el('div', 'sm-results');
  results.hidden = true;
  const rowsList = el('dl', 'sm-rows');
  const chartBox = el('div', 'sm-chart');
  chartBox.tabIndex = 0;
  chartBox.setAttribute('role', 'group');
  const readout = el('p', 'sm-readout');
  readout.setAttribute('role', 'status');
  const exaggeration = el('p', 'wi-note sm-exaggeration');
  const sections = el('div', 'sm-sections');
  const tableBox = el('details', 'sm-table');
  const tableSummary = el('summary');
  const table = el('table');
  tableBox.append(tableSummary, table);
  const sourceLine = el('p', 'wi-note sm-source');
  const creditLine = el('p', 'wi-note sm-credit');
  results.append(
    chartBox,
    readout,
    exaggeration,
    rowsList,
    sections,
    tableBox,
    sourceLine,
    creditLine
  );

  content.append(
    hint,
    approachButton,
    problem,
    pointsList,
    actions,
    coords,
    busyLine,
    results
  );
  card.append(header, content);
  document.body.append(card);

  // ---- le repère dans la scène : un seul <svg> 2D, jamais un objet de la scène
  const overlay = svg('svg', { class: 'sm-overlay', 'aria-hidden': 'true' });
  const lineMeasured = svg('path', { class: 'sm-line' });
  const lineGap = svg('path', { class: 'sm-line sm-line--gap' });
  const markerA = svg('g', { class: 'sm-pin', 'data-pin': 'A' });
  const markerB = svg('g', { class: 'sm-pin', 'data-pin': 'B' });
  const markerCursor = svg('circle', { class: 'sm-cursor', r: 4 });
  for (const [group, letter] of [
    [markerA, 'A'],
    [markerB, 'B'],
  ] as const) {
    group.append(svg('circle', { r: 7 }));
    const label = svg('text', { y: 3.5, 'text-anchor': 'middle' });
    label.textContent = letter;
    group.append(label);
  }
  overlay.append(lineGap, lineMeasured, markerCursor, markerA, markerB);
  overlay.style.display = 'none';
  document.body.append(overlay);

  const currentSource = (): HeightMeasureSource | null => {
    const found = deps.surface();
    return found && found.body === body ? found.source : null;
  };

  // ---- texte
  function renderStatic(): void {
    const ctx = context();
    title.textContent = t('measure.title');
    subtitle.hidden = true;
    closeButton.setAttribute('aria-label', t('surface.close'));
    approachButton.textContent = t('measure.approach');
    undoButton.textContent = t('measure.undo');
    clearButton.textContent = t('measure.clear');
    centerButton.textContent = t('inspect.center');
    coordsSummary.textContent = t('measure.coords');
    applyButton.textContent = t('measure.apply');
    for (const { which, axis, text } of inputs)
      text.textContent = `${t(which === 'A' ? 'measure.pointA' : 'measure.pointB')} · ${t(axis === 'lat' ? 'inspect.lat' : 'inspect.lon')}`;
    renderPoint(pointA, 'A', points[0], ctx);
    renderPoint(pointB, 'B', points[1], ctx);
    undoButton.disabled = points.length === 0;
    clearButton.disabled = points.length === 0;
  }

  function renderPoint(
    item: HTMLElement,
    which: 'A' | 'B',
    point: GeoPoint | undefined,
    ctx: DisplayContext
  ): void {
    item.replaceChildren();
    const name = el('span', 'sm-point-name');
    name.textContent = t(which === 'A' ? 'measure.pointA' : 'measure.pointB');
    const value = el('span', 'sm-point-value');
    value.textContent = point
      ? coordinateText(point.latitudeDeg, point.longitudeDeg, ctx)
      : '–';
    item.dataset['set'] = point ? 'true' : 'false';
    item.append(name, value);
  }

  function renderHint(): void {
    const source = currentSource();
    const none = !source;
    approachButton.hidden = !none;
    pointsList.hidden = none;
    actions.hidden = none;
    coords.hidden = none;
    if (none) {
      hint.textContent = t('measure.noSource');
      return;
    }
    hint.textContent =
      points.length === 0
        ? t('measure.hint.pickA')
        : points.length === 1
          ? t('measure.hint.pickB')
          : t('measure.hint.restart');
  }

  // ---- le profil
  function renderChart(): void {
    chartBox.replaceChildren();
    if (!result || !chart) return;
    const ctx = context();
    const model = chart;
    const { width, height } = CHART_FRAME;
    const root = svg('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'sm-chart-svg',
      role: 'img',
    });
    root.setAttribute(
      'aria-label',
      t('measure.chart.label', {
        distance: lengthText(result.distance.referenceKm, ctx),
      })
    );
    for (const tick of model.ticksM) {
      const y =
        CHART_FRAME.pad.top +
        (1 - (tick - model.yMinM) / (model.yMaxM - model.yMinM)) *
          (height - CHART_FRAME.pad.top - CHART_FRAME.pad.bottom);
      root.append(
        svg('line', {
          class: 'sm-grid',
          x1: CHART_FRAME.pad.left,
          x2: width - CHART_FRAME.pad.right,
          y1: y,
          y2: y,
        })
      );
      const label = svg('text', {
        class: 'sm-tick',
        x: CHART_FRAME.pad.left - 4,
        y: y + 3,
        'text-anchor': 'end',
      });
      label.textContent = heightText(tick, ctx);
      root.append(label);
    }
    for (const band of model.bands)
      root.append(
        svg('rect', {
          class: `sm-band sm-band--${band.kind}`,
          x: band.x0,
          y: CHART_FRAME.pad.top,
          width: Math.max(1, band.x1 - band.x0),
          height: height - CHART_FRAME.pad.top - CHART_FRAME.pad.bottom,
        })
      );
    for (const run of model.runs)
      root.append(svg('path', { class: 'sm-profile', d: run }));
    const edge = (x: number, letter: string, anchor: string): void => {
      const label = svg('text', {
        class: 'sm-tick sm-tick--end',
        x,
        y: height - 3,
        'text-anchor': anchor,
      });
      label.textContent = letter;
      root.append(label);
    };
    edge(CHART_FRAME.pad.left, 'A', 'start');
    edge(width - CHART_FRAME.pad.right, 'B', 'end');
    const line = svg('line', {
      class: 'sm-cursor-line',
      y1: CHART_FRAME.pad.top,
      y2: height - CHART_FRAME.pad.bottom,
    });
    const dot = svg('circle', { class: 'sm-cursor-dot', r: 3.5 });
    line.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    root.append(line, dot);
    chartBox.append(root);
    chartBox.dataset['line'] = '';
  }

  function placeCursorInChart(): void {
    const root = chartBox.querySelector('svg');
    const line = chartBox.querySelector<SVGLineElement>('.sm-cursor-line');
    const dot = chartBox.querySelector<SVGCircleElement>('.sm-cursor-dot');
    if (!root || !line || !dot || !chart || !result) return;
    if (cursor === null) {
      line.setAttribute('visibility', 'hidden');
      dot.setAttribute('visibility', 'hidden');
      readout.textContent = '';
      return;
    }
    const x = chart.xs[cursor]!;
    const y = chart.ys[cursor];
    line.setAttribute('x1', String(x));
    line.setAttribute('x2', String(x));
    line.setAttribute('visibility', 'visible');
    if (y === null || y === undefined) dot.setAttribute('visibility', 'hidden');
    else {
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('visibility', 'visible');
    }
    const sample = result.samples[cursor]!;
    const ctx = context();
    const where = coordinateText(sample.latitudeDeg, sample.longitudeDeg, ctx);
    readout.textContent =
      sample.heightM === null
        ? t('measure.chart.cursor.none', {
            distance: lengthText(sample.distanceKm, ctx),
            coords: where,
          })
        : t('measure.chart.cursor', {
            distance: lengthText(sample.distanceKm, ctx),
            height: heightText(sample.heightM, ctx),
            coords: where,
          });
  }

  function setCursor(index: number | null): void {
    cursor = index;
    placeCursorInChart();
  }

  function pointerToSample(event: PointerEvent): number | null {
    const root = chartBox.querySelector('svg');
    if (!root || !chart) return null;
    const rect = root.getBoundingClientRect();
    if (rect.width === 0) return null;
    return nearestSample(
      chart,
      ((event.clientX - rect.left) / rect.width) * CHART_FRAME.width
    );
  }

  chartBox.addEventListener('pointermove', (event) => {
    const index = pointerToSample(event);
    if (index !== null) setCursor(index);
  });
  chartBox.addEventListener('pointerdown', (event) => {
    const index = pointerToSample(event);
    if (index !== null) setCursor(index);
  });
  chartBox.addEventListener('keydown', (event) => {
    if (!result) return;
    const last = result.samples.length - 1;
    const step = event.shiftKey ? 10 : 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight')
      next = Math.min(last, (cursor ?? -1) + step);
    else if (event.key === 'ArrowLeft')
      next = Math.max(0, (cursor ?? last + 1) - step);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next === null) return;
    event.preventDefault();
    setCursor(next);
  });

  function renderResults(): void {
    results.hidden = !result;
    if (!result) return;
    const ctx = context();
    const text = describeMeasure(result, ctx);
    rowsList.replaceChildren(
      ...text.rows.flatMap((row) => {
        const dt = el('dt');
        dt.textContent = row.label;
        const dd = el('dd');
        dd.dataset['row'] = row.id;
        dd.dataset['available'] = String(row.available);
        const value = el('span', 'sm-value');
        value.textContent = row.value;
        dd.append(value);
        if (row.detail) {
          const detail = el('span', 'sm-detail');
          detail.textContent = row.detail;
          dd.append(detail);
        }
        return [dt, dd];
      })
    );
    chart = buildChart(result, CHART_FRAME);
    renderChart();
    placeCursorInChart();
    exaggeration.textContent = exaggerationText(chart.exaggeration, ctx) ?? '';
    exaggeration.hidden = exaggeration.textContent === '';
    chartBox.setAttribute(
      'aria-label',
      t('measure.chart.label', {
        distance: lengthText(result.distance.referenceKm, ctx),
      })
    );

    const block = (headingKey: string, lines: string[]): HTMLElement | null => {
      if (lines.length === 0) return null;
      const section = el('section', 'sm-section');
      const h = el('h3');
      h.textContent = t(headingKey);
      section.append(h);
      for (const line of lines) {
        const p = el('p');
        p.textContent = line;
        section.append(p);
      }
      return section;
    };
    sections.replaceChildren(
      ...[
        block('measure.section.resolution', text.resolution),
        block('measure.section.reference', text.reference),
        block('measure.section.limits', [...text.coverage, ...text.limits]),
      ].filter((node): node is HTMLElement => node !== null)
    );

    renderTable(result, ctx);
    sourceLine.textContent = provenance
      ? t('measure.source', { title: provenance.title })
      : '';
    creditLine.textContent = provenance
      ? t('measure.credit', { credit: provenance.credit })
      : '';
    sourceLine.hidden = !provenance;
    creditLine.hidden = !provenance;
  }

  function renderTable(measure: MeasureOk, ctx: DisplayContext): void {
    tableSummary.textContent = t('measure.table.summary');
    const head = el('thead');
    const headRow = el('tr');
    for (const key of ['distance', 'height', 'nature']) {
      const th = el('th');
      th.scope = 'col';
      th.textContent = t(`measure.table.${key}`);
      headRow.append(th);
    }
    head.append(headRow);
    const bodyRows = el('tbody');
    const count = measure.samples.length;
    const picks = new Set<number>();
    for (let k = 0; k < Math.min(TABLE_ROWS, count); k += 1)
      picks.add(Math.round((k * (count - 1)) / Math.max(1, TABLE_ROWS - 1)));
    for (const index of [...picks].sort((p, q) => p - q)) {
      const sample = measure.samples[index]!;
      const tr = el('tr');
      const cells = [
        lengthText(sample.distanceKm, ctx),
        sample.heightM === null ? '–' : heightText(sample.heightM, ctx),
        t(`measure.nature.${sample.kind}`),
      ];
      for (const cell of cells) {
        const td = el('td');
        td.textContent = cell;
        tr.append(td);
      }
      bodyRows.append(tr);
    }
    table.replaceChildren(head, bodyRows);
  }

  function render(): void {
    renderStatic();
    renderHint();
    busyLine.hidden = !life.busy;
    busyLine.textContent = life.busy ? t('measure.busy') : '';
    problem.hidden = errorText === null;
    problem.textContent = errorText ?? '';
    renderResults();
  }

  // ---- la mesure
  function invalidate(): void {
    life.invalidate();
  }

  function resetResult(): void {
    result = null;
    chart = null;
    cursor = null;
    errorText = null;
    provenance = null;
  }

  /** Le relief a changé : rien de ce qui venait de l'ancien ne reste (résultat, mesure en vol, provenance). */
  function dropForeignState(): void {
    resetResult();
    render();
  }

  /** Le moteur abandonne l'attachement à chaque changement de relief : on le sait AU MOMENT où il change. */
  const onAttachmentAborted = (): void => {
    // Au moment de l'abandon le moteur n'a pas encore posé le nouveau relief : relire à la fin de la pile.
    queueMicrotask(() => {
      if (disposed) return;
      if (life.sync(currentSource()?.attachment ?? null)) dropForeignState();
    });
  };

  function watch(signal: AbortSignal): void {
    if (watched === signal) return;
    watched?.removeEventListener('abort', onAttachmentAborted);
    watched = signal;
    signal.addEventListener('abort', onAttachmentAborted, { once: true });
  }

  async function measure(): Promise<void> {
    const source = currentSource();
    if (!source || points.length < 2) return;
    resetResult();
    watch(source.attachment);
    const pending = life.start(
      source,
      points[0]!,
      points[1]!,
      () => currentSource()?.attachment ?? null
    );
    render();
    const outcome = await pending;
    if (disposed || outcome.kind === 'superseded') return;
    if (outcome.kind === 'detached') {
      dropForeignState();
      return;
    }
    if (outcome.kind === 'failed') {
      errorText = t('measure.error.read');
    } else if (outcome.result.status === 'error') {
      errorText = t(`measure.error.${outcome.result.reason}`);
    } else {
      result = outcome.result;
      provenance = { title: source.title, credit: source.credit };
      const ctx = context();
      getAnnouncer().announce(
        t('measure.announce.result', {
          distance: lengthText(result.distance.referenceKm, ctx),
          delta:
            result.elevation.deltaM === null
              ? t('measure.unavailable')
              : heightText(result.elevation.deltaM, ctx),
        })
      );
    }
    render();
  }

  // ---- les points
  function setPoint(latitudeDeg: number, longitudeDeg: number): void {
    const lat = Math.max(-90, Math.min(90, latitudeDeg));
    const lon = ((((longitudeDeg + 180) % 360) + 360) % 360) - 180;
    const point = { latitudeDeg: lat, longitudeDeg: lon };
    invalidate();
    resetResult();
    points = points.length >= 2 ? [point] : [...points, point];
    syncInputs();
    getAnnouncer().announce(
      t('measure.announce.point', {
        which: points.length === 1 ? 'A' : 'B',
        coords: coordinateText(lat, lon, context()),
      })
    );
    render();
    if (points.length === 2) void measure();
  }

  function syncInputs(): void {
    for (const { which, axis, input } of inputs) {
      const point = points[which === 'A' ? 0 : 1];
      input.value = point
        ? String(
            Math.round(
              (axis === 'lat' ? point.latitudeDeg : point.longitudeDeg) * 1e4
            ) / 1e4
          )
        : '';
    }
  }

  function undo(): void {
    if (points.length === 0) return;
    invalidate();
    resetResult();
    points = points.slice(0, -1);
    syncInputs();
    render();
  }

  function clear(announce = true): void {
    invalidate();
    resetResult();
    points = [];
    syncInputs();
    render();
    if (announce) getAnnouncer().announce(t('measure.announce.cleared'));
  }

  // ---- la visée : le clic, ramené sur le sol affiché
  function sceneUnitsPerKm(
    object: NonNullable<ReturnType<typeof api.sceneSystem.getBody>>,
    source: HeightMeasureSource,
    center: THREE.Vector3
  ): number {
    const probe = object.surfacePointToWorld(0, 0);
    const kmThere = referenceRadiusKm(
      { latitudeDeg: 0, longitudeDeg: 0 },
      source.model.figure.radiiKm,
      source.model.figure.renderRadiusKm
    );
    return probe.sub(center).length() / kmThere;
  }

  function pickGround(ndcX: number, ndcY: number): GeoPoint | null {
    const object = body ? api.sceneSystem.getBody(body) : null;
    if (!object) return null;
    camera.updateMatrixWorld();
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const direction = new THREE.Vector3(ndcX, ndcY, 0.5)
      .unproject(camera)
      .sub(origin)
      .normalize();
    let hit = pickGeographic(origin, direction, object);
    const source = currentSource();
    if (!hit || !source) return hit;
    // Le sol affiché est AU-DESSUS (ou en dessous) de la sphère de référence : on recoupe le rayon avec la sphère
    // du sol lu sous le point déjà trouvé, trois fois (la convergence est immédiate, le relief est lisse à cette
    // échelle). Un point lu sur une tuile pas encore posée ne bouge pas.
    const reference = verticalReferenceOf(source.model);
    const center = bodyCenter(object);
    const unitsPerKm = sceneUnitsPerKm(object, source, center);
    for (let pass = 0; pass < 3; pass += 1) {
      const value = peekValueM(hit, source.model, source.peek);
      if (value === null) break;
      const next = raySphereHit(
        origin,
        direction,
        center,
        groundRadiusKm(reference, value) * unitsPerKm
      );
      if (!next) break;
      hit = object.worldPointToGeographic(next);
    }
    return hit;
  }

  function pickAt(ndcX: number, ndcY: number): GeoPoint | null {
    return pickGround(ndcX, ndcY);
  }

  function claim(clientX: number, clientY: number): boolean {
    if (!isOpen || !currentSource()) return false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const hit = pickAt(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    if (!hit) return false;
    setPoint(hit.latitudeDeg, hit.longitudeDeg);
    return true;
  }

  // ---- le tracé dans la scène, une transformation par image
  const scratch = new THREE.Vector3();
  const centerScratch = new THREE.Vector3();
  const cameraScratch = new THREE.Vector3();
  const pinScratch = new THREE.Vector3();

  function drawOverlay(): void {
    const object = body ? api.sceneSystem.getBody(body) : null;
    const source = currentSource();
    if (!isOpen || !object || !source || points.length === 0) {
      if (overlay.style.display !== 'none') overlay.style.display = 'none';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    overlay.style.display = '';
    const reference = verticalReferenceOf(source.model);
    centerScratch.copy(bodyCenter(object));
    camera.getWorldPosition(cameraScratch);
    const unitsPerKm = sceneUnitsPerKm(object, source, centerScratch);

    /** Écran du point posé au rayon du sol, ou `null` derrière le globe. */
    const project = (
      point: GeoPoint,
      radiusKm: number
    ): { x: number; y: number } | null => {
      object.surfacePointToWorld(
        point.latitudeDeg,
        point.longitudeDeg,
        scratch
      );
      scratch
        .sub(centerScratch)
        .normalize()
        .multiplyScalar(radiusKm * unitsPerKm);
      pinScratch.copy(scratch).add(centerScratch);
      if (!isFacingCamera(pinScratch, centerScratch, cameraScratch))
        return null;
      pinScratch.project(camera);
      if (pinScratch.z >= 1) return null;
      return {
        x: rect.left + (pinScratch.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-pinScratch.y * 0.5 + 0.5) * rect.height,
      };
    };

    const groundOf = (point: GeoPoint, known: number | null): number => {
      if (known !== null) return known;
      const value = peekValueM(point, source.model, source.peek);
      return value === null
        ? referenceRadiusKm(point, reference.radiiKm, reference.datumRadiusKm)
        : groundRadiusKm(reference, value);
    };

    const pin = (
      group: SVGGElement,
      point: GeoPoint | undefined,
      known: number | null
    ): void => {
      const at = point ? project(point, groundOf(point, known)) : null;
      group.style.display = at ? '' : 'none';
      if (at)
        group.setAttribute('transform', `translate(${px(at.x)} ${px(at.y)})`);
    };
    const first = result?.samples[0];
    const last = result?.samples[result.samples.length - 1];
    pin(markerA, points[0], first?.radiusKm ?? null);
    pin(markerB, points[1], last?.radiusKm ?? null);

    let measured = '';
    let gaps = '';
    if (result) {
      let previous: { x: number; y: number } | null = null;
      let previousKind = '';
      for (const sample of result.samples) {
        const point = {
          latitudeDeg: sample.latitudeDeg,
          longitudeDeg: sample.longitudeDeg,
        };
        const at = project(point, groundOf(point, sample.radiusKm));
        if (at && previous) {
          const segment = `M${px(previous.x)} ${px(previous.y)}L${px(at.x)} ${px(at.y)}`;
          if (sample.kind === 'measured' && previousKind === 'measured')
            measured += segment;
          else gaps += segment;
        }
        previous = at;
        previousKind = sample.kind;
      }
      if (cursor !== null) {
        const sample = result.samples[cursor]!;
        const point = {
          latitudeDeg: sample.latitudeDeg,
          longitudeDeg: sample.longitudeDeg,
        };
        const at = project(point, groundOf(point, sample.radiusKm));
        markerCursor.style.display = at ? '' : 'none';
        if (at) {
          markerCursor.setAttribute('cx', px(at.x));
          markerCursor.setAttribute('cy', px(at.y));
        }
      } else markerCursor.style.display = 'none';
    } else markerCursor.style.display = 'none';
    if (lineMeasured.getAttribute('d') !== measured)
      lineMeasured.setAttribute('d', measured);
    if (lineGap.getAttribute('d') !== gaps) lineGap.setAttribute('d', gaps);
  }

  // Une autre surface s'ouvre, ou tout se referme (Échap global, début d'une visite) : la carte cède. La fiche, elle,
  // reste compagne de la carte (c'est d'elle qu'on l'ouvre) : sa (ré)ouverture ne la ferme pas.
  const stopCoordinator =
    deps.coordinator?.onOpen((id) => {
      if (id !== 'body-info') close();
    }) ?? null;

  const stopFrame = api.animationSystem.onFrame(() => {
    if (disposed || !isOpen) return;
    drawOverlay();
    const now = performance.now();
    if (now - lastPoll < POLL_MS) return;
    lastPoll = now;
    // Un autre corps est choisi : la mesure n'a plus de sens, la carte se ferme.
    const selected = deps.getSelectedBody();
    if (selected !== body) {
      close();
      return;
    }
    // Un relief REMPLACÉ par un autre (sans jamais être absent) change l'identité d'attachement : ce que la carte
    // tient de l'ancien est abandonné, même si la présence, elle, n'a pas changé.
    const attachment = currentSource()?.attachment ?? null;
    if (life.sync(attachment)) dropForeignState();
    // Le relief est arrivé (ou reparti) depuis le dernier passage : le texte d'attente suit.
    const has = attachment !== null;
    if (has !== sourceSeen) {
      sourceSeen = has;
      if (!has) {
        invalidate();
        resetResult();
      }
      render();
    }
  });

  // ---- ouverture et fermeture
  function setOpen(next: boolean): void {
    if (disposed || next === isOpen) return;
    isOpen = next;
    document.body.classList.toggle('sm-armed', next);
    if (next) {
      opener =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
          ? document.activeElement
          : null;
      // Une seule visée à la fois : l'inspecteur météo, qui prendrait le clic en premier, est éteint.
      const inspect = document.getElementById('weather-inspect-toggle');
      if (inspect?.getAttribute('aria-pressed') === 'true') inspect.click();
      // Sur téléphone la fiche ouverte couvre le globe qu'on veut viser : on la replie, comme le panneau météo
      // l'est pour l'inspecteur. Le visiteur la rouvre par sa bascule.
      if (window.matchMedia('(max-width: 640px)').matches) {
        const toggle = document.querySelector<HTMLButtonElement>(
          '#body-info .bi-toggle'
        );
        if (toggle?.getAttribute('aria-expanded') === 'true') toggle.click();
      }
      card.hidden = false;
      sourceSeen = currentSource() !== null;
      render();
      syncSurfaceFocus(true, card, opener);
    } else {
      invalidate();
      resetResult();
      points = [];
      syncInputs();
      card.hidden = true;
      overlay.style.display = 'none';
      syncSurfaceFocus(false, card, opener);
      opener = null;
      body = null;
    }
    for (const listener of openListeners) listener(isOpen);
  }

  function open(name: string): void {
    if (disposed) return;
    // Demandée depuis le journal, arrivée après le retour au journal : la carte ne passe pas par-dessus.
    if (document.querySelector('#mission-journal:not([hidden])')) return;
    if (isOpen && body !== name) {
      // Un autre corps : on repart de zéro.
      invalidate();
      resetResult();
      points = [];
      syncInputs();
    }
    body = name;
    setOpen(true);
    render();
  }

  function close(): void {
    setOpen(false);
  }

  closeButton.addEventListener('click', close);
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  });
  undoButton.addEventListener('click', undo);
  clearButton.addEventListener('click', () => clear());
  approachButton.addEventListener('click', () => {
    if (!body) return;
    // Re-sélectionner le corps déjà choisi ne rapproche pas la caméra : le bouton restait sans effet.
    if (deps.getSelectedBody() === body)
      api.cameraSystem.viewAtRadii(body, APPROACH_RADII);
    else deps.approach(body);
  });
  centerButton.addEventListener('click', () => {
    const hit = pickAt(0, 0);
    if (!hit) {
      errorText = t('inspect.offGlobe');
      render();
      return;
    }
    setPoint(hit.latitudeDeg, hit.longitudeDeg);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const read = (which: 'A' | 'B', axis: 'lat' | 'lon'): number | null => {
      const field = inputs.find((i) => i.which === which && i.axis === axis)!;
      const raw = field.input.value.replace(/\s/g, '').replace(',', '.');
      if (raw === '') return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    };
    const [aLat, aLon, bLat, bLon] = [
      read('A', 'lat'),
      read('A', 'lon'),
      read('B', 'lat'),
      read('B', 'lon'),
    ];
    const valid = (lat: number | null, lon: number | null): boolean =>
      lat !== null &&
      lon !== null &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180;
    if (!valid(aLat, aLon) || !valid(bLat, bLon)) {
      errorText = t('inspect.badCoords');
      render();
      return;
    }
    invalidate();
    resetResult();
    points = [
      { latitudeDeg: aLat!, longitudeDeg: aLon! },
      { latitudeDeg: bLat!, longitudeDeg: bLon! },
    ];
    render();
    void measure();
  });

  // Une visée à la fois, dans l'autre sens : l'inspecteur météo qui s'arme ferme la mesure.
  const classWatcher = new MutationObserver(() => {
    if (isOpen && document.body.classList.contains('wi-armed')) close();
  });
  classWatcher.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });

  const stopLocale = onLocaleChange(() => {
    void loadDeferredMessages().then(() => {
      if (!disposed && isOpen) render();
    });
  });
  const stopUnits = onUnitSystemChange(() => {
    if (isOpen) render();
  });
  const onPhone = (): void => {
    card.classList.toggle('is-phone', phoneQuery.matches);
  };
  onPhone();
  phoneQuery.addEventListener('change', onPhone);

  return {
    open,
    close,
    isOpen: () => isOpen,
    claim,
    setPoint,
    snapshot: () => ({
      open: isOpen,
      body,
      points: points.map((point) => ({ ...point })),
      busy: life.busy,
      result,
      cursor,
    }),
    onOpenChange: (listener) => {
      openListeners.push(listener);
    },
    dispose() {
      if (disposed) return;
      close();
      disposed = true;
      invalidate();
      watched?.removeEventListener('abort', onAttachmentAborted);
      watched = null;
      stopFrame();
      stopCoordinator?.();
      stopLocale();
      stopUnits();
      classWatcher.disconnect();
      phoneQuery.removeEventListener('change', onPhone);
      openListeners.length = 0;
      card.remove();
      overlay.remove();
    },
  };
}
