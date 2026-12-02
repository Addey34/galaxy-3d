/**
 * EXPÉRIENCE « ÉCHELLES » (GAL-SCIENCE-LAB-001) : l'état interactif et la présentation. Le calcul est dans
 * `core/labScaleModel` (testé), les composants dans `ui/labShared`.
 *
 * Trois lectures du même jeu de mondes : leur TAILLE à une échelle commune (aucun monde n'est agrandi :
 * pour retrouver un petit monde on ZOOME, ce qui change l'échelle de tous), leurs RAPPORTS (diamètre
 * toujours, volume quand le rayon publié le permet), leurs DISTANCES et le temps que la lumière met à les
 * franchir. Une distance qui dépend d'une date est écrite avec cette date et la source de la position.
 *
 * Rien n'est animé ici, et rien n'écrit dans la scène : la date et les positions sont LUES.
 */
import { formatDateText } from '@/core/dateText';
import { labFact, radiusConventionOf, type LabResult } from '@/core/labFacts';
import {
  AU_KM,
  commonScale,
  diameterRatio,
  distanceAU,
  drawBodies,
  lightTimeSeconds,
  linearPosition,
  logPosition,
  niceLength,
  volumeRatio,
  volumeRatioJustified,
  zoomedScale,
  type Vec3,
} from '@/core/labScaleModel';
import type { PositionSource } from '@/core/positionProvenance';
import { convertDistanceKm, convertHeightKm } from '@/core/units';
import { getLocale, intlLocale, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import { bodyDisplayName } from '@/i18n/bodyText';
import { bodyAccentColor } from './bodyAccent';
import {
  assumptions,
  el,
  figure,
  formatDistanceValue,
  formatLightTime,
  formatSignificant,
  showInSceneButton,
  svgEl,
  withUnit,
  type LabContext,
  type LabExperimentModule,
  type LabInstance,
} from './labShared';

const STAGE_WIDTH = 600;
const STAGE_HEIGHT = 210;
const CENTER_Y = 92;
const FRAME_RADIUS = 84;
const GAP = 14;
const FIT_WIDTH = STAGE_WIDTH - 40;
const FOCUS_RADIUS_PX = 34;
const SCALE_BAR_PX = 110;

const AXIS_WIDTH = 520;
const AXIS_LEFT = 70;
const ROW_HEIGHT = 24;

type Axis = 'linear' | 'log';
type Zoom = 'fit' | string;

interface Sample {
  readonly name: string;
  readonly radius: LabResult;
  readonly radiusKm: number;
}

interface Snapshot {
  readonly date: Date;
  readonly positions: ReadonlyMap<string, Vec3 | null>;
  readonly sources: ReadonlyMap<string, PositionSource | null>;
}

function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

function mount(
  host: HTMLElement,
  ctx: LabContext,
  initialBodies: readonly string[]
): LabInstance {
  let bodies = [...initialBodies];
  let reference = bodies[0] ?? 'earth';
  let zoom: Zoom = 'fit';
  let axis: Axis = 'linear';
  let snapshot: Snapshot | null = null;

  const root = el('div', 'lab-scale');

  // ── commandes ──
  const controls = el('div', 'lab-controls');
  const refLabel = el('label', 'lab-control');
  const refCaption = el('span', 'lab-control-label');
  const refSelect = el('select', 'lab-select');
  refLabel.append(refCaption, refSelect);
  const zoomLabel = el('label', 'lab-control');
  const zoomCaption = el('span', 'lab-control-label');
  const zoomSelect = el('select', 'lab-select');
  zoomLabel.append(zoomCaption, zoomSelect);
  controls.append(refLabel, zoomLabel);

  const stage = svgEl('svg', {
    viewBox: `0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`,
    class: 'lab-stage',
    role: 'img',
  });
  const sameScale = el('p', 'lab-note');
  const offFrameList = el('ul', 'lab-offframe');
  const cards = el('div', 'lab-cards');

  const distanceHeading = el('h3', 'lab-heading');
  const axisControl = el('fieldset', 'lab-radio');
  const axisLegend = el('legend');
  axisControl.append(axisLegend);
  const axisButtons = new Map<Axis, HTMLInputElement>();
  const axisTexts = new Map<Axis, HTMLElement>();
  for (const value of ['linear', 'log'] as const) {
    const label = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = `lab-axis-${Math.random().toString(36).slice(2, 7)}`;
    input.value = value;
    const text = el('span');
    label.append(input, text);
    axisControl.append(label);
    axisButtons.set(value, input);
    axisTexts.set(value, text);
    input.addEventListener('change', () => {
      if (!input.checked) return;
      axis = value;
      drawDistances();
    });
  }
  const dateLine = el('p', 'lab-note');
  const refreshButton = el('button', 'lab-button');
  refreshButton.type = 'button';
  const axisChart = svgEl('svg', { class: 'lab-axis', role: 'img' });
  const axisBadge = el('p', 'lab-badge');
  const distanceList = el('ul', 'lab-distances');
  const moonNote = el('p', 'lab-note');
  const notes = el('div', 'lab-notes');

  root.append(
    controls,
    stage,
    sameScale,
    offFrameList,
    cards,
    distanceHeading,
    dateLine,
    refreshButton,
    axisControl,
    axisChart,
    axisBadge,
    distanceList,
    moonNote,
    notes
  );
  host.append(root);

  const samples = (): Sample[] =>
    bodies.flatMap((name) => {
      const cfg = ctx.config(name);
      if (!cfg) return [];
      const radius = labFact(cfg, 'radiusKm');
      return radius.ok
        ? [{ name, radius, radiusKm: radius.quantity.value }]
        : [];
    });

  const readSnapshot = (): Snapshot => {
    // Lu en un seul passage : la date et les positions sont celles du MÊME instant de la scène.
    const date = new Date(ctx.om.simulationDate.getTime());
    const positions = new Map<string, Vec3 | null>();
    const sources = new Map<string, PositionSource | null>();
    for (const name of [...bodies, 'earth']) {
      if (positions.has(name)) continue;
      const cfg = ctx.config(name);
      if (!cfg || cfg.frame === 'parentRelative' || cfg.kind === 'star')
        continue;
      const v = ctx.om.heliocentricAU(name, date);
      positions.set(name, v ? [v.x, v.y, v.z] : null);
      sources.set(name, v ? ctx.om.positionSourceOf(name) : null);
    }
    return { date, positions, sources };
  };

  // ── tailles ──
  const drawStage = (): void => {
    stage.replaceChildren();
    offFrameList.replaceChildren();
    stage.setAttribute('aria-label', t('lab.s.chartSizes'));
    const all = samples().sort((a, b) => b.radiusKm - a.radiusKm);
    if (all.length === 0) return;
    const radii = all.map((s) => s.radiusKm);
    const focus = zoom === 'fit' ? undefined : all.find((s) => s.name === zoom);
    let k = focus
      ? zoomedScale(focus.radiusKm, FOCUS_RADIUS_PX)
      : commonScale(radii, FRAME_RADIUS);
    let drawn = drawBodies(radii, k, FRAME_RADIUS);
    const widthOf = (indexes: number[]): number =>
      indexes.reduce((sum, i) => sum + 2 * Math.max(drawn[i]!.radiusPx, 6), 0) +
      GAP * Math.max(0, indexes.length - 1);
    const insideOf = (): number[] =>
      all.map((_, i) => i).filter((i) => !drawn[i]!.offFrame);
    let inside = insideOf();
    if (!focus) {
      // L'ajustement au plus grand tient aussi en LARGEUR : l'échelle de tous diminue ensemble,
      // jamais celle d'un seul corps.
      for (let step = 0; step < 40 && widthOf(inside) > FIT_WIDTH; step++) {
        k *= 0.9;
        drawn = drawBodies(radii, k, FRAME_RADIUS);
        inside = insideOf();
      }
    } else
      while (inside.length > 1 && widthOf(inside) > FIT_WIDTH)
        inside = inside.slice(1);
    const scale = k;

    const total = widthOf(inside);
    let x = (STAGE_WIDTH - total) / 2;
    for (const i of inside) {
      const sample = all[i]!;
      const body = drawn[i]!;
      const radiusPx = Math.max(body.radiusPx, 0);
      const drawRadius = Math.max(radiusPx, 6);
      const cx = x + drawRadius;
      const color = hexColor(
        bodyAccentColor(ctx.config(sample.name), sample.name)
      );
      const group = svgEl('g', { class: 'lab-world' });
      group.dataset['body'] = sample.name;
      const title = svgEl('title');
      if (body.belowPixel) {
        title.textContent = t('lab.s.locator', {
          name: bodyDisplayName(sample.name),
        });
        group.append(
          title,
          svgEl('circle', {
            cx,
            cy: CENTER_Y,
            r: 6,
            fill: 'none',
            stroke: color,
            'stroke-dasharray': '2 2',
            class: 'lab-locator',
          }),
          svgEl('circle', { cx, cy: CENTER_Y, r: 0.6, fill: color })
        );
        group.dataset['locator'] = 'true';
      } else {
        title.textContent = bodyDisplayName(sample.name);
        group.append(
          title,
          svgEl('circle', {
            cx,
            cy: CENTER_Y,
            r: radiusPx,
            fill: color,
            class: 'lab-disc',
          })
        );
      }
      const label = svgEl('text', {
        x: cx,
        y: CENTER_Y + FRAME_RADIUS + 18,
        class: 'lab-stage-label',
        'text-anchor': 'middle',
      });
      label.textContent = bodyDisplayName(sample.name);
      group.append(label);
      stage.append(group);
      x += 2 * drawRadius + GAP;
    }
    // Barre d'échelle : la même pour tous les mondes.
    const niceKm = niceLength(SCALE_BAR_PX / scale);
    const barPx = niceKm * scale;
    const barY = STAGE_HEIGHT - 12;
    stage.append(
      svgEl('line', {
        x1: 20,
        x2: 20 + barPx,
        y1: barY,
        y2: barY,
        class: 'lab-bar-line',
      })
    );
    const q = convertHeightKm(niceKm);
    const barLabel = svgEl('text', {
      x: 20 + barPx + 8,
      y: barY + 4,
      class: 'lab-stage-sub',
    });
    barLabel.textContent = t('lab.s.scaleBar', {
      length: withUnit(formatSignificant(q.value, 2), q.unit),
    });
    stage.append(barLabel);

    for (const i of all
      .map((_, index) => index)
      .filter((index) => !inside.includes(index))) {
      const sample = all[i]!;
      offFrameList.append(
        el(
          'li',
          undefined,
          t('lab.s.offFrame', { name: bodyDisplayName(sample.name) })
        )
      );
    }
  };

  // ── rapports ──
  const drawCards = (): void => {
    cards.replaceChildren();
    const all = samples();
    const ref = all.find((s) => s.name === reference) ?? all[0];
    for (const sample of all) {
      const cfg = ctx.config(sample.name)!;
      const card = el('article', 'lab-card');
      card.dataset['body'] = sample.name;
      const head = el('header', 'lab-card-head');
      const swatch = el('span', 'lab-swatch');
      swatch.style.background = hexColor(bodyAccentColor(cfg, sample.name));
      head.append(swatch, showInSceneButton(sample.name, ctx.showBody));
      card.append(head);
      const convention = radiusConventionOf(
        sample.radius.ok ? sample.radius.quantity.detail : undefined
      );
      card.append(
        figure({
          label: t('lab.s.radius'),
          result: sample.radius,
          format: (km) => {
            const q = convertHeightKm(km);
            return withUnit(formatSignificant(q.value, 4), q.unit);
          },
          note: t(`lab.s.conv.${convention}` as MessageKey),
        })
      );
      if (ref && ref.name !== sample.name) {
        const refConvention = radiusConventionOf(
          ref.radius.ok ? ref.radius.quantity.detail : undefined
        );
        const ratio = diameterRatio(sample.radiusKm, ref.radiusKm);
        card.append(
          ratioRow(
            t('lab.s.diameterRatio', { ratio: formatSignificant(ratio, 3) })
          )
        );
        if (
          volumeRatioJustified(convention) &&
          volumeRatioJustified(refConvention)
        )
          card.append(
            ratioRow(
              t('lab.s.volumeRatio', {
                ratio: formatSignificant(
                  volumeRatio(sample.radiusKm, ref.radiusKm),
                  3
                ),
              })
            )
          );
        else card.append(el('p', 'lab-note', t('lab.s.volumeUnavailable')));
      } else card.append(ratioRow(t('lab.s.ratioSame')));
      cards.append(card);
    }
  };

  const ratioRow = (text: string): HTMLElement => {
    const row = el('div', 'lab-fig');
    row.append(el('span', 'lab-fig-value', text));
    const tag = el(
      'span',
      'lab-tag lab-tag--calculated',
      t('lab.nature.calculated')
    );
    row.append(tag);
    return row;
  };

  // ── distances ──
  /** Une distance en km (Soleil, Terre ou parent), ou `null` si elle n'est pas disponible. */
  const distancesOf = (
    name: string
  ): {
    kind: 'sun' | 'moon' | 'none';
    fromSunKm?: number;
    fromEarthKm?: number;
    parent?: string;
    orbitKm?: LabResult;
  } => {
    const cfg = ctx.config(name);
    if (!cfg || cfg.kind === 'star') return { kind: 'none' };
    if (cfg.frame === 'parentRelative') {
      const au = labFact(cfg, 'distanceAU');
      const parent = ctx.parentOf(name) ?? undefined;
      return {
        kind: 'moon',
        ...(parent ? { parent } : {}),
        orbitKm: au.ok
          ? {
              ok: true,
              quantity: { ...au.quantity, value: au.quantity.value * AU_KM },
            }
          : au,
      };
    }
    const snap = snapshot;
    const position = snap?.positions.get(name);
    if (!position) return { kind: 'sun' };
    const earth = snap?.positions.get('earth');
    return {
      kind: 'sun',
      fromSunKm: distanceAU(position) * AU_KM,
      ...(earth && name !== 'earth'
        ? { fromEarthKm: distanceAU(position, earth) * AU_KM }
        : {}),
    };
  };

  const kmText = (km: number): string => {
    const q = convertDistanceKm(km);
    return withUnit(formatDistanceValue(q.value), q.unit);
  };

  const drawDistances = (): void => {
    snapshot ??= readSnapshot();
    const snap = snapshot;
    distanceHeading.textContent = t('lab.s.distances');
    axisLegend.textContent = t('lab.s.axis');
    for (const [value, input] of axisButtons) {
      input.checked = axis === value;
      axisTexts.get(value)!.textContent = t(`lab.s.axis.${value}`);
    }
    refreshButton.textContent = t('lab.s.refresh');
    const sources = [
      ...new Set(
        [...snap.sources.values()].filter(
          (s): s is PositionSource => s !== null
        )
      ),
    ].map((s) => t(`position.source.${s}` as MessageKey));
    dateLine.textContent = `${t('lab.s.date', {
      date: formatDateText(
        snap.date,
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'UTC',
          timeZoneName: 'short',
        },
        getLocale(),
        intlLocale()
      ),
    })}${sources.length ? ` ${t('lab.s.position', { source: sources.join(', ') })}` : ''}`;

    distanceList.replaceChildren();
    const sunRows: { name: string; km: number }[] = [];
    let hasMoon = false;
    for (const name of bodies) {
      const info = distancesOf(name);
      const item = el('li', 'lab-distance');
      item.dataset['body'] = name;
      item.append(showInSceneButton(name, ctx.showBody));
      const detail = el('div', 'lab-distance-detail');
      if (info.kind === 'none')
        detail.append(el('span', 'lab-fig-na', t('lab.s.noDistance')));
      else if (info.kind === 'moon') {
        hasMoon = true;
        const orbit = info.orbitKm;
        if (orbit) {
          detail.append(
            figure({
              label: t('lab.s.fromParent', {
                parent: info.parent ? bodyDisplayName(info.parent) : '',
              }),
              result: orbit,
              format: kmText,
            })
          );
          if (orbit.ok)
            detail.append(lightLine(lightTimeSeconds(orbit.quantity.value)));
        }
      } else if (info.fromSunKm === undefined)
        detail.append(el('span', 'lab-fig-na', t('lab.s.positionMissing')));
      else {
        sunRows.push({ name, km: info.fromSunKm });
        detail.append(
          calculatedLine(t('lab.s.fromSun'), info.fromSunKm),
          lightLine(lightTimeSeconds(info.fromSunKm))
        );
        if (info.fromEarthKm !== undefined)
          detail.append(
            calculatedLine(t('lab.s.fromEarth'), info.fromEarthKm),
            lightLine(lightTimeSeconds(info.fromEarthKm))
          );
      }
      item.append(detail);
      distanceList.append(item);
    }
    moonNote.textContent = hasMoon ? t('lab.s.moonNote') : '';
    moonNote.hidden = !hasMoon;
    drawAxis(sunRows);
  };

  const calculatedLine = (label: string, km: number): HTMLElement => {
    const row = el('div', 'lab-fig');
    row.append(
      el('span', 'lab-fig-label', label),
      el(
        'span',
        'lab-fig-value',
        `${kmText(km)} · ${withUnit(formatSignificant(km / AU_KM, 3), 'AU')}`
      ),
      el('span', 'lab-tag lab-tag--calculated', t('lab.nature.calculated'))
    );
    return row;
  };

  const lightLine = (seconds: number): HTMLElement =>
    el('p', 'lab-light', t('lab.s.light', { time: formatLightTime(seconds) }));

  const drawAxis = (rows: { name: string; km: number }[]): void => {
    axisChart.replaceChildren();
    axisChart.setAttribute('aria-label', t('lab.s.chartDistances'));
    axisBadge.textContent = t(
      axis === 'log' ? 'lab.s.logBadge' : 'lab.s.linearBadge'
    );
    axisBadge.dataset['axis'] = axis;
    axisChart.style.display = rows.length === 0 ? 'none' : '';
    axisBadge.hidden = rows.length === 0;
    if (rows.length === 0) return;
    const height = 36 + rows.length * ROW_HEIGHT;
    axisChart.setAttribute(
      'viewBox',
      `0 0 ${AXIS_LEFT + AXIS_WIDTH + 30} ${height}`
    );
    const auValues = rows.map((r) => r.km / AU_KM);
    const maxAu = Math.max(...auValues);
    const minAu = Math.min(...auValues);
    const position = (au: number): number => {
      if (axis === 'log') {
        const low = 10 ** Math.floor(Math.log10(minAu));
        const high = 10 ** Math.ceil(Math.log10(Math.max(maxAu, low * 10)));
        return logPosition(au, low, high);
      }
      return linearPosition(au, niceMax());
    };
    const niceMax = (): number => {
      const exponent = Math.floor(Math.log10(maxAu));
      const base = 10 ** exponent;
      return Math.ceil(maxAu / base) * base;
    };
    // Graduations : puissances de dix (log) ou cinq divisions égales (linéaire).
    const ticks: number[] = [];
    if (axis === 'log') {
      const low = Math.floor(Math.log10(minAu));
      const high = Math.ceil(Math.log10(Math.max(maxAu, 10 ** low * 10)));
      for (let e = low; e <= high; e++) ticks.push(10 ** e);
    } else for (let i = 0; i <= 4; i++) ticks.push((niceMax() * i) / 4);
    for (const tick of ticks) {
      const x = AXIS_LEFT + position(tick) * AXIS_WIDTH;
      axisChart.append(
        svgEl('line', {
          x1: x,
          x2: x,
          y1: 8,
          y2: height - 22,
          class: 'lab-gridline',
        })
      );
      const text = svgEl('text', {
        x,
        y: height - 6,
        class: 'lab-stage-sub',
        'text-anchor': 'middle',
      });
      text.textContent = withUnit(formatSignificant(tick, 2), 'AU');
      axisChart.append(text);
    }
    rows.forEach((row, index) => {
      const y = 18 + index * ROW_HEIGHT;
      const au = row.km / AU_KM;
      const x = AXIS_LEFT + position(au) * AXIS_WIDTH;
      const color = hexColor(bodyAccentColor(ctx.config(row.name), row.name));
      const name = svgEl('text', { x: 4, y: y + 4, class: 'lab-stage-label' });
      name.textContent = bodyDisplayName(row.name);
      axisChart.append(
        name,
        svgEl('circle', {
          cx: x,
          cy: y,
          r: 5,
          fill: color,
          class: 'lab-marker',
        })
      );
    });
  };

  const writeControls = (): void => {
    refCaption.textContent = t('lab.s.reference');
    zoomCaption.textContent = t('lab.s.zoom');
    sameScale.textContent = t('lab.s.sameScale');
    notes.replaceChildren(
      assumptions([
        'lab.s.assume1',
        'lab.s.assume2',
        'lab.s.assume3',
        'lab.s.assume4',
      ])
    );
    const names = samples().map((s) => s.name);
    if (!names.includes(reference)) reference = names[0] ?? reference;
    refSelect.replaceChildren(
      ...names.map((name) => {
        const option = el('option', undefined, bodyDisplayName(name));
        option.value = name;
        return option;
      })
    );
    refSelect.value = reference;
    if (zoom !== 'fit' && !names.includes(zoom)) zoom = 'fit';
    const fit = el('option', undefined, t('lab.s.zoom.fit'));
    fit.value = 'fit';
    zoomSelect.replaceChildren(
      fit,
      ...names.map((name) => {
        const option = el(
          'option',
          undefined,
          t('lab.s.zoom.on', { name: bodyDisplayName(name) })
        );
        option.value = name;
        return option;
      })
    );
    zoomSelect.value = zoom;
  };

  const redraw = (): void => {
    writeControls();
    drawStage();
    drawCards();
    drawDistances();
  };

  refSelect.addEventListener('change', () => {
    reference = refSelect.value;
    drawCards();
  });
  zoomSelect.addEventListener('change', () => {
    zoom = zoomSelect.value;
    drawStage();
  });
  refreshButton.addEventListener('click', () => {
    snapshot = readSnapshot();
    drawDistances();
  });

  snapshot = readSnapshot();
  redraw();

  return {
    setBodies(names) {
      bodies = [...names];
      snapshot = readSnapshot();
      redraw();
    },
    refresh: redraw,
    dispose() {
      root.remove();
    },
  };
}

export const experiment: LabExperimentModule = { mount };
export { mount };
