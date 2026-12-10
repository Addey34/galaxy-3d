/**
 * LES DEUX SCHÉMAS DE L'EXPLORATEUR D'ATMOSPHÈRE (GAL-ATMOSPHERE-SCIENCE-002) : le profil d'un monde et la comparaison de deux
 * mondes à pression égale. Du SVG posé à la main, pas de scène Three.js : tout est un dessin de nombres que
 * `core/atmosphereChart` a déjà calculés (échelles, graduations, tracés allégés).
 *
 * Ce que ces schémas NE font jamais : lire une valeur dans le tracé. La sélection se lit toujours dans la série
 * (`core/atmosphereExplorer`) ; le dessin n'est qu'une image de ses échantillons, allégée pour l'écran.
 *
 * Le profil d'un monde est un schéma de TROIS pièces qui partagent l'axe vertical : la colonne (hauteur = axe, couleur =
 * température mesurée, largeur sans sens), la courbe de température, et l'autre grandeur (la pression quand l'axe est
 * l'altitude, l'altitude quand l'axe est la pression). Le texte qui dit « schéma » est écrit par l'appelant, sous la figure.
 */
import {
  axisTicks,
  linePath,
  logSubTicks,
  makeScale,
  niceLinearTicks,
  rampColor,
  temperatureFraction,
  type PlotPoint,
  type Scale,
} from '@/core/atmosphereChart';
import {
  nearestByAxis,
  type Series,
  type SeriesPoint,
  type VerticalAxis,
} from '@/core/atmosphereExplorer';
import { superscript } from '@/core/numberText';
import { convertDistanceKm, convertPressureBar } from '@/core/units';
import { t } from '@/i18n';
import { num } from './atmosphereFormat';
import { svgEl } from './labShared';

const W = 340;
const H = 300;
const TOP = 16;
const BOTTOM = 258;
const COLUMN = { x: 52, width: 14 } as const;
const PLOT_T = [88, 196] as const;
const PLOT_O = [226, 334] as const;
const MINUS = '−';

function put<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  tag: K,
  attrs: Record<string, string | number> = {},
  className?: string
): SVGElementTagNameMap[K] {
  const node = svgEl(tag, attrs);
  if (className) node.setAttribute('class', className);
  parent.append(node);
  return node;
}

function label(
  parent: Element,
  x: number,
  y: number,
  text: string,
  anchor: 'start' | 'middle' | 'end' = 'middle',
  className = 'lab-atmo-text'
): SVGTextElement {
  const node = put(parent, 'text', { x, y, 'text-anchor': anchor }, className);
  node.textContent = text;
  return node;
}

/** Une graduation de pression, en unité affichée : un nombre simple, ou une puissance de dix hors de 0,01 à 1 000. */
export function pressureTickLabel(shown: number): string {
  if (shown >= 0.01 && shown < 10_000)
    return num(shown, shown < 1 ? 3 : shown < 10 ? 1 : 0);
  return `10${superscript(Math.round(Math.log10(shown)))}`;
}

/** Une graduation signée (altitude, température) avec le vrai signe moins. */
function signedTick(value: number): string {
  const rounded =
    Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return (
    (rounded < 0 ? MINUS : '') +
    num(Math.abs(rounded), Math.abs(rounded) < 10 ? 1 : 0)
  );
}

/** Les points consécutifs d'un même segment, pour que les courbes soient INTERROMPUES là où le profil n'a rien. */
function runsOf(points: readonly SeriesPoint[]): SeriesPoint[][] {
  const runs: SeriesPoint[][] = [];
  for (const point of points) {
    const run = runs.at(-1);
    if (run && (run[0] as SeriesPoint).run === point.run) run.push(point);
    else runs.push([point]);
  }
  return runs;
}

const runClass = (run: readonly SeriesPoint[]): string =>
  (run[0] as SeriesPoint).nature === 'fitted'
    ? 'lab-atmo-line lab-atmo-line--fitted'
    : 'lab-atmo-line';

export interface ProfileChartOptions {
  readonly series: Series;
  readonly axis: VerticalAxis;
  /** Le premier échantillon montré (0, ou le début de la partie basse). */
  readonly fromIndex: number;
  /** Un identifiant propre à cette instance, pour les `id` de dégradés et de motifs. */
  readonly uid: string;
  readonly ariaLabel: string;
}

export interface ProfileChart {
  readonly svg: SVGSVGElement;
  setSelected(index: number): void;
  /** L'échantillon le plus proche d'une hauteur d'écran, ou `null` hors de la zone de tracé. */
  indexAtClientY(clientY: number): number | null;
}

export function drawProfileChart(options: ProfileChartOptions): ProfileChart {
  const { series, axis, fromIndex, uid } = options;
  const points = series.points.slice(fromIndex);
  const first = points[0] as SeriesPoint;
  const last = points.at(-1) as SeriesPoint;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'lab-atmo-svg',
    role: 'img',
    'aria-label': options.ariaLabel,
    focusable: 'false',
  });

  // ── les échelles
  const altitudeFactor = convertDistanceKm(1).value;
  const pressureUnit = convertPressureBar(1);
  const vertical: Scale =
    axis === 'altitude'
      ? makeScale([first.altitudeKm, last.altitudeKm], [TOP, BOTTOM])
      : makeScale([first.pressureBar, last.pressureBar], [TOP, BOTTOM], true);
  const yOf = (p: SeriesPoint): number =>
    vertical.toPx(axis === 'altitude' ? p.altitudeKm : p.pressureBar);
  const temperatures = points.map((p) => p.temperatureK);
  const tMin = Math.min(...temperatures);
  const tMax = Math.max(...temperatures);
  const pad = (tMax - tMin) * 0.04 || 1;
  const xTemperature = makeScale([tMin - pad, tMax + pad], PLOT_T);
  const altitudes = points.map((p) => p.altitudeKm);
  const xOther: Scale =
    axis === 'altitude'
      ? makeScale([first.pressureBar, last.pressureBar], PLOT_O, true)
      : makeScale([Math.min(...altitudes), Math.max(...altitudes)], PLOT_O);
  const otherValue = (p: SeriesPoint): number =>
    axis === 'altitude' ? p.pressureBar : p.altitudeKm;

  // ── les définitions : motif hachuré des intervalles sans échantillon, dégradé de chaque segment
  const defs = put(svg, 'defs');
  const hatch = put(defs, 'pattern', {
    id: `${uid}-hatch`,
    width: 5,
    height: 5,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  put(hatch, 'line', { x1: 0, y1: 0, x2: 0, y2: 5 }, 'lab-atmo-hatch-line');

  // ── le fond, les graduations
  const grid = put(svg, 'g', {}, 'lab-atmo-grid');
  const frame = (x0: number, x1: number): void => {
    put(
      svg,
      'rect',
      { x: x0, y: TOP, width: x1 - x0, height: BOTTOM - TOP },
      'lab-atmo-plot'
    );
  };
  frame(PLOT_T[0], PLOT_T[1]);
  frame(PLOT_O[0], PLOT_O[1]);

  const yTicks = axisTicks(
    vertical.domain,
    vertical.log,
    axis === 'altitude' ? altitudeFactor : pressureUnit.value,
    6
  );
  for (const tick of yTicks) {
    const y = vertical.toPx(tick);
    put(
      grid,
      'line',
      { x1: PLOT_T[0], y1: y, x2: PLOT_O[1], y2: y },
      'lab-atmo-gridline'
    );
    const shown =
      tick * (axis === 'altitude' ? altitudeFactor : pressureUnit.value);
    label(
      svg,
      COLUMN.x - 5,
      y + 3,
      axis === 'altitude' ? signedTick(shown) : pressureTickLabel(shown),
      'end'
    );
  }
  for (const tick of niceLinearTicks(tMin, tMax, 2)) {
    const x = xTemperature.toPx(tick);
    put(
      grid,
      'line',
      { x1: x, y1: TOP, x2: x, y2: BOTTOM },
      'lab-atmo-gridline'
    );
    label(svg, x, BOTTOM + 11, signedTick(tick));
  }
  const otherFactor = axis === 'altitude' ? pressureUnit.value : altitudeFactor;
  const otherTicks = axisTicks(xOther.domain, xOther.log, otherFactor, 2);
  for (const tick of otherTicks) {
    const x = xOther.toPx(tick);
    put(
      grid,
      'line',
      { x1: x, y1: TOP, x2: x, y2: BOTTOM },
      'lab-atmo-gridline'
    );
    const shown = tick * otherFactor;
    label(
      svg,
      x,
      BOTTOM + 11,
      axis === 'altitude' ? pressureTickLabel(shown) : signedTick(shown)
    );
  }
  // les titres des axes : l'unité y est, la grandeur aussi
  label(
    svg,
    2,
    10,
    axis === 'altitude'
      ? `${t('lab.a.axis.altitude')} (${convertDistanceKm(1).unit})`
      : `${t('bi.atmosphere.pressure')} (${pressureUnit.unit})`,
    'start',
    'lab-atmo-text lab-atmo-text--title'
  );
  label(
    svg,
    (PLOT_T[0] + PLOT_T[1]) / 2,
    BOTTOM + 25,
    `${t('bi.atmosphere.temperature')} (K)`
  );
  label(
    svg,
    (PLOT_O[0] + PLOT_O[1]) / 2,
    BOTTOM + 25,
    axis === 'altitude'
      ? `${t('bi.atmosphere.pressure')} (${pressureUnit.unit})`
      : `${t('lab.a.axis.altitude')} (${convertDistanceKm(1).unit})`
  );

  // ── les intervalles sans échantillon : bande hachurée, jamais comblée
  for (const gap of series.gaps) {
    if (gap.toIndex <= fromIndex) continue;
    const upper = yOf(series.points[gap.fromIndex] as SeriesPoint);
    const lower = yOf(series.points[gap.toIndex] as SeriesPoint);
    const height = Math.max(3, lower - upper);
    put(
      svg,
      'rect',
      {
        x: COLUMN.x,
        y: upper,
        width: PLOT_O[1] - COLUMN.x,
        height,
        fill: `url(#${uid}-hatch)`,
      },
      'lab-atmo-gap'
    );
  }

  // ── la colonne : un dégradé par segment, la température en couleur
  const runs = runsOf(points);
  runs.forEach((run, runIndex) => {
    const top = yOf(run[0] as SeriesPoint);
    const bottom = yOf(run.at(-1) as SeriesPoint);
    const height = Math.max(bottom - top, 1);
    const id = `${uid}-grad-${runIndex}`;
    const gradient = put(defs, 'linearGradient', {
      id,
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: top,
      x2: 0,
      y2: top + height,
    });
    const stride = Math.max(1, Math.ceil(run.length / 120));
    for (let i = 0; i < run.length; i += stride) {
      const p = run[i] as SeriesPoint;
      put(gradient, 'stop', {
        offset: Math.min(1, Math.max(0, (yOf(p) - top) / height)),
        'stop-color': rampColor(
          temperatureFraction(
            p.temperatureK,
            series.minTemperatureK,
            series.maxTemperatureK
          )
        ),
      });
    }
    const end = run.at(-1) as SeriesPoint;
    put(gradient, 'stop', {
      offset: 1,
      'stop-color': rampColor(
        temperatureFraction(
          end.temperatureK,
          series.minTemperatureK,
          series.maxTemperatureK
        )
      ),
    });
    put(
      svg,
      'rect',
      { x: COLUMN.x, y: top, width: COLUMN.width, height, fill: `url(#${id})` },
      'lab-atmo-column'
    );
  });
  put(
    svg,
    'rect',
    { x: COLUMN.x, y: TOP, width: COLUMN.width, height: BOTTOM - TOP },
    'lab-atmo-column-frame'
  );

  // ── la référence verticale : le niveau de 1 bar (Jupiter) ou le sol (Titan)
  if (series.reference === 'surface') {
    put(
      svg,
      'rect',
      {
        x: COLUMN.x - 2,
        y: BOTTOM,
        width: PLOT_O[1] - COLUMN.x + 2,
        height: 5,
      },
      'lab-atmo-ground'
    );
    label(
      svg,
      PLOT_O[0] + 3,
      BOTTOM - 4,
      t('lab.a.refLine.ground'),
      'start',
      'lab-atmo-text lab-atmo-text--ref'
    );
  } else {
    const yRef = axis === 'altitude' ? vertical.toPx(0) : vertical.toPx(1);
    if (yRef > TOP && yRef < BOTTOM) {
      put(
        svg,
        'line',
        { x1: COLUMN.x - 2, y1: yRef, x2: PLOT_O[1], y2: yRef },
        'lab-atmo-ref'
      );
      label(
        svg,
        PLOT_T[0] + 2,
        yRef + 10,
        t('lab.a.refLine.bar1'),
        'start',
        'lab-atmo-text lab-atmo-text--ref'
      );
    }
  }

  // ── les courbes : un tracé par segment, interrompu entre eux
  const curves = put(svg, 'g', {}, 'lab-atmo-curves');
  for (const run of runs) {
    const toTemperature: PlotPoint[] = run.map((p) => ({
      x: xTemperature.toPx(p.temperatureK),
      y: yOf(p),
    }));
    const toOther: PlotPoint[] = run.map((p) => ({
      x: xOther.toPx(otherValue(p)),
      y: yOf(p),
    }));
    put(curves, 'path', { d: linePath(toTemperature) }, runClass(run));
    put(curves, 'path', { d: linePath(toOther) }, runClass(run));
  }
  // le point de surface (Titan) : un losange, dessiné à part des courbes
  if (last.nature === 'surface') {
    const diamond = (cx: number, cy: number): void => {
      put(
        curves,
        'polygon',
        {
          points: `${cx},${cy - 4.5} ${cx + 4.5},${cy} ${cx},${cy + 4.5} ${cx - 4.5},${cy}`,
        },
        'lab-atmo-surface-mark'
      );
    };
    diamond(xTemperature.toPx(last.temperatureK), yOf(last));
    diamond(xOther.toPx(otherValue(last)), yOf(last));
  }

  // ── la sélection
  const selection = put(svg, 'g', {}, 'lab-atmo-selection');
  selection.setAttribute('visibility', 'hidden');
  const selLine = put(
    selection,
    'line',
    { x1: COLUMN.x - 3, x2: PLOT_O[1] },
    'lab-atmo-sel-line'
  );
  const selColumn = put(
    selection,
    'rect',
    { x: COLUMN.x - 3, width: COLUMN.width + 6, height: 3 },
    'lab-atmo-sel-column'
  );
  const selDotT = put(selection, 'circle', { r: 4 }, 'lab-atmo-sel-dot');
  const selDotO = put(selection, 'circle', { r: 4 }, 'lab-atmo-sel-dot');

  put(
    svg,
    'rect',
    { x: COLUMN.x, y: TOP, width: PLOT_O[1] - COLUMN.x, height: BOTTOM - TOP },
    'lab-atmo-hit'
  );

  return {
    svg,
    setSelected(index) {
      const point = series.points[index];
      if (!point || index < fromIndex) {
        selection.setAttribute('visibility', 'hidden');
        return;
      }
      selection.setAttribute('visibility', 'visible');
      const y = yOf(point);
      selLine.setAttribute('y1', String(y));
      selLine.setAttribute('y2', String(y));
      selColumn.setAttribute('y', String(y - 1.5));
      selDotT.setAttribute('cx', String(xTemperature.toPx(point.temperatureK)));
      selDotT.setAttribute('cy', String(y));
      selDotO.setAttribute('cx', String(xOther.toPx(otherValue(point))));
      selDotO.setAttribute('cy', String(y));
    },
    indexAtClientY(clientY) {
      const box = svg.getBoundingClientRect();
      if (box.height === 0) return null;
      const y = Math.min(
        BOTTOM,
        Math.max(TOP, ((clientY - box.top) * H) / box.height)
      );
      const value = vertical.fromPx(y);
      return nearestByAxis(
        series,
        axis,
        axis === 'pressure' ? Math.log10(value) : value,
        fromIndex
      );
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// La comparaison à pression égale
// ---------------------------------------------------------------------------------------------------------------------

export interface CompareChartOptions {
  readonly first: Series;
  readonly second: Series;
  readonly firstName: string;
  readonly secondName: string;
  /** La pression que les deux profils couvrent : l'axe vertical, rien d'autre. */
  readonly range: readonly [number, number];
  readonly ariaLabel: string;
}

export interface CompareChart {
  readonly svg: SVGSVGElement;
  /** Pose la pression choisie et les échantillons lus (`null` : le profil n'a rien à cette pression). */
  set(bar: number, firstIndex: number | null, secondIndex: number | null): void;
  pressureAtClientY(clientY: number): number | null;
}

export function drawCompareChart(options: CompareChartOptions): CompareChart {
  const { first, second, range } = options;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'lab-atmo-svg',
    role: 'img',
    'aria-label': options.ariaLabel,
    focusable: 'false',
  });
  const X0 = 56;
  const X1 = 330;
  const pressureUnit = convertPressureBar(1);
  const inRange = (s: Series): SeriesPoint[] =>
    s.points.filter(
      (p) => p.pressureBar >= range[0] && p.pressureBar <= range[1]
    );
  const all = [...inRange(first), ...inRange(second)];
  const tMin = Math.min(...all.map((p) => p.temperatureK));
  const tMax = Math.max(...all.map((p) => p.temperatureK));
  const vertical = makeScale([range[0], range[1]], [TOP, BOTTOM], true);
  const xTemperature = makeScale([tMin * 0.92, tMax * 1.08], [X0, X1], true);

  put(
    svg,
    'rect',
    { x: X0, y: TOP, width: X1 - X0, height: BOTTOM - TOP },
    'lab-atmo-plot'
  );
  const grid = put(svg, 'g', {}, 'lab-atmo-grid');
  for (const tick of axisTicks(vertical.domain, true, pressureUnit.value)) {
    const y = vertical.toPx(tick);
    put(grid, 'line', { x1: X0, y1: y, x2: X1, y2: y }, 'lab-atmo-gridline');
    label(
      svg,
      X0 - 5,
      y + 3,
      pressureTickLabel(tick * pressureUnit.value),
      'end'
    );
  }
  for (const tick of logSubTicks(tMin, tMax)) {
    const x = xTemperature.toPx(tick);
    put(
      grid,
      'line',
      { x1: x, y1: TOP, x2: x, y2: BOTTOM },
      'lab-atmo-gridline'
    );
    label(svg, x, BOTTOM + 11, num(tick));
  }
  label(
    svg,
    2,
    10,
    `${t('bi.atmosphere.pressure')} (${pressureUnit.unit})`,
    'start',
    'lab-atmo-text lab-atmo-text--title'
  );
  label(
    svg,
    (X0 + X1) / 2,
    BOTTOM + 25,
    `${t('bi.atmosphere.temperature')} (K)`
  );

  const curves = put(svg, 'g', {}, 'lab-atmo-curves');
  const draw = (series: Series, className: string, name: string): void => {
    const visible = inRange(series);
    for (const run of runsOf(visible)) {
      const pts = run.map((p) => ({
        x: xTemperature.toPx(p.temperatureK),
        y: vertical.toPx(p.pressureBar),
      }));
      put(
        curves,
        'path',
        { d: linePath(pts) },
        `${className} ${(run[0] as SeriesPoint).nature === 'fitted' ? 'lab-atmo-line--fitted' : ''}`.trim()
      );
    }
    // Le nom du monde sur sa courbe : la couleur ne porte jamais seule l'identité.
    const mid = visible[Math.floor(visible.length * 0.55)] as SeriesPoint;
    const x = xTemperature.toPx(mid.temperatureK);
    label(
      svg,
      x + (className.includes('--a') ? 8 : -8),
      vertical.toPx(mid.pressureBar),
      name,
      className.includes('--a') ? 'start' : 'end',
      `lab-atmo-text lab-atmo-text--name ${className.includes('--a') ? 'lab-atmo-text--a' : 'lab-atmo-text--b'}`
    );
  };
  draw(first, 'lab-atmo-line lab-atmo-line--a', options.firstName);
  draw(second, 'lab-atmo-line lab-atmo-line--b', options.secondName);

  const selection = put(svg, 'g', {}, 'lab-atmo-selection');
  selection.setAttribute('visibility', 'hidden');
  const selLine = put(
    selection,
    'line',
    { x1: X0, x2: X1 },
    'lab-atmo-sel-line'
  );
  const markA = put(
    selection,
    'circle',
    { r: 4.5 },
    'lab-atmo-mark lab-atmo-mark--a'
  );
  const markB = put(
    selection,
    'rect',
    { width: 8, height: 8 },
    'lab-atmo-mark lab-atmo-mark--b'
  );
  put(
    svg,
    'rect',
    { x: X0, y: TOP, width: X1 - X0, height: BOTTOM - TOP },
    'lab-atmo-hit'
  );

  const place = (
    mark: SVGElement,
    series: Series,
    index: number | null,
    square: boolean
  ): void => {
    if (index === null) {
      mark.setAttribute('visibility', 'hidden');
      return;
    }
    const p = series.points[index] as SeriesPoint;
    const x = xTemperature.toPx(p.temperatureK);
    const y = vertical.toPx(p.pressureBar);
    mark.setAttribute('visibility', 'visible');
    if (square) {
      mark.setAttribute('x', String(x - 4));
      mark.setAttribute('y', String(y - 4));
    } else {
      mark.setAttribute('cx', String(x));
      mark.setAttribute('cy', String(y));
    }
  };

  return {
    svg,
    set(bar, firstIndex, secondIndex) {
      selection.setAttribute('visibility', 'visible');
      const y = vertical.toPx(Math.min(range[1], Math.max(range[0], bar)));
      selLine.setAttribute('y1', String(y));
      selLine.setAttribute('y2', String(y));
      place(markA, first, firstIndex, false);
      place(markB, second, secondIndex, true);
    },
    pressureAtClientY(clientY) {
      const box = svg.getBoundingClientRect();
      if (box.height === 0) return null;
      const y = Math.min(
        BOTTOM,
        Math.max(TOP, ((clientY - box.top) * H) / box.height)
      );
      return vertical.fromPx(y);
    },
  };
}
